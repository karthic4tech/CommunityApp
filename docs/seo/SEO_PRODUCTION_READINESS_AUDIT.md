# CDM 360 Advanced SEO production-readiness audit

**Audit date:** 2026-11-28  
**Repository used:** `C:\projects\CommunityApp` (`C:\tmp\community-app` was absent)  
**Production target:** `https://cdm360.in/`  
**Deployment performed:** No

## Verdict

**Not ready for production.** A local Cloudflare Worker gateway now provides request-time sitemap generation and fails closed on stale listing HTML, but it has not been deployed or tested against the production Cloudflare route. Direct Supabase Storage URLs remain outside the Worker’s control, and there is no operational admin dashboard/retry queue. The local duplicate-title issue was not a genuine duplicate listing: the records are two independently published/verified providers (Viji and Satheesh), with separate provider/listing IDs, descriptions, public contact records and temple-street locations. The local implementation keeps both indexable and builds provider/location-qualified SEO titles. These corrections remain undeployed.

The local Wrangler configuration now runs `workers/seo-gateway.mjs` before static assets. Sitemap requests read the current public/RLS-filtered Supabase inventory without caching. HTML requests inspect prerendered Angular state and verify embedded listing IDs against current publication eligibility before returning the body; listing detail routes also get an explicit live check and return 404 when absent. A stale aggregate page containing a removed listing fails closed with 503. This is local code, not proof of a deployed edge guard. No CI/CD workflow, deployment credential, publication outbox, or admin operational status panel exists.

## Repository and deployment findings

- Angular 21 standalone app, lazy routes, SSR/prerender and hydration are already configured.
- Repository target is Cloudflare Workers Static Assets (`wrangler.jsonc`); it is not independently verified as the live account/route. The config now names the Worker entry point and `ASSETS` binding with `run_worker_first`; the SPA asset fallback remains behind the Worker.
- `package.json` builds the prerender, sitemap and generated SEO registries at build time with anonymous Supabase public reads.
- No GitHub Actions, Cloudflare build hook, SEO-related scheduled job, or SEO Edge Function was found. Existing Edge Functions handle unrelated admin/import/search workflows.
- No `pg_cron`, `pg_net`, publication outbox/queue, database HTTP trigger, or SEO-specific migration was found. The existing RLS migration gates live anonymous reads by listing `published`, provider `verified`, category/location active, and contact `is_public`.
- A local Worker sitemap/HTML gate was added, but no live deployment, route binding, cache rule or production secret binding was verified. Dynamic sitemap is intentionally uncached so changes take effect on the next request; it is not a full SSR service.
- The root and public directory data use existing Supabase public/RLS-filtered reads. The local generator filters active categories, published listings, verified providers and routable slugs.
- Unknown routes are still served by the Cloudflare SPA fallback as HTTP 200. A legacy category alias returns 200 with a nested canonical, not an HTTP 301.

### Automation status by content event

| Content event | Regenerates/deploys sitemap automatically? | Current behavior |
|---|---|---|
| Business approved/updated | **No** | Included on next successful build if its associated service listing is published, verified and indexable. |
| Business unpublished/deleted | **No** | Removed from next generated snapshot; existing static assets can remain until deployment/cache invalidation. |
| Category changed | **No** | Category paths/links update on next build; aliases can remain accessible through SPA routes. |
| Service listing approved | **No** | Included on next successful build if content/indexability policy passes. |
| Tourism guide published | **No event system** | The two reviewed guides are source-controlled and generated on build. There is no editorial database or publication workflow. |

I did not add an unattended production deploy schedule: no CI/deploy credentials or existing release pipeline were present, and the prior scope prohibits automatic production deployment without approval. A private build trigger plus deploy/cache invalidation is a required infrastructure follow-up. See [`SEO_SITEMAP_AUTOMATION.md`](SEO_SITEMAP_AUTOMATION.md).

