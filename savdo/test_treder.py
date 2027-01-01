"""Treder dvigatelini sun'iy narxlarda tekshiradi: kelajakni ko'rmasligi, SL/TP hisobi, chegaralar."""
import numpy as np
import pandas as pd

import treder as t

BOSH = pd.Timestamp("2025-01-06 00:00", tz="UTC")  # dushanba


def sun(urug=1, n=3000):
    r = np.random.default_rng(urug)
    v = pd.date_range(BOSH, periods=n, freq="1h")
    v = v[(v.dayofweek < 5) & ~((v.dayofweek == 4) & (v.hour >= 22))]
    x = {}
    for k, nom in enumerate(t.NOM):
        c = (150.0 if nom == "USDJPY" else 100.0) * np.exp(np.cumsum(r.normal(0, 0.002, len(v))))
        o = np.r_[c[0], c[:-1]]
        x[nom] = pd.DataFrame({"o": o, "h": np.maximum(o, c) * 1.0007, "l": np.minimum(o, c) * 0.9993, "c": c}, index=v)
    return x


def qolda(narxlar, nom="GOLD", yon=1, d=2.0, soat=9):
    """Bitta bozorga qo'lda signal: soat-shamda signal, keyingi shamdan boshlab (o, h, l, c) berilgan."""
    v = pd.date_range(BOSH + pd.Timedelta(days=1), periods=soat + 1 + len(narxlar), freq="1h")
    q = [(100.0,) * 4] * (soat + 1) + narxlar
    j = t.NOM.index(nom)
    J = {"vaqt": v, "uz": pd.Timedelta("1h")}
    for k, a in zip("ohlc", np.array(q, float).T):
        J[k] = np.full((len(v), 8), np.nan)
        J[k][:, j] = a
    J["masofa"], J["kuch"] = np.full((len(v), 8), d), np.ones((len(v), 8))
    s = np.zeros((len(v), 8), int)
    s[soat, j] = yon
    return t.yurgiz(J, "A", "2025-01-01", "2026-01-01", belgi=s)


def main():
    x = sun()
    J = t.jadval(x)
    # 1. Kelajak: oxirini kesib tashlasak ham oldingi belgilar o'zgarmaydi
    kes = {n: d.iloc[:1500] for n, d in x.items()}
    K = t.jadval(kes)
    for u in t.USULLAR:
        assert (J["belgi"][u][:1500] == K["belgi"][u]).all(), u
    assert np.allclose(J["masofa"][:1500], K["masofa"], equal_nan=True)
    assert all((J["belgi"][u] != 0).any() for u in t.USULLAR), "har usul signal beradi"
    # 2. Savdolar ham: kesilgan tarixda tugagan savdolar bir xil
    a = t.yurgiz(J, "E", "2025-02-01", "2026-01-01")
    b = t.yurgiz(K, "E", "2025-02-01", "2026-01-01")
    nb = [(s["nom"], s["vaqt"], round(s["foyda"], 12)) for s in b["savdolar"]]
    assert len(nb) > 20 and nb == [(s["nom"], s["vaqt"], round(s["foyda"], 12)) for s in a["savdolar"]][:len(nb)]
    # 3. Hisob: oxirgi kapital = 1 + savdolar foydasi (ochiq savdo bo'lmasa)
    c = t.yurgiz(J, "C", "2025-02-01", "2026-01-01")
    ochiq = sum(p["foyda"] for p in c["ochiq"].values())
    if not c["ochiq"]:
        assert abs(c["chiziq"].iloc[-1] - 1 - sum(s["foyda"] for s in c["savdolar"]) - ochiq) < 1e-9
    # 4. Bir vaqtda ko'pi bilan 4 savdo, har guruhdan bitta
    for r in (a, c):
        for s in r["savdolar"]:
            birga = [q for q in r["savdolar"] if q["vaqt"] <= s["vaqt"] < q["chiqdi"] and q is not s]
            guruh = [t.BOZOR[q["nom"]][1] for q in birga]
            assert len(birga) < t.ENG_KOP and t.BOZOR[s["nom"]][1] not in guruh and len(set(guruh)) == len(guruh)
        assert all(s["chiqdi"].dayofweek < 5 for s in r["savdolar"]), "dam olish kuniga qolmaydi"
    # 5. Stop: 1% atrofida zarar (xarajat ustiga qo'shiladi)
    xar = t.SPRED[0] * (1 + t.SIRPANISH) / 2
    s = qolda([(100, 100.5, 97, 98)])["savdolar"][0]
    assert s["sabab"] == "stop" and abs(s["chiqishlar"][0]["narx"] - (100 + xar - 2)) < 1e-9
    assert -0.0135 < s["foyda"] < -0.01
    # 6. TP1 da yarmi, stop kirishga suriladi, keyin TP2
    s = qolda([(100, 102.5, 99.5, 102.4), (102.4, 106, 102, 105.8)])["savdolar"][0]
    assert [q["sabab"] for q in s["chiqishlar"]] == ["tp1", "tp2"] and 0.013 < s["foyda"] < 0.0175
    s = qolda([(100, 102.5, 99.5, 102.4), (102.4, 102.5, 99, 99.5)])["savdolar"][0]
    assert [q["sabab"] for q in s["chiqishlar"]] == ["tp1", "nol"] and 0 < s["foyda"] < 0.005
    # 7. Bitta shamda ikkalasi ham tegsa: stop
    assert qolda([(100, 103, 97, 101)])["savdolar"][0]["sabab"] == "stop"
    # 8. Sell va USDJPY dollarda: 2 iyena stop ham 1% atrofida
    s = qolda([(100, 101, 97.5, 98), (98, 98.5, 94, 95)], yon=-1)["savdolar"][0]
    assert s["sabab"] == "tp2" and s["foyda"] > 0.01
    s = qolda([(100, 100.5, 97, 98)], nom="USDJPY")["savdolar"][0]
    assert -0.0112 < s["foyda"] < -0.01
    # 9. Yangilik oldidan kirilmaydi
    J9 = t.jadval(x)
    hammasi = [v for v in J9["vaqt"]]
    assert not t.yurgiz(J9, "E", "2025-02-01", "2026-01-01", voqealar=hammasi)["savdolar"]
    # 10. Kalendar
    v = t.voqealar()
    assert len(v) > 90 and (pd.Timestamp("2027-01-08 13:30", tz="UTC"), "nfp") in v and (pd.Timestamp("2027-06-09 18:00", tz="UTC"), "fomc") in v
    assert all(q.dayofweek < 5 for q, _ in v)
    print("hammasi o'tdi")


if __name__ == "__main__":
    main()
