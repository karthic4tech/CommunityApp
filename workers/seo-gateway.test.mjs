import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './seo-gateway.mjs';

const listing = {
  id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  slug: 'viji-auto-rickshaw-aaaaaaaa',
  category_id: 'category-auto',
  title: 'Auto Rickshaw Service',
  description: 'Verified local rides in Chidambaram from Draupadi Amman Koil Street.',
  status: 'published',
  published_at: '2026-11-14T13:17:28.247Z',
  updated_at: '2026-11-20T12:00:00.000Z',
  service_providers: { id: 'provider-viji', display_name: 'Viji', verification_status: 'verified' },
  service_categories: { id: 'category-auto', slug: 'auto-rickshaw-services', is_active: true, parent_id: null },
};

function htmlWithState(state) {
  return `<!doctype html><html lang="ta-IN"><head><title>test</title></head><body><app-root><h1>Public listing</h1></app-root><script id="ng-state" type="application/json">${JSON.stringify(state)}</script></body></html>`;
}

function setup({ listings = [listing], categories = [{
  id: 'category-auto',
  parent_id: null,
  slug: 'auto-rickshaw-services',
  name_en: 'Auto Rickshaw Services',
  name_ta: 'ஆட்டோ ரிக்ஷா சேவை',
  updated_at: '2026-11-20T12:00:00.000Z',
}], newsCategories = [], newsArticles = [], newsVideos = [], newsRedirects = [], pageHtml = htmlWithState({}), failInventory = false, failStatus = false, upstreamStatus = 503, timeout = false, invalidResponse = false, assetStatus = 200, assetThrows = false } = {}) {
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const requestUrl = new URL(typeof input === 'string' ? input : input.url);
    requests.push({ url: requestUrl, init });
    if (timeout) {
      const error = new Error('request timed out');
      error.name = 'TimeoutError';
      throw error;
    }
    if (failInventory || failStatus) return Response.json({ code: 'TEST_ERROR', message: 'upstream test failure' }, { status: upstreamStatus });
    if (requestUrl.pathname.endsWith('/service_categories')) return Response.json(categories);
    if (requestUrl.pathname.endsWith('/news_categories')) return Response.json(newsCategories);
    if (requestUrl.pathname.endsWith('/news_slug_redirects')) {
      const redirectFilter = requestUrl.searchParams.get('old_slug');
      const oldSlug = redirectFilter?.startsWith('eq.') ? redirectFilter.slice(3) : null;
      return Response.json(newsRedirects.filter(row => row.old_slug === oldSlug));
    }
    if (requestUrl.pathname.endsWith('/news_articles')) {
      const slugFilter = requestUrl.searchParams.get('slug');
      const slug = slugFilter?.startsWith('eq.') ? slugFilter.slice(3) : null;
      const categoryFilter = requestUrl.searchParams.get('news_categories.slug');
      const categorySlug = categoryFilter?.startsWith('eq.') ? categoryFilter.slice(3) : null;
      return Response.json(newsArticles.filter(row => row.status === 'published'
        && row.published_at && Date.parse(row.published_at) <= Date.now()
        && row.news_categories?.is_active
        && (!slug || row.slug === slug)
        && (!categorySlug || row.news_categories.slug === categorySlug)));
    }
    if (requestUrl.pathname.endsWith('/news_videos')) {
      const slugFilter = requestUrl.searchParams.get('slug');
      const slug = slugFilter?.startsWith('eq.') ? slugFilter.slice(3) : null;
      return Response.json(newsVideos.filter((row) => row.status === 'published'
        && row.published_at && Date.parse(row.published_at) <= Date.now()
        && (!slug || row.slug === slug)));
    }
    if (requestUrl.pathname.endsWith('/service_listings')) {
      if (invalidResponse) return Response.json({ unexpected: true });
      const idFilter = requestUrl.searchParams.get('id');
      if (idFilter?.startsWith('in.(')) {
        const requested = idFilter.slice(4, -1).split(',');
        return Response.json(listings.filter((row) => requested.includes(row.id)));
      }
      const slug = requestUrl.searchParams.get('slug');
      const id = requestUrl.searchParams.get('id');
      const selected = slug?.startsWith('eq.')
        ? listings.filter((row) => row.slug === slug.slice(3))
        : id?.startsWith('eq.')
          ? listings.filter((row) => row.id === id.slice(3))
          : listings;
      return Response.json(selected.filter((row) => row.status === 'published'
        && row.service_providers.verification_status === 'verified'
        && row.service_categories.is_active));
    }
    throw new Error(`Unexpected upstream URL ${requestUrl}`);
  };
  const env = {
    SUPABASE_URL: 'https://test-project.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_test-key',
    ASSETS: { fetch: async (request) => {
      if (assetThrows) throw new Error('test asset fetch failed');
      const content = typeof pageHtml === 'function' ? pageHtml(request) : pageHtml;
      return new Response(content, { status: assetStatus, headers: { 'content-type': 'text/html; charset=utf-8' } });
    } },
  };
  return {
    env,
    requests,
    restore() { globalThis.fetch = originalFetch; },
  };
}

