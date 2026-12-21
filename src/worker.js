// Mitech Electric Gates (mitechelectricgates.co.uk). Pages are baked in at build time by build.py.
import { EmailMessage } from "cloudflare:email";
const ASSETS = __ASSETS__;
const DOMAIN = "__DOMAIN__";
const bin = {};
const body = a => Uint8Array.from(atob(a.b64), c => c.charCodeAt(0));
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const oneLine = v => v.replace(/[\r\n]+/g, " ");
const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
const RULES = __RULES__; // seo/rules.json: the fact and safety checker
const HEARD = ["Google search", "Google Maps", "ChatGPT, Gemini or another AI tool", "YouTube", "Facebook or Instagram",
  "Recommended by someone", "Saw one of our gates or our van", "Yell", "Other"];
const ORIGINS = { self: "Bob wrote it himself", voice: "Bob's voice note", answers: "Bob's answers to questions", question: "A customer's question, Bob's answer" };
// Every problem the checker finds in some text: [{level: "block"|"warn", why, found}]
function checkText(t) {
  const out = [];
  for (const level of ["block", "warn"]) for (const r of RULES[level]) {
    const m = String(t).match(new RegExp(r.re, "i"));
    if (m) out.push({ level, why: r.why, found: m[0] });
  }
  return out;
}
// Where an enquiry came from, from the first page the visitor landed on and the site that sent them.
function sourceOf(landing, ref) {
  const q = new URLSearchParams(landing.split("?")[1] || "");
  if (q.has("gclid") || q.has("gbraid") || q.has("wbraid") || /^(cpc|ppc|paid)/i.test(q.get("utm_medium") || "")) return "Google Ads";
  const from = (q.get("utm_source") || ref || "").toLowerCase();
  const map = [[/chatgpt|openai/, "ChatGPT"], [/perplexity/, "Perplexity"], [/gemini\./, "Gemini"], [/copilot|bing\.com\/chat/, "Copilot"],
    [/claude\.ai/, "Claude"], [/google/, "Google"], [/bing\./, "Bing"], [/facebook|fb\.|instagram/, "Facebook or Instagram"],
    [/youtube|youtu\.be/, "YouTube"], [/yell/, "Yell"], [/mitechjoinery/, "Old Mitech site"]];
  for (const [re, name] of map) if (re.test(from)) return name;
  return from ? "Link from " + from : "Typed the address, or a bookmark";
}
const WANTS = ["New electric gates", "Automate my existing gate", "Gates only, no motors", "Service or repair of a gate we fitted", "Not sure yet"];

// Optional: email each new quote request to Mitech (needs the MAIL binding in wrangler.toml).
async function alertInbox(env, r, id, photos) {
  const subject = `New gate enquiry: ${r.name}, ${r.postcode || "no postcode"} (${r.want})`;
  const text = [
    "Someone just asked for a quote on " + DOMAIN + ".", "",
    `Name:      ${r.name}`, `Phone:     ${r.phone || "-"}`, `Email:     ${r.email || "-"}`,
    `Postcode:  ${r.postcode || "-"}`, `Wants:     ${r.want}`, `Photos:    ${photos}`,
    `Found us:  ${r.heard || "-"} (they said)`, `Came from: ${r.source}, first page ${r.landing || "-"}`, `Ref:       ${id}`, "",
    "Message:", r.msg || "-", "", r.email ? "Press Reply to answer them directly." : "No email given: please phone them."].join("\r\n");
  const from = env.MAIL_FROM, to = env.MAIL_TO;
  const raw = [
    `From: Mitech website <${from}>`, `To: ${to}`, ...(r.email ? [`Reply-To: ${oneLine(r.email)}`] : []),
    `Subject: =?UTF-8?B?${b64(oneLine(subject))}?=`, `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${DOMAIN}>`, "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "",
    b64(text).replace(/.{76}/g, "$&\r\n")].join("\r\n");
  await env.MAIL.send(new EmailMessage(from, to, raw));
}

