# Local accommodation category SEO

The canonical accommodation category URL remains
`/services/transport-tourism-services/lodge-stay`. Its indexability and sitemap
eligibility continue to come from the shared SEO artifact generator and its
published/verified inventory policy; this page does not override that policy.

The category page includes English and Tamil text describing the accommodation
directory with natural hotel, lodge, room, and Chidambaram stay terminology.
It directs visitors to confirm rates, availability, room types, and temple
distance with each provider; it does not promise those attributes or provide
booking confirmation. It makes no unsupported "best" or budget claims.
Existing listing publication checks, RLS, secure media, consent controls, and
enquiry flow are unchanged.

Relevant searches can include "Hotels in Chidambaram", "Stay in Chidambaram",
"Lodges in Chidambaram", "Rooms in Chidambaram", "Accommodation in
Chidambaram", "Hotels near Chidambaram Nataraja Temple", "சிதம்பரம் தங்கும்
விடுதிகள்", and "சிதம்பரம் ஹோட்டல்கள்". These are content-planning terms, not
ranking guarantees; do not add invisible keyword lists or imply online hotel
booking, budget rates, family-room inventory, or verified temple proximity.

## Validation

Run `npm test`, `npm run test:sitemap`, and `npm run build`. Inspect the
generated prerendered category HTML and sitemap to confirm the established
canonical path and existing inventory-based indexability are retained. The
build's SEO artifact refresh uses the configured public Supabase endpoint;
do not treat local artifact refresh as authorization to change production
data or deploy.