test('generates a live, canonical sitemap from eligible public inventory and disables caching', async () => {
  const fixture = setup();
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/sitemap.xml'), fixture.env);
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /application\/xml/);
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
    assert.match(xml, /https:\/\/cdm360\.in\/services\/viji-auto-rickshaw-aaaaaaaa/);
    assert.match(xml, /<lastmod>2026-11-20<\/lastmod>/);
    assert.equal((xml.match(/<loc>/g) ?? []).length, new Set([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((item) => item[1])).size);
    assert.equal(fixture.requests.every(({ init }) => init.headers.apikey === 'sb_publishable_test-key'
      && !Object.hasOwn(init.headers, 'Authorization')), true);
  } finally {
    fixture.restore();
  }
});

test('returns 503, not an empty successful sitemap, when Supabase inventory is unavailable', async () => {
  const fixture = setup({ failInventory: true });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/sitemap.xml'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-SITEMAP-DEPENDENCY-503');
    assert.equal(await response.text(), 'Sitemap temporarily unavailable.');
  } finally {
    fixture.restore();
  }
});

test('adds only active-category published news articles to the live sitemap', async () => {
  const article = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    slug: 'temple-festival-update',
    category_id: 'news-category',
    published_at: '2026-12-01T12:00:00.000Z',
    updated_at: new Date(Date.now() - 30_000).toISOString(),
    status: 'published',
    news_categories: { slug: 'temple-festivals', is_active: true },
  };
  const fixture = setup({ newsCategories: [{ id: 'news-category', slug: 'temple-festivals', is_active: true }], newsArticles: [article] });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/sitemap.xml'), fixture.env);
    const xml = await response.text();
    assert.equal(response.status, 200);
    assert.match(xml, /https:\/\/cdm360\.in\/news\/temple-festival-update/);
    assert.match(xml, /https:\/\/cdm360\.in\/news\/category\/temple-festivals/);
  } finally {
    fixture.restore();
  }
});

test('published news routes are checked live and old slugs receive a permanent redirect', async () => {
  const current = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    slug: 'temple-festival-update',
    published_at: '2026-12-01T12:00:00.000Z',
    status: 'published',
    news_categories: { slug: 'temple-festivals', is_active: true },
  };
  const fixture = setup({
    newsArticles: [current],
    newsRedirects: [{ old_slug: 'old-festival-url', news_articles: current }],
  });
  try {
    const published = await worker.fetch(new Request('https://cdm360.in/news/temple-festival-update'), fixture.env);
    assert.equal(published.status, 200);
    const missing = await worker.fetch(new Request('https://cdm360.in/news/not-published-yet'), fixture.env);
    assert.equal(missing.status, 404);
    const redirect = await worker.fetch(new Request('https://cdm360.in/news/old-festival-url'), fixture.env);
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), 'https://cdm360.in/news/temple-festival-update');
  } finally {
    fixture.restore();
  }
});

