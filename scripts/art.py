# Generates the site's original illustrations as SVG (vector, so they stay sharp at any size).
import math, random, sys
out = sys.argv[1]
RED, RED2, INK = "#d7141a", "#ef6a6f", "#3d4653"

def blossom(x, y, r, rot=0, fill="#f7b9c4", core="#e0607a"):
    petals = "".join(f'<ellipse cx="{x + math.cos(math.radians(rot + a)) * r * .62:.1f}" cy="{y + math.sin(math.radians(rot + a)) * r * .62:.1f}" rx="{r * .55:.1f}" ry="{r * .4:.1f}" transform="rotate({rot + a} {x + math.cos(math.radians(rot + a)) * r * .62:.1f} {y + math.sin(math.radians(rot + a)) * r * .62:.1f})" fill="{fill}"/>' for a in range(0, 360, 72))
    return f'<g>{petals}<circle cx="{x}" cy="{y}" r="{r * .22:.1f}" fill="{core}"/></g>'

def branch(seed, pts, twigs, n=26, scale=1.0):
    rnd = random.Random(seed)
    d = f'M{pts[0][0]},{pts[0][1]} ' + " ".join(f'Q{a[0]},{a[1]} {b[0]},{b[1]}' for a, b in zip(pts[1::2], pts[2::2]))
    s = f'<path d="{d}" fill="none" stroke="#8d5a61" stroke-width="{4 * scale}" stroke-linecap="round"/>'
    anchors = []
    for (x0, y0, x1, y1) in twigs:
        s += f'<path d="M{x0},{y0} L{x1},{y1}" stroke="#8d5a61" stroke-width="{2.2 * scale}" stroke-linecap="round"/>'
        anchors += [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) for t in (.35, .7, 1)]
    anchors += [pts[i] for i in range(2, len(pts), 2)]
    for _ in range(n):
        ax, ay = rnd.choice(anchors)
        x, y, r = ax + rnd.uniform(-20, 20) * scale, ay + rnd.uniform(-16, 16) * scale, rnd.uniform(6, 11) * scale
        s += blossom(round(x, 1), round(y, 1), r, rnd.randint(0, 71), rnd.choice(["#f7b9c4", "#fad0d8", "#f29bb0"]))
    for _ in range(9):  # loose petals drifting away
        ax, ay = rnd.choice(anchors)
        x, y = ax + rnd.uniform(-70, 10) * scale, ay + rnd.uniform(20, 90) * scale
        s += f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{4 * scale}" ry="{2.4 * scale}" fill="#f7b9c4" opacity=".8" transform="rotate({rnd.randint(0, 180)} {x:.1f} {y:.1f})"/>'
    return s

def pagoda(cx, base, s=1.0, tiers=5, body="#cf3038", roof="#4d5868"):
    g, y, w = "", base, 46 * s
    g += f'<rect x="{cx - w * .7:.1f}" y="{base - 5 * s:.1f}" width="{w * 1.4:.1f}" height="{5 * s:.1f}" fill="#b9c2ce"/>'
    y -= 5 * s
    for i in range(tiers):
        h, rw = 15 * s, w * .86
        g += f'<rect x="{cx - w / 2:.1f}" y="{y - h:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{body}"/>'
        for k in range(1, 4 if body != roof else 0):
            g += f'<rect x="{cx - w / 2 + w * k / 4 - .8 * s:.1f}" y="{y - h:.1f}" width="{1.6 * s:.1f}" height="{h:.1f}" fill="#f6d9db" opacity=".75"/>'
        y -= h
        g += (f'<path d="M{cx - rw:.1f},{y - 4 * s:.1f} C{cx - rw * .8:.1f},{y + 2 * s:.1f} {cx - rw * .55:.1f},{y - 2 * s:.1f} {cx - w * .42:.1f},{y - 11 * s:.1f} '
              f'L{cx + w * .42:.1f},{y - 11 * s:.1f} C{cx + rw * .55:.1f},{y - 2 * s:.1f} {cx + rw * .8:.1f},{y + 2 * s:.1f} {cx + rw:.1f},{y - 4 * s:.1f} '
              f'L{cx + rw:.1f},{y:.1f} Q{cx},{y + 4 * s:.1f} {cx - rw:.1f},{y:.1f} Z" fill="{roof}"/>')
        y -= 11 * s
        w *= .84
    gold = "#c9a04a" if body != roof else roof
    g += f'<rect x="{cx - 1.2 * s:.1f}" y="{y - 26 * s:.1f}" width="{2.4 * s:.1f}" height="{26 * s:.1f}" fill="{gold}"/>'
    for k in range(4):
        g += f'<ellipse cx="{cx}" cy="{y - (5 + k * 5) * s:.1f}" rx="{(4.5 - k * .8) * s:.1f}" ry="{1.3 * s:.1f}" fill="{gold}"/>'
    return g

