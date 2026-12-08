const express = require('express');
const router = express.Router();
const db = require('../models');
const { Op } = require('sequelize');

// Helper to create notifications
const createNotification = async (sentTo, type, message, jobId = null, fromUser = null, metadata = null) => {
  try {
    await db.NoticeBoardNotification.create({
      sentTo,
      type,
      message,
      jobId,
      fromUser,
      metadata,
      isRead: false
    });
  } catch (err) {
    console.error('Failed to create notification:', err);
  }
};

// Helper to log activity
const logActivity = async (jobId, userName, action, details = null) => {
  try {
    await db.NoticeBoardActivity.create({
      jobId,
      userName,
      action,
      details
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
};

// Public Service Request endpoint
router.post('/service-request', async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      company,
      services,
      projectDescription,
      timeline,
      budget,
      totalAmount,
      currency,
      clientWebsite,
      clientLocation,
      clientIndustry,
      files, // Array of { filename, url, size, mimetype }
      orderType: reqOrderType,
      isCustomQuoteOrder: reqIsCustomQuote
    } = req.body;

    const hasCustomQuote = Boolean(reqIsCustomQuote) ||
      (reqOrderType === 'custom_quote') ||
      (Number(totalAmount) === 0 && Object.keys(services || {}).some(s => s.toLowerCase().includes('custom')));

    const orderType = reqOrderType || (hasCustomQuote ? 'custom_quote' : 'fixed_package');

    // 1. Create the Job in NoticeBoardJob
    const job = await db.NoticeBoardJob.create({
      title: `${firstName} ${lastName} - ${company}`,
      category: Object.keys(services || {}).join(', ') || (hasCustomQuote ? 'Custom Quote' : 'Service Request'),
      description: projectDescription,
      currentProblem: projectDescription,
      status: 'new',
      priority: hasCustomQuote ? 'medium' : 'high',
      receivedAt: new Date(),
      dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default 7 days
      projectFee: totalAmount || 0,
      currency: currency || 'usd',
      services: services || {},
      client: company,
      clientFirstName: firstName,
      clientLastName: lastName,
      clientEmail: email,
      clientPhone: phone,
      clientWebsite,
      clientLocation,
      clientIndustry,
      clientTimeline: timeline,
      budget: budget,
      warningLevel: 'green',
      appliedPromotionId: req.body.appliedPromotionId || null,
      appliedDiscountType: req.body.appliedDiscountType || null,
      appliedDiscountAmount: req.body.appliedDiscountAmount ? Math.round(Number(req.body.appliedDiscountAmount)) : null,
      projectScope: {
        ...(req.body.projectScope || {}),
        orderType,
        isCustomQuoteOrder: hasCustomQuote,
        appliedPromotionId: req.body.appliedPromotionId || null,
        appliedDiscountType: req.body.appliedDiscountType || null,
        appliedDiscountAmount: req.body.appliedDiscountAmount || null
      }
    });

    // If order or inquiry used a holiday promotion, increment tracking metrics (Section 9)
    if (req.body.appliedPromotionId) {
      try {
        const promo = await db.HolidayPromotion.findByPk(req.body.appliedPromotionId);
        if (promo) {
          if (hasCustomQuote) {
            await promo.increment('inquiryCount');
          } else {
            await promo.increment({
              ordersCount: 1,
              totalDiscountGranted: Math.round(Number(req.body.appliedDiscountAmount) || 0),
              totalRevenueGenerated: Math.round(Number(totalAmount) || 0)
            });
          }
        }
      } catch (promoErr) {
        console.error('Failed to update promotion metrics:', promoErr);
      }
    }

    // 2. Attach files if any
    if (files && files.length > 0) {
      await Promise.all(files.map(file => {
        return db.NoticeBoardFile.create({
          jobId: job.id,
          fileName: file.filename,
          filePath: file.url.replace(`${req.protocol}://${req.get('host')}`, ''), // Store relative path
          fileSize: file.size,
          mimeType: file.mimetype,
          uploadedBy: email,
          visibility: 'both',
          uploadedByRole: 'client'
        });
      }));
      await logActivity(job.id, 'System', 'Files Attached', `${files.length} files uploaded by client.`);
    }

    // 3. Log initial activity
    const activityDesc = hasCustomQuote
      ? 'Custom quote inquiry submitted via website form (scoping pending).'
      : 'Service order submitted via website form.';
    await logActivity(job.id, 'System', 'Request Received', activityDesc);

    // Send Onboarding Email to Client
    if (job.clientEmail) {
      const { sendClientOnboardingEmail } = require('../utils/mailer');
      sendClientOnboardingEmail(job).catch(err => console.error('❌ Public onboarding email failed:', err));
    }

    // 4. Notify Super Admins
    const superAdmins = await db.AdminUser.findAll({ where: { role: 'super_admin' } });

    for (const admin of superAdmins) {
      await createNotification(
        admin.email,
        hasCustomQuote ? 'custom_quote_request' : 'service_request',
        `${hasCustomQuote ? 'New Custom Quote Request' : 'New Service Order'}: ${firstName} ${lastName} (${company})`,
        job.id,
        'System',
        {
          clientEmail: email,
          company: company,
          totalAmount: totalAmount,
          currency: currency,
          clientName: `${firstName} ${lastName}`,
          orderType,
          isCustomQuote: hasCustomQuote
        }
      );
    }

    res.status(201).json({
      success: true,
      message: 'Service request created successfully',
      jobId: job.id
    });

  } catch (err) {
    console.error('❌ Error creating public service request:', err);
    res.status(500).json({ error: err.message });
  }
});

// Public newsletter signup (Resources page)
router.post('/subscribe', async (req, res) => {
  try {
    const email = (req.body.email || '').toString().trim().toLowerCase();
    const firstName = (req.body.firstName || '').toString().trim().slice(0, 100);
    const source = (req.body.source || 'resources_page').toString().slice(0, 50);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }

    const [subscriber, created] = await db.NewsletterSubscriber.findOrCreate({
      where: { email },
      defaults: { email, firstName, source, status: 'subscribed' }
    });
    if (!created && subscriber.status !== 'subscribed') {
      await subscriber.update({ status: 'subscribed' });
    }

    if (created) {
      const superAdmins = await db.AdminUser.findAll({ where: { role: 'super_admin' } });
      for (const admin of superAdmins) {
        await createNotification(
          admin.email,
          'newsletter_signup',
          `New resources newsletter signup: ${email}`,
          null,
          'System',
          { email, firstName, source }
        );
      }
    }

    // Same response whether new or existing, so the form does not reveal who is on the list
    res.status(201).json({ success: true, message: 'You are subscribed.' });
  } catch (err) {
    console.error('❌ Error saving newsletter signup:', err);
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
