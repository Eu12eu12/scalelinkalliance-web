// utils/aiVisibility.js
// ────────────────────────────────────────────────────────────
// AI / agent visibility layer for scalelinkalliance.com
//
//  • /llms.txt                         – curated Markdown index for LLMs
//  • Markdown on request               – `Accept: text/markdown` or `<path>.md`
//  • Link response headers             – advertise llms.txt, Markdown, sitemap, MCP
//  • /mcp                              – read-only MCP server (Streamable HTTP, stateless)
//  • /.well-known/mcp/server-card.json – MCP Server Card (+ /.well-known/mcp.json alias)
//  • /.well-known/api-catalog          – RFC 9727 API catalog
//  • Page-level JSON-LD                – WebPage subtypes, BreadcrumbList, Service, FAQPage
//  • Route checks                      – so unknown URLs can return a real 404
// ────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://www.scalelinkalliance.com';

// Single source of truth for business facts used by llms.txt, Markdown and MCP.
// Keep in sync with the Organization JSON-LD in Frontend/index.html and Footer/ContactPage.
const BUSINESS = {
  name: 'ScaleLink Alliance',
  url: BASE_URL,
  description:
    'Done-for-you digital growth partner providing website development, digital marketing, CRM automation, and dedicated technical support under one accountable team.',
  telephone: '+1-815-669-0642',
  email: 'support@scalelinkalliance.com',
  address: {
    streetAddress: '2250 Point Blvd',
    addressLocality: 'Elgin',
    addressRegion: 'IL',
    postalCode: '60123',
    addressCountry: 'US'
  },
  hours: 'Monday–Friday, 9:00–18:00 (Eastern Time)',
  areaServed: 'Worldwide',
  social: [
    'https://www.linkedin.com/company/scalelink-alliance',
    'https://x.com/ScaleLinkA',
    'https://www.youtube.com/@ScaleLinkAli',
    'https://www.instagram.com/scale.link.alliance/'
  ]
};

// Every route the React app renders (Frontend/src/App.jsx). Anything else is a 404.
const STATIC_SPA_ROUTES = new Set([
  '/', '/how-it-works', '/chapters', '/membership', '/services', '/services/guide-by-problem',
  '/request-service', '/become-director', '/about', '/resources', '/contact', '/legal', '/faq',
  '/verify-email', '/build-from-scratch', '/scale-existing-website', '/scale-existing',
  '/payment-success', '/free-website-review', '/free-ai-assessment', '/sitemap', '/holiday-offer', '/business-partners',
  '/hub', '/hub/login', '/hub/complete-profile', '/hub/services', '/hub/resources', '/hub/categories',
  '/hub/promotions', '/hub/settings', '/hub/partners', '/hub/notice-board', '/hub/quotes',
  '/hub/work-history', '/hub/notifications', '/hub/reports', '/hub/reviews'
]);
// Parameterised routes whose ids we can't validate server-side (tokens, lead ids, chapter cities).
const PARAM_SPA_ROUTES = [
  /^\/chapters\/[^/]+$/,
  /^\/track-job\/[^/]+$/,
  /^\/my-review\/[^/]+$/,
  /^\/booking\/[a-f0-9]{16,64}$/
];

// ─── Small helpers ───────────────────────────────────────────
const clean = (p) => (p || '/').replace(/\/+$/, '') || '/';
const abs = (p) => (p.startsWith('http') ? p : `${BASE_URL}${p === '/' ? '/' : p}`);
const mdUrl = (p) => `${BASE_URL}${p === '/' ? '/index.md' : `${p}.md`}`;
const titleOnly = (t) => (t || '').split('|')[0].trim();

function parseJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function itemText(item) {
  if (item == null) return '';
  if (typeof item === 'string') return item;
  return item.title || item.name || item.label || item.text || item.description || '';
}

function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

