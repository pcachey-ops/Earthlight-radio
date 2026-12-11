"""Earthlight station icons. Writes brand/icons/<id>.svg for every station.
Run from the repo root:  python3 tools/icons/make.py && node tools/icons/png.js "$PWD"
Colors come from engine/stations.js (c:[accent, dark]); stations not listed there yet use EXTRA below."""
import re, math, os
SRC = open("engine/stations.js").read()
COL = {m[0]: (m[1], m[2]) for m in re.findall(r'id:"(\w+)".*?c:\["(#\w+)","(#\w+)"\]', SRC)}
EXTRA = {"deepspace": ("#8a6cff", "#0a0620"), "sunrise": ("#ff8f5a", "#1f0b10"), "christmas": ("#e2b04a", "#0b1d14")}
ORDER = ["iss","night","abyss","storm","wild","sun","aurora","moon","mars","pulse","volcano","train","ship","vintage","deepspace","sunrise","christmas"]

def hx(c): return tuple(int(c[i:i+2], 16) for i in (1, 3, 5))
def mix(a, b, t):
    a, b = hx(a), hx(b); return "#%02x%02x%02x" % tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
def bright(c):  # lift dull accents so every glyph reads on the dark badge
    r, g, b = hx(c); l = max(r, g, b)
    return mix(c, "#ffffff", 0.15) if l > 200 else mix("#%02x%02x%02x" % tuple(min(255, round(v * 225 / l)) for v in (r, g, b)), "#ffffff", 0.12)

def pt(cx, cy, r, deg): a = math.radians(deg); return cx + r * math.cos(a), cy + r * math.sin(a)
def star4(x, y, s, fill, op=1):
    return f'<path d="M{x} {y-s}Q{x+s*.18} {y-s*.18} {x+s} {y}Q{x+s*.18} {y+s*.18} {x} {y+s}Q{x-s*.18} {y+s*.18} {x-s} {y}Q{x-s*.18} {y-s*.18} {x} {y-s}Z" fill="{fill}" opacity="{op}"/>'

