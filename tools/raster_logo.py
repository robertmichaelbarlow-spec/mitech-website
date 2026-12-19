# Bakes the header and footer logos to sharp WebP pictures (1x, 2x, 3x) so phones show them crisp: iPhones draw
# SVG filters (the bevel) at low resolution, which made them soft and "Established 1989" unreadable (Bob, 19 Dec 2026).
# The spinning orb stays a live SVG laid on top (logo-orb.svg, logo-foot-orb.svg).
# Run after tools/make_logo.py:  python3 tools/raster_logo.py   (needs node + playwright + Pillow)
import pathlib, re, subprocess, tempfile
from PIL import Image
root = pathlib.Path(__file__).resolve().parent.parent
img = root / "site" / "img"


def bake(src, out, orb_name, widths, label):
    svg = (img / src).read_text()
    vb = [float(v) for v in re.search(r'viewBox="([^"]*)"', svg).group(1).split()]
    orb = re.search(r'<g class="orb">.*</g></svg>', svg, re.S).group(0)[:-len("</svg>")]
    static = svg.replace(orb, "")
    defs = re.search(r"<defs>.*?</defs>", svg, re.S).group(0)
    head = re.match(r"<svg[^>]*>", svg).group(0).replace(f'role="img" aria-label="{label}"', 'aria-hidden="true"')
    (img / orb_name).write_text(head + defs + orb + "</svg>")
    W = widths[-1]
    H = round(W * vb[3] / vb[2])
    tmp = pathlib.Path(tempfile.mkdtemp())
    (tmp / "s.svg").write_text(static)
    (tmp / "s.html").write_text(f'<html><body style="margin:0;background:transparent"><img src="s.svg" style="width:{W}px;height:{H}px;display:block"></body></html>')
    (tmp / "r.js").write_text(f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const p=await b.newPage({{viewport:{{width:{W},height:{H}}}}});
await p.goto('file://{tmp}/s.html');
await p.waitForTimeout(400);await p.screenshot({{path:'{tmp}/s.png',omitBackground:true}});await b.close();}})();""")
    subprocess.run(["node", str(tmp / "r.js")], check=True, cwd="/tmp")
    big = Image.open(tmp / "s.png").convert("RGBA")
    for n, w in enumerate(widths, 1):
        im = big if w == W else big.resize((w, round(w * big.height / big.width)), Image.LANCZOS)
        im.save(img / f"{out}-{n}x.webp", quality=92, method=6)
    print(f"{out}-1x/2x/3x.webp and {orb_name} made")


bake("logo-header.svg", "logo-header", "logo-orb.svg", (470, 940, 1410), "Mitech Electric Gates")
bake("logo.svg", "logo-foot", "logo-foot-orb.svg", (300, 600, 900), "Mitech Electric Gates Established 1989")