// Minimal HTML → Markdown for CMS rich content (headings, paragraphs, lists, links, emphasis).
function htmlToMarkdown(html) {
  if (!html) return '';
  let s = String(html)
    .replace(/<(script|style|iframe|noscript)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, l, t) => `\n\n${'#'.repeat(Math.max(2, Number(l)))} ${t.trim()}\n\n`);
  s = s.replace(/<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `[${t.trim()}](${abs(h)})`);
  s = s.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**');
  s = s.replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, '*$2*');
  s = s.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, t) => `\n- ${t.trim()}`);
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(p|div|ul|ol|blockquote|section|table|tr)>/gi, '\n\n');
  s = s.replace(/<img\s[^>]*alt=["']([^"']*)["'][^>]*>/gi, (_, a) => (a ? `*[Image: ${a}]*` : ''));
  s = s.replace(/<[^>]+>/g, '');
  s = decodeEntities(s);
  return s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ─── FAQ (parsed from the FAQ page source so it never drifts) ─
let faqCache = null;
function getFaqItems() {
  if (faqCache) return faqCache;
  try {
    const src = fs.readFileSync(path.join(__dirname, '..', 'Frontend', 'src', 'pages', 'FAQPage.jsx'), 'utf8');
    const re = /q:\s*(['"`])((?:\\.|(?!\1).)*)\1,\s*a:\s*(['"`])((?:\\.|(?!\3).)*)\3/gs;
    const items = [];
    let m;
    while ((m = re.exec(src))) {
      items.push({ q: m[2].replace(/\\(.)/g, '$1'), a: m[4].replace(/\\(.)/g, '$1') });
    }
    faqCache = items;
  } catch {
    faqCache = [];
  }
  return faqCache;
}

// ─── Data access (DB-backed, never throws) ───────────────────
async function getServices(db) {
  try {
    return await db.Service.findAll({ where: { status: 'published' }, order: [['title', 'ASC']] });
  } catch {
    return [];
  }
}
async function getService(db, slug) {
  try {
    return await db.Service.findOne({ where: { slug, status: 'published' } });
  } catch {
    return undefined; // undefined = "couldn't check", null = "not found"
  }
}
async function getResources(db) {
  try {
    return await db.Resource.findAll({
      where: { status: 'published' },
      attributes: ['title', 'slug', 'plainTextSnippet', 'publishedDate', 'updatedAt'],
      order: [['publishedDate', 'DESC']]
    });
  } catch {
    return [];
  }
}
async function getResource(db, slug) {
  try {
    return await db.Resource.findOne({ where: { slug, status: 'published' } });
  } catch {
    return undefined;
  }
}

// ─── JSON-LD for individual pages ────────────────────────────
const ORG_REF = { '@id': `${BASE_URL}/#organization` };
const PAGE_TYPES = {
  '/about': 'AboutPage',
  '/contact': 'ContactPage',
  '/faq': 'FAQPage',
  '/services': 'CollectionPage',
  '/resources': 'CollectionPage',
  '/business-partners': 'CollectionPage'
};

function breadcrumb(cleanPath, pageName) {
  const items = [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE_URL}/` }];
  const parts = cleanPath.split('/').filter(Boolean);
  if (parts.length > 1) {
    const parent = `/${parts[0]}`;
    items.push({ '@type': 'ListItem', position: 2, name: parts[0][0].toUpperCase() + parts[0].slice(1), item: abs(parent) });
  }
  if (parts.length) {
    items.push({ '@type': 'ListItem', position: items.length + 1, name: pageName, item: abs(cleanPath) });
  }
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items };
}

function pageSchemas(cleanPath, cfg = {}) {
  const name = cfg.h1 || titleOnly(cfg.title) || BUSINESS.name;
  const url = cfg.canonical || abs(cleanPath);
  const page = {
    '@context': 'https://schema.org',
    '@type': PAGE_TYPES[cleanPath] || 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name,
    description: cfg.description,
    isPartOf: { '@id': `${BASE_URL}/#website` },
    about: ORG_REF,
    publisher: ORG_REF,
    inLanguage: 'en'
  };
  if (cleanPath === '/faq') {
    const faq = getFaqItems();
    if (faq.length) {
      page.mainEntity = faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }));
    }
  }
  const out = [page];
  if (cleanPath !== '/') out.push(breadcrumb(cleanPath, name));
  if (cleanPath.startsWith('/services/') && cleanPath !== '/services/guide-by-problem') {
    out.push({
      '@context': 'https://schema.org',
      '@type': 'Service',
      name,
      serviceType: name,
      description: cfg.description,
      url,
      provider: ORG_REF,
      areaServed: BUSINESS.areaServed,
      ...(cfg.offerPrice ? { offers: { '@type': 'Offer', description: `Starting at ${cfg.offerPrice}`, url } } : {})
    });
  }
  return out;
}

