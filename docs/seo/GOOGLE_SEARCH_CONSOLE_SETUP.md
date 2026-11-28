# Google Search Console verification and monitoring

The owner reports that the `cdm360.in` domain property is verified and `https://cdm360.in/sitemap.xml` has been submitted. These Google-account states were not independently inspected or changed by this repository work.

## Domain property and DNS TXT reference (only if ownership must be restored)

1. Sign in to [Google Search Console](https://search.google.com/search-console/) with the account that should own CDM 360.
2. Select **Add property** → **Domain**, then enter `cdm360.in` without a protocol, path or `www`.
3. Copy the TXT record value Google provides. Do not invent or reuse a placeholder verification code.
4. Identify the authoritative DNS provider for `cdm360.in` (check the domain's nameservers). Add the TXT record at the root (`@` or the DNS provider's equivalent). Preserve existing TXT records.
5. Allow DNS propagation, then select **Verify** in Search Console. If verification fails, confirm the nameservers and exact value with the DNS operator; do not delete unrelated records.
6. Treat the property as verified only when Search Console displays verified ownership.

## Submit and validate the sitemap

1. Deploy the current generated static build before submission.
2. In Search Console open **Sitemaps** and submit `https://cdm360.in/sitemap.xml`.
3. Confirm the status is **Success** and the discovered URL count is plausible. “Submitted” does not mean “indexed.”
4. The sitemap is generated during `npm run build` from the six core URLs, two approved tourism guides, and eligible public category/service inventory. Confirm the discovered count is plausible; submitted URLs are not necessarily indexed.
5. After published listing/category changes, run the normal build and deploy so sitemap and prerender artifacts use the same public-data snapshot. No publication webhook is configured.

## Inspect important URLs

Use **URL inspection** → **Test live URL** for:

- `https://cdm360.in/`
- `https://cdm360.in/tourism`
- `https://cdm360.in/tourism/nataraja-temple-guide`
- `https://cdm360.in/tourism/pichavaram-mangrove-forest`
- `https://cdm360.in/services`
- One generated nested category and one current published/verified service URL.

Review the rendered HTML, canonical selection, robots state, crawlability and any resources Google could not load. Deployment has not occurred in this work, so local build output does not change live production responses.

## Monitoring

- Review **Indexing → Pages** for blocked URLs, duplicates, canonical conflicts, soft 404s, crawled-not-indexed and redirect issues. Remember that current Cloudflare SPA fallback can make unknown paths return HTTP 200.
- Review **Performance → Search results** by query/page/country/device. Record clicks, impressions, CTR and average position over comparable date windows; do not claim ranking guarantees.
- Review **Experience → Core Web Vitals** after sufficient field data accumulates. Use a Lighthouse/PageSpeed lab run for interim diagnostics and label it lab data, not field data.
- Request indexing only after verifying the page is useful, canonical and crawlable. Sitemap submission is not an indexing guarantee.

No DNS change, property creation, verification, sitemap submission or indexing request was made by this implementation.
