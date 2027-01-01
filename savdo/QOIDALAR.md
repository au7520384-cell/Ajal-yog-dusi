# Sinov qoidalari

Bu fayl natija ko'rilishidan **oldin** yozilgan va saqlangan. Natijadan keyin qoida o'zgarsa, u yangi urinish deb sanaladi.

## Bozorlar (kripto yo'q)
GLD oltin, SLV kumush, USO neft, FXE yevro, FXB funt, FXY iyena, SPY va QQQ AQSh aksiyalari, TLT obligatsiya.
Bo'sh pul BIL (qisqa AQSh obligatsiyasi) da turadi. Bular AQSh fondlari, spot narx yoki valyuta juftligining o'zi emas.

## Umumiy qoidalar
- Kuch = 3, 6 va 12 oylik (63, 126, 252 savdo kuni) daromadning o'rtachasi, dividend bilan.
- Bozorga kirish sharti: kuchi BIL nikidan yuqori **va** narxi 200 kunlik o'rtachadan baland. Aks holda o'sha ulush pulda turadi.
- Qaror oyning oxirgi savdo kuni yopilganda olinadi, savdo **keyingi kun ochilishida** bo'ladi.
- Xarajat: har olish va har sotishda 0,05%. Qarz (leverage) yo'q, pastga o'ynash (short) yo'q.