def tower(cx, base, h, uid, red=RED):
    b, top = h * .2, base - h * .86
    legs = (f'M{cx - b:.1f},{base} C{cx - b * .45:.1f},{base - h * .35:.1f} {cx - b * .2:.1f},{base - h * .6:.1f} {cx - 3},{top:.1f} '
            f'L{cx + 3},{top:.1f} C{cx + b * .2:.1f},{base - h * .6:.1f} {cx + b * .45:.1f},{base - h * .35:.1f} {cx + b:.1f},{base} Z')
    g = f'<defs><clipPath id="tw{uid}"><path d="{legs}"/></clipPath><mask id="tm{uid}"><rect x="{cx - b - 4}" y="{base - h - 4}" width="{2 * b + 8}" height="{h + 8}" fill="#fff"/>'
    g += f'<path d="M{cx - b * .62:.1f},{base + 1} Q{cx},{base - h * .34:.1f} {cx + b * .62:.1f},{base + 1} Z" fill="#000"/></mask></defs>'
    g += f'<g mask="url(#tm{uid})"><path d="{legs}" fill="{red}"/><g clip-path="url(#tw{uid})">'
    for k in range(3):  # white bands on the upper half
        y = base - h * (.5 + k * .12)
        g += f'<rect x="{cx - b}" y="{y:.1f}" width="{2 * b}" height="{h * .06:.1f}" fill="#fff"/>'
    step = h / 16
    for k in range(-8, 26):  # lattice
        y = base - k * step
        g += f'<path d="M{cx - b:.1f},{y:.1f} L{cx + b:.1f},{y - 2 * b * .9:.1f} M{cx + b:.1f},{y:.1f} L{cx - b:.1f},{y - 2 * b * .9:.1f}" stroke="#fff" stroke-opacity=".55" stroke-width="{max(.8, h / 260):.2f}" fill="none"/>'
    g += '</g></g>'
    for frac, half, th in ((.34, b * .46, h * .035), (.62, b * .2, h * .028)):  # observation decks
        y = base - h * frac
        g += f'<rect x="{cx - half:.1f}" y="{y:.1f}" width="{2 * half:.1f}" height="{th:.1f}" rx="1.5" fill="#fff" stroke="{red}" stroke-width="1"/>'
    for k in range(4):  # antenna
        y0 = top - (k + 1) * h * .035
        g += f'<rect x="{cx - 1.6}" y="{y0:.1f}" width="3.2" height="{h * .035:.1f}" fill="{"#fff" if k % 2 else red}" stroke="{red}" stroke-width=".5"/>'
    return g

def buildings(seed, x0, x1, base, hmin, hmax, fills, windows="#fff", wop=.55):
    rnd, g, x = random.Random(seed), "", x0
    while x < x1:
        w, h, f = rnd.randint(22, 44), rnd.randint(hmin, hmax), rnd.choice(fills)
        g += f'<rect x="{x}" y="{base - h}" width="{w}" height="{h}" rx="2" fill="{f}"/>'
        if rnd.random() < .3: g += f'<rect x="{x + w / 2 - 1}" y="{base - h - 12}" width="2" height="12" fill="{f}"/>'
        for wy in range(base - h + 7, base - 6, 9):
            for wx in range(x + 5, x + w - 6, 8):
                if rnd.random() < .8: g += f'<rect x="{wx}" y="{wy}" width="4" height="5" rx=".8" fill="{windows}" opacity="{wop}"/>'
        x += w + rnd.randint(-4, 6)
    return g

def cloud(x, y, s=1.0, op=.9):
    return f'<g fill="#fff" opacity="{op}"><ellipse cx="{x}" cy="{y}" rx="{34 * s}" ry="{11 * s}"/><ellipse cx="{x - 16 * s}" cy="{y - 7 * s}" rx="{17 * s}" ry="{10 * s}"/><ellipse cx="{x + 10 * s}" cy="{y - 10 * s}" rx="{20 * s}" ry="{12 * s}"/></g>'

