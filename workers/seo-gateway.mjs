import {
  canonicalServiceCategoryPath,
  isIndexablePublicListing,
} from '../scripts/seo-indexability.mjs';
import { buildSitemapXml } from '../scripts/sitemap-builder.mjs';
import { ADDITIONAL_SEO_PATHS, SITEMAP_URLS } from '../scripts/sitemap-urls.mjs';

const SITE_ORIGIN = 'https://cdm360.in';
const PAGE_SIZE = 500;
const SITEMAP_PAGE_SIZE = 50_000;
const MAX_PUBLIC_ROWS = 100_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LISTING_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{8}$/;
const STATIC_PATHS = [...SITEMAP_URLS.map((url) => new URL(url).pathname), ...ADDITIONAL_SEO_PATHS];
const NEWS_ARTICLE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NEWS_VIDEO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function response(body, status, contentType = 'text/plain; charset=utf-8', diagnosticCode) {
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store, max-age=0',
    'CDN-Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (diagnosticCode) headers['X-CDM-Diagnostic-Code'] = diagnosticCode;
  return new Response(body, {
    status,
    headers,
  });
}

function safeMessage(value) {
  return String(value ?? 'Unknown error')
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/\b(?:eyJ[a-zA-Z0-9_-]+\.){2}[a-zA-Z0-9_-]+\b/g, '[credential]')
    .replace(/\bsb_(?:publishable|secret)_[a-zA-Z0-9_-]+\b/g, '[credential]')
    .slice(0, 400);
}

function requestId(request) {
  return request?.headers.get('cf-ray') ?? request?.headers.get('x-request-id') ?? null;
}

function logException(event, error, details = {}) {
  console.error(
    JSON.stringify({
      event,
      ...details,
      errorName: error instanceof Error ? error.name : 'UnknownError',
      errorMessage: safeMessage(error instanceof Error ? error.message : error),
      ...(typeof error?.code === 'string' ? { errorCode: error.code } : {}),
      ...(error?.httpStatus ? { upstreamHttpStatus: error.httpStatus } : {}),
      ...(error?.postgrestCode ? { postgrestCode: error.postgrestCode } : {}),
    }),
  );
}

function logDiagnostic(code, request, path, listingCount = 0) {
  console.warn(
    JSON.stringify({
      event: 'seo-response-diagnostic',
      diagnosticCode: code,
      requestPath: path,
      listingCount,
      requestId: requestId(request),
    }),
  );
}

function dependencies(env, details = {}) {
  const rawUrl = typeof env.SUPABASE_URL === 'string' ? env.SUPABASE_URL.trim() : '';
  const url = rawUrl.replace(/\/+$/, '');
  const key = typeof env.SUPABASE_ANON_KEY === 'string' ? env.SUPABASE_ANON_KEY.trim() : '';
  const keyType = /^eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(key)
    ? 'legacy-jwt'
    : key.startsWith('sb_publishable_')
      ? 'publishable'
      : 'unknown';
  const validUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url);
  const config = {
    event: 'seo-config-check',
    requestPath: details.requestPath ?? null,
    requestId: details.requestId ?? null,
    supabaseUrlAvailable: Boolean(rawUrl),
    supabaseUrlFormatValid: validUrl,
    apiKeyAvailable: Boolean(key),
    apiKeyType: keyType,
  };
  console.info(JSON.stringify(config));
  if (!rawUrl)
    throw Object.assign(new Error('SUPABASE_URL is missing.'), { code: 'SUPABASE_URL_MISSING' });
  if (!validUrl)
    throw Object.assign(new Error('SUPABASE_URL must be an HTTPS Supabase project URL.'), {
      code: 'SUPABASE_URL_INVALID',
    });
  if (!key)
    throw Object.assign(new Error('SUPABASE_ANON_KEY is missing.'), {
      code: 'SUPABASE_KEY_MISSING',
    });
  if (keyType === 'unknown')
    throw Object.assign(
      new Error('SUPABASE_ANON_KEY must be a legacy anon JWT or sb_publishable_ key.'),
      { code: 'SUPABASE_KEY_INVALID' },
    );
  return { url, key, keyType };
}

function supabaseHeaders(key, keyType) {
  const headers = {
    apikey: key,
    Accept: 'application/json',
    'Cache-Control': 'no-store',
  };
  // Publishable keys identify the project via apikey, not as a PostgREST user JWT.
  if (keyType === 'legacy-jwt') headers.Authorization = `Bearer ${key}`;
  return headers;
}

