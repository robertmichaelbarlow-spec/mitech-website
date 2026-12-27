# Builds dist/worker.js: the whole Mitech Electric Gates site in one Cloudflare Worker (pages baked in).
# Each page is site/pages/<slug>.html: a JSON block in <!--meta ... --> then the page body.
# Run: python3 build.py   then   npx wrangler deploy
import os, base64, datetime, hashlib, html, json, pathlib, re

here = pathlib.Path(__file__).parent
site = here / "site"
S = json.loads((site / "site.json").read_text())
BASE = "https://" + S["domain"]
TODAY = datetime.date.today().isoformat()
esc = html.escape

ICONS = {  # simple 24px icons, drawn with currentColor
    "check": '<path d="M4.5 12.5l4.8 4.8L19.5 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    "phone": '<path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/>',
    "whatsapp": '<path fill-rule="evenodd" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.2 15.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 0 1 12 3.8ZM9.2 7.4c.2 0 .4 0 .6.4l.8 1.9c.1.2.1.4 0 .6l-.5.7c-.1.2-.1.3 0 .5.6 1.1 1.5 2 2.6 2.6.2.1.3.1.5 0l.6-.7c.2-.2.4-.2.6-.1l1.8.9c.3.1.4.3.4.5 0 .9-.6 1.8-1.5 2-1 .2-2.6-.1-4.4-1.6-1.6-1.4-2.6-3-2.9-4.2-.2-1 .3-2 1.1-2.4.1-.1.2-.1.3-.1Z"/>',
    "youtube": '<path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C2 8.9 2 12 2 12s0 3.1.4 4.8a2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8ZM10 15.1V8.9l5.2 3.1Z"/>',
    "instagram": '<path d="M12 7.2A4.8 4.8 0 1 0 12 16.8 4.8 4.8 0 0 0 12 7.2Zm0 7.9a3.1 3.1 0 1 1 0-6.2 3.1 3.1 0 0 1 0 6.2ZM17.1 5.8a1.1 1.1 0 1 0 0 2.3 1.1 1.1 0 0 0 0-2.3ZM16.5 2H7.5A5.5 5.5 0 0 0 2 7.5v9A5.5 5.5 0 0 0 7.5 22h9a5.5 5.5 0 0 0 5.5-5.5v-9A5.5 5.5 0 0 0 16.5 2Zm3.7 14.5a3.7 3.7 0 0 1-3.7 3.7h-9a3.7 3.7 0 0 1-3.7-3.7v-9a3.7 3.7 0 0 1 3.7-3.7h9a3.7 3.7 0 0 1 3.7 3.7Z"/>',
    "facebook": '<path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.3v3.2h2.8V22Z"/>',
    "tiktok": '<path d="M16.6 2h-3.3v13.4a2.8 2.8 0 1 1-2-2.7V9.3a6.1 6.1 0 1 0 5.3 6.1V8.6a7.9 7.9 0 0 0 4.4 1.4V6.7A4.6 4.6 0 0 1 16.6 2Z"/>',
}
def icon(name, size=20):
    return f'<svg class="ico" viewBox="0 0 24 24" width="{size}" height="{size}" fill="currentColor" aria-hidden="true">{ICONS[name]}</svg>'
import urllib.parse
WA_LINK = "https://wa.me/" + S["whatsapp"] + "?text=" + urllib.parse.quote("Hi Mitech, I'd like to ask about electric gates.")


def social_links(cls):
    return "".join(f'<a class="{cls}" href="{x["url"]}" rel="noopener" aria-label="Mitech on {x["name"]}">{icon(x["icon"])}<span>{x["name"]}</span></a>'
                   for x in S["social"] if x["url"])

def stars(n=5):
    return '<span class="stars" aria-hidden="true">' + "&#9733;" * n + "</span>"

PLATFORMS = (("google", "Google"), ("facebook", "Facebook"), ("yell", "Yell"), ("freeindex", "FreeIndex"))

def towns_text():
    T = S["towns"]
    return ", ".join(T[:-1]) + " and " + T[-1]

def review_total_text(tot):
    """One line for every platform together: weighted average and total count (the platforms give no 5-star count).
    The Worker has the same sum in totalText() for the live numbers: keep the two in step."""
    have = [(n, tot[k]) for k, n in PLATFORMS if tot.get(k) and tot[k].get("count")]
    count = sum(v["count"] for _, v in have)
    avg = sum(v["rating"] * v["count"] for _, v in have) / count
    names = [n for n, _ in have]
    where = ", ".join(names[:-1]) + " and " + names[-1] if len(names) > 1 else names[0]
    return f"{avg:.1f} average from {count} reviews on {where}"

def reviews_side():
    """What our customers say, as the right-hand column beside the intro (Bob: gets people to the gates sooner)."""
    L = S["review_links"]
    items = [f'<a href="{u}" rel="noopener">{n}</a>' for n, u in (("Google", L.get("google")), ("Facebook", L.get("facebook")), ("Yell", L.get("yell")), ("FreeIndex", L.get("freeindex"))) if u]
    links = ", ".join(items[:-1]) + " and " + items[-1] if len(items) > 1 else "".join(items)
    cards = "".join(f'''<figure class="rev-card">{stars()}<blockquote>{esc(r["text"])}</blockquote><figcaption><b>{esc(r["name"])}</b> on {esc(r["source"])}</figcaption></figure>''' for r in S["reviews_fallback"])
    return f'''<!--REVIEWS_SIDE--><div class="rev-side" aria-labelledby="rev-h"><div class="rev-head"><h2 id="rev-h">What our customers say</h2><p class="rev-score">{stars()} <span>{review_total_text(S["review_totals"])}</span></p></div>
<div class="rev-row">{cards}</div><p class="rev-links">Read more reviews on {links}</p></div><!--/REVIEWS_SIDE-->'''

def reviews_block():
    L = S["review_links"]
    items = [f'<a href="{u}" rel="noopener">{n}</a>' for n, u in (("Google", L.get("google")), ("Facebook", L.get("facebook")), ("Yell", L.get("yell")), ("FreeIndex", L.get("freeindex"))) if u]
    links = ", ".join(items[:-1]) + " and " + items[-1] if len(items) > 1 else "".join(items)
    cards = "".join(f'''<figure class="rev-card">{stars()}<blockquote>{esc(r["text"])}</blockquote><figcaption><b>{esc(r["name"])}</b> on {esc(r["source"])}</figcaption></figure>''' for r in S["reviews_fallback"])
    return f'''<!--REVIEWS--><section class="reviews" aria-labelledby="rev-h"><div class="wrap">
<div class="rev-head"><h2 id="rev-h">What our customers say</h2><p class="rev-score">{stars()} <span>{review_total_text(S["review_totals"])}</span></p><p class="rev-links">Read more reviews on {links}</p></div>
<div class="rev-row">{cards}</div></div></section><!--/REVIEWS-->'''

def mins(secs):
    return f"{secs // 60}:{secs % 60:02d}"

def videos_block():
    """One neat strip: long videos and Shorts side by side. A press plays it right here (no YouTube or TikTok account needed);
    without JavaScript the link simply opens YouTube."""
    vids = "".join(f'''<a class="vs-item vs-long" href="https://www.youtube.com/watch?v={v["id"]}" data-yt="{v["id"]}" rel="noopener"><span class="vs-thumb"><img src="https://i.ytimg.com/vi/{v["id"]}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy"><span class="vs-play" aria-hidden="true">{icon("youtube", 40)}</span><span class="vs-len">{mins(v["secs"])}</span></span><span class="vs-title">{esc(v["title"])}</span></a>''' for v in S["videos"])
    shorts = "".join(f'''<a class="vs-item vs-short" href="https://www.youtube.com/shorts/{v["id"]}" data-yt="{v["id"]}" data-tall rel="noopener"><span class="vs-thumb"><img src="https://i.ytimg.com/vi/{v["id"]}/hqdefault.jpg" alt="" width="480" height="360" loading="lazy"><span class="vs-play" aria-hidden="true">{icon("youtube", 30)}</span><span class="vs-len">Short</span></span><span class="vs-title">{esc(v["title"])}</span></a>''' for v in S["shorts"])
    return f'''<section class="sec sec-dark social-sec vs-sec" aria-labelledby="vid-h"><div class="wrap-wide">
<div class="vs-head"><div><h2 id="vid-h">Watch our jobs</h2><p>Real gates, real customers, filmed by us. Press any video to play it here.</p></div><div class="follow"><span>Follow us</span>{social_links("follow-btn")}</div></div>
<div class="vstrip"><!--VSTRIP-->{vids}{shorts}<!--/VSTRIP--></div>
</div></section>
<dialog class="vs-box" aria-label="Video"><button class="vs-close" type="button" aria-label="Close video">&times;</button><div class="vs-frame"></div></dialog>'''