**Automation choice:** with the Worker deployed, sitemap freshness is request-time; a listing publish/edit/unpublish does not require a build, event queue, or cache purge for `/sitemap.xml`. HTML freshness is not regenerated: the Worker checks published IDs and fails closed instead of returning stale listing-containing prerendered HTML. Therefore a removed listing route returns 404; an aggregate stale page returns 503 until regenerated. Adding a durable outbox/build/purge workflow is optional for recovering normal HTML freshness and would need owner-approved CI credentials, secrets, retries, and operational visibility. It is not implemented here.

## Sitemap verification

- Live sitemap response: **200 `application/xml`**, 53 unique URLs.
- Local `public/sitemap.xml`: **53 unique URLs** after retaining both legitimate provider listings.
- All six original URLs remain; both tourism guide paths are in both snapshots.
- Both auto-rickshaw records are eligible and indexable. Their local generated titles include their respective public provider names and location; they remain distinct URLs and records.
- The full 53-URL live inventory and per-URL HTTP results are in [`SEO_URL_VALIDATION.md`](SEO_URL_VALIDATION.md).
- Local sitemap XML builder checks uniqueness, public route-family membership, production HTTPS host, query/fragment rejection, XML escaping and 50,000 URL / 50 MB limits. Last-modified fields use real database timestamps only.
- Legacy `/services/category/hotels` is **not** in the sitemap; it resolves 200 with canonical `/services/food-restaurant-services/hotels`. No host 301 rule is configured.
- Local schema/public-data policy cannot prove that every title or description is editorially unique or that a row remains published after a build snapshot. Human content review and the next deploy remain necessary.

## Tamil and English SEO status

- Production HTML from all 53 live sitemap URLs had `lang="ta-IN"` during the check.
- The language switcher is client-side. It changes visible content and metadata on the same URL; it does **not** create independently crawlable English/Tamil URLs.
- No reciprocal `hreflang` is emitted, appropriately, because separate translated URLs do not exist. Canonicals self-reference the single stable route; no empty Tamil aliases are generated.
- No auto-redirect based on browser language or crawler identity is implemented.
- The two new tourism guides contain English and Tamil editorial text on the same route. Tamil is the prerendered initial language; a saved English preference is restored after hydration.
- `LanguageService` changes `document.documentElement.lang` to `ta-IN`/`en-IN`; route components reactively update SEO metadata and localized headings/text. The checked static prerenders start in Tamil and display Tamil navigation/consent/H1 content, so their initial `lang="ta-IN"` is consistent. Browser preference restoration and interactive language switching were covered only by unit-level service/component tests, not by a real-browser/JS-disabled E2E run.
- The language audit found the homepage hero H1 remained English while its initial document/metadata were Tamil. The homepage H1 and hero description are now language-aware; a regression test checks Tamil initial language/title/H1/description and English switching/title/H1/document language. This is verified at unit and prerender-source level, not in a real browser.
- English-only search landing pages cannot be submitted as equivalent English/Tamil URL pairs until a distinct localized route strategy and complete translated content are approved.

## Structured data

Local production build inspection across **74 prerendered HTML files** found:

- 143 JSON-LD blocks parsed as valid JSON.
- No duplicate defined entity IDs within a rendered page.
- No `aggregateRating` or `review` properties.
- No raw script-closing/script-like content in JSON-LD.
- Organization and WebSite are global, singleton JSON-LD nodes. BreadcrumbList is page-specific.
- Service details use stable service/provider IDs and context-appropriate types where the category supports them (Hotel, Restaurant, Electrician, AutoRepair, LocalBusiness); Organization is the fallback. The two destination guides use WebPage/TouristAttraction.
- Ratings, reviews, schedules, fares, availability and other unsupported claims are not fabricated.

No external Schema.org Validator or Google Rich Results Test was run. Syntactic inspection does not establish eligibility for search enhancements.

## GA4/GTM regression

