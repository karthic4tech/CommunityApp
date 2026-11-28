# CDM 360 Advanced SEO production-readiness audit

**Audit date:** 2026-11-28  
**Repository used:** `C:\projects\CommunityApp` (`C:\tmp\community-app` was absent)  
**Production target:** `https://cdm360.in/`  
**Deployment performed:** No

## Verdict

**Not fully production-ready for automatic content refresh or immediate publication revocation.** The currently deployed Cloudflare site passed a live HTTP crawlability check for every URL in its live 53-URL sitemap: all returned HTML 200, self-canonical, title, description, H1, `lang="ta-IN"`, and indexable robots metadata without redirects. However, two same-category service details had duplicate title/description snippets. The local code now excludes one duplicate from indexable output, but **that correction and the 52-URL local sitemap have not been deployed**.

The most important operational gap is static-host freshness: no configured CI/CD workflow, build hook, scheduled job, publication webhook, or protected deploy credential exists in the repository. Business approval, update, unpublish, deletion, category change, or tourism publishing will not refresh Cloudflare assets automatically. Unpublished content can remain in deployed static HTML until the next build/deployment and cache invalidation. Do not rely on database unpublishing alone for urgent takedowns.

## Repository and deployment findings

- Angular 21 standalone app, lazy routes, SSR/prerender and hydration are already configured.
- Cloudflare deploys `dist/community-app/browser` as static assets via `wrangler.jsonc`; it uses SPA not-found handling, not an HTTP 404 origin.
- `package.json` builds the prerender, sitemap and generated SEO registries at build time with anonymous Supabase public reads.
- No GitHub Actions, Cloudflare build hook, SEO-related scheduled job, or SEO Edge Function was found. Existing Edge Functions handle unrelated admin/import/search workflows.
- No production-facing sitemap API, server cache, or request-time SSR service exists. No new SEO table/RPC, dependency, or credential was added.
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

## Sitemap verification

- Live sitemap response: **200 `application/xml`**, 53 unique URLs.
- Local `public/sitemap.xml`: **52 unique URLs** after the local duplicate-snippet exclusion.
- All six original URLs remain; both tourism guide paths are in both snapshots.
- The other live sitemap entry removed locally is `https://cdm360.in/services/auto-rickshaw-service-f8cbfdb1`. It shares the same category/title/description as the other auto-rickshaw detail; its generated page remains available but gets `noindex,follow`.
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
- Build-time queries use the existing public publishable key and RLS-filtered data; the selected SEO projection excludes enquiry/customer/auth records and contact values.
- The build output scan found no `SUPABASE_SERVICE_ROLE_KEY`, `service_role`, secret-key pattern, or obsolete GTM container identifier in browser JS/HTML. A single expected GTM loader URL is present in the lazy application code; no landing HTML embeds it.
- Sitemap paths are canonicalized to the fixed `https://cdm360.in` origin and XML-escaped. JSON-LD escapes `<`, `>`, and `&` before insertion. Slugs are checked against conservative patterns. No SEO admin endpoint or regeneration action exists to privilege-escalate.
- Every live sitemap URL is public by design; no token/query/private route was present in the sitemap. A semantic/manual PII audit of all published business content was not performed. Existing explicitly public business contact information may appear in public listings.
- **Residual risk:** static prerendering is a snapshot; unpublishing is not immediate until redeploy/cache invalidation. This is not an RLS bypass, but it is an operational takedown delay.
- Parsed Angular TransferState from all 74 local prerendered HTML documents: 74 valid state payloads, no state keys matching auth/session/token/profile/user/customer/enquiry/booking/submission. Public business/service projections can contain deliberately public business display/contact data; the audit did not classify the real-world identity of every published contact.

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