def video_schema():
    return [{"@context": "https://schema.org", "@type": "VideoObject", "name": v["title"], "description": v["desc"],
             "thumbnailUrl": f"https://i.ytimg.com/vi/{v['id']}/hqdefault.jpg", "uploadDate": v["date"],
             "duration": f"PT{v['secs'] // 60}M{v['secs'] % 60}S", "contentUrl": f"https://www.youtube.com/watch?v={v['id']}",
             "embedUrl": f"https://www.youtube.com/embed/{v['id']}", "publisher": {"@id": ORG_ID}} for v in S["videos"]]

CATS = json.loads((site / "categories.json").read_text())
CAT_BY = {c["slug"]: c for c in CATS}

NAMES = json.loads((site / "names.json").read_text())["names"]

from PIL import Image as _PIL
_DIM = {}
def dims(src):
    """Real pixel size of a photo under site/ (cached)."""
    if src not in _DIM:
        try:
            _DIM[src] = _PIL.open(site / src.lstrip("/")).size
        except Exception:
            _DIM[src] = (800, 600)
    return _DIM[src]


def arcls(src):
    """Class carrying a photo's shape (width/height). The site's CSP blocks inline styles, so build.py writes
    one tiny rule per shape into styles.css (see AR_CSS)."""
    w, h = dims(src)
    return f"ar-{round(100 * w / h)}"


def gal_items(gallery):
    """Gallery in neat rows (Bob, 22 Dec 2026 "organise better"): photos of the same job sit side by side,
    every photo in a row has the same height, widths follow each photo's own shape so the whole gate shows."""
    order, seen = [], {}
    for g in gallery:
        key = (NAMES.get(g["src"]) or [g["src"]])[0]
        if key not in seen:
            seen[key] = []
            order.append(key)
        seen[key].append(g)
    out = []
    for key in order:
        for g in seen[key]:
            w, h = dims(g["src"])
            ar = round(w / h, 3)
            tag = cap(g["src"]) or (f'<figcaption class="job-tag">{esc(" · ".join(x.strip() for x in g["finish"].split(",")))}</figcaption>' if g.get("finish") else "")
            out.append(f'<figure class="gal-item {arcls(g["src"])}"><img src="{g["src"]}" alt="{esc(g["alt"])}" width="{w}" height="{h}" loading="lazy" sizes="(max-width: 600px) 100vw, {round(ar * 330)}px">{tag}</figure>')
    return "".join(out)


def page_photos(m):
    """{{PHOTOS:name,name}} on a hand-written gate page: photos picked from the gate style galleries."""
    by = {g["src"]: g for c in CATS for g in c.get("gallery", [])}
    return gal_items([by[f"/img/gallery/{n}.webp"] for n in m.group(1).split(",")])


def cap(src, cls="capb"):
    """Option B label (Bob, 22 Dec 2026): a dark strip under the photo with the gate's name, then wood and finish as pills."""
    n = NAMES.get(src)
    if not n:
        return ""
    chips = "".join(f"<span>{esc(x)}</span>" for x in n[1:])
    return f'<figcaption class="{cls}"><span class="n">{esc(n[0])}</span>{f"<span class=chips>{chips}</span>" if chips else ""}</figcaption>'

def gt_tile(c, name=None, href=None, img=None):
    name, href = name or c["name"], href or "/" + c["slug"]
    img = img or c.get("tile", "/img/types/" + c["slug"] + ".webp")
    return f'''<a class="gt" href="{href}"><img src="{img}" alt="{esc(name)}" width="384" height="288" loading="lazy"><span>{esc(name)}</span></a>'''

def electric_tiles():
    """Home page (Bob, 22 Dec 2026 13:06): only the eight electric tiles, two across, big and bold, then one button to the styles."""
    ele = "".join(gt_tile({"name": e["name"]}, e["name"], e["href"], e["img"]) for e in S["electric_tiles"])
    return f'''<div class="gt-groups gt-big"><div class="gt-grid">{ele}</div>
<a class="gt gt-find" href="/gate-styles"><img src="/img/tiles/find-your-style.webp" alt="Classic Pathway gates in oiled Iroko by Mitech" width="1400" height="788" loading="lazy"><span>Find your style<small>See all our gate designs</small></span></a></div>'''

STYLE_LINKS = False

def gate_types(exclude=None):
    """Every named style (the "Find your style" tiles), for /gate-styles and the hardwood gates page."""
    styles = [s for s in S["style_tiles"] if s["href"].split("#")[0] != "/" + str(exclude)]
    # Bob (22 Dec 13:27): for launch these are pictures only, nothing to press. To make them links again,
    # set STYLE_LINKS = True: each tile becomes <a href> to its page (data-href keeps the address).
    def wf(s):
        n = NAMES.get(s["img"])
        return " · ".join(n[1:]) if n and len(n) > 1 else s["note"]
    tag = (lambda s: f'a class="gt gt-style" href="{s["href"]}"') if STYLE_LINKS else (lambda s: f'div class="gt gt-style gt-still" data-href="{s["href"]}"')
    end = "a" if STYLE_LINKS else "div"
    sty = "".join(f'''<{tag(s)}><img src="{s["img"]}" alt="{esc(s["name"])}" width="384" height="288" loading="lazy"><span>{esc(s["name"])}<small>{esc(wf(s))}</small></span></{end}>''' for s in styles)
    return f'''<div class="gt-groups gt-styles"><div class="gt-grid">{sty}</div></div>'''

LOGOS = {  # from Bob's supplier sheet (Dec 2026); name, file, size in px
    "dea": ("DEA", 123, 78), "nice": ("Nice", 89, 89), "aes": ("AES Global", 166, 85), "accoya": ("Accoya", 230, 134),
    "bft": ("BFT", 101, 77), "came": ("CAME", 195, 57), "roger": ("Roger Technology", 196, 77), "daitem": ("Daitem", 164, 75),
    "videx": ("Videx", 203, 43), "aso": ("ASO Safety Solutions", 191, 73), "tricoya": ("Tricoya", 245, 93)}

def brands_block(extra=""):
    """Brands we stand behind (Bob): what we fit every day, big; brands we trust for repairs and upgrades, smaller.
    Never implies we fit the second row as standard."""
    def logo(k):
        n, w, h = LOGOS[k]
        return f'<li class="logo-tile"><img src="/img/brands/{k}.png" alt="{esc(n)}" width="{w}" height="{h}" loading="lazy"></li>'
    chip = lambda n: f'<li class="brand-chip">{esc(n)}</li>'
    main = "".join(logo(k) for k in ("dea", "nice", "aes")) + chip("Akuvox") + logo("accoya")
    trust = "".join(logo(k) for k in ("bft", "came", "roger", "daitem", "videx", "aso", "tricoya"))
    return f'''<section class="brands" aria-labelledby="br-h"><div class="wrap">
<h2 id="br-h" class="brands-h">Brands we stand behind</h2>
<p class="brands-sub">The motors, intercoms and timber we fit every day.</p>
<ul class="logo-row logo-main">{main}</ul>
<p class="brands-std">DHF qualified members (<b>DHF</b>, the Door &amp; Hardware Federation).</p>
<h3 class="brands-h3">Other brands we trust and work with, on repairs and motor upgrades</h3>
<ul class="logo-row logo-trust">{trust}</ul>{extra}
</div></section>'''