test('category routes are limited to active categories with published news', async () => {
  const article = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    slug: 'education-update',
    published_at: '2026-12-01T12:00:00.000Z',
    status: 'published',
    news_categories: { slug: 'education-colleges', is_active: true },
  };
  const fixture = setup({ newsArticles: [article] });
  try {
    const active = await worker.fetch(new Request('https://cdm360.in/news/category/education-colleges'), fixture.env);
    assert.equal(active.status, 200);
    const empty = await worker.fetch(new Request('https://cdm360.in/news/category/empty-category'), fixture.env);
    assert.equal(empty.status, 404);
  } finally {
    fixture.restore();
  }
});

test('retracted articles stay private and news routes fail closed during dependency outages', async () => {
  const retracted = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    slug: 'retracted-alert',
    published_at: '2026-12-01T12:00:00.000Z',
    status: 'retracted',
    news_categories: { slug: 'public-notices', is_active: true },
  };
  const privateFixture = setup({ newsArticles: [retracted] });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/news/retracted-alert'), privateFixture.env);
    assert.equal(response.status, 404);
  } finally {
    privateFixture.restore();
  }

  const outageFixture = setup({ failStatus: true });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/news/retracted-alert'), outageFixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-PUBLICATION-CHECK-503');
  } finally {
    outageFixture.restore();
  }
});

test('reflects publish, metadata edit, unpublish, deletion and republish without a rebuild', async () => {
  const listings = [];
  const fixture = setup({ listings });
  const read = async () => {
    const response = await worker.fetch(new Request('https://cdm360.in/sitemap.xml'), fixture.env);
    assert.equal(response.status, 200);
    return response.text();
  };
  try {
    assert.doesNotMatch(await read(), /viji-auto-rickshaw-aaaaaaaa/);

    listings.push({ ...listing });
    assert.match(await read(), /viji-auto-rickshaw-aaaaaaaa/);

    listings[0] = { ...listings[0], updated_at: '2026-11-27T12:00:00.000Z' };
    assert.match(await read(), /<lastmod>2026-11-27<\/lastmod>/);

    listings[0] = { ...listings[0], status: 'draft' };
    assert.doesNotMatch(await read(), /viji-auto-rickshaw-aaaaaaaa/);

    listings.splice(0, 1);
    assert.doesNotMatch(await read(), /viji-auto-rickshaw-aaaaaaaa/);

    listings.push({ ...listing, updated_at: '2026-11-28T12:00:00.000Z' });
    assert.match(await read(), /viji-auto-rickshaw-aaaaaaaa/);
    assert.match(await read(), /<lastmod>2026-11-28<\/lastmod>/);
  } finally {
    fixture.restore();
  }
});

test('serves an eligible published detail only after a live RLS-backed status check', async () => {
  const state = { 'cdm360.public:listing-slug:viji-auto-rickshaw-aaaaaaaa': listing };
  const fixture = setup({ pageHtml: htmlWithState(state) });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
  } finally {
    fixture.restore();
  }
});

test('falls back to a clean client-rendered shell when a live detail conflicts with stale prerender data', async () => {
  const otherListing = { ...listing, id: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb' };
  const fixture = setup({
    pageHtml: htmlWithState({ 'cdm360.public:listing-slug:old-listing': otherListing }),
  });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow');
    assert.match(body, /<app-root><\/app-root>/);
    assert.doesNotMatch(body, /Public listing|old-listing|Page content is being refreshed/);
    assert.match(body, /rel="canonical" href="https:\/\/cdm360\.in\/services\/viji-auto-rickshaw-aaaaaaaa"/);
  } finally {
    fixture.restore();
  }
});