def plane(x, y, s=1.0, rot=0):
    g = f'<g transform="translate({x} {y}) rotate({rot}) scale({s})">'
    g += '<path d="M4,-11 L-10,-27 L-1,-27 L24,-11 Z" fill="#c3cedb"/>'
    g += '<path d="M-56,-6 L-71,-31 L-58,-31 L-34,-11 Z" fill="#d7141a"/>'
    g += '<path d="M-60,0 C-60,-9 -40,-11 -10,-11 L38,-11 C52,-11 64,-5 68,1 C62,6 50,8 38,8 L-44,8 C-54,8 -60,5 -60,0 Z" fill="#fff" stroke="#c3cedb" stroke-width="1.2"/>'
    g += '<path d="M-58,3 C-40,9 20,9 60,4 C52,8 44,8 38,8 L-44,8 C-52,8 -56,6 -58,3 Z" fill="#e7ecf2"/>'
    g += '<path d="M50,-8 C56,-7 61,-4 64,-1 L54,-1 Z" fill="#5d7391"/>'
    g += "".join(f'<circle cx="{wx}" cy="-3" r="1.7" fill="#7f97b5"/>' for wx in range(-34, 44, 7))
    g += '<path d="M-50,0 L-68,10 L-58,10 L-38,3 Z" fill="#dfe6ee" stroke="#c3cedb" stroke-width=".8"/>'
    g += '<path d="M-4,3 L-32,31 L-17,31 L24,5 Z" fill="#eef2f6" stroke="#c3cedb" stroke-width="1"/>'
    g += '<rect x="-12" y="12" width="20" height="8" rx="4" fill="#aeb9c7"/><rect x="5" y="12" width="4" height="8" rx="2" fill="#d7141a"/>'
    return g + '</g>'