# Small spaced capital label above section headings (Bob, after Innov8): "— REAL JOBS" over "Before and after"
KICKERS = {"Our electric gates": "Our gates", "Find your style": "Our designs", "What our customers say": "Reviews", "Before and after": "Real jobs",
           "Watch our jobs": "On film", "Brands we stand behind": "Kit we trust", "What we do": "Our services",
           "How a job runs": "Start to finish", "Gate safety: the rules we work to": "Safety first",
           "A family firm since 1989": "About us", "Where we work": "Local to you", "Thinking about electric gates?": "Free quote",
           "All our gate styles": "More styles", "You might also like": "Keep looking", "Three finishes": "Our work", "Our work": "Our work"}

def add_kickers(body):
    def put(m):
        k = None if "data-plain" in (m.group(1) or "") else KICKERS.get(html.unescape(m.group(2)).strip())  # data-plain: no label here
        return f'<p class="kicker">{esc(k)}</p>{m.group(0)}' if k else m.group(0)
    return re.sub(r'<h2(\s[^>]*)?>([^<]+)</h2>', put, body)

def quiz_block():
    """Gate planner (Bob, 21 Dec 2026): one tap-to-pick question at a time, a gate drawing that builds up,
    Bob's tip and a job photo per answer, then a quote request to D1. Questions live in site/quiz.json."""
    Q = json.loads((site / "quiz.json").read_text())
    data = json.dumps(dict({k: Q[k] for k in ("questions", "tip_placeholder")}, names={o["img"]: NAMES[o["img"]] for q in Q["questions"] for o in q["options"] if o.get("img") in NAMES}), ensure_ascii=False).replace("</", "<\\/")
    plain = "".join(f"<li>{esc(q['q'])}</li>" for q in Q["questions"] if not q.get("only_after"))
    return f"""<section class="sec quiz-sec" id="plan-your-gate" aria-labelledby="quiz-h">
  <div class="wrap">
    <div class="sec-head quiz-head">
      <p class="kicker">Plan your gate</p>
      <h2 id="quiz-h">Design your gate in <span class="qh-key">60 seconds</span></h2>
      <p class="quiz-why">Tap a few answers and watch your gate draw itself. Robert sees exactly what you're after, so your first call is quick and your quote is right first time.</p>
      <ul class="quiz-perks">
        <li>{icon("check", 18)}Free, no obligation</li>
        <li>{icon("check", 18)}About a minute</li>
        <li>{icon("check", 18)}See your gate as you go</li>
        <li>{icon("check", 18)}Robert rings you back</li>
      </ul>
    </div>
    <div class="quiz" data-quiz>
      <div class="quiz-left">
      <div class="quiz-main">
        <div class="quiz-bar" aria-hidden="true"><span></span></div>
        <div class="quiz-stage" aria-live="polite">
          <noscript><ol class="quiz-plain">{plain}</ol><p>Have those answers handy and ring Robert on <a href="tel:{S['phone_intl']}">{S['phone']}</a>.</p></noscript>
        </div>
      </div>
      <figure class="quiz-photo" hidden><img alt="A real Mitech job that matches your answer" width="640" height="480" decoding="async"><figcaption class="capb" hidden></figcaption></figure>
      </div>
      <aside class="quiz-side">
        <div class="quiz-draw" aria-hidden="true"></div>
        <div class="quiz-tip" hidden></div>
      </aside>
    </div>
    <div class="quiz-human">
      <div class="quiz-face has-photo"><img src="/img/robert.webp" alt="Robert Barlow of Mitech" width="120" height="120" loading="lazy"></div>
      <div><p class="quiz-human-t">Rather just talk it through? There's a real person on the end of the phone.</p>
      <a class="btn btn-big quiz-call" href="tel:{S['phone_intl']}">{icon("phone", 22)}<span>Call Robert on {S['phone']}</span></a></div>
    </div>
  </div>
  <script type="application/json" id="quiz-data">{data}</script>
</section>"""


def before_after():
    def words(x):  # the job's name plate, fixed to the bottom of its photo (intro_html is our own trusted text)
        tag = "<small>" + "".join(f"<span>{esc(t.strip())}</span>" for t in x["tag"].split("·")) + "</small>" if x.get("tag") else ""
        return f'''<div class="ba-plate"><h3>{esc(x["title"])}</h3><p>{x.get("intro_html", "")}</p>{tag}</div>''' if x.get("title") else ""
    # Each entry in site.json "before_after" is one slide. To add a pair: put two 1024x576 webp
    # photos (same framing) in site/img/ba/, add an entry, build, upload media, deploy.
    items = [x for x in S.get("before_after", []) if not x.get("placeholder")]
    n = len(items)
    def slide(i, x):
        return f'''<figure class="ba-item ba-slide" role="group" aria-roledescription="slide" aria-label="{i + 1} of {n}"><div class="ba" data-ba><img class="ba-before" src="{x["before"]}" alt="{esc(x.get("title", ""))}: {esc(x.get("before_label", "Before"))}" width="1024" height="576" loading="lazy"><img class="ba-after" src="{x["after"]}" alt="{esc(x.get("title", ""))}: {esc(x.get("after_label", "After"))}" width="1024" height="576" loading="lazy"><span class="ba-tag ba-tag-b">{esc(x.get("before_label", "Before"))}</span><span class="ba-tag ba-tag-a">{esc(x.get("after_label", "After"))}</span><span class="ba-line" aria-hidden="true"><span class="ba-knob"></span></span><input class="ba-range" type="range" min="0" max="100" value="50" aria-label="Slide between before and after"></div>{words(x)}{f'<figcaption>{esc(x["caption"])}</figcaption>' if x.get("caption") else ""}</figure>'''
    slides = "".join(slide(i, x) for i, x in enumerate(items))
    nav = ""
    if n > 1:
        dots = "".join(f'<button type="button" class="ba-dot" aria-label="Show pair {i + 1}"></button>' for i in range(n))
        nav = f'''<button type="button" class="ba-arrow ba-prev" aria-label="Previous pair"></button><button type="button" class="ba-arrow ba-next" aria-label="Next pair"></button><div class="ba-dots">{dots}</div>'''
    return f'''<section class="sec sec-dark ba-sec" aria-labelledby="ba-h"><div class="wrap-wide"><div class="sec-head"><h2 id="ba-h">Before and after</h2><p>Move across the picture to see the change. Use the arrows for more jobs.</p></div><div class="ba-show" data-ba-show aria-roledescription="carousel" aria-label="Before and after photos"><div class="ba-view"><div class="ba-track">{slides}</div></div>{nav}</div></div></section>'''

def pair_cards(c):
    """Front and back photos of the same gate that turn round when pressed."""
    return "".join(f'''<figure class="fb-card"><button class="fb-flip" type="button" aria-pressed="false" aria-label="Turn round: {esc(p["alt"])}"><span class="fb-face fb-front"><img src="{p["front"]}" alt="{esc(p["alt"])}, front" width="1024" height="768" loading="lazy"><span class="fb-hint">Front</span></span><span class="fb-face fb-back"><img src="{p["back"]}" alt="{esc(p["alt"])}, {esc(p.get("other", "back"))}" width="1024" height="768" loading="lazy"><span class="fb-hint">{esc(p.get("other", "back").capitalize())}</span></span></button>{cap(p["front"]) or f'<figcaption class="job-tag">{esc(" · ".join(w.strip() for w in p["finish"].split(",")))}</figcaption>'}</figure>''' for p in c["pairs"])


