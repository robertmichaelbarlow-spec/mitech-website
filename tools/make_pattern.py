"""Fine 'neural pathway' line detail laid over the carbon weave (Bob's idea, after the ToolsUp site).
Makes two seamless tiles: site/img/neural-dark.svg (teal on carbon) and site/img/neural-light.svg (on the light weave).
Traces run in 45 and 90 degree steps like circuit tracks, end in small nodes, and wrap at the tile edges.
Run: python3 tools/make_pattern.py"""
import random
from pathlib import Path

W = 640          # tile size in px
STEP = 32        # grid the traces snap to
DIRS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]

def traces(seed):
    rnd = random.Random(seed)
    out = []
    for _ in range(15):
        x, y = rnd.randrange(0, W, STEP), rnd.randrange(0, W, STEP)
        d = rnd.randrange(8)
        pts = [(x, y)]
        for _ in range(rnd.randint(3, 7)):
            d = (d + rnd.choice([-1, 0, 0, 1])) % 8
            n = rnd.randint(1, 4)
            x += DIRS[d][0] * STEP * n
            y += DIRS[d][1] * STEP * n
            pts.append((x, y))
        out.append(pts)
    return out, rnd

def svg(line, node, glow, seed=1989):
    ts, rnd = traces(seed)
    paths, dots = [], []
    for pts in ts:
        for ox in (-W, 0, W):           # draw shifted copies so traces wrap and the tile is seamless
            for oy in (-W, 0, W):
                p = [(a + ox, b + oy) for a, b in pts]
                if all(a < -40 or a > W + 40 for a, _ in p) or all(b < -40 or b > W + 40 for _, b in p):
                    continue
                paths.append("M" + " L".join(f"{a} {b}" for a, b in p))
                for i, (a, b) in enumerate(p):
                    if i in (0, len(p) - 1):
                        dots.append(f'<circle cx="{a}" cy="{b}" r="3.2"/>')
                    elif rnd.random() < .35:
                        dots.append(f'<circle cx="{a}" cy="{b}" r="1.6"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}">'
            f'<g fill="none" stroke="{glow}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="{" ".join(paths)}"/></g>'
            f'<g fill="none" stroke="{line}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><path d="{" ".join(paths)}"/></g>'
            f'<g fill="{node}">{"".join(dots)}</g></svg>')

img = Path(__file__).resolve().parent.parent / "site" / "img"
(img / "neural-dark.svg").write_text(svg("rgba(72,184,193,.22)", "rgba(72,184,193,.38)", "rgba(72,184,193,.05)"))
(img / "neural-light.svg").write_text(svg("rgba(21,131,139,.14)", "rgba(21,131,139,.26)", "rgba(21,131,139,.04)", seed=1990))
print("written neural-dark.svg, neural-light.svg")
