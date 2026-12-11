// routes/bookings.js: online booking for Free AI Automation Assessment calls
const express = require('express');
const crypto = require('crypto');
const { Op } = require('sequelize');
const router = express.Router();
const db = require('../models');
const authMiddleware = require('../middlewares/auth');
const { CONFIG, listSlots, isValidSlot, sendBookingEmails, fmt, safeZone } = require('../utils/booking');

// Simple per-visitor limits so the form can't be flooded:
// at most 30 attempts and 3 successful bookings per connection per hour.
const buckets = { attempts: new Map(), bookings: new Map() };
const visitor = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown';
const recent = (bucket, req, windowMs = 60 * 60 * 1000) => {
  const now = Date.now();
  const list = (buckets[bucket].get(visitor(req)) || []).filter(t => now - t < windowMs);
  buckets[bucket].set(visitor(req), list);
  if (buckets[bucket].size > 5000) buckets[bucket].clear();
  return list;
};
const tooMany = (req, max = 30) => {
  const list = recent('attempts', req);
  list.push(Date.now());
  return list.length > max || recent('bookings', req).length >= 3;
};
const recordBooking = (req) => recent('bookings', req).push(Date.now());

const takenKeys = async () => {
  const rows = await db.Booking.findAll({
    where: { status: 'confirmed', startsAt: { [Op.gte]: new Date() } },
    attributes: ['slotKey']
  });
  return new Set(rows.map(r => r.slotKey).filter(Boolean));
};

const ownerEmails = async () => {
  try {
    const admins = await db.AdminUser.findAll({ where: { role: 'super_admin' }, attributes: ['email'] });
    return admins.map(a => a.email).filter(Boolean);
  } catch { return []; }
};

const notifyAdmins = async (booking, kind) => {
  try {
    const admins = await db.AdminUser.findAll({ where: { role: 'super_admin' } });
    const when = fmt(new Date(booking.startsAt), CONFIG.timeZone);
    for (const admin of admins) {
      await db.NoticeBoardNotification.create({
        sentTo: admin.email,
        type: 'ai_assessment_request',
        message: kind === 'cancelled'
          ? `Assessment call CANCELLED: ${booking.firstName} ${booking.lastName} (${booking.businessName}), was ${when}`
          : `Assessment call booked: ${booking.firstName} ${booking.lastName} (${booking.businessName}), ${when}`,
        fromUser: 'System',
        metadata: {
          leadId: booking.leadId,
          bookingId: booking.id,
          appointment: when,
          clientName: `${booking.firstName} ${booking.lastName}`,
          clientEmail: booking.email,
          clientPhone: booking.phone,
          company: booking.businessName,
          websiteUrl: booking.websiteUrl || 'N/A',
          businessDescription: `Booked call: ${when}. ${booking.notes || ''}`.trim(),
          status: kind === 'cancelled' ? 'cancelled' : 'pending'
        },
        isRead: false
      });
    }
  } catch (err) {
    console.error('❌ Failed to notify admins about booking:', err.message);
  }
};

const publicView = (b) => ({
  startsAt: b.startsAt, durationMinutes: b.durationMinutes, status: b.status,
  firstName: b.firstName, businessName: b.businessName, phone: b.phone,
  timeZone: CONFIG.timeZone
});

// GET /api/bookings/availability: open slots (UTC ISO times) grouped by business-day date
router.get('/availability', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({
      timeZone: CONFIG.timeZone,
      slotMinutes: CONFIG.slotMinutes,
      days: listSlots(await takenKeys())
    });
  } catch (err) {
    console.error('❌ Availability error:', err);
    res.status(500).json({ message: 'Could not load available times.' });
  }
});