// ─── llms.txt ────────────────────────────────────────────────
async function buildLlmsTxt({ db, registry }) {
  const page = (p) => registry[p];
  const line = (p, label) => {
    const cfg = page(p) || {};
    return `- [${label || titleOnly(cfg.title) || p}](${mdUrl(p)}): ${cfg.description || ''}`.trim();
  };

  const services = await getServices(db);
  const serviceLines = new Map();
  for (const [p, cfg] of Object.entries(registry)) {
    if (p.startsWith('/services/') && p !== '/services/guide-by-problem') {
      serviceLines.set(p, `- [${cfg.h1 || titleOnly(cfg.title)}](${mdUrl(p)}): ${cfg.description}`);
    }
  }
  for (const s of services) {
    const p = `/services/${s.slug}`;
    if (s.slug && !serviceLines.has(p)) {
      serviceLines.set(p, `- [${s.title}](${mdUrl(p)}): ${(s.description || s.intro || '').replace(/\s+/g, ' ').trim()}`);
    }
  }

  const resources = await getResources(db);
  const a = BUSINESS.address;

  return [
    `# ${BUSINESS.name}`,
    '',
    `> ${BUSINESS.description}`,
    '',
    `${BUSINESS.name} builds and improves the digital systems behind business growth: websites (new builds and upgrades of existing sites), SEO, paid advertising, lead generation, CRM and marketing automation, API integrations, web apps, content, design and ongoing technical support. Work is delivered in fixed, milestone-based stages by one accountable team.`,
    '',
    `- Phone: ${BUSINESS.telephone}`,
    `- Email: ${BUSINESS.email}`,
    `- Address: ${a.streetAddress}, ${a.addressLocality}, ${a.addressRegion} ${a.postalCode}, USA`,
    `- Hours: ${BUSINESS.hours}`,
    '',
    'Every page is also available as Markdown: add `.md` to the URL (use `/index.md` for the homepage) or send `Accept: text/markdown`.',
    '',
    '## Start here',
    '',
    line('/', 'Home'),
    line('/how-it-works'),
    line('/build-from-scratch'),
    line('/scale-existing-website'),
    line('/free-website-review'),
    line('/free-ai-assessment'),
    '',
    '## Services',
    '',
    line('/services', 'All services'),
    line('/services/guide-by-problem'),
    ...serviceLines.values(),
    '',
    '## Company',
    '',
    line('/about', 'About ScaleLink Alliance'),
    line('/contact', 'Contact'),
    line('/faq', 'FAQ'),
    line('/business-partners', 'Business partners'),
    line('/legal', 'Legal, privacy policy and terms of service'),
    '',
    '## Resources',
    '',
    line('/resources', 'All resources'),
    ...resources
      .filter((r) => r.slug)
      .map((r) => `- [${r.title}](${mdUrl(`/resources/${r.slug}`)})${r.plainTextSnippet ? `: ${r.plainTextSnippet.replace(/\s+/g, ' ').trim()}` : ''}`),
    '',
    '## Agent access',
    '',
    `- [MCP server](${BASE_URL}/mcp): Read-only Model Context Protocol endpoint (Streamable HTTP, no auth) with tools for business info, services, resources, FAQ and site search.`,
    `- [MCP Server Card](${BASE_URL}/.well-known/mcp/server-card.json): Machine-readable description of the MCP server.`,
    '',
    '## Optional',
    '',
    `- [Sitemap](${BASE_URL}/sitemap.xml): Full list of public URLs.`,
    `- [Request a service](${BASE_URL}/request-service): Form for starting a project.`,
    ''
  ].join('\n');
}