- Source and local build still use **GTM-5FG93SJC** and **G-WWQX1NRF3W**; no old container ID or direct `gtag.js` integration was found.
- The GTM loader remains browser-only, production-origin-limited, asynchronous, single-injection and consent-gated. Prerendered landing HTML contains no static GTM/GA script or noscript fallback.
- Angular NavigationEnd remains the only manual page-view source, with navigation-ID deduplication, sanitized paths/referrers and route-state gating.
- Six priority landing routes and the two new tourism guides are page-view eligible. The guides also use the existing `tourism_page_view` event. A safe `service_category_view` event was added for active public category pages.
- Admin, account, auth, search-helper and private submission/inquiry routes are excluded by app eligibility. Parameters remain allowlisted and omit customer values.
- Existing supported service contact, lodging enquiry, job contact, and promoted marketplace events remain tied to existing workflows. WhatsApp uses `service_contact_click` with `contact_method=whatsapp`.
- No dedicated business-profile page, cab quote flow, or partner-confirmed booking workflow exists; corresponding `business_profile_view`, `cab_enquiry_submitted`, and `booking_confirmed` are not emitted. The existing provider form now emits `business_registration_completed` for a newly persisted business-type submission, and `service_registration_completed` for individual/organisation types; neither event implies moderation approval.
- GTM/GA4 remote tag configuration and automatic-event settings cannot be inspected from this repository. The owner reports a published GTM v2 and GA4 Realtime activity; current settings were not verified in Preview/Tag Assistant. Follow [`GA4_IMPLEMENTATION.md`](../analytics/GA4_IMPLEMENTATION.md), especially `send_page_view=false`, route-state/consent conditions on GA4 event tags, and disabled overlapping Enhanced Measurement.

## Security audit results

- No database migration, Supabase write, service-role key, paid API, or new public privileged operation was introduced.
- Sitemap inventory queries use the existing public publishable key and RLS-filtered data and do not select enquiry/customer/auth rows or contact values. However, prerendered public listing pages include explicitly public listing fields/contacts in HTML and Angular TransferState; those are public by application policy, not private form data.
- The build output scan found no `SUPABASE_SERVICE_ROLE_KEY`, `service_role`, secret-key pattern, or obsolete GTM container identifier in browser JS/HTML. A single expected GTM loader URL is present in the lazy application code; no landing HTML embeds it.
- Sitemap paths are canonicalized to the fixed `https://cdm360.in` origin and XML-escaped. JSON-LD escapes `<`, `>`, and `&` before insertion. Slugs are checked against conservative patterns. No SEO admin endpoint or regeneration action exists to privilege-escalate.
- Every live sitemap URL is public by design; no token/query/private route was present in the sitemap. A semantic/manual PII audit of all published business content was not performed. Existing explicitly public business contact information may appear in public listings.
- **Residual risk:** static prerendering is a snapshot; unpublishing is not immediate until redeploy/cache invalidation. This is not an RLS bypass, but it is an operational takedown delay.
- Parsed Angular TransferState from all 74 local prerendered HTML documents: 74 valid state payloads, no state keys matching auth/session/token/profile/user/customer/enquiry/booking/submission. Public service records do carry selected listing fields and contacts explicitly flagged public; after unpublishing, previously deployed HTML can retain them until hosting invalidation. The audit did not classify the real-world identity of every published contact.

### Unpublished-content protection status — **PARTIAL / release blocker**

- Existing anonymous RLS policies stop subsequent PostgREST listing reads when listing status is not `published`, provider verification is not `verified`, category/location is inactive, or a contact is not public. This is database-source protection, not proof that all search paths or already-deployed HTML are immediately revoked.
- Local Worker gates static HTML and listing-detail routes before returning prerendered content; unpublished/inaccessible detail is 404, a stale aggregate HTML snapshot is 503, and a failed status check is 503. It sets `no-store` response headers. These are unit/local-worker checks only, not production verification.
- The media bucket `cdm360-public-media` is configured public by the existing migration. Direct Supabase Storage URLs bypass this Worker and can remain accessible after a listing is unpublished unless the object is removed or the storage design is changed. This mandatory direct-asset takedown requirement is **not solved**.
- Public PostgREST/RLS reads are still client-accessible by application design; they stop returning nonpublished listing rows, but do not revoke already downloaded data or public bucket objects.
- External search-engine caches cannot be removed instantaneously. Production must verify Worker routing ahead of all static HTML/cache paths, test stale CDN responses and JS-disabled requests, and establish an approved asset-removal/retention policy.

