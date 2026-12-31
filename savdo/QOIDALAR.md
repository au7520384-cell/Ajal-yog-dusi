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
