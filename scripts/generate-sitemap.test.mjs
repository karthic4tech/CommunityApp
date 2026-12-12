import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ADDITIONAL_SEO_PATHS, SITEMAP_URLS } from './sitemap-urls.mjs';

test('sitemap preserves every approved landing URL and contains unique canonical locations', async () => {
  const xml = await readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

  for (const url of SITEMAP_URLS) assert.ok(locations.includes(url), `${url} must remain in the sitemap`);
  for (const path of ADDITIONAL_SEO_PATHS) assert.ok(locations.includes(`https://cdm360.in${path}`), `${path} must remain in the sitemap`);
  assert.equal(new Set(locations).size, locations.length);
  assert.ok(locations.every((url) => /^https:\/\/cdm360\.in\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/i.test(url)));
  assert.doesNotMatch(xml, /<priority>|<changefreq>/);
});

test('sitemap URLs stay synchronized with the generated indexability and prerender registries', async () => {
  const xml = await readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
  const generatedIndexability = await readFile(
    new URL('../src/app/core/services/seo-indexable-paths.generated.ts', import.meta.url),
    'utf8',
  );
  const prerenderRoutes = (await readFile(new URL('../src/prerender-routes.txt', import.meta.url), 'utf8'))
    .split(/\r?\n/).filter(Boolean);
  const manifestJson = generatedIndexability.match(/SEO_INDEXABLE_PATHS: readonly string\[\] = (\[[\s\S]*?\]);/)?.[1];
  assert.ok(manifestJson, 'generated indexability manifest should contain JSON data');
  const indexablePaths = JSON.parse(manifestJson);
  const sitemapPaths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((match) => new URL(match[1]).pathname)
    .sort();

  assert.deepEqual(sitemapPaths, [...indexablePaths].sort());
  for (const path of sitemapPaths) assert.ok(prerenderRoutes.includes(path), `${path} should be prerendered`);
  assert.ok(prerenderRoutes.includes('/admin/login'), 'admin login should be prerendered for its noindex response');
  assert.ok(!sitemapPaths.includes('/admin/login'), 'admin login must not be in the sitemap');
});