// ─── Markdown versions of pages ──────────────────────────────
function contactMarkdown() {
  const a = BUSINESS.address;
  return [
    '## Contact',
    '',
    `- Phone: [${BUSINESS.telephone}](tel:${BUSINESS.telephone.replace(/-/g, '')})`,
    `- Email: [${BUSINESS.email}](mailto:${BUSINESS.email})`,
    `- Address: ${a.streetAddress}, ${a.addressLocality}, ${a.addressRegion} ${a.postalCode}, USA`,
    `- Hours: ${BUSINESS.hours}`,
    `- Contact page: ${BASE_URL}/contact`
  ].join('\n');
}

function serviceMarkdown(s) {
  const parts = [`# ${s.title}`, ''];
  if (s.description) parts.push(`> ${String(s.description).replace(/\s+/g, ' ').trim()}`, '');
  if (s.intro) parts.push(htmlToMarkdown(s.intro), '');
  if (s.longDescription) parts.push(htmlToMarkdown(s.longDescription), '');
  if (s.startingPrice) parts.push(`**Starting price:** ${s.startingPrice}`, '');
  const lists = [
    ['What this helps you achieve', s.whatItHelpsAchieve],
    ['What is included', s.servicesInclude],
    ['Features', s.features],
    ['How results are measured', s.howMeasured],
    ['Tools we use', s.tools]
  ];
  for (const [heading, raw] of lists) {
    const items = parseJsonArray(raw).map(itemText).filter(Boolean);
    if (items.length) parts.push(`## ${heading}`, '', ...items.map((i) => `- ${i}`), '');
  }
  parts.push(`Request this service: ${BASE_URL}/request-service`, '', contactMarkdown());
  return parts.join('\n');
}

