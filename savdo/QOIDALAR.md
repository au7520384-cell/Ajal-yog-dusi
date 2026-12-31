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
