"""The shop's four boxes on a portal that sells no 💎 (the Y8 and the Playgama packages).
The game sells them for 💎 only since Jan 1. On these portals 💎 are not sold and no prize is ever 💎, so nobody could open one: there they keep their 💵 keys."""
import json, re

CASH = {"rare": [5, 14], "epic": [16, 44], "leg": [33, 89], "roy": [55, 148]}   # a box's 💵 price, [one, three]: what it was before the game's boxes became 💎 only


def patch(html):
    boxes = re.findall(r'\{id: "(\w+)", n: "[^"]*", perks: \d', html)
    if sorted(boxes) != sorted(CASH): raise SystemExit(f"tools/portal_boxes.py: the boxes of the shop are {boxes}: each needs its 💵 price in CASH")

    def sub(old, new):
        nonlocal html
        if html.count(old) != 1: raise SystemExit(f"tools/portal_boxes.py: {html.count(old)} (not 1) times in the page, the change does not fit any more: {old[:100]!r}")
        html = html.replace(old, new)

    sub("function mboxGrant(m, n) {", f"const PORTAL_BOX_CASH = {json.dumps(CASH)};\nfunction mboxGrant(m, n) {{")
    sub('<button class="btn blue" data-mb="${m.id},1">1 · 💎 ${fmt(m.gems[0])}</button><button class="btn green" data-mb="${m.id},3">3 · 💎 ${fmt(m.gems[1])}</button>',
        '<button class="btn purple" data-mb="${m.id},1">1 · <span class="cash"></span> ${fmt(PORTAL_BOX_CASH[m.id][0])}</button><button class="btn purple" data-mb="${m.id},3">3 · <span class="cash"></span> ${fmt(PORTAL_BOX_CASH[m.id][1])}</button>')
    sub('const price = m.gems[n === 3 ? 1 : 0]; if ((profile.gems || 0) < price) return gemShort(); paidSpend("gems", price);',
        'const price = PORTAL_BOX_CASH[m.id][n === 3 ? 1 : 0]; if ((profile.cash || 0) < price) return toast("😕", T("Pul yetmaydi"), T(m.n)); paidSpend("cash", price);')
    return html