async function buildPageMarkdown({ db, registry }, cleanPath) {
  const cfg = registry[cleanPath];
  const nav = `[Home](${mdUrl('/')}) · [Services](${mdUrl('/services')}) · [About](${mdUrl('/about')}) · [Contact](${mdUrl('/contact')}) · [Legal](${mdUrl('/legal')})`;

  // Resource articles
  const resMatch = cleanPath.match(/^\/resources\/([^/]+)$/);
  if (resMatch && !cfg) {
    const r = await getResource(db, resMatch[1]);
    if (!r) return null;
    return [
      `# ${r.title}`,
      '',
      r.plainTextSnippet ? `> ${r.plainTextSnippet}` : '',
      '',
      `*By ${r.author || BUSINESS.name}${r.publishedDate ? ` · ${r.publishedDate}` : ''}*`,
      '',
      htmlToMarkdown(r.richHtmlContent),
      '',
      '---',
      `Canonical: ${BASE_URL}/resources/${r.slug} · ${nav}`
    ].join('\n');
  }

  // Service detail pages (CMS)
  const svcMatch = cleanPath.match(/^\/services\/([^/]+)$/);
  if (svcMatch && cleanPath !== '/services/guide-by-problem') {
    const s = await getService(db, svcMatch[1]);
    if (s) return `${serviceMarkdown(s)}\n\n---\nCanonical: ${BASE_URL}${cleanPath} · ${nav}`;
    if (!cfg) return null;
  }

  if (!cfg) return null;

  const parts = [`# ${cfg.h1 || titleOnly(cfg.title)}`, '', `> ${cfg.description}`, ''];
  if (cfg.summary) parts.push(cfg.summary, '');

  if (cleanPath === '/') {
    parts.push('## What we do', '');
    for (const [p, c] of Object.entries(registry)) {
      if (p.startsWith('/services/') && p !== '/services/guide-by-problem') {
        parts.push(`- [${c.h1}](${mdUrl(p)}): ${c.summary || c.description}`);
      }
    }
    parts.push('', '## Ways to start', '');
    ['/build-from-scratch', '/scale-existing-website', '/free-website-review', '/free-ai-assessment', '/how-it-works'].forEach((p) =>
      parts.push(`- [${registry[p].h1}](${mdUrl(p)}): ${registry[p].summary}`)
    );
    parts.push('', contactMarkdown());
  } else if (cleanPath === '/services') {
    const services = await getServices(db);
    parts.push('## Services', '');
    if (services.length) {
      services.forEach((s) => parts.push(`- [${s.title}](${mdUrl(`/services/${s.slug}`)}): ${(s.description || s.intro || '').replace(/\s+/g, ' ').trim()}`));
    } else {
      for (const [p, c] of Object.entries(registry)) {
        if (p.startsWith('/services/')) parts.push(`- [${c.h1}](${mdUrl(p)}): ${c.description}`);
      }
    }
  } else if (cleanPath === '/resources') {
    const resources = await getResources(db);
    parts.push('## Articles', '');
    resources.filter((r) => r.slug).forEach((r) => parts.push(`- [${r.title}](${mdUrl(`/resources/${r.slug}`)})${r.plainTextSnippet ? `: ${r.plainTextSnippet}` : ''}`));
  } else if (cleanPath === '/faq') {
    getFaqItems().forEach((f) => parts.push(`## ${f.q}`, '', f.a, ''));
  } else if (cleanPath === '/contact' || cleanPath === '/about') {
    parts.push(contactMarkdown());
  }

  parts.push('', '---', `Canonical: ${cfg.canonical || abs(cleanPath)} · ${nav}`);
  return parts.join('\n');
}

// ─── MCP server (stateless Streamable HTTP, JSON responses) ──
const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_SERVER_INFO = { name: 'scalelink-alliance', title: 'ScaleLink Alliance', version: '1.0.0' };
const MCP_INSTRUCTIONS =
  'Read-only access to public information about ScaleLink Alliance, a done-for-you digital growth agency: business and contact details, services, published articles, FAQ, and site search. To start a project, direct the user to https://www.scalelinkalliance.com/request-service or the free website review at https://www.scalelinkalliance.com/free-website-review.';

const MCP_TOOLS = [
  {
    name: 'get_business_info',
    title: 'Business & contact info',
    description: 'Company overview, phone, email, address, opening hours and social profiles for ScaleLink Alliance.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'list_services',
    title: 'List services',
    description: 'List every service ScaleLink Alliance offers, with slug, category, short description, starting price and page URL.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'get_service',
    title: 'Service details',
    description: 'Full details of one service (what it includes, outcomes, tools, starting price) as Markdown.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'Service slug from list_services, e.g. "website-development".' } },
      required: ['slug'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'list_resources',
    title: 'List articles',
    description: 'List published articles and guides with slug, title, summary and URL.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'get_resource',
    title: 'Read an article',
    description: 'Return the full text of one published article as Markdown.',
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'Article slug from list_resources.' } },
      required: ['slug'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'get_faq',
    title: 'FAQ',
    description: 'Frequently asked questions about services, pricing, process and payment protection. Optionally filter by a keyword.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Optional keyword to filter questions and answers.' } },
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'search_site',
    title: 'Search the site',
    description: 'Keyword search across pages, services, articles and FAQ. Returns matching titles, URLs and snippets.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Search words, e.g. "CRM automation".' } },
      required: ['query'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: true, openWorldHint: false }
  }
];

