"""Fine 'neural pathway' line detail laid over the carbon weave (Bob's idea, after the ToolsUp site).
Makes two seamless tiles: site/img/neural-dark.svg (teal on carbon) and site/img/neural-light.svg (on the light weave).
Traces run in 45 and 90 degree steps like circuit tracks, end in small nodes, and wrap at the tile edges.
Run: python3 tools/make_pattern.py"""
import random
from pathlib import Path

W = 640          # tile size in px
STEP = 32        # grid the traces snap to
DIRS = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]

def traces(seed, count=15):
    rnd = random.Random(seed)
    out = []
    for _ in range(count):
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

def svg(line, node, glow, seed=1989, fire=None, count=15):
    ts, rnd = traces(seed, count)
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
    extra = ""
    if fire:   # signals run along some traces and the nodes pulse, like nerves firing (Bob)
        frnd = random.Random(seed + 7)
        runs = [f'<path pathLength="100" style="animation-delay:-{frnd.uniform(0, 6):.1f}s;animation-duration:{frnd.uniform(3.5, 6):.1f}s" d="{d}"/>'
                for d in paths if frnd.random() < .45]
        pulses = [c.replace("<circle", f'<circle style="animation-delay:-{frnd.uniform(0, 4):.1f}s"') for c in dots if 'r="3.2"' in c]
        extra = (f'<style>.run path{{stroke-dasharray:5 95;animation:run linear infinite}}@keyframes run{{from{{stroke-dashoffset:100}}to{{stroke-dashoffset:0}}}}'
                 f'.pulse circle{{animation:pulse 4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}}'
                 f'@keyframes pulse{{0%,70%,100%{{opacity:0;transform:scale(1)}}80%{{opacity:1;transform:scale(1.9)}}}}</style>'
                 f'<g class="run" fill="none" stroke="{fire}" stroke-width="2" stroke-linecap="round">{"".join(runs)}</g>'
                 f'<g class="pulse" fill="{fire}">{"".join(pulses)}</g>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{W}" viewBox="0 0 {W} {W}">'
            f'<g fill="none" stroke="{glow}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="{" ".join(paths)}"/></g>'
            f'<g fill="none" stroke="{line}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"><path d="{" ".join(paths)}"/></g>'
            f'<g fill="{node}">{"".join(dots)}</g>{extra}</svg>')

img = Path(__file__).resolve().parent.parent / "site" / "img"
(img / "neural-dark.svg").write_text(svg("rgba(72,184,193,.22)", "rgba(72,184,193,.38)", "rgba(72,184,193,.05)"))
(img / "neural-light.svg").write_text(svg("rgba(21,131,139,.14)", "rgba(21,131,139,.26)", "rgba(21,131,139,.04)", seed=1990))
(img / "neural-dark-fire.svg").write_text(svg("rgba(72,184,193,.22)", "rgba(72,184,193,.38)", "rgba(72,184,193,.05)", fire="rgba(140,230,236,.9)"))
(img / "neural-dark-calm.svg").write_text(svg("rgba(72,184,193,.13)", "rgba(72,184,193,.24)", "rgba(72,184,193,.03)", seed=1991, fire="rgba(140,230,236,.55)", count=6))
(img / "neural-light-fire.svg").write_text(svg("rgba(21,131,139,.14)", "rgba(21,131,139,.26)", "rgba(21,131,139,.04)", seed=1990, fire="rgba(21,131,139,.75)"))

# A neat off-white carbon-fibre weave (2x2 twill) for the light sections.
def weave(a="#edf1f3", b="#fafbfc", n=8):
    cells = []
    for i in range(4):
        for j in range(4):
            horiz = (i + j) % 4 < 2
            g = "h" if horiz else "v"
            cells.append(f'<rect x="{i*n}" y="{j*n}" width="{n}" height="{n}" fill="url(#{g})"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{4*n}" height="{4*n}" viewBox="0 0 {4*n} {4*n}"><defs>'
            f'<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{a}"/><stop offset=".5" stop-color="{b}"/><stop offset="1" stop-color="{a}"/></linearGradient>'
            f'<linearGradient id="v" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{a}"/><stop offset=".5" stop-color="{b}"/><stop offset="1" stop-color="{a}"/></linearGradient>'
            f'</defs>{"".join(cells)}</svg>')
(img / "weave-light.svg").write_text(weave())
print("written neural-dark.svg, neural-light.svg")
