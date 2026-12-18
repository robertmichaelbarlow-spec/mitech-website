# Builds dist/worker.js: the whole Mitech Electric Gates site in one Cloudflare Worker (pages baked in).
# Each page is site/pages/<slug>.html: a JSON block in <!--meta ... --> then the page body.
# Run: python3 build.py   then   npx wrangler deploy
import base64, datetime, hashlib, html, json, pathlib, re

here = pathlib.Path(__file__).parent
site = here / "site"
S = json.loads((site / "site.json").read_text())
BASE = "https://" + S["domain"]
TODAY = datetime.date.today().isoformat()
esc = html.escape

ORG_ID = BASE + "/#business"
BUSINESS = {
    "@context": "https://schema.org", "@type": "HomeAndConstructionBusiness", "@id": ORG_ID,
    "name": S["name"], "legalName": S["company"], "url": BASE + "/", "telephone": S["phone_intl"], "email": S["email"],
    "foundingDate": S["founded"], "logo": BASE + "/img/logo.png",
    "description": "Electric gates and gate automation for homes in Derbyshire, Nottinghamshire and South Yorkshire. Gates designed, made, fitted and automated by one team since 1989.",
    "address": {"@type": "PostalAddress", "streetAddress": S["street"], "addressLocality": S["town"],
                "addressRegion": S["county"], "postalCode": S["postcode"], "addressCountry": "GB"},
    "openingHoursSpecification": [{"@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "07:30", "closes": "16:30"}],
    "areaServed": [{"@type": "City", "name": a} for a in S["areas"]],
    "sameAs": S["same_as"],
}


def page_meta(path):
    raw = path.read_text()
    m = re.match(r"\s*<!--meta\s*(\{.*?\})\s*-->\s*", raw, re.S)
    if not m:
        raise SystemExit(f"{path.name}: missing <!--meta {{...}} --> block")
    return json.loads(m.group(1)), raw[m.end():]


def nav_html(current):
    cur = ' aria-current="page"'
    return "".join(
        f'<li><a href="{href}"{cur if href == current else ""}>{esc(label)}</a></li>'
        for href, label in S["nav"])


def layout(meta, body, route):
    title, desc = meta["title"], meta["description"]
    canonical = BASE + (route if route != "/" else "/")
    crumbs = meta.get("crumb")
    schema = [BUSINESS] + meta.get("schema", [])
    faqs = re.findall(r"<details>\s*<summary>(.*?)</summary>\s*<p>(.*?)</p>", body, re.S)
    if faqs:  # FAQ markup always matches the questions shown on the page
        strip = lambda t: html.unescape(re.sub(r"<[^>]+>", "", t)).strip()
        schema.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": strip(q), "acceptedAnswer": {"@type": "Answer", "text": strip(a)}} for q, a in faqs]})
    if crumbs:
        schema.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": crumbs, "item": canonical}]})
    ph = S.get("posthog_key", "")
    analytics_meta = f'<meta name="ph-key" content="{esc(ph)}">' if ph else ""
    year = datetime.date.today().year
    areas = ", ".join(S["areas"][:-1]) + " and " + S["areas"][-1]
    return f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{esc(S['name'])}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{BASE}/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2b3138">
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/tenor-sans-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/atkinson-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v={STYLE_V}">
{analytics_meta}
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>
</head>
<body class="{meta.get('body_class', '')}">
<a class="skip" href="#main">Skip to the page</a>
<header class="masthead">
  <div class="wrap bar">
    <a class="brand" href="/" aria-label="{esc(S['name'])}, home">
      <img src="/img/logo-header.svg" alt="Mitech Electric Gates" width="150" height="50">
    </a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav id="site-nav" class="site-nav" aria-label="Main">
      <ul>{nav_html(route)}</ul>
      <a class="btn btn-teal nav-quote" href="/contact">Get a quote</a>
    </nav>
    <a class="phone" href="tel:{S['phone_intl']}"><span class="phone-label">Call</span> {S['phone']}</a>
  </div>
</header>
<main id="main">
{body}
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <img class="foot-logo" src="/img/logo.svg" alt="Mitech Electric Gates, established 1989" width="260" height="105">
      <p>Electric gates and gate automation for homes in {areas}. Made and fitted by one team since {S['founded']}.</p>
    </div>
    <div>
      <h2 class="foot-h">Talk to us</h2>
      <p><a href="tel:{S['phone_intl']}">{S['phone']}</a><br><a href="mailto:{S['email']}">{S['email']}</a><br>{S['hours']}</p>
    </div>
    <div>
      <h2 class="foot-h">Find us</h2>
      <address>{esc(S['street'])}<br>{S['town']}, {S['county']}<br>{S['postcode']}</address>
    </div>
    <div>
      <h2 class="foot-h">Watch our jobs</h2>
      <p><a href="https://www.youtube.com/@mitechjoinery" rel="noopener">YouTube</a><br>
      <a href="https://www.instagram.com/mitechjoinery/" rel="noopener">Instagram</a><br>
      <a href="https://www.facebook.com/Woodengatesforsale" rel="noopener">Facebook</a></p>
    </div>
  </div>
  <div class="wrap foot-legal">
    <p>{esc(S['name'])} is a trading name of {S['company']}, registered in England and Wales, company number {S['company_no']}. Registered office: {esc(S['registered_office'])}.</p>
    <p><a href="/privacy">Privacy</a> <span aria-hidden="true">/</span> <a href="/sitemap.xml">Sitemap</a> <span aria-hidden="true">/</span> &copy; {year} {S['company']}</p>
  </div>
</footer>
<div class="count-note" id="count-note" hidden>
  <p>We count visits to this site so we can improve it. No cookies, nothing that names you.</p>
  <button type="button" class="link-btn" data-optout>Don't count me</button>
  <button type="button" class="link-btn" data-close>OK</button>
</div>
<script src="/site.js?v={SCRIPT_V}" defer></script>
</body>
</html>
"""


# ---- collect pages ----
pages = {}
for p in sorted((site / "pages").glob("*.html")):
    meta, body = page_meta(p)
    route = "/" if p.stem == "index" else "/" + p.stem.replace("__", "/")
    pages[route] = (meta, body)

css = (site / "styles.css").read_bytes()
js = (site / "site.js").read_bytes()
STYLE_V = hashlib.sha256(css).hexdigest()[:8]
SCRIPT_V = hashlib.sha256(js).hexdigest()[:8]

assets = {}
def add(route, data, ct):
    assets[route] = {"ct": ct, "b64": base64.b64encode(data).decode()}

for route, (meta, body) in pages.items():
    add(route, layout(meta, body, route).encode(), "text/html; charset=utf-8")
add("/styles.css", css, "text/css; charset=utf-8")
add("/site.js", js, "text/javascript; charset=utf-8")
types = {".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8"}
for folder in ("fonts", "img"):
    for f in sorted((site / folder).iterdir()):
        if f.suffix in types:
            add(f"/{folder}/{f.name}", f.read_bytes(), types[f.suffix])
if (site / "llms.txt").exists():
    add("/llms.txt", (site / "llms.txt").read_bytes(), "text/plain; charset=utf-8")

# ---- sitemap: every real page, the home page first ----
def prio(r):
    return "1.0" if r == "/" else ("0.9" if r in ("/electric-gates", "/gate-automation", "/contact") else "0.7")
sitemap_urls = "".join(
    f"<url><loc>{BASE}{r}</loc><lastmod>{TODAY}</lastmod><priority>{prio(r)}</priority></url>"
    for r in sorted(pages, key=lambda r: (r != "/", r)) if not pages[r][0].get("noindex"))

# ---- Content-Security-Policy ----
ph_on = bool(S.get("posthog_key"))
csp = ("default-src 'self'; script-src 'self'" + (" https://eu-assets.i.posthog.com" if ph_on else "") +
       "; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'" +
       (" https://eu.i.posthog.com https://eu-assets.i.posthog.com" if ph_on else "") +
       "; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'; upgrade-insecure-requests")

src = ((here / "src" / "worker.js").read_text()
       .replace("__ASSETS__", json.dumps(assets))
       .replace("__CSP__", csp)
       .replace("__SITEMAP_URLS__", sitemap_urls)
       .replace("__DOMAIN__", S["domain"]))
(here / "dist").mkdir(exist_ok=True)
(here / "dist" / "worker.js").write_text(src)

# ---- launch check: every old page must have its own matching new page ----
missing = [r for r in S["old_pages"] if r not in pages]
print(f"built {len(src) // 1024} KB, {len(pages)} pages: {', '.join(sorted(pages))}")
if missing:
    print(f"NOT READY TO LAUNCH: {len(missing)} old pages still need their new page: {', '.join(missing)}")