async function runMcpTool(ctx, name, args = {}) {
  const { db, registry } = ctx;
  const json = (obj) => ({ content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }], structuredContent: obj });
  const text = (t) => ({ content: [{ type: 'text', text: t }] });
  const error = (t) => ({ content: [{ type: 'text', text: t }], isError: true });

  switch (name) {
    case 'get_business_info':
      return json({ ...BUSINESS, contactPage: `${BASE_URL}/contact`, requestServicePage: `${BASE_URL}/request-service` });

    case 'list_services': {
      const services = await getServices(db);
      const list = services.length
        ? services.map((s) => ({
            slug: s.slug,
            title: s.title,
            category: s.category,
            description: s.description || s.intro || '',
            startingPrice: s.startingPrice || null,
            url: `${BASE_URL}/services/${s.slug}`
          }))
        : Object.entries(registry)
            .filter(([p]) => p.startsWith('/services/') && p !== '/services/guide-by-problem')
            .map(([p, c]) => ({ slug: p.split('/')[2], title: c.h1, description: c.description, url: abs(p) }));
      return json({ services: list });
    }

    case 'get_service': {
      const slug = String(args.slug || '').trim();
      if (!slug) return error('Missing "slug".');
      const s = await getService(db, slug);
      if (s) return text(serviceMarkdown(s));
      const cfg = registry[`/services/${slug}`];
      if (cfg) return text(`# ${cfg.h1}\n\n${cfg.description}\n\n${cfg.summary}\n\nPage: ${cfg.canonical}`);
      return error(`No service with slug "${slug}". Call list_services for valid slugs.`);
    }

    case 'list_resources': {
      const resources = await getResources(db);
      return json({
        resources: resources
          .filter((r) => r.slug)
          .map((r) => ({ slug: r.slug, title: r.title, summary: r.plainTextSnippet || '', publishedDate: r.publishedDate, url: `${BASE_URL}/resources/${r.slug}` }))
      });
    }

    case 'get_resource': {
      const md = await buildPageMarkdown(ctx, `/resources/${String(args.slug || '').trim()}`);
      return md ? text(md) : error('Article not found. Call list_resources for valid slugs.');
    }

    case 'get_faq': {
      const q = String(args.query || '').toLowerCase().trim();
      const items = getFaqItems().filter((f) => !q || `${f.q} ${f.a}`.toLowerCase().includes(q));
      return json({ faq: items.map((f) => ({ question: f.q, answer: f.a })) });
    }

    case 'search_site': {
      const words = String(args.query || '').toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.length) return error('Missing "query".');
      const score = (hay) => words.reduce((n, w) => n + (hay.toLowerCase().includes(w) ? 1 : 0), 0);
      const hits = [];
      for (const [p, c] of Object.entries(registry)) {
        hits.push({ type: 'page', title: titleOnly(c.title), url: abs(p), snippet: c.description, s: score(`${c.title} ${c.description} ${c.summary}`) });
      }
      for (const s of await getServices(db)) {
        hits.push({ type: 'service', title: s.title, url: `${BASE_URL}/services/${s.slug}`, snippet: s.description || s.intro || '', s: score(`${s.title} ${s.category} ${s.description} ${s.intro}`) });
      }
      for (const r of await getResources(db)) {
        hits.push({ type: 'article', title: r.title, url: `${BASE_URL}/resources/${r.slug}`, snippet: r.plainTextSnippet || '', s: score(`${r.title} ${r.plainTextSnippet}`) });
      }
      for (const f of getFaqItems()) {
        hits.push({ type: 'faq', title: f.q, url: `${BASE_URL}/faq`, snippet: f.a, s: score(`${f.q} ${f.a}`) });
      }
      const results = hits
        .filter((h) => h.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 10)
        .map(({ s, ...h }) => h);
      return json({ query: args.query, results });
    }

    default:
      return null;
  }
}

