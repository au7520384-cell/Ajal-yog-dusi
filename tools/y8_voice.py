#!/usr/bin/env python3
"""Voice chat safety, for the Y8 package only (tools/y8_page.py calls apply(); the website, the Android app and Playgama do not change).
Y8 asked, before it allows the microphone in its frame, for an age limit and for a way to mute, block and report a player (the owner, Dec 24: "Qil"):
  - nobody talks or hears a voice before the question "Are you 16 or older?" is answered with yes (asked at the first tap on 🎤 or 🔊, the answer stays in this browser);
  - the 🔊 key of every screen (match, lobby, rooms, 2 vs 2, Mafia, hockey, Ludo, chess, watching) opens the window "Voice chat": the sound of all others on / off and, for each player, mute / block / report.
    No screen gets a new key, so no layout changes. In a match against the bot the key does what it always did;
  - muting is this page's own (until it is closed); blocking and reporting is the server's (server/server.js, "VOICE SAFETY"): it works both ways and an old page cannot go round it;
  - after the match the same window is in Settings: the players talked with in the last 3 hours, and the block list.
Every replacement checks how many times its text is in the page, as in y8_page.py."""
import json

AGE = 16

KEYS = ["ttl", "q16", "why16", "yes", "no", "hear", "mute", "unmute", "block", "unblock", "rep", "help", "none", "recent", "blk", "blk0", "why",
        "insult", "sexual", "hate", "personal", "other", "sent", "ban", "err", "close", "back", "load"]
