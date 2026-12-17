# CDM 360 Instant Services and Offers — Repository Audit

Audit date: 2026-12-18

## Existing infrastructure found

| Concern | Existing implementation | Design implication |
| --- | --- | --- |
| Framework and deployment | Angular 21 standalone components, Bootstrap 5, static Angular SSR/prerender on Cloudflare | Add lazy standalone routes; do not add a server or new paid integration. |
| Service taxonomy | `public.service_categories` with `parent_id`, bilingual names and `is_active` | Service-request category and subcategory IDs must reference this catalogue. |
| Providers and services | `public.service_providers` (`owner_user_id`, type, verification status) and `public.service_listings`; `listing_locations` identifies service coverage | Match requests against published listings, active categories, verified/public providers and existing location coverage. There is no separate provider dashboard entity. |
| Businesses | There is no independent `businesses` table. Business accounts are `service_providers` with `provider_type = 'business'`; listing ownership resolves through `service_providers.owner_user_id`. | Offers should be owned by existing provider/business records, not create a duplicate business directory. Require authorized ownership and eligible published business records. |
| Locations | `public.locations` is a hierarchical bilingual catalogue; `listing_locations` relates listings to covered locations. | Request locality must reference an active location; matching can include the selected location and descendants. |
| Authentication and roles | Supabase Auth, `profiles`, `user_roles`, `is_admin()`/`has_role()`, Angular `AuthService`, route guards | Reuse Auth and existing moderator/admin roles. Enforce all authorization in RLS/RPC, not only route guards. |
| Contact verification | `profiles.phone_verified_at`; `sync_verified_phone()` copies only an Auth-confirmed phone into the profile. | Initial dispatch should require a signed-in customer with a verified phone. Do not accept a client-supplied verified phone. |
| Existing inquiries | `service_enquiries`, contact requests, lodging inquiries, marketplace enquiries | These serve distinct existing flows; do not overload them with dispatch/status semantics. |
| Media | `media_assets`, storage buckets, `MediaService` upload validation, private/public visibility | Reuse Storage/media upload; request attachments should be private and offer images public only after approval. |
| Admin | Existing guarded `/admin/*` routes, role-based moderation pages and dashboard | Add dedicated request moderation and offer review routes; preserve existing admin dashboard and permissions. |
| Localization | `LanguageService` signal and shared Tamil/English switch | New pages should read this service and provide language-specific labels; no second locale mechanism. |
| Analytics | `AnalyticsService` consent-gated, event allowlist, URL/parameter sanitization | Extend its typed event allowlist and use consent-gated tracking. Do not include request descriptions or contact data. |
| SEO | `SeoService`; build-time sitemap/prerender artifact generation; Cloudflare `workers/seo-gateway.mjs` | Public `/offers` and `/instant-services` can have static landing metadata. Never include private request URLs. Add offer sitemap entries only after unique detail pages and live eligibility exist. |
| Navigation/home | `HomeComponent` shared header/footer; `/` community hub and ad/banner infrastructure | Add links without replacing homepage ad placements or existing navigation. |

## Security and implementation decisions

1. Add `service_requests`, `service_request_dispatches`, `service_request_events`, and provider opt-in/availability preferences. Keep request descriptions and attachments private. Do not store customer phone/email on dispatch rows.
2. Enforce the request status state machine in a database function/trigger. Acceptance must lock the request row and atomically select one dispatched provider.
3. Dispatch only to provider IDs derived from published service listings, active taxonomy and location coverage. Use bounded dispatch batches and persisted dispatch rows to make retries idempotent.
4. Start requests only for authenticated customers whose phone is confirmed by Supabase Auth. A guest can browse, but must authenticate/verify before provider dispatch.
5. Add `business_offers` linked to `service_providers` and existing `service_categories`/`locations`. Owners can edit only their own draft/rejected/paused offers; public reads require approved status and database-time eligibility.
6. Use security-definer RPCs only where atomic transactions or private-field projection require them; pin `search_path`, revoke default execution, grant narrowly, and verify `auth.uid()`/roles inside each function.
7. Use existing media assets and private/public buckets with entity-scoped paths. Do not create mock business or offer records.
8. Avoid indexing filter-query URLs. Include offer details in the sitemap only after unique canonical detail pages and current publication eligibility can be checked by the existing sitemap gateway/build process.

## Known integration gaps / checks before release

- The repository contains no standalone business profile table; provider businesses are the current ownership model.
- Public service discovery only guarantees verified provider listings. For the request module, owner opt-in and explicit availability need new persisted fields/preferences.
- Current public listing selection and RLS rules are deliberately narrow. Matching must not broaden anonymous directory visibility.
- Database migrations and tests exist locally, but applying them to production requires owner review and must not be done automatically.
- Test credentials/project linkage, production Supabase state, Cloudflare account bindings, and GTM Preview access are not available from repository inspection.

## Recommended release order

1. Review/apply additive database migration and run SQL/RLS tests in a development Supabase project.
2. Implement service request creation/tracking and provider opt-in/dispatch dashboard.
3. Implement offer owner workflow, public discovery, and admin review.
4. Integrate shared navigation/home/localization/analytics/SEO.
5. Run Angular tests/build, Supabase SQL tests, accessibility and responsive testing, then follow the owner-approved deployment and rollback checklist.

No database changes have been applied remotely and no deployment has been performed.
