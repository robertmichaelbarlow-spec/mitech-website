# Mitech Electric Gates website (mitechelectricgates.co.uk)

Replaces mitechjoinery.co.uk. Built the same way as the ToolsUp site: one Cloudflare Worker, pages baked in by `build.py`.

- Pages: `site/pages/<name>.html` (a `<!--meta {...} -->` block with title, description and extra schema, then the page). `index.html` is `/`.
- Shared look: `site/styles.css`, `site/site.js`, fonts in `site/fonts` (self-hosted, OFL), images in `site/img`.
- Business details, menu and the old-page list: `site/site.json`.
- Build: `python3 build.py` makes `dist/worker.js`. It warns until every old mitechjoinery.co.uk page has its own matching page.
- Deploy (from the "Cloudflare" cloud environment): `npx wrangler deploy`. Preview: https://mitech-electric-gates.mitech.workers.dev (kept out of Google).
- Quote form posts to `/api/quote` and saves to D1 `mitech-gates-site` (tables `quotes` and `quote_photos`, see `schema.sql`). Read: `npx wrangler d1 execute mitech-gates-site --remote --command "select * from quotes order by at desc"`.
- Visit counting: PostHog EU, no cookies, a random id kept for the tab only. Also counts taps on pictures ("Picture tapped", with the picture and page) and on our social links ("Social tapped", with social, place and page) and phone and WhatsApp buttons ("Contact tapped", with way, place and page); no other clicks, no replays, with a "Don't count me" note. Switched on by putting the project key in `site.json` `posthog_key`.
- SEO: title and description per page, canonical, Open Graph, LocalBusiness schema on every page, FAQ schema built from the visible questions, breadcrumbs, `/sitemap.xml` (true "last changed" dates from git, plus posts written at `/blog-admin`), `/robots.txt`, `/llms.txt` (page list built by `build.py`), "In short" answer boxes. `build.py` prints `SEO CHECK:` lines for any link to a page that does not exist, a title over 65 letters, a description outside 70 to 160, a repeated title or description, or a page without exactly one H1. Fix them before a deploy.
- Google switch: `INDEX` in `wrangler.toml` `[vars]`. `"off"` (now): every page is sent with `noindex`, even on the real address, so the site can be live for adverts without being in Google. `"on"`: Google may list it and the old-site redirects work. Only turn on with Bob's OK.
- A gate page with `"no_tile": true` in `categories.json` gets its own page but no tile in the home page grid.
- Launch (only with Bob's OK): move mitechelectricgates.co.uk nameservers to Cloudflare, uncomment `routes` in `wrangler.toml`, deploy (site is live but hidden). To open it to Google: set `INDEX = "on"`, deploy, then route mitechjoinery.co.uk to this worker: it sends every old page to the same page name on the new address (301). Then add both addresses to Google Search Console, send the sitemap and use "Change of address".
- Social links, featured YouTube videos and Shorts, and the fallback reviews are in `site/site.json` (`social`, `videos`, `shorts`, `reviews_fallback`, `review_links`). Put `{{REVIEWS}}` or `{{VIDEOS}}` in a page to show them.
- Live Google reviews: set `GOOGLE_PLACE_ID` (in `[vars]`) and the secret `GOOGLE_PLACES_KEY` (`npx wrangler secret put GOOGLE_PLACES_KEY`, a Google Cloud key with Places API (New) on). The worker then swaps in Google's reviews, cached 6 hours. Without them the Yell reviews in site.json show.
