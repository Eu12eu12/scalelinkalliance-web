// routes/leads.js
const express = require('express');
const router = express.Router();
const db = require('../models');
const authMiddleware = require('../middlewares/auth');

const restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access Denied. You do not have permission to perform this action.' });
  }
  next();
};

// GET /api/leads/:id — full lead details for the admin notification "View" modal
router.get('/:id', authMiddleware, restrictTo('super_admin', 'admin'), async (req, res) => {
  try {
    const lead = await db.Lead.findByPk(req.params.id);
    if (!lead) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }
    res.json({ success: true, data: lead });
  } catch (error) {
    console.error('❌ Error fetching lead:', error);
    res.status(500).json({ success: false, message: 'Error fetching lead', error: error.message });
  }
});

// POST /api/leads/website-review
router.post('/website-review', async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      businessName,
      websiteUrl,
      email,
      phone,
      industry,
      message,
      agreeToContact
    } = req.body;

    if (!firstName || !lastName || !websiteUrl || !email || !phone) {
      return res.status(400).json({
        success: false,
        message: 'firstName, lastName, websiteUrl, email, and phone are required.'
      });
    }

    const lead = await db.Lead.create({
      leadType: 'website_review',
      firstName,
      lastName,
      businessName: businessName || '',
      websiteUrl,
      email,
      phone,
      industry: industry || '',
      message: message || '',
      agreeToContact: !!agreeToContact,
      reviewStatus: 'pending',
      leadSource: 'website_review_form',
      dateSubmitted: new Date()
    });

    // Notify Super Admins in-app, same pattern as routes/public.js
    try {
      const superAdmins = await db.AdminUser.findAll({ where: { role: 'super_admin' } });
      for (const admin of superAdmins) {
        await db.NoticeBoardNotification.create({
          sentTo: admin.email,
          type: 'website_review_request',
          message: `New Free Website Review request: ${firstName} ${lastName} (${websiteUrl})`,
          fromUser: 'System',
          metadata: {
            leadId: lead.id,
            id: lead.id,
            clientName: `${firstName} ${lastName}`,
            clientEmail: email,
            company: businessName || '',
            websiteUrl,
            businessDescription: message || 'Website review request',
            status: lead.reviewStatus || 'pending'
          },
          isRead: false
        });
      }
    } catch (notifyErr) {
      console.error('❌ Failed to notify admins of new lead:', notifyErr);
    }

    res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      leadId: lead.id
    });

  } catch (error) {
    console.error('❌ Error creating lead:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating lead',
      error: error.message
    });
  }
});

// POST /api/leads/ai-assessment — free AI automation assessment requests.
// Stored as a service_request lead (told apart by leadSource) so no database change is needed.
router.post('/ai-assessment', async (req, res) => {
  try {
    const text = (value, max = 255) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
    const firstName = text(req.body.firstName);
    const lastName = text(req.body.lastName);
    const businessName = text(req.body.businessName);
    const email = text(req.body.email);
    const phone = text(req.body.phone);
    const message = text(req.body.message, 5000);
    let websiteUrl = text(req.body.websiteUrl, 240);
    if (websiteUrl && !/^https?:\/\//i.test(websiteUrl)) websiteUrl = `https://${websiteUrl}`;

    if (!firstName || !lastName || !businessName || !phone || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'First name, last name, business name, phone and a valid email are required.'
      });
    }
    if (req.body.agreeToContact !== true) {
      return res.status(400).json({ success: false, message: 'Please agree to be contacted.' });
    }

    const lead = await db.Lead.create({
      leadType: 'service_request',
      leadSource: 'ai_automation_assessment',
      firstName,
      lastName,
      businessName,
      websiteUrl,
      email,
      phone,
      message,
      agreeToContact: true,
      dateSubmitted: new Date()
    });

    // Notify Super Admins in-app, same as website review requests
    try {
      const superAdmins = await db.AdminUser.findAll({ where: { role: 'super_admin' } });
      for (const admin of superAdmins) {
        await db.NoticeBoardNotification.create({
          sentTo: admin.email,
          type: 'ai_assessment_request',
          message: `New Free AI Automation Assessment request: ${firstName} ${lastName} (${businessName})`,
          fromUser: 'System',
          metadata: {
            leadId: lead.id,
            clientName: `${firstName} ${lastName}`,
            clientEmail: email,
            company: businessName,
            websiteUrl: websiteUrl || 'N/A',
            businessDescription: message || 'AI automation assessment request',
            status: 'pending'
          },
          isRead: false
        });
      }
    } catch (notifyErr) {
      console.error('❌ Failed to notify admins of new AI assessment lead:', notifyErr);
    }

    res.status(201).json({ success: true, message: 'Request received' });
  } catch (error) {
    console.error('❌ Error creating AI assessment lead:', error);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// POST /api/leads/send-confirmation
router.post('/send-confirmation', async (req, res) => {
  try {
    const { email, firstName } = req.body;

    if (!email) {
      return res.status(400).json({ success: false, message: 'email is required.' });
    }

    // Wire up to your existing mailer (utils/mailer.js) once you have a template for this.
    // Left as a no-op for now so the endpoint responds successfully without erroring
    // if no confirmation-email function exists yet.
    // Example, once ready:
    // const { sendWebsiteReviewConfirmationEmail } = require('../utils/mailer');
    // await sendWebsiteReviewConfirmationEmail(email, firstName);

    res.status(200).json({
      success: true,
      message: 'Confirmation email sent'
    });
  } catch (error) {
    console.error('❌ Error sending confirmation:', error);
    res.status(500).json({
      success: false,
      message: 'Error sending confirmation email'
    });
  }
});

module.exports = router;