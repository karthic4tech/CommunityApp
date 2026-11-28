# SEO Worker gateway: setup and release

## What it does

`workers/seo-gateway.mjs` runs before Cloudflare Static Assets (`run_worker_first`):

- `/sitemap.xml` builds the sitemap on demand from the existing approved landing/tourism paths and current Supabase public/RLS-filtered categories/listings. It shares the existing thin-content eligibility and canonical XML builders. It returns `503` on inventory/configuration failure and sets `no-store`; no sitemap cache can retain an unpublished URL.
- Listing detail HTML is returned only after a live RLS-backed publication/verification/category check. Unpublished or inaccessible detail routes return `404`; status-service failures return `503`.
- HTML containing listing records in Angular TransferState is checked against current eligibility before the body is returned. Stale aggregate pages fail closed with `503` rather than disclosing stale HTML. These HTML responses are `no-store`.
- Requests for static resources without HTML do not contain a listing-status association and pass through to the asset binding.

This does **not** revoke images/files whose URLs point directly to Supabase Storage. The existing `cdm360-public-media` bucket is public; those objects remain available at their storage URL until removed or the storage architecture changes. That is a production blocker if unpublishing is expected to revoke listing media immediately. External search-engine caches also cannot be erased instantaneously.

There is no durable publication queue in this design: sitemap changes are reflected on the next request. The Worker does not rebuild prerendered HTML. For edits that leave a listing eligible, an existing prerender may still be served with old metadata/content until rebuilt; the Worker only enforces current publication eligibility, not arbitrary freshness/version equality. For unpublish/delete, it blocks the old listing HTML. A future private build runner can restore fresh rich HTML, but is optional for sitemap freshness. No automatic retry queue or admin operational dashboard is included.

## Bindings

Required Cloudflare Worker bindings:

| Name | Value |
|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` for the existing production Supabase project |
| `SUPABASE_ANON_KEY` | Existing publishable/anon key only; **never** a service-role key |
| `ASSETS` | Bound by `wrangler.jsonc` to `dist/community-app/browser` |

The project URL and publishable key are intentionally public elsewhere in Angular. Binding them to the Worker keeps the request-time origin out of browser code changes and does not grant elevated Supabase privileges; RLS remains authoritative. Set secrets using the owner-approved Cloudflare account and CLI, without putting values in source control:

```powershell
npx wrangler secret put SUPABASE_URL --config wrangler.jsonc
npx wrangler secret put SUPABASE_ANON_KEY --config wrangler.jsonc
```

Wrangler prompts for each value. Confirm `wrangler whoami`, account, Worker name, custom-domain route and production environment with the owner before setting bindings or deploying. No Cloudflare credentials were present or used for this work.

## Local verification and release

Use Node 24 (`.nvmrc`), install locked dependencies, and build:

```powershell
npm ci
npm test -- --watch=false
npm run test:sitemap
npm run build
npx wrangler deploy --dry-run --config wrangler.jsonc
```

After owner-approved secrets and target confirmation:

```powershell
npx wrangler deploy --config wrangler.jsonc
```

This production command was **not run**. Confirm deployment route coverage for `cdm360.in/*` and that Worker execution precedes cached/static responses. Do not enable a Cache Rule that caches HTML or sitemap responses from this Worker.

## Staging checks before production

1. Verify `/sitemap.xml` is valid XML, has unique canonical HTTPS URLs, includes current eligible new listings, excludes unpublished/deleted/suspended/thin listings, preserves both legitimate auto-rickshaw providers, and returns `503` if the Supabase binding is deliberately invalid.
2. Publish, edit, unpublish, delete and republish a test listing. Re-fetch sitemap and direct detail URL after each action; expected statuses are `200` for eligible listing, `404` for unpublished/inaccessible detail, and `503` on upstream failure.
3. Fetch detail and aggregate/category/home routes with JavaScript disabled and inspect raw HTML, TransferState, JSON-LD, public contacts and cached response headers. Force an old/stale cached asset fixture and verify its status check still runs.
4. Request old direct paths, `/index.html` detail variants, provider-ID routes and legacy aliases. Verify no removed business snippet or contact survives.
5. Test every public media object URL after unpublish. Current public-bucket URLs are expected to remain reachable unless removed; do not claim this requirement passes until an owner-approved storage policy closes that exposure.
6. Confirm Worker logs/alerting, Supabase quota headroom, sitemap response latency, analytics consent/route behavior and Search Console sitemap fetch.

## Rollback

Use the owner-approved Cloudflare deployment history to roll back the Worker/static asset release. If rolling back to the asset-only configuration, recognize that request-time listing takedown protection disappears and disable the release or restore a verified guard before serving stale prerenders. No database migration is part of this Worker change. Removing public Storage objects is a separate destructive media operation and must follow the approved retention/recovery process.