def category_page(c):
    secs = "".join(f'<h2 id="{re.sub(r"[^a-z]+", "-", h.lower()).strip("-")}">{esc(h)}</h2><p>{esc(t)}</p>' for h, t in c["sections"])
    faqs = "".join(f"<details><summary>{esc(q)}</summary><p>{esc(a)}</p></details>" for q, a in c["faqs"])
    rel = "".join(f'''<a class="gt" href="/{r}"><img src="{CAT_BY[r].get("tile", "/img/types/" + r + ".webp")}" alt="{esc(CAT_BY[r]["name"])}" width="384" height="288" loading="lazy"><span>{esc(CAT_BY[r]["name"])}</span></a>''' for r in c["related"])
    gallery = ""
    if c.get("gallery"):
        figs = gal_items(c["gallery"])
        gallery = f'''<section class="sec sec-white"><div class="wrap"><div class="sec-head"><h2>{esc(c.get("gallery_title", "Our work"))}</h2></div><div class="gal">{figs}</div></div></section>'''
    if c.get("pairs"):
        cards = pair_cards(c)
        gallery = f'''<section class="sec sec-white fb-sec"><div class="wrap"><div class="sec-head"><h2>{esc(c.get("pairs_title", "Front and back"))}</h2><p>{esc(c.get("pairs_intro", ""))}</p></div><div class="fb-grid">{cards}</div></div></section>''' + gallery
    grid = f'''<section class="sec sec-white"><div class="wrap"><div class="sec-head"><h2>All our gate styles</h2></div>{gate_types(c["slug"])}</div></section>''' if c.get("show_grid") else ""
    body = f'''<section class="hero-sub cat-hero"><div class="wrap cat-hero-grid"><div>
<p class="crumbs"><a href="/">Home</a> / {esc(c["name"])}</p>
<h1>{esc(c["h1"])}</h1><p class="lead">{esc(c["lead"])}</p>
<p class="hero-call">Call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a> for a free quote.</p></div>
<figure class="cat-photo"><img src="/img/types/{c["slug"]}.webp" alt="{esc(c["name"])} by Mitech" width="384" height="288">{cap("/img/types/" + c["slug"] + ".webp")}</figure></div></section>
<div class="wrap short-band"><aside class="in-short" aria-labelledby="short-h"><h2 id="short-h">In short</h2><p>{esc(c["short"])}</p></aside></div>
<section class="sec"><div class="wrap two-col"><article class="prose">{secs}
<p>Want it electric? Read our guide to <a href="/electric-gates">electric gates</a>.</p>
<h2>Questions</h2><div class="faq">{faqs}</div></article>
<aside class="side-card"><h2>Free quote</h2><p>Tell us about your gate and we will call you back.</p><p><a class="btn btn-teal" href="/contact">Get a free quote</a></p><p>Or call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a></p></aside></div></section>
{gallery}
<section class="sec sec-dark"><div class="wrap"><div class="sec-head"><h2>You might also like</h2></div><div class="gt-grid gt-3">{rel}</div></div></section>
{grid}
{{{{REVIEWS}}}}'''
    meta = {"title": c["title"], "description": c["description"], "crumb": c["name"],
            "schema": [{"@context": "https://schema.org", "@type": "Service", "name": c["name"], "description": c["short"],
                        "provider": {"@id": ORG_ID}, "areaServed": S["areas"], "url": BASE + "/" + c["slug"],
                        "image": BASE + "/img/types/" + c["slug"] + ".webp"}]}
    return meta, body

