# News Videos deployment

News Videos stores YouTube metadata only; it never uploads or proxies video files.

## Deploy

1. Review and apply `supabase/migrations/20261222100000_news_videos.sql` to the intended Supabase project. Do not apply it from this implementation without an explicit deployment request.
2. Verify editor accounts have `moderator`, `district_admin`, or `super_admin` roles. RLS is the authority for reads and writes; Angular route guards are an additional UI boundary.
3. Run the SQL fixture in `supabase/tests/news_videos.sql` against a development database after applying the migration.
4. Build and deploy the application and Cloudflare SEO Worker together. The Worker sitemap queries `news_videos`, so deploying the Worker before the migration will make dynamic sitemap requests fail closed.
5. Confirm the deployed CSP permits `https://www.youtube-nocookie.com` in `frame-src`. The Worker extends an existing policy's frame source without broadening other directives.

## Editorial workflow

- Paste an HTTPS YouTube watch, `youtu.be`, Shorts, live, or embed URL.
- The app canonicalizes it and rejects unknown hosts, malformed IDs, credentials, ports, and non-HTTPS schemes.
- Draft, scheduled, published, and archived records are managed from `/admin/news/videos`.
- Public reads and the sitemap include only due, published videos. Scheduled items become visible at `published_at`.
- Thumbnails are fetched directly from YouTube and loaded lazily. The privacy-enhanced iframe is created only after the visitor chooses Play; a YouTube link remains available if embedding is unavailable.

Never place a Supabase service-role key in the frontend. The browser uses the existing publishable key and database RLS.