TXT = {
    "en": "Voice chat|Are you 16 or older?|Voice chat is only for players aged 16 and over. The rest of the game works without it.|Yes, 16 or older|No|Hear the other players|Mute|Unmute|Block|Unblock|Report|"
          "Mute: only you stop hearing the player. Block: you two never hear each other. Report: we check the player, and you two never hear each other.|Nobody to talk with here yet.|Recently talked with|Blocked players|You have not blocked anybody.|Why do you report {0}?|"
          "Insults, swearing|Sexual talk|Hate or threats|Asks for personal details|Something else|Thank you, your report was sent. You will not hear {0} any more.|Several players reported you. Your voice chat is off until {0}.|It did not work. Check the internet and try again.|Close|Back|Loading…",
    "uz": "Ovozli suhbat|Yoshingiz 16 da yoki undan kattami?|Ovozli suhbat faqat 16 yosh va undan katta o'yinchilar uchun. O'yinning qolgan hammasi usiz ham ishlaydi.|Ha, 16 yosh yoki katta|Yo'q|Boshqa o'yinchilar ovozi|Ovozini o'chirish|Ovozini yoqish|Bloklash|Blokdan ochish|Shikoyat|"
          "Ovozini o'chirish: faqat siz uni eshitmaysiz. Bloklash: ikkingiz bir-biringizni hech qachon eshitmaysiz. Shikoyat: o'yinchini tekshiramiz va u siz uchun bloklanadi.|Bu yerda hozircha gaplashadigan odam yo'q.|Yaqinda gaplashganlar|Bloklangan o'yinchilar|Siz hech kimni bloklamagansiz.|{0} ustidan nega shikoyat qilyapsiz?|"
          "Haqorat, so'kinish|Uyatsiz gaplar|Nafrat yoki tahdid|Shaxsiy ma'lumot so'rayapti|Boshqa sabab|Rahmat, shikoyatingiz yuborildi. {0} ni endi eshitmaysiz.|Bir necha o'yinchi sizdan shikoyat qildi. Ovozli suhbatingiz {0} gacha o'chirilgan.|Bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.|Yopish|Orqaga|Yuklanmoqda…",
    "ru": "Голосовой чат|Вам уже есть 16 лет?|Голосовой чат только для игроков от 16 лет. Всё остальное в игре работает и без него.|Да, мне 16 или больше|Нет|Слышать других игроков|Заглушить|Включить звук|Блокировать|Разблокировать|Пожаловаться|"
          "Заглушить: только вы перестанете слышать игрока. Блокировать: вы больше не слышите друг друга. Пожаловаться: мы проверим игрока, и вы больше не слышите друг друга.|Здесь пока не с кем говорить.|Недавно говорили|Заблокированные игроки|Вы никого не блокировали.|Почему вы жалуетесь на {0}?|"
          "Оскорбления, мат|Непристойные разговоры|Ненависть или угрозы|Просит личные данные|Другое|Спасибо, жалоба отправлена. Вы больше не услышите {0}.|На вас пожаловались несколько игроков. Голосовой чат выключен до {0}.|Не получилось. Проверьте интернет и попробуйте ещё раз.|Закрыть|Назад|Загрузка…",
    "tr": "Sesli sohbet|16 yaşında veya daha büyük müsün?|Sesli sohbet yalnızca 16 yaş ve üzeri oyuncular içindir. Oyunun geri kalanı onsuz da çalışır.|Evet, 16 veya üzeri|Hayır|Diğer oyuncuları duy|Sessize al|Sesi aç|Engelle|Engeli kaldır|Şikayet et|"
          "Sessize al: oyuncuyu yalnızca sen duymazsın. Engelle: birbirinizi bir daha duymazsınız. Şikayet et: oyuncuyu inceleriz ve birbirinizi bir daha duymazsınız.|Burada henüz konuşacak kimse yok.|Son konuştukların|Engellenen oyuncular|Kimseyi engellemedin.|{0} için şikayet nedenin ne?|"
          "Hakaret, küfür|Cinsel içerikli konuşma|Nefret veya tehdit|Kişisel bilgi istiyor|Başka bir şey|Teşekkürler, şikayetin gönderildi. {0} adlı oyuncuyu artık duymayacaksın.|Birkaç oyuncu seni şikayet etti. Sesli sohbetin şu zamana kadar kapalı: {0}.|Olmadı. İnterneti kontrol edip tekrar dene.|Kapat|Geri|Yükleniyor…",
    "es": "Chat de voz|¿Tienes 16 años o más?|El chat de voz es solo para jugadores de 16 años o más. El resto del juego funciona sin él.|Sí, 16 o más|No|Oír a los demás jugadores|Silenciar|Activar sonido|Bloquear|Desbloquear|Denunciar|"
          "Silenciar: solo tú dejas de oír al jugador. Bloquear: no volvéis a oíros. Denunciar: revisamos al jugador y no volvéis a oíros.|Aquí todavía no hay nadie con quien hablar.|Hablaste hace poco con|Jugadores bloqueados|No has bloqueado a nadie.|¿Por qué denuncias a {0}?|"
          "Insultos, palabrotas|Conversación sexual|Odio o amenazas|Pide datos personales|Otra cosa|Gracias, tu denuncia se ha enviado. Ya no oirás a {0}.|Varios jugadores te han denunciado. Tu chat de voz está desactivado hasta {0}.|No ha funcionado. Revisa internet e inténtalo de nuevo.|Cerrar|Atrás|Cargando…",
    "pt": "Chat de voz|Você tem 16 anos ou mais?|O chat de voz é só para jogadores com 16 anos ou mais. O resto do jogo funciona sem ele.|Sim, 16 ou mais|Não|Ouvir os outros jogadores|Silenciar|Ativar som|Bloquear|Desbloquear|Denunciar|"
          "Silenciar: só você deixa de ouvir o jogador. Bloquear: vocês nunca mais se ouvem. Denunciar: verificamos o jogador e vocês nunca mais se ouvem.|Ainda não há ninguém para conversar aqui.|Conversou há pouco com|Jogadores bloqueados|Você não bloqueou ninguém.|Por que você denuncia {0}?|"
          "Insultos, palavrões|Conversa sexual|Ódio ou ameaças|Pede dados pessoais|Outra coisa|Obrigado, sua denúncia foi enviada. Você não vai mais ouvir {0}.|Vários jogadores denunciaram você. Seu chat de voz está desligado até {0}.|Não deu certo. Verifique a internet e tente de novo.|Fechar|Voltar|Carregando…",
    "fr": "Chat vocal|As-tu 16 ans ou plus ?|Le chat vocal est réservé aux joueurs de 16 ans et plus. Le reste du jeu fonctionne sans lui.|Oui, 16 ans ou plus|Non|Entendre les autres joueurs|Muet|Réactiver le son|Bloquer|Débloquer|Signaler|"
          "Muet : toi seul n'entends plus le joueur. Bloquer : vous ne vous entendez plus jamais. Signaler : nous vérifions le joueur et vous ne vous entendez plus jamais.|Personne à qui parler ici pour l'instant.|Conversations récentes|Joueurs bloqués|Tu n'as bloqué personne.|Pourquoi signales-tu {0} ?|"
          "Insultes, gros mots|Propos sexuels|Haine ou menaces|Demande des infos personnelles|Autre chose|Merci, ton signalement est envoyé. Tu n'entendras plus {0}.|Plusieurs joueurs t'ont signalé. Ton chat vocal est coupé jusqu'au {0}.|Ça n'a pas marché. Vérifie internet et réessaie.|Fermer|Retour|Chargement…",
    "de": "Sprachchat|Bist du 16 oder älter?|Der Sprachchat ist nur für Spieler ab 16 Jahren. Der Rest des Spiels funktioniert ohne ihn.|Ja, 16 oder älter|Nein|Andere Spieler hören|Stumm|Ton an|Blockieren|Freigeben|Melden|"
          "Stumm: Nur du hörst den Spieler nicht mehr. Blockieren: Ihr hört euch nie wieder. Melden: Wir prüfen den Spieler, und ihr hört euch nie wieder.|Hier ist noch niemand zum Reden.|Kürzlich gesprochen mit|Blockierte Spieler|Du hast niemanden blockiert.|Warum meldest du {0}?|"
          "Beleidigungen, Schimpfwörter|Sexuelle Inhalte|Hass oder Drohungen|Fragt nach persönlichen Daten|Etwas anderes|Danke, deine Meldung wurde gesendet. Du hörst {0} nicht mehr.|Mehrere Spieler haben dich gemeldet. Dein Sprachchat ist aus bis {0}.|Das hat nicht geklappt. Prüfe das Internet und versuche es noch einmal.|Schließen|Zurück|Wird geladen…",
    "id": "Obrolan suara|Apakah kamu berusia 16 tahun atau lebih?|Obrolan suara hanya untuk pemain berusia 16 tahun ke atas. Bagian lain dari game tetap berjalan tanpanya.|Ya, 16 atau lebih|Tidak|Dengar pemain lain|Bisukan|Bunyikan|Blokir|Buka blokir|Laporkan|"
          "Bisukan: hanya kamu yang tidak mendengar pemain itu. Blokir: kalian tidak akan saling mendengar lagi. Laporkan: kami memeriksa pemain itu dan kalian tidak akan saling mendengar lagi.|Belum ada orang untuk diajak bicara di sini.|Baru saja berbicara dengan|Pemain yang diblokir|Kamu belum memblokir siapa pun.|Mengapa kamu melaporkan {0}?|"
          "Hinaan, kata kasar|Pembicaraan seksual|Kebencian atau ancaman|Meminta data pribadi|Hal lain|Terima kasih, laporanmu terkirim. Kamu tidak akan mendengar {0} lagi.|Beberapa pemain melaporkanmu. Obrolan suaramu mati sampai {0}.|Tidak berhasil. Periksa internet dan coba lagi.|Tutup|Kembali|Memuat…",
    "ar": "الدردشة الصوتية|هل عمرك 16 سنة أو أكثر؟|الدردشة الصوتية للاعبين بعمر 16 سنة فما فوق فقط. بقية اللعبة تعمل بدونها.|نعم، 16 أو أكثر|لا|سماع اللاعبين الآخرين|كتم|إلغاء الكتم|حظر|إلغاء الحظر|إبلاغ|"
          "كتم: أنت فقط لا تسمع اللاعب. حظر: لن يسمع أحدكما الآخر أبدًا. إبلاغ: نراجع اللاعب ولن يسمع أحدكما الآخر أبدًا.|لا يوجد أحد للتحدث معه هنا بعد.|تحدثت معهم مؤخرًا|اللاعبون المحظورون|لم تحظر أحدًا.|لماذا تبلّغ عن {0}؟|"
          "شتائم وألفاظ بذيئة|كلام جنسي|كراهية أو تهديد|يطلب معلومات شخصية|شيء آخر|شكرًا، تم إرسال بلاغك. لن تسمع {0} بعد الآن.|أبلغ عنك عدة لاعبين. دردشتك الصوتية متوقفة حتى {0}.|لم ينجح ذلك. تحقق من الإنترنت وحاول مرة أخرى.|إغلاق|رجوع|جارٍ التحميل…",
    "hi": "वॉइस चैट|क्या आपकी उम्र 16 साल या उससे ज़्यादा है?|वॉइस चैट सिर्फ़ 16 साल और उससे बड़े खिलाड़ियों के लिए है। बाकी गेम इसके बिना भी चलता है।|हाँ, 16 या ज़्यादा|नहीं|दूसरे खिलाड़ियों को सुनें|म्यूट|अनम्यूट|ब्लॉक|अनब्लॉक|रिपोर्ट|"
          "म्यूट: सिर्फ़ आप उस खिलाड़ी को नहीं सुनेंगे। ब्लॉक: आप दोनों एक-दूसरे को कभी नहीं सुनेंगे। रिपोर्ट: हम खिलाड़ी की जाँच करेंगे और आप दोनों एक-दूसरे को कभी नहीं सुनेंगे।|यहाँ अभी बात करने के लिए कोई नहीं है।|हाल में जिनसे बात हुई|ब्लॉक किए गए खिलाड़ी|आपने किसी को ब्लॉक नहीं किया है।|आप {0} की रिपोर्ट क्यों कर रहे हैं?|"
          "गाली-गलौज|यौन बातें|नफ़रत या धमकी|निजी जानकारी माँगता है|कुछ और|धन्यवाद, आपकी रिपोर्ट भेज दी गई। अब आप {0} को नहीं सुनेंगे।|कई खिलाड़ियों ने आपकी रिपोर्ट की है। आपकी वॉइस चैट {0} तक बंद है।|नहीं हो पाया। इंटरनेट जाँचें और फिर कोशिश करें।|बंद करें|वापस|लोड हो रहा है…",
    "ko": "음성 채팅|만 16세 이상인가요?|음성 채팅은 만 16세 이상만 사용할 수 있습니다. 나머지 게임은 음성 채팅 없이도 즐길 수 있어요.|네, 16세 이상입니다|아니요|다른 플레이어 소리 듣기|음소거|음소거 해제|차단|차단 해제|신고|"
          "음소거: 나만 그 플레이어의 소리를 듣지 않습니다. 차단: 서로의 소리를 다시는 듣지 않습니다. 신고: 저희가 확인하며, 서로의 소리를 다시는 듣지 않습니다.|아직 대화할 사람이 없습니다.|최근 대화한 플레이어|차단한 플레이어|차단한 플레이어가 없습니다.|{0} 님을 신고하는 이유는 무엇인가요?|"
          "욕설, 모욕|성적인 대화|혐오 또는 협박|개인 정보를 요구함|기타|감사합니다. 신고가 접수되었습니다. 이제 {0} 님의 소리가 들리지 않습니다.|여러 플레이어가 회원님을 신고했습니다. 음성 채팅이 {0}까지 꺼집니다.|실패했습니다. 인터넷을 확인하고 다시 시도하세요.|닫기|뒤로|불러오는 중…",
    "ja": "ボイスチャット|16歳以上ですか？|ボイスチャットは16歳以上のプレイヤーだけが使えます。ゲームのほかの部分はそのまま遊べます。|はい、16歳以上です|いいえ|ほかのプレイヤーの声を聞く|ミュート|ミュート解除|ブロック|ブロック解除|通報|"
          "ミュート：自分だけがその人の声を聞かなくなります。ブロック：お互いの声が二度と聞こえません。通報：運営が確認し、お互いの声が二度と聞こえません。|ここにはまだ話せる人がいません。|最近話したプレイヤー|ブロック中のプレイヤー|ブロックしている人はいません。|{0}さんを通報する理由は？|"
          "暴言、侮辱|性的な会話|差別や脅し|個人情報を聞いてくる|その他|ありがとうございます。通報を送信しました。{0}さんの声はもう聞こえません。|複数のプレイヤーから通報されました。{0}までボイスチャットは使えません。|できませんでした。通信を確認して、もう一度お試しください。|閉じる|戻る|読み込み中…",
    "zh": "语音聊天|你已满16岁吗？|语音聊天仅限16岁及以上的玩家使用。没有它，游戏的其他部分也能正常玩。|是，已满16岁|否|听其他玩家的声音|静音|取消静音|屏蔽|取消屏蔽|举报|"
          "静音：只有你听不到该玩家。屏蔽：你们再也听不到对方。举报：我们会核查该玩家，你们再也听不到对方。|这里还没有可以交谈的人。|最近交谈过的玩家|已屏蔽的玩家|你没有屏蔽任何人。|你为什么举报{0}？|"
          "辱骂、脏话|色情内容|仇恨或威胁|索要个人信息|其他原因|谢谢，举报已提交。你不会再听到{0}的声音。|多名玩家举报了你。你的语音聊天将关闭至{0}。|操作失败。请检查网络后重试。|关闭|返回|加载中…",
    "th": "แชทเสียง|คุณอายุ 16 ปีขึ้นไปหรือไม่?|แชทเสียงสำหรับผู้เล่นอายุ 16 ปีขึ้นไปเท่านั้น ส่วนอื่นของเกมเล่นได้ตามปกติ|ใช่ 16 ปีขึ้นไป|ไม่ใช่|ฟังเสียงผู้เล่นคนอื่น|ปิดเสียง|เปิดเสียง|บล็อก|เลิกบล็อก|รายงาน|"
          "ปิดเสียง: เฉพาะคุณที่ไม่ได้ยินผู้เล่นคนนี้ บล็อก: ทั้งสองคนจะไม่ได้ยินเสียงกันอีก รายงาน: เราจะตรวจสอบผู้เล่น และทั้งสองคนจะไม่ได้ยินเสียงกันอีก|ยังไม่มีใครให้คุยด้วยที่นี่|เพิ่งคุยด้วย|ผู้เล่นที่ถูกบล็อก|คุณยังไม่ได้บล็อกใคร|ทำไมคุณถึงรายงาน {0}?|"
          "ดูหมิ่น คำหยาบ|พูดเรื่องเพศ|เกลียดชังหรือข่มขู่|ขอข้อมูลส่วนตัว|อย่างอื่น|ขอบคุณ ส่งรายงานแล้ว คุณจะไม่ได้ยิน {0} อีก|มีผู้เล่นหลายคนรายงานคุณ แชทเสียงของคุณถูกปิดจนถึง {0}|ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง|ปิด|กลับ|กำลังโหลด…",
    "vi": "Trò chuyện thoại|Bạn từ 16 tuổi trở lên phải không?|Trò chuyện thoại chỉ dành cho người chơi từ 16 tuổi trở lên. Phần còn lại của trò chơi vẫn hoạt động bình thường.|Đúng, từ 16 tuổi|Không|Nghe người chơi khác|Tắt tiếng|Bật tiếng|Chặn|Bỏ chặn|Báo cáo|"
          "Tắt tiếng: chỉ bạn không nghe người chơi đó. Chặn: hai người không bao giờ nghe thấy nhau nữa. Báo cáo: chúng tôi kiểm tra người chơi đó, và hai người không bao giờ nghe thấy nhau nữa.|Ở đây chưa có ai để nói chuyện.|Vừa nói chuyện với|Người chơi bị chặn|Bạn chưa chặn ai.|Vì sao bạn báo cáo {0}?|"
          "Xúc phạm, chửi thề|Nói chuyện tình dục|Thù ghét hoặc đe dọa|Hỏi thông tin cá nhân|Lý do khác|Cảm ơn, báo cáo đã được gửi. Bạn sẽ không nghe {0} nữa.|Nhiều người chơi đã báo cáo bạn. Trò chuyện thoại của bạn bị tắt đến {0}.|Không thành công. Hãy kiểm tra mạng và thử lại.|Đóng|Quay lại|Đang tải…",
}