# years of gates, counting 1989 as year one (Bob: "38 years of gates" in Dec 2026)
YEARS = datetime.date.today().year - int(S["founded"]) + 1
ORG_ID = BASE + "/#business"
BUSINESS = {
    "@context": "https://schema.org", "@type": "HomeAndConstructionBusiness", "@id": ORG_ID,
    "name": S["name"], "alternateName": ["Mitech Joinery", "Mitech"], "legalName": S["company"], "url": BASE + "/", "telephone": S["phone_intl"], "email": S["email"],
    "foundingDate": S["founded"], "logo": BASE + "/img/logo.png", "image": BASE + "/img/og.jpg",
    "founder": {"@type": "Person", "name": "Robert Barlow"},
    "description": "Electric gates and gate automation for homes in Derbyshire, Nottinghamshire and South Yorkshire. Wooden gates made in our own workshop; every gate fitted and automated by one team since 1989.",
    "address": {"@type": "PostalAddress", "streetAddress": S["street"], "addressLocality": S["town"],
                "addressRegion": S["county"], "postalCode": S["postcode"], "addressCountry": "GB"},
    "openingHoursSpecification": [{"@type": "OpeningHoursSpecification",
        "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "07:30", "closes": "16:30"}],
    "areaServed": [{"@type": "City", "name": a} for a in S["areas"]] + [{"@type": "AdministrativeArea", "name": c} for c in S["counties"]] + [{"@type": "City", "name": a} for a in S["towns"] if not a.startswith("the ")],
    "sameAs": [x["url"] for x in S["social"] if x["url"]] + [S["review_links"]["yell"]],
}


def hero_caps(m):
    srcs = m.group(2).split(",")
    caps = ";".join("|".join(NAMES.get(s, [""])) for s in srcs)
    return m.group(1).replace("data-slides=", f'data-caps="{esc(caps)}" data-slides=') + m.group(3) + cap(srcs[0], "capb hp-cap")


# ---- smaller copies of each photo for smaller screens (Bob, 22 Dec 2026: "taking a bit of time to load up") ----
# Every <img> of a photo wider than 600 px gets a srcset of 480/800/1200 px copies, so a phone or a normal
# laptop downloads only what it shows. Copies are named by the photo's hash, so a changed photo gets new names,
# and are kept in .cache/w between builds. The hero slideshow (class "on") swaps src itself: hero_phone() does its copies.
_WCACHE = here / ".cache" / "w"
VARIANTS = {}
def _variant(src, w, q=78):
    f = site / src.lstrip("/")
    h = hashlib.md5(f.read_bytes()).hexdigest()[:8]
    key = f"/img/_w/{src[5:].rsplit('.', 1)[0]}-{h}-{w}{"" if q == 78 else f"q{q}"}.webp"
    cached = _WCACHE / key.lstrip("/")
    if not cached.is_file():
        cached.parent.mkdir(parents=True, exist_ok=True)
        im = _PIL.open(f)
        im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
        im.resize((w, round(im.height * w / im.width)), _PIL.LANCZOS).save(cached, "WEBP", quality=q, method=6)
    VARIANTS[key] = cached
    return key

def hero_phone(body):
    """Phones show one hero photo, not two, so both slots load the photo the phone really shows (one download, not
    two big ones), and every slide gets an 800 and a 1000 px copy (Bob, 27 Dec 2026). Computers and tablets keep the originals."""
    slots = re.findall(r'<div class="hp-slot"[^>]*? data-slides="([^"]+)"', body)
    if len(slots) != 2:
        return body
    def small(src):
        W = dims(src)[0]
        big = f"{_variant(src, 1000, 82)} 1000w" if W >= 1200 else f"{src} {W}w"
        return f"{_variant(src, 800, 82)} 800w, {big}"
    lead = slots[1].split(",")[0]
    def fix(m):
        srcs = m.group(2).split(",")
        return (m.group(1).replace(" data-slides=", f' data-small="{";".join(small(x) for x in srcs)}" data-slides=', 1)
                + f'<picture><source media="(max-width: 600px)" srcset="{small(lead)}" sizes="100vw">'
                + f'<source media="(max-width: 980px)" srcset="{lead}">{m.group(3)}</picture>')
    return re.sub(r'(<div class="hp-slot"[^>]*? data-slides="([^"]+)"[^>]*>)(<img[^>]*>)', fix, body)


def responsive(page):
    def fix(m):
        tag, src = m.group(0), m.group(1)
        if "srcset=" in tag or 'class="on"' in tag or not (site / src.lstrip("/")).is_file():
            return tag
        W = dims(src)[0]
        steps = [w for w in (480, 800, 1200) if w < W * 0.9]
        if W <= 600 or not steps:
            return tag
        # the full-width copy is re-saved lighter when the original file is heavy (Bob's sharp exports run 250 KB+)
        top = _variant(src, W) if (site / src.lstrip("/")).stat().st_size > 150_000 else src
        srcset = ", ".join(f"{_variant(src, w)} {w}w" for w in steps) + f", {top} {W}w"
        small_card = 'width="384"' in tag  # gate tiles and related-style cards: two to a row on phones
        sizes = "(max-width: 600px) 46vw, (max-width: 1300px) 46vw, 600px" if small_card else "(max-width: 600px) 100vw, 50vw"
        extra = f' srcset="{srcset}"' + ("" if "sizes=" in tag else f' sizes="{sizes}"')
        return tag.replace(f'src="{src}"', f'src="{src}"{extra}', 1)
    def shape(m):
        fig, src = m.group(1), m.group(2)
        if " ar-" in fig or not (site / src.lstrip("/")).is_file():
            return m.group(0)
        c = arcls(src)
        new = fig.replace('class="', f'class="{c} ', 1) if 'class="' in fig else fig[:-1] + f' class="{c}">'
        return m.group(0).replace(fig, new, 1)
    # every photo figure knows its own shape, so photo rows size from it (Safari squeezed them to slivers)
    page = re.sub(r'(<figure\b[^>]*>)\s*<img\b[^>]*?\bsrc="(/img/[^"?]+)"', shape, page)
    return re.sub(r'<img\b[^>]*?\bsrc="(/img/[^"?]+\.(?:webp|jpg|jpeg|png))"[^>]*>', fix, page)


_VER = {}
def img_versions(page):
    """Photos come from R2 and browsers keep them for a day, so a photo swapped under the same name stayed old
    for Bob (22 Dec 2026). Every /img/ link gets ?v=<file hash>: a changed photo is a new address."""
    def v(m):
        p = m.group(0)
        if p not in _VER:
            f = site / p.lstrip("/")
            _VER[p] = hashlib.md5(f.read_bytes()).hexdigest()[:8] if f.is_file() else ""
        return p + ("?v=" + _VER[p] if _VER[p] else "")
    return re.sub(r'/img/[A-Za-z0-9_\-/]+\.(?:webp|jpg|jpeg|png)(?![?\w])', v, page)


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


def no_exits(meta, html):
    """Ads landing pages (meta "no_exits"): a visitor we paid for is never sent off the site. Social icons go;
    any other outside link becomes plain text. WhatsApp, phone, email and the on-page video player stay."""
    if not meta.get("no_exits"):
        return html
    def fix(m):
        tag, inner = m.group(1), m.group(2)
        if "data-yt=" in tag or "wa.me/" in tag:
            return m.group(0)
        return "" if "<svg" in inner else "<span>" + inner + "</span>"
    return re.sub(r'(<a\b[^>]*\bhref="https?://[^"]*"[^>]*>)(.*?)</a>', fix, html, flags=re.S)

def lp_reviews(n=3):
    """A few real reviews, word for word, with the live score and no links away (for ads pages)."""
    cards = "".join(f'''<figure class="rev-card">{stars()}<blockquote>{esc(r["text"])}</blockquote><figcaption><b>{esc(r["name"])}</b> on {esc(r["source"])}</figcaption></figure>''' for r in S["reviews_fallback"][:n])
    return f'''<div class="lp-revs"><p class="rev-score">{stars()} <span>{review_total_text(S["review_totals"])}</span></p><div class="rev-row">{cards}</div></div>'''

def layout(meta, body, route):
    title, desc = meta["title"], meta["description"]
    canonical = BASE + (route if route != "/" else "/")
    crumbs = meta.get("crumb")
    if "{{VIDEOS}}" in body:
        meta = dict(meta, schema=meta.get("schema", []) + video_schema())
    body = body.replace("{{YEARS}}", str(YEARS))
    body = re.sub(r"\{\{PHOTOS:([\w,-]+)\}\}", page_photos, body)
    body = re.sub(r"\{\{PAIRS:([\w-]+)\}\}", lambda m: pair_cards(CAT_BY[m.group(1)]), body)
    if "{{STYLES}}" in body:
        body = body.replace("{{STYLES}}", gate_types())
    m = re.search(r'<!--SHORT-->(.*?)<!--/SHORT-->', body, re.S)  # In short sits inside the brands band (Bob: "lonely" on its own strip)
    short = m.group(1) if m else ""
    if m:
        body = body.replace(m.group(0), "")
    body = body.replace("{{BRANDS}}", brands_block(short))
    body = body.replace("{{GATE_TYPES}}", electric_tiles()).replace("{{BEFORE_AFTER}}", before_after()).replace("{{BRANDS}}", brands_block()).replace("{{TOWNS}}", towns_text()).replace("{{REVIEWS_SIDE}}", reviews_side()).replace("{{REVIEWS}}", reviews_block()).replace("{{LP_REVIEWS}}", lp_reviews()).replace("{{SCORE}}", stars() + " <b>" + re.sub(r" average from (\d+) reviews.*", r"</b> from \1 reviews", review_total_text(S["review_totals"]))).replace("{{VIDEOS}}", videos_block()).replace("{{QUIZ}}", quiz_block() if "{{QUIZ}}" in body else "").replace("{{VS_BOX}}", '<dialog class="vs-box" aria-label="Video"><button class="vs-close" type="button" aria-label="Close video">&times;</button><div class="vs-frame"></div></dialog>')
    body = re.sub(r'(<div class="hp-slot" data-slides="([^"]+)"[^>]*>)(<img[^>]*>)', hero_caps, body)
    body = hero_phone(body)
    # {{GAL:/img/a.webp,/img/b.webp}} = a job gallery of those photos, labelled from names.json (landing pages)
    body = re.sub(r"\{\{GAL:([^}]+)\}\}", lambda m: '<div class="gal">' + gal_items(
        [{"src": x.strip(), "alt": " · ".join(NAMES.get(x.strip(), ["Mitech gate"]))} for x in m.group(1).split(",")]) + "</div>", body)
    if "data-yt=" in body and 'class="vs-box"' not in body:  # any page with a video gets the pop-up player, or the link opens YouTube
        body += '\n<dialog class="vs-box" aria-label="Video"><button class="vs-close" type="button" aria-label="Close video">&times;</button><div class="vs-frame"></div></dialog>'
    body = add_kickers(body)
    schema = [BUSINESS] + meta.get("schema", [])
    faqs = re.findall(r"<details>\s*<summary>(.*?)</summary>\s*<p>(.*?)</p>", body, re.S)
    if faqs:  # FAQ markup always matches the questions shown on the page
        strip = lambda t: html.unescape(re.sub(r"<[^>]+>", "", t)).strip()
        schema.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": strip(q), "acceptedAnswer": {"@type": "Answer", "text": strip(a)}} for q, a in faqs]})
    trail = meta.get("crumbs") or ([[crumbs, route]] if crumbs else [])
    if trail:
        schema.append({"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": BASE + "/"}] + [
            {"@type": "ListItem", "position": n + 2, "name": name, "item": BASE + r} for n, (name, r) in enumerate(trail)]})
    ph = S.get("posthog_key", "")
    analytics_meta = f'<meta name="ph-key" content="{esc(ph)}">' if ph else ""
    px = S.get("meta_pixel", "")  # Meta pixel (Bob, 22 Dec 2026): loads only after the visitor accepts cookies
    if px:
        analytics_meta += f'<meta name="fb-pixel" content="{esc(px)}">'
    fbv = S.get("facebook_domain_verification", "")  # Meta domain check (Bob, 22 Dec 2026): plain tag in the head, home page
    if fbv and route == "/":
        analytics_meta += f'<meta name="facebook-domain-verification" content="{esc(fbv)}">'
    year = datetime.date.today().year
    areas = ", ".join(S["areas"][:-1]) + " and " + S["areas"][-1]
    return no_exits(meta, f"""<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{canonical}">{'<meta name="robots" content="noindex">' if meta.get("noindex") else ""}
<meta property="og:type" content="{meta.get('og_type', 'website')}">
<meta property="og:site_name" content="{esc(S['name'])}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{BASE}/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2b3033">
<link rel="icon" href="/img/icon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/inter-900.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v={STYLE_V}">
{analytics_meta}
<script type="application/ld+json">{json.dumps(schema, ensure_ascii=False)}</script>
</head>
<body class="{meta.get('body_class', '')}">
{'<div class="consent" id="consent" role="region" aria-label="Cookies" hidden><p>Can we use cookies to see which of our adverts work? <a href="/privacy#cookies">More</a></p><div class="consent-btns"><button type="button" class="btn btn-line" data-consent="no">No thanks</button><button type="button" class="btn btn-teal" data-consent="yes">Accept</button></div></div>' if S.get("meta_pixel") else ""}
<a class="skip" href="#main">Skip to the page</a>
<div class="topbar"><div class="wrap topbar-in"><span class="topbar-note"><span class="tb-areas">Fitting across {", ".join(S["counties"][:-1])} and {S["counties"][-1]}</span></span><span class="topbar-social">{social_links("top-soc")}</span></div></div>
<header class="masthead">
  <div class="wrap bar">
    <a class="phone phone-btn" href="tel:{S['phone_intl']}" aria-label="Call us on {S['phone']}">{icon("phone", 18)}<span class="phone-label">Call</span> {S['phone']}</a>
    <a class="brand" href="/" aria-label="{esc(S['name'])}, home">
      <span class="logo-wrap"><img src="/img/logo-header-1x.webp" srcset="/img/logo-header-1x.webp 470w, /img/logo-header-2x.webp 940w, /img/logo-header-3x.webp 1410w" sizes="(max-width: 980px) 260px, 470px" alt="Mitech Electric Gates" width="470" height="166" fetchpriority="high"><img class="logo-orb" src="/img/logo-orb.svg" alt="" width="470" height="166"></span>
    </a>
    <div class="bar-end">
      <a class="btn btn-big nav-quote" href="/contact"><span>Get a free quote</span><svg class="btn-arrow" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
    </div>
  </div>
  <nav id="site-nav" class="site-nav" aria-label="Main">
    <ul class="wrap">{nav_html(route)}</ul>
  </nav>
</header>
<main id="main">
{body}
</main>
<a class="wa-float" href="{WA_LINK}" rel="noopener" aria-label="Message Mitech on WhatsApp">{icon("whatsapp", 30)}<span>WhatsApp us</span></a>
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <span class="foot-logo"><img src="/img/logo-foot-1x.webp" srcset="/img/logo-foot-1x.webp 300w, /img/logo-foot-2x.webp 600w, /img/logo-foot-3x.webp 900w" sizes="260px" alt="Mitech Electric Gates, established 1989" width="300" height="127" loading="lazy"><img class="logo-orb" src="/img/logo-foot-orb.svg" alt="" width="300" height="127" loading="lazy"></span>
      <p>Electric gates and gate automation for homes in {areas}. Made and fitted by one team since {S['founded']}. We fit across {', '.join(S['counties'][:-1])} and {S['counties'][-1]}, including {towns_text()}.</p>
      <p>{S['trade']}.</p>
    </div>
    <div>
      <h2 class="foot-h">Talk to us</h2>
      <p><a href="tel:{S['phone_intl']}">{S['phone']}</a><br>WhatsApp: <a href="{WA_LINK}" rel="noopener">{S['whatsapp_display']}</a><br><a href="mailto:{S['email']}">{S['email']}</a><br>{S['hours']}</p>
    </div>
    <div>
      <h2 class="foot-h">Find us</h2>
      <address>{esc(S['street'])}<br>{S['town']}, {S['county']}<br>{S['postcode']}</address>
    </div>
    <div>
      <h2 class="foot-h">Watch our jobs</h2>
      <p class="foot-soc">{social_links("foot-soc-a")}</p>
    </div>
  </div>
  <div class="wrap foot-legal">
    <p>{esc(S['name'])} is a trading name of {S['company']}, registered in England and Wales, company number {S['company_no']}. Registered office: {esc(S['registered_office'])}.</p>
    <p><a href="/faq">FAQs</a> <span aria-hidden="true">/</span> <a href="/privacy">Privacy</a> <span aria-hidden="true">/</span> <a href="/sitemap.xml">Sitemap</a> <span aria-hidden="true">/</span> {'<button type="button" class="link-btn foot-cookies" data-consent-open>Cookie settings</button> <span aria-hidden="true">/</span> ' if S.get("meta_pixel") else ""}&copy; {year} {S['company']}</p>
  </div>
</footer>
<div class="count-note" id="count-note" hidden>
  <p>We count visits and taps so we can improve this site. No cookies, nothing that names you.</p>
  <button type="button" class="link-btn" data-optout>Don't count me</button>
  <button type="button" class="link-btn" data-close>OK</button>
</div>
<script src="/site.js?v={SCRIPT_V}" defer></script>{'<script src="/blog-admin.js?v=' + SCRIPT_V + '" defer></script>' if route == "/blog-admin" else ""}{'<script src="/quotes-admin.js?v=' + SCRIPT_V + '" defer></script>' if route == "/quotes-admin" else ""}
</body>
</html>
""")