## Performance results

The environment has no Chrome/Chromium/Edge executable, Lighthouse, Playwright, or Puppeteer installed. I did **not** install a browser or claim Lighthouse/CWV scores. CrUX/field INP is not available here.

One unauthenticated Node `fetch` sample per production route (Cloudflare cache HIT; not a browser metric):

| Route | Status | HTML bytes | Time to response headers | Body download |
|---|---:|---:|---:|---:|
| `/` | 200 | 315,133 | 267 ms | 39 ms |
| `/services` | 200 | 245,501 | 79 ms | 9 ms |
| `/tourism` | 200 | 295,318 | 79 ms | 12 ms |
| `/tourism/nataraja-temple-guide` | 200 | 71,740 | 80 ms | 3 ms |
| `/tourism/pichavaram-mangrove-forest` | 200 | 72,251 | 82 ms | 4 ms |
| `/services/category/food-restaurant-services` | 200 | 199,487 | 76 ms | 11 ms |
| `/businesses` | 200 | 79,099 | 64 ms | 9 ms |
| `/services/hotel-saradharam-b6bf31a2` | 200 | 236,336 | 72 ms | 11 ms |

These timings are single network observations, not LCP, CLS, INP, Lighthouse, or reproducible lab scores. Final build initial bundle is **981.25 kB raw / 198.43 kB estimated transfer**, over the 550 kB warning budget. The initial CSS output is mainly Bootstrap 5 (`232,111` source bytes), Bootstrap Icons (`87,008`), and global app styles (`18,660`); initial JS is Angular/application/shared dependencies. Lazy feature routes remain split. Component style warnings are from `tourism.component.scss` (~24.3 kB source), `home-beta.component.scss` (~24.9 kB), `community-hub.component.scss` (~13.6 kB), `account.component.scss` (~15.8 kB), `services.component.scss` (~13.6 kB), and the named inline component styles in the build output. Threshold is 12 kB warning/24 kB error. No component style extraction/refactor was made because it is unrelated/risky without visual E2E coverage.

The installed system runtime is Node **26.13.1**, unsupported by Angular 21. Node **24.22.3** was fetched ephemerally via `npm exec` and used for the latest full unit test suite, sitemap/Worker tests, build and Wrangler dry-run. The Node 24 build completed; bundle/style budget warnings remain.

## Original master-scope status

| Requirement area | Status | Notes |
|---|---|---|
| Phase-zero repository/schema/hosting audit | **Completed** | Findings and baseline are in `SEO_AUDIT.md`; no production DB mutation. |
| Central SEO metadata/canonical/robots/JSON-LD | **Completed / partial** | Existing `SeoService` reused; locale metadata and structured-data escaping improved. No separate override resolver or hreflang because there are no locale URL pairs. |
| SSR/prerender | **Completed for current route inventory** | 74 static routes build and render meaningful initial HTML. Dynamic data is a build-time snapshot, not request-time freshness. |
| Tourism growth pages | **Partially completed** | Tourism hub plus two source-checked bilingual guides. Other proposed hotel, cab and itinerary routes remain unpublished pending unique content/source approval. |
| Category SEO | **Partially completed** | Existing category routes canonicalized and indexability uses eligible listing inventory. No every-category × locality pages or exhaustive editorials. |
| Business-profile SEO | **Partially completed** | Business directory links to public service listings; no separate stable business profile route or provider slug model. |
| Tamil/English SEO | **Partially completed** | `ta-IN`/`en-IN` metadata and same-URL localized content. No independent locale URLs/hreflang. |
| Dynamic sitemap | **Implemented locally / not deployed** | Worker generates on demand from current RLS-filtered inventory and approved static paths; local live query returned 53 unique URLs. Requires Worker secrets/route configuration and production verification. |
| Admin SEO management | **Not implemented** | No `/admin/seo`, title/description editor, audit metrics, or protected regeneration action. |
| Structured data | **Partially completed** | Existing global/page JSON-LD plus service and tourism entities. No individual JobPosting route or external validator run. |
| Analytics | **Partially completed** | Consent, route restrictions, GTM IDs and supported workflows preserved; manual GTM tags/route conditions/Enhanced Measurement not remotely verified. |
| Security | **Partially completed** | No new DB/privilege change; public RLS, path/XML/JSON-LD protections checked. Static takedown/cache-delay risk remains. |
| Performance | **Partially completed** | Build and HTTP sample measured. No browser/Lighthouse/CWV lab/field metrics available. |
| Admin/auth/service/job/marketplace regression | **Partially tested** | 153 unit tests pass. No browser E2E, live auth/admin workflow, or booking/manual Supabase integration test was run. |
| CI/CD and staging/production deployment | **Blocked/manual** | No CI config or Cloudflare credential/pipeline in repo. Production deploy not performed. |