JS = r'''// ==== Y8 package only: voice chat safety (tools/y8_voice.py; the server's part: "VOICE SAFETY") ====
const Y8V_K = @@KEYS@@, Y8V_TXT = @@TXT@@;
const y8vT = (k, ...a) => a.reduce((s, v, i) => s.split("{" + i + "}").join(v), (Y8V_TXT[LANG] || Y8V_TXT.en)[Y8V_K.indexOf(k)]);
const Y8V_AGE = "b8_vage", Y8V_NO = 90 * 864e5;   // the answer: {a: 1 / 0, at}; "no" is asked again after three months
const Y8V = {age: null, mute: new Set(), ps: [], recent: [], blocked: [], seats: {}, vs: "", key: null, ban: 0, view: "", p: null, go: null, busy: 0, at: 0, last: "", err: 0};
function y8vAge() {   // "yes", "no" or "" (not asked yet): no voice, in or out, before "yes"
  if (Y8V.age === null) { Y8V.age = ""; try { const v = JSON.parse(localStorage.getItem(Y8V_AGE) || "null"); if (v && v.a === 1) Y8V.age = "yes"; else if (v && v.a === 0 && Date.now() - v.at < Y8V_NO) Y8V.age = "no"; } catch (e) {} }
  return Y8V.age;
}
function y8vGate(how, go) {   // a voice wants to start: how "" = the player tapped 🎤 (ask / say why not), anything else = by itself (silently not)
  if (Y8V.ban > Date.now()) { if (!how) y8vShow("ban"); return false; }
  const a = y8vAge(); if (a === "yes") return true;
  if (!how) { Y8V.go = go; y8vShow(a === "no" ? "no16" : "age"); }
  return false;
}
function y8vAnswer(yes) {
  Y8V.age = yes ? "yes" : "no"; try { localStorage.setItem(Y8V_AGE, JSON.stringify({a: yes ? 1 : 0, at: Date.now()})); } catch (e) {}
  const go = Y8V.go; Y8V.go = null; if (!yes) return y8vShow("no16");
  y8vHide(); if (go) go(); y8vListen();
}
function y8vKey() {   // where the player can talk with people now ("" = nowhere: against the bot, in the menus)
  try {
    const c = Cast.state().watch; if (c) return "w:" + c;
    const R = (typeof TN !== "undefined" && TN.R) || BR.R; if (typeof TN !== "undefined" && TN.R) return "r:" + R.code;
    if (game && game.net && !game.net.spec && !game.over && mode === "game") return "m:" + game.net.room;
    if (R) return "r:" + R.code; if (LB) return "l:" + LB.code;
  } catch (e) {}
  return "";
}
const y8vM = uid => !!uid && (Y8V.mute.has(String(uid)) || Y8V.blocked.some(p => p.uid === String(uid)));   // this player is not heard here
const y8vFresh = () => !Y8V.mute.size || Y8V.key === y8vKey();   // (1 vs 1 and watching: the page learns from the server who is who; until then a page that mutes somebody stays silent)
const y8vOpp = () => !y8vFresh() || y8vM(Y8V.vs), y8vSeat = s => !y8vFresh() || y8vM(Y8V.seats[s]);
function y8vApply() { for (const f of [() => Voice.y8out(), () => LobbyVoice.y8out(), () => RV.paint(), () => Cast.paint()]) try { f(); } catch (e) {} }
function y8vLoad() {   // who is here (server: GET /api/voice/room)
  if (Y8V.busy) return Y8V.busy; const key = y8vKey(); Y8V.at = Date.now();
  return Y8V.busy = Net.ensure().then(() => Net.api("/api/voice/room")).then(r => {
    Y8V.ps = r.ps || []; Y8V.recent = r.recent || []; Y8V.blocked = r.blocked || []; Y8V.ban = +r.ban || 0; Y8V.key = key; Y8V.err = 0; Y8V.seats = {}; Y8V.vs = "";
    for (const p of Y8V.ps) { if (p.vs) Y8V.vs = p.uid; if (p.seat !== undefined) Y8V.seats[p.seat] = p.uid; }
  }).catch(() => { Y8V.err = 1; }).then(() => { Y8V.busy = 0; y8vApply(); y8vDraw(); });
}
function y8vListen() {   // the voice has just been allowed (or the sound switched on): somebody who is talking already is heard from now on
  if (MicHub.spkOff() || y8vAge() !== "yes") return;
  for (const f of [() => Voice.y8listen(), () => { if (LB && !LobbyVoice.state().want) LobbyVoice.spk(); }, () => { const r = RV.state(); if (!r.want && r.peers.some(p => p.ready)) RV.start("listen"); }]) try { f(); } catch (e) {}
}
var y8vRaw = false;
function y8vSpk() {   // the 🔊 key of any screen: the window instead of the bare switch (nobody to hear: the switch, as always)
  if (y8vRaw || !y8vKey()) return false;
  if (y8vAge() !== "yes") { Y8V.go = y8vOpen; y8vShow(y8vAge() === "no" ? "no16" : "age"); } else y8vOpen();
  return true;
}
function y8vSpkSet(on) {   // the switch inside the window = what the 🔊 keys do on every other platform
  if (on === !MicHub.spkOff()) return;
  y8vRaw = true; try { document.getElementById("gSpk").onclick(); } catch (e) {} y8vRaw = false;
  try { if (LB) LobbyVoice.spk(); } catch (e) {} y8vApply(); if (on) y8vListen();
}
function y8vOpen() { y8vShow("list"); y8vLoad(); }
function y8vShow(view, p) {
  Y8V.view = view; if (p !== undefined) Y8V.p = p; Y8V.last = "";
  let o = document.getElementById("y8V");
  if (!o) {
    o = document.createElement("div"); o.id = "y8V"; o.innerHTML = '<div class="y8vb"><button type="button" class="y8vx" data-v="x" aria-label="x">✕</button><h2></h2><div class="y8vc"></div><div class="y8vf"></div></div>';
    for (const ev of ["pointerdown", "pointerup", "pointermove", "touchstart", "touchend", "mousedown", "mouseup"]) o.addEventListener(ev, e => e.stopPropagation());
    o.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("[data-v]"); if (b) { try { Snd.click(); } catch (x) {} y8vDo(b.dataset.v, b.closest("[data-uid]")); } });
    document.body.appendChild(o);
  }
  if (!o.classList.contains("on")) { o.classList.add("on"); try { input.charging = false; input.drag = null; input.power = 0; } catch (e) {} }   // (a shot that was being aimed is let go)
  y8vDraw(true);
}
function y8vHide() { Y8V.view = ""; Y8V.last = ""; const o = document.getElementById("y8V"); if (o) o.classList.remove("on"); }
function y8vFind(id) { return [Y8V.ps, Y8V.recent, Y8V.blocked].flat().find(p => p.uid === id) || (Y8V.p && Y8V.p.uid === id ? Y8V.p : null); }
function y8vDo(a, row) {
  const p = row ? y8vFind(row.dataset.uid) : Y8V.p;
  if (a === "x") { Y8V.go = null; return y8vHide(); }
  if (a === "yes" || a === "no") return y8vAnswer(a === "yes");
  if (a === "spk") { y8vSpkSet(MicHub.spkOff()); return y8vDraw(); }
  if (a === "list") { y8vShow("list"); return y8vLoad(); }
  if (a === "blocked") return y8vShow("blocked");
  if (!p) return;
  if (a === "mute") { if (Y8V.mute.has(p.uid)) Y8V.mute.delete(p.uid); else Y8V.mute.add(p.uid); y8vApply(); return y8vDraw(); }
  if (a === "rep") return y8vShow("why", p);
  if (a === "block" || a === "unblock") {
    const on = a === "block";
    return Net.api("/api/voice/block", {uid: p.uid, on: on ? 1 : 0}).then(() => {
      if (!on) { Y8V.mute.delete(p.uid); const T4 = typeof TN !== "undefined" && TN.R; if (T4 || BR.R) Net.send({t: T4 ? "tvoice" : "bvoice", k: "hello", to: p.uid, d: {m: MicHub.muted(), r: 1}}); }   // (a room says hello only once: again, so that the call comes back)
      return Y8V.busy ? Y8V.busy.then(y8vLoad) : y8vLoad();
    }).catch(y8vFail);
  }
  if (a.startsWith("w:")) {
    if (Y8V.wait) return; Y8V.wait = true;
    return Net.api("/api/voice/report", {uid: p.uid, why: a.slice(2)}).then(() => { y8vShow("sent", p); return Y8V.busy ? Y8V.busy.then(y8vLoad) : y8vLoad(); }).catch(y8vFail).then(() => { Y8V.wait = false; });
  }
}
function y8vFail() { const f = document.querySelector("#y8V .y8vf"); if (!f) return; let e = f.querySelector(".y8ve"); if (!e) { e = document.createElement("p"); e.className = "y8ve"; f.prepend(e); } e.textContent = y8vT("err"); setTimeout(() => e.remove(), 4000); }
function y8vDraw(force) {
  const o = document.getElementById("y8V"), v = Y8V.view; if (!o || !v) return;
  const key = (k, a, c, ic) => `<button type="button" class="y8vk ${c}" data-v="${a}"><i>${ic}</i><span>${esc(y8vT(k))}</span></button>`;
  const btn = (k, a, c) => `<button type="button" class="btn ${c}" data-v="${a}">${esc(y8vT(k))}</button>`;
  const who = p => `<span class="y8va">${avHTML(p.avatar, p.frame, 40)}</span><b dir="auto">${esc(p.name)}</b>`, box = (p, k) => `<div class="y8vr" data-uid="${esc(p.uid)}">${who(p)}${k}</div>`;
  const mu = p => Y8V.mute.has(p.uid), KB = p => p.b ? key("unblock", "unblock", "g", "✅") : key("block", "block", "", "🚫"), KR = key("rep", "rep", "r", "🚩");
  const name = Y8V.p ? pname(Y8V.p.name) : "";
  let h = y8vT("ttl"), c = "", f = btn("close", "x", "gray");
  if (v === "list") {
    const so = MicHub.spkOff();
    c = (y8vKey() ? `<div class="y8vr y8vs"><b>${esc(y8vT("hear"))}</b><button type="button" class="tgl ${so ? "" : "on"}" data-v="spk" role="switch" aria-checked="${!so}" aria-label="${esc(y8vT("hear"))}"></button></div>` : "")
      + (Y8V.ps.length ? Y8V.ps.map(p => box(p, (p.b ? "" : mu(p) ? key("unmute", "mute", "g", "🔇") : key("mute", "mute", "", "🔊")) + KB(p) + KR)).join("") : `<p class="y8vn">${esc(y8vT(Y8V.busy && !Y8V.key ? "load" : Y8V.err ? "err" : "none"))}</p>`)
      + (Y8V.recent.length ? `<h4>${esc(y8vT("recent"))}</h4>` + Y8V.recent.map(p => box(p, KB(p) + KR)).join("") : "")
      + (Y8V.ps.length || Y8V.recent.length ? `<p class="y8vi">${esc(y8vT("help"))}</p>` : "");
    f = `<button type="button" class="btn blue" data-v="blocked">🚫 ${esc(y8vT("blk"))} · ${Y8V.blocked.length}</button>` + f;
  } else if (v === "blocked") {
    h = y8vT("blk"); c = Y8V.blocked.length ? Y8V.blocked.map(p => box(p, KB(p))).join("") : `<p class="y8vn">${esc(y8vT("blk0"))}</p>`; f = btn("back", "list", "gray");
  } else if (v === "why") {
    h = y8vT("why", name); c = `<div class="y8vq">${["insult", "sexual", "hate", "personal", "other"].map(k => btn(k, "w:" + k, "blue")).join("")}</div>`; f = btn("back", "list", "gray");
  } else if (v === "sent") { c = `<p class="y8vt">${esc(y8vT("sent", name))}</p>`; f = btn("close", "x", "gray"); }
  else if (v === "age") { h = y8vT("q16"); c = `<p class="y8vt">${esc(y8vT("why16"))}</p>`; f = btn("yes", "yes", "green") + btn("no", "no", "gray"); }
  else if (v === "no16") c = `<p class="y8vt">${esc(y8vT("why16"))}</p>`;
  else if (v === "ban") c = `<p class="y8vt">${esc(y8vT("ban", new Date(Y8V.ban).toLocaleString(LOC(), {day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"})))}</p>`;
  const sig = h + c + f; if (!force && sig === Y8V.last) return; Y8V.last = sig;   // (nothing changed: the list does not blink and stays where it was scrolled)
  const cb = o.querySelector(".y8vc"), top = force ? 0 : cb.scrollTop; o.querySelector("h2").textContent = h; cb.innerHTML = c; cb.scrollTop = top; o.querySelector(".y8vf").innerHTML = f;
}
function y8vBan(m) {   // the server switched my voice off (several reports, or the owner)
  Y8V.ban = +m.until || 0; if (Y8V.ban <= Date.now()) return;
  for (const f of [() => Voice.hang(false), () => LobbyVoice.stop(false), () => RV.stop()]) try { f(); } catch (e) {}
  y8vShow("ban");
}
setInterval(() => {   // a new match / room: who is it now? (only when it matters: a player is muted, or the window is open)
  const open = Y8V.view === "list"; if (!open && !Y8V.mute.size) return;
  const k = y8vKey(); if ((k !== Y8V.key && (k || open) && Date.now() - Y8V.at > 900) || (open && Date.now() - Y8V.at > 3000)) y8vLoad(); else y8vApply();
}, 1000);
addEventListener("keydown", e => { if (Y8V.view && e.key === "Escape" && !y8Held) { e.stopImmediatePropagation(); e.preventDefault(); y8vDo("x"); } }, true);
'''

