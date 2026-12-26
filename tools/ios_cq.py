"""The iPhone page's container units (cqw, cqh): put right for iOS's `zoom` (used by tools/build_ios.sh).

The menus are drawn smaller with `zoom: var(--uiz)`. Inside a zoomed box iOS counts the zoom TWICE for a length written in cqw / cqh: the newest iOS for every length (the simulator, iOS 26.5: the lucky wheel filled 74 % of its window),
the older ones for the font sizes only (measured in WebKitGTK 2.52.6, where the switch "EvaluationTimeZoom" gives the first behaviour). Chromium counts it once. So every such length is multiplied by a number that is 1 / zoom where the
phone has the fault and 1 where it has not; ios/page/iphone.js measures which one this phone needs (--cql: lengths, --cqf: font sizes) and a zoomed box hands them down as --cqL, --cqF and --cqR (= F / L)."""
import re

UNIT = r"(?:cqw|cqh|cqi|cqb|cqmin|cqmax)\b"
NUM = re.compile(r"(-?\d*\.?\d+" + UNIT + r")")
PROP = re.compile(r"\s*(--[\w-]+|[a-z][a-z-]*)\s*:")
GIVE = ";--cqL:var(--cql,1);--cqF:var(--cqf,1);--cqR:var(--cqr,1)"
VARS = ("--u", "--k")   # the variables that hold such a length and are used in font sizes (the lucky wheel)


def fix(s):
    n = s.count("zoom:var(--uiz,1)"); assert n >= 14, n
    s = s.replace("zoom:var(--uiz,1)", "zoom:var(--uiz,1)" + GIVE)
    a = "zoom:calc(1/var(--uiz,1))"; assert s.count(a) == 1; s = s.replace(a, a + ";--cqL:1;--cqF:1;--cqR:1")
    a = 'el.style.zoom = ds.getPropertyValue("--uiz") || 1;'; assert s.count(a) == 2, s.count(a)
    s = s.replace(a, '{ ' + a + ' for (const q of ["L", "F", "R"]) el.style.setProperty("--cq" + q, "var(--cq" + q.toLowerCase() + ",1)"); }')
    for a in ('n.style.fontSize = base + "cqw"', 'n.style.fontSize = (base * (1 - k * 0.025)).toFixed(2) + "cqw"'):   # the names on the boxes: shrunk until they fit
        assert s.count(a) == 1, a; b = a.split(" = ", 1)[1][:-len(' + "cqw"')]
        s = s.replace(a, 'n.style.fontSize = "calc(" + ' + b + ' + "cqw * var(--cqF,1))"')
    out, last, done = [], 0, {"L": 0, "F": 0}
    for m in NUM.finditer(s):
        i = max(s.rfind(c, max(0, m.start() - 3000), m.start()) for c in ";{\"'`\n"); d = PROP.match(s, i + 1, m.start())
        if not d: continue   # a picture's base64 text, or @supports (width:1cqw)
        k = "F" if d.group(1) in ("font-size", "font") else "L"
        out += [s[last:m.start()], "calc(%s * var(--cq%s,1))" % (m.group(1), k)]; last = m.end(); done[k] += 1
    s = "".join(out) + s[last:]
    assert done["L"] > 120 and done["F"] > 60, done

    def font(m):
        return re.sub(r"var\((--u|--k)\)", r"var(\1)*var(--cqR,1)", m.group(0))
    s, r = re.subn(r"(?<![\w-])font(?:-size)?:[^;{}\"'`\n]*var\((?:--u|--k)\)[^;{}\"'`\n]*", font, s); assert r >= 12, r
    print("container units: %d boxes, %d lengths, %d font sizes, %d through a variable" % (n, done["L"], done["F"], r))
    return s
