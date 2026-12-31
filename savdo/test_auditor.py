"""Ataylab xato kiritib, auditor uni topishini tekshiradi. Asl fayllarga tegmaydi. Oldin kunlik.py ishlagan bo'lishi kerak."""
import json
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BU = Path(__file__).parent
OTMISH = ('DEMO_BOSH = "2027-01-04"', 'DEMO_BOSH = "2019-01-02"')
ERTA = ('DEMO_BOSH = "2027-01-04"', 'DEMO_BOSH = "2012-01-03"')


def almashtir(p, a, b):
    t = p.read_text()
    assert a in t, a
    p.write_text(t.replace(a, b, 1))


def narx_buz(d):
    p = d / "narx" / "GLD.json"
    j = json.loads(p.read_text())
    q = j["chart"]["result"][0]
    i = next(i for i, s in enumerate(q["timestamp"]) if s >= 1798588800)  # 2026-12-30
    q["indicators"]["quote"][0]["close"][i] *= 1.05
    p.write_text(json.dumps(j))


# (nom, muhrdan oldingi o'zgarish, muhrdan keyingi buzish, kutilgan holat, kutilgan so'z)
HOLLAR = [
    ("toza", [], None, "faol", "xato topilmadi"),
    ("demo yurgan, toza", [OTMISH], None, "faol", "mos (farq"),
    ("to'xtatish ishlagan demo, toza", [OTMISH, ("TOXTATISH = 0.15", "TOXTATISH = 0.05")], None, "faol", "mos (farq"),
    ("dvigatel xarajatni unutgan", [OTMISH], lambda d: almashtir(d / "dvigatel.py", "XARAJAT = 0.0005", "XARAJAT = 0.0"), "xato", "Demo hisoblar"),
    ("dvigatel kelajakka qaragan", [OTMISH], lambda d: almashtir(d / "dvigatel.py", "    k, r = kuch(c)[b].to_numpy()", "    k, r = kuch(c)[b].shift(-20).ffill().to_numpy()"), "xato", "Demo hisoblar"),
    ("ishonch demosi 2012 dan, toza", [ERTA], None, "faol", "mos (farq"),
    ("ishonch usuli xarajatni unutgan", [ERTA], lambda d: almashtir(d / "xm.py", "XARAJAT, SVOP = 0.0005", "XARAJAT, SVOP = 0.0"), "xato", "Demo hisoblar"),
    ("model kelajakdan o'rgangan", [], lambda d: almashtir(d / "ishonch.py", "(tugadi < np.searchsorted(yil, y))", "(tugadi < 10**6)"), "xato", "Ishonch foizi"),
    ("kirish chegarasi o'zgartirilgan", [], lambda d: almashtir(d / "ishonch.py", "CHEGARA, MUDDAT, BOSH_YIL = 0.50", "CHEGARA, MUDDAT, BOSH_YIL = 0.56"), "xato", "Kunlik signal"),
    ("Buy va Sell almashib ketgan", [], lambda d: almashtir(d / "kunlik.py", '"Buy" if (y > 0) !=', '"Buy" if (y > 0) =='), "xato", "Ishonch foizi"),
    ("natija bo'yab ko'rsatilgan", [], lambda d: almashtir(d / "natija.json", '"xulosa": "o\'tmadi"', '"xulosa": "o\'tdi"'), "xato", "Qoidalar muhri"),
    ("qoida yumshatilgan", [], lambda d: almashtir(d / "QOIDALAR.md", "90%", "50%"), "xato", "Qoidalar muhri"),
    ("to'xtatish chegarasi olib tashlangan", [], lambda d: almashtir(d / "kunlik.py", "TOXTATISH = 0.15", "TOXTATISH = 0.9"), "xato", "Qoidalar muhri"),
    ("narx tarixi o'zgargan", [], narx_buz, "ogoh", "Narx tarixi"),
    ("muhr yo'qolgan", [], lambda d: (d / "muhr.json").unlink(), "xato", "Tekshiruv bajarilmadi"),
]


def sina(hol):
    nom, oldin, buzish, holat, soz = hol
    with tempfile.TemporaryDirectory() as x:
        d = Path(x) / "s"
        shutil.copytree(BU, d, ignore=shutil.ignore_patterns("__pycache__"))
        for a, b in oldin:
            almashtir(d / "kunlik.py", a, b)
        if oldin:
            subprocess.run([sys.executable, "auditor.py", "muhrla"], cwd=d, check=True, capture_output=True)
        if buzish:
            buzish(d)
        r = subprocess.run([sys.executable, "kunlik.py", "--yuklamasdan"], cwd=d, capture_output=True, text=True)
        h = json.loads((d / "holat.json").read_text()) if r.returncode == 0 else None
        a = h["agentlar"]["Auditor"] if h else {"holat": "yiqildi", "qisqa": r.stderr[-300:], "tafsilot": []}
        ok = a["holat"] == holat and soz in (a["qisqa"] if holat == "xato" else a["qisqa"] + " | ".join(a["tafsilot"]))
        if holat == "xato":
            ok = ok and h and h["agentlar"]["Direktor"]["holat"] == "xato"
        if "to'xtatish ishlagan" in nom:
            ok = ok and any(x["toxtagan"] for x in h["hisob"])
        return ok, nom, a


with ThreadPoolExecutor(4) as ex:
    natija = list(ex.map(sina, HOLLAR))
for ok, nom, a in natija:
    print("OK  " if ok else "XATO", f"{nom:38}", a["holat"], "|", a["qisqa"], "" if ok else a["tafsilot"])
sys.exit(not all(x[0] for x in natija))