def svg(w, h, body, defs=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{defs}</defs>{body}</svg>\n'

SKY = '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9e9f8"/><stop offset=".75" stop-color="#fbeef0"/><stop offset="1" stop-color="#fff6f6"/></linearGradient>'
MIST = '<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".95"/></linearGradient>'
RIBBON = f'<linearGradient id="rib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{RED}" stop-opacity="0"/><stop offset=".35" stop-color="{RED2}"/><stop offset="1" stop-color="{RED}"/></linearGradient>'

# ---- Mount Fuji with a pagoda and cherry blossom ----
fuji_path = "M270,300 C365,238 428,160 470,104 Q482,88 496,92 L504,86 L514,93 L524,86 L534,92 Q548,88 560,104 C602,160 668,238 780,300 Z"
defs = SKY + MIST + '<linearGradient id="mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c8cb7"/><stop offset="1" stop-color="#c6d5e7"/></linearGradient>' + f'<clipPath id="fj"><path d="{fuji_path}"/></clipPath>'
body = '<rect width="800" height="300" fill="url(#sky)"/>'
body += '<circle cx="655" cy="78" r="40" fill="#f6a9ae" opacity=".75"/>'
body += cloud(330, 70, 1.1) + cloud(690, 150, .8, .8)
body += '<path d="M150,300 C260,268 330,262 420,280 C520,262 640,268 800,284 L800,300 Z" fill="#c9d7e8"/>'
body += f'<path d="{fuji_path}" fill="url(#mt)"/>'
body += '<g clip-path="url(#fj)"><path d="M400,80 L640,80 L640,150 L618,136 L600,166 L578,140 L560,172 L538,142 L516,176 L496,144 L474,170 L452,140 L432,162 L414,142 L400,154 Z" fill="#fff"/><path d="M516,90 C540,140 590,200 700,300 L780,300 C668,238 602,160 560,104 Z" fill="#4f6f9c" opacity=".16"/></g>'
body += cloud(520, 214, 1.5, .85) + cloud(420, 240, 1.0, .7)
body += '<g fill="#f4b3c0"><circle cx="296" cy="282" r="20"/><circle cx="470" cy="286" r="16"/><circle cx="492" cy="292" r="12"/></g><g fill="#f9cdd6"><circle cx="314" cy="290" r="15"/></g>'
body += '<rect y="250" width="800" height="50" fill="url(#mist)"/>'
body += '<g fill="#f4b3c0"><circle cx="330" cy="290" r="17"/><circle cx="440" cy="292" r="15"/></g><g fill="#f9cdd6"><circle cx="350" cy="296" r="13"/><circle cx="424" cy="298" r="11"/></g>'
body += pagoda(385, 300, 1.25)
body += branch(7, [(800, 6), (740, 24), (690, 50), (660, 62), (636, 96)], [(742, 24, 716, 4), (700, 44, 728, 78), (668, 60, 640, 44), (690, 50, 700, 100)], 34)
open(f"{out}/fuji.svg", "w").write(svg(800, 300, body, defs))

# ---- City skyline with a lattice tower ----
defs = SKY + MIST + RIBBON
body = '<rect width="800" height="300" fill="url(#sky)"/>' + cloud(360, 64, 1.0) + cloud(640, 96, 1.2, .85)
body += buildings(3, 250, 800, 262, 50, 120, ["#dbe5f0", "#d3dfec", "#e2eaf3"], "#fff", .5)
body += tower(560, 262, 250, "a")
body += buildings(11, 300, 800, 266, 28, 82, ["#c2d0e0", "#b7c7da", "#ccd8e6"], "#fff", .7)
body += pagoda(430, 266, .8, 3)
body += '<g fill="#f4b3c0"><circle cx="372" cy="254" r="15"/><circle cx="392" cy="248" r="13"/><circle cx="476" cy="256" r="13"/><circle cx="716" cy="252" r="16"/><circle cx="738" cy="258" r="12"/></g>'
body += '<path d="M180,300 C380,236 600,292 800,232 L800,262 C610,306 400,262 240,300 Z" fill="url(#rib)"/>'
body += '<path d="M260,300 C430,272 620,304 800,266 L800,300 Z" fill="#fff"/>'
body += branch(21, [(800, 10), (752, 20), (712, 46), (690, 60), (672, 92)], [(752, 20, 730, 2), (722, 40, 742, 76), (700, 54, 676, 40)], 28, .9)
open(f"{out}/skyline.svg", "w").write(svg(800, 300, body, defs))

# ---- A flight along a dotted route over the globe ----
defs = SKY + '<radialGradient id="gl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#eef6fd"/><stop offset="1" stop-color="#c9ddf1"/></radialGradient><clipPath id="gc"><circle cx="640" cy="290" r="190"/></clipPath>'
body = '<rect width="800" height="300" fill="url(#sky)"/>'
body += '<circle cx="640" cy="290" r="190" fill="url(#gl)"/><g clip-path="url(#gc)" fill="none" stroke="#fff" stroke-width="1.4" opacity=".9">'
body += "".join(f'<ellipse cx="640" cy="290" rx="{rx}" ry="190"/>' for rx in (40, 95, 150)) + "".join(f'<ellipse cx="640" cy="{290 - dy}" rx="{math.sqrt(190 ** 2 - dy ** 2):.1f}" ry="{math.sqrt(190 ** 2 - dy ** 2) * .16:.1f}"/>' for dy in (40, 95, 150)) + '</g>'
body += '<g clip-path="url(#gc)" fill="#a9c8e6" opacity=".7"><path d="M520,190 C550,170 590,176 600,200 C612,226 580,244 560,270 C540,292 520,270 512,244 C506,222 504,202 520,190 Z"/><path d="M660,150 C700,140 740,160 746,192 C750,220 716,226 700,250 C690,270 660,262 656,236 C652,206 636,170 660,150 Z"/><path d="M770,230 C790,222 812,236 810,262 C808,284 780,290 768,272 C760,258 758,238 770,230 Z"/></g>'
body += cloud(360, 78, .9, .9) + cloud(470, 232, 1.1, .85)
body += f'<path d="M330,250 C420,90 600,60 742,178" fill="none" stroke="{RED}" stroke-width="2.6" stroke-dasharray="2 9" stroke-linecap="round"/>'
body += f'<circle cx="330" cy="250" r="6" fill="#fff" stroke="{RED}" stroke-width="3"/>'
body += f'<path d="M742,178 c-10,-14 -15,-22 -15,-31 a15,15 0 1 1 30,0 c0,9 -5,17 -15,31 Z" fill="{RED}"/><circle cx="742" cy="147" r="5.5" fill="#fff"/>'
body += plane(548, 96, 1.05, 6)
open(f"{out}/flight.svg", "w").write(svg(800, 300, body, defs))

# ---- One-colour silhouettes for the foot of the menu ----
body = f'<g fill="{RED}">'
body += '<g opacity=".1">' + buildings(5, 0, 300, 150, 30, 78, [RED], RED, 0) + '</g>'
body += '<g opacity=".2"><path fill-rule="evenodd" d="M186,150 C200,104 208,70 211,24 L217,24 C220,70 228,104 242,150 Z M197,151 Q214,104 231,151 Z"/><rect x="212.6" y="2" width="2.8" height="24"/><rect x="201" y="98" width="26" height="5"/><rect x="207" y="60" width="14" height="4"/></g>'
body += '<g opacity=".2"><rect x="46" y="96" width="7" height="54"/><rect x="99" y="96" width="7" height="54"/><path d="M30,84 Q76,96 122,84 L124,93 Q76,104 28,93 Z"/><rect x="38" y="108" width="76" height="6"/><rect x="73" y="100" width="6" height="10"/></g>'
body += '<g opacity=".13">' + pagoda(150, 150, .62, 3, RED, RED) + '</g></g>'
body += f'<path d="M0,150 C80,128 200,168 300,132 L300,180 L0,180 Z" fill="{RED}" opacity=".12"/><path d="M0,162 C90,142 210,178 300,150 L300,180 L0,180 Z" fill="#fff"/>'
open(f"{out}/menu.svg", "w").write(svg(300, 180, body))