# (no class name may end like a unit after a digit, e.g. y8vh: the page rewrites "8vh" for the turned phone)
CSS = '''<style id="y8vcss">
#y8V{position:fixed;inset:0;z-index:99992;display:none;align-items:center;justify-content:center;background:#000b;color:#fff;touch-action:manipulation}#y8V.on{display:flex}
#y8V .y8vb{position:relative;box-sizing:border-box;display:flex;flex-direction:column;width:min(620px,calc(100% - 24px));max-height:calc(100% - 16px);padding:12px 16px 14px;border:2px solid #e2b13a;border-radius:20px;background:radial-gradient(ellipse at 50% 0,#17286a,#0a1130 60%,#050918);box-shadow:0 0 26px #ffb30055,0 14px 46px #000c;text-align:center}
#y8V h2{margin:0 44px 8px;font:800 24px/1.15 var(--fh,system-ui);color:#ffe27a;text-shadow:0 2px 6px #000;overflow-wrap:anywhere}
#y8V .y8vx{position:absolute;top:6px;right:6px;width:44px;height:44px;border:0;background:none;color:#ffe08a;font:900 22px/44px system-ui;padding:0;cursor:pointer}
#y8V .y8vc{overflow-y:auto;min-height:0;overscroll-behavior:contain}
#y8V .y8vr{display:flex;align-items:center;gap:8px;min-height:52px;margin:0 0 6px;padding:4px 6px 4px 10px;border-radius:14px;background:#0c1a45;border:1px solid #2a4690;text-align:left}
#y8V .y8vr b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 17px/1.2 system-ui,sans-serif}#y8V .y8vs b{white-space:normal}#y8V .y8vs{padding-right:12px}
#y8V .y8va{flex:none;width:48px;height:48px;display:grid;place-items:center}
#y8V .y8vk{flex:none;width:86px;height:48px;padding:2px 3px;border:1px solid #3b5bb8;border-radius:10px;background:linear-gradient(#1d3580,#122457);color:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;overflow:hidden}
#y8V .y8vk i{font:18px/20px system-ui;font-style:normal}#y8V .y8vk span{max-width:100%;font:600 11.5px/1.1 system-ui,sans-serif;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
#y8V .y8vk.r{background:linear-gradient(#7c2430,#4d1019);border-color:#c44b5c}#y8V .y8vk.g{background:linear-gradient(#1d6b3c,#0f4324);border-color:#3fae6b}
#y8V h4{margin:10px 4px 6px;text-align:left;font:700 15px/1.2 system-ui,sans-serif;color:#ffe27a}#y8V .y8vn{margin:16px 6px;font:600 16px/1.35 system-ui,sans-serif;color:#cfdcff}
#y8V .y8vi{margin:6px 4px 2px;font:13px/1.35 system-ui,sans-serif;color:#b9c8f2;text-align:left}#y8V .y8vt{margin:8px 6px 6px;font:600 18px/1.4 system-ui,sans-serif;color:#e8efff}#y8V .y8ve{flex-basis:100%;margin:0;color:#ff9d9d;font:600 14px/1.3 system-ui,sans-serif}
#y8V .y8vq{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:4px}#y8V .y8vq .btn:last-child{grid-column:1/3}#y8V .y8vq .btn{font-size:17px;padding:11px 10px;min-height:48px;white-space:normal}
#y8V .y8vf{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;padding-top:10px}#y8V .y8vf .btn{font-size:17px;padding:10px 20px;min-height:44px;white-space:normal}
@media (max-width:430px){#y8V .y8vk{width:62px}#y8V .y8vr{flex-wrap:wrap}}
</style>
'''


