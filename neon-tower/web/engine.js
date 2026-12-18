function readStoredJSON(raw){try{return JSON.parse(raw)}catch{if(raw&&raw.trim().startsWith('{'))return {music:true,sfx:true,vibration:true,voice:true,layout:'classic',size:'medium',zoom:1};return []}}

/* ==========================================================================
   1. GLOBAL I18N DICTIONARY & PRIVACY TEXTS
   ========================================================================== */
const localizedText = (en, uz) => currentLang === "uz" ? uz : en;
const TRANSLATIONS = {
  en: {
    fl: "FL", sc: "SC", top: "TOP", spin: "SPIN", heroes: "HEROES",
    start: "▶ START CLIMBING", record: "GLOBAL RECORD",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "GAME OVER", floor: "Floor", score: "Score",
    revive: "❤️ 🪙 500", playAgain: "🔄 PLAY AGAIN",
    jackpotUnlocked: "JACKPOT UNLOCKED!", wonReward: "YOU WON THE JACKPOT REWARD:", claim: "🎁 CLAIM & CONTINUE",
    shopTitle: "🦸 40 UNIQUE 3D HEROES", balance: "Balance", close: "✕ CLOSE",
    settings: "⚙️ SETTINGS", bgMusic: "🎵 Background Music", sfx: "🔊 Sound FX (Woow/Jump)",
    vib: "📳 Vibration", layout: "🎮 Controls Layout", btnSize: "📏 Buttons Size", lang: "🌐 Language",
    voiceLabel: "🗣️ Zone Announcements (Voice)", gameZoom: "🔍 Game Zoom", on: "ON", off: "OFF", classic: "CLASSIC", inverted: "INVERTED", small: "SMALL", medium: "MEDIUM", large: "LARGE",
    privacy: "🔒 Privacy Policy", view: "VIEW",
    wheelTitle: "🎡 LUCKY WHEEL", freeSpinReady: "Daily free spin is ready!", freeSpinBtn: "FREE SPIN (24h)",
    adSpinBtn: "🎬 WATCH AD TO SPIN", nextSpinIn: "Next free spin in:",
    leadTitle: "🏆 WORLD LEADERBOARD", noConnTitle: "NO CONNECTION", noConnDesc: "Please check your internet connection.",
    retry: "🔄 RETRY", left: "◀ LEFT", right: "RIGHT ▶", jump: "🚀 JUMP",
    active: "✓ ACTIVE", equip: "EQUIP", unlocked: "UNLOCKED", notEnough: "Not enough coins!",
    adUnavailable: "Rewarded ads are currently unavailable.", adNotLoaded: "Ad not loaded! Please check connection.", buyFor: "Buy for", youWon: "You won",
    privacyFull: `<b>PRIVACY POLICY</b><br><br>
<b>1. General:</b> Online platform and leaderboard services may process data needed to provide their features.<br><br>
<b>2. Storage:</b> Coins, high scores, and purchased heroes are saved locally on your device via LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "GOOD! ✨", comboSweet: "SWEET! 💫", comboSuper: "SUPER WOW! 🔥", comboUnbelievable: "UNBELIEVABLE! 🌟", defeated: "DEFEATED",
    goJackpotHint: "🔥 Floor {floor}... Only {remain} floors left to 🪙{prize} Jackpot!", goChampion: "👑 Max Floor Reached! You are the Champion!"
  },
  ru: {
    fl: "ЭТАЖ", sc: "СЧЁТ", top: "ТОП", spin: "СПИН", heroes: "ГЕРОИ",
    start: "▶ НАЧАТЬ ИГРУ", record: "МИРОВОЙ РЕКОРД",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "ИГРА ОКОНЧЕНА", floor: "Этаж", score: "Счёт",
    revive: "❤️ 🪙 500", playAgain: "🔄 ИГРАТЬ СНОВА",
    jackpotUnlocked: "ДЖЕКПОТ ОТКРЫТ!", wonReward: "ВЫ ВЫИГРАЛИ ДЖЕКПОТ:", claim: "🎁 ЗАБРАТЬ И ПРОДОЛЖИТЬ",
    shopTitle: "🦸 40 УНИКАЛЬНЫХ 3D ГЕРОЕВ", balance: "Баланс", close: "✕ ЗАКРЫТЬ",
    settings: "⚙️ НАСТРОЙКИ", bgMusic: "🎵 Фоновая музыка", sfx: "🔊 Звуки FX (Прыжок/Вау)",
    vib: "📳 Вибрация", layout: "🎮 Раскладка кнопок", btnSize: "📏 Размер кнопок", lang: "🌐 Язык",
    voiceLabel: "🗣️ Голосовые объявления", gameZoom: "🔍 Масштаб игры", on: "ВКЛ", off: "ВЫКЛ", classic: "КЛАССИКА", inverted: "ИНВЕРСИЯ", small: "МАЛЫЙ", medium: "СРЕДНИЙ", large: "БОЛЬШОЙ",
    privacy: "🔒 Конфиденциальность", view: "ОТКРЫТЬ",
    wheelTitle: "🎡 КОЛЕСО УДАЧИ", freeSpinReady: "Бесплатный спин готов!", freeSpinBtn: "БЕСПЛАТНЫЙ СПИН",
    adSpinBtn: "🎬 СПИН ЗА РЕКЛАМУ", nextSpinIn: "Следующий спин через:",
    leadTitle: "🏆 ТАБЛИЦА ЛИДЕРОВ", noConnTitle: "НЕТ СОЕДИНЕНИЯ", noConnDesc: "Проверьте подключение к интернету.",
    retry: "🔄 ПОВТОРИТЬ", left: "◀ ВЛЕВО", right: "ВПРАВО ▶", jump: "🚀 ПРЫЖОК",
    active: "✓ ВЫБРАН", equip: "ВЫБРАТЬ", unlocked: "ОТКРЫТ", notEnough: "Недостаточно монет!",
    adUnavailable: "Реклама с наградой сейчас недоступна.", adNotLoaded: "Реклама не загрузилась!", buyFor: "Купить за", youWon: "Вы выиграли",
    privacyFull: `<b>ПОЛИТИКА КОНФИДЕНЦИАЛЬНОСТИ</b><br><br>
<b>1. Общие положения:</b> Онлайн-сервисы платформы и рейтинга могут обрабатывать данные, необходимые для их работы.<br><br>
<b>2. Локальные данные:</b> Монеты, рекорды и открытые герои хранятся в памяти браузера LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "ХОРОШО! ✨", comboSweet: "ОТЛИЧНО! 💫", comboSuper: "СУПЕР ВАУ! 🔥", comboUnbelievable: "НЕВЕРОЯТНО! 🌟", defeated: "ПОВЕРЖЕН",
    goJackpotHint: "🔥 Этаж {floor}... Осталось {remain} этажей до джекпота 🪙{prize}!", goChampion: "👑 Достигнут максимальный этаж! Вы чемпион!"
  },
  uz: {
    fl: "QAVAT", sc: "BALL", top: "TOP", spin: "CHARX", heroes: "QAHRAMON",
    start: "▶ O'YINNI BOSHLASH", record: "DUNYO REKORDI",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "YIQILDINGIZ!", floor: "Qavat", score: "Ball",
    revive: "❤️ 🪙 500", playAgain: "🔄 QAYTADAN O'YNASH",
    jackpotUnlocked: "JEKPOT OCHILDI!", wonReward: "SIZ JEKPOTNI YUTIB OLDINGIZ:", claim: "🎁 OLISH VA DAVOM ETISH",
    shopTitle: "🦸 40 TA UNIKAL 3D QAHARMON", balance: "Balans", close: "✕ YOPISH",
    settings: "⚙️ SOZLAMALAR", bgMusic: "🎵 Orqa fon musiqasi", sfx: "🔊 Ovoz effektlari (Sakrash)",
    vib: "📳 Vibratsiya", layout: "🎮 Tugmalar joylashuvi", btnSize: "📏 Tugmalar o'lchami", lang: "🌐 Til",
    voiceLabel: "🗣️ Zona e'lonlari (ovoz)", gameZoom: "🔍 O'yin masshtabi", on: "YOQILGAN", off: "O'CHIQ", classic: "KLASSIK", inverted: "TESKARI", small: "KICHIK", medium: "O'RTA", large: "KATTA",
    privacy: "🔒 Maxfiylik siyosati", view: "KO'RISH",
    wheelTitle: "🎡 OMAD CHARXPALAGI", freeSpinReady: "Kunlik bepul aylantirish tayyor!", freeSpinBtn: "BEPUL AYLANTIRISH",
    adSpinBtn: "🎬 REKLAMA BILAN AYLANTIRISH", nextSpinIn: "Keyingi bepul aylantirish:",
    leadTitle: "🏆 DUNYO REKORDLARI", noConnTitle: "ALOQA YO'Q", noConnDesc: "Internet aloqasini tekshiring.",
    retry: "🔄 QAYTA URINISH", left: "◀ CHAP", right: "O'NG ▶", jump: "🚀 SAKRASH",
    active: "✓ FAOL", equip: "TANLASH", unlocked: "OCHILGAN", notEnough: "Tangalar yetarli emas!",
    adUnavailable: "Mukofotli reklama hozircha mavjud emas.", adNotLoaded: "Reklama yuklanmadi!", buyFor: "Sotib olasizmi", youWon: "Siz yutib oldingiz",
    privacyFull: `<b>MAXFIYLIK SIYOSATI</b><br><br>
<b>1. Umumiy:</b> Onlayn platforma va reyting xizmatlari o‘z funksiyalari uchun zarur ma’lumotlarni qayta ishlashi mumkin.<br><br>
<b>2. Xotira:</b> Yutuqlar, tangalar va qahramonlar faqat qurilma xotirasida (LocalStorage) saqlanadi.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "YAXSHI! ✨", comboSweet: "AJOYIB! 💫", comboSuper: "SUPER VOU! 🔥", comboUnbelievable: "ISHONMAYSIZ! 🌟", defeated: "MAG'LUB",
    goJackpotHint: "🔥 Qavat {floor}... Jekpotgacha (🪙{prize}) {remain} qavat qoldi!", goChampion: "👑 Maksimal qavatga yetdingiz! Siz chempionsiz!"
  },
  es: {
    fl: "PISO", sc: "PTOS", top: "TOP", spin: "GIRO", heroes: "HÉROES",
    start: "▶ EMPEZAR A SUBIR", record: "RÉCORD MUNDIAL",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "FIN DEL JUEGO", floor: "Piso", score: "Puntos",
    revive: "❤️ 🪙 500", playAgain: "🔄 JUGAR DE NUEVO",
    jackpotUnlocked: "¡JACKPOT DESBLOQUEADO!", wonReward: "GANASTE EL PREMIO DEL JACKPOT:", claim: "🎁 RECLAMAR Y CONTINUAR",
    shopTitle: "🦸 40 HÉROES 3D ÚNICOS", balance: "Saldo", close: "✕ CERRAR",
    settings: "⚙️ AJUSTES", bgMusic: "🎵 Música de fondo", sfx: "🔊 Efectos de sonido (Salto/Wow)",
    vib: "📳 Vibración", layout: "🎮 Diseño de controles", btnSize: "📏 Tamaño de botones", lang: "🌐 Idioma",
    voiceLabel: "🗣️ Anuncios de Zona (Voz)", gameZoom: "🔍 Zoom del Juego", on: "ACTIVADO", off: "DESACTIVADO", classic: "CLÁSICO", inverted: "INVERTIDO", small: "PEQUEÑO", medium: "MEDIANO", large: "GRANDE",
    privacy: "🔒 Política de privacidad", view: "VER",
    wheelTitle: "🎡 RUEDA DE LA SUERTE", freeSpinReady: "¡Giro gratis diario disponible!", freeSpinBtn: "GIRO GRATIS (24h)",
    adSpinBtn: "🎬 VER ANUNCIO PARA GIRAR", nextSpinIn: "Próximo giro gratis en:",
    leadTitle: "🏆 TABLA DE CLASIFICACIÓN MUNDIAL", noConnTitle: "SIN CONEXIÓN", noConnDesc: "Por favor, revisa tu conexión a internet.",
    retry: "🔄 REINTENTAR", left: "◀ IZQUIERDA", right: "DERECHA ▶", jump: "🚀 SALTAR",
    active: "✓ ACTIVO", equip: "EQUIPAR", unlocked: "DESBLOQUEADO", notEnough: "¡No tienes suficientes monedas!",
    adUnavailable: "Los anuncios con recompensa no están disponibles actualmente.", adNotLoaded: "¡Anuncio no cargado! Verifica tu conexión.", buyFor: "Comprar por", youWon: "Ganaste",
    privacyFull: `<b>POLÍTICA DE PRIVACIDAD</b><br><br>
<b>1. General:</b> Los servicios en línea de la plataforma y de clasificación pueden procesar los datos necesarios para sus funciones.<br><br>
<b>2. Almacenamiento:</b> Las monedas, puntuaciones y héroes comprados se guardan localmente en tu dispositivo mediante LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "¡BIEN! ✨", comboSweet: "¡DULCE! 💫", comboSuper: "¡SÚPER GUAU! 🔥", comboUnbelievable: "¡INCREÍBLE! 🌟", defeated: "DERROTADO",
    goJackpotHint: "🔥 Piso {floor}... ¡Solo quedan {remain} pisos para el Jackpot de 🪙{prize}!", goChampion: "👑 ¡Piso máximo alcanzado! ¡Eres el campeón!"
  },
  pt: {
    fl: "ANDAR", sc: "PONTOS", top: "TOP", spin: "GIRO", heroes: "HERÓIS",
    start: "▶ COMEÇAR A SUBIR", record: "RECORDE MUNDIAL",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "FIM DE JOGO", floor: "Andar", score: "Pontos",
    revive: "❤️ 🪙 500", playAgain: "🔄 JOGAR NOVAMENTE",
    jackpotUnlocked: "JACKPOT DESBLOQUEADO!", wonReward: "VOCÊ GANHOU O PRÊMIO DO JACKPOT:", claim: "🎁 RESGATAR E CONTINUAR",
    shopTitle: "🦸 40 HERÓIS 3D ÚNICOS", balance: "Saldo", close: "✕ FECHAR",
    settings: "⚙️ CONFIGURAÇÕES", bgMusic: "🎵 Música de fundo", sfx: "🔊 Efeitos sonoros (Pulo/Uau)",
    vib: "📳 Vibração", layout: "🎮 Layout dos controles", btnSize: "📏 Tamanho dos botões", lang: "🌐 Idioma",
    voiceLabel: "🗣️ Anúncios de Zona (Voz)", gameZoom: "🔍 Zoom do Jogo", on: "LIGADO", off: "DESLIGADO", classic: "CLÁSSICO", inverted: "INVERTIDO", small: "PEQUENO", medium: "MÉDIO", large: "GRANDE",
    privacy: "🔒 Política de Privacidade", view: "VER",
    wheelTitle: "🎡 RODA DA SORTE", freeSpinReady: "Giro grátis diário disponível!", freeSpinBtn: "GIRO GRÁTIS (24h)",
    adSpinBtn: "🎬 ASSISTIR ANÚNCIO PARA GIRAR", nextSpinIn: "Próximo giro grátis em:",
    leadTitle: "🏆 RANKING MUNDIAL", noConnTitle: "SEM CONEXÃO", noConnDesc: "Verifique sua conexão com a internet.",
    retry: "🔄 TENTAR NOVAMENTE", left: "◀ ESQUERDA", right: "DIREITA ▶", jump: "🚀 PULAR",
    active: "✓ ATIVO", equip: "EQUIPAR", unlocked: "DESBLOQUEADO", notEnough: "Moedas insuficientes!",
    adUnavailable: "Os anúncios com recompensa estão indisponíveis no momento.", adNotLoaded: "Anúncio não carregado! Verifique a conexão.", buyFor: "Comprar por", youWon: "Você ganhou",
    privacyFull: `<b>POLÍTICA DE PRIVACIDADE</b><br><br>
<b>1. Geral:</b> Os serviços online da plataforma e de classificação podem processar dados necessários às suas funções.<br><br>
<b>2. Armazenamento:</b> Moedas, recordes e heróis comprados são salvos localmente no seu dispositivo via LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "BOM! ✨", comboSweet: "ÓTIMO! 💫", comboSuper: "SUPER UAU! 🔥", comboUnbelievable: "INCRÍVEL! 🌟", defeated: "DERROTADO",
    goJackpotHint: "🔥 Andar {floor}... Faltam {remain} andares para o Jackpot de 🪙{prize}!", goChampion: "👑 Andar máximo alcançado! Você é o campeão!"
  },
  fr: {
    fl: "ÉTAGE", sc: "SCORE", top: "TOP", spin: "SPIN", heroes: "HÉROS",
    start: "▶ COMMENCER L'ASCENSION", record: "RECORD MONDIAL",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "GAME OVER", floor: "Étage", score: "Score",
    revive: "❤️ 🪙 500", playAgain: "🔄 REJOUER",
    jackpotUnlocked: "JACKPOT DÉBLOQUÉ!", wonReward: "VOUS AVEZ GAGNÉ LE JACKPOT:", claim: "🎁 RÉCUPÉRER ET CONTINUER",
    shopTitle: "🦸 40 HÉROS 3D UNIQUES", balance: "Solde", close: "✕ FERMER",
    settings: "⚙️ PARAMÈTRES", bgMusic: "🎵 Musique de fond", sfx: "🔊 Effets sonores (Saut/Wow)",
    vib: "📳 Vibration", layout: "🎮 Disposition des contrôles", btnSize: "📏 Taille des boutons", lang: "🌐 Langue",
    voiceLabel: "🗣️ Annonces de Zone (Voix)", gameZoom: "🔍 Zoom du Jeu", on: "ACTIVÉ", off: "DÉSACTIVÉ", classic: "CLASSIQUE", inverted: "INVERSÉ", small: "PETIT", medium: "MOYEN", large: "GRAND",
    privacy: "🔒 Politique de confidentialité", view: "VOIR",
    wheelTitle: "🎡 ROUE DE LA CHANCE", freeSpinReady: "Le tour gratuit quotidien est prêt !", freeSpinBtn: "TOUR GRATUIT (24h)",
    adSpinBtn: "🎬 REGARDER UNE PUB POUR TOURNER", nextSpinIn: "Prochain tour gratuit dans :",
    leadTitle: "🏆 CLASSEMENT MONDIAL", noConnTitle: "PAS DE CONNEXION", noConnDesc: "Veuillez vérifier votre connexion internet.",
    retry: "🔄 RÉESSAYER", left: "◀ GAUCHE", right: "DROITE ▶", jump: "🚀 SAUTER",
    active: "✓ ACTIF", equip: "ÉQUIPER", unlocked: "DÉBLOQUÉ", notEnough: "Pas assez de pièces !",
    adUnavailable: "Les publicités récompensées sont actuellement indisponibles.", adNotLoaded: "Publicité non chargée ! Vérifiez votre connexion.", buyFor: "Acheter pour", youWon: "Vous avez gagné",
    privacyFull: `<b>POLITIQUE DE CONFIDENTIALITÉ</b><br><br>
<b>1. Général :</b> Les services en ligne de la plateforme et du classement peuvent traiter les données nécessaires à leurs fonctions.<br><br>
<b>2. Stockage :</b> Les pièces, meilleurs scores et héros achetés sont enregistrés localement sur votre appareil via LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "BIEN ! ✨", comboSweet: "DOUX ! 💫", comboSuper: "SUPER OUAH ! 🔥", comboUnbelievable: "INCROYABLE ! 🌟", defeated: "VAINCU",
    goJackpotHint: "🔥 Étage {floor}... Plus que {remain} étages avant le Jackpot de 🪙{prize} !", goChampion: "👑 Étage maximum atteint ! Vous êtes le champion !"
  },
  de: {
    fl: "ETAGE", sc: "PUNKTE", top: "TOP", spin: "SPIN", heroes: "HELDEN",
    start: "▶ AUFSTIEG STARTEN", record: "WELTREKORD",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "GAME OVER", floor: "Etage", score: "Punkte",
    revive: "❤️ 🪙 500", playAgain: "🔄 NOCHMAL SPIELEN",
    jackpotUnlocked: "JACKPOT FREIGESCHALTET!", wonReward: "DU HAST DEN JACKPOT GEWONNEN:", claim: "🎁 ABHOLEN & WEITER",
    shopTitle: "🦸 40 EINZIGARTIGE 3D-HELDEN", balance: "Guthaben", close: "✕ SCHLIESSEN",
    settings: "⚙️ EINSTELLUNGEN", bgMusic: "🎵 Hintergrundmusik", sfx: "🔊 Soundeffekte (Sprung/Wow)",
    vib: "📳 Vibration", layout: "🎮 Steuerungslayout", btnSize: "📏 Tastengröße", lang: "🌐 Sprache",
    voiceLabel: "🗣️ Zonenansagen (Stimme)", gameZoom: "🔍 Spiel-Zoom", on: "AN", off: "AUS", classic: "KLASSISCH", inverted: "INVERTIERT", small: "KLEIN", medium: "MITTEL", large: "GROSS",
    privacy: "🔒 Datenschutzrichtlinie", view: "ANSEHEN",
    wheelTitle: "🎡 GLÜCKSRAD", freeSpinReady: "Tägliches Gratis-Drehen bereit!", freeSpinBtn: "GRATIS DREHEN (24h)",
    adSpinBtn: "🎬 WERBUNG ANSEHEN ZUM DREHEN", nextSpinIn: "Nächstes Gratis-Drehen in:",
    leadTitle: "🏆 WELTRANGLISTE", noConnTitle: "KEINE VERBINDUNG", noConnDesc: "Bitte überprüfe deine Internetverbindung.",
    retry: "🔄 ERNEUT VERSUCHEN", left: "◀ LINKS", right: "RECHTS ▶", jump: "🚀 SPRINGEN",
    active: "✓ AKTIV", equip: "AUSRÜSTEN", unlocked: "FREIGESCHALTET", notEnough: "Nicht genug Münzen!",
    adUnavailable: "Werbung mit Belohnung ist derzeit nicht verfügbar.", adNotLoaded: "Werbung nicht geladen! Bitte Verbindung prüfen.", buyFor: "Kaufen für", youWon: "Du hast gewonnen",
    privacyFull: `<b>DATENSCHUTZRICHTLINIE</b><br><br>
<b>1. Allgemein:</b> Online-Plattform- und Ranglistendienste können Daten verarbeiten, die für ihre Funktionen erforderlich sind.<br><br>
<b>2. Speicherung:</b> Münzen, Highscores und gekaufte Helden werden lokal auf deinem Gerät über LocalStorage gespeichert.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "GUT! ✨", comboSweet: "SÜSS! 💫", comboSuper: "SUPER WOW! 🔥", comboUnbelievable: "UNGLAUBLICH! 🌟", defeated: "BESIEGT",
    goJackpotHint: "🔥 Etage {floor}... Nur noch {remain} Etagen bis zum 🪙{prize} Jackpot!", goChampion: "👑 Maximale Etage erreicht! Du bist der Champion!"
  },
  tr: {
    fl: "KAT", sc: "SKOR", top: "TOP", spin: "ÇEVİR", heroes: "KAHRAMANLAR",
    start: "▶ TIRMANMAYA BAŞLA", record: "DÜNYA REKORU",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "OYUN BİTTİ", floor: "Kat", score: "Skor",
    revive: "❤️ 🪙 500", playAgain: "🔄 TEKRAR OYNA",
    jackpotUnlocked: "JACKPOT AÇILDI!", wonReward: "JACKPOT ÖDÜLÜNÜ KAZANDINIZ:", claim: "🎁 AL VE DEVAM ET",
    shopTitle: "🦸 40 BENZERSİZ 3D KAHRAMAN", balance: "Bakiye", close: "✕ KAPAT",
    settings: "⚙️ AYARLAR", bgMusic: "🎵 Arka plan müziği", sfx: "🔊 Ses efektleri (Zıplama/Vay)",
    vib: "📳 Titreşim", layout: "🎮 Kontrol düzeni", btnSize: "📏 Buton boyutu", lang: "🌐 Dil",
    voiceLabel: "🗣️ Bölge Duyuruları (Ses)", gameZoom: "🔍 Oyun Yakınlaştırma", on: "AÇIK", off: "KAPALI", classic: "KLASİK", inverted: "TERS", small: "KÜÇÜK", medium: "ORTA", large: "BÜYÜK",
    privacy: "🔒 Gizlilik Politikası", view: "GÖRÜNTÜLE",
    wheelTitle: "🎡 ŞANS ÇARKI", freeSpinReady: "Günlük ücretsiz çevirme hazır!", freeSpinBtn: "ÜCRETSİZ ÇEVİR (24s)",
    adSpinBtn: "🎬 ÇEVİRMEK İÇİN REKLAM İZLE", nextSpinIn: "Sonraki ücretsiz çevirme:",
    leadTitle: "🏆 DÜNYA LİDERLİK TABLOSU", noConnTitle: "BAĞLANTI YOK", noConnDesc: "Lütfen internet bağlantınızı kontrol edin.",
    retry: "🔄 TEKRAR DENE", left: "◀ SOL", right: "SAĞ ▶", jump: "🚀 ZIPLA",
    active: "✓ AKTİF", equip: "KUŞAN", unlocked: "AÇILDI", notEnough: "Yeterli para yok!",
    adUnavailable: "Ödüllü reklamlar şu anda kullanılamıyor.", adNotLoaded: "Reklam yüklenmedi! Bağlantınızı kontrol edin.", buyFor: "Satın al", youWon: "Kazandınız",
    privacyFull: `<b>GİZLİLİK POLİTİKASI</b><br><br>
<b>1. Genel:</b> Çevrimiçi platform ve sıralama hizmetleri, işlevleri için gerekli verileri işleyebilir.<br><br>
<b>2. Depolama:</b> Paralar, yüksek skorlar ve satın alınan kahramanlar cihazınızda LocalStorage aracılığıyla yerel olarak saklanır.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "İYİ! ✨", comboSweet: "HARİKA! 💫", comboSuper: "SÜPER VAY! 🔥", comboUnbelievable: "İNANILMAZ! 🌟", defeated: "YENİLDİ",
    goJackpotHint: "🔥 Kat {floor}... 🪙{prize} Jackpot'a sadece {remain} kat kaldı!", goChampion: "👑 Maksimum kata ulaşıldı! Şampiyon sizsiniz!"
  },
  ar: {
    fl: "الطابق", sc: "النقاط", top: "الأفضل", spin: "دوران", heroes: "الأبطال",
    start: "▶ ابدأ التسلق", record: "الرقم القياسي العالمي",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "انتهت اللعبة", floor: "الطابق", score: "النقاط",
    revive: "❤️ 🪙 500", playAgain: "🔄 العب مرة أخرى",
    jackpotUnlocked: "تم فتح الجائزة الكبرى!", wonReward: "لقد ربحت جائزة الجاكبوت:", claim: "🎁 احصل عليها وتابع",
    shopTitle: "🦸 40 بطلاً فريدًا ثلاثي الأبعاد", balance: "الرصيد", close: "✕ إغلاق",
    settings: "⚙️ الإعدادات", bgMusic: "🎵 الموسيقى الخلفية", sfx: "🔊 المؤثرات الصوتية (قفز/واو)",
    vib: "📳 الاهتزاز", layout: "🎮 تخطيط أزرار التحكم", btnSize: "📏 حجم الأزرار", lang: "🌐 اللغة",
    voiceLabel: "🗣️ إعلانات المنطقة (صوت)", gameZoom: "🔍 تكبير اللعبة", on: "تشغيل", off: "إيقاف", classic: "كلاسيكي", inverted: "معكوس", small: "صغير", medium: "متوسط", large: "كبير",
    privacy: "🔒 سياسة الخصوصية", view: "عرض",
    wheelTitle: "🎡 عجلة الحظ", freeSpinReady: "الدوران المجاني اليومي جاهز!", freeSpinBtn: "دوران مجاني (24 ساعة)",
    adSpinBtn: "🎬 شاهد إعلانًا للدوران", nextSpinIn: "الدوران المجاني القادم خلال:",
    leadTitle: "🏆 لوحة المتصدرين العالمية", noConnTitle: "لا يوجد اتصال", noConnDesc: "يرجى التحقق من اتصالك بالإنترنت.",
    retry: "🔄 إعادة المحاولة", left: "◀ يسار", right: "يمين ▶", jump: "🚀 قفز",
    active: "✓ نشط", equip: "تجهيز", unlocked: "تم الفتح", notEnough: "لا توجد عملات كافية!",
    adUnavailable: "إعلانات المكافآت غير متاحة حاليًا.", adNotLoaded: "لم يتم تحميل الإعلان! تحقق من الاتصال.", buyFor: "اشترِ مقابل", youWon: "لقد ربحت",
    privacyFull: `<b>سياسة الخصوصية</b><br><br>
<b>1. عام:</b> قد تعالج خدمات المنصة ولوحة النتائج عبر الإنترنت البيانات اللازمة لتقديم ميزاتها.<br><br>
<b>2. التخزين:</b> يتم حفظ العملات والنتائج والأبطال المشتراة محليًا على جهازك عبر LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "جيد! ✨", comboSweet: "رائع! 💫", comboSuper: "سوبر واو! 🔥", comboUnbelievable: "لا يصدق! 🌟", defeated: "هُزم",
    goJackpotHint: "🔥 الطابق {floor}... تبقى {remain} طابقًا فقط للجائزة الكبرى 🪙{prize}!", goChampion: "👑 تم الوصول إلى الطابق الأقصى! أنت البطل!"
  },
  zh: {
    fl: "楼层", sc: "得分", top: "排行", spin: "转盘", heroes: "英雄",
    start: "▶ 开始攀爬", record: "世界纪录",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "游戏结束", floor: "楼层", score: "得分",
    revive: "❤️ 🪙 500", playAgain: "🔄 再玩一次",
    jackpotUnlocked: "大奖已解锁！", wonReward: "你赢得了大奖：", claim: "🎁 领取并继续",
    shopTitle: "🦸 40个独特的3D英雄", balance: "余额", close: "✕ 关闭",
    settings: "⚙️ 设置", bgMusic: "🎵 背景音乐", sfx: "🔊 音效（跳跃/哇）",
    vib: "📳 震动", layout: "🎮 控制布局", btnSize: "📏 按钮大小", lang: "🌐 语言",
    voiceLabel: "🗣️ 区域语音播报", gameZoom: "🔍 游戏缩放", on: "开", off: "关", classic: "经典", inverted: "反转", small: "小", medium: "中", large: "大",
    privacy: "🔒 隐私政策", view: "查看",
    wheelTitle: "🎡 幸运转盘", freeSpinReady: "每日免费转盘已就绪！", freeSpinBtn: "免费转盘（24小时）",
    adSpinBtn: "🎬 观看广告获得转盘", nextSpinIn: "下次免费转盘：",
    leadTitle: "🏆 世界排行榜", noConnTitle: "无网络连接", noConnDesc: "请检查您的网络连接。",
    retry: "🔄 重试", left: "◀ 左", right: "右 ▶", jump: "🚀 跳跃",
    active: "✓ 已装备", equip: "装备", unlocked: "已解锁", notEnough: "金币不足！",
    adUnavailable: "奖励广告暂时不可用。", adNotLoaded: "广告未加载！请检查网络连接。", buyFor: "购买价格", youWon: "你赢得了",
    privacyFull: `<b>隐私政策</b><br><br>
<b>1. 概述：</b> 在线平台和排行榜服务可能会处理提供其功能所需的数据。<br><br>
<b>2. 存储：</b>金币、最高分和已购买的英雄通过 LocalStorage 保存在您的设备本地。<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "好！✨", comboSweet: "甜蜜！💫", comboSuper: "超级哇！🔥", comboUnbelievable: "难以置信！🌟", defeated: "被击败",
    goJackpotHint: "🔥 楼层 {floor}...距离 🪙{prize} 大奖还差 {remain} 层！", goChampion: "👑 已达到最高楼层！你是冠军！"
  },
  ja: {
    fl: "階", sc: "スコア", top: "トップ", spin: "スピン", heroes: "ヒーロー",
    start: "▶ 登り始める", record: "世界記録",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "ゲームオーバー", floor: "階", score: "スコア",
    revive: "❤️ 🪙 500", playAgain: "🔄 もう一度プレイ",
    jackpotUnlocked: "ジャックポット解除！", wonReward: "ジャックポット賞を獲得しました：", claim: "🎁 受け取って続ける",
    shopTitle: "🦸 40体のユニークな3Dヒーロー", balance: "残高", close: "✕ 閉じる",
    settings: "⚙️ 設定", bgMusic: "🎵 BGM", sfx: "🔊 効果音（ジャンプ/ワオ）",
    vib: "📳 振動", layout: "🎮 操作レイアウト", btnSize: "📏 ボタンサイズ", lang: "🌐 言語",
    voiceLabel: "🗣️ ゾーンアナウンス（音声）", gameZoom: "🔍 ゲームズーム", on: "オン", off: "オフ", classic: "クラシック", inverted: "反転", small: "小", medium: "中", large: "大",
    privacy: "🔒 プライバシーポリシー", view: "見る",
    wheelTitle: "🎡 運命のルーレット", freeSpinReady: "本日の無料スピンが利用可能です！", freeSpinBtn: "無料スピン（24時間）",
    adSpinBtn: "🎬 広告を見てスピン", nextSpinIn: "次の無料スピンまで：",
    leadTitle: "🏆 世界ランキング", noConnTitle: "接続なし", noConnDesc: "インターネット接続を確認してください。",
    retry: "🔄 再試行", left: "◀ 左", right: "右 ▶", jump: "🚀 ジャンプ",
    active: "✓ 装備中", equip: "装備する", unlocked: "解除済み", notEnough: "コインが足りません！",
    adUnavailable: "現在、リワード広告は利用できません。", adNotLoaded: "広告が読み込まれませんでした！接続を確認してください。", buyFor: "購入価格", youWon: "獲得しました",
    privacyFull: `<b>プライバシーポリシー</b><br><br>
<b>1. 概要：</b> オンラインのプラットフォームとランキングのサービスは、機能の提供に必要なデータを処理する場合があります。<br><br>
<b>2. 保存：</b>コイン、ハイスコア、購入したヒーローはLocalStorageを通じてデバイスにローカル保存されます。<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "グッド！✨", comboSweet: "スイート！💫", comboSuper: "スーパーワオ！🔥", comboUnbelievable: "信じられない！🌟", defeated: "敗北",
    goJackpotHint: "🔥 {floor}階...ジャックポット🪙{prize}まであと{remain}階！", goChampion: "👑 最高階に到達！あなたはチャンピオンです！"
  },
  ko: {
    fl: "층", sc: "점수", top: "순위", spin: "스핀", heroes: "히어로",
    start: "▶ 오르기 시작", record: "세계 기록",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "게임 오버", floor: "층", score: "점수",
    revive: "❤️ 🪙 500", playAgain: "🔄 다시 플레이",
    jackpotUnlocked: "잭팟 해제!", wonReward: "잭팟 보상을 획득했습니다:", claim: "🎁 받고 계속하기",
    shopTitle: "🦸 40명의 독특한 3D 히어로", balance: "잔액", close: "✕ 닫기",
    settings: "⚙️ 설정", bgMusic: "🎵 배경 음악", sfx: "🔊 효과음 (점프/와우)",
    vib: "📳 진동", layout: "🎮 조작 레이아웃", btnSize: "📏 버튼 크기", lang: "🌐 언어",
    voiceLabel: "🗣️ 구역 안내 (음성)", gameZoom: "🔍 게임 확대/축소", on: "켜짐", off: "꺼짐", classic: "클래식", inverted: "반전", small: "작음", medium: "보통", large: "큼",
    privacy: "🔒 개인정보 처리방침", view: "보기",
    wheelTitle: "🎡 행운의 룰렛", freeSpinReady: "오늘의 무료 스핀이 준비되었습니다!", freeSpinBtn: "무료 스핀 (24시간)",
    adSpinBtn: "🎬 광고 보고 스핀하기", nextSpinIn: "다음 무료 스핀까지:",
    leadTitle: "🏆 세계 순위표", noConnTitle: "연결 없음", noConnDesc: "인터넷 연결을 확인해 주세요.",
    retry: "🔄 재시도", left: "◀ 왼쪽", right: "오른쪽 ▶", jump: "🚀 점프",
    active: "✓ 장착됨", equip: "장착", unlocked: "잠금 해제됨", notEnough: "코인이 부족합니다!",
    adUnavailable: "현재 보상형 광고를 이용할 수 없습니다.", adNotLoaded: "광고를 불러오지 못했습니다! 연결을 확인하세요.", buyFor: "구매 가격", youWon: "획득했습니다",
    privacyFull: `<b>개인정보 처리방침</b><br><br>
<b>1. 개요:</b> 온라인 플랫폼 및 순위표 서비스는 기능 제공에 필요한 데이터를 처리할 수 있습니다.<br><br>
<b>2. 저장:</b> 코인, 최고 점수 및 구매한 히어로는 LocalStorage를 통해 기기에 로컬로 저장됩니다.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "좋아요! ✨", comboSweet: "스윗! 💫", comboSuper: "슈퍼 와우! 🔥", comboUnbelievable: "믿을 수 없어! 🌟", defeated: "패배",
    goJackpotHint: "🔥 {floor}층... 잭팟 🪙{prize}까지 {remain}층 남음!", goChampion: "👑 최고층 도달! 당신이 챔피언입니다!"
  },
  hi: {
    fl: "मंज़िल", sc: "स्कोर", top: "टॉप", spin: "स्पिन", heroes: "हीरोज़",
    start: "▶ चढ़ाई शुरू करें", record: "विश्व रिकॉर्ड",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "गेम ओवर", floor: "मंज़िल", score: "स्कोर",
    revive: "❤️ 🪙 500", playAgain: "🔄 फिर से खेलें",
    jackpotUnlocked: "जैकपॉट अनलॉक!", wonReward: "आपने जैकपॉट इनाम जीता:", claim: "🎁 प्राप्त करें और जारी रखें",
    shopTitle: "🦸 40 अनोखे 3D हीरोज़", balance: "बैलेंस", close: "✕ बंद करें",
    settings: "⚙️ सेटिंग्स", bgMusic: "🎵 पृष्ठभूमि संगीत", sfx: "🔊 ध्वनि प्रभाव (जंप/वाह)",
    vib: "📳 वाइब्रेशन", layout: "🎮 नियंत्रण लेआउट", btnSize: "📏 बटन का आकार", lang: "🌐 भाषा",
    voiceLabel: "🗣️ ज़ोन घोषणाएँ (आवाज़)", gameZoom: "🔍 गेम ज़ूम", on: "चालू", off: "बंद", classic: "क्लासिक", inverted: "उल्टा", small: "छोटा", medium: "मध्यम", large: "बड़ा",
    privacy: "🔒 गोपनीयता नीति", view: "देखें",
    wheelTitle: "🎡 लकी व्हील", freeSpinReady: "आज का मुफ्त स्पिन तैयार है!", freeSpinBtn: "मुफ्त स्पिन (24 घंटे)",
    adSpinBtn: "🎬 स्पिन के लिए विज्ञापन देखें", nextSpinIn: "अगला मुफ्त स्पिन:",
    leadTitle: "🏆 विश्व लीडरबोर्ड", noConnTitle: "कोई कनेक्शन नहीं", noConnDesc: "कृपया अपना इंटरनेट कनेक्शन जांचें।",
    retry: "🔄 पुनः प्रयास करें", left: "◀ बाएं", right: "दाएं ▶", jump: "🚀 कूदें",
    active: "✓ सक्रिय", equip: "इक्विप करें", unlocked: "अनलॉक्ड", notEnough: "पर्याप्त सिक्के नहीं हैं!",
    adUnavailable: "पुरस्कार वाले विज्ञापन अभी उपलब्ध नहीं हैं।", adNotLoaded: "विज्ञापन लोड नहीं हुआ! कनेक्शन जांचें।", buyFor: "इसके लिए खरीदें", youWon: "आपने जीता",
    privacyFull: `<b>गोपनीयता नीति</b><br><br>
<b>1. सामान्य:</b> ऑनलाइन प्लेटफ़ॉर्म और लीडरबोर्ड सेवाएँ अपनी सुविधाओं के लिए आवश्यक डेटा संसाधित कर सकती हैं।<br><br>
<b>2. संग्रहण:</b> सिक्के, हाई स्कोर और खरीदे गए हीरोज़ आपके डिवाइस पर LocalStorage के माध्यम से स्थानीय रूप से सहेजे जाते हैं।<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "बढ़िया! ✨", comboSweet: "मीठा! 💫", comboSuper: "सुपर वाह! 🔥", comboUnbelievable: "अविश्वसनीय! 🌟", defeated: "पराजित",
    goJackpotHint: "🔥 फ्लोर {floor}... 🪙{prize} जैकपॉट तक केवल {remain} फ्लोर बाकी!", goChampion: "👑 अधिकतम फ्लोर तक पहुंचे! आप चैंपियन हैं!"
  },
  id: {
    fl: "LANTAI", sc: "SKOR", top: "TOP", spin: "PUTAR", heroes: "PAHLAWAN",
    start: "▶ MULAI MENDAKI", record: "REKOR DUNIA",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "PERMAINAN BERAKHIR", floor: "Lantai", score: "Skor",
    revive: "❤️ 🪙 500", playAgain: "🔄 MAIN LAGI",
    jackpotUnlocked: "JACKPOT TERBUKA!", wonReward: "ANDA MEMENANGKAN HADIAH JACKPOT:", claim: "🎁 AMBIL & LANJUTKAN",
    shopTitle: "🦸 40 PAHLAWAN 3D UNIK", balance: "Saldo", close: "✕ TUTUP",
    settings: "⚙️ PENGATURAN", bgMusic: "🎵 Musik Latar", sfx: "🔊 Efek Suara (Lompat/Wow)",
    vib: "📳 Getaran", layout: "🎮 Tata Letak Kontrol", btnSize: "📏 Ukuran Tombol", lang: "🌐 Bahasa",
    voiceLabel: "🗣️ Pengumuman Zona (Suara)", gameZoom: "🔍 Zoom Permainan", on: "AKTIF", off: "NONAKTIF", classic: "KLASIK", inverted: "TERBALIK", small: "KECIL", medium: "SEDANG", large: "BESAR",
    privacy: "🔒 Kebijakan Privasi", view: "LIHAT",
    wheelTitle: "🎡 RODA KEBERUNTUNGAN", freeSpinReady: "Putaran gratis harian sudah siap!", freeSpinBtn: "PUTAR GRATIS (24j)",
    adSpinBtn: "🎬 TONTON IKLAN UNTUK MEMUTAR", nextSpinIn: "Putaran gratis berikutnya:",
    leadTitle: "🏆 PAPAN PERINGKAT DUNIA", noConnTitle: "TIDAK ADA KONEKSI", noConnDesc: "Silakan periksa koneksi internet Anda.",
    retry: "🔄 COBA LAGI", left: "◀ KIRI", right: "KANAN ▶", jump: "🚀 LOMPAT",
    active: "✓ AKTIF", equip: "PAKAI", unlocked: "TERBUKA", notEnough: "Koin tidak cukup!",
    adUnavailable: "Iklan berhadiah saat ini tidak tersedia.", adNotLoaded: "Iklan tidak dimuat! Periksa koneksi Anda.", buyFor: "Beli seharga", youWon: "Anda memenangkan",
    privacyFull: `<b>KEBIJAKAN PRIVASI</b><br><br>
<b>1. Umum:</b> Layanan platform dan papan peringkat online dapat memproses data yang diperlukan untuk fiturnya.<br><br>
<b>2. Penyimpanan:</b> Koin, skor tertinggi, dan pahlawan yang dibeli disimpan secara lokal di perangkat Anda melalui LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "BAGUS! ✨", comboSweet: "MANIS! 💫", comboSuper: "SUPER WOW! 🔥", comboUnbelievable: "LUAR BIASA! 🌟", defeated: "DIKALAHKAN",
    goJackpotHint: "🔥 Lantai {floor}... Hanya {remain} lantai lagi menuju Jackpot 🪙{prize}!", goChampion: "👑 Lantai maksimum tercapai! Anda adalah Juara!"
  },
  it: {
    fl: "PIANO", sc: "PUNTI", top: "TOP", spin: "GIRA", heroes: "EROI",
    start: "▶ INIZIA LA SCALATA", record: "RECORD MONDIALE",
    banner: "🏆 NEON TOWER: 40 HEROES 👑",
    gameover: "GAME OVER", floor: "Piano", score: "Punti",
    revive: "❤️ 🪙 500", playAgain: "🔄 GIOCA ANCORA",
    jackpotUnlocked: "JACKPOT SBLOCCATO!", wonReward: "HAI VINTO IL PREMIO JACKPOT:", claim: "🎁 RITIRA E CONTINUA",
    shopTitle: "🦸 40 EROI 3D UNICI", balance: "Saldo", close: "✕ CHIUDI",
    settings: "⚙️ IMPOSTAZIONI", bgMusic: "🎵 Musica di sottofondo", sfx: "🔊 Effetti sonori (Salto/Wow)",
    vib: "📳 Vibrazione", layout: "🎮 Layout dei controlli", btnSize: "📏 Dimensione pulsanti", lang: "🌐 Lingua",
    voiceLabel: "🗣️ Annunci di Zona (Voce)", gameZoom: "🔍 Zoom di Gioco", on: "ATTIVO", off: "DISATTIVO", classic: "CLASSICO", inverted: "INVERTITO", small: "PICCOLO", medium: "MEDIO", large: "GRANDE",
    privacy: "🔒 Informativa sulla privacy", view: "VISUALIZZA",
    wheelTitle: "🎡 RUOTA DELLA FORTUNA", freeSpinReady: "Il giro gratuito giornaliero è pronto!", freeSpinBtn: "GIRO GRATUITO (24h)",
    adSpinBtn: "🎬 GUARDA UN ANNUNCIO PER GIRARE", nextSpinIn: "Prossimo giro gratuito tra:",
    leadTitle: "🏆 CLASSIFICA MONDIALE", noConnTitle: "NESSUNA CONNESSIONE", noConnDesc: "Controlla la tua connessione internet.",
    retry: "🔄 RIPROVA", left: "◀ SINISTRA", right: "DESTRA ▶", jump: "🚀 SALTA",
    active: "✓ ATTIVO", equip: "EQUIPAGGIA", unlocked: "SBLOCCATO", notEnough: "Monete insufficienti!",
    adUnavailable: "Gli annunci con premio non sono attualmente disponibili.", adNotLoaded: "Annuncio non caricato! Controlla la connessione.", buyFor: "Acquista per", youWon: "Hai vinto",
    privacyFull: `<b>INFORMATIVA SULLA PRIVACY</b><br><br>
<b>1. Generale:</b> I servizi online della piattaforma e della classifica possono trattare i dati necessari per le loro funzioni.<br><br>
<b>2. Archiviazione:</b> Monete, punteggi record ed eroi acquistati vengono salvati localmente sul dispositivo tramite LocalStorage.<br><br>
<b>3. Ads &amp; SDK:</b> This game has no ads and no tracking. The online leaderboard stores only your player name and best floor.`,
    comboGood: "BENE! ✨", comboSweet: "DOLCE! 💫", comboSuper: "SUPER WOW! 🔥", comboUnbelievable: "INCREDIBILE! 🌟", defeated: "SCONFITTO",
    goJackpotHint: "🔥 Piano {floor}... Solo {remain} piani al Jackpot da 🪙{prize}!", goChampion: "👑 Piano massimo raggiunto! Sei il campione!"
  }
};

let currentLang = localStorage.getItem("it_lang") || 'en';

function applyCurrentLanguage() {
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
  
  document.getElementById("lbl-fl").innerText = t.fl;
  document.getElementById("lbl-sc").innerText = t.sc;
  document.getElementById("lbl-top").innerText = t.top;
  document.getElementById("lbl-spin").innerText = t.spin;
  document.getElementById("lbl-heroes").innerText = t.heroes;
  
  document.getElementById("lbl-main-banner").innerText = t.banner;
  document.getElementById("lbl-record").innerText = t.record;
  document.getElementById("btn-play").innerText = t.start;
  
  document.getElementById("lbl-go-title").innerText = t.gameover;
  document.getElementById("lbl-go-fl").innerText = t.floor;
  document.getElementById("lbl-go-sc").innerText = t.score;
  document.getElementById("btn-revive").innerText = t.revive;
  document.getElementById("btn-restart").innerText = t.playAgain;
  
  document.getElementById("lbl-jackpot-win-title").innerText = t.jackpotUnlocked;
  document.getElementById("lbl-jackpot-won-desc").innerText = t.wonReward;
  document.getElementById("btn-claim-jackpot").innerText = t.claim;
  
  document.getElementById("lbl-shop-header").innerText = t.shopTitle;
  document.getElementById("lbl-shop-bal").innerText = t.balance;
  document.getElementById("btn-close-shop").innerText = t.close;
  
  document.getElementById("lbl-sett-header").innerText = t.settings;
  document.getElementById("lbl-sett-music").innerText = t.bgMusic;
  document.getElementById("lbl-sett-sfx").innerText = t.sfx;
  document.getElementById("lbl-sett-vib").innerText = t.vib;
  const settVoiceLbl = document.getElementById("lbl-sett-voice"); if (settVoiceLbl) settVoiceLbl.innerText = t.voiceLabel;
  document.getElementById("lbl-sett-layout").innerText = t.layout;
  document.getElementById("lbl-sett-size").innerText = t.btnSize;
  const settZoomLbl = document.getElementById("lbl-sett-zoom"); if (settZoomLbl) settZoomLbl.innerText = t.gameZoom;
  document.getElementById("lbl-sett-lang").innerText = t.lang;
  document.getElementById("lbl-sett-privacy").innerText = t.privacy;
  document.getElementById("sett-privacy-btn").innerText = t.view;
  document.getElementById("btn-close-sett").innerText = t.close;
  document.getElementById("sett-lang-btn").innerText = currentLang.toUpperCase();
  
  document.getElementById("lbl-privacy-header").innerText = t.privacy;
  document.getElementById("privacy-text-dynamic").innerHTML = t.privacyFull || TRANSLATIONS['en'].privacyFull;
  
  document.getElementById("lbl-spin-header").innerText = t.wheelTitle;
  document.getElementById("btn-close-spin").innerText = t.close;
  
  document.getElementById("lbl-lead-header").innerText = t.leadTitle;
  document.getElementById("btn-close-lead").innerText = t.close;
  
  document.getElementById("lbl-no-conn-title").innerText = t.noConnTitle;
  document.getElementById("lbl-no-conn-desc").innerText = t.noConnDesc;
  document.getElementById("lbl-retry-btn").innerText = t.retry;
  
  applyControlsLayout();
  updateSpinUI();
  updateSettingsUI();
}

function openPrivacyModal() { document.getElementById("privacy-modal").style.display = "flex"; }
function closePrivacyModal() { document.getElementById("privacy-modal").style.display = "none"; }

function cycleLanguageSetting() {
  const supported = ["en", "ru", "uz", "es", "pt", "fr", "de", "tr", "ar", "zh", "ja", "ko", "hi", "id", "it"];
  let idx = supported.indexOf(currentLang);
  currentLang = supported[(idx + 1) % supported.length];
  localStorage.setItem("it_lang", currentLang);
  applyCurrentLanguage();
  renderShop();
}
/* ==========================================================================
   2. LANGUAGE AND PLATFORM HOOKS
   ========================================================================== */
let deathCount = 0;

function initializeLanguage() {
  if (!localStorage.getItem("it_lang")) currentLang = "en";
  applyCurrentLanguage();
}

// The platform bridge loads immediately after this engine.
function notifyGameplayStart() {}
function notifyGameplayStop() {}
// This build has no ads: the restart callback runs at once.
function showFullscreenAd(onComplete) {
  if (typeof onComplete === "function") onComplete();
}
// This build has no ads: a revive costs coins instead (see REVIVE_COST).
const REVIVE_COST = 500;
function showRewardedAd(onSuccess) {
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS.en;
  if (totalCoins < REVIVE_COST) { showMsg(t.notEnough, "🪙"); return; }
  totalCoins -= REVIVE_COST; saveGameDataNow();
  if (typeof onSuccess === "function") onSuccess();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend();
    notifyGameplayStop();
  } else {
    if (settings.music && audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (isGamePlaying && !gameOver) notifyGameplayStart();
  }
});

// Stop the page from scrolling/zooming on spacebar/arrow keys, which is otherwise a
// common source of accidental scroll during keyboard play.
window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", " "].includes(event.key)) { event.preventDefault(); }
});
window.addEventListener("wheel", (event) => event.preventDefault(), { passive: false });

document.addEventListener("backbutton", (e) => {
  e.preventDefault();
  const modals = ["privacy-modal", "shop-modal", "sett-modal", "spin-modal", "lead-modal", "gameover-modal", "jackpot-win-modal"];
  for (let m of modals) {
    const el = document.getElementById(m);
    if (el && el.style.display === "flex") {
      el.style.display = "none";
      return;
    }
  }
}, false);
// The game is playable offline; only the online leaderboard needs a connection.
function checkInternetStatus() { return true; }
window.addEventListener("online", checkInternetStatus);
window.addEventListener("offline", checkInternetStatus);

/* ==========================================================================
   3. SETTINGS & CONTROLS LAYOUT
   ========================================================================== */
let settings = readStoredJSON(localStorage.getItem("it_settings") || '{"music":true,"sfx":true,"vibration":true,"voice":true,"layout":"classic","size":"medium","zoom":1}');
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) settings = {music:true,sfx:true,vibration:true,voice:true,layout:'classic',size:'medium',zoom:1};
if (typeof settings.zoom !== "number") settings.zoom = 1;
if (settings.voice === undefined) settings.voice = true; // upgrade older saved settings that predate this option
function saveSettings() { localStorage.setItem("it_settings", JSON.stringify(settings)); updateSettingsUI(); applyControlsLayout(); }
function triggerVibrate(ms) { if (settings.vibration && navigator.vibrate) navigator.vibrate(ms); }
/* Spoken zone announcements — completely separate from the music/SFX engine
   (so it never touches those), using the browser's own built-in text-to-speech
   (no recorded voice, no external audio file, zero copyright concerns). Says
   the new zone's name plus a short hype phrase whenever a new 50-floor zone
   is reached, if the player hasn't turned it off in Settings. */
const HYPE_PHRASES = ["Zoʻr ketyapsan!", "Davom et!", "Ajoyib!", "Yangi hudud!", "Genial!", "Toʻxtama!"];
function speakZoneAnnouncement(zoneName) {
  if (!settings.voice || !window.speechSynthesis || window.__sdkAdPaused) return;
  try {
    speechSynthesis.cancel(); // don't let announcements pile up if floors are climbed fast
    const phrase = HYPE_PHRASES[Math.floor(Math.random() * HYPE_PHRASES.length)];
    const utter = new SpeechSynthesisUtterance(phrase + "! " + zoneName);
    utter.rate = 1.05; utter.pitch = 1.1; utter.volume = 0.85;
    speechSynthesis.speak(utter);
  } catch (e) { /* speech synthesis not available on this device — silently skip */ }
}
function updateSettingsUI() {
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
  const mBtn = document.getElementById("sett-music-btn"), sBtn = document.getElementById("sett-sfx-btn"), vBtn = document.getElementById("sett-vib-btn"), lBtn = document.getElementById("sett-layout-btn"), szBtn = document.getElementById("sett-size-btn"), voBtn = document.getElementById("sett-voice-btn");
  mBtn.innerText = settings.music ? t.on : t.off; mBtn.style.background = settings.music ? "#27ae60" : "#7f8c8d";
  sBtn.innerText = settings.sfx ? t.on : t.off; sBtn.style.background = settings.sfx ? "#27ae60" : "#7f8c8d";
  vBtn.innerText = settings.vibration ? t.on : t.off; vBtn.style.background = settings.vibration ? "#27ae60" : "#7f8c8d";
  if (voBtn) { voBtn.innerText = settings.voice ? t.on : t.off; voBtn.style.background = settings.voice ? "#27ae60" : "#7f8c8d"; }
  lBtn.innerText = settings.layout === "classic" ? t.classic : t.inverted;
  const sizeMap = { small: t.small, medium: t.medium, large: t.large };
  szBtn.innerText = sizeMap[settings.size] || settings.size.toUpperCase();
  applyGameZoom();
}
function toggleMusicSetting() { settings.music = !settings.music; saveSettings(); if (settings.music) { ensureAudio(); startRealBGM(); } else { stopRealBGM(); } }
function toggleSFXSetting() { settings.sfx = !settings.sfx; saveSettings(); }
function toggleVoiceSetting() { settings.voice = !settings.voice; saveSettings(); if (!settings.voice && window.speechSynthesis) speechSynthesis.cancel(); }
function toggleVibSetting() { settings.vibration = !settings.vibration; saveSettings(); }
function toggleLayoutSetting() { settings.layout = settings.layout === "classic" ? "inverted" : "classic"; saveSettings(); }
function toggleSizeSetting() {
  const sizes = ["small", "medium", "large"];
  settings.size = sizes[(sizes.indexOf(settings.size) + 1) % sizes.length];
  saveSettings();
}
// Manual game zoom — lets the player shrink/enlarge the whole game view by hand (useful when
// embedded on a page, like itch.io, where the surrounding site chrome can make the default
// size feel too big or too small). Scales the whole #game-wrap around its center, doesn't
// touch gameplay math (platform spacing, physics) at all — purely visual.
function applyGameZoom() {
  const wrap = document.getElementById("game-wrap");
  if (wrap) wrap.style.transform = `scale(${settings.zoom})`;
  const lbl = document.getElementById("sett-zoom-value");
  if (lbl) lbl.innerText = Math.round(settings.zoom * 100) + "%";
}
function adjustGameZoom(deltaPercent) {
  settings.zoom = Math.min(1.5, Math.max(0.6, Math.round((settings.zoom * 100 + deltaPercent)) / 100));
  saveSettings();
}
document.getElementById("btn-open-sett").onclick = () => { updateSettingsUI(); document.getElementById("sett-modal").style.display = "flex"; };
document.getElementById("btn-close-sett").onclick = () => { document.getElementById("sett-modal").style.display = "none"; };

function applyControlsLayout() {
  const wrap = document.getElementById("touch-controls-wrap");
  // Reset any held movement key before the buttons are torn down and rebuilt below — if this
  // runs while a button is actively pressed (e.g. the player opens Settings and changes the
  // control size/layout mid-walk), the old DOM node disappears without ever firing touchend,
  // which used to leave that key stuck "true" forever with no button left to release it.
  keys.left = false; keys.right = false;
  wrap.innerHTML = "";
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
  let btnH = settings.size === "small" ? "48px" : (settings.size === "large" ? "68px" : "58px");
  let fSize = settings.size === "small" ? "13px" : (settings.size === "large" ? "17px" : "15px");
  if (settings.layout === "classic") {
    wrap.innerHTML = `
      <div class="ctrl-btn btn-move" id="btn-left" style="height:${btnH}; font-size:${fSize};">${t.left}</div>
      <div class="ctrl-btn btn-move" id="btn-right" style="height:${btnH}; font-size:${fSize};">${t.right}</div>
      <div class="ctrl-btn btn-jump-main" id="btn-jump" style="height:${btnH}; font-size:${fSize};">${t.jump}</div>
    `;
  } else {
    wrap.innerHTML = `
      <div class="ctrl-btn btn-jump-main" id="btn-jump" style="height:${btnH}; font-size:${fSize};">${t.jump}</div>
      <div class="ctrl-btn btn-move" id="btn-left" style="height:${btnH}; font-size:${fSize};">${t.left}</div>
      <div class="ctrl-btn btn-move" id="btn-right" style="height:${btnH}; font-size:${fSize};">${t.right}</div>
    `;
  }
  setupBtn("btn-left", "left"); setupBtn("btn-right", "right");
  const jBtn = document.getElementById("btn-jump");
  jBtn.addEventListener("touchstart", handleJump); jBtn.addEventListener("mousedown", handleJump);
}

/* ==========================================================================
   REACTION BURSTS — now broadcast globally over the same Firebase Realtime
   Database the leaderboard uses. Pressing a button plays the burst locally
   AND pushes a tiny record (emoji + sound key + sender name — never audio
   data itself) that every other open game listens for and renders live,
   tagged with the sender's name. A lightweight rate limiter caps how many
   reactions one player can broadcast per minute, and a rolling per-minute
   count is kept per emoji for the little badge on each button.
   ========================================================================== */
const REACTION_KEY_BY_SOUND = { realFire: "fire", realLaugh: "laugh", realClap: "clap", realWow: "wow", realAngry: "angry" };
const reactionSessionId = Math.random().toString(36).slice(2) + Date.now().toString(36);
const RCOUNT_WINDOW_MS = 60000;
const recentReactionTimes = { fire: [], laugh: [], clap: [], wow: [], angry: [] };
let _mySentReactionTimes = []; // this player's own send timestamps, for the rate limiter
const REACTION_RATE_LIMIT_PER_MIN = 5;

function renderReactionBurst(emoji, kind, soundName, opts) {
  opts = opts || {};
  const layer = document.getElementById("reaction-fx-layer");
  if (!layer) return;
  const xFrac = 0.32 + Math.random() * 0.36; // keep bursts away from the very edges
  const leftPx = xFrac * layer.clientWidth - 17;
  const topPx = layer.clientHeight * 0.62;

  const el = document.createElement("div");
  el.className = "reaction-fx" + (kind === "rf-angry" ? " reaction-fx-angry" : "");
  el.style.left = leftPx + "px";
  el.style.top = topPx + "px";
  el.innerHTML = `<span class="rf-inner">${emoji}</span>` + (opts.senderName ? `<span class="rf-name">${opts.senderName}</span>` : "");
  layer.appendChild(el);
  el.addEventListener("animationend", () => el.remove());
  setTimeout(() => { if (el.parentNode) el.remove(); }, 1700); // safety cleanup

  if (kind === "rf-fire") {
    for (let i = 0; i < 3; i++) {
      const spark = document.createElement("div");
      spark.className = "reaction-fx";
      spark.style.left = (leftPx + (Math.random() * 34 - 17)) + "px";
      spark.style.top = (topPx + 6 + Math.random() * 10) + "px";
      spark.style.fontSize = "14px";
      spark.style.animationDuration = (0.9 + Math.random() * 0.4) + "s";
      spark.innerHTML = `<span class="rf-inner">✨</span>`;
      layer.appendChild(spark);
      spark.addEventListener("animationend", () => spark.remove());
      setTimeout(() => { if (spark.parentNode) spark.remove(); }, 1500);
    }
  }
  if (soundName === "realLaugh") playRandomLaugh();
  else if (soundName === "realFire") playRandomFire();
  else if (soundName === "realWow") playRealWow();
  else if (soundName === "realClap") playRealClap();
  else if (soundName === "realAngry") playRealAngry();
  else if (soundName) playSound(soundName);
  if (!opts.remote) triggerVibrate(kind === "rf-angry" ? 25 : 12);

  const key = REACTION_KEY_BY_SOUND[soundName];
  if (key) recordReactionTick(key);
}

function recordReactionTick(key) {
  if (!recentReactionTimes[key]) recentReactionTimes[key] = [];
  recentReactionTimes[key].push(Date.now());
  updateReactionCountBadges();
}
function updateReactionCountBadges() {
  const now = Date.now();
  Object.keys(recentReactionTimes).forEach(key => {
    const arr = recentReactionTimes[key].filter(t => now - t < RCOUNT_WINDOW_MS);
    recentReactionTimes[key] = arr;
    const badge = document.getElementById("rcount-" + key);
    if (!badge) return;
    if (arr.length > 0) { badge.textContent = arr.length > 99 ? "99+" : String(arr.length); badge.classList.add("show"); }
    else { badge.classList.remove("show"); }
  });
}
setInterval(updateReactionCountBadges, 4000);

function canSendReactionNow() {
  const now = Date.now();
  _mySentReactionTimes = _mySentReactionTimes.filter(t => now - t < 60000);
  return _mySentReactionTimes.length < REACTION_RATE_LIMIT_PER_MIN;
}

function fireReaction(emoji, kind, soundName) {
  if (!canSendReactionNow()) {
    // Soft cooldown feedback — briefly dim the button instead of silently ignoring the tap.
    const btn = document.querySelector(`.reaction-btn[data-emoji="${emoji}"]`);
    if (btn) { btn.classList.add("rbtn-cooldown"); setTimeout(() => btn.classList.remove("rbtn-cooldown"), 400); }
    return;
  }
  _mySentReactionTimes.push(Date.now());
  renderReactionBurst(emoji, kind, soundName, { remote: false });
  broadcastReaction(emoji, kind, soundName);
}

function broadcastReaction(emoji, kind, soundName) {
  if (!fbDb) return; // offline / Firebase unavailable — local burst above still played fine
  try {
    const name = (typeof getPlayerName === "function") ? getPlayerName() : "Player";
    fbDb.ref("reactions").push({
      emoji, kind, soundName, name,
      sid: reactionSessionId,
      ts: firebase.database.ServerValue.TIMESTAMP
    });
    maybeCleanupOldReactions();
  } catch (e) { /* broadcasting is best-effort; local reaction already played */ }
}

// Best-effort pruning of old broadcast records so the shared node doesn't grow forever —
// there's no server-side job available, so each client occasionally sweeps a little.
function maybeCleanupOldReactions() {
  if (!fbDb || Math.random() > 0.08) return;
  try {
    fbDb.ref("reactions").orderByChild("ts").endAt(Date.now() - 5 * 60 * 1000).limitToFirst(50).once("value", snap => {
      snap.forEach(child => { child.ref.remove(); });
    });
  } catch (e) {}
}

// Live listener — picks up every reaction pushed by any player (including other tabs of
// this same player) from the moment this page opened onward, and renders it locally.
let _reactionListenerStartedAt = Date.now();
function startReactionListener() {
  if (!fbDb) return;
  try {
    fbDb.ref("reactions").orderByChild("ts").startAt(_reactionListenerStartedAt).on("child_added", snap => {
      const data = snap.val();
      if (!data || data.sid === reactionSessionId) return; // that's our own broadcast, already shown locally
      renderReactionBurst(data.emoji, data.kind, data.soundName, { remote: true, senderName: data.name });
    });
  } catch (e) {}
}
// fbDb is set up further down this script (Firebase init); start listening once it's ready.
setTimeout(startReactionListener, 500);

/* ==========================================================================
   4. AUDIO ENGINE
   ========================================================================== */
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null, bgMusicInterval = null;
let audioNodesCreated = 0; // diagnostics: how many sound nodes have been created this session
function ensureAudio() {
  if (!audioCtx) { audioCtx = new AudioCtx(); startRelaxingBGM(); }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  decodeBGMBuffer();
  decodeAngryBuffer();
  decodeClapBuffer();
  decodeWowBuffer();
  decodeLaughBuffers();
  decodeFireBuffers();
}
let bgmBuffer = null, bgmSource = null, bgmGainNode = null, _bgmDecodeStarted = false;
function decodeBGMBuffer() {
  if (_bgmDecodeStarted || !audioCtx) return;
  _bgmDecodeStarted = true;
  try {
    audioCtx.decodeAudioData(base64ToArrayBuffer(REAL_BGM_CLIP),
      (buf) => { bgmBuffer = buf; if (settings.music) startRealBGM(); },
      () => {}); // if decoding fails, the game simply stays silent on music -- SFX are unaffected
  } catch (e) {}
}
function startRealBGM() {
  if (!audioCtx || !bgmBuffer || bgmSource) return; // not ready, or already playing
  if (!bgmGainNode) {
    bgmGainNode = audioCtx.createGain();
    bgmGainNode.gain.value = 0.5; // sits under the SFX, doesn't compete with jump/coin sounds
    bgmGainNode.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = bgmBuffer;
  src.loop = true;
  src.connect(bgmGainNode);
  try { src.start(); bgmSource = src; } catch (e) {}
}
function stopRealBGM() {
  if (bgmSource) {
    try { bgmSource.stop(); } catch (e) {}
    try { bgmSource.disconnect(); } catch (e) {}
    bgmSource = null;
  }
}
function startRelaxingBGM() {
  decodeBGMBuffer();
  if (bgmBuffer) startRealBGM();
}

/* Custom alert/confirm replacements: native alert()/confirm() can permanently freeze the game
   when this page runs inside an Android WebView wrapper that hasn't implemented
   onJsAlert/onJsConfirm — this happened when unlocking or buying heroes. These use the
   in-page #custom-msg-modal instead, so nothing ever blocks the game loop. */
function showMsg(text, icon) {
  document.getElementById("custom-msg-text").innerText = text;
  document.getElementById("custom-msg-icon").innerText = icon || "💬";
  document.getElementById("custom-msg-cancel").style.display = "none";
  document.getElementById("custom-msg-input").style.display = "none";
  const okBtn = document.getElementById("custom-msg-ok");
  okBtn.innerText = "OK";
  const modal = document.getElementById("custom-msg-modal");
  modal.style.display = "flex";
  okBtn.onclick = () => { modal.style.display = "none"; };
}
function showTextInputMsg(text, defaultVal, onSubmit) {
  document.getElementById("custom-msg-text").innerText = text;
  document.getElementById("custom-msg-icon").innerText = "✏️";
  const input = document.getElementById("custom-msg-input");
  input.style.display = "block"; input.value = defaultVal || "";
  const cancelBtn = document.getElementById("custom-msg-cancel");
  const okBtn = document.getElementById("custom-msg-ok");
  cancelBtn.style.display = "inline-block"; cancelBtn.innerText = localizedText('Cancel', 'Bekor qilish');
  okBtn.innerText = localizedText('Save', 'Saqlash');
  const modal = document.getElementById("custom-msg-modal");
  modal.style.display = "flex";
  const close = () => { modal.style.display = "none"; input.style.display = "none"; };
  cancelBtn.onclick = close;
  okBtn.onclick = () => { const v = input.value; close(); onSubmit(v); };
}
function showConfirmMsg(text, onYes, icon) {
  document.getElementById("custom-msg-text").innerText = text;
  document.getElementById("custom-msg-icon").innerText = icon || "❓";
  document.getElementById("custom-msg-input").style.display = "none";
  const cancelBtn = document.getElementById("custom-msg-cancel");
  const okBtn = document.getElementById("custom-msg-ok");
  cancelBtn.style.display = "inline-block";
  cancelBtn.innerText = localizedText('Cancel', 'Bekor qilish');
  okBtn.innerText = localizedText('Yes', 'Ha');
  const modal = document.getElementById("custom-msg-modal");
  modal.style.display = "flex";
  cancelBtn.onclick = () => { modal.style.display = "none"; };
  okBtn.onclick = () => { modal.style.display = "none"; onYes(); };
}

/* ==========================================================================
   LIGHTWEIGHT SOUND ENGINE
   Every effect is rendered ONCE into a small AudioBuffer with its volume
   envelope baked in. Playing a sound then costs a single AudioBufferSourceNode
   with no scheduled parameter automation, connected to one persistent master
   gain. The old approach built an oscillator + gain and scheduled several
   automation events per sound; those nodes survived whenever the context was
   suspended (ads, shop, backgrounding), so the audio graph grew every game
   until the whole page crawled. Buffer sources release themselves and cost a
   fraction as much, so sound can no longer degrade performance.
   ========================================================================== */
const _lastSoundAt = {};
let masterGain = null;
const soundBuffers = {};
let soundsBuilt = false;

function buildSoundBuffers() {
  if (soundsBuilt || !audioCtx) return;
  const sr = audioCtx.sampleRate;

  // freqAt(t, dur) -> Hz ; ampAt(t, dur) -> 0..1 ; wave: 'sine' | 'saw' | 'tri'
  function bake(name, dur, peak, freqAt, wave) {
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = audioCtx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, p = t / dur;
      const f = freqAt(t);
      phase += (2 * Math.PI * f) / sr;
      let s;
      if (wave === 'saw') s = 1 - 2 * ((phase / (2 * Math.PI)) % 1);
      else if (wave === 'tri') s = 2 * Math.abs(2 * ((phase / (2 * Math.PI)) % 1) - 1) - 1;
      else s = Math.sin(phase);
      // Short attack, smooth decay — keeps clicks out without any automation.
      const env = Math.min(1, p / 0.02) * Math.pow(1 - p, 1.8);
      d[i] = s * env * peak;
    }
    soundBuffers[name] = buf;
  }

  bake('jump', 0.10, 0.15, t => 300 - 70 * (t / 0.10), 'tri');
  bake('wow', 0.45, 0.28, t => t < 0.22 ? 320 + (780 - 320) * (t / 0.22) : 780 + (540 - 780) * ((t - 0.22) / 0.23), 'sine');
  soundBuffers['superjump'] = soundBuffers['wow'];
  bake('bounce', 0.08, 0.16, () => 190, 'sine');
  bake('coin', 0.16, 0.18, t => t < 0.06 ? 1046 : 1318, 'sine');
  bake('spring', 0.32, 0.25, t => 220 * Math.pow(920 / 220, t / 0.32), 'saw');
  soundBuffers['rocket'] = soundBuffers['spring'];
  bake('combo', 0.6, 0.35, t => t < 0.1 ? 523 : t < 0.2 ? 659 : t < 0.3 ? 784 : t < 0.4 ? 1046 : 1318, 'tri');
  soundBuffers['jackpot'] = soundBuffers['combo'];

  // --- Reaction-bar sounds — each shaped to actually suggest what it is, not just a generic blip ---

  // Fire crackle: a low rumbling ember bed plus sparse sharp pops, like a small campfire.
  {
    const dur = 0.55, len = Math.floor(sr * dur);
    const buf = audioCtx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let rumble = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, p = t / dur;
      rumble += ((Math.random() * 2 - 1) - rumble) * 0.06; // filtered noise -> low rumble
      let pop = 0;
      if (Math.random() < 0.035) pop = (Math.random() * 2 - 1) * 0.9; // sparse crackle pops
      const env = Math.pow(1 - p, 1.6);
      d[i] = (rumble * 0.55 + pop) * env * 0.22;
    }
    soundBuffers['fireCrackle'] = buf;
  }

  // Laugh: 4 rising-falling pulses in a row ("ha-ha-ha-ha") — a gated tone, not a flat beep.
  {
    const dur = 0.62, len = Math.floor(sr * dur), pulses = 4, pulseLen = dur / pulses;
    const buf = audioCtx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const pt = (t % pulseLen) / pulseLen;
      const freq = 300 + 260 * Math.sin(pt * Math.PI);
      phase += (2 * Math.PI * freq) / sr;
      const pulseGate = Math.pow(Math.sin(pt * Math.PI), 0.6);
      const overallEnv = Math.pow(1 - t / dur, 1.1);
      d[i] = Math.sin(phase) * pulseGate * overallEnv * 0.24;
    }
    soundBuffers['laugh'] = buf;
  }

  // Angry growl: harsh low buzzy sawtooth with pitch wobble and clipping distortion.
  {
    const dur = 0.38, len = Math.floor(sr * dur);
    const buf = audioCtx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, p = t / dur;
      const freq = 95 + 25 * Math.sin(t * 45);
      phase += (2 * Math.PI * freq) / sr;
      let s = 1 - 2 * ((phase / (2 * Math.PI)) % 1); // saw
      s = Math.max(-0.65, Math.min(0.65, s * 2.1)) / 0.65; // soft clip -> harsher growl
      const env = Math.min(1, p / 0.015) * Math.pow(1 - p, 1.4);
      d[i] = s * env * 0.24;
    }
    soundBuffers['angryGrowl'] = buf;
  }

  soundsBuilt = true;
}

const REAL_LAUGH_CLIPS = [
  "data:audio/mpeg;base64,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",
  "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAAHwAAEIcAEhISGhoaIiIiKioqMjIyMjo6OkJCQkpKSlJSUlJaWlphYWFpaWlxcXF5eXl5gYGBiYmJkZGRmZmZmaGhoampqbCwsLi4uMDAwMDIyMjQ0NDY2Njg4ODg6Ojo8PDw+Pj4////AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQC5gAAAAAAABCHDkVdpgAAAAAAAAAAAAAAAAD/81DEABYw4mgDSTACESMLisLhsVk6MkQIEEM9zhDPUIQz9oiIcmAAggQIAAABDgAABBAgQjLIEAQDEEz6gQd5R3E4Pv4Pg+H4nB9+oEAx1g4CAIYPn/8EAQBAM//wf5QEAQOf+H2DqXt4D//iQb4TWiuhiAgrMJli2WETaKxYkRCC//NSxBwhg3qtlYxAAMNBkUDwlRSRofMHpDDBpROKi4+B4qW7k1XYjcK7uhJF8j6senNRSpO9yiSM5MILrmb7ef/8tE4h7TtK+biuYFqqPm4n+IjmP+Iq5//+MqblmuuvnqIGmXV1/9d1/x/x1//R+6Qq9tgHG5QNrOoZLGirqlProSf/81LEDB0bgsI/yRAAW+xTE55J031Crp2/Mf1PV7iBB5HsZXRtqXK99DurT3VHecEtvVmdYN6ns53KiDC1Doghs7PPMQrnU8JJVEY3pX+mu4cypU6LLf/7SeiEYAWchwjFYk6BBEp1UE1glCIIKmQK9rAwLX1KSbkcYLkYBejCFZhCkP/zUMQNHAoeulxJhlTLXC0RJlnknOrCBtLMxjVEC8z/emBKKGciTaN+qp7MnVT1YMEKOYY3tPLL/88iIiqysRJocFDe6k26ZG5EcVgojInatC0LqYIDdgIp1T9SixRoMg0we4fK12nHq0DrHE6a3JZVAaYDeACwakWSqdTOI2YL6nj/81LEER5alq2UYkZcgcwhycCKSGt/kwStRPdOjhY2kHG4T1QMTQoJ3C7kUH+Tlz/JUDq2XS/7Mp/pS9DYrkbYxCNgpHUYzEjIbVZPy5fQ834X+ZRCUxbUqlQROLYxzJQm1sZcPFhZ6wUeI26p4iJXBxDXWs0KZKiVALURBeScQ3miuv/zUsQNHJIGrlxhhpSSnWE0PwonwgDgpbq4OccSrvsEksiUSM6iQCisvTMUmUpWKhE1M+w8Eb2P1sWVL///Tz5q2uRtRvlKfZfyCqUBRCkyKVxuMmlrKjmgBoiJTCD9CEH8XcM5I0lxJ8gsNCY2cA4b+mqIICpTC8nA7nCUnrBwNQCG//NQxBAZCVa0/GGGlCZndzBW7Rk3z04zd5DdzvlYWOQiEDIxFd69f6mfI/nEt3ZC3uosGFjnWTO3HYvSAzRYviIqdAQCUviwpOE5R04XA6gGKKUAFn+SOKOJbFr1bjf51dUNyJxguID9ZjoQCFQgkydZplSZ05riqNCAQZIkhnRUiv/zUsQgIGrCxljQB6hQhs01619kwsSIK+WmoPDMuyppbPbzm5bTWX8eRAGzCQOwx+dttLZe1x/4nJ4Dgikwjb9Qm/dilPZuWcYf3nLKW/l/19f+f80mflSy7I/KxRdTQnxYJiofaZo32IKJIsWfQgn61GClNIY/VVLcHbWIgKDG1mao//NQxBQZurLWXMsElAvEykAUukzDzh0hJUy0kg1gK4wZ3Mm05OTb2j4eiqWUrcE3OY5V3yPV9q2CR20+haf3//1o5mdybf//RX7VQ9Wr232W7KwlwOoeeQvuH59vtTtfCQFVAFqMLApGtDhmlYEIbNWl3BHNelluupj7r5LUnm3rWv/zUsQiGdKWsFzDBHy7Wu11afCUExudfB7CN22613MAkzJKJysUC8v0McoL9rL/9eV1lLR//b+9FeNMpDa92VVEFEKSHnoiz6qGnYdETf6v//qVDgKATsRuV0gmOH+SjQdnWx5VTRePJNM8OZpUHp460plvGdmRYJpr6OimYKm6h1p6//NSxDAZ+ratHGGEsINWUKr+tUBsru2bfb6Z9HxzMMjf//7KVtWQhVLva4lXBs4MhIMg4XNBUi1/aaXawRO9bDh/v//WwntAuVIBSBgualKVkgIaQEecd+NtNEK66XZVi6E39LdYj6hc7hAKJvSb3oGQXRTNYKFa61ZY4Erhf5Z6nQ3/81DEPhmylqmeekR4Qreb/10sRG3r//1X2PrM7/QWxWAQ4dFgaUx5pt/Qaw0UFH/UsAd3/6qQCUF+gdXkjGKvvYkBdFtbHj1wV1KyNjuBSNHpLrDyzop3aWE4oAIBCAdPs32zVaViAVS2DRM7UcTk9Eu2uLUoOiynfTPGTx4NNPG6//NSxEwZON6hlU8wANkNB0yPPAVJJjWAHptNAAABAXGhL7e//9e0wnpwhogoQWSya2pRGNMFbAusHAJApWKApq2hm7oiPrsV6ZEO8wPLAUQB3kFkghgCuwxAOkHbCERQLhRNRQ5Jk2QFRUIeQ47JBxmCAIMKaO0ixMqqBtoREU8WMuD/81DEXS/bxt5/mpgDC5AtIBseIwsPQU5gxXukZm5uQqLpEQJAwPmjG9BBZcIoamj3YzLhOkSbzEyMzxv9CcQJ//6CH+zLU3KT0HRu9lqQUeNybPmiZm/Wppw4gZJKPJKtseTTMEX//84am///5gHqjAoG5UUtqK/vQ/WFKF9oUI3j//NSxBIerAblf884AyoUJ43vZ47+BWufQgNnPRjnnnGjxIfHiAvCY5nQ5984gKxaNipJx6cljDDy0s5qF3Nmoc///9DJUVBw8RMRP//+pn0fW+k9FZa1QiaiuciGOjZjomdPuOujSxjvVq3/////1e3/RTB8rYAHgKdaKUyiWZlJccX/81LEDRz7Hs2eegT2GjF9E+JfFgq1CYzLDfWpDYmZrevjBZlNRuKUahVh6DYPT1QdFcXfoHzfCDfcw4VBzaVhrZ/zLATE8zlL/9FEiRNbW//51KVSkeb/tf5pSsjrZWcxkDI7HK3ogEZ6MGIDNjvyX/k/1AugBvsSn1meL46S4Xmi4v/zUMQPHGwGvP5gy0RXZR4V+yKK0H9Zh7Z188tO9RKQB5HcbkMincMKhA/AuR0rXkAE7OMRQbISP1epp/q3/7IwHFiEKVtGU3X6I+y0+3y2U9lKNka9FZl890TpvqyLdCJcjf+rnNW7+/6KkrP//G2JhG0Cpn37IIksZOFm/aZslXH/81LEEhuTItI8SgT6TTOOY9bmuan/Rb+pgRxocSzfBXtfHD8tcDRBFW3u4NXg6hDGVqFtFhv/N//+6yzGEoIV2//rIQiE//32znQyzIeYZ2OdkOHMv5lKVlWUIJ0DgE4OTRwKiE1o//sVbjaUQNdxJjGIUfnav87Yo0XihsuGd/Tftf/zUsQZGgI60ldPKAKgMl47GOHuqGqrHHgUpA6LMyGi4pzyiJasaUy3GSxfUXVCad///9kQ7DAHAADhoFDgl//kcSDweExGkxvip0OrGSpUJyMnfv3qU+sGPvZp/nw+XQ/x/40N7Y1JxnMKVvohgBSI9Lo5FQA9iSrmI5wgoSAD6DaR//NQxCci28rVlY+QADZUdHPImgLGQEWEttYfAlAiBmUgsrICSjeQc3IoRQ0JcixcKRZUzMvL5vLiCEzHKTNkRyzf+1C21k0jxvWpJJ6/+h2/y+n/1VnOvrf+6CDft9jNzFr2Wkynt///zBC92//zhvKKpUI0CDAABKilXsFWxMJ4d//zUsQQGglq4x/PWAAKCbFpUiGIDzKdsgWsGuoyBqMuAOYG0AwZ26L1Z9M1AlDaOe3Nn+GV8VaVV1Odv/lr/9x5iq8UufFA//o7P9BSoVPigaDUkFnOfvIVJ3S6TxSeYH/+7//21ag1BDEAQjkAquU9EaSoLyJmS2rKN8YzQW4uSeHr//NQxB0aIW7e/nlHRC2Io+S7Mx4GWhCPMk5sT0ftGHKFR+sp4+QkJccxfXZdiq5pKoMDzWUpQQvyt+MCDOevHDG//qDPf5VzfJL88nrpZTqdtWgse////qWAklpEU825KgAftIj71Vm3JIskqt3ksVs8ZO7d90k4yivWqHyX/2tqG//zUsQpGiN+3j5IxUpUL/nSbVQEuE6mbM0YUVkOAs9f/+uRjmIKN+n/oaj66rUZVPq6q1Vb0M9+ct5h7bS9ENstXIhQE3k/ww79//61oEwgVcVFKZh5awbR3iQ1YlASGZUOGFr3nDFLLNg+ZWnrky+ZI0ReAtkZam/KWzFdVq1m0Kwi//NSxDYZqVK1fmFHRAUu2yfIokBcwFX/1RQxMhUgy3qChIq9482tY9w7PSfIrW08WpoXh8wTzs42GnUf/2LvqlElLE2LSzQGo8bPC+ALYJUxnz4lAvkJiopNGVM5ZAeE6znd8lKiRQ8JAVdsyuYtDTOm8FJsXSZ01fXnKGf//VkMh4L/81DERRlqatGeeYTKelnt//6MZaPeR0LGPB8ixHWNdFmMdnxYlBKODXrKqe91LCA3Qpi8CZXC4tSHPmMkJeaik8LixIRMrWoTXcY4zh5Jvy1VnUcTQaOIlcVtSazTVRpWyIpKRThBSqymKrK38EOz/9PWimMqI9TW//+6PrSVFYMZ//NSxFQZwnKgXnpEfJBQMkZ3rLZ0bPZ1bLhR1vyQ5ehCHUgiEaieXoBCP0hqaFq6l0JjU5LA8rlH8vz9qRafpZhnnJDpCkoPdKHMK2UL5DKZRBwLc8cwpClZ/80jPMrdf30QjEMqH/3v/LoxDnDNzEGNF1CQ8ltZCTFKjHYFkkFreQ3/81DEYxnKaog2YsTMqoYl9KpCXQBgcgo0JlRiG0ftynWncp6plo0u4ylnPm4M0x9CrqVUQWceDodGGyzcon3p1zqTY3g2841DVobM/1etBQJpFRH25PaR2MdDG/2//tulSHMLwslDntELWkiomFSBVG08FUKYJZPfr9FuYRo2SSNw//NSxHAaOmqANHoK2Ez5M0qhbPkWjpMtolPJlLt+sw+2KMLOCId1soM5ghiJKxBBg7SIqHwjs6ogN3nFhkYkz3VvOyqvShtS+q3Wh//N/+ddbymUKHAsPCMNoo1ofa+oXExJgBAgoFAB61+laE0vt0uv8+293+2lYATRVrfRUWulBov/81LEfRlyapW/SRAAgEIkDDbX2pphFaJTOlqkV0jCUMNtwTwKdkOFaRSmZm1VhWgrFGOMOIAxROISeqZbO+P7D9mXEVEVhVwxPnBHKd85KgheThOe7CoGFDVb/jyRI0eHFptrUq6VEaW2NttsWt81rlllx/n/4c52txb4v9f74ZkPQv/zUMSNLtreil+YeADzBtvNrZs+s2q2DmC47ngTzRMeHFUsqgPpQqZfYPHhq1/qC+hq7BFpYSncFmf9agcALzVTmosDAJQMAgpJzSJHZnKpwUAmFAVjGFATCgIkiwNYlLBwGnwacys6VdBpQNf/9HKnSWJYalj1bhEoGn/Br3f1hsT/81LERhRgpfgXxhgAp2DX+JVnfxL1neJaTEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqg==",
  "data:audio/mpeg;base64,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",
  "data:audio/mpeg;base64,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",
];

// Real recorded laugh clips — a different random one plays each time, with a slight random
// pitch/speed nudge on top so even repeats of the same clip don't sound identical. Decoded
// through the same Web Audio pipeline as every other sound effect in the game (not a plain
// <audio> element) so playback is reliable inside the same WebView the rest of the SFX use.
const REAL_BGM_CLIP = "";

const REAL_FIRE_CLIPS = [
  "data:audio/mpeg;base64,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",
  "data:audio/mpeg;base64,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AANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81DEigAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUMSKAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUsSJAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NQxIoAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUsSJAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NQxIoAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqv/zUsSJAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81DEigAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81DEigAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUMSKAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUMSKAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUsSJAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NQxIoAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqv/zUsSJAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81DEigAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqkxBTUUzLjEwMKqqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81DEigAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqq//NSxIkAAANIAAAAAKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqv/zUMSKAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqTEFNRTMuMTAwqqqqqqqqqqqqqqr/81LEiQAAA0gAAAAAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqv/zUMSKAAADSAAAAACqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo=",
  "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYwLjE2LjEwMAAAAAAAAAAAAAAA//NwwAAAAAAAAAAAAEluZm8AAAAPAAAALQAAF6sADQ0SEhgYHR0jIyMoKC4uMzM5OT4+PkRESUlPT1RUVFpaX19lZWtrcHBwdnZ7e4GBhoaGjIyRkZeXnJyioqKnp62tsrK4uLi9vcPDyMjOztPT09nZ3t7k5Onp6e/v9PT6+v//AAAAAExhdmM2MC4zMQAAAAAAAAAAAAAAACQEQQAAAAAAABerUmjbCQAAAAAAAAAAAAAAAAD/81DEAAAAA0gAAAAATEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//NSxHUAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NQxIoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NQxIoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NQxIoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NQxIoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NQxIoAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVf/zUsSJAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVUxBTUUzLjEwMFVVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81DEigAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVV//NSxIkAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMuMTAwVVVVVVVVVVVVVVX/81LEiQAAA0gAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/zUMSKAAADSAAAAABVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVU=",
];

const REAL_FIRE_BUFFERS = [];
let _fireDecodeStarted = false;
let _firePlayPending = false;
function decodeFireBuffers() {
  if (_fireDecodeStarted || !audioCtx) return;
  _fireDecodeStarted = true;
  REAL_FIRE_CLIPS.forEach((uri, i) => {
    try {
      audioCtx.decodeAudioData(base64ToArrayBuffer(uri),
        (buf) => { REAL_FIRE_BUFFERS[i] = buf; if (_firePlayPending) { _firePlayPending = false; playRandomFire(); } },
        () => {});
    } catch (e) {}
  });
}
let _lastFireIdx = -1;
function playRandomFire() {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!_fireDecodeStarted) decodeFireBuffers();
  const ready = REAL_FIRE_BUFFERS.filter(b => b);
  if (ready.length === 0) { _firePlayPending = true; return; } // will fire once decoding finishes
  let idx = Math.floor(Math.random() * ready.length);
  if (ready.length > 1 && idx === _lastFireIdx) idx = (idx + 1) % ready.length;
  _lastFireIdx = idx;
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = ready[idx];
  try { src.playbackRate.value = 0.95 + Math.random() * 0.12; } catch (e) {}
  src.connect(masterGain);
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

const REAL_ANGRY_CLIP = "data:audio/mpeg;base64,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";

const REAL_CLAP_CLIP = "data:audio/mpeg;base64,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";

const REAL_WOW_CLIP = "data:audio/mpeg;base64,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";

let realAngryBuffer = null;
let _angryDecodeStarted = false;
let _angryPlayPending = false;
function decodeAngryBuffer() {
  if (_angryDecodeStarted || !audioCtx) return;
  _angryDecodeStarted = true;
  try {
    audioCtx.decodeAudioData(base64ToArrayBuffer(REAL_ANGRY_CLIP),
      (buf) => { realAngryBuffer = buf; if (_angryPlayPending) { _angryPlayPending = false; playRealAngry(); } },
      () => {});
  } catch (e) {}
}
function playRealAngry() {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!realAngryBuffer) {
    _angryPlayPending = true;
    if (!_angryDecodeStarted) decodeAngryBuffer();
    return;
  }
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = realAngryBuffer;
  src.connect(masterGain);
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

let realClapBuffer = null;
let _clapDecodeStarted = false;
let _clapPlayPending = false;
function decodeClapBuffer() {
  if (_clapDecodeStarted || !audioCtx) return;
  _clapDecodeStarted = true;
  try {
    audioCtx.decodeAudioData(base64ToArrayBuffer(REAL_CLAP_CLIP),
      (buf) => { realClapBuffer = buf; if (_clapPlayPending) { _clapPlayPending = false; playRealClap(); } },
      () => {});
  } catch (e) {}
}
function playRealClap() {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!realClapBuffer) {
    _clapPlayPending = true;
    if (!_clapDecodeStarted) decodeClapBuffer();
    return;
  }
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = realClapBuffer;
  src.connect(masterGain);
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

let realWowBuffer = null;
let _wowDecodeStarted = false;
let _wowPlayPending = false;
function decodeWowBuffer() {
  if (_wowDecodeStarted || !audioCtx) return;
  _wowDecodeStarted = true;
  try {
    audioCtx.decodeAudioData(base64ToArrayBuffer(REAL_WOW_CLIP),
      (buf) => { realWowBuffer = buf; if (_wowPlayPending) { _wowPlayPending = false; playRealWow(); } },
      () => {});
  } catch (e) {}
}
function playRealWow() {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!realWowBuffer) {
    // Not decoded yet (can happen on a very first, very fast tap) — remember the
    // request and fire it automatically the moment decoding completes, instead
    // of silently doing nothing.
    _wowPlayPending = true;
    if (!_wowDecodeStarted) decodeWowBuffer();
    return;
  }
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = realWowBuffer;
  src.connect(masterGain);
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

const REAL_LAUGH_BUFFERS = [];
let _laughDecodeStarted = false;
let _laughPlayPending = false;
function base64ToArrayBuffer(dataUri) {
  const b64 = dataUri.split(",")[1] || dataUri;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function decodeLaughBuffers() {
  if (_laughDecodeStarted || !audioCtx) return;
  _laughDecodeStarted = true;
  REAL_LAUGH_CLIPS.forEach((uri, i) => {
    try {
      // Callback form (not the Promise form) for the widest WebView/browser compatibility.
      audioCtx.decodeAudioData(base64ToArrayBuffer(uri),
        (buf) => { REAL_LAUGH_BUFFERS[i] = buf; if (_laughPlayPending) { _laughPlayPending = false; playRandomLaugh(); } },
        () => { /* this one clip failed to decode — the rest still work */ });
    } catch (e) {}
  });
}
let _lastLaughIdx = -1;
function playRandomLaugh() {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!_laughDecodeStarted) decodeLaughBuffers();
  const ready = REAL_LAUGH_BUFFERS.filter(b => b);
  if (ready.length === 0) { _laughPlayPending = true; return; } // will fire once decoding finishes
  let idx = Math.floor(Math.random() * ready.length);
  if (ready.length > 1 && idx === _lastLaughIdx) idx = (idx + 1) % ready.length;
  _lastLaughIdx = idx;
  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = ready[idx];
  try { src.playbackRate.value = 0.92 + Math.random() * 0.18; } catch (e) {}
  src.connect(masterGain);
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

function playSound(t) {
  if (!settings.sfx) return;
  ensureAudio();
  if (!audioCtx) return;
  if (!soundsBuilt) buildSoundBuffers();
  const buf = soundBuffers[t];
  if (!buf) return;

  // Collapse rapid duplicates of the same sound (e.g. several coins at once).
  const nowMs = performance.now();
  if (_lastSoundAt[t] && nowMs - _lastSoundAt[t] < 45) return;
  _lastSoundAt[t] = nowMs;

  if (!masterGain) {
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(audioCtx.destination);
  }
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  src.connect(masterGain);
  audioNodesCreated++;
  src.onended = () => { try { src.disconnect(); } catch (e) {} };
  try { src.start(); } catch (e) {}
}

/* ==========================================================================
   5. GAME STATE & LEADERBOARD
   ========================================================================== */
let totalCoins = parseInt(localStorage.getItem("it_coins") || "100");
let ownedHeroes = readStoredJSON(localStorage.getItem("it_owned_heroes") || "[0]");
let currentHeroId = parseInt(localStorage.getItem("it_curr_hero") || "0");
let lastSpinTime = parseInt(localStorage.getItem("it_last_spin") || "0");
let bestScore = parseInt(localStorage.getItem("it_best_score") || "0");
let claimedJackpots = readStoredJSON(localStorage.getItem("it_claimed_jackpots") || "[]");

const MILESTONES = [
  { floor: 500, prize: 100000, title: "FLOOR 500 REACHED!" },
  { floor: 1000, prize: 500000, title: "FLOOR 1000 REACHED!" },
  { floor: 2000, prize: 1000000, title: "FLOOR 2000 GOD OF JUMP!" },
  { floor: 3000, prize: 2000000, title: "FLOOR 3000 ETERNAL CHAMPION!" }
];

function getNextMilestone(fl) {
  for (let m of MILESTONES) {
    if (fl < m.floor && !claimedJackpots.includes(m.floor)) return m;
  }
  return MILESTONES[MILESTONES.length - 1];
}

function updateJackpotProgress() {
  let nextM = getNextMilestone(highestFloor);
  let pct = Math.min(100, Math.max(0, (highestFloor / nextM.floor) * 100));
  document.getElementById("jackpot-fill").style.width = pct + "%";
  document.getElementById("jackpot-txt").innerText = `🏁 ${highestFloor} / ${nextM.floor} FL (👑 🪙${nextM.prize.toLocaleString()})`;
}

function saveGameDataNow() {
  try {
    localStorage.setItem("it_coins", totalCoins);
    localStorage.setItem("it_owned_heroes", JSON.stringify(ownedHeroes));
    localStorage.setItem("it_curr_hero", currentHeroId);
    localStorage.setItem("it_last_spin", lastSpinTime);
    localStorage.setItem("it_best_score", bestScore);
    localStorage.setItem("it_claimed_jackpots", JSON.stringify(claimedJackpots));
  } catch (e) { console.warn("Save failed:", e); }
  _saveDirty = false;
  _lastSaveAt = Date.now();
}

let _saveDirty = false, _lastSaveAt = 0;
const SAVE_INTERVAL_MS = 1500;
// Throttled save used by hot paths (coin pickups etc.) so we never block the frame on disk I/O.
function saveGameData() {
  _saveDirty = true;
  if (Date.now() - _lastSaveAt >= SAVE_INTERVAL_MS) saveGameDataNow();
}
setInterval(() => { if (_saveDirty) saveGameDataNow(); }, SAVE_INTERVAL_MS);
window.addEventListener("pagehide", () => { if (_saveDirty) saveGameDataNow(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && _saveDirty) saveGameDataNow(); });
function updateCoinsUI() {
  totalCoins = Math.round(totalCoins);
  document.getElementById("ui-coins").innerText = totalCoins.toLocaleString('en-US');
  document.getElementById("shop-coins-val").innerText = totalCoins.toLocaleString('en-US');
}

/* ==========================================================================
   LEADERBOARD
   Real, global, cross-platform leaderboard backed by Firebase Realtime
   Database — every player, on every portal this game is embedded in, reads
   and writes the same shared data. Falls back to local personal history
   when Firebase cannot reach the network.
   ========================================================================== */
const firebaseConfig = {
  apiKey: "AIzaSyAv6WQX6UVl26P1JWVkPs6AyagQkRYQ-ys",
  authDomain: "icy-tower-game-8dcd1.firebaseapp.com",
  databaseURL: "https://icy-tower-game-8dcd1-default-rtdb.firebaseio.com",
  projectId: "icy-tower-game-8dcd1",
  storageBucket: "icy-tower-game-8dcd1.firebasestorage.app",
  messagingSenderId: "714578010134",
  appId: "1:714578010134:web:37d75b4eca7bf13a061537"
};
let fbDb = null;
try {
  if (typeof firebase !== "undefined") {
    firebase.initializeApp(firebaseConfig);
    fbDb = firebase.database();
    // Retry any scores that couldn't be sent last time (e.g. connection dropped mid-game) —
    // deferred slightly so it runs after the rest of this script has finished declaring
    // pendingScoreQueue/flushPendingScores further down the file.
    setTimeout(() => { if (typeof flushPendingScores === "function") flushPendingScores(); }, 300);
  }
} catch (e) { console.warn("Firebase init failed:", e); }

const ADJ = ["Swift", "Icy", "Shadow", "Golden", "Cosmic", "Frost", "Neon", "Silent", "Blazing", "Lucky"];
const ANIMAL = ["Fox", "Wolf", "Hawk", "Tiger", "Dragon", "Falcon", "Panther", "Eagle", "Lynx", "Raven"];
// Country flags come only from what's already known locally (saved from a previous
// session, if the player ever set one). No external IP-lookup service is contacted —
// that would mean sending the player's IP address to a third party, which contradicts
// the game's own privacy policy ("does not collect or transmit personal identification
// information").
let playerCountry = localStorage.getItem("it_player_country") || "";
function countryFlagEmoji(code) {
  if (!code || code.length !== 2) return "";
  const A = 0x1F1E6;
  return String.fromCodePoint(A + (code.charCodeAt(0) - 65), A + (code.charCodeAt(1) - 65));
}

function getPlayerName() {
  let n = localStorage.getItem("it_player_name");
  if (!n) {
    n = ADJ[Math.floor(Math.random() * ADJ.length)] + ANIMAL[Math.floor(Math.random() * ANIMAL.length)] + Math.floor(Math.random() * 900 + 100);
    localStorage.setItem("it_player_name", n);
  }
  return n;
}
function setPlayerName(n) {
  n = (n || "").trim().slice(0, 16);
  if (n) localStorage.setItem("it_player_name", n);
  return getPlayerName();
}

/* If the leaderboard push fails (no internet, Firebase unreachable, etc.), the run's coins
   and best-score are already safe in localStorage regardless — but the world-ranking entry
   itself would otherwise be silently lost. This queues it locally and retries automatically
   next time the game has a connection, so a dropped connection never loses a submitted score. */
let pendingScoreQueue = readStoredJSON(localStorage.getItem("it_pending_scores") || "[]");
function savePendingScoreQueue() { try { localStorage.setItem("it_pending_scores", JSON.stringify(pendingScoreQueue)); } catch (e) {} }
function submitGlobalScore(finalScore, finalFloor) {
  const name = getPlayerName();
  const todayKey = new Date().toISOString().slice(0, 10);
  const entry = { name, score: finalScore, floor: finalFloor, ts: Date.now(), country: playerCountry || "" };
  pendingScoreQueue.push({ entry, todayKey });
  if (pendingScoreQueue.length > 20) pendingScoreQueue = pendingScoreQueue.slice(-20); // don't grow forever if offline for a long time
  savePendingScoreQueue();
  flushPendingScores();
}
function flushPendingScores() {
  if (!fbDb || !pendingScoreQueue.length) return;
  const stillPending = [];
  for (const item of pendingScoreQueue) {
    try {
      fbDb.ref("scores").push(item.entry);
      fbDb.ref("dailyScores/" + item.todayKey).push(item.entry);
    } catch (e) {
      stillPending.push(item); // internet/Firebase still unavailable — keep it queued and try again later
    }
  }
  pendingScoreQueue = stillPending;
  savePendingScoreQueue();
}
window.addEventListener("online", flushPendingScores);

let localRunHistory = readStoredJSON(localStorage.getItem("it_run_history") || "[]");
function recordRun(finalScore, finalFloor) {
  const todayKey = new Date().toISOString().slice(0, 10);
  localRunHistory.push({ date: todayKey, score: finalScore, floor: finalFloor, t: Date.now() });
  if (localRunHistory.length > 200) localRunHistory = localRunHistory.slice(-200);
  localStorage.setItem("it_run_history", JSON.stringify(localRunHistory));
}

let leadTab = "daily"; // "daily" | "alltime"
function renderNameEditor() {
  const box = document.getElementById("lead-name-box");
  if (!box) return;
  box.innerHTML = `<span style="color:#aaa; font-size:11px;">👤 ${localizedText("You:", "Siz:")}</span> <span style="color:#f1c40f; font-weight:bold; font-size:12px;">${countryFlagEmoji(playerCountry)} ${getPlayerName()}</span> <button id="lead-rename-btn" style="margin-left:6px; padding:2px 8px; font-size:10px; border-radius:5px; border:none; background:#34495e; color:#fff;">✏️</button>`;
  document.getElementById("lead-rename-btn").onclick = () => {
    showTextInputMsg(localizedText('Enter your name:', 'Ismingizni kiriting:'), getPlayerName(), (val) => { setPlayerName(val); renderNameEditor(); });
  };
}

function renderLeaderboard() {
  renderNameEditor();
  const dailyBtn = document.getElementById("lead-tab-daily"), allBtn = document.getElementById("lead-tab-alltime");
  if (dailyBtn && allBtn) {
    dailyBtn.style.background = leadTab === "daily" ? "#f39c12" : "#34495e";
    allBtn.style.background = leadTab === "alltime" ? "#f39c12" : "#34495e";
  }
  const cont = document.getElementById("lead-items-container");
  cont.innerHTML = "";

  if (!fbDb) {
    renderPersonalHistory(cont);
    return;
  }

  cont.innerHTML = `<div style="text-align:center; color:#aaa; font-size:12px; padding:10px;">${localizedText("Loading...", "Yuklanmoqda...")}</div>`;
  const path = leadTab === "daily" ? "dailyScores/" + new Date().toISOString().slice(0, 10) : "scores";
  fbDb.ref(path).orderByChild("score").limitToLast(30).once("value")
    .then(snap => {
      cont.innerHTML = "";
      const rows = [];
      snap.forEach(child => { rows.push(child.val()); });
      rows.sort((a, b) => b.score - a.score);
      if (rows.length === 0) {
        cont.innerHTML = `<div style="text-align:center; color:#aaa; font-size:12px; padding:10px;">${leadTab === "daily" ? localizedText('No scores today — be the first!', "Bugun hali hech kim o'ynamadi — birinchi bo'ling!") : localizedText('No scores yet', "Hali natijalar yo'q")}</div>`;
        return;
      }
      const myName = getPlayerName();
      rows.slice(0, 20).forEach((r, idx) => {
        let card = document.createElement("div"); card.className = "setting-row";
        let isMe = r.name === myName;
        if (isMe) card.style.borderColor = "#f1c40f";
        card.innerHTML = `<div style="font-weight:bold; color:${isMe ? '#f1c40f' : '#fff'}; font-size:13px;">#${idx + 1} ${countryFlagEmoji(r.country)} ${r.name} <span style="color:#666; font-size:10px;">FL${r.floor}</span></div><div style="font-weight:900; color:#5bc0de; font-size:14px;">${r.score.toLocaleString()} PTS</div>`;
        cont.appendChild(card);
      });
    })
    .catch(() => {
      cont.innerHTML = "";
      renderPersonalHistory(cont);
    });
}

function renderPersonalHistory(cont) {
  const todayKey = new Date().toISOString().slice(0, 10);
  const todayRuns = localRunHistory.filter(r => r.date === todayKey).sort((a, b) => b.score - a.score);
  const header = document.createElement("div");
  header.style.cssText = "text-align:center; color:#f1c40f; font-weight:900; font-size:13px; margin-bottom:4px;";
  header.innerText = localizedText('📅 Your best runs today', '📅 Bugungi eng yaxshi natijalaringiz');
  cont.appendChild(header);
  if (todayRuns.length === 0) {
    let empty = document.createElement("div");
    empty.style.cssText = "text-align:center; color:#aaa; font-size:12px; padding:10px;";
    empty.innerText = localizedText('Play your first run today!', "Bugun hali o'ynamadingiz — birinchi natijangizni qo'ying!");
    cont.appendChild(empty);
  } else {
    todayRuns.slice(0, 10).forEach((r, idx) => {
      let card = document.createElement("div"); card.className = "setting-row";
      if (idx === 0) card.style.borderColor = "#f1c40f";
      card.innerHTML = `<div style="font-weight:bold; color:${idx === 0 ? '#f1c40f' : '#fff'}; font-size:14px;">#${idx + 1} Floor ${r.floor}</div><div style="font-weight:900; color:#5bc0de; font-size:14px;">${r.score.toLocaleString()} PTS</div>`;
      cont.appendChild(card);
    });
  }
  let allTimeCard = document.createElement("div"); allTimeCard.className = "setting-row";
  allTimeCard.style.cssText = "margin-top:10px; border-color:#2ecc71;";
  allTimeCard.innerHTML = `<div style="font-weight:bold; color:#2ecc71; font-size:14px;">${localizedText("🏆 All-time best", "🏆 Barcha davr rekordi")}</div><div style="font-weight:900; color:#5bc0de; font-size:14px;">${bestScore.toLocaleString()} PTS</div>`;
  cont.appendChild(allTimeCard);
  let note = document.createElement("div");
  note.style.cssText = "text-align:center; color:#666; font-size:10px; margin-top:8px;";
  note.innerText = localizedText('Connect to the internet to view the world leaderboard.', "Internetga ulaning — global reytingni ko'rish uchun.");
  cont.appendChild(note);
}

document.getElementById("btn-open-lead").onclick = () => {
  if (!checkInternetStatus()) return;
  renderLeaderboard();
  document.getElementById("lead-modal").style.display = "flex";
};
document.getElementById("btn-close-lead").onclick = () => { document.getElementById("lead-modal").style.display = "none"; };
document.getElementById("lead-tab-daily") && (document.getElementById("lead-tab-daily").onclick = () => { leadTab = "daily"; renderLeaderboard(); });
document.getElementById("lead-tab-alltime") && (document.getElementById("lead-tab-alltime").onclick = () => { leadTab = "alltime"; renderLeaderboard(); });

// 🎡 OMAD CHARXPALAGI
const spinCanvas = document.getElementById("spin-canvas"), spinCtx = spinCanvas.getContext("2d");
const spinSlices = [{ val: 500, color: "#3498db" }, { val: 1000, color: "#9b59b6" }, { val: 2000, color: "#1abc9c" }, { val: 5000, color: "#f39c12" }, { val: 10000, color: "#e67e22" }, { val: 25000, color: "#e74c3c" }];
let wheelAngle = 0, isSpinningWheel = false;
function drawWheel() {
  let num = spinSlices.length, arc = (Math.PI * 2) / num;
  spinCtx.clearRect(0, 0, 240, 240); spinCtx.save(); spinCtx.translate(120, 120); spinCtx.rotate(wheelAngle);
  for (let i = 0; i < num; i++) {
    let angle = i * arc; spinCtx.beginPath(); spinCtx.fillStyle = spinSlices[i].color; spinCtx.moveTo(0, 0); spinCtx.arc(0, 0, 115, angle, angle + arc); spinCtx.lineTo(0, 0); spinCtx.fill(); spinCtx.stroke();
    spinCtx.save(); spinCtx.rotate(angle + arc / 2); spinCtx.fillStyle = "#ffffff"; spinCtx.font = "bold 13px Arial"; spinCtx.textAlign = "right"; spinCtx.fillText("🪙" + spinSlices[i].val, 105, 5); spinCtx.restore();
  }
  spinCtx.restore();
}
function updateSpinUI() {
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
  let now = Date.now(), diff = now - lastSpinTime, cooldown = 24 * 60 * 60 * 1000;
  let btn = document.getElementById("btn-do-spin"), info = document.getElementById("spin-timer-info");
  if (diff >= cooldown) { btn.innerText = t.freeSpinBtn; btn.style.background = "#27ae60"; info.innerText = t.freeSpinReady; }
  else { btn.innerText = t.adSpinBtn; btn.style.background = "linear-gradient(180deg, #f39c12, #d35400)"; let remainSec = Math.floor((cooldown - diff) / 1000); info.innerText = `${t.nextSpinIn} ${Math.floor(remainSec / 3600)}h ${Math.floor((remainSec % 3600) / 60)}m`; }
}
function startWheelSpin() {
  if (isSpinningWheel) return; isSpinningWheel = true;
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
  let rand = Math.random(), targetIdx = rand < 0.05 ? 5 : (rand < 0.2 ? 4 : (rand < 0.4 ? 3 : (rand < 0.6 ? 2 : (rand < 0.8 ? 1 : 0))));
  let arc = (Math.PI * 2) / spinSlices.length, stopAngle = (Math.PI * 2 * 5) + ((3 * Math.PI / 2) - (targetIdx * arc + arc / 2)), startA = wheelAngle % (Math.PI * 2), totalRot = stopAngle - startA, curTime = 0;
  function animWheel() {
    curTime += 20; let timeT = curTime / 3800; wheelAngle = startA + totalRot * (1 - Math.pow(1 - timeT, 3)); drawWheel();
    if (curTime < 3800) requestAnimationFrame(animWheel);
    else { isSpinningWheel = false; let won = spinSlices[targetIdx].val; totalCoins += won; saveGameData(); updateCoinsUI(); playSound('coin'); showMsg(`${t.youWon} 🪙${won}!`, "🎉"); updateSpinUI(); }
  }
  animWheel();
}
document.getElementById("btn-do-spin").onclick = () => { if (!checkInternetStatus()) return; if (Date.now() - lastSpinTime >= 86400000) { lastSpinTime = Date.now(); saveGameData(); startWheelSpin(); } else showRewardedAd(startWheelSpin, "extra-spin"); };
document.getElementById("btn-open-spin").onclick = () => { if (!checkInternetStatus()) return; drawWheel(); updateSpinUI(); document.getElementById("spin-modal").style.display = "flex"; };
document.getElementById("btn-close-spin").onclick = () => { document.getElementById("spin-modal").style.display = "none"; };
/* ==========================================================================
   6. 40 TA TO'LIQ UNIKAL QAHARMONLAR RO'YXATI VA HAR BIRINI ALOHIDA CHIZISH
   ========================================================================== */
const HERO_ART = {
  0: "assets/original/5f058bda1db2.jpg",
  1: "assets/original/2f5d2bb7474a.jpg",
  2: "assets/original/5e0dcbe8156f.jpg",
  3: "assets/original/d1ae9ec7dc7f.jpg",
  4: "assets/original/3e1e62049aeb.jpg",
  5: "assets/original/aee0bcfb9652.jpg",
  6: "assets/original/630a71a2085a.jpg",
  7: "assets/original/d92b9bcc5c6a.jpg",
  8: "assets/original/878fc020c5b3.jpg",
  9: "assets/original/ddf34e13e446.jpg",
  10: "assets/original/7b021541fc76.jpg",
  11: "assets/original/58e33d2556e1.jpg",
  12: "assets/original/2d4f7c7da06a.jpg",
  13: "assets/original/1f02dab5460a.jpg",
  14: "assets/original/c917472fc801.jpg",
  15: "assets/original/6773f64e97f6.jpg",
  16: "assets/original/d772c27b0bb9.jpg",
  17: "assets/original/b6e158cf5255.jpg",
  18: "assets/original/246b7f1786cb.jpg",
  19: "assets/original/873f91b24e92.jpg",
  20: "assets/original/8d41efe462b3.jpg",
  21: "assets/original/20453ba48de1.jpg",
  22: "assets/original/be3399b2e577.jpg",
  23: "assets/original/a18a7ab2967f.jpg",
  24: "assets/original/fd3b45b867df.jpg",
  25: "assets/original/d1c8cddfe8d7.jpg",
  26: "assets/original/be8d53bdf287.jpg",
  27: "assets/original/b61f1714fc1b.jpg",
  28: "assets/original/add0f67face1.jpg",
  29: "assets/original/c2eb3261544a.jpg",
  30: "assets/original/7d22dffd7920.jpg",
  31: "assets/original/e4cc4fbb7a19.jpg",
  32: "assets/original/24f500d028b3.jpg",
  33: "assets/original/ba2a4c11f152.jpg",
  34: "assets/original/e1aca26518f5.jpg",
  35: "assets/original/b373f82457ff.jpg",
  36: "assets/original/e3abd2358a37.jpg",
  37: "assets/original/01cffa9ede30.jpg",
  38: "assets/original/3e9256fda2d4.jpg",
  39: "assets/original/4daeb24790f6.jpg",
};
// Preload real illustrated hero art as Image objects so gameplay can draw them directly on canvas.
// drawHero() falls back to the vector-drawn figure automatically until each image finishes decoding.
const HERO_ART_IMG = {};
Object.keys(HERO_ART).forEach(k => {
  const img = new Image();
  img.src = HERO_ART[k];
  HERO_ART_IMG[k] = img;
});

const HEROES = [
  { id: 0, name: "Classic Jumper 3D", perk: "Classic All-Rounder (1.0x)", coins: 0, realUSD: 6.99, speedMod: 1.0, jumpMod: 1.0, coinMod: 1.0 },
  { id: 1, name: "Street Runner", perk: "+15% Run Speed", coins: 10000, realUSD: 6.99, speedMod: 1.15, jumpMod: 1.0, coinMod: 1.0 },
  { id: 2, name: "Frost Eskimo", perk: "+10% High Jump", coins: 20000, realUSD: 9.99, speedMod: 1.0, jumpMod: 1.10, coinMod: 1.0 },
  { id: 3, name: "Shadow Ninja", perk: "+20% Double Jump", coins: 32000, realUSD: 9.99, speedMod: 1.10, jumpMod: 1.15, coinMod: 1.0 },
  { id: 4, name: "Cyber Robot Z-1", perk: "Magnetic Aura + Coins", coins: 48000, realUSD: 13.99, speedMod: 1.05, jumpMod: 1.05, coinMod: 1.5 },
  { id: 5, name: "Ancient Samurai", perk: "+25% Bounce Force", coins: 64000, realUSD: 13.99, speedMod: 1.15, jumpMod: 1.15, coinMod: 1.0 },
  { id: 6, name: "Viking Berserk", perk: "Unbreakable Landing", coins: 80000, realUSD: 16.99, speedMod: 1.0, jumpMod: 1.25, coinMod: 1.0 },
  { id: 7, name: "Astronaut X", perk: "Low Gravity (+30% Jump)", coins: 100000, realUSD: 16.99, speedMod: 1.05, jumpMod: 1.30, coinMod: 1.0 },
  { id: 8, name: "Fire Demon Lord", perk: "Inferno Boost (+35% Jump)", coins: 120000, realUSD: 19.99, speedMod: 1.15, jumpMod: 1.20, coinMod: 1.1 },
  { id: 9, name: "Neon Cyberpunk", perk: "+25% Speed & Neon Trail", coins: 140000, realUSD: 19.99, speedMod: 1.25, jumpMod: 1.10, coinMod: 1.2 },
  { id: 10, name: "Skeleton Reaper", perk: "Immune to Broken Floors", coins: 160000, realUSD: 19.99, speedMod: 1.10, jumpMod: 1.20, coinMod: 1.2 },
  { id: 11, name: "Golden Pharaoh", perk: "2.0x Gold Coin Multiplier", coins: 180000, realUSD: 23.99, speedMod: 1.05, jumpMod: 1.15, coinMod: 2.0 },
  { id: 12, name: "Wizard of Arcana", perk: "Slow-Fall Magic Levitating", coins: 200000, realUSD: 23.99, speedMod: 1.05, jumpMod: 1.35, coinMod: 1.2 },
  { id: 13, name: "Pirate Captain", perk: "Treasure Magnet Aura", coins: 220000, realUSD: 23.99, speedMod: 1.12, jumpMod: 1.15, coinMod: 1.6 },
  { id: 14, name: "Galactic Alien", perk: "Zero-G Triple Bounce", coins: 240000, realUSD: 26.99, speedMod: 1.18, jumpMod: 1.30, coinMod: 1.3 },
  { id: 15, name: "Desert Assassin", perk: "+30% Run Speed & Dash", coins: 260000, realUSD: 26.99, speedMod: 1.30, jumpMod: 1.15, coinMod: 1.2 },
  { id: 16, name: "Iron Mech Golem", perk: "Mega Heavy Stomp (Screen Shake)", coins: 280000, realUSD: 26.99, speedMod: 0.95, jumpMod: 1.45, coinMod: 1.3 },
  { id: 17, name: "Emerald Elf Archer", perk: "Feather-Light Agility", coins: 300000, realUSD: 29.99, speedMod: 1.22, jumpMod: 1.25, coinMod: 1.3 },
  { id: 18, name: "Blood Vampire", perk: "Bat Wings Air Float", coins: 320000, realUSD: 29.99, speedMod: 1.15, jumpMod: 1.35, coinMod: 1.2 },
  { id: 19, name: "Royal King Arthur", perk: "+50% Score Multiplier", coins: 340000, realUSD: 29.99, speedMod: 1.10, jumpMod: 1.25, coinMod: 1.5 },
  { id: 20, name: "Thunder Zeus", perk: "Lightning Shock Boost", coins: 360000, realUSD: 33.99, speedMod: 1.25, jumpMod: 1.35, coinMod: 1.4 },
  { id: 21, name: "Deep Sea Diver", perk: "Fluid Bubble Physics", coins: 380000, realUSD: 33.99, speedMod: 1.10, jumpMod: 1.30, coinMod: 1.4 },
  { id: 22, name: "Karate Master", perk: "High Wall Kick (+40%)", coins: 400000, realUSD: 33.99, speedMod: 1.25, jumpMod: 1.25, coinMod: 1.3 },
  { id: 23, name: "Mad Scientist", perk: "Rocket Boost Inventions", coins: 440000, realUSD: 36.99, speedMod: 1.15, jumpMod: 1.30, coinMod: 1.5 },
  { id: 24, name: "Steampunk Aviator", perk: "Jetpack Steam Gliding", coins: 480000, realUSD: 36.99, speedMod: 1.20, jumpMod: 1.30, coinMod: 1.4 },
  { id: 25, name: "Lava Beast", perk: "Magma Heat Resistance", coins: 520000, realUSD: 36.99, speedMod: 1.10, jumpMod: 1.40, coinMod: 1.3 },
  { id: 26, name: "Anubis God of Death", perk: "Soul Harvest 2.5x Score", coins: 560000, realUSD: 39.99, speedMod: 1.20, jumpMod: 1.35, coinMod: 1.5 },
  { id: 27, name: "Heavy SWAT Officer", perk: "Riot Shield Permanent", coins: 600000, realUSD: 39.99, speedMod: 1.10, jumpMod: 1.25, coinMod: 1.6 },
  { id: 28, name: "Neon Valkyrie", perk: "Rainbow Celestial Wings", coins: 640000, realUSD: 39.99, speedMod: 1.28, jumpMod: 1.38, coinMod: 1.5 },
  { id: 29, name: "Neon Hacker", perk: "Slow-Mo Glitch Time", coins: 700000, realUSD: 43.99, speedMod: 1.30, jumpMod: 1.30, coinMod: 1.6 },
  { id: 30, name: "Night Vigilante", perk: "Grappling Hook Assist", coins: 760000, realUSD: 43.99, speedMod: 1.22, jumpMod: 1.35, coinMod: 1.5 },
  { id: 31, name: "Golden Buddha", perk: "Infinite Zen Wealth (+3x Coins)", coins: 840000, realUSD: 46.99, speedMod: 1.05, jumpMod: 1.30, coinMod: 3.0 },
  { id: 32, name: "Cyber Glitch Phantom", perk: "Phase Through Spikes", coins: 920000, realUSD: 46.99, speedMod: 1.35, jumpMod: 1.35, coinMod: 1.5 },
  { id: 33, name: "Nebula Empress", perk: "Black Hole Coin Magnet", coins: 1000000, realUSD: 49.99, speedMod: 1.25, jumpMod: 1.40, coinMod: 2.2 },
  { id: 34, name: "Cosmic Reaper", perk: "Portal Jump Skip Floors", coins: 1120000, realUSD: 53.99, speedMod: 1.30, jumpMod: 1.45, coinMod: 1.8 },
  { id: 35, name: "Solar Phoenix", perk: "Rebirth After Fall (Free Revive)", coins: 1280000, realUSD: 56.99, speedMod: 1.28, jumpMod: 1.45, coinMod: 2.0 },
  { id: 36, name: "Titan World Crusher", perk: "Mega Super Jump (+50%)", coins: 1440000, realUSD: 59.99, speedMod: 1.15, jumpMod: 1.55, coinMod: 2.0 },
  { id: 37, name: "Galactic Pharaoh Ra", perk: "Sun Ray Aura & 4.0x Coins", coins: 1600000, realUSD: 63.99, speedMod: 1.25, jumpMod: 1.50, coinMod: 4.0 },
  { id: 38, name: "Infinity Sovereign", perk: "Omnipotent Cosmic Powers", coins: 2000000, realUSD: 66.99, speedMod: 1.40, jumpMod: 1.60, coinMod: 3.0 },
  { id: 39, name: "COSMIC CREATOR GOD", perk: "Supreme God Mode (1.8x All Stats)", coins: 4000000, realUSD: 100, speedMod: 1.50, jumpMod: 1.70, coinMod: 5.0 }
];
function drawExactHaroldFace(cx, f, blinkState, skinCol = "#f8c291", capCol = "#00d2d3", coatCol = "#e74c3c") {
  // Softer oval face
  cx.fillStyle = skinCol;
  cx.beginPath(); cx.ellipse(0, -14, 13, 13.5, 0, 0, Math.PI * 2); cx.fill();
  cx.fillStyle = capCol;
  cx.beginPath(); cx.arc(0, -18, 13, Math.PI, 0); cx.fill();
  cx.beginPath(); cx.ellipse(-f * 8, -17, 7, 4.5, -f * 0.2, 0, Math.PI * 2); cx.fill();
  // Hair bangs pulled up higher, tucked under the cap edge — kept clear of the eyebrow zone below
  cx.fillStyle = "#5c3d21";
  cx.beginPath(); cx.arc(f * 5, -22.5, 2.2, 0, Math.PI * 2); cx.arc(f * 1, -23, 2, 0, Math.PI * 2); cx.fill();

  // Elegant tapered eyebrows, sitting in a clear gap just above each eye
  cx.fillStyle = "#4a2f18";
  cx.beginPath();
  cx.moveTo(f * 2 - 7.3, -18.6);
  cx.quadraticCurveTo(f * 2 - 4.1, -20.8, f * 2 - 0.9, -18.9);
  cx.quadraticCurveTo(f * 2 - 4.1, -19.3, f * 2 - 7.3, -18.6);
  cx.closePath(); cx.fill();
  cx.beginPath();
  cx.moveTo(f * 2 + 0.9, -18.9);
  cx.quadraticCurveTo(f * 2 + 4.1, -20.8, f * 2 + 7.3, -18.6);
  cx.quadraticCurveTo(f * 2 + 4.1, -19.3, f * 2 + 0.9, -18.9);
  cx.closePath(); cx.fill();

  if (blinkState) {
    cx.strokeStyle = "#5c3d21"; cx.lineWidth = 2; cx.lineCap = "round";
    cx.beginPath(); cx.moveTo(f * 2 - 6.5, -15); cx.lineTo(f * 2 - 1, -15); cx.stroke();
    cx.beginPath(); cx.moveTo(f * 2 + 1, -15); cx.lineTo(f * 2 + 6.5, -15); cx.stroke();
  } else {
    // Smaller, neater eyes
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.ellipse(f * 2 - 4, -15, 2.4, 3.0, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#3498db"; cx.beginPath(); cx.arc(f * 2 - 3.5, -15, 1.5, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#000000"; cx.beginPath(); cx.arc(f * 2 - 3.5, -15, 0.85, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.arc(f * 2 - 4.1, -16, 0.55, 0, Math.PI * 2); cx.fill();

    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.ellipse(f * 2 + 4, -15, 2.4, 3.0, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#3498db"; cx.beginPath(); cx.arc(f * 2 + 4.5, -15, 1.5, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#000000"; cx.beginPath(); cx.arc(f * 2 + 4.5, -15, 0.85, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.arc(f * 2 + 3.9, -16, 0.55, 0, Math.PI * 2); cx.fill();
  }

  // Visible nose — short, centered, and crisp instead of a diagonal curve
  cx.strokeStyle = "rgba(150, 95, 55, 0.6)"; cx.lineWidth = 1.4; cx.lineCap = "round";
  cx.beginPath();
  cx.moveTo(f * 2, -13);
  cx.lineTo(f * 2, -9.6);
  cx.stroke();
  cx.fillStyle = "rgba(180, 110, 65, 0.5)";
  cx.beginPath(); cx.arc(f * 2, -9.3, 1.1, 0, Math.PI * 2); cx.fill();

  // Full lips — separate upper and lower lip with a visible mouth-line
  cx.fillStyle = "#c0392b";
  cx.beginPath();
  cx.moveTo(f * 2 - 4.2, -7.6);
  cx.quadraticCurveTo(f * 2 - 1.5, -9.2, f * 2, -8.2);
  cx.quadraticCurveTo(f * 2 + 1.5, -9.2, f * 2 + 4.2, -7.6);
  cx.quadraticCurveTo(f * 2, -4.6, f * 2 - 4.2, -7.6);
  cx.closePath(); cx.fill();
  cx.strokeStyle = "#7b241c"; cx.lineWidth = 0.6;
  cx.beginPath(); cx.moveTo(f * 2 - 4.2, -7.6); cx.quadraticCurveTo(f * 2, -8.6, f * 2 + 4.2, -7.6); cx.stroke();
}

// Reusable detailed face (eyebrows, blinking eyes, nose, mouth) for humanoid heroes —
// same quality level as Harold's face, parameterized so every hero can use their own colors.
function drawDetailedFace(cx, f, blinkState, skin, eyeColor, browColor, mouthColor) {
  skin = skin || "#f8c291"; eyeColor = eyeColor || "#3498db";
  browColor = browColor || "#5c3d21"; mouthColor = mouthColor || "#c0392b";

  // Softer, slightly tapered oval face
  cx.fillStyle = skin;
  cx.beginPath(); cx.ellipse(0, -14, 12.5, 13, 0, 0, Math.PI * 2); cx.fill();

  // Elegant tapered eyebrows — filled curved shapes, sitting close above the eyes
  cx.fillStyle = browColor;
  cx.beginPath();
  cx.moveTo(f * 2 - 7.1, -18.6);
  cx.quadraticCurveTo(f * 2 - 4, -20.7, f * 2 - 0.9, -18.9);
  cx.quadraticCurveTo(f * 2 - 4, -19.3, f * 2 - 7.1, -18.6);
  cx.closePath(); cx.fill();
  cx.beginPath();
  cx.moveTo(f * 2 + 0.9, -18.9);
  cx.quadraticCurveTo(f * 2 + 4, -20.7, f * 2 + 7.1, -18.6);
  cx.quadraticCurveTo(f * 2 + 4, -19.3, f * 2 + 0.9, -18.9);
  cx.closePath(); cx.fill();

  if (blinkState) {
    cx.strokeStyle = browColor; cx.lineWidth = 2; cx.lineCap = "round";
    cx.beginPath(); cx.moveTo(f * 2 - 6.5, -15); cx.lineTo(f * 2 - 1, -15); cx.stroke();
    cx.beginPath(); cx.moveTo(f * 2 + 1, -15); cx.lineTo(f * 2 + 6.5, -15); cx.stroke();
  } else {
    // Smaller, neater eyes
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.ellipse(f * 2 - 4, -15, 2.3, 2.9, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = eyeColor; cx.beginPath(); cx.arc(f * 2 - 3.5, -15, 1.45, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f * 2 - 3.5, -15, 0.8, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.arc(f * 2 - 4.1, -16, 0.5, 0, Math.PI * 2); cx.fill();

    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.ellipse(f * 2 + 4, -15, 2.3, 2.9, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = eyeColor; cx.beginPath(); cx.arc(f * 2 + 4.5, -15, 1.45, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f * 2 + 4.5, -15, 0.8, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = "#ffffff"; cx.beginPath(); cx.arc(f * 2 + 3.9, -16, 0.5, 0, Math.PI * 2); cx.fill();
  }

  // Visible nose — short, centered, and crisp instead of a diagonal curve
  cx.strokeStyle = "rgba(150, 95, 55, 0.55)"; cx.lineWidth = 1.2; cx.lineCap = "round";
  cx.beginPath();
  cx.moveTo(f * 2, -12.8);
  cx.lineTo(f * 2, -9.6);
  cx.stroke();
  cx.fillStyle = "rgba(180, 110, 65, 0.45)";
  cx.beginPath(); cx.arc(f * 2, -9.4, 1.0, 0, Math.PI * 2); cx.fill();

  // Full lips with a visible mouth-line
  cx.fillStyle = mouthColor;
  cx.beginPath();
  cx.moveTo(f * 2 - 4, -7.7);
  cx.quadraticCurveTo(f * 2 - 1.4, -9.1, f * 2, -8.2);
  cx.quadraticCurveTo(f * 2 + 1.4, -9.1, f * 2 + 4, -7.7);
  cx.quadraticCurveTo(f * 2, -4.9, f * 2 - 4, -7.7);
  cx.closePath(); cx.fill();
  cx.strokeStyle = "rgba(0,0,0,0.25)"; cx.lineWidth = 0.6;
  cx.beginPath(); cx.moveTo(f * 2 - 4, -7.7); cx.quadraticCurveTo(f * 2, -8.7, f * 2 + 4, -7.7); cx.stroke();
}

// Matches each hero's own torso/outfit color so the universal arm-draw step below looks consistent
const ARM_COLOR = { 0:"#2980b9", 1:"#34495e", 2:"#8b5a2b", 3:"#2d3436", 4:"#dfe6e9", 5:"#c0392b", 6:"#d35400", 7:"#dfe4ea", 8:"#8b1a1a", 9:"#6c5ce7", 10:"#3d1560", 11:"#f1c40f", 12:"#575fcf", 13:"#1b3a6b", 14:"#8395a7", 15:"#d8c397", 16:"#b7950b", 17:"#2ecc71", 18:"#1a1a2e", 19:"#ecf0f1", 20:"#f6e58d", 21:"#10ac84", 22:"#ffffff", 23:"#f5f6fa", 24:"#a0522d", 25:"#4a2c1a", 26:"#d4af37", 27:"#192a56", 28:"#5dade2", 29:"#111111", 30:"#2d3436", 31:"#f1c40f", 32:"#74b9ff", 33:"#240046", 34:"#000000", 35:"#eb2f06", 36:"#4a3728", 37:"#6c3483", 38:"#000c40", 39:"#1a0d2e" };

// 40 TA HAR XIL QAHARMONNI CHIZISH ENGINE
function renderCompleteHeroFigure(cx, h, f, walk, armSwing, isMainPlayer, blinkState) {
  cx.save();
  let id = h.id;
  switch(id) {
    case 0: // 0: Harold 3D King
      cx.fillStyle = "#5d4a3a"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#f5f0e6"; cx.fillRect(-f*6-6-walk, 22, 10, 5); cx.fillRect(f*4-5+walk, 22, 10, 5);
      cx.fillStyle = "#2980b9"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 5); cx.fill();
      cx.fillStyle = "#f5f0e6"; cx.fillRect(-3.5, -8, 7, 18);
      drawExactHaroldFace(cx, f, blinkState, "#f8c291", "#00d2d3", "#2980b9");
      break;

    case 1: // 1: Street Runner
      cx.fillStyle = "#1e272e"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#34495e"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#c68863"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#ecf0f1"; cx.fillRect(-10, -20, 20, 5);
      drawDetailedFace(cx, f, blinkState, "#c68863", "#2c3e50", "#2d1b12", "#a0522d");
      cx.fillStyle = "#ecf0f1"; cx.fillRect(-10, -20, 20, 5);
      break;

    case 2: // 2: Frost Eskimo
      cx.fillStyle = "#6b4a2f"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#8b5a2b"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 6); cx.fill();
      cx.fillStyle = "#f5f0e6"; cx.beginPath(); cx.arc(0, -14, 15, 0, Math.PI*2); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#e8b88a", "#3d2b1f", "#2c1e14", "#a0522d");
      break;

    case 3: // 3: Shadow Ninja
      cx.fillStyle = "#e74c3c"; cx.fillRect(-f*12, -14, 8, 16);
      cx.fillStyle = "#111"; cx.fillRect(-f*6-4-walk, 11, 6, 14); cx.fillRect(f*4-3+walk, 11, 6, 14);
      // Twin katana crossed on the back — drawn first so the torso paints over the crossing point.
      cx.save(); cx.translate(0, -8);
      cx.save(); cx.rotate(0.62);
      cx.fillStyle = "#dfe6e9"; cx.fillRect(-1.6, -27, 3.2, 30);
      cx.fillStyle = "#c0392b"; cx.fillRect(-4, 2, 8, 3);
      cx.fillStyle = "#111"; cx.fillRect(-2, 4, 4, 9);
      cx.restore();
      cx.save(); cx.rotate(-0.62);
      cx.fillStyle = "#dfe6e9"; cx.fillRect(-1.6, -27, 3.2, 30);
      cx.fillStyle = "#c0392b"; cx.fillRect(-4, 2, 8, 3);
      cx.fillStyle = "#111"; cx.fillRect(-2, 4, 4, 9);
      cx.restore();
      cx.restore();
      cx.fillStyle = "#2d3436"; cx.beginPath(); cx.roundRect(-13, -7, 26, 18, 3); cx.fill();
      cx.fillStyle = "#2d3436"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#111"; cx.fillRect(-8, -17, 16, 6);
      if (blinkState) {
        cx.strokeStyle = "#ff3838"; cx.lineWidth = 1.6; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-5,-14.5); cx.lineTo(f*2-1,-14.5); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-14.5); cx.lineTo(f*2+5,-14.5); cx.stroke();
      } else {
        cx.fillStyle = "#ff3838"; cx.shadowColor = "#ff3838"; cx.shadowBlur = 6;
        cx.fillRect(f*2-5.5, -16, 4, 3); cx.fillRect(f*2+1.5, -16, 4, 3); cx.shadowBlur = 0;
      }
      break;

    case 4: // 4: Cyber Robot Z-1
      cx.fillStyle = "#95a5a6"; cx.fillRect(-f*6-5-walk, 12, 7, 12); cx.fillRect(f*4-3+walk, 12, 7, 12);
      cx.fillStyle = "#dfe6e9"; cx.fillRect(-14, -6, 28, 18);
      cx.fillStyle = "#00cec9"; cx.fillRect(-6, -2, 12, 8);
      cx.fillStyle = "#b2bec3"; cx.fillRect(-12, -24, 24, 18);
      cx.fillStyle = "#0f2b2b"; cx.fillRect(-9, -19, 18, 8);
      if (blinkState) {
        cx.fillStyle = "#00cec9"; cx.fillRect(-7, -15.5, 14, 1.6);
      } else {
        cx.fillStyle = "#00cec9"; cx.shadowColor = "#00cec9"; cx.shadowBlur = 8;
        cx.fillRect(f*2-6.5, -17.5, 5, 5); cx.fillRect(f*2+1.5, -17.5, 5, 5); cx.shadowBlur = 0;
        cx.fillStyle = "#062e2e"; cx.fillRect(f*2-5, -16, 2, 2); cx.fillRect(f*2+3, -16, 2, 2);
      }
      cx.fillStyle = "#0984e3"; cx.fillRect(-2, -29, 4, 6);
      break;

    case 5: // 5: Ancient Samurai
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#c0392b"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#fad390", "#2d1b12", "#000", "#a04000");
      cx.fillStyle = "#c0392b"; cx.beginPath(); cx.arc(0, -17, 13, Math.PI, 0); cx.fill();
      cx.fillStyle = "#f1c40f"; cx.fillRect(-4, -26, 8, 10);
      break;

    case 6: // 6: Viking Berserk
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#d35400"; cx.beginPath(); cx.roundRect(-16, -8, 32, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#2d3436", "#c0630f", "#a04000");
      cx.fillStyle = "#e67e22"; cx.beginPath(); cx.arc(0, -8, 11, 0, Math.PI); cx.fill();
      cx.fillStyle = "#718093"; cx.beginPath(); cx.arc(0, -17, 12, Math.PI, 0); cx.fill();
      cx.fillStyle = "#fff"; cx.fillRect(-13, -25, 4, 9); cx.fillRect(9, -25, 4, 9);
      break;

    case 7: // 7: Astronaut X
      cx.fillStyle = "#57606f"; cx.fillRect(-f*12-4, -12, 8, 20);
      cx.fillStyle = "#ced6e0"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#dfe4ea"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 6); cx.fill();
      cx.fillStyle = "#70a1ff"; cx.beginPath(); cx.arc(0, -14, 14, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#2f3542"; cx.beginPath(); cx.arc(0, -14, 10, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#dfe6e9"; cx.lineWidth = 1.6; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-5,-14); cx.lineTo(f*2-1,-14); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-14); cx.lineTo(f*2+5,-14); cx.stroke();
      } else {
        cx.fillStyle = "#dfe6e9"; cx.beginPath(); cx.ellipse(f*2-3.5, -14, 2.2, 2.8, 0, 0, Math.PI*2); cx.ellipse(f*2+3.5, -14, 2.2, 2.8, 0, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#111"; cx.beginPath(); cx.arc(f*2-3.5, -14, 1.1, 0, Math.PI*2); cx.arc(f*2+3.5, -14, 1.1, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "rgba(255,255,255,0.45)"; cx.beginPath(); cx.arc(-4, -18, 2.6, 0, Math.PI*2); cx.fill();
      break;
case 8: // 8: Fire Demon Lord
      cx.fillStyle = "#2d3436"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#8b1a1a"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      cx.fillStyle = "#c0392b"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#3c1619"; cx.beginPath(); cx.moveTo(-10, -22); cx.lineTo(-4, -14); cx.lineTo(-14, -14); cx.fill();
      cx.beginPath(); cx.moveTo(10, -22); cx.lineTo(4, -14); cx.lineTo(14, -14); cx.fill();
      cx.fillStyle = "#fff200"; cx.fillRect(-5, -16, 3, 4); cx.fillRect(2, -16, 3, 4);
      break;

    case 9: // 9: Neon Cyberpunk
      cx.fillStyle = "#2d3436"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#6c5ce7"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#ffeaa7", "#00cec9", "#2d1b3d", "#6c5ce7");
      cx.fillStyle = "#00cec9"; cx.shadowColor = "#00cec9"; cx.shadowBlur = 10;
      cx.fillRect(-8, -17, 16, 5); cx.shadowBlur = 0;
      cx.fillStyle = "#fd79a8"; cx.fillRect(-4, -26, 8, 10);
      break;

    case 10: // 10: Skeleton Reaper
      cx.fillStyle = "#000"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#3d1560"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 5); cx.fill();
      cx.fillStyle = "#dfe6e9"; cx.beginPath(); cx.arc(0, -14, 11, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#9b59b6"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+6,-15); cx.stroke();
      } else {
        cx.fillStyle = "#9b59b6"; cx.shadowColor = "#9b59b6"; cx.shadowBlur = 7;
        cx.beginPath(); cx.arc(f*2-4, -15, 3, 0, Math.PI*2); cx.arc(f*2+4, -15, 3, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#000"; cx.beginPath(); cx.moveTo(0, -13); cx.lineTo(-2, -10); cx.lineTo(2, -10); cx.fill();
      break;

    case 11: // 11: Golden Pharaoh
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#f1c40f"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#e8a86c", "#1e3a5f", "#3d2b1f", "#a04000");
      cx.fillStyle = "#3498db"; cx.fillRect(-12, -26, 24, 10);
      cx.fillStyle = "#f39c12"; cx.fillRect(-6, -30, 12, 6);
      break;

    case 12: // 12: Wizard of Arcana
      cx.fillStyle = "#1e272e"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#575fcf"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#575fcf", "#dfe6e9", "#c0392b");
      cx.fillStyle = "#3c40c6"; cx.beginPath(); cx.moveTo(-14, -18); cx.lineTo(0, -34); cx.lineTo(14, -18); cx.fill();
      cx.fillStyle = "#ffd32a"; cx.beginPath(); cx.arc(0, -26, 3, 0, Math.PI*2); cx.fill();
      break;

    case 13: // 13: Pirate Captain
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#1b3a6b"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      cx.fillStyle = "#fad390"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.strokeStyle = "#5c3d21"; cx.lineWidth = 1.2;
      cx.beginPath(); cx.arc(f*2+4, -19, 3, 1.2*Math.PI, 2.2*Math.PI); cx.stroke();
      if (blinkState) {
        cx.strokeStyle = "#5c3d21"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+7,-15); cx.stroke();
      } else {
        cx.fillStyle = "#fff"; cx.beginPath(); cx.ellipse(f*2+4, -15, 3, 4, 0, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#5c3d21"; cx.beginPath(); cx.arc(f*2+4.5, -15, 2, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f*2+4.5, -15, 1.1, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "#c0392b"; cx.beginPath(); cx.arc(f*2, -8, 3.2, 0, Math.PI); cx.fill();
      cx.fillStyle = "#111"; cx.beginPath(); cx.arc(-4, -15, 3, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#111"; cx.fillRect(-14, -22, 28, 6); cx.fillRect(-8, -28, 16, 8);
      break;

    case 14: // 14: Galactic Alien
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#8395a7"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 5); cx.fill();
      cx.fillStyle = "#a4b0be"; cx.beginPath(); cx.ellipse(0, -14, 14, 11, 0, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#4a5a63"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-8,-15); cx.lineTo(f*2-2,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+2,-15); cx.lineTo(f*2+8,-15); cx.stroke();
      } else {
        cx.fillStyle = "#2ecc71"; cx.shadowColor = "#2ecc71"; cx.shadowBlur = 6;
        cx.beginPath(); cx.ellipse(f*2-5, -15, 4, 6, -0.2, 0, Math.PI*2); cx.ellipse(f*2+5, -15, 4, 6, 0.2, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
        cx.fillStyle = "#0b3d24"; cx.beginPath(); cx.ellipse(f*2-5, -15, 1.6, 2.6, -0.2, 0, Math.PI*2); cx.ellipse(f*2+5, -15, 1.6, 2.6, 0.2, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "#5d6b73"; cx.fillRect(f*2-2, -8, 4, 1.4);
      break;

    case 15: // 15: Desert Assassin
      cx.fillStyle = "#c9a876"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#d8c397"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#c68863"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#4a3728"; cx.fillRect(-12, -22, 24, 16);
      cx.fillStyle = "#2c1e14"; cx.fillRect(-8, -18, 16, 6);
      if (blinkState) {
        cx.strokeStyle = "#2c1e14"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-16); cx.lineTo(f*2-1,-16); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-16); cx.lineTo(f*2+6,-16); cx.stroke();
      } else {
        cx.fillStyle = "#fff"; cx.beginPath(); cx.ellipse(f*2-3.5, -16, 2.6, 3.2, 0, 0, Math.PI*2); cx.ellipse(f*2+3.5, -16, 2.6, 3.2, 0, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#3d2b1f"; cx.beginPath(); cx.arc(f*2-3.5, -16, 1.7, 0, Math.PI*2); cx.arc(f*2+3.5, -16, 1.7, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f*2-3.5, -16, 0.9, 0, Math.PI*2); cx.arc(f*2+3.5, -16, 0.9, 0, Math.PI*2); cx.fill();
      }
      break;

    case 16: // 16: Iron Mech Golem
      cx.fillStyle = "#8b6914"; cx.fillRect(-f*6-6-walk, 10, 10, 14); cx.fillRect(f*4-4+walk, 10, 10, 14);
      cx.fillStyle = "#b7950b"; cx.beginPath(); cx.roundRect(-17, -8, 34, 22, 2); cx.fill();
      cx.fillStyle = "#6e5010"; cx.fillRect(-12, -24, 24, 16);
      if (blinkState) {
        cx.fillStyle = "#f39c12"; cx.fillRect(-8, -16.5, 16, 1.6);
      } else {
        cx.fillStyle = "#f39c12"; cx.shadowColor = "#f39c12"; cx.shadowBlur = 8;
        cx.fillRect(f*2-7, -18.5, 5.5, 5); cx.fillRect(f*2+1.5, -18.5, 5.5, 5); cx.shadowBlur = 0;
      }
      break;

    case 17: // 17: Emerald Elf Archer
      cx.fillStyle = "#27ae60"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#2ecc71"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#0b6e4f", "#5c3d21", "#a0522d");
      cx.fillStyle = "#10ac84"; cx.beginPath(); cx.moveTo(-12, -18); cx.lineTo(0, -28); cx.lineTo(12, -18); cx.fill();
      cx.fillStyle = "#f8c291"; cx.beginPath(); cx.moveTo(-12, -15); cx.lineTo(-18, -20); cx.lineTo(-12, -12); cx.fill();
      break;

    case 18: // 18: Blood Vampire
      cx.fillStyle = "#111"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#1a1a2e"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#f5f6fa"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.strokeStyle = "#2d2d3a"; cx.lineWidth = 1.2;
      cx.beginPath(); cx.arc(f*2-4, -19, 3, 0.8*Math.PI, 1.8*Math.PI); cx.stroke();
      cx.beginPath(); cx.arc(f*2+4, -19, 3, 1.2*Math.PI, 2.2*Math.PI); cx.stroke();
      if (blinkState) {
        cx.strokeStyle = "#2d2d3a"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-7,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+7,-15); cx.stroke();
      } else {
        cx.fillStyle = "#ff3838"; cx.shadowColor = "#ff3838"; cx.shadowBlur = 5;
        cx.beginPath(); cx.arc(f*2-4, -15, 2.3, 0, Math.PI*2); cx.arc(f*2+4, -15, 2.3, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f*2-4, -15, 1, 0, Math.PI*2); cx.arc(f*2+4, -15, 1, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#8b0000"; cx.beginPath(); cx.arc(f*2, -8, 3, 0, Math.PI); cx.fill();
      cx.fillStyle = "#fff"; cx.beginPath(); cx.moveTo(f*2-2,-8); cx.lineTo(f*2-1,-5); cx.lineTo(f*2,-8); cx.fill();
      cx.beginPath(); cx.moveTo(f*2+2,-8); cx.lineTo(f*2+1,-5); cx.lineTo(f*2,-8); cx.fill();
      cx.fillStyle = "#8b0000"; cx.beginPath(); cx.moveTo(-16, -10); cx.lineTo(-24, -20); cx.lineTo(-16, -2); cx.fill();
      cx.fillStyle = "#c0392b"; cx.fillRect(-4, -10, 8, 3);
      break;

    case 19: // 19: Royal King Arthur
      cx.fillStyle = "#2c3e50"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#ecf0f1"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 5); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#2980b9", "#8b5a2b", "#a0522d");
      cx.fillStyle = "#f1c40f"; cx.beginPath(); cx.moveTo(-12, -18); cx.lineTo(-12, -26); cx.lineTo(-6, -21); cx.lineTo(0, -28); cx.lineTo(6, -21); cx.lineTo(12, -26); cx.lineTo(12, -18); cx.fill();
      break;

    case 20: // 20: Thunder Zeus
      cx.fillStyle = "#dff9fb"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#f6e58d"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#0984e3", "#ecf0f1", "#c0392b");
      cx.fillStyle = "#ffffff"; cx.beginPath(); cx.arc(0, -8, 10, 0, Math.PI); cx.fill();
      cx.fillStyle = "#f9ca24"; cx.beginPath(); cx.moveTo(0, -24); cx.lineTo(4, -18); cx.lineTo(0, -18); cx.lineTo(3, -12); cx.fill();
      break;

    case 21: // 21: Diver Aquaman
      cx.fillStyle = "#0abde3"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#10ac84"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 6); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#0abde3", "#5c3d21", "#c0392b");
      cx.strokeStyle = "#ee5253"; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, -14, 14, 0, Math.PI*2); cx.stroke();
      cx.fillStyle = "#00d2d3"; cx.fillRect(-6, -21, 12, 4);
      break;

    case 22: // 22: Karate Master
      cx.fillStyle = "#2d3436"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#ffffff"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#000000"; cx.fillRect(-14, 4, 28, 4);
      drawDetailedFace(cx, f, blinkState, "#fad390", "#3d2b1f", "#e8e8e8", "#a04000");
      cx.fillStyle = "#eb4d4b"; cx.fillRect(-10, -20, 20, 4);
      break;

    case 23: // 23: Mad Scientist
      cx.fillStyle = "#535c68"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#f5f6fa"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#ffeaa7"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#6ab04c"; cx.fillRect(-11, -18, 22, 3);
      if (blinkState) {
        cx.strokeStyle = "#2d3436"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+6,-15); cx.stroke();
      } else {
        cx.fillStyle = "#dff9fb"; cx.beginPath(); cx.arc(f*2-4, -15, 3.4, 0, Math.PI*2); cx.arc(f*2+4, -15, 3.4, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#6ab04c"; cx.beginPath(); cx.arc(f*2-4, -15, 1.8, 0, Math.PI*2); cx.arc(f*2+4, -15, 1.8, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#111"; cx.beginPath(); cx.arc(f*2-4, -15, 0.9, 0, Math.PI*2); cx.arc(f*2+4, -15, 0.9, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "#2d3436"; cx.beginPath(); cx.arc(f*2, -9, 3, 0, Math.PI); cx.fill();
      cx.fillStyle = "#dff9fb"; cx.beginPath(); cx.arc(0, -25, 8, 0, Math.PI*2); cx.fill();
      break;

    case 24: // 24: Steampunk Aviator
      cx.fillStyle = "#795548"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#a0522d"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#f8c291"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#cd853f"; cx.beginPath(); cx.arc(0, -18, 13, Math.PI, 0); cx.fill();
      cx.fillStyle = "#8b6914"; cx.beginPath(); cx.arc(f*2-4, -15, 4.2, 0, Math.PI*2); cx.arc(f*2+4, -15, 4.2, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#2d1b12"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-15); cx.lineTo(f*2-2,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+2,-15); cx.lineTo(f*2+6,-15); cx.stroke();
      } else {
        cx.fillStyle = "#cfe8f7"; cx.beginPath(); cx.arc(f*2-4, -15, 2.8, 0, Math.PI*2); cx.arc(f*2+4, -15, 2.8, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#2d1b12"; cx.beginPath(); cx.arc(f*2-4, -15, 1.3, 0, Math.PI*2); cx.arc(f*2+4, -15, 1.3, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "#8b5a2b"; cx.beginPath(); cx.arc(f*2, -9, 3, 0, Math.PI); cx.fill();
      break;

    case 25: // 25: Lava Beast
      cx.fillStyle = "#3d2317"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#4a2c1a"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      cx.fillStyle = "#5c3a24"; cx.beginPath(); cx.arc(0, -14, 13, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#ff6b1a"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-16); cx.lineTo(f*2-1,-16); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-16); cx.lineTo(f*2+6,-16); cx.stroke();
      } else {
        cx.fillStyle = "#ffb01a"; cx.shadowColor = "#ff6b1a"; cx.shadowBlur = 9;
        cx.beginPath(); cx.arc(f*2-4, -16, 2.6, 0, Math.PI*2); cx.arc(f*2+4, -16, 2.6, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#ff6b1a"; cx.shadowColor = "#ff6b1a"; cx.shadowBlur = 7;
      cx.beginPath(); cx.arc(f*2, -9, 4, 0, Math.PI); cx.fill(); cx.shadowBlur = 0;
      break;

    case 26: // 26: Anubis God of Death
      cx.fillStyle = "#1e272e"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#d4af37"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#1e272e"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#1e272e"; cx.beginPath(); cx.ellipse(f*7, -11, 7, 3.4, 0, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#000"; cx.beginPath(); cx.arc(f*13, -11, 1.5, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#f1c40f"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-16); cx.lineTo(f*2-1,-16); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-16); cx.lineTo(f*2+6,-16); cx.stroke();
      } else {
        cx.fillStyle = "#f1c40f"; cx.shadowColor = "#f1c40f"; cx.shadowBlur = 6;
        cx.beginPath(); cx.ellipse(f*2-4, -16, 2.4, 2, 0, 0, Math.PI*2); cx.ellipse(f*2+4, -16, 2.4, 2, 0, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#f1c40f"; cx.beginPath(); cx.moveTo(-10, -18); cx.lineTo(-14, -32); cx.lineTo(-4, -18); cx.fill();
      cx.beginPath(); cx.moveTo(10, -18); cx.lineTo(14, -32); cx.lineTo(4, -18); cx.fill();
      break;

    case 27: // 27: Heavy SWAT Officer
      cx.fillStyle = "#2f3640"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#192a56"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f8c291", "#2f3640", "#3d2b1f", "#a0522d");
      cx.fillStyle = "#2f3640"; cx.beginPath(); cx.arc(0, -19, 13, Math.PI, 0); cx.fill();
      cx.fillStyle = "#00a8ff"; cx.fillRect(-8, -21, 16, 3);
      break;

    case 28: // 28: Neon Valkyrie
      cx.fillStyle = "#3498db"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#5dade2"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 6); cx.fill();
      drawDetailedFace(cx, f, blinkState, "#f5cd79", "#ff6b9d", "#d4af37", "#c0392b");
      cx.fillStyle = "#ff6b9d"; cx.beginPath(); cx.moveTo(-14, -18); cx.lineTo(-24, -28); cx.lineTo(-12, -12); cx.fill();
      cx.beginPath(); cx.moveTo(14, -18); cx.lineTo(24, -28); cx.lineTo(12, -12); cx.fill();
      break;

    case 29: // 29: Matrix Hacker
      cx.fillStyle = "#000000"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#111111"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#ffeaa7"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#0a1a0a"; cx.beginPath(); cx.arc(0, -15, 12, Math.PI, 0); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#00ff00"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+6,-15); cx.stroke();
      } else {
        cx.fillStyle = "#00ff00"; cx.shadowColor = "#00ff00"; cx.shadowBlur = 9;
        cx.beginPath(); cx.arc(f*2-4, -15, 2.4, 0, Math.PI*2); cx.arc(f*2+4, -15, 2.4, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      break;

    case 30: // 30: Dark Knight Vigilante
      cx.fillStyle = "#111111"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#2d3436"; cx.beginPath(); cx.roundRect(-15, -8, 30, 20, 4); cx.fill();
      cx.fillStyle = "#fad390"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#111111"; cx.beginPath(); cx.arc(0, -16, 13, Math.PI, 0); cx.fill();
      cx.fillStyle = "#111111"; cx.fillRect(-13, -16, 26, 6);
      if (blinkState) {
        cx.strokeStyle = "#7ef9ff"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-13); cx.lineTo(f*2-1,-13); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-13); cx.lineTo(f*2+6,-13); cx.stroke();
      } else {
        cx.fillStyle = "#7ef9ff"; cx.shadowColor = "#7ef9ff"; cx.shadowBlur = 7;
        cx.beginPath(); cx.ellipse(f*2-4.5, -13, 3, 1.8, 0, 0, Math.PI*2); cx.ellipse(f*2+4.5, -13, 3, 1.8, 0, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#2d1b12"; cx.beginPath(); cx.arc(f*2, -7, 3, 0, Math.PI); cx.fill();
      cx.fillStyle = "#111111";
      cx.beginPath(); cx.moveTo(-10, -20); cx.lineTo(-10, -29); cx.lineTo(-4, -20); cx.fill();
      cx.beginPath(); cx.moveTo(10, -20); cx.lineTo(10, -29); cx.lineTo(4, -20); cx.fill();
      break;

    case 31: // 31: Golden Buddha
      cx.fillStyle = "#e58e26"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#f1c40f"; cx.beginPath(); cx.roundRect(-16, -8, 32, 22, 6); cx.fill();
      cx.fillStyle = "#f39c12"; cx.beginPath(); cx.arc(0, -14, 13, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#d68910"; cx.beginPath(); cx.arc(0, -22, 9, Math.PI, 0); cx.fill();
      cx.strokeStyle = "#8b5a08"; cx.lineWidth = 1.6; cx.lineCap = "round";
      if (blinkState) {
        cx.beginPath(); cx.moveTo(f*2-6.5,-15); cx.lineTo(f*2-1.5,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1.5,-15); cx.lineTo(f*2+6.5,-15); cx.stroke();
      } else {
        cx.beginPath(); cx.arc(f*2-4, -16, 3, 0.15*Math.PI, 0.85*Math.PI); cx.stroke();
        cx.beginPath(); cx.arc(f*2+4, -16, 3, 0.15*Math.PI, 0.85*Math.PI); cx.stroke();
      }
      cx.fillStyle = "#fff"; cx.shadowColor = "#fff"; cx.shadowBlur = 6;
      cx.beginPath(); cx.arc(0, -20, 1.8, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      cx.strokeStyle = "#8b5a08"; cx.lineWidth = 1.4;
      cx.beginPath(); cx.arc(f*2, -10, 3.4, 0.1*Math.PI, 0.9*Math.PI); cx.stroke();
      break;

    case 32: // 32: Cyber Glitch Phantom
      cx.fillStyle = "#5dade2"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#74b9ff"; cx.beginPath(); cx.roundRect(-14, -8, 28, 20, 4); cx.fill();
      cx.fillStyle = "#dff9fb"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#2c6fa8"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+6,-15); cx.stroke();
      } else {
        cx.fillStyle = "#ff3838"; cx.fillRect(f*2-6.5, -16.5, 5, 3);
        cx.fillStyle = "#00e5ff"; cx.fillRect(f*2+1.5, -16.5, 5, 3);
        cx.fillStyle = "#2c6fa8"; cx.fillRect(f*2-5.5, -15.6, 2, 1.4); cx.fillRect(f*2+2.5, -15.6, 2, 1.4);
      }
      cx.fillStyle = "#2c6fa8"; cx.fillRect(f*2-3, -9, 6, 1.6);
      break;

    case 33: // 33: Nebula Empress
      cx.fillStyle = "#1a0033"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#240046"; cx.beginPath(); cx.roundRect(-15, -8, 30, 21, 7); cx.fill();
      cx.fillStyle = "#e056fd"; cx.fillRect(-15, 6, 30, 5);
      drawDetailedFace(cx, f, blinkState, "#c89ae0", "#e056fd", "#5a2d82", "#8b2f6b");
      cx.fillStyle = "#7b2cbf"; cx.beginPath(); cx.moveTo(-13, -19); cx.lineTo(-9, -30); cx.lineTo(-3, -20); cx.fill();
      cx.beginPath(); cx.moveTo(13, -19); cx.lineTo(9, -30); cx.lineTo(3, -20); cx.fill();
      cx.fillStyle = "#e056fd"; cx.shadowColor = "#e056fd"; cx.shadowBlur = 10;
      cx.beginPath(); cx.arc(f*16, -6, 5, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#0d0018"; cx.beginPath(); cx.arc(f*16, -6, 2.4, 0, Math.PI*2); cx.fill();
      cx.shadowBlur = 0;
      break;

    case 34: // 34: Cosmic Reaper
      cx.fillStyle = "#050510"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#12122a"; cx.beginPath(); cx.roundRect(-15, -8, 30, 21, 6); cx.fill();
      cx.fillStyle = "#1c1c3a"; cx.beginPath(); cx.arc(0, -14, 13, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#05050f"; cx.beginPath(); cx.arc(0, -13, 9.5, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#00d2ff"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-5,-14); cx.lineTo(f*2-1,-14); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-14); cx.lineTo(f*2+5,-14); cx.stroke();
      } else {
        cx.fillStyle = "#00d2ff"; cx.shadowColor = "#00d2ff"; cx.shadowBlur = 7;
        cx.beginPath(); cx.arc(f*2-3.5, -14, 2.1, 0, Math.PI*2); cx.arc(f*2+3.5, -14, 2.1, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.strokeStyle = "#7f8fa6"; cx.lineWidth = 2; cx.lineCap = "round";
      cx.beginPath(); cx.moveTo(f*13, 10); cx.lineTo(f*13, -24); cx.stroke();
      cx.strokeStyle = "#00d2ff"; cx.lineWidth = 2.5;
      cx.beginPath(); cx.arc(f*13, -24, 9, Math.PI*1.05, Math.PI*1.85); cx.stroke();
      break;

    case 35: // 35: Solar Phoenix
      cx.fillStyle = "#b83100"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#ff9f1a"; cx.shadowColor = "#ff6b00"; cx.shadowBlur = 9;
      cx.beginPath(); cx.moveTo(-14, -14); cx.lineTo(-27, -26); cx.lineTo(-24, -8); cx.lineTo(-13, -4); cx.fill();
      cx.beginPath(); cx.moveTo(14, -14); cx.lineTo(27, -26); cx.lineTo(24, -8); cx.lineTo(13, -4); cx.fill();
      cx.shadowBlur = 0;
      cx.fillStyle = "#eb2f06"; cx.beginPath(); cx.roundRect(-14, -8, 28, 21, 5); cx.fill();
      cx.fillStyle = "#f6b93b"; cx.fillRect(-14, 5, 28, 4);
      cx.fillStyle = "#ffb142"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#8b1a00"; cx.lineWidth = 1.8; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-5,-15); cx.lineTo(f*2-1,-15); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-15); cx.lineTo(f*2+5,-15); cx.stroke();
      } else {
        cx.fillStyle = "#fff200"; cx.shadowColor = "#fff200"; cx.shadowBlur = 6;
        cx.beginPath(); cx.arc(f*2-4, -15, 2.3, 0, Math.PI*2); cx.arc(f*2+4, -15, 2.3, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#8b1a00"; cx.beginPath(); cx.arc(f*2-4, -15, 1, 0, Math.PI*2); cx.arc(f*2+4, -15, 1, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#8b1a00"; cx.beginPath(); cx.arc(f*2, -8, 3, 0, Math.PI); cx.fill();
      cx.fillStyle = "#fff200"; cx.beginPath(); cx.moveTo(-7, -21); cx.lineTo(0, -31); cx.lineTo(7, -21); cx.fill();
      break;

    case 36: // 36: Titan Crusher
      cx.fillStyle = "#3a2a1d"; cx.fillRect(-f*7-6-walk, 10, 10, 15); cx.fillRect(f*4-4+walk, 10, 10, 15);
      cx.fillStyle = "#4a3728"; cx.beginPath(); cx.roundRect(-17, -8, 34, 21, 5); cx.fill();
      cx.fillStyle = "#ff4800"; cx.shadowColor = "#ff4800"; cx.shadowBlur = 7;
      cx.fillRect(-9, -2, 18, 3); cx.fillRect(-3, -6, 5, 10); cx.shadowBlur = 0;
      cx.fillStyle = "#6e5540"; cx.beginPath(); cx.arc(0, -15, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#4a3728"; cx.beginPath(); cx.moveTo(-12, -22); cx.lineTo(-8, -30); cx.lineTo(-3, -21); cx.fill();
      cx.beginPath(); cx.moveTo(12, -22); cx.lineTo(8, -30); cx.lineTo(3, -21); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#ff4800"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-16); cx.lineTo(f*2-1,-16); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-16); cx.lineTo(f*2+6,-16); cx.stroke();
      } else {
        cx.fillStyle = "#ff8c1a"; cx.shadowColor = "#ff4800"; cx.shadowBlur = 8;
        cx.beginPath(); cx.arc(f*2-4, -16, 2.6, 0, Math.PI*2); cx.arc(f*2+4, -16, 2.6, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#2a1c12"; cx.beginPath(); cx.arc(f*2, -9, 3.4, 0, Math.PI); cx.fill();
      break;

    case 37: // 37: Galactic Pharaoh
      cx.fillStyle = "#4a1a6b"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#6c3483"; cx.beginPath(); cx.roundRect(-15, -8, 30, 21, 5); cx.fill();
      cx.fillStyle = "#f1c40f"; cx.fillRect(-15, -8, 30, 5);
      cx.fillStyle = "#ffd32a"; cx.beginPath(); cx.arc(0, -14, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#f1c40f"; cx.fillRect(-14, -22, 28, 9);
      cx.fillStyle = "#4a1a6b"; cx.fillRect(-14, -20, 3, 12); cx.fillRect(11, -20, 3, 12);
      cx.fillStyle = "#ffea00"; cx.shadowColor = "#ffea00"; cx.shadowBlur = 10;
      cx.beginPath(); cx.arc(0, -26, 5, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      drawDetailedFace(cx, f, blinkState, "#ffd32a", "#4a1a6b", "#3d2b1f", "#8b4a00");
      break;

    case 38: // 38: Infinity Sovereign
      cx.fillStyle = "#000826"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#000c40"; cx.beginPath(); cx.roundRect(-15, -8, 30, 21, 6); cx.fill();
      cx.fillStyle = "#00f0ff"; cx.shadowColor = "#00f0ff"; cx.shadowBlur = 9;
      cx.beginPath(); cx.arc(0, 1, 4.5, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      cx.strokeStyle = "#4a3fb5"; cx.lineWidth = 1.6;
      cx.beginPath(); cx.ellipse(0, 1, 15, 5, 0, 0, Math.PI*2); cx.stroke();
      cx.fillStyle = "#2d1b6b"; cx.beginPath(); cx.arc(0, -15, 12, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#4a3fb5"; cx.beginPath(); cx.moveTo(-11, -21); cx.lineTo(-14, -32); cx.lineTo(-4, -22); cx.fill();
      cx.beginPath(); cx.moveTo(11, -21); cx.lineTo(14, -32); cx.lineTo(4, -22); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#00f0ff"; cx.lineWidth = 2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-16); cx.lineTo(f*2-1,-16); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-16); cx.lineTo(f*2+6,-16); cx.stroke();
      } else {
        cx.fillStyle = "#00f0ff"; cx.shadowColor = "#00f0ff"; cx.shadowBlur = 9;
        cx.beginPath(); cx.ellipse(f*2-4, -16, 2.8, 2.2, 0, 0, Math.PI*2); cx.ellipse(f*2+4, -16, 2.8, 2.2, 0, 0, Math.PI*2); cx.fill();
        cx.shadowBlur = 0;
      }
      cx.fillStyle = "#00f0ff"; cx.shadowColor = "#00f0ff"; cx.shadowBlur = 7;
      cx.beginPath(); cx.arc(0, -27, 2.6, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      break;

    case 39: // 39: COSMIC CREATOR GOD
      cx.fillStyle = "#120820"; cx.fillRect(-f*6-5-walk, 10, 8, 14); cx.fillRect(f*4-4+walk, 10, 8, 14);
      cx.fillStyle = "#1a0d2e"; cx.beginPath(); cx.roundRect(-15, -8, 30, 21, 6); cx.fill();
      cx.fillStyle = "#ff007f"; cx.shadowColor = "#ff007f"; cx.shadowBlur = 10;
      cx.beginPath(); cx.arc(0, 1, 4.5, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      // Radiant halo behind the head
      cx.fillStyle = "rgba(255,242,0,0.30)"; cx.beginPath(); cx.arc(0, -15, 17, 0, Math.PI*2); cx.fill();
      cx.fillStyle = "#fff200"; cx.shadowColor = "#fff200"; cx.shadowBlur = 14;
      cx.beginPath(); cx.arc(0, -15, 12.5, 0, Math.PI*2); cx.fill(); cx.shadowBlur = 0;
      cx.fillStyle = "#7a4bd6"; cx.beginPath(); cx.moveTo(-11, -22); cx.lineTo(-13, -33); cx.lineTo(-4, -23); cx.fill();
      cx.beginPath(); cx.moveTo(11, -22); cx.lineTo(13, -33); cx.lineTo(4, -23); cx.fill();
      if (blinkState) {
        cx.strokeStyle = "#5a1030"; cx.lineWidth = 2.2; cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(f*2-6,-17); cx.lineTo(f*2-1,-17); cx.stroke();
        cx.beginPath(); cx.moveTo(f*2+1,-17); cx.lineTo(f*2+6,-17); cx.stroke();
      } else {
        cx.fillStyle = "#ff007f"; cx.beginPath(); cx.ellipse(f*2-4, -17, 2.8, 3.2, 0, 0, Math.PI*2); cx.ellipse(f*2+4, -17, 2.8, 3.2, 0, 0, Math.PI*2); cx.fill();
        cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(f*2-4, -17.6, 1, 0, Math.PI*2); cx.arc(f*2+4, -17.6, 1, 0, Math.PI*2); cx.fill();
      }
      cx.fillStyle = "#c0392b"; cx.beginPath(); cx.arc(f*2, -10, 3.2, 0, Math.PI); cx.fill();
      break;
  }

  // Universal arms: every hero gets swinging arms in their own outfit color, drawn on top of the
  // torso/head so they read correctly regardless of which case above just ran. Robot/mech-type
  // heroes get slightly thicker limbs; everyone else gets normal human-proportioned arms.
  // Shoulders sit right at the torso's actual edge (not buried inside it) so the arm visibly
  // connects to the body instead of floating out of the chest when it swings. The sleeve is the
  // outfit color; the hand/fingers are a separate skin (or metal, for robots) tone, not the
  // jacket color, so fingers actually read as fingers.
  let armCol = ARM_COLOR[id] || "#2c3e50";
  let isMech = (id === 4 || id === 16 || id === 36);
  let armW = isMech ? 8 : 6;
  let handCol = isMech ? "#ecf0f1" : "#e8b48a";
  let fingerCol = isMech ? "#7f8c8d" : "#c9895f";
  let swingRad = (armSwing / 7) * 0.5; // radians of shoulder swing at typical walk amplitude
  const drawArmWithHand = (shoulderX, shoulderY, angle) => {
    cx.save();
    cx.translate(shoulderX, shoulderY);
    cx.rotate(angle);
    // Sleeve (upper arm) — outfit color.
    cx.fillStyle = armCol;
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(-armW / 2, 0, armW, 9, armW / 2); else cx.rect(-armW / 2, 0, armW, 9);
    cx.fill();
    // Hand — skin/metal tone, clearly a different color from the sleeve.
    cx.fillStyle = handCol;
    cx.beginPath(); cx.arc(0, 12, armW / 2 + 0.7, 0, Math.PI * 2); cx.fill();
    // Fingers — a darker shade of the hand tone, not black, so they blend in as fingers.
    cx.strokeStyle = fingerCol; cx.lineWidth = 1; cx.lineCap = "round";
    for (let i = -1; i <= 1; i++) {
      cx.beginPath(); cx.moveTo(i * 1.6, 12 + armW / 2 - 1.2); cx.lineTo(i * 1.6, 12 + armW / 2 + 1.9); cx.stroke();
    }
    cx.restore();
  };
  // Shoulders anchored at the torso's edge (+/-15 is the torso's outer edge in every case above),
  // staggered slightly front/back like a real pair of shoulders in a 3/4 view.
  drawArmWithHand(-f * 15, -3, f * swingRad * 0.72);
  drawArmWithHand(f * 13, -3, -f * swingRad);

  cx.restore();
}
function drawHeroAvatarCanvas(cv, h) {
  let c = cv.getContext("2d");
  c.clearRect(0, 0, 68, 68); c.save(); c.translate(34, 46); c.scale(0.85, 0.85);
  renderCompleteHeroFigure(c, h, 1, 0, 0, false, false);
  c.restore();
}

let shopBuilt = false;
const shopCardRefs = {}; // hero id -> { priceEl, actionsEl }

function buildShopOnce() {
  const cont = document.getElementById("shop-items-container");
  cont.innerHTML = "";
  HEROES.forEach(h => {
    try {
      let card = document.createElement("div"); card.className = "hero-card";
      let avBox = document.createElement("div"); avBox.className = "hero-avatar-box";
      if (HERO_ART[h.id]) {
        let img = document.createElement("img");
        img.src = HERO_ART[h.id];
        img.loading = "lazy"; img.decoding = "async";
        img.style.cssText = "width:100%; height:100%; object-fit:cover; display:block;";
        img.alt = h.name;
        avBox.appendChild(img);
      } else {
        let cv = document.createElement("canvas"); cv.width = 68; cv.height = 68;
        drawHeroAvatarCanvas(cv, h); avBox.appendChild(cv);
      }

      let info = document.createElement("div"); info.className = "hero-info";
      let nameEl = document.createElement("div"); nameEl.className = "hero-name";
      nameEl.style.color = "#f1c40f"; nameEl.innerText = h.name;
      let perkEl = document.createElement("div"); perkEl.className = "hero-perk";
      perkEl.innerText = "⚡ " + h.perk;
      let priceEl = document.createElement("div"); priceEl.className = "hero-price";
      info.appendChild(nameEl); info.appendChild(perkEl); info.appendChild(priceEl);

      let actions = document.createElement("div"); actions.className = "hero-actions";

      card.appendChild(avBox); card.appendChild(info); card.appendChild(actions);
      cont.appendChild(card);
      shopCardRefs[h.id] = { priceEl, actionsEl: actions };
    } catch (err) { console.error("Hero card build error (skipped):", h && h.id, err); }
  });
  shopBuilt = true;
}

function renderShop() {
  updateCoinsUI();
  if (!shopBuilt) buildShopOnce();
  const t = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];

  HEROES.forEach(h => {
    try {
      const refs = shopCardRefs[h.id];
      if (!refs) return;
      let isOwned = ownedHeroes.includes(h.id), isEquipped = currentHeroId === h.id;

      refs.priceEl.innerText = isOwned
        ? t.unlocked
        : '🪙 ' + h.coins.toLocaleString() + ' or 💵 $' + h.realUSD;

      const actions = refs.actionsEl;
      actions.innerHTML = "";
      if (isEquipped) {
        let b = document.createElement("button"); b.style.cssText = "padding:7px 10px; border-radius:6px; font-weight:bold; background:#2ecc71; color:#fff; border:none; font-size:11px;";
        b.innerText = t.active; actions.appendChild(b);
      } else if (isOwned) {
        let b = document.createElement("button"); b.style.cssText = "padding:7px 10px; border-radius:6px; font-weight:bold; background:#3498db; color:#fff; border:none; font-size:11px; cursor:pointer;";
        b.innerText = t.equip;
        b.onclick = () => { currentHeroId = h.id; saveGameDataNow(); renderShop(); }; actions.appendChild(b);
      } else {
        let buyCoinBtn = document.createElement("button"); buyCoinBtn.style.cssText = `padding:5px 7px; border-radius:6px; font-weight:bold; color:#fff; border:none; font-size:10px; cursor:pointer; background:${totalCoins >= h.coins ? '#f39c12' : '#7f8c8d'};`;
        buyCoinBtn.innerText = `🪙 ${h.coins >= 1000000 ? (h.coins/1000000).toFixed(1) + 'M' : (h.coins/1000) + 'K'}`;
        buyCoinBtn.onclick = () => {
          if (totalCoins >= h.coins) {
            totalCoins -= h.coins; ownedHeroes.push(h.id); currentHeroId = h.id; saveGameDataNow(); renderShop(); playSound('coin');
          } else showMsg(t.notEnough, "🪙");
        };
        let buyUsdBtn = document.createElement("button"); buyUsdBtn.style.cssText = "padding:5px 7px; border-radius:6px; font-weight:bold; color:#fff; border:none; font-size:10px; cursor:pointer; background:linear-gradient(180deg, #27ae60, #1e824c);";
        buyUsdBtn.innerText = `💵 $${h.realUSD}`;
        buyUsdBtn.onclick = () => {
          showConfirmMsg(`${t.buyFor} $${h.realUSD}?`, () => {
            ownedHeroes.push(h.id); currentHeroId = h.id; saveGameDataNow(); renderShop(); playSound('combo'); showMsg(`${h.name} ${t.unlocked}!`, "🎉");
          }, "💳");
        };
        actions.appendChild(buyCoinBtn);
      }
    } catch (err) { console.error("Hero card update error (skipped):", h && h.id, err); }
  });
}
document.getElementById("btn-open-shop").onclick = () => { renderShop(); document.getElementById("shop-modal").style.display = "flex"; };
document.getElementById("btn-close-shop").onclick = () => { document.getElementById("shop-modal").style.display = "none"; };

/* ==========================================================================
   7. ASOSIY GAMEPLAY & FIZIKA ENGINE
   ========================================================================== */
const canvas = document.getElementById("canvas"), ctx = canvas.getContext("2d");
const uiFloor = document.getElementById("ui-floor"), uiScore = document.getElementById("ui-score"), goModal = document.getElementById("gameover-modal"), mainMenu = document.getElementById("main-menu"), menuBestScore = document.getElementById("menu-best-score"), goFloor = document.getElementById("go-floor"), goScore = document.getElementById("go-score"), jackpotWinModal = document.getElementById("jackpot-win-modal");
let VIEW_H = 700;
// Width adapts to the device's real aspect ratio (16:9, 19.5:9, 20:9, tablets...) for the
// INTERNAL game world used by physics and platform placement — this must stay capped, because
// spawnPlatform() spaces platforms across VIEW_W and the player's fixed jump distance can't
// reach across an uncapped, very wide desktop world (that caused instant deaths on wide
// monitors). Full-screen coverage on wide/desktop windows is handled separately, purely
// visually, in fitGameToScreen() below (which now stretches to fill the viewport instead of
// letterboxing) — so gameplay math here stays exactly as before.
let VIEW_W = Math.round(VIEW_H * (window.innerWidth / Math.max(1, window.innerHeight)));
VIEW_W = Math.max(360, Math.min(760, VIEW_W));
// The canvas's actual pixel buffer is decoupled from how big it appears on screen: CSS
// (canvas { width:100%; height:100% }) always stretches it to fill #game-wrap, so shrinking
// the buffer via renderScale on a weak machine makes every fill/draw call cheaper (fewer real
// pixels) without shrinking what the player sees — the image just gets a little softer instead
// of the game visibly getting smaller or the frame rate collapsing.
let renderScale = 1;
function applyCanvasResolution() { canvas.width = Math.round(VIEW_W * renderScale); canvas.height = Math.round(VIEW_H * renderScale); }
applyCanvasResolution();

/* ==========================================================================
   RESPONSIVE FIT: #game-wrap always fills the ENTIRE viewport (no black bars,
   no letterboxing) so the game visually covers the whole screen on every
   device, including wide desktop monitors. The canvas (CSS width/height:100%)
   then stretches to match — this only affects how the fixed VIEW_W x VIEW_H
   game world is DISPLAYED, never platform placement or physics, which still
   use the capped VIEW_W above. On phones VIEW_W already closely matches the
   real screen ratio so this is visually seamless; on very wide desktop
   windows the play area is stretched a bit wider, which is the intended
   trade-off for "full screen" coverage instead of side bars.
   ========================================================================== */
function fitGameToScreen() {
  const wrap = document.getElementById("game-wrap");
  if (!wrap) return;
  wrap.style.width = window.innerWidth + "px";
  wrap.style.height = window.innerHeight + "px";
}
window.addEventListener("resize", fitGameToScreen);
window.addEventListener("orientationchange", fitGameToScreen);
fitGameToScreen();

const GRAVITY = 0.44, ACCEL = 0.44, FRICTION = 0.84, MAX_SPEED = 8.0, BASE_JUMP = -11.5;

let isGamePlaying = false;
let player = { x: 180, y: 550, w: 38, h: 58, vx: 0, vy: 0, grounded: false, facing: 1, walkTimer: 0, rotation: 0, isSpinning: false, currentPlatform: null };
let platforms = [], particles = [], stars = [], cameraY = 0, lavaCameraY = 0, cameraSpeed = 0, autoScrollStarted = false, highestFloor = 0, score = 0, comboText = "", comboTimer = 0, zoneText = "", zoneTimer = 0, gameOver = false, coinAnimTick = 0, magnetTimer = 0, screenShake = 0;
let ambientParticles = [], zoneFlashTimer = 0, zoneFlashColor = "#00d2d3"; // atmosphere: drifting theme particles + a colored flash on zone change
let nextFloorNum = 36; // next unique floor number to hand out — decoupled from platforms.length so numbers never repeat even if old platforms get pruned
let squashX = 1, squashY = 1, dustTimer = 0; // qahramonni "jonli" ko'rsatish uchun (sakrash/qo'nish effekti va sprint uchqunlari)
let hasShield = false, rocketTimer = 0;
let idleBreathingTick = 0, blinkTimer = 0, isBlinking = false;

// 50 xil turli zina ko'rinishlari (50 ta zinadan keyin yangilanadi)
/* ==========================================================================
   60 UNIQUE FLOOR ZONES (one per 50 floors, so floors 0-2999 never repeat).
   Each zone has its own *shape language*, not just its own palette: different
   silhouettes, surface patterns, edge treatments, things hanging underneath and
   things growing on top. Colours are secondary — the structure is what makes
   each zone read as a different place.
   ========================================================================== */
/* ==========================================================================
   60 UNIQUE FLOOR ZONES — one per 50 floors, so floors 0-2999 never repeat.

   Two things matter here:

   1) SILHOUETTE, not surface. Every zone changes the actual OUTLINE of the
      platform — what sticks up, what hangs down, how the ends are shaped —
      the way the cloud zone does. A recoloured rectangle is not a new zone.

   2) SPEED. Each distinct (style, width, height) is painted once into an
      offscreen sprite and then blitted with a single drawImage per frame.
      Previously every platform re-ran its full drawing code 60 times a
      second, which is what caused the 280ms frames high up the tower.
   ========================================================================== */
const PLATFORM_THEMES = [
  { name: "Ice Castle Realm",   style: "ice_crystal",   top: "#dff6ff", mid: "#74b9ff", bot: "#0984e3", wallBg: "#060f1e", brick: "#0f1d36" },
  { name: "Timber Outpost",     style: "wood_plank",    top: "#d9a066", mid: "#a9713b", bot: "#6b4423", wallBg: "#14100a", brick: "#2c2113" },
  { name: "Granite Quarry",     style: "stone_block",   top: "#b2bec3", mid: "#7f8c8d", bot: "#4b5657", wallBg: "#0d1011", brick: "#20282a" },
  { name: "Steelworks Foundry", style: "steel_beam",    top: "#dfe6e9", mid: "#95a5a6", bot: "#576574", wallBg: "#0b0e12", brick: "#1d242e" },
  { name: "Meadow Highlands",   style: "grass_earth",   top: "#7bed9f", mid: "#8b5a2b", bot: "#5d3a1a", wallBg: "#08160b", brick: "#14301a" },
  { name: "Obsidian Fissure",   style: "obsidian_shard",top: "#4a4a4a", mid: "#242424", bot: "#0d0d0d", wallBg: "#140404", brick: "#2a0a0a" },
  { name: "Sky Cloudbank",      style: "cloud_puff",    top: "#ffffff", mid: "#eef3f7", bot: "#c9d6df", wallBg: "#1d2b45", brick: "#2e4467" },
  { name: "Amethyst Caverns",   style: "gem_faceted",   top: "#e0c3fc", mid: "#a29bfe", bot: "#6c5ce7", wallBg: "#0f0620", brick: "#21103f" },
  { name: "Ossuary Depths",     style: "bone_rib",      top: "#f5f0e1", mid: "#ded3ba", bot: "#a89d84", wallBg: "#12100c", brick: "#26221a" },
  { name: "Silicon Mainframe",  style: "circuit_chip",  top: "#2ecc71", mid: "#16a085", bot: "#0b5345", wallBg: "#020a08", brick: "#06231c" },

  { name: "Desert Strata",      style: "sand_wedge",    top: "#f6d7a7", mid: "#d9a441", bot: "#a9761f", wallBg: "#1a1206", brick: "#33260f" },
  { name: "Tidal Shelf",        style: "water_drip",    top: "#7ce7ff", mid: "#00a8cc", bot: "#016b8a", wallBg: "#03141c", brick: "#082c3c" },
  { name: "Confection Tier",    style: "cake_drip",     top: "#ffe0ef", mid: "#ff9ff3", bot: "#d980b8", wallBg: "#23101c", brick: "#3f1c33" },
  { name: "Candy Stripe Way",   style: "candy_pill",    top: "#ffffff", mid: "#ff6b81", bot: "#c44569", wallBg: "#26121a", brick: "#42202f" },
  { name: "Glass Atrium",       style: "glass_broken",  top: "#eaf6ff", mid: "#bcdcf5", bot: "#8ab8dd", wallBg: "#0c141c", brick: "#1a2a38" },
  { name: "Neon Underground",   style: "neon_tube",     top: "#00fff0", mid: "#00b8ff", bot: "#0077ff", wallBg: "#06010f", brick: "#140429" },
  { name: "Old Town Brickwork", style: "brick_stagger", top: "#e17055", mid: "#b33939", bot: "#7a2020", wallBg: "#160809", brick: "#2c1214" },
  { name: "Verdant Canopy",     style: "leaf_blade",    top: "#b8e994", mid: "#78e08f", bot: "#38ada9", wallBg: "#07160e", brick: "#0f2e1c" },
  { name: "Fungal Hollow",      style: "mushroom_cap",  top: "#ff7979", mid: "#eb4d4b", bot: "#b33939", wallBg: "#150a12", brick: "#2a1424" },
  { name: "Coral Reef Shelf",   style: "coral_lump",    top: "#ffb8b8", mid: "#ff6b81", bot: "#e84393", wallBg: "#05161e", brick: "#0c2f3d" },

  { name: "Rope Bridge Pass",   style: "rope_sag",      top: "#c98b4b", mid: "#8d5524", bot: "#5b3410", wallBg: "#100c07", brick: "#221a10" },
  { name: "Hologram Deck",      style: "holo_bracket",  top: "#7bffde", mid: "#18dcff", bot: "#0a8ea8", wallBg: "#02101a", brick: "#062535" },
  { name: "Great Library",      style: "book_stack",    top: "#e8c39e", mid: "#b5651d", bot: "#7a3e0a", wallBg: "#140f09", brick: "#2a2013" },
  { name: "Honeycomb Hive",     style: "hex_comb",      top: "#ffe066", mid: "#f0a500", bot: "#b37400", wallBg: "#1c1403", brick: "#38290a" },
  { name: "Dragon Scale Ridge", style: "scale_scallop", top: "#78e08f", mid: "#079992", bot: "#0a5c55", wallBg: "#04150f", brick: "#0b2f24" },
  { name: "Clockwork Gearworks",style: "gear_teeth",    top: "#d6b370", mid: "#a67c2e", bot: "#6d4c15", wallBg: "#161007", brick: "#2d2110" },
  { name: "Cobweb Attic",       style: "web_sag",       top: "#ecf0f1", mid: "#bdc3c7", bot: "#7f8c8d", wallBg: "#100f0d", brick: "#22201c" },
  { name: "Cosmic Starfield",   style: "star_dissolve", top: "#3b3b6d", mid: "#232347", bot: "#101026", wallBg: "#04030c", brick: "#0d0b1f" },
  { name: "Molten Overflow",    style: "lava_drip",     top: "#ffd32a", mid: "#ff793f", bot: "#cd201f", wallBg: "#1a0603", brick: "#330c05" },
  { name: "Bamboo Grove",       style: "bamboo_round",  top: "#c3f584", mid: "#8bc34a", bot: "#558b2f", wallBg: "#0a1507", brick: "#182e11" },

  { name: "Marble Sanctum",     style: "marble_plinth", top: "#ffffff", mid: "#e8e8e8", bot: "#b0b0b0", wallBg: "#14141a", brick: "#282833" },
  { name: "Rust Belt Ruins",    style: "rust_eaten",    top: "#d98e5a", mid: "#a0522d", bot: "#5e2f1a", wallBg: "#150d08", brick: "#2b1c12" },
  { name: "Shard Spires",       style: "shard_spikes",  top: "#a8f0ff", mid: "#48dbfb", bot: "#0abde3", wallBg: "#04121a", brick: "#0a2936" },
  { name: "Snowdrift Pass",     style: "snow_mound",    top: "#ffffff", mid: "#e8f4ff", bot: "#bbdefb", wallBg: "#101a26", brick: "#1e3348" },
  { name: "Cactus Badlands",    style: "cactus_ribbed", top: "#a3cb38", mid: "#4a8c2a", bot: "#2f5d17", wallBg: "#141a09", brick: "#263313" },
  { name: "Mosaic Bathhouse",   style: "tile_step",     top: "#74b9ff", mid: "#0984e3", bot: "#0a558c", wallBg: "#0a141f", brick: "#16283c" },
  { name: "Pure Energy Rails",  style: "energy_bar",    top: "#ffffff", mid: "#feca57", bot: "#ff9f43", wallBg: "#1a1405", brick: "#33280c" },
  { name: "Fossil Beds",        style: "fossil_lump",   top: "#c8b89a", mid: "#9c8a68", bot: "#6b5c42", wallBg: "#131108", brick: "#272313" },
  { name: "Slime Pits",         style: "slime_blob",    top: "#b8ff9e", mid: "#4cd137", bot: "#2f9e1f", wallBg: "#0a1607", brick: "#152d0f" },
  { name: "Origami Terrace",    style: "paper_zigzag",  top: "#ffffff", mid: "#ffeaa7", bot: "#fdcb6e", wallBg: "#1b1710", brick: "#332c1d" },

  { name: "Chainworks Vault",   style: "chain_ring",    top: "#cfd8dc", mid: "#78909c", bot: "#37474f", wallBg: "#0a0c0d", brick: "#1a2022" },
  { name: "Pipeline Junction",  style: "pipe_flange",   top: "#dfe6e9", mid: "#74b9ff", bot: "#2d6a9f", wallBg: "#0a1119", brick: "#16283a" },
  { name: "Grand Carpet Hall",  style: "carpet_fringe", top: "#ff9ff3", mid: "#8e44ad", bot: "#5b2c6f", wallBg: "#130a19", brick: "#26142f" },
  { name: "Ashfall Slopes",     style: "ash_crumble",   top: "#8d9a9b", mid: "#4b4b4b", bot: "#262626", wallBg: "#0d0a09", brick: "#1d1817" },
  { name: "Fractured Glacier",  style: "ice_split",     top: "#e8f8ff", mid: "#9ad5ea", bot: "#5aa3bd", wallBg: "#081319", brick: "#122b35" },
  { name: "Ancient Bark",       style: "log_round",     top: "#a1724a", mid: "#6d4626", bot: "#3f2814", wallBg: "#100a06", brick: "#22160e" },
  { name: "Dairy Caves",        style: "cheese_wedge",  top: "#ffe066", mid: "#f7b731", bot: "#c68a0b", wallBg: "#1b1605", brick: "#332a0c" },
  { name: "8-Bit Ruins",        style: "pixel_stair",   top: "#55efc4", mid: "#00b894", bot: "#00795f", wallBg: "#06120f", brick: "#0d2a22" },
  { name: "Runestone Circle",   style: "rune_slab",     top: "#9aa5b1", mid: "#5d6d7e", bot: "#34495e", wallBg: "#0a0e12", brick: "#182430" },
  { name: "Seraph Wingway",     style: "feather_fan",   top: "#ffffff", mid: "#ffeaa7", bot: "#d9c07a", wallBg: "#1a1810", brick: "#332f1e" },

  { name: "Spiketrap Gallery",  style: "spike_row",     top: "#cfd8dc", mid: "#78909c", bot: "#37474f", wallBg: "#100a0a", brick: "#221616" },
  { name: "Sponge Grotto",      style: "sponge_blob",   top: "#ffeaa7", mid: "#fab1a0", bot: "#d98b7a", wallBg: "#161010", brick: "#2c2020" },
  { name: "Iron Lattice",       style: "lattice_open",  top: "#b0bec5", mid: "#607d8b", bot: "#37474f", wallBg: "#090c0e", brick: "#171e22" },
  { name: "Treasure Vault",     style: "coin_pile",     top: "#ffeaa7", mid: "#f1c40f", bot: "#c29d0b", wallBg: "#1a1503", brick: "#332b08" },
  { name: "Void Shadowline",    style: "void_torn",     top: "#4a4a73", mid: "#26263f", bot: "#0d0d18", wallBg: "#040409", brick: "#0e0e1c" },
  { name: "Stormcharge Span",   style: "bolt_arc",      top: "#f6ff8c", mid: "#feca57", bot: "#c78a13", wallBg: "#0d0f1a", brick: "#1c2136" },
  { name: "Mossy Ruins",        style: "moss_drape",    top: "#8bc34a", mid: "#6d7b6d", bot: "#40514a", wallBg: "#0a120c", brick: "#16261a" },
  { name: "Windward Sails",     style: "sail_billow",   top: "#ffffff", mid: "#dff9fb", bot: "#a4b0be", wallBg: "#111a24", brick: "#20303f" },
  { name: "Chronometer Hall",   style: "clock_disc",    top: "#f8efba", mid: "#d1a054", bot: "#8d6220", wallBg: "#161206", brick: "#2c250f" },
  { name: "Prism Summit",       style: "prism_slant",   top: "#ffffff", mid: "#a29bfe", bot: "#fd79a8", wallBg: "#0e0a1a", brick: "#1d1533" }
];

/* --------------------------------------------------------------------------
   Offscreen sprite cache. Widths in this game step through a small set
   (105-185 by 5s, plus 210 and 240) and heights are only 24/26/28, so the
   cache stays tiny in practice; it is bounded anyway.
   -------------------------------------------------------------------------- */
const PLAT_PAD_X = 14, PLAT_PAD_TOP = 22, PLAT_PAD_BOT = 22;
const _platSprites = new Map();
const _PLAT_SPRITE_LIMIT = 60;

function getPlatformSprite(theme, w, h) {
  const key = theme.style + "|" + w + "|" + h;
  let spr = _platSprites.get(key);
  if (spr) return spr;

  const cv = document.createElement("canvas");
  cv.width = w + PLAT_PAD_X * 2;
  cv.height = h + PLAT_PAD_TOP + PLAT_PAD_BOT;
  const g = cv.getContext("2d");
  try {
    paintPlatformStyle(g, PLAT_PAD_X, PLAT_PAD_TOP, w, h, theme);
  } catch (e) {
    g.fillStyle = theme.mid;
    g.fillRect(PLAT_PAD_X, PLAT_PAD_TOP, w, h);
  }

  spr = cv;
  if (_platSprites.size >= _PLAT_SPRITE_LIMIT) {
    // Drop the oldest entry; Map preserves insertion order.
    _platSprites.delete(_platSprites.keys().next().value);
  }
  _platSprites.set(key, spr);
  return spr;
}

// One blit per platform per frame — this is the whole per-frame cost now.
function drawPlatformBody(px, py, w, h, theme, p) {
  const spr = getPlatformSprite(theme, w, h);
  ctx.drawImage(spr, px - PLAT_PAD_X, py - PLAT_PAD_TOP);
}

/* --------------------------------------------------------------------------
   Painting helpers. These run once per sprite, so they can afford to be
   detailed — shadows, many small shapes, per-pixel noise are all fine here.
   -------------------------------------------------------------------------- */
function _rnd(s) { const v = Math.sin(s * 12.9898) * 43758.5453; return v - Math.floor(v); }
function _vgrad(g, y, h, c1, c2, c3) {
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, c1); gr.addColorStop(0.55, c2); gr.addColorStop(1, c3);
  return gr;
}
// Fill the current path with the theme's vertical gradient plus a bright top lip.
function _fillBody(g, x, y, w, h, t) {
  g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
  g.fill();
}

function paintPlatformStyle(g, x, y, w, h, t) {
  const R = (n) => _rnd(n + w * 0.13 + h * 0.7);
  const cx = x + w / 2, bot = y + h;
  g.lineJoin = "round"; g.lineCap = "round";

  switch (t.style) {

    /* ---- 1. Ice: crystal peaks above, long icicles below ---- */
    case "ice_crystal": {
      g.beginPath();
      g.moveTo(x, y + 4);
      for (let i = 0; i <= w; i += 16) g.lineTo(x + i + 8, y - 7 - R(i) * 6), g.lineTo(x + i + 16, y + 3);
      g.lineTo(x + w, bot); g.lineTo(x, bot); g.closePath();
      _fillBody(g, x, y - 12, w, h + 12, t);
      g.fillStyle = t.mid;
      for (let i = 5; i < w - 5; i += 13) {
        const L = 7 + R(i * 3) * 15;
        g.beginPath(); g.moveTo(x + i, bot - 1); g.lineTo(x + i + 8, bot - 1); g.lineTo(x + i + 4, bot + L); g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.75)"; g.fillRect(x, y + 2, w, 3);
      break;
    }

    /* ---- 2. Wood: planks of uneven length, ragged sawn ends ---- */
    case "wood_plank": {
      for (let i = 0; i < w; i += 17) {
        const over = R(i) * 7, pw = Math.min(17, w - i);
        g.fillStyle = i % 34 ? t.mid : t.top;
        g.fillRect(x + i, y - over * 0.4, pw - 1.5, h + over * 0.4);
        g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(x + i + pw - 2.5, y - over * 0.4, 1.5, h + over * 0.4);
      }
      g.fillStyle = t.bot;
      g.fillRect(x - 4, y + h * 0.3, w + 8, 4);
      g.fillStyle = "rgba(0,0,0,0.5)";
      for (let i = 8; i < w; i += 17) { g.beginPath(); g.arc(x + i, y + 5, 1.7, 0, 7); g.arc(x + i, bot - 5, 1.7, 0, 7); g.fill(); }
      break;
    }

    /* ---- 3. Stone: chunky blocks of differing heights, uneven base ---- */
    case "stone_block": {
      let i = 0;
      while (i < w) {
        const bw = 19 + R(i) * 15, rise = R(i * 2) * 7, drop = R(i * 5) * 5;
        const bw2 = Math.min(bw, w - i);
        g.fillStyle = i % 2 ? t.mid : t.top;
        g.beginPath();
        g.moveTo(x + i, y - rise); g.lineTo(x + i + bw2, y - rise * 0.4);
        g.lineTo(x + i + bw2, bot + drop); g.lineTo(x + i, bot + drop * 0.5); g.closePath();
        g.fill();
        g.strokeStyle = t.bot; g.lineWidth = 1.6; g.stroke();
        i += bw;
      }
      break;
    }

    /* ---- 4. Steel: I-beam profile, flanges top and bottom ---- */
    case "steel_beam": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.fillRect(x - 6, y - 5, w + 12, 7);          // top flange, wider than body
      g.fillRect(x - 6, bot - 2, w + 12, 7);         // bottom flange
      g.fillRect(x + 4, y, w - 8, h);                // web
      g.fillStyle = "rgba(255,255,255,0.6)";
      for (let i = 6; i < w; i += 18) { g.beginPath(); g.arc(x + i, y - 1.5, 2, 0, 7); g.fill(); }
      g.fillStyle = "rgba(0,0,0,0.35)";
      for (let i = 6; i < w; i += 18) { g.beginPath(); g.arc(x + i, bot + 2.5, 2, 0, 7); g.fill(); }
      break;
    }

    /* ---- 5. Grass: tufts sticking up, roots trailing down ---- */
    case "grass_earth": {
      g.beginPath();
      g.moveTo(x - 3, y + 6);
      for (let i = 0; i <= w; i += 12) g.quadraticCurveTo(x + i + 6, y + 2 + R(i) * 4, x + i + 12, y + 6);
      g.lineTo(x + w + 3, bot + 3); g.lineTo(x - 3, bot + 2); g.closePath();
      _fillBody(g, x, y + 4, w, h, t);
      g.strokeStyle = t.top; g.lineWidth = 2.4;
      for (let i = 0; i < w; i += 7) {
        const bh = 6 + R(i) * 11;
        g.beginPath(); g.moveTo(x + i, y + 6); g.quadraticCurveTo(x + i + 2, y + 6 - bh * 0.7, x + i + (R(i * 3) - 0.5) * 9, y + 6 - bh); g.stroke();
      }
      g.strokeStyle = t.bot; g.lineWidth = 1.8;
      for (let i = 9; i < w; i += 21) {
        g.beginPath(); g.moveTo(x + i, bot); g.quadraticCurveTo(x + i + 3, bot + 7, x + i - 2, bot + 6 + R(i) * 12); g.stroke();
      }
      break;
    }

    /* ---- 6. Obsidian: violent shard silhouette top and bottom ---- */
    case "obsidian_shard": {
      g.beginPath();
      g.moveTo(x, y + 5);
      for (let i = 0; i <= w; i += 14) g.lineTo(x + i + 7, y - 9 * R(i)), g.lineTo(x + i + 14, y + 4 + R(i * 2) * 4);
      for (let i = w; i >= 0; i -= 18) g.lineTo(x + i, bot + 10 * R(i * 3));
      g.closePath();
      _fillBody(g, x, y - 9, w, h + 18, t);
      g.strokeStyle = "#ff6b1a"; g.lineWidth = 2; g.shadowColor = "#ff4500"; g.shadowBlur = 8;
      for (let i = 0; i < 4; i++) {
        const sx = x + 8 + R(i * 7) * (w - 16);
        g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + (R(i) - 0.5) * 14, y + h * 0.5); g.lineTo(sx + (R(i * 2) - 0.5) * 20, bot); g.stroke();
      }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 7. Cloud: overlapping puffs, no straight edge anywhere ---- */
    case "cloud_puff": {
      g.fillStyle = t.bot;
      for (let i = 0; i <= w; i += 13) { g.beginPath(); g.arc(x + i, y + h * 0.62, 10 + R(i) * 6, 0, 7); g.fill(); }
      g.fillStyle = t.mid;
      for (let i = 0; i <= w; i += 15) { g.beginPath(); g.arc(x + i, y + h * 0.45, 10 + R(i * 2) * 6, 0, 7); g.fill(); }
      g.fillStyle = t.top;
      for (let i = 4; i <= w; i += 17) { g.beginPath(); g.arc(x + i, y + h * 0.25, 8 + R(i * 3) * 6, 0, 7); g.fill(); }
      break;
    }

    /* ---- 8. Gem: pointed ends, faceted top ridge ---- */
    case "gem_faceted": {
      g.beginPath();
      g.moveTo(x - 10, y + h / 2);
      g.lineTo(x + w * 0.12, y - 8); g.lineTo(x + w * 0.5, y + 2); g.lineTo(x + w * 0.88, y - 8);
      g.lineTo(x + w + 10, y + h / 2);
      g.lineTo(x + w * 0.85, bot + 7); g.lineTo(x + w * 0.15, bot + 7);
      g.closePath();
      _fillBody(g, x, y - 8, w, h + 15, t);
      g.strokeStyle = "rgba(255,255,255,0.65)"; g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x - 10, y + h / 2); g.lineTo(x + w * 0.5, y + 2); g.lineTo(x + w + 10, y + h / 2);
      g.moveTo(x + w * 0.5, y + 2); g.lineTo(x + w * 0.5, bot + 7); g.stroke();
      break;
    }

    /* ---- 9. Bone: knobbed ends, ribbed body ---- */
    case "bone_rib": {
      g.fillStyle = t.top;
      for (const ex of [x - 5, x + w + 5]) {
        g.beginPath(); g.arc(ex, y + 3, 7, 0, 7); g.arc(ex, bot - 3, 7, 0, 7); g.fill();
      }
      g.fillRect(x - 5, y + 3, w + 10, h - 6);
      g.fillStyle = t.mid;
      for (let i = 6; i < w - 6; i += 15) {
        g.beginPath(); g.ellipse(x + i, y + h / 2, 5.5, h * 0.62, 0, 0, 7); g.fill();
      }
      g.strokeStyle = t.bot; g.lineWidth = 1.2;
      for (let i = 6; i < w - 6; i += 15) { g.beginPath(); g.ellipse(x + i, y + h / 2, 5.5, h * 0.62, 0, 0, 7); g.stroke(); }
      break;
    }

    /* ---- 10. Circuit board: notched corner, connector pins below ---- */
    case "circuit_chip": {
      g.fillStyle = t.bot;
      g.beginPath();
      g.moveTo(x + 7, y); g.lineTo(x + w, y); g.lineTo(x + w, bot); g.lineTo(x, bot); g.lineTo(x, y + 7);
      g.closePath(); g.fill();
      g.fillStyle = "#2c3e50";
      for (let i = 5; i < w - 4; i += 9) g.fillRect(x + i, bot, 4, 7);
      g.strokeStyle = t.top; g.lineWidth = 1.4;
      for (let i = 9; i < w - 6; i += 16) {
        g.beginPath(); g.moveTo(x + i, bot - 4); g.lineTo(x + i, y + 8); g.lineTo(x + i + 8, y + 8); g.stroke();
      }
      g.fillStyle = "#f9ca24"; g.shadowColor = "#f9ca24"; g.shadowBlur = 7;
      for (let i = 12; i < w; i += 26) { g.beginPath(); g.arc(x + i, y + 8, 2.2, 0, 7); g.fill(); }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 11. Sandstone: wind-carved wedge, thin at one end ---- */
    case "sand_wedge": {
      g.beginPath();
      g.moveTo(x, y + h * 0.55);
      for (let i = 0; i <= w; i += 15) g.quadraticCurveTo(x + i + 7, y + h * 0.5 - 7 - R(i) * 5, x + i + 15, y + h * 0.5 - 4 - R(i * 2) * 4);
      g.lineTo(x + w, bot + 2); g.lineTo(x, bot); g.closePath();
      _fillBody(g, x, y, w, h, t);
      g.fillStyle = "rgba(0,0,0,0.16)";
      for (let k = 1; k < 4; k++) g.fillRect(x, y + h * (0.35 + k * 0.17), w, 2);
      break;
    }

    /* ---- 12. Water: rippling top, droplets falling off ---- */
    case "water_drip": {
      g.beginPath();
      g.moveTo(x, y + 8);
      for (let i = 0; i <= w; i += 9) g.lineTo(x + i, y + 8 + Math.sin(i * 0.4) * 5);
      g.lineTo(x + w, bot); g.lineTo(x, bot); g.closePath();
      g.globalAlpha = 0.9; _fillBody(g, x, y + 4, w, h, t); g.globalAlpha = 1;
      g.fillStyle = t.mid;
      for (let i = 8; i < w; i += 19) {
        const L = 6 + R(i) * 12;
        g.beginPath(); g.moveTo(x + i - 3, bot); g.quadraticCurveTo(x + i, bot + L, x + i + 3, bot); g.closePath(); g.fill();
        g.beginPath(); g.arc(x + i, bot + L + 3, 2.4, 0, 7); g.fill();
      }
      g.strokeStyle = t.top; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(x, y + 8);
      for (let i = 0; i <= w; i += 9) g.lineTo(x + i, y + 8 + Math.sin(i * 0.4) * 5);
      g.stroke();
      break;
    }

    /* ---- 13. Cake: domed frosting, drips running down the sides ---- */
    case "cake_drip": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.35, w, h * 0.65 + 2);
      g.fillStyle = "#8d6e63"; g.fillRect(x, y + h * 0.18, w, h * 0.2);
      g.fillStyle = t.top;
      g.beginPath();
      g.moveTo(x - 2, y + h * 0.2);
      for (let i = 0; i <= w; i += 13) g.quadraticCurveTo(x + i + 6, y + h * 0.2 + 10 + R(i) * 6, x + i + 13, y + h * 0.2);
      g.lineTo(x + w + 2, y - 3); g.lineTo(x - 2, y - 3); g.closePath(); g.fill();
      g.fillStyle = "#ff4757";
      for (let i = 14; i < w; i += 33) { g.beginPath(); g.arc(x + i, y - 1, 4, 0, 7); g.fill(); }
      break;
    }

    /* ---- 14. Candy: fully rounded pill, no corners at all ---- */
    case "candy_pill": {
      const r = h / 2;
      g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y);
      g.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      g.lineTo(x + r, bot); g.arc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2);
      g.closePath();
      _fillBody(g, x, y, w, h, t);
      g.save(); g.clip();
      g.fillStyle = t.mid;
      for (let i = -h; i < w; i += 17) {
        g.beginPath(); g.moveTo(x + i, bot); g.lineTo(x + i + 8, bot); g.lineTo(x + i + 8 + h, y); g.lineTo(x + i + h, y); g.closePath(); g.fill();
      }
      g.restore();
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.beginPath(); g.ellipse(cx, y + 5, w * 0.3, 2.4, 0, 0, 7); g.fill();
      break;
    }

    /* ---- 15. Glass: sharp slab with a chunk broken off one corner ---- */
    case "glass_broken": {
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x + w * 0.62, y); g.lineTo(x + w * 0.72, y + h * 0.42);
      g.lineTo(x + w * 0.84, y + 2); g.lineTo(x + w, y + 4); g.lineTo(x + w, bot); g.lineTo(x, bot);
      g.closePath();
      g.globalAlpha = 0.72; _fillBody(g, x, y, w, h, t); g.globalAlpha = 1;
      g.strokeStyle = "#ffffff"; g.lineWidth = 1.8; g.stroke();
      g.fillStyle = "rgba(255,255,255,0.4)";
      for (let i = 0; i < w; i += 36) {
        g.beginPath(); g.moveTo(x + i, bot); g.lineTo(x + i + 11, bot); g.lineTo(x + i + 24, y); g.lineTo(x + i + 13, y); g.closePath(); g.fill();
      }
      break;
    }

    /* ---- 16. Neon: hollow glowing tube, open middle ---- */
    case "neon_tube": {
      g.strokeStyle = t.top; g.lineWidth = 5;
      g.shadowColor = t.mid; g.shadowBlur = 14;
      const r = h / 2;
      g.beginPath();
      g.moveTo(x + r, y + 2.5); g.lineTo(x + w - r, y + 2.5);
      g.arc(x + w - r, y + r, r - 2.5, -Math.PI / 2, Math.PI / 2);
      g.lineTo(x + r, bot - 2.5); g.arc(x + r, y + r, r - 2.5, Math.PI / 2, -Math.PI / 2);
      g.closePath(); g.stroke();
      g.shadowBlur = 6; g.lineWidth = 2;
      for (let i = 16; i < w - 8; i += 24) { g.beginPath(); g.moveTo(x + i, y + 6); g.lineTo(x + i, bot - 6); g.stroke(); }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 17. Brick: staggered courses, bricks jutting out at the ends ---- */
    case "brick_stagger": {
      const bh = h / 2;
      for (let row = 0; row < 2; row++) {
        const off = row ? -13 : 0;
        for (let i = off; i < w; i += 27) {
          const bx = x + i, bw = 25;
          g.fillStyle = row ? t.mid : t.top;
          g.fillRect(bx, y + row * bh + 1, bw, bh - 2);
          g.strokeStyle = t.bot; g.lineWidth = 1.4;
          g.strokeRect(bx, y + row * bh + 1, bw, bh - 2);
        }
      }
      break;
    }

    /* ---- 18. Leaf: pointed tip, curved body, stem ---- */
    case "leaf_blade": {
      g.beginPath();
      g.moveTo(x - 9, y + h * 0.6);
      g.quadraticCurveTo(x + w * 0.3, y - 11, x + w * 0.7, y - 2);
      g.quadraticCurveTo(x + w + 12, y + 4, x + w + 12, y + h * 0.55);
      g.quadraticCurveTo(x + w * 0.6, bot + 11, x - 9, y + h * 0.6);
      g.closePath();
      _fillBody(g, x, y - 8, w, h + 16, t);
      g.strokeStyle = t.top; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x - 7, y + h * 0.58); g.lineTo(x + w + 9, y + h * 0.5); g.stroke();
      g.lineWidth = 1.2;
      for (let i = 6; i < w; i += 14) {
        g.beginPath(); g.moveTo(x + i, y + h * 0.55); g.lineTo(x + i + 9, y - 2);
        g.moveTo(x + i, y + h * 0.55); g.lineTo(x + i + 9, bot + 4); g.stroke();
      }
      break;
    }

    /* ---- 19. Mushroom: big dome overhanging, stem below ---- */
    case "mushroom_cap": {
      g.fillStyle = "#f5f0e1"; g.fillRect(cx - w * 0.11, y + h * 0.5, w * 0.22, h * 0.5 + 9);
      g.beginPath();
      g.moveTo(x - 8, bot - 2);
      g.quadraticCurveTo(cx, y - h * 1.5, x + w + 8, bot - 2);
      g.quadraticCurveTo(cx, bot + 6, x - 8, bot - 2);
      g.closePath();
      _fillBody(g, x, y - 14, w, h + 16, t);
      g.fillStyle = t.top;
      for (let i = 0; i < 7; i++) {
        const sx = x + 9 + R(i * 4) * (w - 18), sy = y - 6 + R(i * 9) * (h + 4);
        g.beginPath(); g.arc(sx, sy, 3 + R(i) * 3, 0, 7); g.fill();
      }
      break;
    }

    /* ---- 20. Coral: lumpy organic growths on top ---- */
    case "coral_lump": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.45, w, h * 0.55 + 2);
      for (let i = 0; i <= w; i += 10) {
        const R1 = 6 + R(i) * 9;
        g.fillStyle = i % 20 ? t.mid : t.top;
        g.beginPath(); g.arc(x + i, y + h * 0.45 - R1 * 0.4, R1, 0, 7); g.fill();
      }
      g.fillStyle = t.top;
      for (let i = 6; i < w; i += 21) {
        g.beginPath(); g.arc(x + i, y + h * 0.2 - R(i) * 7, 3.5, 0, 7); g.fill();
      }
      break;
    }

    /* ---- 21. Rope bridge: sagging catenary, planks follow the curve ---- */
    case "rope_sag": {
      const sag = (i) => Math.sin((i / w) * Math.PI) * 9;
      g.strokeStyle = t.top; g.lineWidth = 3;
      for (const off of [0, h]) {
        g.beginPath(); g.moveTo(x, y + off);
        for (let i = 0; i <= w; i += 8) g.lineTo(x + i, y + off + sag(i));
        g.stroke();
      }
      for (let i = 2; i < w - 9; i += 12) {
        g.fillStyle = t.mid;
        g.save(); g.translate(x + i + 4, y + sag(i) + h / 2);
        g.rotate((sag(i + 12) - sag(i)) / 24);
        g.fillRect(-5, -h / 2 + 2, 10, h - 4);
        g.restore();
      }
      break;
    }

    /* ---- 22. Hologram: corner brackets only, body半transparent ---- */
    case "holo_bracket": {
      g.globalAlpha = 0.4; g.fillStyle = t.mid; g.fillRect(x, y, w, h); g.globalAlpha = 1;
      g.strokeStyle = t.top; g.lineWidth = 1;
      for (let yy = y + 2; yy < bot; yy += 4) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + w, yy); g.stroke(); }
      g.strokeStyle = t.top; g.lineWidth = 3; g.shadowColor = t.top; g.shadowBlur = 10;
      const B = 14;
      for (const [sx, sy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, bot, 1, -1], [x + w, bot, -1, -1]]) {
        g.beginPath(); g.moveTo(sx + dx * B, sy); g.lineTo(sx, sy); g.lineTo(sx, sy + dy * Math.min(B, h)); g.stroke();
      }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 23. Books: offset stacked volumes, stepped silhouette ---- */
    case "book_stack": {
      const cols = ["#c0392b", "#27ae60", "#2980b9", "#8e44ad", "#d35400", "#16a085"];
      const rows = 3, rh = (h + 8) / rows;
      for (let r = 0; r < rows; r++) {
        const l = R(r * 3) * 12, rr = R(r * 7) * 12;
        const by = y - 6 + r * rh;
        g.fillStyle = cols[(r + Math.round(w)) % cols.length];
        g.fillRect(x + l, by, w - l - rr, rh - 2);
        g.fillStyle = "#f5f0e1"; g.fillRect(x + l, by, 5, rh - 2);
        g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x + l, by + rh - 4, w - l - rr, 2);
      }
      break;
    }

    /* ---- 24. Honeycomb: hexagonal zigzag top and bottom edges ---- */
    case "hex_comb": {
      const r = h * 0.62, step = r * 1.5;
      g.fillStyle = t.mid; g.strokeStyle = t.bot; g.lineWidth = 2;
      for (let i = 0; i <= w; i += step) {
        const hy = y + h / 2 + ((Math.round(i / step) % 2) ? r * 0.35 : -r * 0.35);
        g.beginPath();
        for (let a = 0; a < 6; a++) {
          const ang = Math.PI / 3 * a - Math.PI / 6;
          const hx = x + i + Math.cos(ang) * r, hyy = hy + Math.sin(ang) * r;
          a ? g.lineTo(hx, hyy) : g.moveTo(hx, hyy);
        }
        g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = t.top;
      for (let i = 0; i <= w; i += step * 2) { g.beginPath(); g.arc(x + i, y + h / 2 - r * 0.35, r * 0.32, 0, 7); g.fill(); }
      break;
    }

    /* ---- 25. Dragon scales: scalloped overlapping top edge ---- */
    case "scale_scallop": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.45, w, h * 0.55);
      for (let row = 1; row >= 0; row--) {
        g.fillStyle = row ? t.mid : t.top;
        const off = row ? 9 : 0, sy = y + h * 0.45 - row * 7;
        for (let i = -off; i <= w; i += 18) {
          g.beginPath(); g.arc(x + i + 9, sy, 10, Math.PI, 0); g.fill();
          g.strokeStyle = t.bot; g.lineWidth = 1.2; g.stroke();
        }
      }
      break;
    }

    /* ---- 26. Gears: teeth projecting above and below ---- */
    case "gear_teeth": {
      g.fillStyle = t.mid; g.fillRect(x, y, w, h);
      g.fillStyle = t.top;
      for (let i = 0; i < w; i += 14) g.fillRect(x + i, y - 7, 8, 8);
      g.fillStyle = t.bot;
      for (let i = 7; i < w; i += 14) g.fillRect(x + i, bot - 1, 8, 8);
      g.strokeStyle = t.bot; g.lineWidth = 2;
      for (let i = 16; i < w - 10; i += 32) {
        g.beginPath(); g.arc(x + i, y + h / 2, h * 0.3, 0, 7); g.stroke();
        g.beginPath(); g.arc(x + i, y + h / 2, h * 0.1, 0, 7); g.stroke();
      }
      break;
    }

    /* ---- 27. Cobweb: thin strands, deep sagging web below ---- */
    case "web_sag": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.35, w, h * 0.4);
      g.strokeStyle = t.top; g.lineWidth = 1.2;
      for (let k = 1; k <= 3; k++) {
        g.beginPath(); g.moveTo(x, y + h * 0.7);
        for (let i = 0; i <= w; i += 10) g.lineTo(x + i, y + h * 0.7 + Math.sin((i / w) * Math.PI) * (6 + k * 5));
        g.stroke();
      }
      for (let i = 0; i <= w; i += 15) {
        g.beginPath(); g.moveTo(x + i, y + h * 0.35); g.lineTo(x + i, y + h * 0.7 + Math.sin((i / w) * Math.PI) * 21); g.stroke();
      }
      g.fillStyle = t.mid; g.fillRect(x, y + h * 0.3, w, 4);
      break;
    }

    /* ---- 28. Cosmic: solid core that dissolves into stars at both ends ---- */
    case "star_dissolve": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x + w * 0.16, y); g.lineTo(x + w * 0.84, y);
      g.lineTo(x + w * 0.9, bot); g.lineTo(x + w * 0.1, bot); g.closePath(); g.fill();
      g.fillStyle = "#ffffff";
      for (let i = 0; i < 46; i++) {
        const f = R(i * 3);
        const sx = x + (f < 0.5 ? f * 0.4 : 0.78 + (f - 0.5) * 0.5) * w;
        const sy = y - 5 + R(i * 7) * (h + 10);
        g.globalAlpha = 0.25 + R(i * 11) * 0.75;
        g.fillRect(sx, sy, 2, 2);
      }
      g.globalAlpha = 1;
      g.fillStyle = "#a29bfe"; g.fillRect(x + w * 0.16, y, w * 0.68, 2.5);
      break;
    }

    /* ---- 29. Lava: flat crust, long molten drips underneath ---- */
    case "lava_drip": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.fillRect(x, y, w, h);
      g.fillStyle = t.bot; g.shadowColor = "#ff4500"; g.shadowBlur = 10;
      for (let i = 4; i < w - 4; i += 14) {
        const L = 8 + R(i) * 18;
        g.beginPath(); g.moveTo(x + i, bot - 2); g.quadraticCurveTo(x + i + 4, bot + L, x + i + 8, bot - 2); g.closePath(); g.fill();
        g.beginPath(); g.arc(x + i + 4, bot + L + 2, 2.6, 0, 7); g.fill();
      }
      g.shadowBlur = 0;
      g.fillStyle = "#ffe66d"; g.fillRect(x, y, w, 3.5);
      break;
    }

    /* ---- 30. Bamboo: round segments with swollen joints ---- */
    case "bamboo_round": {
      const r = h / 2;
      for (let i = 0; i < w; i += 19) {
        const sw = Math.min(19, w - i);
        g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
        g.beginPath(); g.roundRect ? g.roundRect(x + i, y, sw - 2, h, r * 0.8) : g.rect(x + i, y, sw - 2, h);
        g.fill();
        g.fillStyle = t.bot;
        g.fillRect(x + i, y - 2, sw - 2, 3.5);
        g.fillRect(x + i, bot - 2, sw - 2, 3.5);
      }
      break;
    }

    /* ---- 31. Marble: stepped plinth with a chamfered cap ---- */
    case "marble_plinth": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x - 7, y + 5); g.lineTo(x - 2, y); g.lineTo(x + w + 2, y); g.lineTo(x + w + 7, y + 5);
      g.lineTo(x + w + 7, y + 9); g.lineTo(x + w, y + 9); g.lineTo(x + w, bot - 5);
      g.lineTo(x + w + 5, bot); g.lineTo(x - 5, bot); g.lineTo(x, bot - 5); g.lineTo(x, y + 9); g.lineTo(x - 7, y + 9);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(80,80,110,0.5)"; g.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        g.beginPath(); g.moveTo(x + 4, y + 12 + R(i) * (h - 16));
        g.bezierCurveTo(x + w * 0.35, y + 10 + R(i + 1) * h, x + w * 0.7, y + 10 + R(i + 2) * h, x + w - 4, y + 12 + R(i + 3) * (h - 16));
        g.stroke();
      }
      break;
    }

    /* ---- 32. Rust: corrosion has eaten bites out of the edges ---- */
    case "rust_eaten": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + R(1) * 5);
      for (let i = 0; i <= w; i += 11) g.lineTo(x + i, y + R(i) * 6);
      g.lineTo(x + w, bot - R(3) * 5);
      for (let i = w; i >= 0; i -= 11) g.lineTo(x + i, bot - R(i * 2) * 6);
      g.closePath(); g.fill();
      g.fillStyle = t.bot;
      for (let i = 0; i < 11; i++) {
        g.beginPath(); g.arc(x + R(i * 5) * w, y + 3 + R(i * 9) * (h - 6), 2 + R(i) * 4, 0, 7); g.fill();
      }
      g.fillStyle = "rgba(0,0,0,0.45)";
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + R(i * 13) * w, y + h / 2, 2.6, 0, 7); g.fill(); }
      break;
    }

    /* ---- 33. Crystal shards: tall spires rising from a thin base ---- */
    case "shard_spikes": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.55, w, h * 0.45);
      for (let i = 0; i < w; i += 13) {
        const sh = 10 + R(i) * 20;
        g.fillStyle = i % 26 ? t.mid : t.top;
        g.beginPath();
        g.moveTo(x + i, y + h * 0.6); g.lineTo(x + i + 5, y + h * 0.6 - sh); g.lineTo(x + i + 11, y + h * 0.6);
        g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(x, y + h * 0.55, w, 2);
      break;
    }

    /* ---- 34. Snow: soft mound with an overhanging cornice lip ---- */
    case "snow_mound": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.5, w, h * 0.5);
      g.fillStyle = t.top;
      g.beginPath();
      g.moveTo(x - 10, y + h * 0.62);
      for (let i = 0; i <= w; i += 16) g.quadraticCurveTo(x + i + 8, y - 9 - R(i) * 8, x + i + 16, y + 4);
      g.lineTo(x + w + 10, y + h * 0.62);
      g.quadraticCurveTo(cx, y + h * 0.42, x - 10, y + h * 0.62);
      g.closePath(); g.fill();
      g.fillStyle = "rgba(180,210,235,0.6)";
      g.beginPath(); g.moveTo(x - 10, y + h * 0.62); g.quadraticCurveTo(cx, y + h * 0.8, x + w + 10, y + h * 0.62);
      g.lineTo(x + w + 10, y + h * 0.62); g.closePath(); g.fill();
      break;
    }

    /* ---- 35. Cactus: ribbed column, rounded top, spines out the sides ---- */
    case "cactus_ribbed": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.roundRect ? g.roundRect(x, y - 4, w, h + 4, 9) : g.rect(x, y - 4, w, h + 4);
      g.fill();
      g.strokeStyle = t.bot; g.lineWidth = 2;
      for (let i = 9; i < w; i += 13) { g.beginPath(); g.moveTo(x + i, y - 1); g.lineTo(x + i, bot - 2); g.stroke(); }
      g.strokeStyle = "#f5f0e1"; g.lineWidth = 1.4;
      for (let i = 5; i < w; i += 13) {
        g.beginPath(); g.moveTo(x + i, y - 4); g.lineTo(x + i - 2, y - 9); g.stroke();
        g.beginPath(); g.moveTo(x + i, bot); g.lineTo(x + i + 2, bot + 5); g.stroke();
      }
      break;
    }

    /* ---- 36. Tiles: stepped, staircase-like tile edges ---- */
    case "tile_step": {
      const ts = h / 2;
      for (let i = 0, k = 0; i < w; i += ts, k++) {
        const lift = (k % 3) * 3;
        for (let r = 0; r < 2; r++) {
          const v = R(k * 3 + r * 7);
          g.fillStyle = v > 0.66 ? t.top : (v > 0.33 ? t.mid : t.bot);
          g.fillRect(x + i + 1, y - lift + r * ts + 1, ts - 2, ts - 2);
        }
      }
      break;
    }

    /* ---- 37. Energy: thin glowing bar with flared end caps ---- */
    case "energy_bar": {
      g.fillStyle = t.bot;
      g.beginPath();
      g.moveTo(x - 6, y - 4); g.lineTo(x + 5, y + h * 0.3); g.lineTo(x + 5, y + h * 0.7); g.lineTo(x - 6, bot + 4);
      g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(x + w + 6, y - 4); g.lineTo(x + w - 5, y + h * 0.3); g.lineTo(x + w - 5, y + h * 0.7); g.lineTo(x + w + 6, bot + 4);
      g.closePath(); g.fill();
      g.shadowColor = t.mid; g.shadowBlur = 16;
      g.fillStyle = t.top; g.fillRect(x + 4, y + h * 0.34, w - 8, h * 0.32);
      g.shadowBlur = 0;
      g.globalAlpha = 0.45; g.fillStyle = t.mid; g.fillRect(x + 4, y + h * 0.18, w - 8, h * 0.64); g.globalAlpha = 1;
      break;
    }

    /* ---- 38. Fossil: lumpy rock with bones embedded, bumpy outline ---- */
    case "fossil_lump": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + h * 0.5);
      for (let i = 0; i <= w; i += 17) g.quadraticCurveTo(x + i + 8, y - 5 - R(i) * 7, x + i + 17, y + 3 + R(i * 2) * 4);
      g.lineTo(x + w, bot); g.lineTo(x, bot); g.closePath(); g.fill();
      g.strokeStyle = "#4a4132"; g.lineWidth = 1.8;
      for (let i = 16; i < w - 12; i += 38) {
        g.beginPath(); g.arc(x + i, y + h * 0.55, h * 0.3, 0.3, 5.6); g.stroke();
        for (let a = 0; a < 5; a++) {
          const ang = 0.6 + a * 0.9;
          g.beginPath(); g.moveTo(x + i, y + h * 0.55);
          g.lineTo(x + i + Math.cos(ang) * h * 0.3, y + h * 0.55 + Math.sin(ang) * h * 0.3); g.stroke();
        }
      }
      break;
    }

    /* ---- 39. Slime: wobbly blob with long stretched drips ---- */
    case "slime_blob": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x - 4, y + h * 0.5);
      for (let i = 0; i <= w; i += 18) g.quadraticCurveTo(x + i + 9, y - 6 - R(i) * 5, x + i + 18, y + 2);
      g.lineTo(x + w + 4, y + h * 0.5);
      for (let i = w; i >= 0; i -= 16) g.quadraticCurveTo(x + i - 8, bot + 6 + R(i) * 16, x + i - 16, bot - 1);
      g.closePath(); g.fill();
      g.fillStyle = t.top;
      for (let i = 10; i < w; i += 27) { g.beginPath(); g.ellipse(x + i, y + 4, 6, 3, 0, 0, 7); g.fill(); }
      break;
    }

    /* ---- 40. Origami: sharp accordion zigzag, top and bottom ---- */
    case "paper_zigzag": {
      const seg = Math.max(16, w / 6);
      for (let i = 0; i < w; i += seg) {
        const fw = Math.min(seg, w - i), up = (Math.round(i / seg) % 2) === 0;
        g.fillStyle = up ? t.top : t.mid;
        g.beginPath();
        if (up) { g.moveTo(x + i, bot + 5); g.lineTo(x + i + fw / 2, y - 7); g.lineTo(x + i + fw, bot + 5); }
        else { g.moveTo(x + i, y - 7); g.lineTo(x + i + fw / 2, bot + 5); g.lineTo(x + i + fw, y - 7); }
        g.closePath(); g.fill();
        g.strokeStyle = t.bot; g.lineWidth = 1; g.stroke();
      }
      break;
    }

    /* ---- 41. Chains: interlocking rings, open gaps between links ---- */
    case "chain_ring": {
      g.strokeStyle = t.mid; g.lineWidth = 4.5;
      for (let i = 0; i <= w; i += 15) {
        g.strokeStyle = (i / 15) % 2 ? t.top : t.mid;
        g.beginPath(); g.ellipse(x + i, y + h / 2, 8, h * 0.52, (i / 15) % 2 ? 0 : Math.PI / 2, 0, 7); g.stroke();
      }
      break;
    }

    /* ---- 42. Pipe: cylinder with bolted flange collars ---- */
    case "pipe_flange": {
      const gr = g.createLinearGradient(0, y, 0, bot);
      gr.addColorStop(0, t.bot); gr.addColorStop(0.3, t.top); gr.addColorStop(0.62, t.mid); gr.addColorStop(1, t.bot);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      g.fillStyle = t.bot;
      for (const fx of [x - 3, x + w * 0.5 - 5, x + w - 7]) g.fillRect(fx, y - 5, 10, h + 10);
      g.fillStyle = "rgba(255,255,255,0.45)"; g.fillRect(x, y + h * 0.22, w, 2.4);
      break;
    }

    /* ---- 43. Carpet: woven body with a hanging tassel fringe ---- */
    case "carpet_fringe": {
      g.fillStyle = t.mid; g.fillRect(x, y, w, h);
      g.fillStyle = t.top;
      for (let i = 0; i < w; i += 11) for (let yy = 0; yy < h; yy += 6) if (((i / 11) + (yy / 6)) % 2 === 0) g.fillRect(x + i, y + yy, 6, 3);
      g.fillStyle = t.bot; g.fillRect(x, y, w, 3); g.fillRect(x, bot - 3, w, 3);
      g.strokeStyle = t.top; g.lineWidth = 1.6;
      for (let i = 2; i < w; i += 6) {
        g.beginPath(); g.moveTo(x + i, bot); g.quadraticCurveTo(x + i + 1.5, bot + 5, x + i - 1, bot + 9 + R(i) * 4); g.stroke();
      }
      break;
    }

    /* ---- 44. Ash: crumbling, uneven, chunks falling away ---- */
    case "ash_crumble": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + 6);
      for (let i = 0; i <= w; i += 9) g.lineTo(x + i, y + R(i) * 9);
      g.lineTo(x + w, bot);
      for (let i = w; i >= 0; i -= 13) g.lineTo(x + i, bot - R(i * 3) * 7);
      g.closePath(); g.fill();
      g.fillStyle = t.bot;
      for (let i = 0; i < 5; i++) {
        const fx = x + R(i * 7) * w;
        g.fillRect(fx, bot + 3 + R(i) * 8, 3 + R(i * 2) * 3, 3);
      }
      g.fillStyle = "#ff7043"; g.shadowColor = "#ff5722"; g.shadowBlur = 6;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + R(i * 9) * w, y + 4 + R(i * 4) * h, 1.7, 0, 7); g.fill(); }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 45. Glacier: split clean in two with a visible gap ---- */
    case "ice_split": {
      const gap = w * 0.5, gw = 7;
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + 3); g.lineTo(x + gap - gw, y - 2); g.lineTo(x + gap - gw + 3, bot); g.lineTo(x, bot); g.closePath(); g.fill();
      g.beginPath();
      g.moveTo(x + gap + gw, y - 4); g.lineTo(x + w, y + 2); g.lineTo(x + w, bot); g.lineTo(x + gap + gw - 3, bot); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const sx = x + R(i * 5) * w;
        g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + (R(i) - 0.5) * 14, bot); g.stroke();
      }
      break;
    }

    /* ---- 46. Log: round bark-covered trunk with sawn end rings ---- */
    case "log_round": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.roundRect ? g.roundRect(x + 5, y, w - 10, h, h / 2) : g.rect(x + 5, y, w - 10, h);
      g.fill();
      g.strokeStyle = t.bot; g.lineWidth = 2.2;
      for (let i = 12; i < w - 12; i += 9) {
        g.beginPath(); g.moveTo(x + i, y + 2); g.quadraticCurveTo(x + i + (R(i) - 0.5) * 6, y + h / 2, x + i, bot - 2); g.stroke();
      }
      for (const ex of [x + 5, x + w - 5]) {
        g.fillStyle = t.top;
        g.beginPath(); g.ellipse(ex, y + h / 2, 5, h / 2, 0, 0, 7); g.fill();
        g.strokeStyle = t.bot; g.lineWidth = 1;
        for (let r = 1.5; r < 5; r += 1.6) { g.beginPath(); g.ellipse(ex, y + h / 2, r, h / 2 * (r / 5), 0, 0, 7); g.stroke(); }
      }
      break;
    }

    /* ---- 47. Cheese: wedge tapering to a point, holes bitten through ---- */
    case "cheese_wedge": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + 2); g.lineTo(x + w, y - 6); g.lineTo(x + w, bot); g.lineTo(x, bot); g.closePath(); g.fill();
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 7; i++) {
        g.beginPath(); g.arc(x + 10 + R(i * 3) * (w - 20), y + 4 + R(i * 8) * (h - 6), 2.5 + R(i) * 4, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "source-over";
      break;
    }

    /* ---- 48. Pixel: hard stair-step silhouette ---- */
    case "pixel_stair": {
      const ps = Math.max(6, h / 3);
      for (let i = 0, k = 0; i < w; i += ps, k++) {
        const steps = [0, -ps, -ps * 2, -ps][k % 4];
        for (let yy = 0; yy * ps < h + Math.abs(steps); yy++) {
          const v = R(k * 5 + yy * 11);
          g.fillStyle = v > 0.7 ? t.top : (v > 0.35 ? t.mid : t.bot);
          const py2 = y + steps + yy * ps;
          if (py2 < bot) g.fillRect(x + i, py2, ps - 1, ps - 1);
        }
      }
      break;
    }

    /* ---- 49. Runestone: rounded standing slab, glowing carvings ---- */
    case "rune_slab": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x + 4, bot);
      g.lineTo(x, y + 8); g.quadraticCurveTo(cx, y - 12, x + w, y + 8);
      g.lineTo(x + w - 4, bot); g.closePath(); g.fill();
      g.strokeStyle = "#74b9ff"; g.lineWidth = 2; g.shadowColor = "#0984e3"; g.shadowBlur = 9;
      for (let i = 14; i < w - 10; i += 24) {
        g.beginPath();
        g.moveTo(x + i, bot - 5); g.lineTo(x + i + 5, y + 2); g.lineTo(x + i + 10, bot - 5);
        g.moveTo(x + i + 2, y + h * 0.5); g.lineTo(x + i + 8, y + h * 0.5);
        g.stroke();
      }
      g.shadowBlur = 0;
      break;
    }

    /* ---- 50. Feathers: overlapping quills, scalloped fan edge ---- */
    case "feather_fan": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.55, w, h * 0.45);
      for (let i = 0; i <= w; i += 11) {
        g.fillStyle = (i / 11) % 2 ? t.top : t.mid;
        g.save(); g.translate(x + i, y + h * 0.55); g.rotate(-0.3);
        g.beginPath(); g.ellipse(0, -h * 0.25, 7, h * 0.7, 0, 0, 7); g.fill();
        g.strokeStyle = t.bot; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -h * 0.9); g.lineTo(0, h * 0.4); g.stroke();
        g.restore();
      }
      break;
    }

    /* ---- 51. Spikes: tall menacing blades along the whole top ---- */
    case "spike_row": {
      g.fillStyle = _vgrad(g, y + 8, h - 8, t.top, t.mid, t.bot);
      g.fillRect(x, y + 8, w, h - 8);
      for (let i = 0; i < w; i += 11) {
        g.fillStyle = (i / 11) % 2 ? "#eceff1" : t.top;
        g.beginPath(); g.moveTo(x + i, y + 9); g.lineTo(x + i + 5.5, y - 13 - R(i) * 5); g.lineTo(x + i + 11, y + 9); g.closePath(); g.fill();
      }
      g.fillStyle = t.bot; g.fillRect(x, bot - 4, w, 4);
      break;
    }

    /* ---- 52. Sponge: irregular porous blob, holes through the edge ---- */
    case "sponge_blob": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + h * 0.5);
      for (let i = 0; i <= w; i += 13) g.quadraticCurveTo(x + i + 6, y - 4 - R(i) * 6, x + i + 13, y + 2 + R(i * 2) * 5);
      for (let i = w; i >= 0; i -= 13) g.quadraticCurveTo(x + i - 6, bot + 4 + R(i * 3) * 6, x + i - 13, bot - 2 - R(i * 5) * 4);
      g.closePath(); g.fill();
      g.globalCompositeOperation = "destination-out";
      for (let i = 0; i < 24; i++) {
        g.beginPath(); g.arc(x + R(i * 3) * w, y + R(i * 7) * h, 1.5 + R(i) * 3, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "source-over";
      break;
    }

    /* ---- 53. Lattice: open ironwork you can see straight through ---- */
    case "lattice_open": {
      g.strokeStyle = t.mid; g.lineWidth = 4;
      g.beginPath(); g.moveTo(x, y + 2); g.lineTo(x + w, y + 2); g.moveTo(x, bot - 2); g.lineTo(x + w, bot - 2); g.stroke();
      g.strokeStyle = t.top; g.lineWidth = 3;
      for (let i = 0; i < w; i += 13) {
        g.beginPath(); g.moveTo(x + i, bot - 2); g.lineTo(x + i + 13, y + 2); g.stroke();
        g.beginPath(); g.moveTo(x + i, y + 2); g.lineTo(x + i + 13, bot - 2); g.stroke();
      }
      g.fillStyle = t.bot;
      for (let i = 0; i <= w; i += 13) { g.beginPath(); g.arc(x + i, y + h / 2, 2.4, 0, 7); g.fill(); }
      break;
    }

    /* ---- 54. Treasure: heaped mound of loose coins ---- */
    case "coin_pile": {
      g.fillStyle = t.bot; g.fillRect(x, y + h * 0.55, w, h * 0.45);
      for (let row = 0; row < 3; row++) {
        for (let i = 2 + row * 5; i < w - 4; i += 11) {
          const cy2 = y + h * 0.6 - row * 6 - R(i) * 3;
          if (cy2 < y - 12) continue;
          g.fillStyle = row % 2 ? t.top : t.mid;
          g.beginPath(); g.ellipse(x + i, cy2, 6, 3.4, 0, 0, 7); g.fill();
          g.strokeStyle = "#b8860b"; g.lineWidth = 0.9; g.stroke();
        }
      }
      break;
    }

    /* ---- 55. Void: torn, ragged edges fraying into darkness ---- */
    case "void_torn": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + h / 2);
      for (let i = 0; i <= w; i += 7) g.lineTo(x + i, y + (R(i) - 0.2) * 10);
      for (let i = w; i >= 0; i -= 7) g.lineTo(x + i, bot - (R(i * 3) - 0.2) * 10);
      g.closePath(); g.fill();
      g.strokeStyle = "#9b59b6"; g.lineWidth = 2; g.shadowColor = "#8e44ad"; g.shadowBlur = 12;
      g.stroke(); g.shadowBlur = 0;
      g.fillStyle = "rgba(0,0,0,0.6)";
      for (let i = 0; i < 6; i++) g.fillRect(x + R(i * 11) * w, y, 2.5, h);
      break;
    }

    /* ---- 56. Storm: bar with lightning arcing above it ---- */
    case "bolt_arc": {
      g.fillStyle = _vgrad(g, y + 4, h - 4, t.top, t.mid, t.bot);
      g.fillRect(x, y + 4, w, h - 4);
      g.strokeStyle = "#ffffff"; g.lineWidth = 2.4; g.shadowColor = "#f9ca24"; g.shadowBlur = 13;
      g.beginPath(); g.moveTo(x, y + 2);
      for (let i = 0; i <= w; i += 9) g.lineTo(x + i, y + 2 - R(i) * 17);
      g.stroke();
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(x + w * 0.3, y + 4); g.lineTo(x + w * 0.36, y - 8); g.lineTo(x + w * 0.31, y - 7); g.lineTo(x + w * 0.4, y - 19); g.stroke();
      g.shadowBlur = 0;
      break;
    }

    /* ---- 57. Moss: stone with moss draping over and down the edges ---- */
    case "moss_drape": {
      g.fillStyle = _vgrad(g, y, h, t.mid, t.mid, t.bot);
      g.fillRect(x, y + 3, w, h - 3);
      g.fillStyle = t.top;
      g.beginPath();
      g.moveTo(x - 5, y + 6);
      for (let i = 0; i <= w; i += 12) g.quadraticCurveTo(x + i + 6, y - 5, x + i + 12, y + 5);
      g.lineTo(x + w + 5, y + 6);
      for (let i = w; i >= 0; i -= 14) g.quadraticCurveTo(x + i - 7, y + 12 + R(i) * 15, x + i - 14, y + 9);
      g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.4;
      for (let i = 18; i < w; i += 28) { g.beginPath(); g.moveTo(x + i, y + h * 0.6); g.lineTo(x + i, bot); g.stroke(); }
      break;
    }

    /* ---- 58. Sail: billowing cloth, curved top and bottom, rope ends ---- */
    case "sail_billow": {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.beginPath();
      g.moveTo(x, y + 4);
      g.quadraticCurveTo(cx, y - 12, x + w, y + 4);
      g.quadraticCurveTo(x + w + 6, y + h / 2, x + w, bot + 2);
      g.quadraticCurveTo(cx, bot + 14, x, bot + 2);
      g.quadraticCurveTo(x - 6, y + h / 2, x, y + 4);
      g.closePath(); g.fill();
      g.strokeStyle = t.bot; g.lineWidth = 1.3;
      for (let i = 12; i < w; i += 15) {
        g.beginPath(); g.moveTo(x + i, y - 2 + Math.sin(i / w * Math.PI) * -8);
        g.lineTo(x + i, bot + Math.sin(i / w * Math.PI) * 10); g.stroke();
      }
      break;
    }

    /* ---- 59. Clockwork: a row of toothed gear discs ---- */
    case "clock_disc": {
      const r = h * 0.75;
      for (let i = r; i < w + r; i += r * 1.5) {
        g.fillStyle = (Math.round(i / (r * 1.5)) % 2) ? t.mid : t.top;
        g.beginPath();
        for (let a = 0; a < 12; a++) {
          const a1 = (a / 12) * Math.PI * 2, rr = a % 2 ? r : r * 0.78;
          const gx = x + i + Math.cos(a1) * rr, gy = y + h / 2 + Math.sin(a1) * rr;
          a ? g.lineTo(gx, gy) : g.moveTo(gx, gy);
        }
        g.closePath(); g.fill();
        g.fillStyle = t.bot;
        g.beginPath(); g.arc(x + i, y + h / 2, r * 0.26, 0, 7); g.fill();
      }
      break;
    }

    /* ---- 60. Prism: slanted parallelogram split into spectrum bars ---- */
    case "prism_slant": {
      const bands = ["#ff6b6b", "#feca57", "#48dbfb", "#1dd1a1", "#a29bfe", "#fd79a8"];
      const bw = w / bands.length, skew = 11;
      for (let i = 0; i < bands.length; i++) {
        g.fillStyle = bands[i];
        g.beginPath();
        g.moveTo(x + i * bw + skew, y - 5); g.lineTo(x + (i + 1) * bw + skew, y - 5);
        g.lineTo(x + (i + 1) * bw - skew, bot + 5); g.lineTo(x + i * bw - skew, bot + 5);
        g.closePath(); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.beginPath();
      g.moveTo(x + skew, y - 5); g.lineTo(x + w + skew, y - 5); g.lineTo(x + w + skew - 3, y - 1); g.lineTo(x + skew - 3, y - 1);
      g.closePath(); g.fill();
      break;
    }

    default: {
      g.fillStyle = _vgrad(g, y, h, t.top, t.mid, t.bot);
      g.fillRect(x, y, w, h);
    }
  }
}

/* Living atmosphere: every theme gets its own drifting ambient particle (snow,
   embers, fireflies, bubbles, sparks...) so each 50-floor zone actually FEELS
   different to be inside, not just recolored — closer to Icy Tower's alive,
   breathing backdrops instead of a flat repeating brick texture. */
const AMBIENT_TYPES = ["snow", "ember", "spark", "bubble", "firefly", "petal", "ash", "starlet", "bolt", "leaf"];
PLATFORM_THEMES.forEach((th, i) => {
  th.ambient = AMBIENT_TYPES[i % AMBIENT_TYPES.length];
  th.ambientColor = th.top;
});
function getPlatformTheme(floor) {
  let idx = Math.floor(floor / 50) % PLATFORM_THEMES.length;
  return PLATFORM_THEMES[idx];
}

/* ==========================================================================
   BOSS FLOORS — every 200th floor gets a unique, unmissable guardian drawn
   hovering beside an extra-wide platform. Ten completely different designs
   cycle in, so floor 200 never looks like floor 400, 600, etc.
   ========================================================================== */
const BOSSES = [
  { name: "Frost Wyrm",      kind: "dragon",  c1: "#4fc3d9", c2: "#0a5c73", eye: "#fff200" },
  { name: "Iron Colossus",   kind: "golem",   c1: "#8d99a6", c2: "#3d4852", eye: "#ff4757" },
  { name: "Abyss Kraken",    kind: "kraken",  c1: "#7b2fd6", c2: "#3a1163", eye: "#00e5ff" },
  { name: "Hollow Wraith",   kind: "wraith",  c1: "#1a1a2e", c2: "#3d1560", eye: "#9b59b6" },
  { name: "War Mech X9",     kind: "mech",    c1: "#c0c0c0", c2: "#4a4a4a", eye: "#ff2d2d" },
  { name: "Hydra Prime",     kind: "hydra",   c1: "#2ecc71", c2: "#0d5c2e", eye: "#fff200" },
  { name: "Solar Phoenix King", kind: "phoenix", c1: "#ff9f1a", c2: "#c0392b", eye: "#fff200" },
  { name: "Demon Overlord",  kind: "demon",   c1: "#8b1a1a", c2: "#2d0808", eye: "#fff200" },
  { name: "Glacier Titan",   kind: "titan",   c1: "#dff9fb", c2: "#4a90b8", eye: "#0984e3" },
  { name: "Void Empress",    kind: "empress", c1: "#2d0b4e", c2: "#8e44ad", eye: "#00e5ff" },
];
function isBossFloor(f) { return f > 0 && f % 200 === 0; }
function getBoss(f) { return BOSSES[(Math.floor(f / 200) - 1) % BOSSES.length]; }

/* ==========================================================================
   BOSS BATTLE — reaching a boss floor pauses the climb entirely and drops
   into a tap-to-attack duel. Beating the boss pays out a real 10,000-coin
   prize instead of the old free automatic "defeated" banner.
   ========================================================================== */
let bossBattleActive = false, bossHP = 100, bossMaxHP = 100, currentBattleBoss = null, bossBattleFloor = 0;
const bossBattleCanvas = document.getElementById("boss-battle-canvas");
const bossBattleCtx = bossBattleCanvas ? bossBattleCanvas.getContext("2d") : null;
let _bossAnimHandle = null;

function startBossBattle(floor) {
  bossBattleActive = true;
  bossBattleFloor = floor;
  currentBattleBoss = getBoss(floor);
  bossHP = bossMaxHP = 100 + Math.floor(floor / 200) * 20; // later bosses take a few more hits
  document.getElementById("boss-battle-name").innerText = "⚔ " + currentBattleBoss.name + " ⚔";
  document.getElementById("boss-hp-fill").style.width = "100%";
  document.getElementById("boss-hp-text").innerText = bossHP + " / " + bossMaxHP;
  document.getElementById("boss-attack-btn").style.display = "inline-block";
  document.getElementById("boss-victory-text").style.display = "none";
  document.getElementById("boss-battle-modal").style.display = "flex";
  playSound('wow');
  renderBossBattleFrame();
}

function renderBossBattleFrame() {
  if (!bossBattleActive || !bossBattleCtx) return;
  bossBattleCtx.clearRect(0, 0, bossBattleCanvas.width, bossBattleCanvas.height);
  drawBossCreature(bossBattleCtx, currentBattleBoss, bossBattleCanvas.width / 2, bossBattleCanvas.height / 2 + 30, performance.now());
  _bossAnimHandle = requestAnimationFrame(renderBossBattleFrame);
}

function bossAttack() {
  if (!bossBattleActive) return;
  let hero = HEROES[currentHeroId] || HEROES[0];
  let dmg = 12 + Math.floor(Math.random() * 10) + Math.floor((hero.jumpMod - 1) * 20);
  bossHP = Math.max(0, bossHP - dmg);
  document.getElementById("boss-hp-fill").style.width = (100 * bossHP / bossMaxHP) + "%";
  document.getElementById("boss-hp-text").innerText = bossHP + " / " + bossMaxHP;
  playSound('bounce'); triggerVibrate(20);
  document.getElementById("boss-battle-canvas").style.transform = "translateX(" + (Math.random() > 0.5 ? 6 : -6) + "px)";
  setTimeout(() => { document.getElementById("boss-battle-canvas").style.transform = ""; }, 80);

  if (bossHP <= 0) {
    document.getElementById("boss-attack-btn").style.display = "none";
    document.getElementById("boss-victory-text").style.display = "block";
    let reward = Math.round(10000 * hero.coinMod);
    document.querySelector("#boss-victory-text div:last-child").innerText = "+" + reward.toLocaleString() + " 🪙";
    totalCoins += reward; saveGameDataNow(); updateCoinsUI();
    playSound('jackpot'); triggerVibrate(90); screenShake = 10;
    comboText = "⚔ " + currentBattleBoss.name + " " + (TRANSLATIONS[currentLang] || TRANSLATIONS['en']).defeated + " ⚔"; comboTimer = 130;
    setTimeout(() => {
      bossBattleActive = false;
      if (_bossAnimHandle) cancelAnimationFrame(_bossAnimHandle);
      document.getElementById("boss-battle-modal").style.display = "none";
      spawnStars(player.x + player.w / 2, player.y, 40);
    }, 1400);
  }
}
document.getElementById("boss-attack-btn").onclick = bossAttack;

function drawBossCreature(cx, boss, x, y, t) {
  cx.save();
  cx.translate(x, y + Math.sin(t / 400) * 8);
  const bob = Math.sin(t / 250) * 0.05;
  cx.rotate(bob);
  const glow = 0.65 + Math.sin(t / 180) * 0.2;

  if (!lowPerfMode) {
    cx.fillStyle = boss.c2; cx.globalAlpha = 0.35;
    cx.beginPath(); cx.arc(0, 10, 46, 0, Math.PI * 2); cx.fill();
    cx.globalAlpha = 1;
  }

  if (boss.kind === "dragon") {
    cx.fillStyle = boss.c2; cx.beginPath(); cx.moveTo(-40, 10); cx.lineTo(-70, -20); cx.lineTo(-30, -5); cx.fill();
    cx.beginPath(); cx.moveTo(40, 10); cx.lineTo(70, -20); cx.lineTo(30, -5); cx.fill();
    cx.fillStyle = boss.c1; cx.beginPath(); cx.ellipse(0, 0, 32, 26, 0, 0, Math.PI * 2); cx.fill();
    cx.beginPath(); cx.moveTo(-14, -22); cx.lineTo(-20, -38); cx.lineTo(-6, -24); cx.fill();
    cx.beginPath(); cx.moveTo(14, -22); cx.lineTo(20, -38); cx.lineTo(6, -24); cx.fill();
  } else if (boss.kind === "golem") {
    cx.fillStyle = boss.c1; cx.fillRect(-30, -20, 60, 44);
    cx.fillStyle = boss.c2; cx.fillRect(-38, -4, 14, 26); cx.fillRect(24, -4, 14, 26);
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 14 * glow;
    cx.fillRect(-8, -2, 16, 6); cx.shadowBlur = 0;
  } else if (boss.kind === "kraken") {
    cx.fillStyle = boss.c1; cx.beginPath(); cx.arc(0, -6, 26, 0, Math.PI * 2); cx.fill();
    for (let i = -3; i <= 3; i++) {
      cx.strokeStyle = boss.c2; cx.lineWidth = 7; cx.lineCap = "round";
      cx.beginPath(); cx.moveTo(i * 9, 14);
      cx.quadraticCurveTo(i * 16, 34 + Math.sin(t / 200 + i) * 6, i * 10, 52 + Math.sin(t / 180 + i) * 6);
      cx.stroke();
    }
  } else if (boss.kind === "wraith") {
    cx.fillStyle = boss.c1; cx.globalAlpha = 0.85;
    cx.beginPath(); cx.moveTo(-26, 30); cx.quadraticCurveTo(-34, -10, 0, -30); cx.quadraticCurveTo(34, -10, 26, 30);
    cx.quadraticCurveTo(10, 14, 0, 30); cx.quadraticCurveTo(-10, 14, -26, 30); cx.fill();
    cx.globalAlpha = 1;
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 10 * glow;
    cx.beginPath(); cx.arc(-8, -6, 3.4, 0, Math.PI * 2); cx.arc(8, -6, 3.4, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
  } else if (boss.kind === "mech") {
    cx.fillStyle = boss.c1; cx.fillRect(-28, -22, 56, 40);
    cx.fillStyle = boss.c2; cx.fillRect(-34, -26, 68, 10);
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 12 * glow;
    cx.fillRect(-20, -18, 40, 8); cx.shadowBlur = 0;
    cx.fillStyle = boss.c2; cx.fillRect(-40, 0, 12, 20); cx.fillRect(28, 0, 12, 20);
  } else if (boss.kind === "hydra") {
    for (let i = -1; i <= 1; i++) {
      cx.fillStyle = boss.c1; cx.beginPath(); cx.ellipse(i * 24, -6 - Math.abs(i) * 6, 15, 19, 0, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 8 * glow;
      cx.beginPath(); cx.arc(i * 24 - 4, -8 - Math.abs(i) * 6, 2.2, 0, Math.PI * 2); cx.arc(i * 24 + 4, -8 - Math.abs(i) * 6, 2.2, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
    }
    cx.fillStyle = boss.c2; cx.fillRect(-14, 6, 28, 26);
  } else if (boss.kind === "phoenix") {
    cx.fillStyle = boss.c1; cx.shadowColor = boss.c1; cx.shadowBlur = 16 * glow;
    cx.beginPath(); cx.moveTo(-45, 6); cx.quadraticCurveTo(-20, -34, 0, -10); cx.quadraticCurveTo(20, -34, 45, 6);
    cx.quadraticCurveTo(15, 4, 0, 20); cx.quadraticCurveTo(-15, 4, -45, 6); cx.fill(); cx.shadowBlur = 0;
    cx.fillStyle = boss.c2; cx.beginPath(); cx.arc(0, 0, 16, 0, Math.PI * 2); cx.fill();
  } else if (boss.kind === "demon") {
    cx.fillStyle = boss.c2; cx.beginPath(); cx.moveTo(-30, 10); cx.lineTo(-55, -14); cx.lineTo(-22, 0); cx.fill();
    cx.beginPath(); cx.moveTo(30, 10); cx.lineTo(55, -14); cx.lineTo(22, 0); cx.fill();
    cx.fillStyle = boss.c1; cx.beginPath(); cx.ellipse(0, 0, 26, 28, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = boss.c2; cx.beginPath(); cx.moveTo(-12, -24); cx.lineTo(-18, -40); cx.lineTo(-4, -26); cx.fill();
    cx.beginPath(); cx.moveTo(12, -24); cx.lineTo(18, -40); cx.lineTo(4, -26); cx.fill();
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 10 * glow;
    cx.beginPath(); cx.arc(-7, -2, 2.6, 0, Math.PI * 2); cx.arc(7, -2, 2.6, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
  } else if (boss.kind === "titan") {
    cx.fillStyle = boss.c1; cx.beginPath(); cx.moveTo(0, -34); cx.lineTo(28, 10); cx.lineTo(14, 34); cx.lineTo(-14, 34); cx.lineTo(-28, 10); cx.closePath(); cx.fill();
    cx.strokeStyle = boss.c2; cx.lineWidth = 2; cx.stroke();
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 10 * glow;
    cx.beginPath(); cx.arc(-7, 0, 2.6, 0, Math.PI * 2); cx.arc(7, 0, 2.6, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
  } else { // empress
    cx.fillStyle = boss.c1; cx.beginPath(); cx.ellipse(0, 4, 24, 30, 0, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = boss.c2; cx.beginPath(); cx.moveTo(-16, -22); cx.lineTo(0, -38); cx.lineTo(16, -22); cx.lineTo(0, -16); cx.fill();
    cx.fillStyle = boss.eye; cx.shadowColor = boss.eye; cx.shadowBlur = 12 * glow;
    cx.beginPath(); cx.arc(-6, -4, 2.4, 0, Math.PI * 2); cx.arc(6, -4, 2.4, 0, Math.PI * 2); cx.fill(); cx.shadowBlur = 0;
  }
  cx.restore();
}

const MAX_STARS = 50; // hard cap so particles can never pile up and tank performance
function spawnStars(x, y, count = 12) {
  if (stars.length > (lowPerfMode ? 15 : MAX_STARS)) return;
  for (let i = 0; i < count; i++) {
    stars.push({ x, y, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8, size: Math.random() * 3.5 + 1.5, alpha: 1, color: Math.random() > 0.5 ? '#f1c40f' : '#00d2d3' });
  }
}
function spawnSpinStars(x, y) {
  if (stars.length > MAX_STARS) return;
  stars.push({ x: x + (Math.random() - 0.5) * 20, y: y + 10, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2 + 1, size: Math.random() * 2.5 + 1, alpha: 0.8, color: '#54a0ff' });
}

/* ==========================================================================
   AMBIENT ATMOSPHERE — a handful of slow drifting particles matching the
   current zone's theme (snow/embers/fireflies/bubbles/etc). Purely decorative,
   capped low so it never costs meaningful frame time, but it's what turns a
   flat recolored brick wall into a place that feels alive to climb through.
   ========================================================================== */
const MAX_AMBIENT = 22;
function spawnAmbientParticle() {
  if (ambientParticles.length >= (lowPerfMode ? 8 : MAX_AMBIENT)) return;
  const theme = getPlatformTheme(highestFloor);
  const type = theme.ambient;
  const x = Math.random() * VIEW_W;
  const y = cameraY - 40;
  let p = { type, x, y, color: theme.ambientColor, life: 1, size: Math.random() * 2 + 1.5 };
  if (type === "snow" || type === "petal" || type === "leaf" || type === "ash") {
    p.vx = (Math.random() - 0.5) * 0.6; p.vy = 0.5 + Math.random() * 0.7; p.sway = Math.random() * Math.PI * 2;
  } else if (type === "ember" || type === "spark" || type === "starlet" || type === "bolt") {
    p.vx = (Math.random() - 0.5) * 0.4; p.vy = -(0.4 + Math.random() * 0.6);
  } else if (type === "bubble") {
    p.vx = (Math.random() - 0.5) * 0.3; p.vy = -(0.3 + Math.random() * 0.5); p.size += 1;
  } else if (type === "firefly") {
    p.vx = (Math.random() - 0.5) * 0.8; p.vy = (Math.random() - 0.5) * 0.8; p.blink = Math.random() * Math.PI * 2;
  } else {
    p.vx = 0; p.vy = 0.4;
  }
  ambientParticles.push(p);
}
function updateAmbientParticles(dt) {
  if (Math.random() < 0.35 * dt) spawnAmbientParticle();
  for (let i = ambientParticles.length - 1; i >= 0; i--) {
    const p = ambientParticles[i];
    if (p.sway !== undefined) { p.sway += 0.05 * dt; p.x += (p.vx + Math.sin(p.sway) * 0.4) * dt; }
    else { p.x += p.vx * dt; }
    p.y += p.vy * dt;
    if (p.blink !== undefined) p.blink += 0.15 * dt;
    const screenY = p.y - cameraY;
    if (screenY < -60 || screenY > VIEW_H + 60 || p.x < -20 || p.x > VIEW_W + 20) ambientParticles.splice(i, 1);
  }
}
function drawAmbientParticles() {
  if (!ambientParticles.length) return;
  // One save/restore for the whole batch instead of per-particle — cheap insurance
  // against exactly this kind of small per-frame overhead adding up during busy moments.
  ctx.save();
  for (const p of ambientParticles) {
    const sy = p.y - cameraY;
    ctx.globalAlpha = p.blink !== undefined ? (0.35 + 0.5 * Math.abs(Math.sin(p.blink))) : 0.55;
    ctx.fillStyle = p.color;
    if (p.type === "bubble") {
      ctx.strokeStyle = p.color; ctx.lineWidth = 1; ctx.globalAlpha *= 0.7;
      ctx.beginPath(); ctx.arc(p.x, sy, p.size, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(p.x, sy, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/* ==========================================================================
   WALL PEEKERS — a little creature occasionally peeks out of a dark gap in
   the wall, off to one side, then ducks back in a few seconds later — the
   classic Icy Tower touch of "something lives in this tower with you".
   Purely decorative, at most one on screen, skipped entirely in lowPerfMode.
   ========================================================================== */
let peekers = [], _nextPeekAt = 0;
function updatePeekers(dt) {
  if (lowPerfMode) { peekers.length = 0; return; }
  if (peekers.length === 0 && performance.now() > _nextPeekAt) {
    const side = Math.random() > 0.5 ? 1 : -1;
    peekers.push({
      x: side > 0 ? VIEW_W - 26 : 26,
      y: cameraY - Math.random() * 300 - 150,
      side, life: 0, showFor: 130 + Math.random() * 90, state: "peeking"
    });
    _nextPeekAt = performance.now() + 9000 + Math.random() * 9000; // next one in 9-18s
  }
  for (let i = peekers.length - 1; i >= 0; i--) {
    const pk = peekers[i];
    pk.life += dt;
    if (pk.life > pk.showFor) peekers.splice(i, 1);
    const screenY = pk.y - cameraY;
    if (screenY < -80 || screenY > VIEW_H + 80) peekers.splice(i, 1);
  }
}
function drawPeekers() {
  for (const pk of peekers) {
    const sy = pk.y - cameraY;
    // Duck in/out over its lifetime instead of just popping — peeks out, holds, ducks back.
    const t = pk.life / pk.showFor;
    const peekAmt = t < 0.15 ? t / 0.15 : t > 0.85 ? (1 - t) / 0.15 : 1;
    const reach = 14 * Math.max(0, Math.min(1, peekAmt));
    const cx = pk.x + (pk.side > 0 ? -reach : reach);
    ctx.save();
    ctx.fillStyle = "#05070a";
    ctx.beginPath(); ctx.ellipse(pk.x, sy, 11, 13, 0, 0, Math.PI * 2); ctx.fill(); // dark hole in the wall
    ctx.fillStyle = "#1c1f26";
    ctx.beginPath(); ctx.ellipse(cx, sy + 2, 8, 9, 0, 0, Math.PI * 2); ctx.fill(); // little creature head
    const blink = Math.sin(performance.now() * 0.006 + pk.x) > 0.92;
    ctx.fillStyle = blink ? "#1c1f26" : "#7bed9f";
    ctx.shadowColor = "#7bed9f"; ctx.shadowBlur = blink ? 0 : 6;
    ctx.beginPath(); ctx.arc(cx - 2.6, sy, 1.6, 0, Math.PI * 2); ctx.arc(cx + 2.6, sy, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function initGame() {
  platforms = []; goModal.style.display = "none"; jackpotWinModal.style.display = "none";
  platforms.push({ x: 0, y: 605, w: VIEW_W, h: 30, floor: 0, vx: 0, standTimer: 0, broken: false, alert: false, shakeX: 0, hasCoin: false, hasSpring: false, hasMagnet: false, hasRocket: false, hasShield: false });
  for (let i = 1; i <= 35; i++) spawnPlatform(i);
  nextFloorNum = 36;
  player.x = 180; player.y = 549; player.vx = 0; player.vy = 0; player.grounded = true; player.rotation = 0; player.isSpinning = false; player.currentPlatform = platforms[0];
  cameraY = 0; lavaCameraY = 0; cameraSpeed = 0; autoScrollStarted = false; highestFloor = 0; score = 0; comboText = ""; comboTimer = 0; zoneText = getPlatformTheme(0).name; zoneTimer = 90; gameOver = false; magnetTimer = 0; screenShake = 0;
  ambientParticles = []; zoneFlashTimer = 0;
  hasShield = false; rocketTimer = 0;
  uiFloor.innerText = "0"; uiScore.innerText = "0"; updateCoinsUI(); updateJackpotProgress();
  notifyGameplayStart();
}

document.getElementById("btn-play").onclick = () => { if (!checkInternetStatus()) return; ensureAudio(); mainMenu.style.display = "none"; isGamePlaying = true; initGame(); showOnboardHint(); };

// Main-menu quick-access row: reuses the exact same modals/logic as the in-game HUD
// buttons, so there is only one implementation of each screen to keep in sync.
document.getElementById("btn-menu-sett").onclick = () => document.getElementById("btn-open-sett").click();
document.getElementById("btn-menu-shop").onclick = () => document.getElementById("btn-open-shop").click();
document.getElementById("btn-menu-spin").onclick = () => document.getElementById("btn-open-spin").click();
document.getElementById("btn-menu-lead").onclick = () => document.getElementById("btn-open-lead").click();

/* ==========================================================================
   ONBOARDING HINT (desktop keyboard controls) — standard game-portal quality guidelines
   require showing HOW to control the game via keyboard/mouse icons, since the
   on-screen touch buttons are self-explanatory but keyboard support (arrow
   keys / WASD / Space) has no visible hint otherwise. Shown once per browser
   (localStorage), only on likely-desktop devices (mouse pointer present),
   dismissed on first real keypress, a click on "Skip", or automatically
   after a few seconds — never blocks or pauses gameplay underneath it.
   ========================================================================== */
function showOnboardHint() {
  try {
    if (localStorage.getItem("icyTowerOnboardSeen")) return;
    if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches) return; // touch-primary device: buttons already say it all
  } catch (e) { return; }
  const box = document.getElementById("onboard-hint");
  if (!box) return;
  box.innerHTML =
    '<div class="onboard-key" style="left:14px; bottom:90px;"><div class="key-icon">←</div><div class="key-label">MOVE</div></div>' +
    '<div class="onboard-key" style="left:74px; bottom:90px; animation-delay:0.2s;"><div class="key-icon">→</div></div>' +
    '<div class="onboard-key" style="right:24px; bottom:90px; animation-delay:0.4s;"><div class="key-icon" style="width:96px;">SPACE</div><div class="key-label">JUMP</div></div>' +
    '<div id="onboard-skip">Skip ✕</div>';
  box.classList.add("show");
  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return; dismissed = true;
    box.classList.remove("show");
    try { localStorage.setItem("icyTowerOnboardSeen", "1"); } catch (e) {}
    window.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => { if (["ArrowLeft","ArrowRight","KeyA","KeyD","Space","ArrowUp"].includes(e.code)) dismiss(); };
  window.addEventListener("keydown", onKey);
  const skipBtn = document.getElementById("onboard-skip");
  if (skipBtn) skipBtn.onclick = dismiss;
  setTimeout(dismiss, 4500);
}

function revivePlayer() {
  goModal.style.display = "none"; gameOver = false;
  let safePlat = platforms.find(p => p.floor === highestFloor) || platforms[platforms.length - 1];
  player.x = safePlat.x + safePlat.w / 2 - player.w / 2; player.y = safePlat.y - player.h - 10; player.vx = 0; player.vy = 0; player.grounded = true; player.currentPlatform = safePlat;
  cameraY = player.y - 420;
  notifyGameplayStart();
}
function spawnPlatform(f) {
  let prev = platforms[platforms.length - 1];
  let isBoss = isBossFloor(f);
  let isZoneGate = !isBoss && f % 50 === 0 && f > 0; // the "antiqa" landmark floor marking a new 50-floor zone
  const route = IcyTowerCourse.next({floor:f, width:VIEW_W, previous:prev, boss:isBoss, gate:isZoneGate});
  const {x, y, w, vx, moveMin, moveMax, crumbleAfter, crumbleWarn} = route;
  const isDanger = route.alert, isGoldBoost = route.isGold;
  let hasSpring = !isGoldBoost && !isBoss && !isZoneGate && (f % 8 === 0);
  let hasMagnet = !isGoldBoost && !hasSpring && !isBoss && !isZoneGate && (f % 15 === 0);
  let hasRocket = !isGoldBoost && !hasSpring && !hasMagnet && !isBoss && !isZoneGate && (f % 25 === 0);
  let hasShieldPlat = !isGoldBoost && !hasSpring && !hasMagnet && !hasRocket && !isBoss && !isZoneGate && (f % 35 === 0);
  platforms.push({ x, y, w, moveMin, moveMax, crumbleAfter, crumbleWarn, h: isBoss ? 28 : isZoneGate ? 26 : 24, floor: f, vx, alert: isDanger, isGold: isGoldBoost, isBoss, isZoneGate, hasSpring, hasMagnet, hasRocket, hasShield: hasShieldPlat, hasCoin: (isBoss || isZoneGate) ? true : Math.random() > 0.45, standTimer: 0, broken: false, shakeX: 0 });
}

let keys = { left: false, right: false };
function setupBtn(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("touchstart", (e) => { e.preventDefault(); keys[key] = true; });
  el.addEventListener("touchend", (e) => { e.preventDefault(); keys[key] = false; });
  // touchcancel fires instead of touchend when the OS/browser interrupts the touch mid-press
  // (finger slides off the button, an incoming call/notification, a scroll gesture takes over,
  // or the button's own DOM node gets re-created while held). Without this, keys[key] could
  // get stuck "true" forever with no way to release it — the character would then keep walking
  // by itself even though nothing is being pressed anymore.
  el.addEventListener("touchcancel", (e) => { keys[key] = false; });
  el.addEventListener("mousedown", (e) => { e.preventDefault(); keys[key] = true; });
  el.addEventListener("mouseup", (e) => { e.preventDefault(); keys[key] = false; });
  el.addEventListener("mouseleave", (e) => { keys[key] = false; });
}

// Extra safety net: if the whole page/tab loses focus or visibility while a movement key is
// held (switching apps, an incoming notification, the browser's own UI stealing the touch),
// release every key so the character never keeps moving with nobody touching anything.
window.addEventListener("blur", () => { keys.left = false; keys.right = false; });
document.addEventListener("visibilitychange", () => { if (document.hidden) { keys.left = false; keys.right = false; } });

function handleJump(e) {
  if (e) e.preventDefault();
  if (!isGamePlaying || gameOver || rocketTimer > 0) return;
  let hero = HEROES[currentHeroId] || HEROES[0];
  if (player.grounded) {
    let speed = Math.abs(player.vx), isGold = player.currentPlatform ? player.currentPlatform.isGold : false, boost = (isGold ? 1.45 : 1.0) * hero.jumpMod;
    if (boost > 1.0 || speed > 4.2) {
      player.vy = (BASE_JUMP - (speed * 0.72)) * boost; player.isSpinning = true; playSound('wow'); triggerVibrate(30); spawnStars(player.x + player.w / 2, player.y + player.h / 2, 16); squashY = 1.35; squashX = 0.75;
    } else {
      player.vy = BASE_JUMP * hero.jumpMod; player.isSpinning = false; playSound('jump'); squashY = 1.28; squashX = 0.82;
    }
    player.grounded = false; player.currentPlatform = null;
  }
}

document.getElementById("btn-claim-jackpot").onclick = () => { jackpotWinModal.style.display = "none"; };
document.getElementById("btn-revive").onclick = () => { if (!checkInternetStatus()) return; const run = platforms; showRewardedAd(() => { if (isGamePlaying && gameOver && platforms === run) revivePlayer(); }); };
document.getElementById("btn-restart").onclick = () => { if (!checkInternetStatus()) return; deathCount++; const run = platforms; if (deathCount % 3 === 0) showFullscreenAd(() => { if (isGamePlaying && gameOver && platforms === run) initGame(); }); else initGame(); };
window.addEventListener("keydown", (e) => { if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true; if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true; if (e.code === "Space" || e.code === "ArrowUp") handleJump(e); });
window.addEventListener("keyup", (e) => { if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false; if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false; });

function triggerMilestoneWin(m) {
  claimedJackpots.push(m.floor);
  totalCoins += m.prize;
  saveGameData();
  updateCoinsUI();
  playSound('jackpot');
  triggerVibrate(100);
  spawnStars(VIEW_W / 2, VIEW_H / 2, 50);
  document.getElementById("win-milestone-title").innerText = m.title;
  document.getElementById("win-milestone-prize").innerText = `+${m.prize.toLocaleString()} COINS`;
  jackpotWinModal.style.display = "flex";
}

function update(dt) {
  if (!isGamePlaying || gameOver || bossBattleActive) return;
  if (dt === undefined) dt = 1;
  let hero = HEROES[currentHeroId] || HEROES[0];
  let groundedBefore = player.grounded;
  coinAnimTick += 0.08 * dt; idleBreathingTick += 0.06 * dt;
  squashX += (1 - squashX) * Math.min(1, 0.22 * dt); squashY += (1 - squashY) * Math.min(1, 0.22 * dt);
  if (magnetTimer > 0) magnetTimer -= dt;
  if (screenShake > 0) screenShake -= dt;
  if (zoneFlashTimer > 0) zoneFlashTimer -= dt;
  updateAmbientParticles(dt);
  updatePeekers(dt);

  blinkTimer += dt;
  if (blinkTimer > 160) { isBlinking = true; if (blinkTimer > 172) { isBlinking = false; blinkTimer = 0; } }

  if (rocketTimer > 0) {
    rocketTimer -= dt; player.vy = -14; player.isSpinning = true;
    if (Math.floor(rocketTimer) % 2 === 0) spawnSpinStars(player.x + player.w / 2, player.y + player.h);
  } else { player.vy += GRAVITY * dt; }

  if (keys.left) { player.vx -= ACCEL * hero.speedMod * dt; player.facing = -1; player.walkTimer += 0.25 * dt; }
  else if (keys.right) { player.vx += ACCEL * hero.speedMod * dt; player.facing = 1; player.walkTimer += 0.25 * dt; }
  else { player.vx *= Math.pow(FRICTION, dt); if (Math.abs(player.vx) < 0.1) player.vx = 0; player.walkTimer = 0; }

  dustTimer++;
  if (groundedBefore && Math.abs(player.vx) > MAX_SPEED * hero.speedMod * 0.8 && dustTimer % 6 === 0) {
    spawnStars(player.x + player.w / 2 - player.facing * 12, player.y + player.h - 6, 1);
  }

  if (player.vx > MAX_SPEED * hero.speedMod) player.vx = MAX_SPEED * hero.speedMod;
  if (player.vx < -MAX_SPEED * hero.speedMod) player.vx = -MAX_SPEED * hero.speedMod;

  player.x += player.vx * dt; player.y += player.vy * dt;

  let wallBounceMod = 1.20;
  if (player.x < 35) {
    let realBounce = player.vx < -0.5;
    if (realBounce) {
      playSound('bounce'); triggerVibrate(15); spawnStars(player.x, player.y + player.h / 2);
      if (!player.grounded && Math.abs(player.vx) > 4.2) { player.isSpinning = true; playSound('wow'); }
    }
    player.x = 35; player.vx = realBounce ? -player.vx * wallBounceMod : 0; player.facing = 1;
  } else if (player.x + player.w > VIEW_W - 35) {
    let realBounce = player.vx > 0.5;
    if (realBounce) {
      playSound('bounce'); triggerVibrate(15); spawnStars(player.x + player.w, player.y + player.h / 2);
      if (!player.grounded && Math.abs(player.vx) > 4.2) { player.isSpinning = true; playSound('wow'); }
    }
    player.x = VIEW_W - 35 - player.w; player.vx = realBounce ? -player.vx * wallBounceMod : 0; player.facing = -1;
  }

  if (player.isSpinning && !player.grounded) {
    player.rotation += (player.vx >= 0 ? 1 : -1) * 0.35 * dt;
    if (dustTimer % 2 === 0) spawnSpinStars(player.x + player.w / 2, player.y + player.h);
  } else player.rotation = 0;

  player.grounded = false;
  for (let p of platforms) {
    if (p.vx !== 0 && !p.broken) {
      const minX = p.moveMin ?? 35, maxX = p.moveMax ?? VIEW_W - 35 - p.w;
      p.x += p.vx * dt;
      if (p.x < minX) { p.x = minX; p.vx = Math.abs(p.vx); }
      else if (p.x > maxX) { p.x = maxX; p.vx = -Math.abs(p.vx); }
    }
    if (p.broken) { p.y += 9 * dt; continue; }

    if (p.hasCoin) {
      let coinX = p.x + p.w / 2, coinY = p.y - 18;
      let dist = Math.hypot((player.x + player.w / 2) - coinX, (player.y + player.h / 2) - coinY);
      if (dist < ((magnetTimer > 0 || hero.id === 4 || hero.id === 13 || hero.id === 33) ? 160 : 30)) {
        p.hasCoin = false; totalCoins += Math.round(1 * hero.coinMod); saveGameData(); updateCoinsUI(); playSound('coin'); spawnStars(coinX, coinY, 8);
      }
    }

    if (player.vy > 0 && player.x + player.w - 8 > p.x && player.x + 8 < p.x + p.w && player.y + player.h >= p.y && player.y + player.h <= p.y + player.vy * dt + 10) {
      if (p.hasSpring && player.x + player.w / 2 > p.x + p.w / 2 - 20 && player.x + player.w / 2 < p.x + p.w / 2 + 20) {
        player.vy = -19.5 * hero.jumpMod; player.isSpinning = true; playSound('spring'); playSound('wow'); triggerVibrate(40); screenShake = 6; spawnStars(player.x + player.w / 2, p.y, 20); squashY = 1.5; squashX = 0.65; break;
      }
      if (p.hasRocket) { p.hasRocket = false; rocketTimer = 90; playSound('rocket'); playSound('wow'); screenShake = 8; break; }
      if (p.hasShield) { p.hasShield = false; hasShield = true; playSound('coin'); triggerVibrate(30); }
      if (p.hasMagnet) { p.hasMagnet = false; magnetTimer = 500; playSound('coin'); triggerVibrate(30); }

      player.y = p.y - player.h; player.vy = 0; player.grounded = true; player.isSpinning = false; player.currentPlatform = p;
      if (p.vx !== 0) player.x += p.vx * dt;

      if (p.floor > 0 && p.alert) {
        if (hero.id !== 10) { // Skeleton Reaper sindirmaydi
          p.standTimer += dt;
          if (p.standTimer > (p.crumbleWarn ?? 50)) p.shakeX = (Math.random() - 0.5) * 6;
          if (p.standTimer > (p.crumbleAfter ?? 95)) { p.broken = true; player.grounded = false; player.currentPlatform = null; }
        }
      }
      if (p.floor > highestFloor) {
        let diff = p.floor - highestFloor;
        if (diff >= 3) {
          const tCombo = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
          comboText = diff >= 7 ? tCombo.comboUnbelievable : (diff >= 5 ? tCombo.comboSuper : (diff >= 4 ? tCombo.comboSweet : tCombo.comboGood));
          comboTimer = 75; playSound('combo'); playSound('wow'); triggerVibrate(25); screenShake = 4; spawnStars(player.x + player.w / 2, player.y, 16);
        }
        let oldTier = Math.floor(highestFloor / 50); highestFloor = p.floor; let newTier = Math.floor(highestFloor / 50);
        if (newTier > oldTier && highestFloor > 0) {
          totalCoins += Math.round(5 * hero.coinMod); saveGameData(); updateCoinsUI(); playSound('coin'); spawnStars(player.x + player.w / 2, player.y, 20);
        }
        score += diff * 20;
        if (score > bestScore) { bestScore = score; saveGameData(); }
        uiFloor.innerText = highestFloor; uiScore.innerText = score;
        updateJackpotProgress();

        for (let m of MILESTONES) {
          if (highestFloor >= m.floor && !claimedJackpots.includes(m.floor)) {
            triggerMilestoneWin(m);
            break;
          }
        }

        if (highestFloor % 50 === 0 && highestFloor > 0) {
          const newTheme = getPlatformTheme(highestFloor);
          zoneText = newTheme.name; zoneTimer = 130;
          zoneFlashTimer = 26; zoneFlashColor = newTheme.ambientColor;
          screenShake = Math.max(screenShake, 6);
          spawnStars(player.x + player.w / 2, player.y, 26);
          speakZoneAnnouncement(newTheme.name);
        }
        if (isBossFloor(highestFloor)) {
          let boss = getBoss(highestFloor);
          comboText = "⚔ " + boss.name + " " + (TRANSLATIONS[currentLang] || TRANSLATIONS['en']).defeated + " ⚔"; comboTimer = 130;
          totalCoins += Math.round(200 * hero.coinMod); saveGameData(); updateCoinsUI();
          playSound('jackpot'); triggerVibrate(80); screenShake = 10; spawnStars(player.x + player.w / 2, player.y, 40);
        }
        if (highestFloor >= 6 && !autoScrollStarted) autoScrollStarted = true;
      }
      break;
    }
  }

  // Qo'nish paytida "jonli" siqilish-cho'zilish effekti + kichik chang zarralari
  if (!groundedBefore && player.grounded) {
    squashX = 1.28; squashY = 0.68;
    spawnStars(player.x + player.w / 2, player.y + player.h, 5);
  }

  let targetCam = player.y - 420;
  // Softer catch-up than before (0.2 -> 0.13): a big jump used to yank the camera up almost
  // instantly, which read as toy-like/unrealistic. This eases more gradually, like a camera
  // operator following the action rather than being welded to the player.
  if (targetCam < cameraY) cameraY += (targetCam - cameraY) * Math.min(1, 0.13 * dt);
  if (autoScrollStarted) cameraY -= Math.min(2.1, 0.32 + highestFloor * 0.0075) * dt;
  // The lava is its own slow, independent hazard, not glued to the camera — it eases toward
  // the camera's position much more slowly, so a sudden jump makes it visibly fall behind
  // and "catch up" over the next second or so, instead of jerking up in perfect lockstep.
  lavaCameraY += (cameraY - lavaCameraY) * Math.min(1, 0.045 * dt);
  while (platforms[platforms.length - 1].y - cameraY > -140) spawnPlatform(nextFloorNum++);

  // Prune platforms long left behind so the array never grows without bound on very long runs
  // (keeps 2000+ floor climbs smooth). A safety buffer below the current floor is kept so
  // revivePlayer() can still find a platform to land on.
  if (platforms.length > 45) {
    platforms = platforms.filter(p => p.floor === 0 || p.floor >= highestFloor - 12);
  }

  for (let i = stars.length - 1; i >= 0; i--) {
    let s = stars[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.alpha -= 0.025 * dt;
    if (s.alpha <= 0) stars.splice(i, 1);
  }

  if (player.y - cameraY > VIEW_H + 20) {
    if (hasShield || hero.id === 27) {
      hasShield = false; player.vy = -18; playSound('wow'); triggerVibrate(50); spawnStars(player.x + player.w / 2, player.y, 30);
    } else {
      gameOver = true; notifyGameplayStop();
      recordRun(score, highestFloor);
      submitGlobalScore(score, highestFloor);
      goFloor.innerText = highestFloor; goScore.innerText = score;
      let nextM = getNextMilestone(highestFloor);
      let remain = Math.max(0, nextM.floor - highestFloor);
      const tGO = TRANSLATIONS[currentLang] || TRANSLATIONS['en'];
      document.getElementById("go-jackpot-hint").innerText = remain > 0 
        ? (tGO.goJackpotHint || TRANSLATIONS['en'].goJackpotHint).replace('{floor}', highestFloor).replace('{remain}', remain).replace('{prize}', nextM.prize.toLocaleString())
        : (tGO.goChampion || TRANSLATIONS['en'].goChampion);
      goModal.style.display = "flex";
    }
  }
}

const _brickPatternCache = {};
function getBrickPattern(theme) {
  const key = theme.brick + "|" + theme.wallBg;
  if (_brickPatternCache[key]) return _brickPatternCache[key];
  const bh = 16, bw = 28; // smaller than before — finer bricks read as a deeper, more distant wall
  const tile = document.createElement("canvas");
  tile.width = bw; tile.height = bh * 2;
  const tc = tile.getContext("2d");
  tc.fillStyle = theme.wallBg; tc.fillRect(0, 0, bw, bh * 2);
  // Row 0 (aligned) and row 1 (offset by half a brick) — together they tile seamlessly.
  const rows = [[0, 0], [1, bw / 2]];
  for (const [r, shiftX] of rows) {
    const y = r * bh;
    for (let x = shiftX - bw; x < bw + bw; x += bw) {
      tc.fillStyle = theme.brick; tc.fillRect(x, y, bw - 2, bh - 2);
      tc.fillStyle = "#05070a"; tc.fillRect(x + bw - 2, y, 2, bh); tc.fillRect(x, y + bh - 2, bw, 2);
    }
  }
  const pat = ctx.createPattern(tile, "repeat");
  _brickPatternCache[key] = pat;
  return pat;
}

/* ==========================================================================
   PARALLAX SKY — soft, distant cloud/star-like glows drifting slowly behind
   the action, tinted with the current zone's color. The tint eases toward
   each new zone's color gradually (not an instant snap) so climbing feels
   like passing through a slowly shifting atmosphere. Purely decorative —
   drawn with low alpha so it never competes with platforms/hero for
   attention, and reuses one small array (no per-frame allocation).
   ========================================================================== */
const PARALLAX_RANGE = 2400; // world-space vertical span the cloud field repeats over
const parallaxClouds = (() => {
  const arr = [];
  for (let i = 0; i < 16; i++) {
    arr.push({
      xFrac: Math.random(),                       // 0..1 across the screen width
      y: Math.random() * PARALLAX_RANGE,
      r: 40 + Math.random() * 70,
      speed: 0.22 + Math.random() * 0.22,          // < 1 = drifts slower than the foreground (true parallax)
      alpha: 0.09 + Math.random() * 0.09
    });
  }
  return arr;
})();
let _skyR = null, _skyG = null, _skyB = null; // current cross-faded sky tint


/* Cached radial gradients for the parallax clouds. A gradient is bound to the coordinates
   it was created with, so the cache key includes them; cloud x is fixed and y moves in
   whole pixels, which keeps the working set small. Bounded so it can never grow unchecked. */
const _cloudGrads = new Map();
function getCloudGradient(cx2, cy, rad, alpha, r, g, b) {
  const key = (cx2 | 0) + "," + (cy | 0) + "," + (rad | 0) + "," + alpha.toFixed(2) + "," + r + "," + g + "," + b;
  let grad = _cloudGrads.get(key);
  if (!grad) {
    grad = ctx.createRadialGradient(cx2, cy, 0, cx2, cy, rad);
    grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    if (_cloudGrads.size > 260) _cloudGrads.clear();
    _cloudGrads.set(key, grad);
  }
  return grad;
}

function drawParallaxSky(theme) {
  const rgb = hexToRgb(theme.ambientColor);
  if (_skyR === null) { _skyR = rgb.r; _skyG = rgb.g; _skyB = rgb.b; }
  // Ease the current tint toward the active zone's color a little every frame — this is
  // what makes the sky shift mood gradually when a new zone begins, instead of an abrupt flash.
  _skyR += (rgb.r - _skyR) * 0.01;
  _skyG += (rgb.g - _skyG) * 0.01;
  _skyB += (rgb.b - _skyB) * 0.01;
  const r = _skyR | 0, g = _skyG | 0, b = _skyB | 0;

  for (const c of parallaxClouds) {
    const worldY = ((c.y - cameraY * c.speed) % PARALLAX_RANGE + PARALLAX_RANGE) % PARALLAX_RANGE;
    // Draw at both worldY and worldY-RANGE so clouds recycle smoothly with no visible pop.
    for (const yy of [worldY, worldY - PARALLAX_RANGE]) {
      if (yy < -c.r * 2 || yy > VIEW_H + c.r * 2) continue;
      const cx2 = c.xFrac * VIEW_W;
      // A fresh radial gradient per cloud per frame (up to 32 of them) was a real cost.
      // The tint eases slowly, so quantising it to 8-value steps lets the same gradient
      // object be reused for many frames while still fading smoothly to the eye.
      ctx.fillStyle = getCloudGradient(cx2, yy, c.r, c.alpha, r & ~7, g & ~7, b & ~7);
      ctx.beginPath(); ctx.arc(cx2, yy, c.r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWall() {
  let theme = getPlatformTheme(highestFloor);
  const bh = 16; // must match getBrickPattern()'s tile height so the scroll stays seamless
  // Scroll the pattern instead of redrawing every brick.
  let offset = -(cameraY % (bh * 2));
  ctx.save();
  ctx.translate(0, offset);
  ctx.fillStyle = getBrickPattern(theme);
  ctx.fillRect(0, -bh * 2, VIEW_W, VIEW_H + bh * 4);
  ctx.restore();

  drawWallWindows(theme);

  // Soft tinted fog near the top of the screen, in the current zone's color — reads as
  // "the shaft keeps going up into a colored haze" rather than an abrupt flat ceiling.
  if (_fogTheme !== theme.ambientColor) {
    _fogTheme = theme.ambientColor;
    const rgb = hexToRgb(theme.ambientColor);
    _topFogGrad = ctx.createLinearGradient(0, 0, 0, 260);
    _topFogGrad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.4)`);
    _topFogGrad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
  }
  ctx.fillStyle = _topFogGrad;
  ctx.fillRect(0, 0, VIEW_W, 260);
}
let _topFogGrad = null, _fogTheme = null;

/* ==========================================================================
   SIDE WALLS — the far left/right bands are drawn with a genuinely DIFFERENT
   brick color (a darker, cooler-tinted variant of the theme, not just a
   shadow overlay) so they read as a distinct wall surface, like Icy Tower's
   reference art. Their inner boundary bulges toward the player at the
   vertical middle and pulls back near the top/bottom — as if that side wall
   curves away and wraps behind the main wall the player is climbing.
   ========================================================================== */
const _sideBrickPatternCache = {};
function getSideBrickPattern(theme) {
  const key = theme.brick + "|" + theme.wallBg + "|side";
  if (_sideBrickPatternCache[key]) return _sideBrickPatternCache[key];
  // Shift the brick color darker and toward cool blue-violet, and darken the mortar
  // background even more — a distinctly different, "further away / in shadow" material.
  const b = hexToRgb(theme.brick), wbg = hexToRgb(theme.wallBg);
  const sideBrick = `rgb(${Math.round(b.r * 0.32 + 10)},${Math.round(b.g * 0.34 + 14)},${Math.round(b.b * 0.55 + 34)})`;
  const sideWallBg = `rgb(${Math.round(wbg.r * 0.4)},${Math.round(wbg.g * 0.4)},${Math.round(wbg.b * 0.6 + 8)})`;
  const bh = 16, bw = 28;
  const tile = document.createElement("canvas");
  tile.width = bw; tile.height = bh * 2;
  const tc = tile.getContext("2d");
  tc.fillStyle = sideWallBg; tc.fillRect(0, 0, bw, bh * 2);
  const rows = [[0, 0], [1, bw / 2]];
  for (const [r, shiftX] of rows) {
    const y = r * bh;
    for (let x = shiftX - bw; x < bw + bw; x += bw) {
      tc.fillStyle = sideBrick; tc.fillRect(x, y, bw - 2, bh - 2);
      tc.fillStyle = "#020308"; tc.fillRect(x + bw - 2, y, 2, bh); tc.fillRect(x, y + bh - 2, bw, 2);
    }
  }
  const pat = ctx.createPattern(tile, "repeat");
  _sideBrickPatternCache[key] = pat;
  return pat;
}

function drawSideWalls(theme, offset) {
  const w = VIEW_W, h = VIEW_H;
  const edgeW = w * 0.19;   // base width of the side wall band
  const bulge = w * 0.13;   // how strongly it curves toward the player at the middle

  const sidePat = getSideBrickPattern(theme);

  // ---- LEFT side wall ----
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(edgeW, 0);
  ctx.quadraticCurveTo(edgeW + bulge, h / 2, edgeW, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.clip();
  ctx.translate(0, offset);
  ctx.fillStyle = sidePat;
  ctx.fillRect(0, -16 * 2, w, h + 16 * 4);
  ctx.restore();
  // Depth shading toward the outer edge, on top of the distinct brick color.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(edgeW, 0);
  ctx.quadraticCurveTo(edgeW + bulge, h / 2, edgeW, h);
  ctx.lineTo(0, h); ctx.closePath();
  const shadeL = ctx.createLinearGradient(0, 0, edgeW + bulge, 0);
  shadeL.addColorStop(0, 'rgba(0,0,0,0.55)'); shadeL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadeL; ctx.fill();
  ctx.restore();

  // ---- RIGHT side wall (mirrored) ----
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.lineTo(w - edgeW, 0);
  ctx.quadraticCurveTo(w - edgeW - bulge, h / 2, w - edgeW, h);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.clip();
  ctx.translate(0, offset);
  ctx.fillStyle = sidePat;
  ctx.fillRect(0, -16 * 2, w, h + 16 * 4);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w - edgeW, 0);
  ctx.quadraticCurveTo(w - edgeW - bulge, h / 2, w - edgeW, h);
  ctx.lineTo(w, h); ctx.closePath();
  const shadeR = ctx.createLinearGradient(w - edgeW - bulge, 0, w, 0);
  shadeR.addColorStop(0, 'rgba(0,0,0,0)'); shadeR.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = shadeR; ctx.fill();
  ctx.restore();

  // Bright rim right along each curved boundary — light catching the bend, like a
  // real curved surface (drawn as a stroked copy of the same curve).
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(edgeW, 0); ctx.quadraticCurveTo(edgeW + bulge, h / 2, edgeW, h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w - edgeW, 0); ctx.quadraticCurveTo(w - edgeW - bulge, h / 2, w - edgeW, h); ctx.stroke();
  ctx.restore();
}

/* ==========================================================================
   WALL WINDOWS -- occasional arched openings in the wall revealing the real
   night-sky photos the player provided (moon behind clouds, tree silhouettes)
   instead of a drawn scene. Positions repeat on a fixed vertical rhythm and
   reuse the same world-space convention as platforms (worldY - cameraY =
   screen Y), so they scroll in lockstep with the wall, no drift or popping.
   ========================================================================== */
const WINDOW_SKY_SOURCES = [
  "assets/original/06c597b3a48c.jpg",
  "assets/original/822804c3e13e.jpg",
  "assets/original/0f57fe4f8d93.jpg",
  "assets/original/73c1c0bc10c4.jpg",
  "assets/original/aa97ae6aa75c.jpg",
  "assets/original/d39884b6290e.jpg",
  "assets/original/3d4fffd454c6.jpg",
  "assets/original/2393eb6de7f2.jpg",
  "assets/original/60f3b1a7d90f.jpg",
  "assets/original/60d839085986.jpg",
  "assets/original/5c63723432bd.jpg",
  "assets/original/501bbcee95a0.jpg",
  "assets/original/a9e161ad68d1.jpg",
  "assets/original/3a8ec094fa9d.jpg",
  "assets/original/5ab2c88c7195.jpg",
  "assets/original/74036cd1dcd8.jpg",
  "assets/original/fa1484b3adea.jpg",
  "assets/original/da0c22a3a106.jpg",
  "assets/original/a9022b17eb07.jpg",
  "assets/original/88fc6680a232.jpg",
  "assets/original/7b66906e5054.jpg",
  "assets/original/c877aa55526b.jpg",
  "assets/original/09975063c414.jpg",
  "assets/original/c4941dbf8c86.jpg"
];
const WINDOW_SKY_IMAGES = WINDOW_SKY_SOURCES.map(src => { const im = new Image(); im.src = src; return im; });

// Draws `img` into the (dx,dy,dw,dh) box using "cover" fit (fills the box,
// cropping overflow, preserving aspect ratio) -- same behavior as CSS
// object-fit:cover, since the source photos are much taller/narrower than
// the window opening.
function drawImageCover(img, dx, dy, dw, dh, srcYOffsetFrac = 0) {
  if (!img.naturalWidth) return; // not decoded yet -- skip this frame, retried next frame
  const srcRatio = img.naturalWidth / img.naturalHeight, dstRatio = dw / dh;
  let sx, sy, sw, sh;
  if (srcRatio > dstRatio) { sh = img.naturalHeight; sw = sh * dstRatio; sx = (img.naturalWidth - sw) / 2; sy = 0; }
  else { sw = img.naturalWidth; sh = sw / dstRatio; sx = 0; sy = (img.naturalHeight - sh) / 2; }
  // Slowly drift the visible crop within the source image — makes the distant scenery seen
  // through a window creep past at its own pace instead of feeling glued to the window frame.
  const maxDrift = Math.max(0, img.naturalHeight - sh);
  if (maxDrift > 0) sy = ((sy + srcYOffsetFrac * maxDrift) % maxDrift + maxDrift) % maxDrift;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

const WINDOW_SPACING = 820;
function drawWallWindows(theme) {
  const baseIdx = Math.floor(cameraY / WINDOW_SPACING) - 1;
  for (let i = baseIdx; i <= baseIdx + 3; i++) {
    const screenY = i * WINDOW_SPACING - cameraY;
    // Skip drawing while the window's top would sit under the fixed HUD bar (score/floor
    // panel) — that photo used to get sliced off at a hard rectangular edge right where the
    // HUD overlaps the canvas, which read as a broken/glitched image. It's simpler and much
    // cleaner to just not draw it until it has scrolled clear of the HUD, then it "arrives"
    // whole instead of ever appearing cut open.
    if (screenY < 112) continue;
    if (screenY > VIEW_H + 40) continue;
    drawOneWallWindow(theme, screenY, i);
  }
}
function drawOneWallWindow(theme, wy, seedIdx) {
  const s1 = Math.abs(Math.sin(seedIdx * 12.9898) * 43758.5453) % 1;
  const winW = 62 + s1 * 26;
  const winH = 84 + (Math.abs(Math.sin(seedIdx * 78.233 + 4.7) * 12543.98) % 1) * 22;
  const wx = (0.30 + ((s1 * 5.3) % 1) * 0.40) * VIEW_W; // keep away from the very edges/side walls
  const img = WINDOW_SKY_IMAGES[Math.abs(seedIdx) % WINDOW_SKY_IMAGES.length];

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(wx - winW / 2, wy + 14);
  ctx.quadraticCurveTo(wx - winW / 2, wy, wx - winW / 2 + 14, wy);
  ctx.lineTo(wx + winW / 2 - 14, wy);
  ctx.quadraticCurveTo(wx + winW / 2, wy, wx + winW / 2, wy + 14);
  ctx.lineTo(wx + winW / 2, wy + winH);
  ctx.lineTo(wx - winW / 2, wy + winH);
  ctx.closePath();
  ctx.clip();

  if (img.naturalWidth) {
    // Each window drifts at its own slow, slightly different rate (seeded per window) —
    // reinforces that the scenery is far away, moving independently of the wall it's framed in.
    const driftSpeed = 0.00025 + (Math.abs(Math.sin(seedIdx * 33.1) * 9973.7) % 1) * 0.0004;
    drawImageCover(img, wx - winW / 2, wy, winW, winH, cameraY * driftSpeed);
  } else {
    // Fallback while the photo is still decoding: a plain night-sky wash so there's
    // never a blank/white flash.
    ctx.fillStyle = "#101a33";
    ctx.fillRect(wx - winW / 2, wy, winW, winH);
  }
  ctx.restore();

  // Stone frame around the opening — a dark outer line plus a light inner highlight, so it
  // stays clearly visible against any zone's wall color (a single theme-colored stroke could
  // blend into a similarly-dark photo edge and look like it had no frame at all).
  const framePath = () => {
    ctx.beginPath();
    ctx.moveTo(wx - winW / 2, wy + 14);
    ctx.quadraticCurveTo(wx - winW / 2, wy, wx - winW / 2 + 14, wy);
    ctx.lineTo(wx + winW / 2 - 14, wy);
    ctx.quadraticCurveTo(wx + winW / 2, wy, wx + winW / 2, wy + 14);
    ctx.lineTo(wx + winW / 2, wy + winH);
    ctx.lineTo(wx - winW / 2, wy + winH);
    ctx.closePath();
  };
  ctx.save();
  ctx.strokeStyle = "rgba(0,0,0,0.75)"; ctx.lineWidth = 9; ctx.lineJoin = "round";
  framePath(); ctx.stroke();
  ctx.strokeStyle = theme.wallBg; ctx.lineWidth = 6; ctx.lineJoin = "round";
  framePath(); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
  framePath(); ctx.stroke();
  ctx.restore();
}
function hexToRgb(hex) {
  hex = hex.replace('#', '');
  return { r: parseInt(hex.substring(0, 2), 16) || 0, g: parseInt(hex.substring(2, 4), 16) || 0, b: parseInt(hex.substring(4, 6), 16) || 0 };
}

const _platGradCache = {};
function getPlatGradient(theme, isGold, h) {
  const key = (isGold ? "GOLD" : theme.top + theme.mid + theme.bot) + "|" + h;
  if (_platGradCache[key]) return _platGradCache[key];
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (isGold) {
    g.addColorStop(0, '#f1c40f'); g.addColorStop(0.5, '#e67e22'); g.addColorStop(1, '#d35400');
  } else {
    g.addColorStop(0, theme.top); g.addColorStop(0.5, theme.mid); g.addColorStop(1, theme.bot);
  }
  _platGradCache[key] = g;
  return g;
}

/* Shield and magnet drawn as plain vector shapes instead of emoji — some older/embedded
   browsers (no emoji font installed) render 🛡️/🧲 as empty boxes, so this looks the
   same everywhere regardless of what fonts the system has. */
function drawShieldIcon(cx, cy) {
  ctx.save();
  ctx.fillStyle = "#3498db"; ctx.strokeStyle = "#1b4f72"; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 7, cy - 5); ctx.lineTo(cx + 7, cy + 3);
  ctx.quadraticCurveTo(cx + 7, cy + 9, cx, cy + 11);
  ctx.quadraticCurveTo(cx - 7, cy + 9, cx - 7, cy + 3);
  ctx.lineTo(cx - 7, cy - 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = "#eaf4fb"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx - 3, cy + 1); ctx.lineTo(cx - 1, cy + 4); ctx.lineTo(cx + 4, cy - 3); ctx.stroke();
  ctx.restore();
}
function drawMagnetIcon(cx, cy) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(Math.PI);
  ctx.lineWidth = 5; ctx.lineCap = "butt";
  ctx.strokeStyle = "#c0392b"; ctx.beginPath(); ctx.arc(0, 0, 6, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.strokeStyle = "#2c3e50"; ctx.beginPath(); ctx.arc(0, 0, 6, Math.PI * 1.5, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = "#c0392b"; ctx.fillRect(-6, -1, 3, 5);
  ctx.fillStyle = "#2c3e50"; ctx.fillRect(3, -1, 3, 5);
  ctx.fillStyle = "#ecf0f1"; ctx.fillRect(-6, 3, 3, 1.4); ctx.fillRect(3, 3, 3, 1.4);
  ctx.restore();
}

function drawPlatforms() {
  for (let p of platforms) {
    let py = p.y - cameraY;
    if (py < -35 || py > VIEW_H + 35) continue;
    let theme = getPlatformTheme(p.floor);
    let px = p.x + p.shakeX;

    ctx.fillStyle = "rgba(0,0,0,0.65)"; ctx.fillRect(px + 4, py + p.h, p.w, 8);

    // Landmark floors (zone gates, bosses) get a soft glow aura BEHIND the platform
    // rather than a hard rectangle outline around it — a straight-edged frame was
    // undoing the whole point of each zone's distinct silhouette by squaring it back
    // off, which is exactly what looked "the same" from one landmark floor to the next.
    if (p.isZoneGate) {
      const glowT = 0.5 + 0.5 * Math.sin(performance.now() * 0.003 + p.floor);
      ctx.save();
      ctx.globalAlpha = 0.35 * glowT;
      ctx.fillStyle = theme.ambientColor;
      ctx.shadowColor = theme.ambientColor; ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.ellipse(px + p.w / 2, py + p.h / 2, p.w / 2 + 10, p.h / 2 + 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.isBoss) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = getBoss(p.floor).eye;
      ctx.shadowColor = getBoss(p.floor).eye; ctx.shadowBlur = 26;
      ctx.beginPath();
      ctx.ellipse(px + p.w / 2, py + p.h / 2, p.w / 2 + 14, p.h / 2 + 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (p.isGold) {
      // Boost platforms keep their unmistakable gold look in every zone.
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = getPlatGradient(theme, true, p.h);
      ctx.fillRect(0, 0, p.w, p.h);
      ctx.restore();
      ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(px, py, p.w, 3);
    } else {
      // Each 50-floor zone draws its own structurally distinct platform.
      drawPlatformBody(px, py, p.w, p.h, theme, p);
    }

    if (p.isBoss) {
      let boss = getBoss(p.floor);
      let t = performance.now();
      drawBossCreature(ctx, boss, px + p.w / 2, py - 70, t);
      ctx.fillStyle = boss.eye; ctx.font = "bold 11px Arial"; ctx.textAlign = "center";
      ctx.fillText(boss.name, px + p.w / 2, py - 118);
      ctx.textAlign = "left";
    }

    if (p.isZoneGate) {
      ctx.save();
      ctx.font = "bold 11px Arial"; ctx.textAlign = "center"; ctx.fillStyle = theme.ambientColor;
      ctx.shadowColor = "#000"; ctx.shadowBlur = 6;
      ctx.fillText("✦ " + theme.name.toUpperCase() + " ✦", px + p.w / 2, py - 14);
      ctx.textAlign = "left";
      ctx.restore();
    }

    ctx.fillStyle = "rgba(255,255,255,0.4)"; ctx.fillRect(px, py, p.w, 3);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 12px Arial";
    
    if (p.floor === 0) ctx.fillText("0 - START FLOOR", px + 45, py + 18);
    else {
      ctx.fillText(p.floor, px + 8, py + 16);
      if (p.alert) ctx.fillText("⚠️", px + 28, py + 16);
      if (p.vx !== 0) ctx.fillText("◀▶", px + (p.alert ? 48 : 28), py + 16);
      if (p.isGold) { ctx.fillStyle = "#fffa65"; ctx.fillText("★ BOOST", px + p.w - 65, py + 16); }
    }

    if (p.hasSpring) { let spX = px + p.w / 2; ctx.fillStyle = "#e74c3c"; ctx.fillRect(spX - 8, py - 6, 16, 6); ctx.fillStyle = "#f1c40f"; ctx.fillRect(spX - 6, py - 10, 12, 4); }
    if (p.hasRocket) { ctx.font = "16px Arial"; ctx.fillText("🚀", px + p.w / 2 - 8, py - 6); }
    if (p.hasShield) { drawShieldIcon(px + p.w / 2, py - 12); }
    if (p.hasMagnet) { drawMagnetIcon(px + p.w / 2, py - 10); }
    if (p.hasCoin) {
      let coinX = px + p.w / 2, coinY = py - 16, scaleX = Math.abs(Math.cos(coinAnimTick));
      ctx.save(); ctx.translate(coinX, coinY); ctx.scale(scaleX, 1);
      ctx.fillStyle = "#f1c40f"; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#d35400"; ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = "bold 10px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("$", 0, 0.5);
      ctx.restore();
    }
  }
}
/* ==========================================================================
   LAVA — makes the fall-off-the-bottom danger actually VISIBLE instead of an
   invisible boundary. The kill line (player.y - cameraY > VIEW_H + 20) sits
   just below the visible screen, so a glowing, bubbling lava band anchored
   to the bottom edge reads exactly as "fall down here and you're dead" —
   with a wavy animated surface, rising embers, and a warm light glow that
   intensifies the closer the player gets to it.
   ========================================================================== */
const lavaEmbers = (() => {
  const arr = [];
  for (let i = 0; i < 14; i++) {
    arr.push({ x: Math.random() * 1, y: Math.random(), speed: 0.4 + Math.random() * 0.6, size: 1.5 + Math.random() * 2.5, drift: (Math.random() - 0.5) * 0.3 });
  }
  return arr;
})();
let _lavaClock = 0;
function drawLava() {
  const w = VIEW_W, h = VIEW_H;
  const bandH = 70; // how tall the lava band is
  const topY = h - bandH + 14; // wavy surface sits mostly below the very bottom edge
  _lavaClock += 0.05;

  // Danger glow gets stronger the closer the player is to the lava — a soft warning cue.
  const playerScreenY = player.y - cameraY;
  const danger = Math.max(0, Math.min(1, (playerScreenY - (h - 260)) / 260));

  ctx.save();
  // Lava is its own slow-moving hazard (see lavaCameraY above) — after a big jump it visibly
  // falls behind the camera and eases back, instead of jerking up in perfect lockstep with it.
  ctx.translate(0, lavaCameraY - cameraY);

  // Warm upward glow, brighter when danger is higher.
  const glowH = 130 + danger * 60;
  const glowGrad = ctx.createLinearGradient(0, h - glowH, 0, h);
  glowGrad.addColorStop(0, `rgba(255,90,20,0)`);
  glowGrad.addColorStop(1, `rgba(255,120,30,${0.18 + danger * 0.22})`);
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, h - glowH, w, glowH);

  // Wavy lava surface — a sine-based ribbon so it doesn't look like a flat rectangle.
  ctx.beginPath();
  ctx.moveTo(0, h);
  const step = 20;
  for (let x = 0; x <= w; x += step) {
    const wave = Math.sin(x * 0.045 + _lavaClock) * 6 + Math.sin(x * 0.017 - _lavaClock * 1.4) * 4;
    ctx.lineTo(x, topY + wave);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  const lavaGrad = ctx.createLinearGradient(0, topY - 10, 0, h);
  lavaGrad.addColorStop(0, '#ffd23f');
  lavaGrad.addColorStop(0.25, '#ff8c1a');
  lavaGrad.addColorStop(0.7, '#d6390b');
  lavaGrad.addColorStop(1, '#7a1204');
  ctx.fillStyle = lavaGrad;
  ctx.fill();

  // Bright crackled highlights along the surface line.
  ctx.strokeStyle = 'rgba(255,235,150,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= w; x += step) {
    const wave = Math.sin(x * 0.045 + _lavaClock) * 6 + Math.sin(x * 0.017 - _lavaClock * 1.4) * 4;
    if (x === 0) ctx.moveTo(x, topY + wave); else ctx.lineTo(x, topY + wave);
  }
  ctx.stroke();

  // Rising embers drifting up out of the lava and fading.
  for (const e of lavaEmbers) {
    e.y -= e.speed * 0.006;
    e.x += e.drift * 0.002;
    if (e.y < -0.05) { e.y = 1.0 + Math.random() * 0.3; e.x = Math.random(); }
    if (e.x < 0) e.x += 1; if (e.x > 1) e.x -= 1;
    const ex = e.x * w, ey = h - bandH * 0.3 - e.y * 170;
    if (ey < h - bandH - 60) continue;
    const alpha = Math.max(0, 1 - e.y);
    ctx.fillStyle = `rgba(255,${170 + Math.round(60 * (1 - e.y))},60,${alpha * 0.85})`;
    ctx.beginPath(); ctx.arc(ex, ey, e.size, 0, Math.PI * 2); ctx.fill();
  }

  ctx.restore();
}

function drawStars() {
  ctx.save();
  for (let s of stars) {
    let a = Math.max(0, s.alpha);
    let sy = s.y - cameraY;
    if (sy < -20 || sy > VIEW_H + 20) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, sy, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/* ==========================================================================
   MODERNIZED VECTOR RENDERING: applies to all 40 heroes at once, without
   touching each hero's individual drawing code. Temporarily patches
   fillRect/fill on the given context so every rectangle becomes a smooth
   rounded shape with a subtle auto-darkened outline, and adds a soft drop
   shadow for depth. Original context methods are restored afterward.
   ========================================================================== */
function darkenColor(color, amt) {
  if (typeof color !== 'string') return 'rgba(0,0,0,0.35)';
  let hex = color;
  if (hex[0] === '#') {
    hex = hex.slice(1);
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length !== 6) return 'rgba(0,0,0,0.35)';
    let num = parseInt(hex, 16);
    let r = Math.max(0, Math.floor(((num >> 16) & 255) * (1 - amt)));
    let g = Math.max(0, Math.floor(((num >> 8) & 255) * (1 - amt)));
    let b = Math.max(0, Math.floor((num & 255) * (1 - amt)));
    return `rgb(${r},${g},${b})`;
  }
  return 'rgba(0,0,0,0.35)';
}
let _modernStyleActive = false;
function withModernHeroStyle(gctx, fn) {
  // Re-entrancy guard: never wrap an already-wrapped context (that would stack layers forever).
  if (_modernStyleActive) { fn(); return; }
  _modernStyleActive = true;

  const origFillRect = gctx.fillRect.bind(gctx);
  const origFill = gctx.fill.bind(gctx);
  const origShadowColor = gctx.shadowColor;
  const origShadowBlur = gctx.shadowBlur;
  const origShadowOffsetY = gctx.shadowOffsetY;

  try {
    gctx.shadowColor = 'rgba(0,0,0,0.32)';
    gctx.shadowBlur = 2.5;
    gctx.shadowOffsetY = 1.5;

    gctx.fillRect = function (x, y, w, h) {
      let rx = w < 0 ? x + w : x, ry = h < 0 ? y + h : y;
      let rw = Math.abs(w), rh = Math.abs(h);
      let r = Math.min(2.2, rw / 3, rh / 3);
      gctx.beginPath();
      gctx.moveTo(rx + r, ry);
      gctx.arcTo(rx + rw, ry, rx + rw, ry + rh, r);
      gctx.arcTo(rx + rw, ry + rh, rx, ry + rh, r);
      gctx.arcTo(rx, ry + rh, rx, ry, r);
      gctx.arcTo(rx, ry, rx + rw, ry, r);
      gctx.closePath();
      origFill();
      let savedShadow = gctx.shadowColor;
      gctx.shadowColor = 'transparent';
      gctx.lineWidth = 0.7;
      gctx.strokeStyle = darkenColor(gctx.fillStyle, 0.32);
      gctx.stroke();
      gctx.shadowColor = savedShadow;
    };
    gctx.fill = function (...args) {
      origFill(...args);
      let savedShadow = gctx.shadowColor;
      gctx.shadowColor = 'transparent';
      gctx.lineWidth = 0.7;
      gctx.strokeStyle = darkenColor(gctx.fillStyle, 0.32);
      gctx.stroke(...args);
      gctx.shadowColor = savedShadow;
    };

    fn();

    // A soft light/shadow pass over the whole finished figure — this is what pushes it from
    // "flat colored shapes" toward the rounded, glossy look of a proper 3D-rendered character,
    // without having to hand-edit gradients into all 40 heroes individually. Uses low-alpha
    // additive white (universally supported "lighter" blend) instead of an "overlay" blend
    // mode, since older/embedded browsers don't all support the newer blend modes.
    gctx.shadowColor = 'transparent';
    gctx.save();
    gctx.globalCompositeOperation = 'lighter';
    let sheen = gctx.createRadialGradient(-7, -16, 0, -7, -16, 22);
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = sheen;
    gctx.beginPath(); gctx.arc(-7, -16, 22, 0, Math.PI * 2); gctx.fill();
    gctx.restore();
    gctx.save();
    let ground = gctx.createRadialGradient(6, 12, 0, 6, 12, 18);
    ground.addColorStop(0, 'rgba(0,0,0,0.16)');
    ground.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = ground;
    gctx.beginPath(); gctx.arc(6, 12, 18, 0, Math.PI * 2); gctx.fill();
    gctx.restore();
  } finally {
    // ALWAYS restore, even if fn() threw — otherwise the context stays corrupted forever.
    gctx.fillRect = origFillRect;
    gctx.fill = origFill;
    gctx.shadowColor = origShadowColor;
    gctx.shadowBlur = origShadowBlur;
    gctx.shadowOffsetY = origShadowOffsetY;
    _modernStyleActive = false;
  }
}


/* ==========================================================================
   HERO SPRITE CACHE — renderCompleteHeroFigure is a ~615-line routine with
   200+ path operations and 25 shadowBlur passes. Running it every frame was
   the single biggest cost in the draw loop (shadowBlur in particular forces a
   slow software path on mobile GPUs), and it is what produced the 200-700ms
   frames. It depends only on its arguments, so each distinct pose is painted
   once into an offscreen canvas and then blitted.

   The walk cycle is continuous, so poses are quantised onto a small grid —
   about a dozen frames, which is what hand-drawn sprite animation uses anyway.
   Measured worst-case drawing extent is ±42px, so a 128px canvas is generous.
   ========================================================================== */
const HERO_SPR = 128, HERO_SPR_C = 64;
const _heroSprites = new Map();
const _HERO_SPRITE_LIMIT = 48;

function getHeroSprite(hero, facing, walk, armSwing, blink) {
  const wq = Math.round(walk / 1.5);
  const aq = Math.round(armSwing / 1.75);
  const key = hero.id + "|" + facing + "|" + (blink ? 1 : 0) + "|" + wq + "|" + aq;
  let spr = _heroSprites.get(key);
  if (spr) return spr;

  const cv = document.createElement("canvas");
  cv.width = HERO_SPR; cv.height = HERO_SPR;
  const g = cv.getContext("2d");
  g.translate(HERO_SPR_C, HERO_SPR_C);
  try {
    withModernHeroStyle(g, () => {
      renderCompleteHeroFigure(g, hero, facing, wq * 1.5, aq * 1.75, true, blink);
    });
  } catch (e) { /* a pose that fails to paint just yields an empty sprite */ }

  if (_heroSprites.size >= _HERO_SPRITE_LIMIT) {
    _heroSprites.delete(_heroSprites.keys().next().value);
  }
  _heroSprites.set(key, cv);
  return cv;
}

function drawHero() {
  let curHero = HEROES.find(h => h.id === currentHeroId) || HEROES[0];
  let px = player.x, py = player.y - cameraY, f = player.facing;
  
  let walk = player.grounded && Math.abs(player.vx) > 0.1 ? Math.sin(player.walkTimer) * 6 : 0;
  let walkBob = player.grounded && Math.abs(player.vx) > 0.1 ? Math.abs(Math.sin(player.walkTimer)) * 3 : 0;
  let idleBreath = player.grounded && Math.abs(player.vx) <= 0.1 ? Math.sin(idleBreathingTick) * 1.5 : 0;
  let armSwing = player.grounded && Math.abs(player.vx) > 0.1 ? Math.cos(player.walkTimer) * 7 : (player.vy < 0 ? -8 : 6);

  if (player.grounded) {
    ctx.save(); 
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)"; 
    ctx.beginPath(); 
    ctx.ellipse(px + player.w / 2, py + player.h - 2, 16 * (2 - squashY), 5 * squashX, 0, 0, Math.PI * 2); 
    ctx.fill(); 
    ctx.restore();
  }
  if (hasShield) {
    ctx.save(); 
    ctx.strokeStyle = "#55efc4"; 
    ctx.lineWidth = 3; 
    ctx.beginPath(); 
    ctx.arc(px + player.w / 2, py + player.h / 2, 32, 0, Math.PI * 2); 
    ctx.stroke(); 
    ctx.restore();
  }
  if (magnetTimer > 0 || curHero.id === 4) {
    ctx.save(); 
    ctx.strokeStyle = "rgba(0, 210, 211, 0.75)"; 
    ctx.lineWidth = 2.5; 
    ctx.beginPath(); 
    ctx.arc(px + player.w / 2, py + player.h / 2, 30 + Math.sin(coinAnimTick * 2) * 3, 0, Math.PI * 2); 
    ctx.stroke(); 
    ctx.restore();
  }

  ctx.save();
  ctx.translate(px + player.w / 2, py + player.h / 2 + idleBreath - walkBob);
  let idleSway = player.grounded && Math.abs(player.vx) <= 0.1 ? Math.sin(idleBreathingTick * 0.7) * 0.05 : 0;

  // Icy-Tower-style "somersault" cue: curved speed-swoosh lines rotating with the character
  // while spinning — this is what actually reads as a fast tumble/flip to the eye, far more
  // than the rotation alone (a symmetric character silhouette rotating in place doesn't read
  // as "flipping" without something tracing the motion). Cheap: a few arcs, no extra sprite draws.
  if (player.isSpinning && !player.grounded) {
    ctx.save();
    ctx.rotate(player.rotation);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 3 - i * 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, 30 - i * 7, -0.75, 0.55);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.rotate(player.rotation + idleSway);
  ctx.scale(squashX, squashY);

  // One blit instead of re-running the full figure renderer every frame.
  ctx.drawImage(getHeroSprite(curHero, f, walk, armSwing, isBlinking), -HERO_SPR_C, -HERO_SPR_C);

  ctx.restore();
}

function draw() {
  ctx.save();
  if (renderScale !== 1) ctx.scale(renderScale, renderScale);
  if (screenShake > 0) ctx.translate((Math.random() - 0.5) * screenShake * 2, (Math.random() - 0.5) * screenShake * 2);
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWall();
  if (!lowPerfMode) drawParallaxSky(getPlatformTheme(highestFloor));
  drawAmbientParticles();
  drawPeekers();
  drawPlatforms();
  drawLava();
  drawStars();
  drawHero();

  if (zoneFlashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = (zoneFlashTimer / 26) * 0.35;
    ctx.fillStyle = zoneFlashColor;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }

  if (zoneTimer > 0) {
    ctx.save(); 
    ctx.font = "600 11px Inter, Arial"; 
    ctx.textAlign = "center";
    ctx.fillStyle = "#00d2d3"; 
    ctx.shadowColor = "#000"; 
    ctx.shadowBlur = 10;
    ctx.fillText(zoneText, VIEW_W / 2, 135); 
    ctx.restore(); 
    zoneTimer--;
  }
  if (comboTimer > 0) {
    ctx.save(); 
    ctx.font = "800 italic 26px Barlow Condensed, Arial"; 
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffda69"; 
    ctx.shadowColor = "#000"; 
    ctx.shadowBlur = 8;
    ctx.fillText(comboText, VIEW_W / 2, 175); 
    ctx.restore(); 
    comboTimer--;
  }
  ctx.restore();
}

// True while any full-screen overlay is covering the canvas — used to skip pointless redraws.
function isOverlayOpen() {
  // "gameover-modal" and "jackpot-win-modal" were missing here, so the full scene kept
  // being redrawn at 60fps behind those screens for no visible benefit.
  const ids = ["shop-modal", "sett-modal", "lead-modal", "spin-modal", "privacy-modal", "custom-msg-modal", "main-menu", "boss-battle-modal", "gameover-modal", "jackpot-win-modal", "no-internet-modal"];
  for (let i = 0; i < ids.length; i++) {
    const el = document.getElementById(ids[i]);
    if (el && el.style.display === "flex") return true;
  }
  return false;
}


let lowPerfMode = false, _slowFrameStreak = 0, _lastFrameT = performance.now();
function loop() {
  const _t0 = performance.now();
  // Delta-time normalized to a 60fps baseline (dt=1 at 60fps). Clamped so a paused/backgrounded
  // tab or a single slow frame can't fling the player through the floor on the next tick.
  let dt = (_t0 - _lastFrameT) / (1000 / 60);
  _lastFrameT = _t0;
  if (!isFinite(dt) || dt <= 0) dt = 1;
  dt = Math.min(2.5, Math.max(0.2, dt));
  try {
    if (!window.__sdkAdPaused) {
      if (!isOverlayOpen() && !window.__modernPaused) update(dt);
      const _t1 = performance.now();
      if (!isOverlayOpen()) draw();
      const _t2 = performance.now();
      _lastUpdateMs = _t1 - _t0; _lastDrawMs = _t2 - _t1;
      const total = _lastUpdateMs + _lastDrawMs;
      if (total > 200) {
        console.warn(`SLOW FRAME: update=${_lastUpdateMs.toFixed(0)}ms draw=${_lastDrawMs.toFixed(0)}ms floor=${highestFloor} plat=${platforms.length}`);
      }
      if (total > 33) { _slowFrameStreak++; if (_slowFrameStreak > 120) lowPerfMode = true; }
      else { _slowFrameStreak = 0; lowPerfMode = false; }
      // On a genuinely weak machine (persistent slowness for ~2 seconds), permanently shrink the
      // actual render resolution once — this is what fixes real stutter/freezing at the source
      // instead of just turning extra effects off, and the player never sees the game "get
      // smaller" since CSS keeps stretching it to the same on-screen size.
      if (lowPerfMode && renderScale > 0.7) {
        renderScale = 0.7; applyCanvasResolution();
        // Resizing the canvas can leave old cached patterns/gradients pointing at stale
        // internal state on some (especially older) browser engines — this is what was
        // causing the wall texture to render as a dark, "cracked"-looking mess after the
        // resolution dropped. Clearing the caches forces them to be rebuilt cleanly
        // against the new canvas, which costs nothing (they rebuild lazily, once).
        for (const k in _brickPatternCache) delete _brickPatternCache[k];
        for (const k in _platGradCache) delete _platGradCache[k];
        _topFogGrad = null; _fogTheme = null;
      }
    }
  } catch (err) {
    console.error("Game loop error (caught, continuing):", err);
  }
  requestAnimationFrame(loop);
}
let _lastUpdateMs = 0, _lastDrawMs = 0;

menuBestScore.innerText = bestScore;
updateCoinsUI();
checkInternetStatus();
updateSettingsUI();
initializeLanguage();
applyGameZoom();
loop();