## Final validation run

- `npm test -- --watch=false` (Node 24.22.3): **PASS**, 153 tests across 28 files.
- `npm run test:sitemap` (Node 24.22.3): **PASS**, 17 sitemap/indexability/Worker tests.
- `npm run build` (Node 24.22.3): **PASS**, 74 prerendered routes and local generated candidate count 53. Bundle/style budget warnings remain.
- Worker integration against the configured public Supabase URL/key (Node 24.22.3): **PASS**, generated 53 unique canonical URLs and retained both auto-rickshaw providers. This was a read-only live inventory request, not a deployment or production route test.
- `wrangler deploy --dry-run --config wrangler.jsonc` (Wrangler 4.169.0 via ephemeral npm package): **PASS**, 319 local assets and `ASSETS` binding; no deploy occurred.
- Worker unit tests cover fresh sitemap, failed Supabase status/inventory, published and unpublished detail route, static `index.html`, stale aggregate HTML, and direct provider-ID route. They do not cover direct Supabase Storage object revocation or live CDN behavior.
- Live sitemap crawl: **PASS for HTTP/canonical/basic metadata** across all 53 URLs in the currently deployed sitemap. The full list is documented in `SEO_URL_VALIDATION.md`; both legitimate auto-rickshaw providers now have unique local metadata, pending deployment.
- Local structured-data scan: 143 JSON-LD blocks valid, zero duplicate defined IDs within a page, zero rating/review properties, zero script-like injection findings.
- Live transport sample: one uncached-independent sample by Node `fetch`, Cloudflare cache HIT; results and caveat are in `SEO_URL_VALIDATION.md`.
- Wrangler dry-run: **PASS**, 319 local assets read and `ASSETS` binding detected; no upload/deploy.
- `git diff --check`: passed with only Git line-ending notices.
- No Lighthouse/browser E2E, Search Console URL Inspection, external schema validator, GTM Preview/Tag Assistant, GA4 DebugView, manual admin/auth/enquiry workflow, production deploy, or database migration was run.
- No E2E test runner/browser is configured in the repository/environment; no JavaScript-disabled browser test was run.

### Manual configuration checklist