def texts():
    out = {}
    for l, t in TXT.items():
        a = t.split("|")
        if len(a) != len(KEYS): raise SystemExit(f"tools/y8_voice.py: {l} has {len(a)} texts, not {len(KEYS)}")
        for k, v in zip(KEYS, a):
            if not v.strip() or ("{0}" in v) != (k in ("why", "sent", "ban")): raise SystemExit(f"tools/y8_voice.py: the text {l}.{k} is empty or its name {{0}} is wrong")
            if k in ("q16", "why16", "yes") and str(AGE) not in v: raise SystemExit(f"tools/y8_voice.py: {l}.{k} does not say {AGE}")
        out[l] = a
    return out


def script():
    """the code (put next to the other Y8 code by y8_page.py)"""
    js = JS.replace("@@KEYS@@", json.dumps(KEYS)).replace("@@TXT@@", json.dumps(texts(), ensure_ascii=True))
    if "</script" in js or "@@" in js: raise SystemExit("tools/y8_voice.py: a broken piece of script")
    return js


def apply(sub):
    """the hooks in the page's four voice modules; sub(old, new, n) checks that the text is there exactly n times"""
    # -- 1 vs 1 (Voice). audioEl.muted has the portal's own mute already (y8_page.py)
    sub("audioEl.muted = MicHub.spkOff() || !!window.__B8_MUTE;", "audioEl.muted = MicHub.spkOff() || !!window.__B8_MUTE || y8vOpp();", 2)
    sub("if (audioEl) audioEl.muted = off;", "if (audioEl) audioEl.muted = off || y8vOpp();")
    sub("return {onSignal, hang, ui, state, stats, getMic: MicHub.get,", "const y8out = () => { if (audioEl) audioEl.muted = MicHub.spkOff() || !!window.__B8_MUTE || y8vOpp(); }, y8listen = () => { if (!on && remoteReady && !joining && online() && !lobbyRoom()) enable(\"listen\"); };\nreturn {y8out, y8listen, onSignal, hang, ui, state, stats, getMic: MicHub.get,")
    sub("if (on || joining) return;\nif (how === \"listen\" && MicHub.mic()) how = \"auto\";", "if (on || joining || !y8vGate(how, () => { if (online()) enable(how); })) return;\nif (how === \"listen\" && MicHub.mic()) how = \"auto\";")
    sub("if (!MicHub.spkOff()) { toast(\"🎧\", T(\"Faqat eshitish rejimi\"), T(\"Raqibni eshitasiz.", "if (!MicHub.spkOff() && y8vAge() === \"yes\") { toast(\"🎧\", T(\"Faqat eshitish rejimi\"), T(\"Raqibni eshitasiz.")
    sub("else toast(\"🎤\", T(\"Raqib mikrofonni yoqdi\")", "else if (y8vAge() !== \"no\") toast(\"🎤\", T(\"Raqib mikrofonni yoqdi\")")
    sub("spk().onclick = () => {\n", "spk().onclick = () => {\nif (y8vSpk()) return;\n")
    # -- the lobby (LobbyVoice)
    sub("els.forEach(a => { a.muted = sm();", "els.forEach(a => { a.muted = sm() || y8vM(a._uid);", 2)
    sub("p.el.srcObject = stream; p.el.muted = sm(); p.el.play()", "p.el.srcObject = stream; p.el.muted = sm() || y8vM(p.uid); p.el.play()")
    sub("return {onSignal, start, stop, sync, bind, paint, barHTML,", "return {y8out: () => els.forEach(a => { a.muted = sm() || y8vM(a._uid); }), onSignal, start, stop, sync, bind, paint, barHTML,")
    sub("if (!LB) return;\nif (starting) { if (!how) toast(", "if (!LB || !y8vGate(how, () => start(how))) return;\nif (starting) { if (!how) toast(")
    sub("if (!want && !hinted && LB && LB.players.length > 1)", "if (!want && !hinted && LB && LB.players.length > 1 && y8vAge() !== \"no\")")
    sub("$(\"lbSpk\").onclick = () => { MicHub.setSpk(", "$(\"lbSpk\").onclick = () => { if (y8vSpk()) return; MicHub.setSpk(")
    # -- the rooms (RV: 2 vs 2, checkers, chess, Mafia, hockey, Ludo)
    sub("p.el.muted = sm() || (gate && !gate.from(p.uid));", "p.el.muted = sm() || y8vM(p.uid) || (gate && !gate.from(p.uid));", 2)
    sub("a.muted = sm() || (gate && a._uid && !gate.from(a._uid));", "a.muted = sm() || y8vM(a._uid) || (gate && a._uid && !gate.from(a._uid));")
    sub("if (starting || !rvR()) return;", "if (starting || !rvR() || !y8vGate(how, () => start(how))) return;")
    sub("else if (!sm()) start(\"listen\");", "else if (!sm() && y8vAge() === \"yes\") start(\"listen\");")
    sub("else if (!hinted[p.uid]) {", "else if (y8vAge() !== \"no\" && !hinted[p.uid]) {")
    sub("if (a === \"spk\") { MicHub.setSpk(!MicHub.spkOff());", "if (a === \"spk\") { if (y8vSpk()) return; MicHub.setSpk(!MicHub.spkOff());")
    # -- watching (Cast): nothing is asked for before the answer
    sub("p = W.peers[seat] = {pc, q: [], el: null};", "p = W.peers[seat] = {pc, q: [], el: null, seat};")
    sub("p.el.srcObject = e.streams[0] || new MediaStream([e.track]); p.el.muted = sm();", "p.el.srcObject = e.streams[0] || new MediaStream([e.track]); p.el.muted = sm() || y8vSeat(p.seat);")
    sub("if (p.el) { p.el.muted = sm();", "if (p.el) { p.el.muted = sm() || y8vSeat(p.seat);")
    sub("if (p.el) p.el.muted = sm(); };", "if (p.el) p.el.muted = sm() || y8vSeat(p.seat); };")
    sub("if (W.room && window.RTCPeerConnection) {", "if (W.room && window.RTCPeerConnection && y8vAge() === \"yes\") {")
    sub("Net.on(\"cast\", m => { Cast.onSignal(m); });", "Net.on(\"cast\", m => { Cast.onSignal(m); });\nNet.on(\"vban\", y8vBan);")