def glyph(id, A, L, D):
    S = f'stroke="{A}" stroke-linecap="round" stroke-linejoin="round" fill="none"'
    if id == "iss":
        p = [f'<path d="M112 392A190 190 0 0 1 400 392" {S} stroke-width="12" opacity=".55"/>',
             f'<path d="M140 236H372" {S} stroke-width="14"/>']
        for x in (144, 322):
            for y in (168, 246):
                p.append(f'<rect x="{x}" y="{y}" width="46" height="62" rx="5" fill="{A}"/>')
                p.append(f'<path d="M{x+23} {y+4}V{y+58}M{x+4} {y+31}H{x+42}" stroke="{D}" stroke-width="4" opacity=".55"/>')
        p += [f'<rect x="226" y="206" width="60" height="60" rx="12" fill="{L}"/>',
              f'<rect x="242" y="176" width="28" height="30" rx="6" fill="{A}"/>', f'<rect x="242" y="266" width="28" height="24" rx="6" fill="{A}"/>']
        return "".join(p)
    if id == "night":
        p = [f'<path d="M96 352A240 240 0 0 1 416 352" {S} stroke-width="14"/>']
        for x, y, r in [(150,372,6),(186,360,9),(214,384,5),(246,352,7),(262,376,10),(300,358,6),(330,380,8),(362,366,5),(232,410,6),(290,404,5),(190,404,4),(330,414,4)]:
            p.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{A}"/>')
        p += [star4(196, 200, 30, L), star4(318, 166, 20, L, .85), star4(276, 262, 13, L, .7), star4(150, 270, 9, L, .6), star4(364, 252, 11, L, .6)]
        return "".join(p)
    if id == "abyss":
        p = [f'<path d="M160 250C160 168 352 168 352 250C336 262 320 244 304 258C288 270 272 250 256 262C240 250 224 270 208 258C192 244 176 262 160 250Z" fill="{A}"/>',
             f'<path d="M196 206C206 186 226 178 246 178" stroke="{L}" stroke-width="10" stroke-linecap="round" fill="none" opacity=".75"/>']
        for i, x in enumerate((196, 232, 268, 304)):
            w = 14 if i % 2 else -14
            p.append(f'<path d="M{x} 268C{x+w} 300 {x-w} 330 {x} 362C{x+w} 386 {x} 400 {x-w*.5} 412" {S} stroke-width="9" opacity="{.95 - i*.08:.2f}"/>')
        p += [f'<circle cx="{x}" cy="{y}" r="{r}" stroke="{L}" stroke-width="5" fill="none" opacity=".8"/>' for x, y, r in [(370,170,13),(392,214,8),(140,300,9)]]
        return "".join(p)
    if id == "storm":
        return (f'<g fill="{L}"><circle cx="200" cy="232" r="52"/><circle cx="266" cy="200" r="70"/><circle cx="326" cy="238" r="48"/><rect x="148" y="232" width="226" height="54" rx="27"/></g>'
                f'<path d="M276 262L214 356H258L232 430L320 322H274L300 262Z" fill="{A}" stroke="{D}" stroke-width="12" stroke-linejoin="round" paint-order="stroke"/>')
    if id == "wild":
        return (f'<circle cx="332" cy="186" r="36" fill="{L}"/>'
                f'<path d="M104 382L172 270L206 304L252 222L314 318L340 292L408 382Z" fill="{A}" opacity=".45"/>'
                f'<path d="M100 400V330H154V300H214V338L234 338V286H292V352H332V318H392V400Z" fill="{A}"/>'
                f'<path d="M154 300H214M234 286H292M332 318H392" stroke="{L}" stroke-width="6" stroke-linecap="round"/>')
    if id == "sun":
        rays = "".join(f'<path d="M{pt(256,256,104,a)[0]:.1f} {pt(256,256,104,a)[1]:.1f}L{pt(256,256,142 if a % 60 == 0 else 128,a)[0]:.1f} {pt(256,256,142 if a % 60 == 0 else 128,a)[1]:.1f}" {S} stroke-width="16"/>' for a in range(0, 360, 30))
        return f'<circle cx="256" cy="256" r="76" fill="url(#hl)"/>' + rays
    if id == "aurora":
        p = [f'<path d="M108 196C180 130 240 250 300 178C334 140 372 150 404 132V286C360 300 336 262 296 300C240 352 172 252 108 320Z" fill="url(#up)"/>']
        for x in range(132, 400, 26):
            p.append(f'<path d="M{x} {300 - (x % 52)}V{200 - (x % 39)}" stroke="{L}" stroke-width="5" stroke-linecap="round" opacity=".35"/>')
        p += [f'<path d="M100 380L170 330L214 356L278 312L340 350L412 320V400H100Z" fill="{D}" stroke="{L}" stroke-width="8" stroke-linejoin="round"/>',
              star4(176, 140, 12, L, .8), star4(350, 110, 9, L, .6)]
        return "".join(p)
    if id == "moon":
        return (f'<circle cx="256" cy="256" r="118" fill="url(#hl)"/>'
                f'<g fill="{D}" opacity=".28"><circle cx="214" cy="218" r="26"/><circle cx="292" cy="296" r="18"/><circle cx="226" cy="304" r="12"/><circle cx="300" cy="206" r="10"/><circle cx="190" cy="272" r="9"/></g>'
                f'<path d="M256 138A118 118 0 0 1 256 374A46 118 0 0 0 256 138Z" fill="{D}" opacity=".7"/>')
    if id == "mars":
        return (f'<circle cx="244" cy="268" r="112" fill="url(#hl)"/>'
                f'<clipPath id="mc"><circle cx="244" cy="268" r="112"/></clipPath><g clip-path="url(#mc)">'
                f'<ellipse cx="236" cy="160" rx="48" ry="14" fill="#f4ece4" opacity=".9"/>'
                f'<path d="M160 262C190 252 214 270 240 262C262 255 286 268 318 258" stroke="{D}" stroke-width="7" fill="none" opacity=".45" stroke-linecap="round"/>'
                f'<g fill="{D}" opacity=".3"><circle cx="292" cy="312" r="20"/><circle cx="196" cy="318" r="12"/><circle cx="300" cy="214" r="10"/><circle cx="182" cy="220" r="8"/><circle cx="246" cy="342" r="7"/></g>'
                f'<circle cx="244" cy="268" r="112" fill="none" stroke="{D}" stroke-width="40" opacity=".18"/></g>'
                f'<circle cx="380" cy="150" r="14" fill="{L}"/>')
    if id == "pulse":
        return (f'<path d="M100 256H176L198 216L222 306L248 148L276 372L300 196L320 292L338 236L354 256H412" {S} stroke-width="18"/>'
                f'<path d="M100 330H412" stroke="{L}" stroke-width="5" opacity=".3" stroke-linecap="round"/>')
    if id == "volcano":
        return (f'<g fill="{L}" opacity=".5"><circle cx="232" cy="176" r="30"/><circle cx="276" cy="156" r="38"/><circle cx="318" cy="128" r="28"/></g>'
                f'<path d="M112 392L214 252H298L400 392Z" fill="{mix(A, D, .35)}"/>'
                f'<path d="M214 252H298L286 270L272 330L258 292L248 372L236 280Z" fill="{A}"/>'
                f'<g fill="{A}"><circle cx="200" cy="214" r="7"/><circle cx="326" cy="204" r="6"/><circle cx="256" cy="222" r="8"/></g>')
    if id == "train":
        p = [f'<path d="M150 416L246 196M362 416L266 196" {S} stroke-width="14"/>']
        for i in range(6):
            t = (i / 5) ** 1.6
            y = 400 - t * 186; half = 120 - t * 98
            p.append(f'<path d="M{256-half:.1f} {y:.1f}H{256+half:.1f}" stroke="{L}" stroke-width="{12 - i*1.5:.1f}" stroke-linecap="round" opacity="{.9 - i*.1:.2f}"/>')
        p += [f'<circle cx="256" cy="178" r="22" fill="{A}"/>', f'<circle cx="256" cy="178" r="44" fill="{A}" opacity=".18"/>']
        return "".join(p)
    if id == "ship":
        return (f'<rect x="280" y="170" width="30" height="46" rx="5" fill="{A}"/>'
                f'<rect x="196" y="214" width="136" height="38" rx="8" fill="{L}"/>'
                f'<rect x="168" y="252" width="190" height="32" rx="6" fill="{L}" opacity=".85"/>'
                f'<path d="M126 284H392L352 340H156Z" fill="{A}"/>'
                f'<g fill="{D}">' + "".join(f'<circle cx="{x}" cy="268" r="5"/>' for x in range(190, 345, 22)) + '</g>'
                f'<path d="M110 368C140 352 170 384 200 368C230 352 260 384 290 368C320 352 350 384 400 366" {S} stroke-width="10"/>'
                f'<path d="M150 404C180 390 210 418 240 404C270 390 300 418 350 402" {S} stroke-width="8" opacity=".55"/>')
    if id == "vintage":
        g = "".join(f'<circle cx="256" cy="256" r="{r}" fill="none" stroke="{A}" stroke-width="3" opacity=".3"/>' for r in (108, 96, 84, 72, 60))
        return (f'<circle cx="256" cy="256" r="126" fill="#0c0b0a" stroke="{A}" stroke-width="8"/>' + g +
                f'<path d="M168 196A110 110 0 0 1 226 150" stroke="{L}" stroke-width="8" fill="none" stroke-linecap="round" opacity=".55"/>'
                f'<circle cx="256" cy="256" r="40" fill="{A}"/><circle cx="256" cy="256" r="7" fill="{D}"/>')
    if id == "deepspace":
        arms = []
        for k in (0, 180):
            pts = []
            for i in range(70):
                th = 0.5 + i / 69 * 3.4
                r = 16 * math.exp(0.6 * th)
                x, y = pt(256, 256, r, math.degrees(th) + k)
                pts.append(f"{x:.1f} {(256 + (y - 256) * .66):.1f}")
            d = "M" + "L".join(pts)
            arms.append(f'<g transform="rotate(-24 256 256)"><path d="{d}" {S} stroke-width="30" opacity=".22"/><path d="{d}" {S} stroke-width="12"/></g>')
        return (f'<ellipse cx="256" cy="256" rx="150" ry="96" fill="{A}" opacity=".12" transform="rotate(-24 256 256)"/>' + "".join(arms) +
                f'<circle cx="256" cy="256" r="44" fill="{A}" opacity=".3"/><circle cx="256" cy="256" r="24" fill="{L}"/>'
                + star4(150, 140, 12, L, .8) + star4(372, 372, 10, L, .7) + star4(380, 150, 7, L, .6))
    if id == "sunrise":
        rays = "".join(f'<path d="M{pt(256,320,104,a)[0]:.1f} {pt(256,320,104,a)[1]:.1f}L{pt(256,320,136,a)[0]:.1f} {pt(256,320,136,a)[1]:.1f}" {S} stroke-width="14"/>' for a in range(195, 360, 30))
        return (f'<path d="M180 320A76 76 0 0 1 332 320Z" fill="url(#hl)"/>' + rays +
                f'<path d="M104 320H408" stroke="{L}" stroke-width="10" stroke-linecap="round"/>'
                f'<path d="M190 354H322M214 384H298M238 412H274" {S} stroke-width="9" opacity=".6"/>')
    if id == "christmas":
        return (f'<path d="M256 168L196 252H226L174 332H214L156 404H356L298 332H338L286 252H316Z" fill="{mix(A, D, .55)}" stroke="{A}" stroke-width="9" stroke-linejoin="round"/>'
                f'<g fill="{L}"><circle cx="236" cy="290" r="7"/><circle cx="282" cy="314" r="7"/><circle cx="224" cy="364" r="7"/><circle cx="296" cy="376" r="7"/><circle cx="262" cy="236" r="6"/></g>'
                + star4(256, 140, 30, A) + '')
    raise KeyError(id)

