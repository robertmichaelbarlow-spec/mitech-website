// Mitech Electric Gates (mitechelectricgates.co.uk). Pages are baked in at build time by build.py.
import { EmailMessage } from "cloudflare:email";
const ASSETS = __ASSETS__;
const DOMAIN = "__DOMAIN__";
const bin = {};
const body = a => Uint8Array.from(atob(a.b64), c => c.charCodeAt(0));
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
const oneLine = v => v.replace(/[\r\n]+/g, " ");
const b64 = t => btoa(String.fromCharCode(...new TextEncoder().encode(t)));
const WANTS = ["New electric gates", "Automate my existing gate", "Gates only, no motors", "Service or repair of a gate we fitted", "Not sure yet"];

// Optional: email each new quote request to Mitech (needs the MAIL binding in wrangler.toml).
async function alertInbox(env, r, id, photos) {
  const subject = `New gate enquiry: ${r.name}, ${r.postcode || "no postcode"} (${r.want})`;
  const text = [
    "Someone just asked for a quote on " + DOMAIN + ".", "",
    `Name:      ${r.name}`, `Phone:     ${r.phone || "-"}`, `Email:     ${r.email || "-"}`,
    `Postcode:  ${r.postcode || "-"}`, `Wants:     ${r.want}`, `Photos:    ${photos}`, `Ref:       ${id}`, "",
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
    want: WANTS.includes(d.want) ? d.want : "Not sure yet", msg: clean(d.msg, 3000), page: clean(d.page, 120) };
  const emailOk = !r.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email);
  if (!r.name || (!r.phone && !r.email) || !emailOk) return new Response("missing", { status: 400 });
  const photos = (Array.isArray(d.photos) ? d.photos : []).slice(0, 4)
    .map(p => String(p || "")).filter(p => p.startsWith("data:image/jpeg;base64,") && p.length < 700_000);
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO quotes (id,at,name,phone,email,postcode,want,msg,page,photos,ip_country,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,'new')")
    .bind(id, new Date().toISOString(), r.name, r.phone, r.email, r.postcode, r.want, r.msg, r.page, photos.length, req.cf?.country ?? "").run();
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
  const html = `<section class="reviews" aria-labelledby="rev-h"><div class="wrap"><div class="rev-head"><h2 id="rev-h">What our customers say</h2><p class="rev-score">${score}</p><p class="rev-links"><a href="${escH(p.googleMapsUri)}" rel="noopener">See all our Google reviews</a>, or read them on <a href="https://www.facebook.com/Woodengatesforsale/reviews" rel="noopener">Facebook</a> and <a href="https://www.yell.com/biz/mitech-joinery-ripley-9816347/" rel="noopener">Yell</a></p></div><div class="rev-row">${cards}</div><p class="rev-src">Reviews from Google</p></div></section>`;
  memo = { at: Date.now(), html };
  return html;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const host = url.hostname;
    if (url.protocol === "http:" && host !== "localhost") return Response.redirect("https://" + url.host + url.pathname + url.search, 301);
    // Old site: every old page goes to its own matching page (same name) on the new address. Only switched on
    // once mitechjoinery.co.uk is routed to this worker, at launch.
    if (host === "mitechjoinery.co.uk" || host === "www.mitechjoinery.co.uk") {
      const p = url.pathname.replace(/\/$/, "") || "/";
      return Response.redirect("https://" + DOMAIN + p, 301);
    }
    if (host === "www." + DOMAIN) return Response.redirect("https://" + DOMAIN + url.pathname + url.search, 301);
    if (url.pathname === "/api/quote" && req.method === "POST") return saveQuote(req, env, ctx, url);

    const live = host === DOMAIN;
    const sec = { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "x-frame-options": "DENY",
      "strict-transport-security": "max-age=31536000", "permissions-policy": "camera=(), microphone=(), geolocation=()",
      "content-security-policy": "__CSP__", "cross-origin-opener-policy": "same-origin" };
    if (!live) sec["x-robots-tag"] = "noindex"; // preview addresses stay out of Google
    if (url.pathname === "/robots.txt") return new Response(live ? `User-agent: *\nAllow: /\nSitemap: https://${DOMAIN}/sitemap.xml\n` : "User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain", ...sec } });
    if (url.pathname === "/sitemap.xml") return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">__SITEMAP_URLS__</urlset>', { headers: { "content-type": "application/xml", ...sec } });

    const path = url.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
    if (path !== url.pathname && ASSETS[path] && url.pathname !== "/") return Response.redirect("https://" + url.host + path + url.search, 301);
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
      if (page.includes("<!--REVIEWS-->")) {
        const live = await googleReviews(env, ctx).catch(e => (console.log("reviews", e.message), null));
        if (live) return new Response(page.replace(/<!--REVIEWS-->[\s\S]*?<!--\/REVIEWS-->/, live),
          { headers: { "content-type": a.ct, "cache-control": "public, max-age=300", ...sec } });
      }
    }
    const long = /^\/(fonts|img)\//.test(path) || /\?v=/.test(req.url);
    return new Response(bin[path], { headers: { "content-type": a.ct,
      "cache-control": long ? "public, max-age=31536000, immutable" : "public, max-age=300", ...sec } });
  }
};

function notFound() {
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found | Mitech Electric Gates</title><link rel="stylesheet" href="/styles.css"></head><body class="nf"><main class="wrap nf-box"><p class="nf-mark"><img src="/img/logo.svg" alt="Mitech Electric Gates" width="320" height="129"></p><h1>We can't find that page.</h1><p>It may still be being built, or the address may be wrong.</p><p><a class="btn btn-teal" href="/">Go to the home page</a> <a class="btn btn-line" href="/contact">Get a quote</a></p><p>Or call us on <a href="tel:+441773570577">01773 570577</a>.</p></main></body></html>`;
}