async function saveQuote(req, env, ctx, url) {
  if (Number(req.headers.get("content-length") || 0) > 3_000_000) return new Response("too big", { status: 413 });
  if (env.LIMIT) { const { success } = await env.LIMIT.limit({ key: req.headers.get("cf-connecting-ip") || "x" }); if (!success) return new Response("slow down", { status: 429 }); }
  const origin = req.headers.get("origin"); if (origin && new URL(origin).host !== url.host) return new Response("bad origin", { status: 403 });
  let d; try { d = await req.json(); } catch { return new Response("bad", { status: 400 }); }
  if (d.website) return Response.json({ ok: true }); // bot trap: people never see this box
  if (d.t && Date.now() - Number(d.t) < 3000) return Response.json({ ok: true }); // filled in too fast: a bot
  const r = { name: clean(d.name, 120), phone: clean(d.phone, 40), email: clean(d.email, 160), postcode: clean(d.postcode, 10).toUpperCase(),
    want: WANTS.includes(d.want) ? d.want : "Not sure yet", msg: clean(d.msg, 3000), page: clean(d.page, 120),
    landing: clean(d.landing, 200), referrer: clean(d.ref, 120).toLowerCase(), heard: HEARD.includes(d.heard) ? d.heard : "" };
  r.source = sourceOf(r.landing, r.referrer);
  const emailOk = !r.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email);
  if (!r.name || (!r.phone && !r.email) || !emailOk) return new Response("missing", { status: 400 });
  const photos = (Array.isArray(d.photos) ? d.photos : []).slice(0, 4)
    .map(p => String(p || "")).filter(p => p.startsWith("data:image/jpeg;base64,") && p.length < 700_000);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO quotes (id,at,name,phone,email,postcode,want,msg,page,photos,ip_country,status,landing,referrer,source,heard) VALUES (?,?,?,?,?,?,?,?,?,?,?,'new',?,?,?,?)")
    .bind(id, new Date().toISOString(), r.name, r.phone, r.email, r.postcode, r.want, r.msg, r.page, photos.length, req.cf?.country ?? "",
      r.landing, r.referrer, r.source, r.heard).run();
  for (const [i, p] of photos.entries()) {
    const bytes = Uint8Array.from(atob(p.slice(23)), c => c.charCodeAt(0));
    await env.DB.prepare("INSERT INTO quote_photos (quote_id,n,jpeg) VALUES (?,?,?)").bind(id, i + 1, bytes).run();
  }
  if (env.MAIL && env.MAIL_TO && env.MAIL_FROM) ctx.waitUntil(alertInbox(env, r, id, photos.length).catch(e => console.log("mail failed", e.message)));
  return Response.json({ ok: true });
}