- [ ] Release owner confirms the production Cloudflare account, Workers Static Assets project/name and approved deployment pipeline.
- [ ] Bind Worker secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY` (publishable/anon key only; never service-role) using Cloudflare secret management; confirm the active custom domain route executes the Worker before all static HTML paths.
- [ ] Use Node 24 (`.nvmrc`) in release CI; build verified locally on Node 24.22.3.
- [ ] Review the generated 53-URL sitemap and both provider-qualified metadata snippets.
- [ ] Resolve direct public-media URL revocation: remove associated media objects on unpublish/delete, or approve a migration to private storage plus a guarded media proxy. Existing public bucket URLs bypass this Worker.
- [ ] If fresh SSR HTML is required after edits, select a private build runner and least-privilege deploy credentials; sitemap refresh itself is request-time and needs no publication queue.
- [ ] Verify Worker logs/alerting and decide whether an authenticated admin-facing operational status page is required before release.
- [ ] With JavaScript disabled, test staging unpublish/delete for direct URL, search/list/category results, JSON-LD, sitemap, public REST and CDN cache. Verify 404/410 where host routing supports it.
- [ ] In GTM Preview/GA4 DebugView verify consent grant/deny, private-route exclusion, page-view deduplication and tourism events.
- [ ] Post-release smoke: robots, sitemap, both listing metadata, Tamil raw HTML, interactive English switch, auth/admin/service flows, removed/unknown status and cache behavior.

## Changed files in this audit pass

- Analytics: `src/app/core/services/analytics.service.ts`, `.spec.ts`; `src/app/services/service-category-page.component.ts`, `src/app/services/submit-service.component.ts`; `docs/analytics/GA4_IMPLEMENTATION.md`.
- SEO data/schema: `src/app/core/models/service-listing.ts`, `src/app/core/services/service-directory.service.ts`, `src/app/services/provider-detail/provider-detail.component.ts`, `src/app/services/directory-routes.spec.ts`.
- Automation/indexability: `scripts/generate-seo-artifacts.mjs`, `scripts/seo-indexability.mjs` and tests, sitemap builder and tests, generated `public/sitemap.xml`, `src/prerender-routes.txt`, and `SEO_INDEXABLE_PATHS`.
- Reports: `SEO_URL_VALIDATION.md`, `SEO_PRODUCTION_READINESS_AUDIT.md`, and refreshed SEO/analytics reports.
- Runtime/metadata: `.nvmrc`, `src/app/services/provider-detail/listing-seo-metadata.ts` and its test; `provider-detail.component.ts`.
- Worker gateway: `workers/seo-gateway.mjs`, `workers/seo-gateway.test.mjs`, `wrangler.jsonc`; Worker sitemap uses the shared eligibility/XML builders.

Incremental recurring software/service cost from this audit: **$0 added** (no npm dependency, paid API, server, database, or new Supabase function). Existing Cloudflare bandwidth/asset quotas still apply; scheduled GitHub/Cloudflare automation is not enabled.

No paid service was added. Worker request invocations and two paginated public PostgREST inventory queries per sitemap request consume Cloudflare Worker and Supabase API/bandwidth quotas. HTML requests containing listing data add one status query per 500 listing IDs per page (plus direct detail-route check). No cache is used to favor immediate publication correctness; measure actual request volume and quotas in staging. Cost/free-tier sufficiency cannot be confirmed without account plans/traffic. No queue, migration, paid runner, or new monthly charge is added.

No lockfile, database, Cloudflare deployment config, Google account, or production data was changed.

## Release and rollback

No verified deployment command/pipeline is configured in the repository. Build/validate locally with:

```powershell
npm ci
npm test -- --watch=false
npm run test:sitemap
npm run build
```

Use Node 24 (the repository `.nvmrc` target) for the release build. Configure the Worker runtime bindings `SUPABASE_URL` and `SUPABASE_ANON_KEY` in Cloudflare; use only the existing public publishable/anon key. The Angular generator still reads public configuration from `src/environments/environment.ts`. No service-role key is needed. The generated directory is `dist/community-app/browser`. Run `npm exec --yes --package=wrangler@4.169.0 -- wrangler deploy --dry-run --config wrangler.jsonc` first; have the owner confirm account, route and secrets before any actual deployment.

The repository does not define or verify the production release command. If (and only if) the owner confirms this Worker static-assets config is the production target and the release machine has an approved, authenticated Wrangler CLI, the likely direct command is:

```powershell
npx wrangler deploy --config wrangler.jsonc
```

This command was **not run**; Wrangler is not a project dependency, and the remote account/domain/route binding was not inspected. Prefer the release-owner pipeline if one exists outside the repository. No database migration or additional secret is required for this existing static release. Do **not** create the proposed automation token/secrets until the owner selects and approves the CI/deployment design. To roll back, redeploy the previous known-good static artifact and purge relevant Cloudflare cache; no database/GTM rollback is required.
