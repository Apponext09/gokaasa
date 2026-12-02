import { slugifyPlace } from '../utils/slug.js';

const STATIC_PUBLIC_PATHS = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/hotels', changefreq: 'daily', priority: '0.9' },
  { path: '/destinations', changefreq: 'weekly', priority: '0.8' },
  { path: '/offers', changefreq: 'daily', priority: '0.8' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
  { path: '/contact', changefreq: 'monthly', priority: '0.5' },
];

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatLastMod(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

/** Builds a valid Sitemaps-protocol XML document for public pages, city listings, and published hotels. */
export function buildSitemapXml({ baseUrl, hotels = [] }) {
  const origin = String(baseUrl || '').replace(/\/+$/, '');
  const entries = [];
  const seenUrls = new Set();

  const pushEntry = (path, { lastmod = null, changefreq, priority }) => {
    const loc = `${origin}${path}`;
    if (seenUrls.has(loc)) return;
    seenUrls.add(loc);
    entries.push({ loc, lastmod, changefreq, priority });
  };

  for (const page of STATIC_PUBLIC_PATHS) {
    pushEntry(page.path, { changefreq: page.changefreq, priority: page.priority });
  }

  for (const hotel of hotels) {
    const citySlug = slugifyPlace(hotel.city);
    if (!citySlug || !hotel.slug) continue;

    pushEntry(`/hotels?destination=${encodeURIComponent(citySlug)}`, {
      changefreq: 'daily',
      priority: '0.8',
    });

    pushEntry(`/hotels/${citySlug}/${hotel.slug}`, {
      lastmod: formatLastMod(hotel.last_modified ?? hotel.lastModified),
      changefreq: 'daily',
      priority: '0.8',
    });
  }

  const urlsXml = entries
    .map((entry) => {
      const lines = ['  <url>', `    <loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      if (entry.changefreq) lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
      if (entry.priority) lines.push(`    <priority>${entry.priority}</priority>`);
      lines.push('  </url>');
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}
