# Local accommodation category SEO

The canonical accommodation category URL remains
`/services/transport-tourism-services/lodge-stay`. Its indexability and sitemap
eligibility continue to come from the shared SEO artifact generator and its
published/verified inventory policy; this page does not override that policy.

The category page includes crawlable English and Tamil text describing the
accommodation directory with natural hotel, lodge, room, and Chidambaram stay
terminology. It discusses budget hotels and family rooms as visitor needs to
confirm with providers, not as guaranteed inventory. Temple proximity, rates,
room types, and availability must likewise be confirmed with each provider;
CDM 360 does not confirm hotel bookings.
Existing listing publication checks, RLS, secure media, consent controls, and
enquiry flow are unchanged.

The page's `ItemList` and `BreadcrumbList` structured data use only the currently
rendered public listing records and the established canonical category path.
Property-level Hotel schema remains on each published listing detail, where
provider data is available. Home, tourism, temple-guide, and service-category
navigation link to the existing lodging URL; no alternate landing page or
language URL was introduced.

Relevant searches can include "Hotels in Chidambaram", "Stay in Chidambaram",
"Lodges in Chidambaram", "Rooms in Chidambaram", "Budget hotels in Chidambaram",
"Family rooms in Chidambaram", "Accommodation in Chidambaram", "Hotels near
Chidambaram Nataraja Temple", "Chidambaram hotel booking", "சிதம்பரம் தங்கும்
விடுதிகள்", and "சிதம்பரம் ஹோட்டல்கள்". These are content-planning terms, not
ranking guarantees; do not add invisible keyword lists or imply online hotel
booking, guaranteed budget rates, family-room inventory, or verified temple
proximity.

## Validation

Production was audited read-only: the category URL, sitemap, and robots file
returned HTTP 200; robots allows the route, the canonical matched the existing
URL, and the route was present in the sitemap. The live rendered HTML had
H1 "தங்குமிடம்", a generic local-provider H2, and Tamil-only page metadata; six
published accommodation listings were server-rendered. No language-specific
URL exists, so no `hreflang` links are emitted.

Validation: `npm test`, `npm run test:sitemap`, and `npm run build`. The
prerendered output retains the canonical URL, `index,follow`, bilingual
metadata/content, six listing names and an ItemList with six entries. The
build's SEO artifact refresh uses the configured public Supabase endpoint; do
not treat local artifact refresh as authorization to change production data
or deploy.