// Live Google reviews: when GOOGLE_PLACES_KEY (secret) and GOOGLE_PLACE_ID are set, the reviews band on each page
// is rebuilt from Google Places (New), cached for 6 hours. Without them, the reviews baked in by build.py show.
const escH = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const starsH = n => `<span class="stars" aria-hidden="true">${"&#9733;".repeat(Math.round(n))}</span>`;
let memo = null;
async function googleReviews(env, ctx) {
  if (memo && Date.now() - memo.at < 3_600_000) return memo.html;
  const key = new Request("https://reviews.cache/google/" + env.GOOGLE_PLACE_ID);
  const cache = caches.default;
  let res = await cache.match(key);
  if (!res) {
    const api = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(env.GOOGLE_PLACE_ID)}?languageCode=en-GB`, {
      headers: { "X-Goog-Api-Key": env.GOOGLE_PLACES_KEY, "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri" } });
    if (!api.ok) { console.log("places failed", api.status); return null; }
    res = new Response(await api.text(), { headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" } });
    ctx.waitUntil(cache.put(key, res.clone()));
  }
  const p = await res.json();
  const reviews = (p.reviews || []).filter(r => r.text?.text);
  if (!reviews.length) return null;
  const cards = reviews.map(r => `<figure class="rev-card">${starsH(r.rating || 5)}<blockquote>${escH(r.text.text)}</blockquote><figcaption><b>${escH(r.authorAttribution?.displayName || "Google user")}</b> on Google, ${escH(r.relativePublishTimeDescription || "")}</figcaption></figure>`).join("");
  const score = p.rating ? `${starsH(p.rating)} <span>${p.rating.toFixed(1)} from ${p.userRatingCount} Google reviews</span>` : "";
  const links = `<a href="${escH(p.googleMapsUri)}" rel="noopener">See all our Google reviews</a>, or read them on <a href="https://www.facebook.com/Woodengatesforsale/reviews" rel="noopener">Facebook</a> and <a href="https://www.yell.com/biz/mitech-joinery-ripley-9816347/" rel="noopener">Yell</a>`;
  const band = `<section class="reviews" aria-labelledby="rev-h"><div class="wrap"><div class="rev-head"><h2 id="rev-h">What our customers say</h2><p class="rev-score">${score}</p><p class="rev-links">${links}</p></div><div class="rev-row">${cards}</div><p class="rev-src">Reviews from Google</p></div></section>`;
  const side = `<div class="rev-side" aria-labelledby="rev-h"><div class="rev-head"><h2 id="rev-h">What our customers say</h2><p class="rev-score">${score}</p></div><div class="rev-row">${cards}</div><p class="rev-links">${links}</p></div>`;
  memo = { at: Date.now(), html: { band, side } };
  return memo.html;
}


// ---- Bob's own blog posts (written at /blog-admin, kept in D1 table "posts", photos in R2 under img/blog/) ----
const BLOG_LIMIT = 3_500_000;
async function sameKey(a, b) {
  if (!a || !b) return false;
  const h = async t => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
const slugify = t => t.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "post";
const niceDate = iso => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
function bobsView(text) {
  if (!text) return "";
  return `<aside class="bobs-view"><p class="bv-label">Bob's view</p><blockquote>${storyHtml(text)}</blockquote><p class="bv-by">Robert Barlow, Mitech, making gates since 1989</p></aside>`;
}
function storyHtml(text) {
  return String(text).replace(/\r/g, "").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean)
    .map(b => b.startsWith("## ") ? `<h2>${escH(b.slice(3))}</h2>` : `<p>${escH(b).replace(/\n/g, "<br>")}</p>`).join("\n");
}
async function blogApi(req, env, url, what) {
  if (!env.DB) return new Response("no database", { status: 500 });
  if (Number(req.headers.get("content-length") || 0) > BLOG_LIMIT) return new Response("That photo is too big.", { status: 413 });
  const origin = req.headers.get("origin"); if (origin && new URL(origin).host !== url.host) return new Response("bad origin", { status: 403 });
  let d; try { d = await req.json(); } catch { return new Response("bad", { status: 400 }); }
  if (!(await sameKey(String(d.key || ""), env.BLOG_KEY || ""))) { // wrong password: only a few tries a minute
    if (env.LIMIT) { const { success } = await env.LIMIT.limit({ key: "blog:" + (req.headers.get("cf-connecting-ip") || "x") }); if (!success) return new Response("Too many tries. Wait a minute.", { status: 429 }); }
    return new Response("no", { status: 401 });
  }
  if (what === "list") {
    const { results } = await env.DB.prepare("SELECT slug, title, date, status, token FROM posts ORDER BY (status = 'draft') DESC, date DESC, at DESC").all();
    return Response.json({ posts: results });
  }
  if (what === "get") {
    const p = await env.DB.prepare("SELECT slug, title, summary, body, bob, origin, status, token, photo FROM posts WHERE slug = ?").bind(clean(d.slug, 80)).first();
    if (!p) return new Response("That post has gone.", { status: 404 });
    return Response.json({ post: p, checks: checkText([p.title, p.summary, p.body, p.bob].join("\n")) });
  }
  if (what === "approve") { // only Bob's tap puts a post live, and never with a "block" problem in it
    const p = await env.DB.prepare("SELECT * FROM posts WHERE slug = ?").bind(clean(d.slug, 80)).first();
    if (!p) return new Response("That post has gone.", { status: 404 });
    const stops = checkText([p.title, p.summary, p.body, p.bob].join("\n")).filter(c => c.level === "block");
    if (stops.length) return new Response("Not published. Fix this first: " + stops.map(c => `${c.why} (found "${c.found}")`).join(" "), { status: 400 });
    if (p.origin !== "self" && !p.bob) return new Response("Not published. Add Bob's view first: your own words, word for word.", { status: 400 });
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE posts SET status = 'live', approved_at = ?, date = ? WHERE slug = ?").bind(now, now.slice(0, 10), p.slug).run();
    return Response.json({ ok: true, slug: p.slug });
  }
  if (what === "unpublish") {
    await env.DB.prepare("UPDATE posts SET status = 'draft' WHERE slug = ?").bind(clean(d.slug, 80)).run();
    return Response.json({ ok: true });
  }
  if (what === "delete") {
    const slug = clean(d.slug, 80);
    const row = await env.DB.prepare("SELECT photo FROM posts WHERE slug = ?").bind(slug).first();
    if (row?.photo && env.MEDIA) await env.MEDIA.delete(row.photo.slice(1));
    await env.DB.prepare("DELETE FROM posts WHERE slug = ?").bind(slug).run();
    return Response.json({ ok: true });
  }
  if (what === "save") {
    const title = clean(d.title, 120), summary = clean(d.summary, 200), text = clean(d.body, 20000), bob = clean(d.bob, 3000);
    const origin = ORIGINS[d.origin] ? d.origin : "";
    if (!title || !summary || !text) return new Response("Please fill in the title, the one line and the story.", { status: 400 });
    if (!origin) return new Response("Please say where this post came from.", { status: 400 });
    const was = d.slug ? await env.DB.prepare("SELECT slug, photo, token FROM posts WHERE slug = ?").bind(clean(d.slug, 80)).first() : null;
    let slug = was?.slug, n = 1;
    if (!slug) { slug = slugify(title); while (ASSETS["/post/" + slug] || await env.DB.prepare("SELECT 1 FROM posts WHERE slug = ?").bind(slug).first()) slug = slugify(title) + "-" + (++n); }
    let photo = was?.photo || "";
    const p = String(d.photo || "");
    if (p) {
      if (!p.startsWith("data:image/jpeg;base64,") || !env.MEDIA) return new Response("That photo could not be used.", { status: 400 });
      if (was?.photo && env.MEDIA) await env.MEDIA.delete(was.photo.slice(1));
      photo = `/img/blog/${slug}-${crypto.randomUUID().slice(0, 8)}.jpg`;
      await env.MEDIA.put(photo.slice(1), Uint8Array.from(atob(p.slice(23)), c => c.charCodeAt(0)), { httpMetadata: { contentType: "image/jpeg" } });
    }
    // Every save is a draft. A change to a live post takes it back to draft until Bob approves it again.
    const date = new Date().toISOString().slice(0, 10), token = was?.token || crypto.randomUUID().replace(/-/g, "");
    if (was) await env.DB.prepare("UPDATE posts SET title = ?, summary = ?, body = ?, bob = ?, origin = ?, photo = ?, status = 'draft' WHERE slug = ?")
      .bind(title, summary, text, bob, origin, photo, slug).run();
    else await env.DB.prepare("INSERT INTO posts (slug, at, date, title, summary, body, photo, bob, origin, status, token) VALUES (?,?,?,?,?,?,?,?,?,'draft',?)")
      .bind(slug, new Date().toISOString(), date, title, summary, text, photo, bob, origin, token).run();
    return Response.json({ ok: true, slug, token, checks: checkText([title, summary, text, bob].join("\n")) });
  }
  return new Response("not found", { status: 404 });
}
async function blogCards(env) {
  try {
    const { results } = await env.DB.prepare("SELECT slug, title, summary, date FROM posts WHERE status = 'live' ORDER BY date DESC, at DESC LIMIT 100").all();
    return results.map(p => `<article class="post-card"><p class="post-date"><time datetime="${escH(p.date)}">${niceDate(p.date)}</time></p><h2><a href="/post/${escH(p.slug)}">${escH(p.title)}</a></h2><p>${escH(p.summary)}</p><a class="more" href="/post/${escH(p.slug)}">Read the story</a></article>`).join("");
  } catch (e) { console.log("blog list", e.message); return ""; }
}
async function blogSitemap(env) { // posts written at /blog-admin go in the sitemap too
  if (!env.DB) return "";
  try {
    const { results } = await env.DB.prepare("SELECT slug, date FROM posts WHERE status = 'live' ORDER BY date DESC LIMIT 1000").all();
    return results.map(p => `<url><loc>https://${DOMAIN}/post/${escH(p.slug)}</loc><lastmod>${escH(p.date)}</lastmod></url>`).join("");
  } catch (e) { console.log("blog sitemap", e.message); return ""; }
}
async function blogPost(env, slug, token) {
  const p = await env.DB.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first().catch(() => null);
  if (!p) return null;
  const draft = p.status !== "live";
  if (draft && !(token && p.token && await sameKey(token, p.token))) return null; // a draft shows only with its preview link
  bin["/__post"] ??= body(ASSETS["/__post"]);
  const photo = p.photo ? `<figure class="post-photo"><img src="${escH(p.photo)}" alt="${escH(p.title)}" loading="eager"></figure>` : "";
  const url = `https://${DOMAIN}/post/${p.slug}`, org = { "@id": `https://${DOMAIN}/#business` };
  const ld = JSON.stringify([{ "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: p.summary,
    datePublished: p.date, dateModified: p.date, url, mainEntityOfPage: url, inLanguage: "en-GB",
    author: { "@type": "Person", name: "Robert Barlow", worksFor: org }, publisher: org,
    ...(p.photo ? { image: `https://${DOMAIN}${p.photo}` } : {}) }]).replace(/</g, "\\u003c");
  const banner = draft ? `<p class="draft-banner">DRAFT: not on the website yet. Only people with this link can see it. Approve it in the blog editor to publish it.</p>` : "";
  const html = new TextDecoder().decode(bin["/__post"])
    .replaceAll("/__post", "/post/" + escH(p.slug));
  return { draft, html: (draft ? html : html.replace('<meta name="robots" content="noindex">', ""))
    .replace('<meta property="og:type" content="website">', '<meta property="og:type" content="article">')
    .replace("</head>", () => `<script type="application/ld+json">${ld}</script>\n</head>`)
    .replaceAll("__P_TITLE__", escH(p.title)).replaceAll("__P_SUMMARY__", escH(p.summary))
    .replaceAll("__P_DATEISO__", escH(p.date)).replaceAll("__P_DATE__", niceDate(p.date))
    .replace("__P_PHOTO__", banner + photo).replace("__P_BODY__", bobsView(p.bob) + storyHtml(p.body)) };
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const host = url.hostname;
    // Old site: every old page goes to its own matching page (same name) on the new address, in one hop.
    // Only once mitechjoinery.co.uk is routed to this worker AND the new site is open to Google (INDEX = "on"):
    // sending the old pages to a hidden site would throw their Google places away.
    if (host === "mitechjoinery.co.uk" || host === "www.mitechjoinery.co.uk") {
      if (env.INDEX !== "on") return new Response("The new site is not switched on yet.", { status: 503, headers: { "retry-after": "86400" } });
      const p = url.pathname.replace(/\/$/, "") || "/";
      return Response.redirect("https://" + DOMAIN + p, 301);
    }
    if (url.protocol === "http:" && host !== "localhost") return Response.redirect("https://" + url.host + url.pathname + url.search, 301);
    if (host === "www." + DOMAIN) return Response.redirect("https://" + DOMAIN + url.pathname + url.search, 301);
    if (url.pathname === "/api/quote" && req.method === "POST") return saveQuote(req, env, ctx, url);
    const bm = url.pathname.match(/^\/api\/blog\/(list|get|save|approve|unpublish|delete)$/);
    if (bm && req.method === "POST") return blogApi(req, env, url, bm[1]);

    // Open to Google only on the real address AND when INDEX = "on" in wrangler.toml. Until Bob says go, every
    // page is sent with "noindex", so the site can be live for adverts without showing in Google.
    const live = host === DOMAIN && env.INDEX === "on";
    const sec = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY",
      "strict-transport-security": "max-age=31536000", "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "content-security-policy": "__CSP__", "cross-origin-opener-policy": "same-origin" };
    if (!live || url.pathname === "/blog-admin") sec["x-robots-tag"] = "noindex"; // preview addresses and the editor stay out of Google
    // While hidden, robots.txt does NOT block crawling: Google has to be able to fetch a page to see its
    // "noindex". Blocking instead can leave a bare address showing in the results.
    if (url.pathname === "/robots.txt") return new Response(live ? `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /blog-admin\n\nSitemap: https://${DOMAIN}/sitemap.xml\n` : "# Not open to search engines yet: every page is sent with noindex.\nUser-agent: *\nDisallow: /api/\n", { headers: { "content-type": "text/plain; charset=utf-8", ...sec } });
    if (url.pathname === "/sitemap.xml") return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">__SITEMAP_URLS__' + await blogSitemap(env) + '</urlset>', { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600", ...sec } });

    const path = url.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
    if (path !== url.pathname && ASSETS[path] && url.pathname !== "/") return Response.redirect("https://" + url.host + path + url.search, 301);
    if (path === "/__post") return new Response(notFound(), { status: 404, headers: { "content-type": "text/html; charset=utf-8", ...sec } });
    if (env.DB && path.startsWith("/post/") && !ASSETS[path]) {
      const page = await blogPost(env, path.slice(6), url.searchParams.get("preview"));
      if (page) return new Response(page.html, { headers: { "content-type": "text/html; charset=utf-8",
        "cache-control": page.draft ? "private, no-store" : "public, max-age=60", ...sec, ...(page.draft ? { "x-robots-tag": "noindex" } : {}) } });
    }
    if (env.DB && path === "/blog") {
      bin[path] ??= body(ASSETS[path]);
      const page = new TextDecoder().decode(bin[path]).replace("<!--DBPOSTS-->", await blogCards(env));
      return new Response(page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60", ...sec } });
    }
    const a = ASSETS[path];
    if (!a && path.startsWith("/img/") && env.MEDIA) {
      const o = await env.MEDIA.get(path.slice(1));
      if (o) return new Response(o.body, { headers: { "content-type": o.httpMetadata?.contentType || "application/octet-stream",
        "cache-control": "public, max-age=86400", etag: o.httpEtag, ...sec } });
    }
    if (!a) return new Response(notFound(), { status: 404, headers: { "content-type": "text/html; charset=utf-8", ...sec } });
    bin[path] ??= body(a);
    if (a.ct.startsWith("text/html") && env.GOOGLE_PLACES_KEY && env.GOOGLE_PLACE_ID) {
      const page = new TextDecoder().decode(bin[path]);
      if (page.includes("<!--REVIEWS-->") || page.includes("<!--REVIEWS_SIDE-->")) {
        const live = await googleReviews(env, ctx).catch(e => (console.log("reviews", e.message), null));
        if (live) return new Response(page.replace(/<!--REVIEWS-->[\s\S]*?<!--\/REVIEWS-->/, () => live.band)
            .replace(/<!--REVIEWS_SIDE-->[\s\S]*?<!--\/REVIEWS_SIDE-->/, () => live.side),
          { headers: { "content-type": a.ct, "cache-control": "public, max-age=300", ...sec } });
      }
    }
    const long = /^\/(fonts|img)\//.test(path) || /\?v=/.test(req.url);
    return new Response(bin[path], { headers: { "content-type": a.ct,
      "cache-control": long ? "public, max-age=31536000, immutable" : "public, max-age=300", ...sec } });
  }
};

function notFound() {
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Mitech Electric Gates</title><link rel="stylesheet" href="/styles.css"></head><body class="nf"><main class="wrap nf-box"><p class="nf-mark"><img src="/img/logo-foot-2x.webp" srcset="/img/logo-foot-1x.webp 300w, /img/logo-foot-2x.webp 600w, /img/logo-foot-3x.webp 900w" sizes="320px" alt="Mitech Electric Gates" width="320" height="135"></p><h1>We can't find that page.</h1><p>It may still be being built, or the address may be wrong.</p><p><a class="btn btn-teal" href="/">Go to the home page</a> <a class="btn btn-line" href="/contact">Get a quote</a></p><p>Or call us on <a href="tel:+441773570577">01773 570577</a>.</p></main></body></html>`;
}
