import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSitemapXml } from '../../src/domain/sitemap.js';

test('buildSitemapXml emits valid XML with static pages, deduplicated cities, and published hotel URLs', () => {
  const xml = buildSitemapXml({
    baseUrl: 'https://gokaasa.com/',
    hotels: [
      { city: 'Mumbai', slug: 'taj-lands-end-mumbai', last_modified: '2026-12-01T10:00:00Z' },
      { city: 'Mumbai', slug: 'oberoi-mumbai', last_modified: new Date('2026-11-28T05:00:00Z') },
      { city: 'New Delhi', slug: 'imperial-delhi', last_modified: null },
      { city: '', slug: 'missing-city' },
    ],
  });

  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/hotels<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/offers<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/hotels\?destination=mumbai<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/hotels\?destination=new-delhi<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/hotels\/mumbai\/taj-lands-end-mumbai<\/loc>/);
  assert.match(xml, /<lastmod>2026-12-01<\/lastmod>/);
  assert.match(xml, /<lastmod>2026-11-28<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/gokaasa\.com\/hotels\/new-delhi\/imperial-delhi<\/loc>/);
  assert.doesNotMatch(xml, /missing-city/);

  // Mumbai destination should only appear once even with two Mumbai hotels
  const mumbaiMatches = xml.match(/hotels\?destination=mumbai<\/loc>/g) ?? [];
  assert.equal(mumbaiMatches.length, 1);
});