async function logSupabaseFailure(response, functionName, path, listingCount, durationMs, request) {
  let body = {};
  try {
    body = await response.clone().json();
  } catch (error) {
    logException('seo-supabase-error-body-unparseable', error, {
      functionName,
      requestPath: path,
      upstreamHttpStatus: response.status,
      listingCount,
      requestId: requestId(request),
    });
  }
  const error = Object.assign(
    new Error(safeMessage(body.message ?? response.statusText ?? 'Supabase request failed')),
    {
      httpStatus: response.status,
      postgrestCode: typeof body.code === 'string' ? body.code : null,
    },
  );
  logException('seo-supabase-request-failed', error, {
    functionName,
    requestPath: path,
    listingCount,
    durationMs,
    requestId: requestId(request),
  });
  return error;
}

async function fetchRows(env, table, params, request) {
  const path = `/rest/v1/${table}`;
  const { url, key, keyType } = dependencies(env, {
    requestPath: path,
    requestId: requestId(request),
  });
  const rows = [];
  for (let offset = 0; offset < MAX_PUBLIC_ROWS; offset += PAGE_SIZE) {
    const query = new URLSearchParams(params);
    query.set('limit', String(PAGE_SIZE));
    query.set('offset', String(offset));
    const requestUrl = `${url}/rest/v1/${table}?${query}`;
    if (requestUrl.length > 7_500) {
      const error = new Error(`Supabase request URL exceeds safe length (${requestUrl.length}).`);
      logException('seo-supabase-query-too-long', error, {
        functionName: 'fetchRows',
        requestPath: path,
        listingCount: rows.length,
        urlLength: requestUrl.length,
        requestId: requestId(request),
      });
      throw error;
    }
    let result;
    const startedAt = Date.now();
    try {
      console.info(
        JSON.stringify({
          event: 'seo-supabase-request-start',
          functionName: 'fetchRows',
          requestPath: path,
          requestId: requestId(request),
          urlLength: requestUrl.length,
        }),
      );
      result = await fetch(requestUrl, {
        headers: { ...supabaseHeaders(key, keyType), Range: `${offset}-${offset + PAGE_SIZE - 1}` },
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      logException('seo-supabase-request-failed', error, {
        functionName: 'fetchRows',
        requestPath: path,
        listingCount: rows.length,
        durationMs: Date.now() - startedAt,
        timeoutMs: 10_000,
        urlLength: requestUrl.length,
        requestId: requestId(request),
      });
      throw error;
    }
    if (!result.ok) {
      throw await logSupabaseFailure(
        result,
        'fetchRows',
        path,
        rows.length,
        Date.now() - startedAt,
        request,
      );
    }
    console.info(
      JSON.stringify({
        event: 'seo-supabase-response',
        functionName: 'fetchRows',
        requestPath: path,
        httpStatus: result.status,
        durationMs: Date.now() - startedAt,
        listingCount: rows.length,
        requestId: requestId(request),
      }),
    );
    const page = await result.json();
    if (!Array.isArray(page)) throw new Error('Public inventory response was invalid.');
    if (rows.length + page.length > MAX_PUBLIC_ROWS)
      throw new Error('Public inventory exceeds the configured row bound.');
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
  throw new Error('Public inventory exceeds the configured row bound.');
}

async function publishedRowsByIds(env, ids, request) {
  const validIds = [...new Set(ids)].filter((id) => UUID_PATTERN.test(id));
  if (!validIds.length) return [];
  if (validIds.length > 100) {
    const batches = [];
    for (let offset = 0; offset < validIds.length; offset += 100) {
      batches.push(await publishedRowsByIds(env, validIds.slice(offset, offset + 100), request));
    }
    return batches.flat();
  }
  const query = new URLSearchParams({
    select:
      'id,slug,status,updated_at,service_providers!inner(verification_status),service_categories!inner(is_active)',
    id: `in.(${validIds.join(',')})`,
    status: 'eq.published',
    'service_providers.verification_status': 'eq.verified',
    'service_categories.is_active': 'eq.true',
  });
  const path = '/rest/v1/service_listings';
  const { url, key, keyType } = dependencies(env, {
    requestPath: path,
    requestId: requestId(request),
  });
  const requestUrl = `${url}/rest/v1/service_listings?${query}`;
  if (requestUrl.length > 7_500) {
    console.error(
      JSON.stringify({
        event: 'seo-supabase-query-too-long',
        requestPath: path,
        listingCount: validIds.length,
        urlLength: requestUrl.length,
        requestId: requestId(request),
      }),
    );
    throw new Error('Publication check query URL exceeds safe length.');
  }
  let result;
  const startedAt = Date.now();
  try {
    console.info(
      JSON.stringify({
        event: 'seo-supabase-request-start',
        functionName: 'publishedRowsByIds',
        requestPath: path,
        requestId: requestId(request),
        listingCount: validIds.length,
        urlLength: requestUrl.length,
      }),
    );
    result = await fetch(requestUrl, {
      headers: supabaseHeaders(key, keyType),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    logException('seo-supabase-request-failed', error, {
      functionName: 'publishedRowsByIds',
      requestPath: path,
      listingCount: validIds.length,
      durationMs: Date.now() - startedAt,
      timeoutMs: 8_000,
      urlLength: requestUrl.length,
      requestId: requestId(request),
    });
    throw error;
  }
  if (!result.ok)
    throw await logSupabaseFailure(
      result,
      'publishedRowsByIds',
      path,
      validIds.length,
      Date.now() - startedAt,
      request,
    );
  console.info(
    JSON.stringify({
      event: 'seo-supabase-response',
      functionName: 'publishedRowsByIds',
      requestPath: path,
      httpStatus: result.status,
      durationMs: Date.now() - startedAt,
      listingCount: validIds.length,
      requestId: requestId(request),
    }),
  );
  const data = await result.json();
  if (!Array.isArray(data)) throw new Error('Publication check response was invalid.');
  return data;
}

function inventoryOptions() {
  return {
    select: 'id,parent_id,slug,name_en,name_ta,updated_at',
    is_active: 'eq.true',
    order: 'slug.asc,id.asc',
  };
}

function listingOptions() {
  return {
    select:
      'id,slug,category_id,title,description,published_at,updated_at,service_categories!inner(is_active),service_providers!inner(verification_status,display_name)',
    status: 'eq.published',
    'service_categories.is_active': 'eq.true',
    'service_providers.verification_status': 'eq.verified',
    slug: 'not.is.null',
    order: 'slug.asc,id.asc',
  };
}

function publicNewsOptions() {
  return {
    select:
      'id,slug,category_id,published_at,updated_at,content_type,news_categories!inner(is_active)',
    status: 'eq.published',
    content_type: 'neq.external',
    published_at: `lte.${new Date().toISOString()}`,
    'news_categories.is_active': 'eq.true',
    order: 'slug.asc,id.asc',
  };
}

function publicNewsVideoOptions() {
  return {
    select: 'id,slug,category_id,published_at,updated_at',
    status: 'eq.published',
    published_at: `lte.${new Date().toISOString()}`,
    order: 'slug.asc,id.asc',
  };
}

function newest(left, right) {
  if (!right) return left ?? null;
  if (!left) return right;
  return Date.parse(right) > Date.parse(left) ? right : left;
}

async function generateSitemapEntries(env, request) {
  const [categories, listings, newsCategories, newsArticles, newsVideos] = await Promise.all([
    fetchRows(env, 'service_categories', inventoryOptions(), request),
    fetchRows(env, 'service_listings', listingOptions(), request),
    fetchRows(
      env,
      'news_categories',
      {
        select: 'id,slug,name_en,name_ta,updated_at',
        is_active: 'eq.true',
        order: 'slug.asc,id.asc',
      },
      request,
    ),
    fetchRows(env, 'news_articles', publicNewsOptions(), request),
    fetchRows(env, 'news_videos', publicNewsVideoOptions(), request),
  ]);
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const listingCount = new Map();
  const categoryLastmod = new Map();
  const listingEntries = [];

  for (const listing of listings) {
    if (!isIndexablePublicListing(listing) || !LISTING_SLUG_PATTERN.test(listing.slug ?? ''))
      continue;
    listingEntries.push({
      path: `/services/${listing.slug}`,
      lastmod: listing.updated_at ?? listing.published_at ?? null,
    });

    let current = categoryById.get(listing.category_id);
    const visited = new Set();
    while (current && !visited.has(current.id)) {
      listingCount.set(current.id, (listingCount.get(current.id) ?? 0) + 1);
      categoryLastmod.set(
        current.id,
        newest(
          categoryLastmod.get(current.id) ?? current.updated_at,
          listing.updated_at ?? listing.published_at,
        ),
      );
      visited.add(current.id);
      current = current.parent_id ? categoryById.get(current.parent_id) : undefined;
    }
  }

  const categoryEntries = [];
  for (const category of categories) {
    if ((listingCount.get(category.id) ?? 0) < 1) continue;
    const parent = category.parent_id ? categoryById.get(category.parent_id) : undefined;
    const path = canonicalServiceCategoryPath(category, parent);
    if (path)
      categoryEntries.push({
        path,
        lastmod: categoryLastmod.get(category.id) ?? category.updated_at ?? null,
      });
  }

  const categoryNewsCount = new Map();
  const categoryNewsLastmod = new Map();
  const newsEntries = [];
  const newsVideoEntries = [];
  for (const article of newsArticles) {
    if (
      article.content_type === 'external' ||
      !NEWS_ARTICLE_SLUG.test(article.slug ?? '') ||
      article.news_categories?.is_active !== true ||
      !article.published_at ||
      Date.parse(article.published_at) > Date.now()
    )
      continue;
    newsEntries.push({
      path: `/news/${article.slug}`,
      lastmod: article.updated_at ?? article.published_at,
    });
    categoryNewsCount.set(
      article.category_id,
      (categoryNewsCount.get(article.category_id) ?? 0) + 1,
    );
    categoryNewsLastmod.set(
      article.category_id,
      newest(
        categoryNewsLastmod.get(article.category_id),
        article.updated_at ?? article.published_at,
      ),
    );
  }
  for (const video of newsVideos) {
    if (
      !NEWS_VIDEO_SLUG.test(video.slug ?? '') ||
      !video.published_at ||
      Date.parse(video.published_at) > Date.now()
    )
      continue;
    newsVideoEntries.push({
      path: `/news/videos/${video.slug}`,
      lastmod: video.updated_at ?? video.published_at,
    });
    if (video.category_id) {
      categoryNewsCount.set(video.category_id, (categoryNewsCount.get(video.category_id) ?? 0) + 1);
      categoryNewsLastmod.set(
        video.category_id,
        newest(categoryNewsLastmod.get(video.category_id), video.updated_at ?? video.published_at),
      );
    }
  }
  const newsCategoryEntries = newsCategories
    .filter(
      (category) =>
        (categoryNewsCount.get(category.id) ?? 0) > 0 &&
        NEWS_ARTICLE_SLUG.test(category.slug ?? ''),
    )
    .map((category) => ({
      path: `/news/category/${category.slug}`,
      lastmod: newest(category.updated_at, categoryNewsLastmod.get(category.id)),
    }));

  return [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...categoryEntries,
    ...listingEntries,
    ...newsCategoryEntries,
    ...newsEntries,
    { path: '/news/videos' },
    ...newsVideoEntries,
  ];
}

function sitemapIndexXml(pageCount) {
  const entries = Array.from(
    { length: pageCount },
    (_, index) => `  <sitemap><loc>${SITE_ORIGIN}/sitemap-${index + 1}.xml</loc></sitemap>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</sitemapindex>\n`;
}

async function serveSitemap(request, env, path) {
  const sitemapResponse = (body, status = 200) =>
    response(request.method === 'HEAD' ? null : body, status, 'application/xml; charset=utf-8');
  try {
    const entries = await generateSitemapEntries(env, request);
    const pageCount = Math.max(1, Math.ceil(entries.length / SITEMAP_PAGE_SIZE));
    if (path === '/sitemap.xml') {
      if (pageCount === 1) return sitemapResponse(buildSitemapXml(entries));
      return sitemapResponse(sitemapIndexXml(pageCount));
    }

    const match = /^\/sitemap-(\d+)\.xml$/.exec(path);
    if (!match) return sitemapResponse('Not found.', 404);
    const page = Number(match[1]);
    if (!Number.isSafeInteger(page) || page < 1 || page > pageCount)
      return sitemapResponse('Not found.', 404);
    const start = (page - 1) * SITEMAP_PAGE_SIZE;
    return sitemapResponse(buildSitemapXml(entries.slice(start, start + SITEMAP_PAGE_SIZE)));
  } catch (error) {
    logException('seo-sitemap-failed', error, {
      functionName: 'serveSitemap',
      requestPath: path,
      requestId: requestId(request),
    });
    return response(
      'Sitemap temporarily unavailable.',
      503,
      undefined,
      'SEO-SITEMAP-DEPENDENCY-503',
    );
  }
}

function normalizedPath(pathname, request) {
  try {
    return `/${pathname
      .split('/')
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment))
      .join('/')}`;
  } catch (error) {
    logException('seo-path-normalization-failed', error, {
      functionName: 'normalizedPath',
      requestPath: pathname,
      requestId: requestId(request),
    });
    return null;
  }
}

function detailRoute(path) {
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 3 && segments[0] === 'services' && segments[2] === 'index.html') {
    segments.pop();
  }
  if (
    segments.length === 2 &&
    segments[0] === 'services' &&
    LISTING_SLUG_PATTERN.test(segments[1])
  ) {
    return { column: 'slug', value: segments[1] };
  }
  if (segments.length === 2 && segments[0] === 'providers' && UUID_PATTERN.test(segments[1])) {
    return { column: 'id', value: segments[1] };
  }
  return null;
}

function newsSlugRoute(path) {
  const segments = path.split('/').filter(Boolean);
  return segments.length === 2 && segments[0] === 'news' && NEWS_ARTICLE_SLUG.test(segments[1])
    ? segments[1]
    : null;
}

function newsVideoSlugRoute(path) {
  const match = /^\/news\/videos\/([a-z0-9-]+)$/.exec(path);
  return match && NEWS_VIDEO_SLUG.test(match[1]) ? match[1] : null;
}

async function publishedNewsVideo(env, slug, request) {
  const rows = await fetchRows(
    env,
    'news_videos',
    {
      select: 'id,slug,status,published_at',
      slug: `eq.${slug}`,
      status: 'eq.published',
      published_at: `lte.${new Date().toISOString()}`,
      limit: '1',
    },
    request,
  );
  return rows[0] ?? null;
}

async function publishedNewsDetail(env, slug, request) {
  const rows = await fetchRows(
    env,
    'news_articles',
    {
      select: 'id,slug,status,published_at,content_type,news_categories!inner(is_active)',
      slug: `eq.${slug}`,
      status: 'eq.published',
      content_type: 'neq.external',
      published_at: `lte.${new Date().toISOString()}`,
      'news_categories.is_active': 'eq.true',
      limit: '1',
    },
    request,
  );
  return rows[0] ?? null;
}

async function publishedNewsRedirect(env, slug, request) {
  const rows = await fetchRows(
    env,
    'news_slug_redirects',
    {
      select:
        'old_slug,news_articles!inner(slug,status,published_at,content_type,news_categories!inner(is_active))',
      old_slug: `eq.${slug}`,
      'news_articles.status': 'eq.published',
      'news_articles.content_type': 'neq.external',
      'news_articles.published_at': `lte.${new Date().toISOString()}`,
      'news_articles.news_categories.is_active': 'eq.true',
      limit: '1',
    },
    request,
  );
  const canonicalSlug = rows[0]?.news_articles?.slug;
  return typeof canonicalSlug === 'string' && NEWS_ARTICLE_SLUG.test(canonicalSlug)
    ? canonicalSlug
    : null;
}

async function publicNewsCategoryHasStories(env, slug, request) {
  const rows = await fetchRows(
    env,
    'news_articles',
    {
      select: 'id,content_type,news_categories!inner(slug,is_active)',
      status: 'eq.published',
      content_type: 'neq.external',
      published_at: `lte.${new Date().toISOString()}`,
      'news_categories.slug': `eq.${slug}`,
      'news_categories.is_active': 'eq.true',
      limit: '1',
    },
    request,
  );
  return rows.length > 0;
}

async function publishedDetail(env, route, request) {
  const query = new URLSearchParams({
    select:
      'id,slug,status,service_providers!inner(verification_status),service_categories!inner(is_active)',
    [route.column]: `eq.${route.value}`,
    status: 'eq.published',
    'service_providers.verification_status': 'eq.verified',
    'service_categories.is_active': 'eq.true',
    limit: '1',
  });
  const path = '/rest/v1/service_listings';
  const { url, key, keyType } = dependencies(env, {
    requestPath: path,
    requestId: requestId(request),
  });
  const requestUrl = `${url}/rest/v1/service_listings?${query}`;
  let result;
  const startedAt = Date.now();
  try {
    console.info(
      JSON.stringify({
        event: 'seo-supabase-request-start',
        functionName: 'publishedDetail',
        requestPath: path,
        requestId: requestId(request),
        listingCount: 1,
        urlLength: requestUrl.length,
      }),
    );
    result = await fetch(requestUrl, {
      headers: supabaseHeaders(key, keyType),
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    logException('seo-supabase-request-failed', error, {
      functionName: 'publishedDetail',
      requestPath: path,
      listingCount: 1,
      durationMs: Date.now() - startedAt,
      timeoutMs: 8_000,
      urlLength: requestUrl.length,
      requestId: requestId(request),
    });
    throw error;
  }
  if (!result.ok)
    throw await logSupabaseFailure(
      result,
      'publishedDetail',
      path,
      1,
      Date.now() - startedAt,
      request,
    );
  console.info(
    JSON.stringify({
      event: 'seo-supabase-response',
      functionName: 'publishedDetail',
      requestPath: path,
      httpStatus: result.status,
      durationMs: Date.now() - startedAt,
      listingCount: 1,
      requestId: requestId(request),
    }),
  );
  const rows = await result.json();
  if (!Array.isArray(rows)) throw new Error('Publication check response was invalid.');
  return rows[0] ?? null;
}

function collectListingIds(value, output = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) collectListingIds(item, output);
    return output;
  }
  if (!value || typeof value !== 'object') return output;

  if (
    typeof value.id === 'string' &&
    UUID_PATTERN.test(value.id) &&
    value.status === 'published' &&
    typeof value.slug === 'string' &&
    value.service_providers &&
    typeof value.service_providers === 'object'
  ) {
    output.add(value.id);
  }
  if (typeof value.listingId === 'string' && UUID_PATTERN.test(value.listingId))
    output.add(value.listingId);
  for (const nested of Object.values(value)) collectListingIds(nested, output);
  return output;
}

function listingState(html, request, path) {
  const match =
    /<script\b(?=[^>]*\bid=["']ng-state["'])(?=[^>]*\btype=["']application\/json["'])[^>]*>([\s\S]*?)<\/script>/i.exec(
      html,
    );
  if (!match) return { ids: [], foundState: false, valid: true };
  try {
    const state = JSON.parse(match[1]);
    return { ids: [...collectListingIds(state)], foundState: true, valid: true };
  } catch (error) {
    logException('seo-prerender-state-parse-failed', error, {
      functionName: 'listingState',
      requestPath: path,
      requestId: requestId(request),
    });
    return { ids: [], foundState: true, valid: false };
  }
}

function hasHomepageCanonical(html) {
  return /<link\b(?=[^>]*\brel=["']canonical["'])(?=[^>]*\bhref=["']https:\/\/cdm360\.in\/?["'])[^>]*>/i.test(
    html,
  );
}

function clientRenderedFallback(html, path) {
  const safeHtml = html
    .replace(
      /<script\b(?=[^>]*\bid=["']ng-state["'])[^>]*>[\s\S]*?<\/script>/gi,
      '',
    )
    .replace(/<app-root\b[^>]*>[\s\S]*?<\/app-root>/i, '<app-root></app-root>')
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, '<title>CDM 360 | Community Directory</title>')
    .replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, '')
    .replace(/<meta\b(?=[^>]*\bname=["'](?:description|robots)["'])[^>]*>/gi, '');
  const metadata = `<meta name="description" content="Explore verified local services on CDM 360."><meta name="robots" content="noindex, follow"><link rel="canonical" href="${SITE_ORIGIN}${path}">`;
  return safeHtml.replace(/<\/head>/i, `${metadata}</head>`);
}

function isKnownSpaRoute(path) {
  if (STATIC_PATHS.includes(path) || path === '/index.html') return true;
  if (path === '/beta' || path === '/community-hub') return true;
  if (
    /^\/(?:account|admin|auth|my-submissions|my-lodging-inquiries|my-service-requests|provider|business|service-search)(?:\/|$)/.test(
      path,
    )
  )
    return true;
  if (/^\/(?:services|businesses|essential-services|jobs|tourism|marketplace|help|offers|instant-services)$/.test(path))
    return true;
  if (/^\/services\/[a-z0-9-]+(?:\/[a-z0-9-]+){0,2}$/.test(path)) return true;
  if (/^\/(?:providers|jobs|help|tourism)\/[a-z0-9-]+$/.test(path)) return true;
  if (/^\/properties\/details\/[a-z0-9-]+$/.test(path)) return true;
  if (path === '/news' || /^\/news\/category\/[a-z0-9-]+$/.test(path)) return true;
  if (path === '/news/videos' || newsVideoSlugRoute(path)) return true;
  if (newsSlugRoute(path)) return true;
  if (
    /^\/marketplace\/(?:sell|edit\/[^/]+|my-listings|favourites|my-enquiries|item\/[^/]+\/[^/]+|category\/[^/]+)$/.test(
      path,
    )
  )
    return true;
  return false;
}

async function validateRenderedHtml(env, request, responseFromAssets, path) {
  const startedAt = Date.now();
  const contentType = responseFromAssets.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('text/html')) return responseFromAssets;

  let html = await responseFromAssets.text();
  let parsed = listingState(html, request, path);
  const route = detailRoute(path);
  const newsSlug = newsSlugRoute(path);
  const newsVideoSlug = newsVideoSlugRoute(path);
  const newsCategorySlug = /^\/news\/category\/([a-z0-9-]+)$/.exec(path)?.[1] ?? null;
  let usedClientFallback = false;
  const listingLinkPresent =
    /href=["']\/services\/[a-z0-9-]+-[a-f0-9]{8}(?:[/?#"])/i.test(html) ||
    /href=["']\/providers\/[0-9a-f]{8}-[0-9a-f-]{27}(?:[/?#"])/i.test(html);
  if (!parsed.valid || (listingLinkPresent && !parsed.foundState && !route)) {
    const diagnosticCode = 'SEO-HTML-STATE-503';
    logDiagnostic(diagnosticCode, request, path);
    return response('Page data could not be safely verified.', 503, undefined, diagnosticCode);
  }

  try {
    if (newsCategorySlug && !(await publicNewsCategoryHasStories(env, newsCategorySlug, request))) {
      return response('Not found.', 404);
    }
    if (newsSlug) {
      const published = await publishedNewsDetail(env, newsSlug, request);
      if (!published) {
        const redirectSlug = await publishedNewsRedirect(env, newsSlug, request);
        if (redirectSlug) {
          return new Response(request.method === 'HEAD' ? null : 'Article URL changed.', {
            status: 301,
            headers: {
              Location: `${SITE_ORIGIN}/news/${redirectSlug}`,
              'Cache-Control': 'no-store, max-age=0',
              'CDN-Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
              'Referrer-Policy': 'strict-origin-when-cross-origin',
            },
          });
        }
        return response('Not found.', 404);
      }
      if (published.slug !== newsSlug) return response('Not found.', 404);
    }
    if (newsVideoSlug) {
      const published = await publishedNewsVideo(env, newsVideoSlug, request);
      if (!published) return response('Not found.', 404);
    }
    if (route) {
      const published = await publishedDetail(env, route, request);
      if (!published) return response('Not found.', 404);
      if (
        (parsed.ids.length && !parsed.ids.includes(published.id))
        || (listingLinkPresent && !parsed.foundState)
      ) {
        // Provider-ID URLs are legacy aliases. If their static asset is stale
        // or the SPA fallback supplied unrelated listing state, use the
        // canonical slug asset only after the live RLS-backed check above.
        // Revalidate that HTML recursively; never return unchecked content.
        if (route.column === 'id' && LISTING_SLUG_PATTERN.test(published.slug ?? '')) {
          const canonicalUrl = new URL(request.url);
          canonicalUrl.pathname = `/services/${published.slug}`;
          let canonicalAsset;
          try {
            canonicalAsset = await env.ASSETS.fetch(new Request(canonicalUrl, request));
          } catch (error) {
            logException('seo-canonical-asset-fetch-failed', error, {
              functionName: 'validateRenderedHtml',
              requestPath: canonicalUrl.pathname,
              requestId: requestId(request),
            });
            return response(
              'Page temporarily unavailable.',
              503,
              undefined,
              'SEO-PUBLICATION-CHECK-503',
            );
          }
          if (canonicalAsset.status === 503) {
            return response(
              'Page temporarily unavailable.',
              503,
              undefined,
              'SEO-PUBLICATION-CHECK-503',
            );
          }
          return validateRenderedHtml(
            env,
            new Request(canonicalUrl, request),
            canonicalAsset,
            canonicalUrl.pathname,
          );
        }
        html = clientRenderedFallback(html, path);
        parsed = { ids: [], foundState: false, valid: true };
        usedClientFallback = true;
      }
    }

    if (parsed.ids.length) {
      const currentlyPublished = await publishedRowsByIds(env, parsed.ids, request);
      const ids = new Set(currentlyPublished.map((listing) => listing.id));
      if (parsed.ids.some((id) => !ids.has(id))) {
        if (route) return response('Not found.', 404);
        html = clientRenderedFallback(html, path);
        parsed = { ids: [], foundState: false, valid: true };
        usedClientFallback = true;
      }
    }
  } catch (error) {
    logException('seo-html-validation-failed', error, {
      functionName: 'validateRenderedHtml',
      requestPath: path,
      listingCount: parsed.ids.length,
      durationMs: Date.now() - startedAt,
      requestId: requestId(request),
    });
    return response('Page temporarily unavailable.', 503, undefined, 'SEO-PUBLICATION-CHECK-503');
  }

  if (path !== '/' && hasHomepageCanonical(html) && !isKnownSpaRoute(path)) {
    return response('Not found.', 404);
  }

  const headers = new Headers(responseFromAssets.headers);
  headers.set('Cache-Control', 'no-store, max-age=0');
  headers.set('CDN-Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Add only the specific resource type needed for click-to-play YouTube embeds.
  const youtubeFramePolicy = "frame-src 'self' https://www.youtube-nocookie.com";
  const existingCsp = headers.get('Content-Security-Policy');
  if (!existingCsp) {
    headers.set('Content-Security-Policy', `${youtubeFramePolicy};`);
  } else {
    // Extend only frame-src in each existing policy; all other CSP directives stay intact.
    const policies = existingCsp.split(',').map((policy) => {
      const directives = policy
        .split(';')
        .map((directive) => directive.trim())
        .filter(Boolean);
      const frameIndex = directives.findIndex((directive) => /^frame-src(?:\s|$)/i.test(directive));
      if (frameIndex >= 0) {
        const allowed = new Set(directives[frameIndex].split(/\s+/).slice(1));
        allowed.add("'self'");
        allowed.add('https://www.youtube-nocookie.com');
        directives[frameIndex] = `frame-src ${[...allowed].join(' ')}`;
      } else {
        directives.push(youtubeFramePolicy);
      }
      return `${directives.join('; ')};`;
    });
    headers.set('Content-Security-Policy', policies.join(', '));
  }
  if (path !== '/' && hasHomepageCanonical(html)) {
    // Cloudflare's SPA fallback serves the homepage document for routes without
    // a matching prerender. Do not let that shell appear indexable at another
    // URL while Angular has not yet corrected its route-specific metadata.
    headers.set('X-Robots-Tag', 'noindex, follow');
  }
  if (usedClientFallback) headers.set('X-Robots-Tag', 'noindex, follow');
  return new Response(request.method === 'HEAD' ? null : html, {
    status: responseFromAssets.status,
    statusText: responseFromAssets.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = normalizedPath(url.pathname, request);
    if (!path) return response('Bad request.', 400);
    if (path === '/sitemap.xml' || /^\/sitemap-\d+\.xml$/.test(path)) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed.', {
          status: 405,
          headers: { Allow: 'GET, HEAD' },
        });
      }
      return serveSitemap(request, env, path);
    }

    const assets = env.ASSETS;
    if (!assets || typeof assets.fetch !== 'function') {
      const diagnosticCode = 'SEO-ASSETS-BINDING-503';
      logDiagnostic(diagnosticCode, request, path);
      return response('Static assets are unavailable.', 503, undefined, diagnosticCode);
    }
    let assetResponse;
    try {
      assetResponse = await assets.fetch(request);
    } catch (error) {
      logException('seo-assets-fetch-failed', error, {
        functionName: 'fetch',
        requestPath: path,
        requestId: requestId(request),
      });
      return response(
        'Static assets are temporarily unavailable.',
        503,
        undefined,
        'SEO-ASSETS-FETCH-503',
      );
    }
    if (assetResponse.status === 503) {
      const diagnosticCode = 'SEO-ASSETS-UPSTREAM-503';
      logDiagnostic(diagnosticCode, request, path);
      const headers = new Headers(assetResponse.headers);
      headers.set('X-CDM-Diagnostic-Code', diagnosticCode);
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      return new Response(request.method === 'HEAD' ? null : assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }
    return validateRenderedHtml(env, request, assetResponse, path);
  },
};
