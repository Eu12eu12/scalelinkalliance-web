// Videos shown on the Resources page.
// To add one: put the .mp4 and a .webp cover in Frontend/public/videos/resources/ and add an entry here.
// releaseAt: the video stays hidden on the page until this time (UTC), so it matches the LinkedIn and YouTube schedule.

const WEBSITE_REVIEW = { label: 'Get a Free Website Review', to: '/free-website-review' };
const AI_ASSESSMENT = { label: 'Get a Free AI Assessment', to: '/free-ai-assessment' };

export const VIDEOS = [
  {
    id: 'more-calls',
    title: '5 Reasons Your Competitors Are Getting More Calls Than You',
    description: 'What makes customers call another business first, and what you can change.',
    length: '1:05',
    releaseAt: '2026-12-10T14:00:00Z',
    youtubeId: 'IjZZWo7-TMc',
    cta: WEBSITE_REVIEW,
    transcript: [
      'Your competitors may not be better at what they do. They may simply be better at attracting customers.',
      'Here are five reasons your competitors could be getting more calls than you.',
      "Number one. They're easier to find on Google. If customers can't find your business, they'll find someone else's.",
      'Number two. Their website builds trust. A professional website can make a powerful first impression.',
      'Number three. They make it easy for customers to call, request a quote or book an appointment.',
      'Number four. They showcase customer reviews, testimonials and completed projects.',
      'Number five. They respond to customer inquiries quickly, before potential customers move on to another business.',
      "Getting more customers isn't always about spending more money on advertising. Sometimes, it's about improving the systems your business already has.",
      'At ScaleLink Alliance, we help contractors and small businesses improve their online presence and turn more visitors into potential customers.',
      'Request your free website review today, and discover what your business could be missing.'
    ]
  },
  {
    id: 'website-needs',
    title: "What Every Contractor's Website Needs to Turn Visitors Into Customers",
    description: 'Six things your website should have if you want it to bring in calls and quote requests.',
    length: '1:06',
    releaseAt: '2026-12-13T14:00:00Z',
    youtubeId: '5ks2Nic_khs',
    cta: WEBSITE_REVIEW,
    transcript: [
      "A beautiful website means very little if it doesn't generate phone calls, quote requests or new customers.",
      "If you're a contractor or small business owner, here are six things your website should have.",
      'First, a clear headline that immediately tells customers what you do and where you operate.',
      'Second, a mobile-friendly design. Customers should be able to navigate your website easily from their phones.',
      'Third, visible call-to-action buttons that make requesting a quote or contacting your business simple.',
      'Fourth, customer reviews and testimonials that help establish trust.',
      'Fifth, photos of your completed projects that demonstrate the quality of your work.',
      'And sixth, local search optimization that helps potential customers discover your business.',
      'Your website should be more than an online business card. It should be a tool that works for your business around the clock.',
      'At ScaleLink Alliance, we build websites designed to help businesses attract and convert more customers.',
      'Not sure if your website meets these requirements?',
      'Request your free website review today.'
    ]
  },
  {
    id: 'stop-losing-customers',
    title: "Stop Losing Customers While You're Busy Working",
    description: 'How automation can reply, book appointments and follow up while you finish the job.',
    length: '1:10',
    releaseAt: '2026-12-16T14:00:00Z',
    youtubeId: '6l1NUT4mTUg',
    cta: AI_ASSESSMENT,
    transcript: [
      "While you're busy completing one customer's project, another potential customer could be calling your competitor.",
      'Missed calls, unanswered emails and forgotten follow-ups can cost your business valuable opportunities.',
      "But what if your business could respond to customers even when you're unavailable?",
      'With the right automation system, a missed call can automatically trigger a personalized text message.',
      'Website inquiries can receive immediate responses.',
      'Potential customers can schedule appointments without waiting for someone to call them back.',
      'Quotes can be followed up automatically, and customer information can be organized in one central system.',
      'You can even send reminders and reconnect with previous customers.',
      'Imagine completing your work while your business continues capturing and following up with new leads.',
      "That's the power of business automation.",
      'At ScaleLink Alliance, we help contractors and small businesses implement smarter systems that save time and reduce missed opportunities.',
      'Work smarter. Respond faster. Grow your business.',
      'Contact ScaleLink Alliance for a free AI automation assessment.'
    ]
  }
];

// Released videos, newest first
export const getReleasedVideos = (now = Date.now()) =>
  VIDEOS
    .filter((video) => Date.parse(video.releaseAt) <= now)
    .sort((a, b) => Date.parse(b.releaseAt) - Date.parse(a.releaseAt));