async function handleMcpMessage(ctx, msg) {
  const isRequest = msg && typeof msg === 'object' && msg.id !== undefined && msg.id !== null;
  const reply = (result) => ({ jsonrpc: '2.0', id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: '2.0', id: isRequest ? msg.id : null, error: { code, message } });

  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return isRequest || !msg?.method ? fail(-32600, 'Invalid Request') : null;
  }
  if (!isRequest) return null; // notifications (e.g. notifications/initialized) need no response

  switch (msg.method) {
    case 'initialize': {
      const requested = msg.params?.protocolVersion;
      return reply({
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_INSTRUCTIONS
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: MCP_TOOLS });
    case 'tools/call': {
      try {
        const result = await runMcpTool(ctx, msg.params?.name, msg.params?.arguments || {});
        return result ? reply(result) : fail(-32602, `Unknown tool: ${msg.params?.name}`);
      } catch (err) {
        return reply({ content: [{ type: 'text', text: `Tool error: ${err.message}` }], isError: true });
      }
    }
    case 'resources/list':
      return reply({ resources: [] });
    case 'prompts/list':
      return reply({ prompts: [] });
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

function serverCard() {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json',
    version: '1.0',
    protocolVersion: MCP_PROTOCOL_VERSIONS[0],
    serverInfo: MCP_SERVER_INFO,
    name: 'com.scalelinkalliance/site',
    title: 'ScaleLink Alliance',
    description: MCP_INSTRUCTIONS,
    websiteUrl: BASE_URL,
    documentationUrl: `${BASE_URL}/llms.txt`,
    transport: { type: 'streamable-http', endpoint: `${BASE_URL}/mcp` },
    remotes: [{ type: 'streamable-http', url: `${BASE_URL}/mcp` }],
    authentication: { required: false, schemes: [] },
    capabilities: { tools: { listChanged: false } },
    instructions: MCP_INSTRUCTIONS,
    tools: MCP_TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })),
    contact: { email: BUSINESS.email, url: `${BASE_URL}/contact` }
  };
}

// ─── Link header advertised on every HTML page ───────────────
function linkHeader(cleanPath) {
  const mdPath = cleanPath === '/' ? '/index.md' : `${cleanPath}.md`;
  return [
    `<${mdPath}>; rel="alternate"; type="text/markdown"`,
    '</llms.txt>; rel="describedby"; type="text/markdown"',
    '</sitemap.xml>; rel="sitemap"; type="application/xml"',
    '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
    '</.well-known/mcp/server-card.json>; rel="mcp-server-card"; type="application/json"',
    '</mcp>; rel="mcp"',
    '</about>; rel="about"',
    '</contact>; rel="contact"',
    '</legal?tab=privacy>; rel="privacy-policy"',
    '</legal?tab=terms>; rel="terms-of-service"'
  ].join(', ');
}

// ─── Route existence (for real 404s) ─────────────────────────
// Returns: { ok: true } | { ok: true, service } | { ok: false }
async function checkRoute({ db, registry }, cleanPath) {
  if (registry[cleanPath] || STATIC_SPA_ROUTES.has(cleanPath)) return { ok: true };
  if (cleanPath.startsWith('/hub/')) return { ok: true }; // admin app handles its own routing
  if (PARAM_SPA_ROUTES.some((re) => re.test(cleanPath))) return { ok: true };

  const svc = cleanPath.match(/^\/services\/([^/]+)$/);
  if (svc) {
    const s = await getService(db, svc[1]);
    if (s === undefined) return { ok: true }; // DB unavailable – don't 404 a possibly valid page
    return s ? { ok: true, service: s } : { ok: false };
  }
  const res = cleanPath.match(/^\/resources\/([^/]+)$/);
  if (res) {
    const r = await getResource(db, res[1]);
    if (r === undefined) return { ok: true };
    return { ok: !!r };
  }
  return { ok: false };
}

