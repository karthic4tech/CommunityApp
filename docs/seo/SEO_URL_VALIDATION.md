# Live sitemap URL validation

**Checked:** 2026-11-28  
**Target:** `https://cdm360.in/sitemap.xml`  
**Method:** unauthenticated HTTP GETs to the live sitemap and each listed URL. Redirects were handled manually and counted; HTML was parsed for canonical, title, description, robots, `lang`, H1 and not-found markers. No cookies or account credentials were sent.

## Summary

- Live sitemap: **200 `application/xml`**, 53 unique URLs. The live URL set matched the 53-URL local generated sitemap at the time of the HTTP check.
- URL checks: **53/53 returned 200 `text/html`**, zero redirects, zero canonical mismatches, all had title/description/H1, all used `lang="ta-IN"`, all were `index,follow`, and no rendered not-found marker was detected.
- `robots.txt`: **200 `text/plain`** and contains `Sitemap: https://cdm360.in/sitemap.xml`.
- Legacy `/services/category/hotels` currently returns **200 with no `Location` header** and a nested canonical; it is not in the sitemap. A permanent HTTP 301 was not configured.
- `https://cdm360.in/no-such-seo-audit-2026-11-28` returns **200 `text/html`** from the SPA fallback, confirming a soft-404/real-404 hosting limitation.
- **Duplicate snippet warning:** `/services/auto-rickshaw-service-e2c12061` and `/services/auto-rickshaw-service-f8cbfdb1` had the same generic title and description. Inspection of local prerender TransferState identified distinct published and verified providers (Viji and Satheesh), distinct IDs, descriptions, public contacts, and different temple-street localities. These are not to be removed or noindexed as presumed duplicates.
- The latest local build retains both pages in its **53 URL** sitemap. Its detail metadata now adds verified public provider name and location to the title; Tamil metadata uses the provider name and Tamil locality. This code/build is not deployed, so live metadata may still have the prior generic snippets.
- This HTTP audit does not independently prove current Supabase publication state or inspect every visible data field for personal information. The generator uses anonymous/RLS-filtered `published` listings, active categories, and verified providers. Unpublishing remains stale on static hosting until a build/deploy/cache invalidation.
- “No duplicate content” is not fully proven by status/canonical checks. The duplicate metadata pair above requires content-owner review; the remaining pages were checked for unique canonicals and titles during the live response scan, but not adjudicated by a human editor.

## One-sample transport timing (not Core Web Vitals)

An unauthenticated Node `fetch` sample from this environment reported Cloudflare cache hits. These are single-request timing/size observations, not a browser performance test:

| Route | Response headers | Download | HTML bytes |
|---|---:|---:|---:|
| `/` | 267 ms | 39 ms | 315,133 |
| `/services` | 79 ms | 9 ms | 245,501 |
| `/tourism` | 79 ms | 12 ms | 295,318 |
| `/tourism/nataraja-temple-guide` | 80 ms | 3 ms | 71,740 |
| `/tourism/pichavaram-mangrove-forest` | 82 ms | 4 ms | 72,251 |
| `/services/category/food-restaurant-services` | 76 ms | 11 ms | 199,487 |
| `/businesses` | 64 ms | 9 ms | 79,099 |
| `/services/hotel-saradharam-b6bf31a2` | 72 ms | 11 ms | 236,336 |

No Chromium-family executable or Lighthouse/Playwright/Puppeteer package was available in the environment. LCP, CLS, accessibility, SEO and lab performance scores were not measured; field INP was not available.

## Complete live inventory

The following 53 sitemap URLs were each fetched and passed the common result above (`200`, 0 redirects, self-canonical, indexable, title/description/H1 present, `ta-IN`, no soft-404 marker):