# The day a page's own file last changed (from git), for the sitemap. Google only trusts "lastmod" when it is true.
import subprocess
def changed(path):
    try:
        d = subprocess.run(["git", "log", "-1", "--format=%cs", "--", str(path)], cwd=here, capture_output=True, text=True).stdout.strip()
    except OSError:
        d = ""
    return d or TODAY

# ---- collect pages ----
pages = {}
# Pages waiting for Bob's yes sit in site/drafts and are left out. DRAFTS=1 python3 build.py adds them, for pictures only: never deploy that build.
DRAFTS = sorted((site / "drafts").glob("*.html")) if os.environ.get("DRAFTS") else []
if DRAFTS:
    print("DRAFT BUILD, DO NOT DEPLOY: " + ", ".join(p.stem for p in DRAFTS))
for p in sorted((site / "pages").glob("*.html")) + DRAFTS:
    meta, body = page_meta(p)
    route = "/" if p.stem == "index" else "/" + p.stem.replace("__", "/")
    meta.setdefault("lastmod", changed(p))
    pages[route] = (meta, body)
# ---- blog: each post is site/posts/<slug>.html (a meta block then the post). It is published at
# /post/<slug> (the old site's addresses) and listed on /blog, newest first. To add a post, add a file.
posts = []
for p in sorted((site / "posts").glob("*.html")):
    meta, body = page_meta(p)
    if meta.get("draft") and not (os.environ.get("DRAFTS") and meta.get("waiting")):  # "waiting": ready for Bob's yes, shown in a DRAFTS=1 build only. kept as text, not published (Bob, 22 Dec 2026: no job story he hasn't given us)
        continue
    posts.append((meta, body, p.stem))
posts.sort(key=lambda x: x[0]["date"], reverse=True)
def nice_date(d):
    return datetime.date.fromisoformat(d).strftime("%-d %B %Y")
for meta, body, slug in posts:
    url = BASE + "/post/" + slug
    page = f'''<section class="hero-sub"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / <a href="/blog">Blog</a></p>
<h1>{esc(meta["h1"])}</h1><p class="post-date">By Robert Barlow, <time datetime="{meta["date"]}">{nice_date(meta["date"])}</time></p></div></section>
<section class="sec"><div class="wrap two-col"><article class="prose post">{body}</article>
<aside class="side-card"><h2>Free quote</h2><p>Tell us about your gate and we will call you back.</p><p><a class="btn btn-teal" href="/contact">Get a free quote</a></p><p>Or call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a></p></aside></div></section>
{{{{REVIEWS}}}}'''
    pmeta = {"title": meta["title"], "description": meta["description"], "crumbs": [["Blog", "/blog"], [meta["h1"], "/post/" + slug]],
             "og_type": "article", "lastmod": meta.get("updated", meta["date"]),
             "schema": [{"@context": "https://schema.org", "@type": "BlogPosting", "headline": meta["h1"], "datePublished": meta["date"],
                         "dateModified": meta.get("updated", meta["date"]), "description": meta["description"], "url": url, "mainEntityOfPage": url,
                         "author": {"@type": "Person", "name": "Robert Barlow", "worksFor": {"@id": ORG_ID}}, "publisher": {"@id": ORG_ID}, "inLanguage": "en-GB"}]}
    pages["/post/" + slug] = (pmeta, page)