// ─── Install everything on the Express app ───────────────────
// Call BEFORE express.static(frontendDistPath).
function installAiVisibility(app, { db, registry }) {
  const ctx = { db, registry };

  // llms.txt
  app.get('/llms.txt', async (req, res) => {
    try {
      const body = await buildLlmsTxt(ctx);
      res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
      res.send(body);
    } catch (err) {
      console.error('llms.txt error:', err);
      res.status(500).type('text/plain').send('# ScaleLink Alliance\n\n> llms.txt temporarily unavailable.\n');
    }
  });

  // MCP Server Card + aliases
  const sendCard = (req, res) => {
    res.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' });
    res.json(serverCard());
  };
  app.get(['/.well-known/mcp/server-card.json', '/.well-known/mcp.json', '/.well-known/mcp'], sendCard);

  // RFC 9727 API catalog
  app.get('/.well-known/api-catalog', (req, res) => {
    res.set({ 'Content-Type': 'application/linkset+json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    res.send(JSON.stringify({
      linkset: [{
        anchor: `${BASE_URL}/mcp`,
        'service-desc': [{ href: `${BASE_URL}/.well-known/mcp/server-card.json`, type: 'application/json' }],
        'service-doc': [{ href: `${BASE_URL}/llms.txt`, type: 'text/markdown' }]
      }]
    }, null, 2));
  });

  // MCP endpoint (stateless; open CORS so browser agents can call it)
  app.options('/mcp', (req, res) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version',
      'Access-Control-Max-Age': '86400'
    });
    res.sendStatus(204);
  });
  app.get('/mcp', (req, res) => {
    res.set({ Allow: 'POST', 'Access-Control-Allow-Origin': '*' });
    res.status(405).json({ error: 'Use POST with a JSON-RPC body. See /.well-known/mcp/server-card.json' });
  });
  app.post('/mcp', async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    const body = req.body;
    if (body === undefined || body === null || (typeof body === 'object' && !Array.isArray(body) && !Object.keys(body).length)) {
      return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((m) => handleMcpMessage(ctx, m)))).filter(Boolean);
      return out.length ? res.json(out) : res.sendStatus(202);
    }
    const out = await handleMcpMessage(ctx, body);
    return out ? res.json(out) : res.sendStatus(202);
  });

  // Markdown for agents: `/about.md`, `/index.md`, or `Accept: text/markdown`
  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/') || req.path.startsWith('/assets/')) return next();

    const explicitMd = /\.md$/i.test(req.path);
    const hasExtension = /\.[a-z0-9]+$/i.test(req.path);
    if (!explicitMd && hasExtension) return next();

    const wantsMd = explicitMd || req.accepts(['text/html', 'text/markdown']) === 'text/markdown';
    if (!wantsMd) {
      // HTML page: advertise machine-readable alternatives
      res.set('Link', linkHeader(clean(req.path)));
      res.vary('Accept');
      return next();
    }

    let cleanPath = clean(explicitMd ? req.path.replace(/\.md$/i, '') : req.path);
    if (cleanPath === '/index') cleanPath = '/';
    try {
      const md = await buildPageMarkdown(ctx, cleanPath);
      res.vary('Accept');
      res.set('Content-Type', 'text/markdown; charset=utf-8');
      if (!md) return res.status(404).send(`# Page not found\n\nNo page exists at \`${cleanPath}\`. See ${BASE_URL}/llms.txt for the list of pages.\n`);
      res.set('Link', `<${BASE_URL}${cleanPath === '/' ? '/' : cleanPath}>; rel="canonical"`);
      return res.send(md);
    } catch (err) {
      console.error('Markdown render error:', err);
      return next();
    }
  });
}

module.exports = {
  BUSINESS,
  installAiVisibility,
  pageSchemas,
  checkRoute,
  linkHeader
};
