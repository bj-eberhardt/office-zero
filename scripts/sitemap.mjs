import { writeFile } from 'node:fs/promises';

if (process.env.PUBLIC_SITE_URL) {
  const base = new URL(process.env.PUBLIC_SITE_URL.replace(/\/+$/, '') + '/');
  const entries = ['', 'en/', 'datenschutz/', 'privacy/'].map(path =>
    '  <url><loc>' + new URL(path, base).href.replaceAll('&', '&amp;') + '</loc></url>'
  );
  await writeFile('build/sitemap.xml', [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    ''
  ].join('\n'));
}