| # | URL |
|---:|---|
| 1 | https://cdm360.in/ |
| 2 | https://cdm360.in/businesses |
| 3 | https://cdm360.in/essential-services |
| 4 | https://cdm360.in/jobs |
| 5 | https://cdm360.in/services |
| 6 | https://cdm360.in/services/60th-wedding-anniversary-6e7df030 |
| 7 | https://cdm360.in/services/ac-refrigerator-repair-61413b1a |
| 8 | https://cdm360.in/services/auto-rickshaw-service-e2c12061 |
| 9 | https://cdm360.in/services/auto-rickshaw-service-f8cbfdb1 |
| 10 | https://cdm360.in/services/avr-lodge-55269109 |
| 11 | https://cdm360.in/services/category/food-restaurant-services |
| 12 | https://cdm360.in/services/category/funeral-death-related-services |
| 13 | https://cdm360.in/services/category/home-services |
| 14 | https://cdm360.in/services/category/house-construction-services |
| 15 | https://cdm360.in/services/category/jobs-professional-services |
| 16 | https://cdm360.in/services/category/marriage-services |
| 17 | https://cdm360.in/services/category/medical-emergency-services |
| 18 | https://cdm360.in/services/category/transport-tourism-services |
| 19 | https://cdm360.in/services/category/vehicle-services |
| 20 | https://cdm360.in/services/electronics-service-559ffc0f |
| 21 | https://cdm360.in/services/f1-bullet-service-point-f7ffb633 |
| 22 | https://cdm360.in/services/food-restaurant-services/home-food-services |
| 23 | https://cdm360.in/services/food-restaurant-services/hotels |
| 24 | https://cdm360.in/services/food-restaurant-services/restaurants |
| 25 | https://cdm360.in/services/funeral-death-related-services/hearse-transport |
| 26 | https://cdm360.in/services/home-services/appliance-repair |
| 27 | https://cdm360.in/services/home-services/refrigerator-repair |
| 28 | https://cdm360.in/services/honest-ambulance-service-722e0680 |
| 29 | https://cdm360.in/services/honest-funeral-ice-box-service-38d15833 |
| 30 | https://cdm360.in/services/hotel-saradharam-b6bf31a2 |
| 31 | https://cdm360.in/services/house-construction-services/building-contractors |
| 32 | https://cdm360.in/services/insurance-services-77ed50cc |
| 33 | https://cdm360.in/services/jobs-professional-services/insurance-services |
| 34 | https://cdm360.in/services/marriage-services/60th-wedding-anniversary |
| 35 | https://cdm360.in/services/marriage-services/wedding-decoration |
| 36 | https://cdm360.in/services/medical-emergency-services/ambulance-services |
| 37 | https://cdm360.in/services/nilan-aarudhra-homestay-243980f7 |
| 38 | https://cdm360.in/services/pazhaniraja-auto-electrical-works-6d82a8b2 |
| 39 | https://cdm360.in/services/pudhumanai-construction-af36b144 |
| 40 | https://cdm360.in/services/sheela-tiffen-centre-b0a6947d |
| 41 | https://cdm360.in/services/sri-krishna-vilas-114cfdac |
| 42 | https://cdm360.in/services/swastikh-stays-d6d9a498 |
| 43 | https://cdm360.in/services/swathi-maavu-kadai-1679c576 |
| 44 | https://cdm360.in/services/transport-tourism-services/lodge-stay |
| 45 | https://cdm360.in/services/two-wheeler-service-4ecf5b52 |
| 46 | https://cdm360.in/services/vandayar-hotel-67fa829f |
| 47 | https://cdm360.in/services/vehicle-services/auto-rickshaw-services |
| 48 | https://cdm360.in/services/vehicle-services/two-wheeler-repair |
| 49 | https://cdm360.in/services/vehicle-services/vehicle-mechanic-service |
| 50 | https://cdm360.in/services/vms-garlands-flower-244bbead |
| 51 | https://cdm360.in/tourism |
| 52 | https://cdm360.in/tourism/nataraja-temple-guide |
| 53 | https://cdm360.in/tourism/pichavaram-mangrove-forest |

## Limitations

- The application and pages were not modified or deployed as part of this live HTTP verification.
- Redirect status means none of the listed URLs redirected; legacy URLs outside the sitemap were not exhaustively tested for permanent HTTP 301 behavior.
- No Lighthouse, browser lab, schema validator, Search Console URL Inspection, or GA4/GTM Preview session was run in this audit.
