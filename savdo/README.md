# Savdo ofisi (faqat demo)

Kriptodan boshqa bozorlarni har kuni tekshiradigan 8 agent. Asosiy usul: har kuni eng yuqori ishonchli savdolar olinadi, 50% dan pasti olinmaydi. Virtual pul bilan ishlaydi, haqiqiy buyurtma yuboradigan kod yo'q.

| Fayl | Vazifasi |
|---|---|
| `QOIDALAR.md` | Natijadan oldin yozilgan qoidalar va o'tish shartlari |
| `dvigatel.py` | Narx yuklash, bozor kuchi, ulushlar, hisob, −15% to'xtatish |
| `ishonch.py` | «Cheklovsiz» usuli (oldin «Ishonch 65%»): har bozorda Buy/Sell foydada tugash ehtimoli |
| `xm.py` | Stop, maqsad, lot va hisob; XM nomlari va Contract size (taxminiy, XM ilovasida tekshirish kerak) |
| `sinov_kunlik.py`, `sinov_ishonch.py` | 3-, 4- va 5-urinish sinovi (`natija3.json`, `natija4.json`, `natija5.json`) |
| `sinov.py` | Tarixiy sinov, natijasi `natija.json` va `natija2.json` |
| `auditor.py` | Dvigatelni ishlatmasdan hammasini qayta hisoblaydi; `muhr.json` qoidalar o'zgarmaganini ko'rsatadi |
| `xabar.py` | Kunlik xulosani Telegram botga yuboradi (savdo qilmaydi); `test_xabar.py` uni soxta server bilan sinaydi |
| `kunlik.py` | Kunlik ish: 8 agent holati, demo hisoblar, `ofis/index.html` |
| `test_*.py` | Tekshiruvlar; `test_auditor.py` ataylab xato kiritib, Auditor topishini sinaydi |

```
python3 kunlik.py                      # narxni yangilab, ofis sahifasini yasaydi
python3 test_dvigatel.py narx
python3 sinov.py narx natija.json ABCD # 1-urinish
python3 sinov.py narx natija2.json EF  # 2-urinish (avval d.yukla("narx", False, d.BOSHQA))
```

Holat: beshala urinish ham sinovdan **o'tmadi**, shuning uchun haqiqiy pul yopiq. Demo 2027-01-04 dan boshlanadi. Demo davomida qoida o'zgartirilmaydi.

Kerak: Python 3, numpy, pandas va `query1.finance.yahoo.com` ga ruxsat.
