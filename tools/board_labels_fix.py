#!/usr/bin/env python3
"""The flat chess and checkers boards: the corner labels of a turned board (Dec 12, the owner's Playgama screenshot: Black at the bottom, yet "a1" in the bottom-left corner).
mcRender / shRender turned the label a second time: a cell drawn turned (mcCell / shCell) was labelled with the name of the cell standing at its place on an unturned board.
A cell's label is its own name: the file "abcdefgh"[i & 7], the rank 8 - (i >> 3) (row 0 = rank 8), whichever way the board is drawn.
So with Black at the bottom the bottom row reads h g f e d c b a and the ranks read 1 at the top, 8 at the bottom.   Re-run safe:  python3 tools/board_labels_fix.py
"""
import os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
p = os.path.join(root, "index.html"); s = open(p, encoding="utf-8").read()
FIX = [
    ('el.dataset.l = (r === 7 ? "abcdefgh"[MCU.flip ? 7 - (i & 7) : i & 7] : "") + (c === 0 ? 8 - (MCU.flip ? 7 - (i >> 3) : i >> 3) : "");',
     'el.dataset.l = (r === 7 ? "abcdefgh"[i & 7] : "") + (c === 0 ? 8 - (i >> 3) : "");   /* (the cell\'s own name, turned board or not) */', "chess labels"),
    ('const lb = (r === 7 ? "abcdefgh"[SHU.flip ? 7 - (i & 7) : i & 7] : "") + (c === 0 ? 8 - (SHU.flip ? 7 - (i >> 3) : i >> 3) : "");',
     'const lb = (r === 7 ? "abcdefgh"[i & 7] : "") + (c === 0 ? 8 - (i >> 3) : "");   /* (the cell\'s own name, turned board or not) */', "checkers labels"),
]
for old, new, label in FIX:
    if new in s: print(label + ": done already"); continue
    assert s.count(old) == 1, label + ": the anchor is not there once"
    s = s.replace(old, new); print(label + ": fixed")
open(p, "w", encoding="utf-8").write(s)
