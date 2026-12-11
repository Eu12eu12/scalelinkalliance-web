// Booking rules, time-zone helpers, calendar files and emails for assessment calls.
// Every rule can be changed with an environment variable in Hostinger, no code change needed.
const { Resend } = require('resend');

const env = (k, d) => (process.env[k] && String(process.env[k]).trim()) || d;

const CONFIG = {
  timeZone: env('BOOKING_TZ', 'America/New_York'),
  days: env('BOOKING_DAYS', '1,2,3,4,5').split(',').map(Number),   // 0=Sun … 6=Sat
  start: env('BOOKING_START', '09:00'),
  end: env('BOOKING_END', '17:00'),
  slotMinutes: Number(env('BOOKING_SLOT_MINUTES', '30')),
  noticeHours: Number(env('BOOKING_NOTICE_HOURS', '4')),          // earliest bookable time from now
  windowDays: Number(env('BOOKING_WINDOW_DAYS', '21')),           // how far ahead people can book
  blockedDates: env('BOOKING_BLOCKED_DATES', '2026-12-25,2027-01-01').split(',').map(s => s.trim()).filter(Boolean),
  notifyEmail: env('BOOKING_NOTIFY_EMAIL', ''),
  from: env('BOOKING_FROM_EMAIL', 'ScaleLink Alliance <onboarding@scalelinkalliance.com>'),
  siteUrl: env('FRONTEND_URL', 'https://scalelinkalliance.com').replace(/\/$/, '')
};

// ---- Time-zone helpers (no extra libraries) ----
const partsIn = (date, timeZone) => {
  const p = {};
  new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
  }).formatToParts(date).forEach(({ type, value }) => { p[type] = value; });
  return p;
};
const offsetMs = (date, timeZone) => {
  const p = partsIn(date, timeZone);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - date.getTime();
};
// Wall-clock time in a zone -> real UTC Date (handles daylight saving)
const zonedToUtc = (y, m, d, hh, mm, timeZone) => {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - offsetMs(new Date(guess), timeZone);
  t = guess - offsetMs(new Date(t), timeZone);
  return new Date(t);
};
const ymdIn = (date, timeZone) => {
  const p = partsIn(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
};
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// All slots in the booking window, minus the ones already taken
const listSlots = (takenKeys = new Set(), now = new Date()) => {
  const { timeZone, days, start, end, slotMinutes, noticeHours, windowDays, blockedDates } = CONFIG;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const earliest = now.getTime() + noticeHours * 3600 * 1000;
  const out = [];
  const todayYmd = ymdIn(now, timeZone).split('-').map(Number);
  for (let i = 0; i <= windowDays; i++) {
    const noon = zonedToUtc(todayYmd[0], todayYmd[1], todayYmd[2] + i, 12, 0, timeZone);
    const p = partsIn(noon, timeZone);
    const ymd = `${p.year}-${p.month}-${p.day}`;
    if (!days.includes(WEEKDAY[p.weekday]) || blockedDates.includes(ymd)) continue;
    const slots = [];
    for (let mins = sh * 60 + sm; mins + slotMinutes <= eh * 60 + em; mins += slotMinutes) {
      const s = zonedToUtc(+p.year, +p.month, +p.day, Math.floor(mins / 60), mins % 60, timeZone);
      const key = s.toISOString();
      if (s.getTime() >= earliest && !takenKeys.has(key)) slots.push(key);
    }
    if (slots.length) out.push({ date: ymd, slots });
  }
  return out;
};

const isValidSlot = (iso, now = new Date()) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.toISOString() !== iso) return false;
  return listSlots(new Set(), now).some(day => day.slots.includes(iso));
};

