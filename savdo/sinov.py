"""QOIDALAR.md bo'yicha sinov. Ishga tushirish: python3 sinov.py <narx papkasi> <natija.json> [ABCD|EF]"""
import json
import sys

import numpy as np

import dvigatel as d

ORGANISH = ("2008-06-02", "2018-12-31")
YOPIQ = ("2019-01-01", "2026-12-30")
TASODIF = 1000
URINISH = sys.argv[3] if len(sys.argv) > 3 else "ABCD"

o, c = d.oqi(sys.argv[1])
pul = c[d.PUL]


def bahola(maqsad, davr, xarajat=d.XARAJAT):
    s, savdo, aylanma = d.hisobla(o, c, maqsad, *davr, xarajat)
    return {**d.olchov(s, pul), "savdolar": savdo, "aylanma": round(aylanma, 1)}, s


def fond(t):
    return {0: np.eye(d.N + 1)[d.TIKERLAR.index(t)]}


teng = {int(i): np.array([1 / d.N] * d.N + [0.0]) for i in d.oy_oxiri(c.index)}
solishtirish = {"SPY ushlash": fond("SPY"), "9 bozor teng": teng, "Pul (BIL)": fond("BIL")}
variantlar = {v: d.ulushlar(c, v) for v in URINISH}

natija = {"organish": {}, "yopiq": {}}
for nom, m in {**variantlar, **solishtirish}.items():
    natija["organish"][nom] = bahola(m, ORGANISH)[0]
tanlangan = max(URINISH, key=lambda v: natija["organish"][v]["sharpe"])
natija["tanlangan"] = tanlangan

chiziq = {}
for nom, m in {**variantlar, **solishtirish}.items():
    natija["yopiq"][nom], chiziq[nom] = bahola(m, YOPIQ)

y, t, spy, bil = (natija["yopiq"][n] for n in (tanlangan, "9 bozor teng", "SPY ushlash", "Pul (BIL)"))
ikki = bahola(variantlar[tanlangan], YOPIQ, 2 * d.XARAJAT)[0]
teng2 = bahola(teng, YOPIQ, 2 * d.XARAJAT)[0]
shart = {
    "1 puldan yuqori": y["yillik"] > bil["yillik"],
    "2 Sharpe teng ushlashdan yuqori": y["sharpe"] > t["sharpe"],
    "3 pasayish SPYdan kichik va <=25%": abs(y["pasayish"]) < min(abs(spy["pasayish"]), 0.25),
    "5 ikki barobar xarajatda ham": ikki["yillik"] > bil["yillik"] and ikki["sharpe"] > teng2["sharpe"],
}
if tanlangan not in "DE":
    rng = np.random.default_rng(2026)
    tas = np.array([bahola(d.ulushlar(c, tanlangan, rng), YOPIQ)[0]["sharpe"] for _ in range(TASODIF)])
    natija["tasodifdan_yaxshi"] = float((tas < y["sharpe"]).mean())
    shart["4 tasodifiydan yaxshi (>=90%)"] = natija["tasodifdan_yaxshi"] >= 0.9

if URINISH == "EF":
    o2, c2 = d.oqi(sys.argv[1], d.BOSHQA)
    teng_2 = {int(i): np.array([1 / d.N] * d.N + [0.0]) for i in d.oy_oxiri(c2.index)}
    boshqa = {}
    for n, m in {tanlangan: d.ulushlar(c2, tanlangan), "9 bozor teng": teng_2}.items():
        s2, *_ = d.hisobla(o2, c2, m, ORGANISH[0], YOPIQ[1])
        boshqa[n] = d.olchov(s2, c2[d.PUL])
    natija["boshqa_bozorlar"] = boshqa
    shart["6 boshqa 9 bozorda ham"] = boshqa[tanlangan]["sharpe"] > boshqa["9 bozor teng"]["sharpe"]

# Sharpe noaniqligi: 21 kunlik bloklar bilan qayta tanlash.
r = (chiziq[tanlangan].pct_change() - pul.reindex(chiziq[tanlangan].index).pct_change()).dropna().to_numpy()
rng = np.random.default_rng(7)
bosh = rng.integers(0, len(r) - 21, (4000, len(r) // 21 + 1))
x = r[(bosh[..., None] + np.arange(21)).reshape(4000, -1)[:, :len(r)]]
natija["sharpe_90"] = [float(q) for q in np.quantile(x.mean(1) / x.std(1) * np.sqrt(252), [0.05, 0.95])]
natija["ikki_xarajat"] = ikki
natija["shart"] = {k: bool(v) for k, v in sorted(shart.items())}
natija["xulosa"] = "o'tdi" if all(shart.values()) else "o'tmadi"
yillar = {n: (s.groupby(s.index.year).last() / s.groupby(s.index.year).last().shift(fill_value=1.0) - 1).round(4).to_dict()
          for n, s in chiziq.items() if n in (tanlangan, "SPY ushlash", "9 bozor teng")}
natija["yillar"] = {n: {str(k): v for k, v in q.items()} for n, q in yillar.items()}
open(sys.argv[2], "w").write(json.dumps(natija, ensure_ascii=False, indent=1))

for davr in ("organish", "yopiq"):
    print(f"\n{davr:14}{'yillik':>8}{'Sharpe':>8}{'pasayish':>10}{'tebran.':>9}{'savdo':>7}{'$10000':>9}")
    for n, m in natija[davr].items():
        print(f"{n:14}{m['yillik']:8.1%}{m['sharpe']:8.2f}{m['pasayish']:10.1%}{m['tebranish']:9.1%}{m['savdolar']:7}{m['yakun']*1e4:9.0f}")
print("\ntanlangan (o'rganish davri bo'yicha):", tanlangan)
print("Sharpe 90% oralig'i:", natija["sharpe_90"], "| tasodifdan yaxshi:", natija.get("tasodifdan_yaxshi"))
for k, v in natija["shart"].items():
    print("  ", "HA  " if v else "YO'Q", k)
print("boshqa bozorlar:", json.dumps(natija.get("boshqa_bozorlar")))
print("XULOSA:", natija["xulosa"]); print(json.dumps(natija["yillar"]))