## To'rtta variant
- **A** eng kuchli 2 ta bozor, 50% dan.
- **B** eng kuchli 1 ta bozor, 100% (maksimal foyda g'oyasi).
- **C** A bilan bir xil, lekin tebranish yiliga 10% dan oshsa hajm kamayadi (oxirgi 60 kun bo'yicha).
- **D** 9 bozorning hammasi teng ulushda, har biri faqat kirish sharti bajarilganda.

## Davrlar
- O'rganish: 2008-06-02 – 2018-12-31. Variant faqat shu davrda tanlanadi (Sharpe eng yuqori bo'lgani).
- Yopiq tekshiruv: 2019-01-01 – 2026-12-30. Tanlangan variant shu yerda bir marta baholanadi.

## O'tish sharti (yopiq tekshiruvda, xarajatdan keyin, hammasi birga)
1. Yillik daromad BIL dan yuqori.
2. Sharpe 9 bozorni teng ushlab turishdan yuqori.
3. Eng katta pasayish SPY nikidan kichik va 25% dan oshmaydi.
4. Tasodifiy tanlovdan yaxshi: xuddi shu shart bilan bozorlarni tasodifiy tanlagan 1000 ta portfelning kamida 90% idan Sharpe yuqori (D uchun qo'llanmaydi).
5. Xarajat ikki barobar oshsa ham 1 va 2 bajariladi.

## 1-urinish natijasi
O'rganish davrida **C** tanlandi. Yopiq tekshiruvda **o'tmadi**: 2, 4 va 5-shart bajarilmadi (`natija.json`).

# 2-urinish (natijasi ko'rilishidan oldin yozilgan)
1-urinishning saboqlari: 2 ta bozorga hamma pulni qo'yish pasayishni kattalashtirdi, bitta «kir/chiq» sharti keskin. Shuning uchun:
- **E** 9 bozorning hammasi. Har biriga ulush 3, 6 va 12 oylikdan nechtasi BIL dan yuqoriligiga qarab: 0, 1/3, 2/3 yoki to'liq. Ulushlar tebranishga teskari (60 kun).
- **F** kuchi tebranishiga nisbatan eng yuqori 4 ta bozor (kirish sharti bilan), ulushlar tebranishga teskari.
- Ikkalasida ham portfel tebranishi yiliga 10% dan oshsa hajm kamayadi. Qarz va short yo'q.
- Tanlash yana faqat o'rganish davridagi Sharpe bo'yicha. O'tish shartlari o'sha 5 ta (4-shart E uchun qo'llanmaydi).
- Yopiq davr 1-urinishda ko'rilgani uchun endi to'liq «yopiq» emas. Shu sabab **6-shart** qo'shiladi: hech qachon ko'rilmagan boshqa 9 bozorda (EFA, EEM, EWJ, VNQ, IEF, LQD, DBA, DBB, FXA), 2008-06-02 – 2026-12-30, Sharpe shu bozorlarni teng ushlashdan yuqori bo'lishi kerak.
- Bu ham o'tmasa, tarixda qidirish to'xtaydi. Keyingi dalil faqat demo savdodan olinadi.

# 3-urinish: «Kunlik» usul (natijasi ko'rilishidan oldin yozilgan)
Egasining so'rovi: qaror oyda bir marta emas, **har kuni** bozor holatiga qarab; hajm (lot) hisoblanadi; sharoit bo'lmasa kirilmaydi.
2-urinishdagi «tarixda qidirish to'xtaydi» qarori saqlanadi: bu yerda bitta usul bor, bir marta sinaladi, natijaga qarab sozlanmaydi. Raqamlar (20 / 10 / 200 kun, 2 ATR, 1%) ko'pdan beri ma'lum bo'lgan odatiy qiymatlar.

- Bozorlar: GLD oltin, SLV kumush, USO neft, FXE yevro, FXB funt, FXY iyena, SPY, QQQ. TLT yo'q (XM da topilmasligi mumkin). Kripto yo'q.
- Har savdo kuni yopilganda tekshiriladi, savdo **keyingi kun ochilishida**. Buy ham, Sell ham mumkin.
- **Buy:** yopilish oldingi 20 kunning eng yuqori narxidan baland va 200 kunlik o'rtachadan baland. **Sell:** aksi.
- **Stop:** kirish narxidan 2 × ATR(20) foiz masofada, joyi o'zgarmaydi. Narx stopdan sakrab ochilsa, ochilish narxida yopiladi.
- **Chiqish:** Buy uchun yopilish oldingi 10 kunning eng past narxidan past bo'lsa, Sell uchun aksi.
- **Hajm:** stop ishlasa hisobning 1% i yo'qoladigan qilib. Bitta savdo qiymati hisobning 1,5 barobaridan oshmaydi.
- Bir vaqtda ko'pi bilan 4 ta savdo va har guruhdan bittadan: metall (oltin, kumush), neft, yevro/funt, iyena, indeks. Bir nechta nomzod bo'lsa, 63 kunlik harakati ATR ga nisbatan kattasi olinadi.
- Xarajat: har tomonga 0,05%, ochiq turgan savdoga yiliga 5% svop (Buy ga ham, Sell ga ham). XM ning aniq svopi tekshirilmagan, bu taxmin.
- Demo: $10 000, 2027-01-04 dan, cho'qqidan 15% tushsa hammasi yopiladi va to'xtaydi.

O'tish sharti (hammasi birga; davrlar 2008-06-02 – 2018-12-31 va 2019-01-01 – 2026-12-30):
1. Ikkala davrda ham yillik daromad BIL dan yuqori.
2. Ikkala davrda ham eng katta pasayish 20% dan oshmaydi.
3. Butun davrda tasodifdan yaxshi: kirish kunlari tasodifiy surilgan 1000 ta sinovning kamida 90% idan yakuniy pul ko'p.
4. Xarajat va svop ikki barobar oshsa ham ikkala davr foydada.
5. Kamida 100 ta savdo.

Natija qanday bo'lsa ham usul demoda yuradi va natija ochiq aytiladi.

## 3-urinish natijasi
**O'tmadi** (5 shartdan 1 tasi, `natija3.json`): savdolarning 30% i foydali, 2019–2026 da $10 000 dan $5 981 qoldi. Xarajatsiz ham atigi $13 326 atrofida. (Birinchi hisobda $5 970 edi: narx chegaraga aynan teng kunlar yaxlitlash tufayli har xil sanalardi, tuzatildi, xulosa o'zgarmadi.) Egasining «50/50 da kirilmaydi» talabiga to'g'ri kelmaydi, shuning uchun demoga ham, signalga ham **ulanmaydi**.

# 4-urinish: «Ishonch 65%» usuli (natijasi ko'rilishidan oldin yozilgan)
Egasining talabi: ehtimol 50/50 bo'lsa kirilmaydi, kamida 65/35 bo'lsa kiriladi, yo'qotish kichik bo'lsin.

- Bozorlar, guruhlar, ko'pi bilan 4 savdo, 1% xavf, 1,5 barobar chegara, xarajat va svop 3-urinishdagidek.
- **Savdo shakli:** keyingi kun ochilishida kirish, stop va foyda maqsadi **bir xil** masofada (2 × ATR), 20 savdo kunida ikkalasi ham bo'lmasa yopiladi. Masofa teng bo'lgani uchun 50% haqiqatan «tanga tashlash» degani. Bir kunda ikkalasiga ham tegsa, stop deb sanaladi.
- **Ehtimol:** har bozor va har tomon (Buy, Sell) uchun «savdo xarajatdan keyin foydada tugaydi» ehtimoli logistik model bilan hisoblanadi. Kirish ma'lumotlari: 200 kunlik o'rtachadan uzoqlik, 63 va 252 kunlik harakat, oxirgi 5 kunlik harakat, 20 kunlik oraliqdagi o'rni, tebranish o'zgarishi, bozor va tomonning o'zi.
- Model har yil boshida faqat o'sha kungacha **tugagan** savdolardan qayta o'rganadi. 2012 yildan boshlab har bir ehtimol model ko'rmagan kunlar uchun.
- **Kirish:** ehtimol ≥ 65%. Undan past bo'lsa kutiladi.

O'tish sharti (hammasi birga, 2012-01-03 – 2026-12-30):
1. 65% va undan yuqori deyilgan savdolar kamida 50 ta.
2. Ularning kamida 60% i haqiqatan foydada tugagan.
3. 2012–2018 da ham, 2019–2026 da ham xarajatdan keyin foydada.
4. Eng katta pasayish 15% dan oshmaydi.
5. Xarajat va svop ikki barobar oshsa ham foydada.

Bitta model, bir marta sinaladi. 65% chegarasi natijaga qarab tushirilmaydi: imkoniyat chiqmasa, tizim kutadi.

## 4-urinish natijasi
**O'tmadi** (5 shartdan 1 tasi, `natija4.json`). 2012–2026 da 65% chegarasidan 21 ta savdo o'tdi, 57% i foydali, $10 000 dan $9 917 qoldi, eng katta pasayish 4%. Oxirgi signal 2013-yil 18-oktabrda bo'lgan, undan keyin birorta ham chiqmagan (2019 dan beri eng yuqori ishonch 63%). Model 65% va undan yuqori degan kunlarda haqiqiy natija 53% bo'lgan, ya'ni aytilgan ishonch oshirib ko'rsatilgan.
Egasining talabiga («65% dan past bo'lsa kirilmaydi») mos bo'lgani va pulni asragani uchun demoda **shu usul** yuradi, chegarasi tushirilmaydi. Tarixda qidirish shu bilan tugadi.

# 5-urinish: «Cheklovsiz» usuli (natijasi ko'rilishidan oldin yozilgan)
Egasining qarori: 65% chegarasi olib tashlansin, chunki u bilan 2013 yildan beri signal chiqmagan. Shuning uchun «tarixda qidirish tugadi» qarori yana bir marta ochiladi. Model, savdo shakli, xarajat va hamma himoya 4-urinishdagidek qoladi, faqat kirish sharti o'zgaradi:

- **Kirish:** har savdo kuni eng yuqori ishonchli savdolar olinadi. Raqamli chegara yo'q, faqat ishonch 50% dan past bo'lmasligi kerak (egasining «50/50 bo'lsa kirilmaydi» talabi).
- O'zgarmaydi: ko'pi bilan 4 savdo, har guruhdan bittadan, 1% xavf, stop va maqsad 2 × ATR, 20 savdo kuni, demoda −15% to'xtatish, kripto yo'q, haqiqiy pul yopiq.

O'tish sharti (hammasi birga, 2012-01-03 – 2026-12-30):
1. Kamida 100 ta savdo.
2. Ularning kamida 55% i foydada tugagan.
3. 2012–2018 da ham, 2019–2026 da ham xarajatdan keyin foydada.
4. Eng katta pasayish 15% dan oshmaydi.
5. Xarajat va svop ikki barobar oshsa ham foydada.

4-urinishda ko'rilgan ma'lumot: model 50–65% degan kunlarda haqiqiy natija 49–53% edi, shuning uchun kutilma past. Natija qanday chiqsa ham, demoda egasining qaroriga ko'ra **shu usul** yuradi va natijasi yashirilmaydi. Bitta sinov, natijaga qarab sozlanmaydi.

## 5-urinish natijasi
**O'tmadi** (5 shartdan 1 tasi, `natija5.json`). 2012–2026 da 1 869 ta savdo, 50% i foydali, $10 000 dan $538 qoldi, eng katta pasayish 95%. 2019–2026 da alohida: 987 ta savdo, 52% i foydali, $3 004 qoldi.
Xarajat taxmini qanchalik ta'sir qilishi alohida ko'rildi (bu shart emas, tushuntirish): xarajatsiz 2012 yildan $6 759, 2019 yildan $10 848; arzon xarajatda (0,01% va yiliga 2%) $3 064 va $7 258. Ya'ni zararning katta qismi xarajatdan, lekin xarajatsiz ham ustunlik deyarli yo'q.
Yahoo dividend tuzatishini milliondan bir aniqlikda har xil yaxlitlagani uchun natija $509–538 (2012 dan) va $2 822–3 004 (2019 dan) orasida siljiydi, xulosa o'zgarmaydi.
Egasining qaroriga ko'ra demoda shu usul yuradi. Haqiqiy pul yopiq.

# 6-urinish: «Treder» usuli (natijasi ko'rilishidan oldin yozilgan)
Egasining talabi: bozor kuniga bir marta emas, 24/5 kuzatilsin; bir nechta vaqt oralig'i (M5, M15, H1, H4, D1) va indikatorlar birga qaralsin; yangiliklar hisobga olinsin; take profit qo'yilsin; shanba-yakshanba dam olinsin.

- **Bozorlar:** o'sha 8 ta (kripto yo'q), soatlik narxlar. Oltin, kumush, neft va indekslar uchun fyuchers narxi.
- **Vaqt oraliqlari:** D1 va H4 yo'nalishni, H1 kirish paytini beradi. Qaror soatlik sham yopilganda, kirish keyingi sham ochilishida.
- **Indikatorlar:** EMA 20/50, RSI 14, MACD 12/26/9, ADX 14, Bollinger 20/2, ATR 14, 24 soatlik tepa va tub.
- **Besh nomzod:** A «Qaytish» (trend ichida RSI 40 dan qaytishi), B «Yorish» (24 soatlik tepani yorish, H4 ADX ≥ 20), C «MACD» (trend tomonga kesishishi, RSI 45–70), D «Oraliq» (H4 ADX < 20 da Bollinger chetidan qaytish, RSI < 30), E «Kelishuv» (7 indikatordan kamida 6 tasi bir tomonda).
- **Chiqish:** SL = 1,5 × ATR(H4). TP1 = SL masofasi × 1, yarmi yopiladi va SL kirish narxiga suriladi. TP2 = SL masofasi × 2,5. 120 soatlik shamda tugamasa yoki juma 20:00 UTC bo'lsa yopiladi.
- **Xavf:** savdoga 1%, ko'pi bilan 4 savdo, har guruhdan bitta, hajm kapitalning 3 barobaridan oshmaydi, kunlik zarar 3% ga yetsa o'sha kuni yangi savdo yo'q.
- **Yangilik filtri:** Fed qarori, AQSh inflyatsiyasi va ish o'rinlari hisobotidan 2 soat oldin va 1 soat keyin kirilmaydi (`kalendar.json`).
- **Xarajat:** har savdoda taxminiy XM spredi (GOLD 0,45; SILVER 0,04; OILCash 0,04; EURUSD 1,8 punkt; GBPUSD 2,2; USDJPY 2,0; US500Cash 0,9; US100Cash 3,0) va uning choragi sirpanish uchun, svop yiliga 5%.

**Tanlash va sinash.** Nomzodlar 2024-11-01 – 2025-12-31 da solishtiriladi, kamida 100 savdosi borlar ichidan yakuniy puli eng ko'pi tanlanadi. Faqat o'sha bitta nomzod 2026-01-01 – 2026-12-31 da baholanadi.

O'tish sharti (hammasi birga, tanlangan nomzod uchun):
1. 2026 yilda kamida 100 ta savdo.
2. Ikkala davrda ham xarajatdan keyin foydada.
3. 2026 da foyda/zarar nisbati (PF) kamida 1,15.
4. Ikkala davrda ham eng katta pasayish 15% dan oshmaydi.
5. Xarajat ikki barobar bo'lsa ham 2026 da foydada.
6. 2026 natijasi o'sha paytlarda tasodifiy tomonga kirgan 200 ta sinovning 95% idan yaxshi.

M15 va M5 uchun tarix faqat 60–80 kun, M1 uchun 7 kun. Shuning uchun ular alohida, faqat ma'lumot uchun hisoblanadi va o'tish shartiga kirmaydi. Natijaga qarab qoidalar sozlanmaydi. Natija qanday chiqsa ham egasining talabiga ko'ra tanlangan nomzod alohida **virtual** hisobda 24/5 yuradi; haqiqiy pul faqat hamma shart bajarilsa ko'rib chiqiladi.
Yangilik sarlavhalarini o'qish tarixda sinab bo'lmaydi, shuning uchun u faqat ogohlantiradi, savdoni o'zi ochmaydi.

## 6-urinish natijasi
**O'tmadi** (6 shartdan 1 tasi, `natija6.json`). 2024-11 – 2025-12 da besh nomzodning hammasi zarar qildi; eng yaxshisi E «Kelishuv» ($10 000 dan $9 668). 2026 da u 298 ta savdo qildi, 49% i foydali, $8 735 qoldi, eng katta pasayish 29%. Tasodifiy tomonga kirish 2026 da o'rtacha $9 326 bergan, ya'ni usul tasodifdan yaxshi emas. Xarajatsiz $10 037, demak ustunlik yo'q. M15 va M5 da (oxirgi 60–80 kun) xarajat bilan o'n sinovning hammasi zararda.

# 7-urinish: «Ustoz» usullari (natijasi ko'rilishidan oldin yozilgan)
Egasining talabi: bitta agent 2022–2027 yillardagi kuchli trederlarning usullarini ishonchli manbalardan o'rgansin. Topilganlari `TREDERLAR.md` da. Aniq yozilgan beshtasi `ustoz.py` da qoidaga aylantirildi: L (Luk), N (Nill), W (Williams), R (Raschke), P (Perdices). Ular aksiya yoki boshqa bozor uchun yozilgan, kirish tafsilotlari ikkilamchi manbalardan olingan, shuning uchun bu trederlarning o'zi emas, usulining soddalashtirilgan nusxasi.

- Bozorlar, xarajat, yangilik filtri, 4 savdo, guruh va kunlik 3% chegarasi 6-urinishdagidek.
- **Xavf savdoga 0,5%** (chempionlar odatda 0,3–1% ishlatadi).
- SL kunlik harakatning 15% idan yaqin bo'lmaydi; uzoq chegarasi usulga qarab 0,5–2 kunlik harakat.
- L va R savdolari dam olish kunida ham ochiq qolishi mumkin (usulning o'zi shunday), qolganlari juma 20:00 UTC da yopiladi.

**Tanlash va sinash** 6-urinishdagidek: 2024-11-01 – 2025-12-31 da kamida 100 savdosi borlar ichidan yakuni eng yaxshisi tanlanadi va faqat u 2026 da baholanadi. Shartlar ham o'sha 6 ta, lekin 2026 ma'lumoti ikkinchi marta ishlatilgani uchun 6-shart qattiqroq: tasodifiy sinovlarning **97,5%** idan yaxshi bo'lishi kerak.

**Demoda qaysi usul yuradi:** 6- va 7-urinishda tanlangan ikki usuldan ikkala davr yakunining ko'paytmasi (0,5% xavf bilan) yuqori bo'lgani. Natija qanday chiqsa ham faqat virtual pul; haqiqiy pul hamma shart bajarilmaguncha yopiq. Bu sinovdan keyin shu tarixda yangi usul qidirilmaydi: keyingi hukm demo natijasidan chiqadi.

## 7-urinish natijasi
**O'tmadi, lekin eng yaqini** (6 shartdan 5 tasi, `natija7.json`). Tanlangan usul P «Perdices: RSI farqi»: 2024-11 – 2025-12 da 154 savdo, $10 000 dan $10 346; 2026 da 133 savdo, 55% i foydali, $10 817, eng katta pasayish 4,7%; xarajat ikki barobar bo'lsa $10 344. Tasodifiy sinovlarning 94% idan yaxshi, kerak edi 97,5%. Qolganlari tanlov davrida: Luk $7 876, Nill $7 060, Williams $9 110, Raschke faqat 17 savdo.

Qo'shimcha tekshiruvlar (shartga kirmaydi, natijadan keyin qilindi):
- Kelajakni ko'rish yo'q: tarix besh joyda kesilganda signallar o'zgarmadi. Daqiqalik tasodifiy bozorda o'rtacha foyda +0,26% ± 0,28%, ya'ni dvigatel soxta foyda yasamaydi.
- **Zaif joyi:** kirish 1 soat kechiksa 2026 da $9 897, foyda qolmaydi. 15–30 daqiqa kechikish oxirgi 58 signalda zarar qilmagan. Shuning uchun xabar 30 daqiqa amal qiladi.
- Ikki davr birga +11,9%, savdoga o'rtacha 0,08 R, t = 1,3. Bu omad bo'lishi ham mumkin. Foydaning 42% i eng yaxshi 5 ta savdodan kelgan.

**Demo:** oldindan yozilgan qoida bo'yicha P (1,119) E dan (0,920) yuqori, demoda P yuradi. Haqiqiy pul yopiq qoladi. Virtual hisob soat boshidagi narxda kiradi, xabar esa 15–20 daqiqa keyin yetadi, shuning uchun telefonda qo'lda ochilgan savdo natijasi farq qiladi.
