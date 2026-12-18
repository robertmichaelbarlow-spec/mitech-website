# Bakes the header logo to sharp WebP pictures (1x, 2x, 3x) so phones show it crisp: iPhones draw SVG
# filters (the bevel) at low resolution. The spinning orb stays a live SVG laid on top (logo-orb.svg).
# Run after tools/make_logo.py:  python3 tools/raster_logo.py   (needs node + playwright + Pillow)
import pathlib, re, subprocess, tempfile, io
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
img = root / "site" / "img"
svg = (img / "logo-header.svg").read_text()
orb = re.search(r'<g class="orb">.*</g></svg>', svg, re.S).group(0)[:-len("</svg>")]
static = svg.replace(orb, "")
defs = re.search(r"<defs>.*?</defs>", svg, re.S).group(0)
head = re.match(r"<svg[^>]*>", svg).group(0).replace('role="img" aria-label="Mitech Electric Gates"', 'aria-hidden="true"')
(img / "logo-orb.svg").write_text(head + defs + orb + "</svg>")
W = 1410
H = round(W * 483 / 1368)
tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / "s.svg").write_text(static)
js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const p=await b.newPage({{viewport:{{width:{W},height:{H}}}}});
await p.goto('file://{tmp}/s.html');
await p.waitForTimeout(400);await p.screenshot({{path:'{tmp}/s.png',omitBackground:true}});await b.close();}})();"""
(tmp / "s.html").write_text(f'<html><body style="margin:0;background:transparent"><img src="s.svg" style="width:{W}px;height:{H}px;display:block"></body></html>')
(tmp / "r.js").write_text(js)
subprocess.run(["node", str(tmp / "r.js")], check=True, cwd="/tmp")
big = Image.open(tmp / "s.png").convert("RGBA")
for n, w in ((1, 470), (2, 940), (3, 1410)):
    im = big if w == W else big.resize((w, round(w * big.height / big.width)), Image.LANCZOS)
    im.save(img / f"logo-header-{n}x.webp", quality=92, method=6)
print("logo-header-1x/2x/3x.webp and logo-orb.svg made")