if True:
    cards = "".join(f'''<article class="post-card"><p class="post-date"><time datetime="{m["date"]}">{nice_date(m["date"])}</time></p><h2><a href="/post/{s}">{esc(m["h1"])}</a></h2><p>{esc(m["summary"])}</p><a class="more" href="/post/{s}">Read the story</a></article>''' for m, _, s in posts)
    pages["/blog"] = ({"title": "Blog: Gate Jobs, Tips and News | Mitech Electric Gates",
                       "description": "Stories from our gate jobs around Derbyshire, Nottinghamshire and South Yorkshire, plus tips on electric gates, timber and safety.",
                       "crumb": "Blog"},
                      f'''<section class="hero-sub"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / Blog</p><h1>Blog</h1><p class="lead">Stories from our gate jobs, and tips on electric gates, timber and safety.</p></div></section>
<section class="sec"><div class="wrap"><div class="post-list"><!--DBPOSTS-->{cards or '<p class="post-empty">New stories from our jobs are coming soon.</p>'}</div></div></section>''')

# ---- posts Bob writes himself at /blog-admin live in D1 (table posts). The worker fills this template for
# /post/<slug> when the address is not a baked post. Everything put into it is escaped by the worker.
pages["/__post"] = ({"title": "__P_TITLE__ | Mitech Electric Gates", "description": "__P_SUMMARY__", "crumbs": [["Blog", "/blog"]], "noindex": True},
    f'''<section class="hero-sub"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / <a href="/blog">Blog</a></p>
<h1>__P_TITLE__</h1><p class="post-date">By Robert Barlow, <time datetime="__P_DATEISO__">__P_DATE__</time></p></div></section>
<section class="sec"><div class="wrap two-col"><article class="prose post">__P_PHOTO____P_BODY__</article>
<aside class="side-card"><h2>Free quote</h2><p>Tell us about your gate and we will call you back.</p><p><a class="btn btn-teal" href="/contact">Get a free quote</a></p><p>Or call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a></p></aside></div></section>''')
pages["/quotes-admin"] = ({"title": "Quote requests | Mitech Electric Gates", "description": "Mitech quote requests.", "noindex": True, "body_class": "admin"},
    '''<section class="sec"><div class="wrap admin-wrap">
<h1>Quote requests</h1>
<form id="qa-login" class="admin-card"><label for="qa-key">Password</label><input id="qa-key" type="password" autocomplete="current-password" required><button class="btn btn-teal" type="submit">Open</button><p class="admin-msg" id="qa-login-msg" role="status"></p></form>
<div id="qa-list" hidden><p class="qa-bar"><span id="qa-count"></span> <label><input type="checkbox" id="qa-hide"> Hide the ones dealt with</label> <button type="button" class="btn btn-line" id="qa-refresh">Refresh</button></p><div id="qa-items"></div></div>
</div></section>''')
pages["/blog-admin"] = ({"title": "Write a blog post | Mitech Electric Gates", "description": "Mitech blog editor.", "noindex": True, "body_class": "admin"},
    '''<section class="sec"><div class="wrap admin-wrap">
<h1>Write a blog post</h1>
<form id="ba-login" class="admin-card"><label for="ba-key">Password</label><input id="ba-key" type="password" autocomplete="current-password" required><button class="btn btn-teal" type="submit">Open the editor</button><p class="admin-msg" id="ba-login-msg" role="status"></p></form>
<div id="ba-editor" hidden>
<form id="ba-form" class="admin-card">
<p class="admin-note" id="ba-editing" hidden></p>
<label for="ba-origin">Where did this post come from?</label><select id="ba-origin" required>
<option value="" selected>Please choose</option><option value="self">I wrote it myself</option><option value="voice">My voice note</option>
<option value="answers">My answers to Clive's questions</option><option value="question">A customer's question, and my answer</option></select>
<label for="ba-title">Title</label><input id="ba-title" maxlength="120" required placeholder="For example: New Iroko gates in Belper">
<label for="ba-summary">One line about it <small>(shows on the blog list)</small></label><input id="ba-summary" maxlength="200" required>
<label for="ba-body">The story</label><textarea id="ba-body" rows="14" required placeholder="Leave an empty line between paragraphs. Start a line with ## to make a heading."></textarea>
<label for="ba-bob">Bob's view <small>(your own words, word for word. Needed unless you wrote the whole post yourself.)</small></label><textarea id="ba-bob" rows="4" maxlength="3000"></textarea>
<label for="ba-photo">Photo <small>(optional, your own photo only)</small></label><input id="ba-photo" type="file" accept="image/*">
<button class="btn btn-big" type="submit">Save as draft</button> <button class="btn btn-line" type="button" id="ba-new" hidden>Start a new post</button>
<p class="admin-msg" id="ba-msg" role="status"></p>
<div id="ba-check" class="admin-check" hidden></div>
</form>
<h2>Your posts</h2><p class="admin-note">New posts are drafts. Open the preview, check every fact, then press Approve. Only Approve puts a post on the website.</p>
<ul id="ba-list" class="admin-list"></ul>
</div>
</div></section>''')

for c in CATS:  # one page per gate type, unless a hand-written page exists
    if not c.get("tile_only") and "/" + c["slug"] not in pages:
        pages["/" + c["slug"]] = category_page(c)
        pages["/" + c["slug"]][0]["lastmod"] = changed(site / "categories.json")

# ---- /our-work: every job photo we have, by gate style (the old site's "Our work" page keeps its own page) ----
def our_work():
    groups = "".join(
        f'''<h2 class="ow-h"><a href="/{c["slug"]}">{esc(c["name"])}</a></h2><div class="gal">{gal_items(c["gallery"])}</div>'''
        for c in CATS if c.get("gallery") and not c.get("no_tile"))
    body = f'''<section class="hero-sub"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / Our work</p>
<h1>Our work</h1><p class="lead">Gates we have made in our Denby workshop and fitted at homes around Derbyshire and Nottinghamshire. Every one was made to measure.</p>
<p class="hero-call">Call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a> for a free quote.</p></div></section>
<section class="sec sec-white"><div class="wrap ow">{groups}
<p class="mt">Looking for a different style? See all the <a href="/hardwood-gates">gates we make</a>, or read about <a href="/electric-gates">electric gates</a>.</p></div></section>
{{{{BEFORE_AFTER}}}}
{{{{VIDEOS}}}}
{{{{REVIEWS}}}}'''
    return ({"title": "Our Work: Gates We Have Made and Fitted | Mitech", "crumb": "Our work",
             "description": "Photos of timber and electric gates made in our Denby workshop and fitted at homes across Derbyshire and Nottinghamshire, with before and after photos.",
             "schema": [{"@context": "https://schema.org", "@type": "CollectionPage", "name": "Our work", "url": BASE + "/our-work", "inLanguage": "en-GB", "about": {"@id": ORG_ID}}]}, body)
pages["/gate-styles"] = ({"title": "Gate Styles: Find Your Style | Mitech Electric Gates", "crumb": "Gate styles",
    "description": "Our named gate designs: Solid Boarded Serpentine, Classic Pathway, Estate Classic Pathway, straight top, five bar, arts and crafts and more. Manual or electric."},
    f'''<section class="hero-sub"><div class="wrap"><p class="crumbs"><a href="/">Home</a> / Gate styles</p>
<h1>Find your style</h1><p class="lead">Our named designs. Every wooden gate is made to measure in our Denby workshop, and every one can be manual or electric.</p>
<p class="hero-call">Call <a href="tel:{S["phone_intl"]}">{S["phone"]}</a> for a free quote.</p></div></section>
<section class="sec sec-dark gt-sec"><div class="wrap">{gate_types()}</div></section>
{{{{REVIEWS}}}}''')
if "/our-work" not in pages:
    pages["/our-work"] = our_work()