These timings are single network observations, not LCP, CLS, INP, Lighthouse, or reproducible lab scores. Final build initial bundle is **981.25 kB raw / 198.42 kB estimated transfer**, over the 550 kB warning budget; component CSS budget warnings remain. No before/after Lighthouse comparison was possible.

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
| Dynamic sitemap | **Partially completed** | Generated at build from public inventory and guides. No event/schedule/CI deployment hook; live production remains on previous 53-URL snapshot until deploy. |
| Admin SEO management | **Not implemented** | No `/admin/seo`, title/description editor, audit metrics, or protected regeneration action. |
| Structured data | **Partially completed** | Existing global/page JSON-LD plus service and tourism entities. No individual JobPosting route or external validator run. |
| Analytics | **Partially completed** | Consent, route restrictions, GTM IDs and supported workflows preserved; manual GTM tags/route conditions/Enhanced Measurement not remotely verified. |
| Security | **Partially completed** | No new DB/privilege change; public RLS, path/XML/JSON-LD protections checked. Static takedown/cache-delay risk remains. |
| Performance | **Partially completed** | Build and HTTP sample measured. No browser/Lighthouse/CWV lab/field metrics available. |
| Admin/auth/service/job/marketplace regression | **Partially tested** | 150 unit tests pass. No browser E2E, live auth/admin workflow, or booking/manual Supabase integration test was run. |
| CI/CD and staging/production deployment | **Blocked/manual** | No CI config or Cloudflare credential/pipeline in repo. Production deploy not performed. |

## Final validation run

- `npm test -- --watch=false`: **PASS**, 150 tests across 27 files.
- `npm run test:sitemap`: **PASS**, 10 sitemap/indexability tests.
- `npm run build`: **PASS**, 74 prerendered routes; local dynamic sitemap 52 URLs. Existing Angular `DEP0205` and bundle/style budget warnings remain.
- Live sitemap crawl: **PASS for HTTP/canonical/basic metadata** across all 53 URLs in the currently deployed sitemap. The full list is documented in `SEO_URL_VALIDATION.md`; one duplicate snippet pair is the known exception and the fix is local-only.
- Local structured-data scan: 143 JSON-LD blocks valid, zero duplicate defined IDs within a page, zero rating/review properties, zero script-like injection findings.
- Live transport sample: one uncached-independent sample by Node `fetch`, Cloudflare cache HIT; results and caveat are in `SEO_URL_VALIDATION.md`.
- `git diff --check`: passed with only Git line-ending notices.
- No Lighthouse/browser E2E, Search Console URL Inspection, external schema validator, GTM Preview/Tag Assistant, GA4 DebugView, manual admin/auth/enquiry workflow, production deploy, or database migration was run.

## Changed files in this audit pass

- Analytics: `src/app/core/services/analytics.service.ts`, `.spec.ts`; `src/app/services/service-category-page.component.ts`, `src/app/services/submit-service.component.ts`; `docs/analytics/GA4_IMPLEMENTATION.md`.
- SEO data/schema: `src/app/core/models/service-listing.ts`, `src/app/core/services/service-directory.service.ts`, `src/app/services/provider-detail/provider-detail.component.ts`, `src/app/services/directory-routes.spec.ts`.
- Automation/indexability: `scripts/generate-seo-artifacts.mjs`, `scripts/seo-indexability.mjs` and tests, sitemap builder and tests, generated `public/sitemap.xml`, `src/prerender-routes.txt`, and `SEO_INDEXABLE_PATHS`.
- Reports: `SEO_URL_VALIDATION.md`, `SEO_PRODUCTION_READINESS_AUDIT.md`, and refreshed SEO/analytics reports.

Incremental recurring software/service cost from this audit: **$0 added** (no npm dependency, paid API, server, database, or new Supabase function). Existing Cloudflare bandwidth/asset quotas still apply; scheduled GitHub/Cloudflare automation is not enabled.

No lockfile, database, Cloudflare deployment config, Google account, or production data was changed.

## Release and rollback

No verified deployment command/pipeline is configured in the repository. Build/validate locally with:

```powershell
npm ci
npm test -- --watch=false
npm run test:sitemap
npm run build
```

The generated directory is `dist/community-app/browser`. Have the release owner deploy it via the established Cloudflare pipeline only after reviewing the duplicate-title exclusion, sitemap diff, privacy wording, and RLS snapshot. Do not publish a build if `seo:generate` fails.

The repository does not define or verify the production release command. If (and only if) the owner confirms this Worker static-assets config is the production target and the release machine has an approved, authenticated Wrangler CLI, the likely direct command is:

```powershell
npx wrangler deploy --config wrangler.jsonc
```

This command was **not run**; Wrangler is not a project dependency, and the remote account/domain/route binding was not inspected. Prefer the release-owner pipeline if one exists outside the repository. To roll back, redeploy the previous known-good static artifact and purge relevant Cloudflare cache; no database/GTM rollback is required.