// POST /api/bookings: book a slot
router.post('/', async (req, res) => {
  try {
    if (tooMany(req)) return res.status(429).json({ message: 'Too many bookings from this connection. Please try again later.' });
    if (req.body.company_website) return res.status(201).json({ success: true }); // hidden spam trap

    const text = (v, max = 255) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const firstName = text(req.body.firstName);
    const lastName = text(req.body.lastName);
    const businessName = text(req.body.businessName);
    const email = text(req.body.email).toLowerCase();
    const phone = text(req.body.phone, 40);
    const notes = text(req.body.notes, 2000);
    const startsAt = text(req.body.startsAt, 40);
    let websiteUrl = text(req.body.websiteUrl, 240);
    if (websiteUrl && !/^https?:\/\//i.test(websiteUrl)) websiteUrl = `https://${websiteUrl}`;

    if (!firstName || !lastName || !businessName || phone.replace(/\D/g, '').length < 7 || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please fill in your name, business, phone and a valid email.' });
    }
    if (req.body.agreeToContact !== true) return res.status(400).json({ message: 'Please agree to be contacted about your call.' });
    if (!isValidSlot(startsAt)) return res.status(400).json({ message: 'That time is no longer available. Please pick another.' });

    // One upcoming call per email address
    const existing = await db.Booking.findOne({ where: { email, status: 'confirmed', startsAt: { [Op.gte]: new Date() } } });
    if (existing) {
      return res.status(409).json({
        code: 'ALREADY_BOOKED',
        message: `You already have a call booked for ${fmt(new Date(existing.startsAt), safeZone(req.body.timeZone) || CONFIG.timeZone)}. Check your email to reschedule it.`
      });
    }

    let booking;
    try {
      booking = await db.Booking.create({
        startsAt: new Date(startsAt), slotKey: startsAt, durationMinutes: CONFIG.slotMinutes,
        firstName, lastName, businessName, email, phone, websiteUrl, notes,
        visitorTimeZone: safeZone(text(req.body.timeZone, 64)),
        manageToken: crypto.randomBytes(24).toString('hex')
      });
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ code: 'SLOT_TAKEN', message: 'Someone just booked that time. Please pick another.' });
      }
      throw err;
    }

    recordBooking(req);

    // Also record it as a lead so it shows with the other assessment requests
    try {
      const lead = await db.Lead.create({
        leadType: 'service_request', leadSource: 'ai_assessment_booking',
        firstName, lastName, businessName, websiteUrl, email, phone,
        message: `Booked assessment call: ${fmt(booking.startsAt, CONFIG.timeZone)}${notes ? `\n\n${notes}` : ''}`,
        agreeToContact: true, dateSubmitted: new Date()
      });
      await booking.update({ leadId: lead.id });
    } catch (err) { console.error('❌ Booking lead not saved:', err.message); }

    await notifyAdmins(booking, 'confirmed');
    sendBookingEmails(booking, await ownerEmails(), 'confirmed').catch(() => {});

    res.status(201).json({ success: true, booking: publicView(booking), manageToken: booking.manageToken });
  } catch (err) {
    console.error('❌ Booking error:', err);
    res.status(500).json({ message: 'Something went wrong. Please try again, or call us directly.' });
  }
});

// GET /api/bookings/manage/:token: details for the reschedule/cancel page
router.get('/manage/:token', async (req, res) => {
  const booking = await db.Booking.findOne({ where: { manageToken: String(req.params.token).slice(0, 64) } }).catch(() => null);
  if (!booking) return res.status(404).json({ message: 'Booking not found.' });
  res.json({ booking: publicView(booking) });
});

// POST /api/bookings/manage/:token/cancel
router.post('/manage/:token/cancel', async (req, res) => {
  try {
    if (recent('attempts', req).length > 60) return res.status(429).json({ message: 'Please try again later.' });
    const booking = await db.Booking.findOne({ where: { manageToken: String(req.params.token).slice(0, 64) } });
    if (!booking) return res.status(404).json({ message: 'Booking not found.' });
    if (booking.status !== 'cancelled') {
      await booking.update({ status: 'cancelled', slotKey: null, cancelledAt: new Date() });
      await notifyAdmins(booking, 'cancelled');
      sendBookingEmails(booking, await ownerEmails(), 'cancelled').catch(() => {});
    }
    res.json({ success: true, booking: publicView(booking) });
  } catch (err) {
    console.error('❌ Cancel error:', err);
    res.status(500).json({ message: 'Could not cancel. Please contact us.' });
  }
});

// GET /api/bookings/admin: upcoming bookings for the hub
router.get('/admin', authMiddleware, async (req, res) => {
  if (!['super_admin', 'admin'].includes(req.user?.role)) return res.status(403).json({ message: 'Access denied' });
  const rows = await db.Booking.findAll({
    where: { startsAt: { [Op.gte]: new Date(Date.now() - 7 * 86400000) } },
    order: [['startsAt', 'ASC']]
  });
  res.json({ timeZone: CONFIG.timeZone, bookings: rows });
});

module.exports = router;
