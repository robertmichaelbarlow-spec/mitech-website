# Makes site/img/logo.svg and logo-header.svg from brand/mitech-logo-source.svg:
# adds a soft bevel and shadow (the premium look) and turns the dot of the i into a spinning orb
# that fades white to teal and back. Run: python3 tools/make_logo.py
import pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "brand" / "mitech-logo-source.svg").read_text()

# 1. take the dot of the i out of the white "Mi" path (the small subpath near x 433-502, y 16-85)
def drop_dot(m):
    d = m.group(2)
    subs = [p for p in re.split(r"(?=M)", d) if p.strip()]
    keep = []
    for p in subs:
        n = list(map(int, re.findall(r"-?\d+", p)))
        xs, ys = n[0::2], n[1::2]
        if 420 < min(xs) and max(xs) < 520 and max(ys) < 100:
            continue
        keep.append(p)
    # white letters get a brushed-silver fill so the bevel light and shade show on them (Bob: "you lose the 3D on the M and the I")
    return f'<path fill="url(#silver)" d="{"".join(keep)}"'
src = re.sub(r'<path fill="(#ffffff)" d="([^"]+)"', drop_dot, src, count=1)

CX, CY, R = 467.5, 46, 41   # orb made a little bigger (Bob, 18 Dec 2026)
defs = f'''<defs>
<style>
.tone{{animation:tone 6s ease-in-out infinite}}
.glow{{animation:glow 6s ease-in-out infinite}}
.mer{{transform-origin:{CX}px {CY}px;animation:turn 3s linear infinite}}
.mer2{{animation-delay:-1.5s}}
@keyframes tone{{0%,100%{{stop-color:#ffffff}}50%{{stop-color:#48b8c2}}}}
@keyframes glow{{0%,100%{{opacity:.35}}50%{{opacity:.9}}}}
@keyframes turn{{0%{{transform:scaleX(1)}}50%{{transform:scaleX(-1)}}100%{{transform:scaleX(1)}}}}
@media (prefers-reduced-motion:reduce){{.tone,.glow,.mer{{animation:none}}}}
</style>
<filter id="bevel" x="-5%" y="-5%" width="112%" height="120%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/>
<feDiffuseLighting in="b" surfaceScale="7" diffuseConstant="1.05" lighting-color="#ffffff" result="d"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0" result="shade"/>
<feComposite in="shade" in2="SourceAlpha" operator="in" result="shaded"/>
<feSpecularLighting in="b" surfaceScale="7" specularConstant="1.1" specularExponent="24" lighting-color="#ffffff" result="s"><feDistantLight azimuth="235" elevation="40"/></feSpecularLighting>
<feComposite in="s" in2="SourceAlpha" operator="in" result="sp"/>
<feComposite in="shaded" in2="sp" operator="arithmetic" k1="0" k2="1" k3=".55" k4="0" result="lit"/>
<feGaussianBlur in="SourceAlpha" stdDeviation="1.6" result="t"/><feOffset in="t" dx="2" dy="3" result="to"/>
<feComponentTransfer in="to" result="td"><feFuncA type="linear" slope=".75"/></feComponentTransfer>
<feGaussianBlur in="SourceAlpha" stdDeviation="7" result="sh"/><feOffset in="sh" dx="5" dy="10" result="so"/>
<feComponentTransfer in="so" result="sd"><feFuncA type="linear" slope=".6"/></feComponentTransfer>
<feMerge><feMergeNode in="sd"/><feMergeNode in="td"/><feMergeNode in="lit"/></feMerge></filter>
<linearGradient id="silver" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#ffffff"/><stop offset=".42" stop-color="#eef2f4"/><stop offset=".5" stop-color="#d3dbdf"/><stop offset=".62" stop-color="#f4f7f8"/><stop offset="1" stop-color="#a9b6bd"/>
</linearGradient>
<radialGradient id="orb" cx="38%" cy="34%" r="70%">
<stop offset="0" stop-color="#ffffff"/><stop offset=".45" class="tone" stop-color="#ffffff"/><stop offset="1" stop-color="#1f6f76"/>
</radialGradient>
<radialGradient id="halo"><stop offset="0" stop-color="#48b8c2" stop-opacity=".9"/><stop offset="1" stop-color="#48b8c2" stop-opacity="0"/></radialGradient>
<clipPath id="ball"><circle cx="{CX}" cy="{CY}" r="{R}"/></clipPath>
<filter id="crisp" x="-2%" y="-20%" width="104%" height="160%"><feDropShadow dx="1.5" dy="2.5" stdDeviation="1.2" flood-color="#000" flood-opacity=".7"/></filter>
<filter id="soft"><feGaussianBlur stdDeviation="3"/></filter>
</defs>'''
orb = f'''<g class="orb">
<circle class="glow" cx="{CX}" cy="{CY}" r="{R*1.75}" fill="url(#halo)"/>
<circle cx="{CX+4}" cy="{CY+7}" r="{R}" fill="#000" opacity=".35" filter="url(#soft)"/>
<circle cx="{CX}" cy="{CY}" r="{R}" fill="url(#orb)"/>
<g clip-path="url(#ball)" fill="none" stroke="#ffffff" stroke-opacity=".45" stroke-width="2.2">
<ellipse class="mer" cx="{CX}" cy="{CY}" rx="{R*.62}" ry="{R}"/>
<ellipse class="mer mer2" cx="{CX}" cy="{CY}" rx="{R*.62}" ry="{R}"/>
<ellipse cx="{CX}" cy="{CY}" rx="{R}" ry="{R*.3}" stroke-opacity=".25"/>
</g>
<ellipse cx="{CX-R*.34}" cy="{CY-R*.4}" rx="{R*.36}" ry="{R*.22}" fill="#fff" opacity=".85" filter="url(#soft)"/>
<circle cx="{CX}" cy="{CY}" r="{R-1}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
</g>'''
out = re.sub(r"(<svg[^>]*>)", r"\1" + defs.replace("\\", "\\\\"), src, count=1)
out = out.replace('<g fill-rule="evenodd">', '<g fill-rule="evenodd" filter="url(#bevel)">', 1)
# the small "ELECTRIC GATES" line stays out of the bevel: the blur and deep shadow smeared its thin letters
# on phones (Bob, 18 Dec 2026). It gets flat silver and a tight shadow instead.
sub = re.search(r'<g transform="translate\(-12 13\) scale\(\.70\)">.*?</g>', out, re.S).group(0)
out = out.replace(sub, "", 1)
sub = sub.replace('<g transform=', '<g fill-rule="evenodd" filter="url(#crisp)" transform=', 1).replace('fill="#ffffff"', 'fill="#e9eef1"')
out = out.replace("</g></svg>", "</g>" + sub + "</svg>", 1)
out = out.replace("</svg>", orb + "</svg>")
out = out.replace('viewBox="0 0 1368 550"', 'viewBox="0 -28 1368 578"')
(root / "site" / "img" / "logo.svg").write_text(out)
hdr = out.replace('viewBox="0 -28 1368 578"', 'viewBox="0 -28 1368 483"').replace(
    'aria-label="Mitech Electric Gates Established 1989"', 'aria-label="Mitech Electric Gates"')
(root / "site" / "img" / "logo-header.svg").write_text(hdr)
print("logo.svg and logo-header.svg made")