test('serves an eligible provider-id route when prerendered state matches the live listing', async () => {
  const state = { 'cdm360.public:listing-id:aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa': listing };
  const fixture = setup({ pageHtml: htmlWithState(state) });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), fixture.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
  } finally {
    fixture.restore();
  }
});

test('returns 404 for missing, unpublished, unverified, or inactive provider-id listings', async () => {
  const cases = [
    [],
    [{ ...listing, status: 'draft' }],
    [{ ...listing, service_providers: { ...listing.service_providers, verification_status: 'pending' } }],
    [{ ...listing, service_categories: { ...listing.service_categories, is_active: false } }],
  ];
  for (const listings of cases) {
    const fixture = setup({ listings, pageHtml: htmlWithState({}) });
    try {
      const response = await worker.fetch(new Request('https://cdm360.in/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), fixture.env);
      assert.equal(response.status, 404);
      assert.doesNotMatch(await response.text(), /Public listing/);
    } finally {
      fixture.restore();
    }
  }
});

test('returns a private 503 when provider-id eligibility cannot be checked', async () => {
  const fixture = setup({ failStatus: true, pageHtml: htmlWithState({}) });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-PUBLICATION-CHECK-503');
    assert.equal(await response.text(), 'Page temporarily unavailable.');
  } finally {
    fixture.restore();
  }
});

test('serves and revalidates the canonical listing asset when provider-id prerender state conflicts', async () => {
  const otherListing = { ...listing, id: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb' };
  const state = { 'cdm360.public:listing-id:bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb': otherListing };
  const canonicalState = { 'cdm360.public:listing-slug:viji-auto-rickshaw-aaaaaaaa': listing };
  const fixture = setup({
    pageHtml: (request) => new URL(request.url).pathname.startsWith('/services/')
      ? htmlWithState(canonicalState)
      : htmlWithState(state),
  });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), fixture.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
    assert.match(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('keeps provider-id route private when its canonical asset cannot be verified', async () => {
  const otherListing = { ...listing, id: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb' };
  const fixture = setup({
    pageHtml: (request) => new URL(request.url).pathname.startsWith('/services/')
      ? '<script id="ng-state" type="application/json">{invalid}</script>'
      : htmlWithState({ 'cdm360.public:listing-id:bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb': otherListing }),
  });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-HTML-STATE-503');
    assert.doesNotMatch(await response.text(), /Public listing|Viji/);
  } finally {
    fixture.restore();
  }
});

test('marks a homepage SPA fallback at a deep URL noindex until route metadata is prerendered', async () => {
  const pageHtml = '<!doctype html><html><head><link rel="canonical" href="https://cdm360.in/"></head><body><h1>Home</h1></body></html>';
  const fixture = setup({ pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/services/transport-tourism-services/cab-services'), fixture.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow');
  } finally {
    fixture.restore();
  }
});

test('recognizes property detail URLs as application routes when they use the SPA fallback', async () => {
  const pageHtml = '<!doctype html><html><head><link rel="canonical" href="https://cdm360.in/"></head><body><h1>Home</h1></body></html>';
  const fixture = setup({ pageHtml });
  try {
    const response = await worker.fetch(
      new Request('https://cdm360.in/properties/details/1-bhk-house-for-rent-b9e352fe'),
      fixture.env,
    );
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow');
  } finally {
    fixture.restore();
  }
});

test('serves the homepage and valid public category routes without changing their response', async () => {
  const fixture = setup({
    pageHtml: (request) => {
      const path = new URL(request.url).pathname;
      const canonical = path === '/' ? 'https://cdm360.in/' : `https://cdm360.in${path}`;
      return `<!doctype html><html><head><link rel="canonical" href="${canonical}"></head><body><h1>Public page</h1></body></html>`;
    },
  });
  try {
    const homepage = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(homepage.status, 200);
    assert.match(await homepage.text(), /Public page/);

    for (const path of ['/services', '/businesses', '/essential-services']) {
      const response = await worker.fetch(new Request(`https://cdm360.in${path}`), fixture.env);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    }
  } finally {
    fixture.restore();
  }
});

test('returns 404 for paths that do not match a published asset or application route', async () => {
  const pageHtml = '<!doctype html><html><head><link rel="canonical" href="https://cdm360.in/"></head><body><h1>Home</h1></body></html>';
  const fixture = setup({ pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/definitely-not-a-real-cdm360-route'), fixture.env);
    assert.equal(response.status, 404);
    assert.equal(await response.text(), 'Not found.');
  } finally {
    fixture.restore();
  }
});

test('returns 404 for unpublished/deleted direct detail routes including static index.html paths', async () => {
  const unpublished = { ...listing, status: 'draft' };
  const fixture = setup({ listings: [unpublished], pageHtml: htmlWithState({}) });
  try {
    for (const path of [
      '/services/viji-auto-rickshaw-aaaaaaaa',
      '/services/viji-auto-rickshaw-aaaaaaaa/index.html',
      '/providers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
    ]) {
      const response = await worker.fetch(new Request(`https://cdm360.in${path}`), fixture.env);
      assert.equal(response.status, 404, path);
      assert.doesNotMatch(await response.text(), /Public listing/);
    }
  } finally {
    fixture.restore();
  }
});

test('returns 404 for a listing whose provider is not verified', async () => {
  const unverified = {
    ...listing,
    service_providers: { ...listing.service_providers, verification_status: 'pending' },
  };
  const fixture = setup({ listings: [unverified], pageHtml: htmlWithState({}) });
  try {
    const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(result.status, 404);
  } finally {
    fixture.restore();
  }
});

test('fails closed when the publication status service cannot be verified', async () => {
  const fixture = setup({ failStatus: true, pageHtml: htmlWithState({}) });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-PUBLICATION-CHECK-503');
    assert.doesNotMatch(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('falls back to a clean client-rendered shell when aggregate prerender contains an unpublished listing', async () => {
  const pageHtml = htmlWithState({ 'cdm360.public:directory-search:all:all:0': { listings: [listing] } });
  const fixture = setup({ listings: [], pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow');
    assert.match(body, /<app-root><\/app-root>/);
    assert.doesNotMatch(body, /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('adds an opaque diagnostic code when the static asset binding is unavailable', async () => {
  const fixture = setup();
  try {
    delete fixture.env.ASSETS;
    const result = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(result.status, 503);
    assert.equal(result.headers.get('x-cdm-diagnostic-code'), 'SEO-ASSETS-BINDING-503');
  } finally {
    fixture.restore();
  }
});

test('diagnoses static asset 503 responses and fetch exceptions', async () => {
  for (const [options, expectedCode] of [
    [{ assetStatus: 503 }, 'SEO-ASSETS-UPSTREAM-503'],
    [{ assetThrows: true }, 'SEO-ASSETS-FETCH-503'],
  ]) {
    const fixture = setup(options);
    try {
      const result = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
      assert.equal(result.status, 503);
      assert.equal(result.headers.get('x-cdm-diagnostic-code'), expectedCode);
    } finally {
      fixture.restore();
    }
  }
});

test('returns 503 for any prerendered page whose embedded public data cannot be checked', async () => {
  const pageHtml = htmlWithState({ 'cdm360.public:directory-search:all:all:0': { listings: [listing] } });
  const fixture = setup({ failStatus: true, pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('x-cdm-diagnostic-code'), 'SEO-PUBLICATION-CHECK-503');
    assert.doesNotMatch(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('returns a distinct diagnostic code for malformed prerender state', async () => {
  const fixture = setup({ pageHtml: '<script id="ng-state" type="application/json">{not-json}</script>' });
  try {
    const result = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(result.status, 503);
    assert.equal(result.headers.get('x-cdm-diagnostic-code'), 'SEO-HTML-STATE-503');
  } finally {
    fixture.restore();
  }
});

test('rejects missing, malformed, and unrecognized Supabase runtime configuration without issuing upstream requests', async () => {
  for (const overrides of [
    { SUPABASE_URL: undefined },
    { SUPABASE_ANON_KEY: undefined },
    { SUPABASE_URL: 'http://invalid.example' },
    { SUPABASE_ANON_KEY: 'not-a-supported-key' },
  ]) {
    const fixture = setup({ pageHtml: htmlWithState({ 'cdm360.public:listing-slug:viji-auto-rickshaw-aaaaaaaa': listing }) });
    try {
      Object.assign(fixture.env, overrides);
      const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
      assert.equal(result.status, 503);
      assert.equal(fixture.requests.length, 0);
    } finally {
      fixture.restore();
    }
  }
});

test('trims runtime configuration and omits bearer auth for publishable keys', async () => {
  const fixture = setup();
  try {
    fixture.env.SUPABASE_URL = '  https://test-project.supabase.co/// ';
    fixture.env.SUPABASE_ANON_KEY = ' sb_publishable_test-key ';
    const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(result.status, 200);
    assert.equal(fixture.requests[0].init.headers.apikey, 'sb_publishable_test-key');
    assert.equal(Object.hasOwn(fixture.requests[0].init.headers, 'Authorization'), false);
  } finally {
    fixture.restore();
  }
});

test('uses bearer authorization for a legacy anon JWT', async () => {
  const fixture = setup();
  const legacyKey = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.signature';
  try {
    fixture.env.SUPABASE_ANON_KEY = legacyKey;
    const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(result.status, 200);
    assert.equal(fixture.requests[0].init.headers.Authorization, `Bearer ${legacyKey}`);
  } finally {
    fixture.restore();
  }
});

test('fails closed and records structured upstream failures for common Supabase statuses', async () => {
  for (const upstreamStatus of [400, 401, 403, 429, 500]) {
    const fixture = setup({ failStatus: true, upstreamStatus });
    try {
      const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
      assert.equal(result.status, 503, `upstream ${upstreamStatus}`);
    } finally {
      fixture.restore();
    }
  }
});

test('fails closed on Supabase timeout and invalid response shape', async () => {
  for (const options of [{ timeout: true }, { invalidResponse: true }]) {
    const fixture = setup({ ...options, pageHtml: htmlWithState({ 'cdm360.public:listing-slug:viji-auto-rickshaw-aaaaaaaa': listing }) });
    try {
      const result = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
      assert.equal(result.status, 503);
    } finally {
      fixture.restore();
    }
  }
});

test('batches large listing verification requests', async () => {
  const entries = Array.from({ length: 105 }, (_, index) => {
    const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
    return { id, listingId: id };
  });
  const fixture = setup({ pageHtml: htmlWithState({ entries }) });
  try {
    const result = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('x-robots-tag'), 'noindex, follow');
    assert.deepEqual(fixture.requests.map(({ url }) => url.searchParams.get('id')?.slice(4, -1).split(',').length), [100, 5]);
    assert.ok(fixture.requests.every(({ url }) => url.toString().length < 7_500));
  } finally {
    fixture.restore();
  }
});

test('supports HEAD requests for sitemap and verified detail without returning a body', async () => {
  const fixture = setup({ pageHtml: htmlWithState({}) });
  try {
    const sitemap = await worker.fetch(new Request('https://cdm360.in/sitemap.xml', { method: 'HEAD' }), fixture.env);
    assert.equal(sitemap.status, 200);
    assert.equal(await sitemap.text(), '');
    const detail = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa', { method: 'HEAD' }), fixture.env);
    assert.equal(detail.status, 200);
    assert.equal(await detail.text(), '');
  } finally {
    fixture.restore();
  }
});