// ---- Formatting ----
const fmt = (date, timeZone) => new Intl.DateTimeFormat('en-US', {
  timeZone, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
}).format(date);
const safeZone = (tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return null; } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---- Calendar file (.ics) ----
const icsDate = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => `\\${m}`);
const buildIcs = (booking, { method = 'REQUEST', forOwner = false } = {}) => {
  const start = new Date(booking.startsAt);
  const end = new Date(start.getTime() + booking.durationMinutes * 60000);
  const who = `${booking.firstName} ${booking.lastName} (${booking.businessName})`;
  const summary = forOwner ? `AI Assessment call: ${who}` : 'Free AI Automation Assessment call: ScaleLink Alliance';
  const desc = forOwner
    ? `Call ${booking.phone}\nEmail: ${booking.email}\nWebsite: ${booking.websiteUrl || 'n/a'}\nNotes: ${booking.notes || 'none'}`
    : `ScaleLink Alliance will call you at ${booking.phone}.\nTo cancel or reschedule: ${CONFIG.siteUrl}/booking/${booking.manageToken}`;
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ScaleLink Alliance//Booking//EN', `METHOD:${method === 'CANCEL' ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:booking-${booking.id}@scalelinkalliance.com`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(summary)}`, `DESCRIPTION:${icsText(desc)}`,
    `STATUS:${method === 'CANCEL' ? 'CANCELLED' : 'CONFIRMED'}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Assessment call in 15 minutes', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
};

// ---- Email ----
const send = async (opts) => {
  if (!process.env.RESEND_API_KEY) {
    console.warn('⚠️ RESEND_API_KEY not set. Booking email skipped for', opts.to);
    return;
  }
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(opts);
  if (error) throw new Error(error.message || 'Email failed');
};

const card = (title, body) => `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:32px;border:1px solid #e2e8f0;border-radius:16px;color:#1e293b">
    <img src="${CONFIG.siteUrl}/scalelink-logo.png" alt="ScaleLink Alliance" style="height:40px;margin-bottom:24px">
    <h1 style="font-size:22px;margin:0 0 16px;color:#18264A">${title}</h1>
    ${body}
    <p style="font-size:12px;color:#94a3b8;margin-top:32px">ScaleLink Alliance · ${CONFIG.siteUrl.replace(/^https?:\/\//, '')}</p>
  </div>`;

const sendBookingEmails = async (booking, ownerEmails = [], kind = 'confirmed') => {
  const start = new Date(booking.startsAt);
  const visitorTz = safeZone(booking.visitorTimeZone) || CONFIG.timeZone;
  const whenVisitor = fmt(start, visitorTz);
  const whenOwner = fmt(start, CONFIG.timeZone);
  const manageUrl = `${CONFIG.siteUrl}/booking/${booking.manageToken}`;
  const cancelled = kind === 'cancelled';
  const tasks = [];

  tasks.push(send({
    from: CONFIG.from,
    to: [booking.email],
    subject: cancelled ? 'Your assessment call is cancelled' : `Confirmed: your free AI Automation Assessment call, ${whenVisitor}`,
    html: card(cancelled ? 'Your call is cancelled' : `You're booked, ${esc(booking.firstName)}!`, cancelled
      ? `<p>Your call on <strong>${esc(whenVisitor)}</strong> has been cancelled.</p>
         <p><a href="${CONFIG.siteUrl}/#book-assessment" style="color:#18264A;font-weight:bold">Pick a new time</a> whenever suits you.</p>`
      : `<p style="font-size:16px"><strong>${esc(whenVisitor)}</strong><br>30-minute phone call</p>
         <p>We'll call you at <strong>${esc(booking.phone)}</strong>. We'll look at how your business handles missed calls, new inquiries and quote follow-ups, and show you what could run automatically.</p>
         <p>The calendar file attached adds the call to your calendar.</p>
         <p><a href="${manageUrl}" style="display:inline-block;background:#18264A;color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;font-weight:bold">Reschedule or cancel</a></p>`),
    attachments: [{ filename: cancelled ? 'cancelled-call.ics' : 'assessment-call.ics', content: Buffer.from(buildIcs(booking, { method: cancelled ? 'CANCEL' : 'REQUEST' })).toString('base64') }]
  }));

  const owners = [...new Set([CONFIG.notifyEmail, ...ownerEmails].filter(Boolean))];
  if (owners.length) {
    tasks.push(send({
      from: CONFIG.from,
      to: owners,
      replyTo: booking.email,
      subject: `${cancelled ? 'CANCELLED' : 'New booking'}: ${booking.firstName} ${booking.lastName} (${booking.businessName}), ${whenOwner}`,
      html: card(cancelled ? 'Assessment call cancelled' : 'New assessment call booked', `
        <p style="font-size:16px"><strong>${esc(whenOwner)}</strong>${visitorTz !== CONFIG.timeZone ? `<br><span style="color:#64748b">Their time: ${esc(whenVisitor)}</span>` : ''}</p>
        <table style="font-size:14px;line-height:1.8">
          <tr><td style="color:#64748b;padding-right:12px">Name</td><td>${esc(booking.firstName)} ${esc(booking.lastName)}</td></tr>
          <tr><td style="color:#64748b">Business</td><td>${esc(booking.businessName)}</td></tr>
          <tr><td style="color:#64748b">Phone</td><td><a href="tel:${esc(booking.phone)}">${esc(booking.phone)}</a></td></tr>
          <tr><td style="color:#64748b">Email</td><td>${esc(booking.email)}</td></tr>
          <tr><td style="color:#64748b">Website</td><td>${esc(booking.websiteUrl || 'n/a')}</td></tr>
          <tr><td style="color:#64748b;vertical-align:top">Notes</td><td>${esc(booking.notes || 'none')}</td></tr>
        </table>`),
      attachments: [{ filename: 'assessment-call.ics', content: Buffer.from(buildIcs(booking, { method: cancelled ? 'CANCEL' : 'REQUEST', forOwner: true })).toString('base64') }]
    }));
  }

  const results = await Promise.allSettled(tasks);
  results.filter(r => r.status === 'rejected').forEach(r => console.error('❌ Booking email failed:', r.reason?.message));
};

module.exports = { CONFIG, listSlots, isValidSlot, sendBookingEmails, fmt, safeZone };