def svg(id):
    acc, dark = COL.get(id) or EXTRA[id]
    A = bright(acc); L = mix(A, "#ffffff", .5); D = mix(dark, "#000000", .35)
    top = mix(acc, dark, .58)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Earthlight Radio {id} station icon">'
            f'<defs><radialGradient id="bg" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="{top}"/><stop offset=".6" stop-color="{dark}"/><stop offset="1" stop-color="#03050a"/></radialGradient>'
            f'<radialGradient id="hl" cx="38%" cy="34%" r="75%"><stop offset="0" stop-color="{L}"/><stop offset=".6" stop-color="{A}"/><stop offset="1" stop-color="{mix(A, dark, .4)}"/></radialGradient>'
            f'<linearGradient id="up" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="{A}"/><stop offset="1" stop-color="{A}" stop-opacity="0"/></linearGradient>'
            f'<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{L}" stop-opacity=".7"/><stop offset="1" stop-color="{A}" stop-opacity=".15"/></linearGradient></defs>'
            f'<circle cx="256" cy="256" r="250" fill="url(#bg)"/>'
            f'<circle cx="256" cy="256" r="236" fill="none" stroke="url(#rim)" stroke-width="6"/>'
            + glyph(id, A, L, D) + '</svg>\n')

os.makedirs("brand/icons", exist_ok=True)
for id in ORDER:
    open(f"brand/icons/{id}.svg", "w").write(svg(id))
print("wrote", len(ORDER), "icons")
