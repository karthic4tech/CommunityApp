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
}], pageHtml = htmlWithState({}), failInventory = false, failStatus = false } = {}) {
  const requests = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const requestUrl = new URL(typeof input === 'string' ? input : input.url);
    requests.push({ url: requestUrl, init });
    if (failInventory || failStatus) return new Response('failure', { status: 503 });
    if (requestUrl.pathname.endsWith('/service_categories')) return Response.json(categories);
    if (requestUrl.pathname.endsWith('/service_listings')) {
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
    SUPABASE_ANON_KEY: 'test-publishable-key',
    ASSETS: { fetch: async () => new Response(pageHtml, { headers: { 'content-type': 'text/html; charset=utf-8' } }) },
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
    assert.equal(fixture.requests.every(({ init }) => init.headers.apikey === 'test-publishable-key'), true);
  } finally {
    fixture.restore();
  }
});

test('returns 503, not an empty successful sitemap, when Supabase inventory is unavailable', async () => {
  const fixture = setup({ failInventory: true });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/sitemap.xml'), fixture.env);
    assert.equal(response.status, 503);
    assert.equal(await response.text(), 'Sitemap temporarily unavailable.');
  } finally {
    fixture.restore();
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

test('fails closed when the publication status service cannot be verified', async () => {
  const fixture = setup({ failStatus: true, pageHtml: htmlWithState({}) });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/services/viji-auto-rickshaw-aaaaaaaa'), fixture.env);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('does not serve an aggregate prerender containing a now-unpublished listing', async () => {
  const pageHtml = htmlWithState({ 'cdm360.public:directory-search:all:all:0': { listings: [listing] } });
  const fixture = setup({ listings: [], pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});

test('returns 503 for any prerendered page whose embedded public data cannot be checked', async () => {
  const pageHtml = htmlWithState({ 'cdm360.public:directory-search:all:all:0': { listings: [listing] } });
  const fixture = setup({ failStatus: true, pageHtml });
  try {
    const response = await worker.fetch(new Request('https://cdm360.in/'), fixture.env);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /Public listing/);
  } finally {
    fixture.restore();
  }
});