_ars = sorted({int(a[3:]) for a in (arcls("/" + f.relative_to(site).as_posix()) for f in (site / "img").rglob("*") if f.suffix in (".webp", ".jpg", ".jpeg", ".png"))})
AR_CSS = "\n/* photo shapes, written by build.py */\n" + "".join(f".ar-{a}{{--ar:{a / 100}}}" for a in _ars) + "\n"
css = (site / "styles.css").read_bytes() + AR_CSS.encode()
js = (site / "site.js").read_bytes()
admin_js = (site / "blog-admin.js").read_bytes()
quotes_js = (site / "quotes-admin.js").read_bytes()
STYLE_V = hashlib.sha256(css).hexdigest()[:8]
SCRIPT_V = hashlib.sha256(js + admin_js + quotes_js).hexdigest()[:8]

assets = {}
def add(route, data, ct):
    assets[route] = {"ct": ct, "b64": base64.b64encode(data).decode()}

for route, (meta, body) in pages.items():
    add(route, img_versions(responsive(layout(meta, body, route))).encode(), "text/html; charset=utf-8")
add("/styles.css", css, "text/css; charset=utf-8")
add("/site.js", js, "text/javascript; charset=utf-8")
add("/blog-admin.js", admin_js, "text/javascript; charset=utf-8")
add("/quotes-admin.js", quotes_js, "text/javascript; charset=utf-8")
types = {".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".txt": "text/plain; charset=utf-8"}
# Fonts and drawn logos (small) are baked into the worker. Photos live in the Cloudflare R2 bucket
# "mitech-gates-media" (binding MEDIA), so the worker stays small however many photos we add.
# build.py copies them to dist/media; tools/upload_media.sh puts them in the bucket.
import shutil
media = here / "dist" / "media"
shutil.rmtree(here / "dist" / "public", ignore_errors=True)
shutil.rmtree(media, ignore_errors=True)
for folder in ("fonts", "img"):
    for f in sorted((site / folder).rglob("*")):
        if not (f.is_file() and f.suffix in types):
            continue
        rel = f"/{folder}/{f.relative_to(site / folder).as_posix()}"
        if folder == "fonts" or f.suffix == ".svg":
            add(rel, f.read_bytes(), types[f.suffix])
        else:
            dest = media / rel.lstrip("/")
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(f, dest)
for key, cached in VARIANTS.items():
    dest = media / key.lstrip("/")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(cached, dest)

# ---- sitemap: every real page, the home page first ----
listed = [r for r in sorted(pages, key=lambda r: (r != "/", r)) if not pages[r][0].get("noindex")]
sitemap_urls = "".join(
    f"<url><loc>{BASE}{r}</loc><lastmod>{pages[r][0].get('lastmod', TODAY)}</lastmod></url>" for r in listed)

# ---- llms.txt: the hand-written top of site/llms.txt, then every public page with its one-line summary ----
if (site / "llms.txt").exists():
    head = (site / "llms.txt").read_text().split("## Pages")[0].rstrip()
    lines = "\n".join(f"- [{pages[r][0]['title'].split(' | ')[0]}]({BASE}{r}): {pages[r][0]['description']}" for r in listed)
    add("/llms.txt", (head + "\n\n## Pages\n\n" + lines + "\n").encode(), "text/plain; charset=utf-8")

# ---- fact and safety checker (seo/rules.json): the same rules the blog editor uses before Bob approves ----
RULES = json.loads((here / "seo" / "rules.json").read_text())
def check_text(t):
    return [(lvl, r["why"], m.group(0)) for lvl in ("block", "warn") for r in RULES[lvl] for m in [re.search(r["re"], t, re.I)] if m]

# ---- Content-Security-Policy ----
ph_on = bool(S.get("posthog_key"))
px_on = bool(S.get("meta_pixel"))
csp = ("default-src 'self'; script-src 'self'" + (" https://eu-assets.i.posthog.com" if ph_on else "") + (" https://connect.facebook.net" if px_on else "") +
       "; style-src 'self'; font-src 'self'; img-src 'self' data: blob: https://i.ytimg.com" + (" https://www.facebook.com" if px_on else "") +
       "; frame-src https://www.youtube-nocookie.com; connect-src 'self'" +
       (" https://eu.i.posthog.com https://eu-assets.i.posthog.com" if ph_on else "") + (" https://www.facebook.com https://connect.facebook.net" if px_on else "") +
       "; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'; upgrade-insecure-requests")

src = ((here / "src" / "worker.js").read_text()
       .replace("__ASSETS__", json.dumps(assets))
       .replace("__CSP__", csp)
       .replace("__RULES__", json.dumps({k: RULES[k] for k in ("block", "warn")}))
       .replace("__SITEMAP_URLS__", sitemap_urls)
       .replace("__DOMAIN__", S["domain"])
       .replace("__TOTALS__", json.dumps({k: v for k, v in S["review_totals"].items() if not k.startswith("_")}))
       .replace("__YT__", json.dumps({"channel": S["youtube_channel"], "long": len(S["videos"]), "shorts": len(S["shorts"]),
                                      "secs": {v["id"]: v["secs"] for v in S["videos"]}, "ico40": icon("youtube", 40), "ico30": icon("youtube", 30)})))
(here / "dist").mkdir(exist_ok=True)
(here / "dist" / "worker.js").write_text(src)

# ---- launch check: every old page must have its own matching new page ----
missing = [r for r in S["old_pages"] if r not in pages]
print(f"built {len(src) // 1024} KB, {len(pages)} pages: {', '.join(sorted(pages))}")

# ---- SEO checks: every link must land on a real page, and every public page needs its own title, description and one H1 ----
built = {r: base64.b64decode(a["b64"]).decode() for r, a in assets.items() if a["ct"].startswith("text/html")}
have = set(assets) | {"/" + f.relative_to(media).as_posix() for f in media.rglob("*") if f.is_file()} | {"/sitemap.xml", "/robots.txt"}
problems, seen_t, seen_d = [], {}, {}
for r, h in built.items():
    for l in sorted(set(re.findall(r'(?:href|src)="(/[^"#?]*)', h))):
        if l not in have:
            problems.append(f"{r}: link to {l}, which does not exist")
    if pages[r][0].get("noindex"):
        continue
    t, d = pages[r][0]["title"], pages[r][0]["description"]
    if len(t) > 65: problems.append(f"{r}: title is {len(t)} letters (keep to 65)")
    if not 70 <= len(d) <= 160: problems.append(f"{r}: description is {len(d)} letters (keep between 70 and 160)")
    if t in seen_t: problems.append(f"{r}: same title as {seen_t[t]}")
    if d in seen_d: problems.append(f"{r}: same description as {seen_d[d]}")
    seen_t[t], seen_d[d] = r, r
    n = len(re.findall(r"<h1[\s>]", h))
    if n != 1: problems.append(f"{r}: has {n} main headings (H1), needs exactly 1")
    for im in re.findall(r"<main.*?</main>", h, re.S)[0].split("<img")[1:]:
        if "alt=" not in im.split(">")[0]: problems.append(f"{r}: a photo has no description (alt)")
for x in problems:
    print("SEO CHECK:", x)
# Words on every public page, through the fact checker. A "block" stops the build: it must never go live.
stops = 0
for r, h in sorted(built.items()):
    if pages[r][0].get("noindex"):
        continue
    main = re.findall(r"<main.*?</main>", h, re.S)
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " | ", main[0] if main else h)).replace("&amp;", "&").replace("&#39;", "'")
    for lvl, why, found in check_text(text):
        print(f"FACT CHECK {'STOP' if lvl == 'block' else 'look'}: {r}: {why} (found \"{found}\")")
        stops += lvl == "block"
if missing:
    print(f"NOT READY TO LAUNCH: {len(missing)} old pages still need their new page: {', '.join(missing)}")
if stops:
    raise SystemExit(f"STOPPED: {stops} fact check problem(s) above must be fixed before this can go live.")
