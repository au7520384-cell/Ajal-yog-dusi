# Savdo ofisi (faqat demo)

Kriptodan boshqa 8 bozorni dushanbadan jumagacha har soat tekshiradigan 11 agent. Signal (kirish, Stop Loss, TP1, TP2, hajm) Telegramga keladi. Virtual pul bilan ishlaydi, haqiqiy buyurtma yuboradigan kod yo'q.

| Fayl | Vazifasi |
|---|---|
| `QOIDALAR.md` | Natijadan oldin yozilgan qoidalar va o'tish shartlari |
| `TREDERLAR.md` | Kuchli trederlar (2022–2026), usullari, manbalari va bizdagi sinov natijasi |
| `kuzatuv.py` | 24/5 kuzatuvchi: har soat narx, hisob, yangilik sarlavhalari va Telegram xabari; lot XM Standard hisob uchun, pul miqdori `MIJOZ_PUL` |
| `treder.py`, `ustoz.py` | Soatlik dvigatel (M5–D1, indikatorlar, TP1/TP2) va trederlarning 5 usuli; `kalendar.json` Fed, CPI va NFP sanalari |
| `sinov_treder.py`, `sinov_ustoz.py` | 6- va 7-urinish sinovi (`natija6.json`, `natija7.json`) |
| `dvigatel.py` | Narx yuklash, bozor kuchi, ulushlar, hisob, −15% to'xtatish |
| `ishonch.py` | «Cheklovsiz» usuli (oldin «Ishonch 65%»): har bozorda Buy/Sell foydada tugash ehtimoli |
| `xm.py` | Stop, maqsad, lot va hisob; XM nomlari va Contract size (taxminiy, XM ilovasida tekshirish kerak) |
| `sinov_kunlik.py`, `sinov_ishonch.py` | 3-, 4- va 5-urinish sinovi (`natija3.json`, `natija4.json`, `natija5.json`) |
| `sinov.py` | Tarixiy sinov, natijasi `natija.json` va `natija2.json` |
| `auditor.py` | Dvigatelni ishlatmasdan hammasini qayta hisoblaydi; `muhr.json` qoidalar o'zgarmaganini ko'rsatadi |
| `xabar.py` | Kunlik xulosa; `--xato` bilan faqat xato bo'lsa yuboradi. `test_xabar.py` uni soxta server bilan sinaydi |
| `kunlik.py` | Kunlik ish: 11 agent holati, demo hisoblar, `ofis/index.html` |
| `test_*.py` | Tekshiruvlar; `test_auditor.py` ataylab xato kiritib, Auditor topishini sinaydi |

```
python3 kuzatuv.py --korish            # hozirgi holat, hech narsa yubormaydi
python3 kunlik.py                      # narxni yangilab, ofis sahifasini yasaydi
python3 test_dvigatel.py narx
python3 sinov.py narx natija.json ABCD # 1-urinish
python3 sinov.py narx natija2.json EF  # 2-urinish (avval d.yukla("narx", False, d.BOSHQA))
```

Holat: yettala urinish ham sinovdan **o'tmadi** (eng yaqini 7-si, 5 / 6 shart), shuning uchun haqiqiy pul yopiq. Demo 2027-01-04 dan boshlanadi. Demo davomida qoida o'zgartirilmaydi.

Kerak: Python 3, numpy, pandas va `query1.finance.yahoo.com`, `api.telegram.org` ga ruxsat.
