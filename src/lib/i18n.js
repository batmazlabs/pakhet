// Batmaz Labs 20-Dil Otomatik Yerelleştirme Motoru
// Desteklenen 20 dil: en, tr, es, fr, de, pt, it, nl, ru, ar, ja, ko, zh-Hans, zh-Hant, hi, id, pl, sv, uk, vi
// Cihaz dilini otomatik algılar; desteklenmeyen dillerde küresel İngilizce (en) ile açılır.

export const SUPPORTED_LANGS = [
  { code: 'en', name: 'English' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt', name: 'Português' },
  { code: 'it', name: 'Italiano' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'ru', name: 'Русский' },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'zh-Hans', name: '简体中文' },
  { code: 'zh-Hant', name: '繁體中文' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'pl', name: 'Polski' },
  { code: 'sv', name: 'Svenska' },
  { code: 'uk', name: 'Українська' },
  { code: 'vi', name: 'Tiếng Việt' },
];

const LANG_SET = new Set(SUPPORTED_LANGS.map((l) => l.code));

const EN = {
  tab_home: 'Home', tab_map: 'Map', tab_calls: 'Hunts', tab_board: 'Leaders', tab_profile: 'Profile',
  home_title_pre: 'what are we', home_title_em: 'hunting today?',
  home_sub: 'Type any item to see only matching shops and top-rated picks nearby.',
  search_btn: 'Search', search_ph: 'Lahmacun, deodorant, bolt…',
  active_hunts: 'Active hunts', featured_title: '🔥 Treasure Hunt: Top Missions',
  featured_sub: 'People are waiting! Be the first to spot it, earn multiplied XP and rank up.',
  see_all: 'All', ask_cta: "Can't find it? Start a hunt",
  city_view: '🏙️ City', sat_view: '🛰️ Satellite',
  show_results: 'Show results ({n})', fit_results: 'Fit map',
  confirm_here_q: 'Is this the spot?', confirm_here_yes: 'Yes, open', confirm_here_no: 'Cancel',
  crash_title: 'Your data is safe',
  crash_desc: 'Pakhet caught an unexpected screen error. Nothing was lost—tap below to recover.',
  crash_retry: 'Reload app', crash_continue: 'Continue',
  update_title: 'Update available', update_forced_title: 'Update required',
  update_desc: 'Pakhet v{ver} is ready with improvements and fixes.',
  update_now: 'Update now', update_later: 'Later (24h)',
  review_title: 'Enjoying Pakhet?',
  review_desc: 'Your quick rating helps local hunters discover Pakhet.',
  review_yes: 'Rate Pakhet', review_later: 'Not now',
  settings_title: 'Settings & Privacy', lang_title: 'Language', lang_auto: 'Auto (Device language)',
  feedback_btn: 'Send Feedback', feedback_copied: 'Support email copied: support@batmazlabs.com',
  promo_title: 'Promo Code', promo_ph: 'Enter promo code', promo_apply: 'Apply',
  promo_ok: 'Promo activated! Ad-free Premium unlocked.', promo_invalid: 'Invalid promo code.',
  battery_title: 'Background Reliability', battery_desc: 'Disable battery restrictions so arrival & nearby hunt alerts work reliably.',
  battery_btn: 'Allow background battery', battery_ok: 'Unrestricted ✓',
  privacy_policy: 'Privacy Policy', eula_link: 'Terms of Use (EULA)',
  export_data: 'Export My Data (JSON)', delete_data: 'Clear Activity History', delete_profile: 'Delete Profile Permanently',
  version_label: 'Version',
  // Core discovery, results, place card, stock, navigation, AR & leaderboard
  shops_within_2km: 'Shops within 2 km',
  no_open_calls: 'No open hunts nearby yet. Start the first hunt if you cannot find an item.',
  quick_review_cta: 'Just shopped? Review an item (+XP)',
  did_you_mean: 'Did you mean?',
  sort_rating: 'Top rated', sort_recommended: 'Recommended', sort_nearest: 'Nearest', open_now: 'Open now',
  directions_btn: 'Directions', ar_view_btn: 'View in AR', add_stock_cta: 'Add product, stock & rating here',
  in_stock_yes: 'In stock', out_of_stock_no: 'Not here',
  seen_here: 'Confirmed here', no_reports_yet: 'No one has reported items at this shop yet.',
  usually_here: 'Usually available here', estimate_tag: 'estimate',
  confirmed_by_users: 'Confirmed by community', estimated_places: 'Estimated: likely available here',
  shops_title: 'Shops', ask_if_missing: "Didn't find it? Ask the community", start_hunt_btn: 'Start a hunt',
  board_title: 'Pakhet Leaderboard', scope_mah: 'Neighborhood', scope_semt: 'District', scope_il: 'City', scope_global: 'All',
};

const TR = {
  tab_home: 'Ana Sayfa', tab_map: 'Harita', tab_calls: 'Çağrılar', tab_board: 'Liderlik', tab_profile: 'Profil',
  home_title_pre: 'bugün ne', home_title_em: 'avlıyoruz?',
  home_sub: 'Ürünü yaz, haritada sadece o ürünün olduğu yerleri ve en yüksek puanlılarını gör.',
  search_btn: 'Ara', search_ph: 'Lahmacun, deodorant, cıvata…',
  active_hunts: 'Aktif hazine avı', featured_title: '🔥 Hazine Avı: Öne Çıkan Görevler',
  featured_sub: 'Bu ürünleri arayanlar sırada bekliyor! İlk bulan sen ol, katlanan XP’yi kap ve rütbe atla.',
  see_all: 'Tümü', ask_cta: 'Bulamadığın bir şey mi var? Çağrı aç',
  city_view: '🏙️ Şehir', sat_view: '🛰️ Uydu',
  show_results: 'Sonuçları göster ({n})', fit_results: 'Sığdır',
  confirm_here_q: 'Burası mı?', confirm_here_yes: 'Evet, aç', confirm_here_no: 'Vazgeç',
  crash_title: 'Verileriniz güvende',
  crash_desc: 'Beklenmedik bir ekran hatası yakalandı. Hiçbir kaydın silinmedi; aşağıdan devam edebilirsin.',
  crash_retry: 'Yeniden dene', crash_continue: 'Devam et',
  update_title: 'Yeni sürüm hazır', update_forced_title: 'Güncelleme gerekli',
  update_desc: 'Pakhet v{ver} yayında! Yeni özellikler ve iyileştirmeler için güncelle.',
  update_now: 'Şimdi güncelle', update_later: 'Daha sonra (24 sa)',
  review_title: 'Pakhet işine yaradı mı?',
  review_desc: 'Kısa bir puanlamanla daha fazla yerel avcının bizi bulmasına destek ol.',
  review_yes: 'Pakhet’i Puanla', review_later: 'Şimdi değil',
  settings_title: 'Ayarlar & KVKK', lang_title: 'Uygulama Dili', lang_auto: 'Otomatik (Cihaz dili)',
  feedback_btn: 'Geri Bildirim Gönder', feedback_copied: 'Destek adresi kopyalandı: support@batmazlabs.com',
  promo_title: 'Promo Kod', promo_ph: 'Promo kodunu yaz', promo_apply: 'Uygula',
  promo_ok: 'Promo kod uygulandı! Reklamsız Premium açıldı.', promo_invalid: 'Geçersiz promo kod.',
  battery_title: 'Pil Optimizasyonu', battery_desc: 'Varış ve yakındaki çağrı bildirimlerinin kesilmemesi için pil kısıtlamasını kapat.',
  battery_btn: 'Pil kısıtlamasını kaldır', battery_ok: 'Kısıtsız ✓',
  privacy_policy: 'Gizlilik Politikası', eula_link: 'Kullanım Koşulları (EULA)',
  export_data: 'Verilerimi Dışa Aktar (JSON)', delete_data: 'Katkı & Arama Bilgilerimi Sil', delete_profile: 'Profilimi ve Hesabımı Kalıcı Sil',
  version_label: 'Sürüm',
  // Keşif, sonuçlar, dükkan kartı, stok, rota, AR & liderlik
  shops_within_2km: '2 km içinde dükkan',
  no_open_calls: 'Çevrende şu an açık çağrı yok. Aradığını bulamazsan ilk çağrıyı sen aç.',
  quick_review_cta: 'Az önce alışveriş yaptın mı? Yorumla (+XP)',
  did_you_mean: 'Bunu mu demek istediniz?',
  sort_rating: 'En iyi puan', sort_recommended: 'Önerilen', sort_nearest: 'En yakın', open_now: 'Şu an açık',
  directions_btn: 'Yol tarifi', ar_view_btn: "AR'da gör", add_stock_cta: 'Buradan ürün, stok & puan ekle',
  in_stock_yes: 'Var', out_of_stock_no: 'Yok',
  seen_here: 'Burada görülenler', no_reports_yet: 'Henüz kimse bu dükkandan ürün bildirmedi.',
  usually_here: 'Burada genelde bulunur', estimate_tag: 'tahmin',
  confirmed_by_users: 'Kullanıcılar burada gördü', estimated_places: 'Tahmin: burada bulunabilir',
  shops_title: 'Dükkanlar', ask_if_missing: 'Bulamadın mı? Bilenlere sor', start_hunt_btn: 'Çağrı aç',
  board_title: 'Pakhet Liderlik Panosu', scope_mah: 'Mahalle', scope_semt: 'Semt', scope_il: 'İl', scope_global: 'Türkiye',
};

const DICT = {
  en: EN,
  tr: TR,
  es: {
    tab_home: 'Inicio', tab_map: 'Mapa', tab_calls: 'Cazas', tab_board: 'Líderes', tab_profile: 'Perfil',
    home_title_pre: '¿qué', home_title_em: 'cazamos hoy?', search_btn: 'Buscar', active_hunts: 'Cazas activas',
    featured_title: '🔥 Misiones destacadas', see_all: 'Todo', ask_cta: '¿No lo encuentras? Crea una caza',
    city_view: '🏙️ Ciudad', sat_view: '🛰️ Satélite', show_results: 'Ver resultados ({n})',
    confirm_here_q: '¿Es aquí?', confirm_here_yes: 'Sí, abrir', confirm_here_no: 'Cancelar',
    crash_title: 'Tus datos están seguros', crash_retry: 'Reintentar', update_title: 'Actualización disponible',
    update_now: 'Actualizar', update_later: 'Más tarde', settings_title: 'Ajustes y Privacidad',
    lang_title: 'Idioma', feedback_btn: 'Enviar comentarios', privacy_policy: 'Política de privacidad',
  },
  fr: {
    tab_home: 'Accueil', tab_map: 'Carte', tab_calls: 'Chasses', tab_board: 'Classement', tab_profile: 'Profil',
    home_title_pre: 'que', home_title_em: 'chassons-nous ?', search_btn: 'Chercher', active_hunts: 'Chasses actives',
    featured_title: '🔥 Missions à la une', see_all: 'Tout', ask_cta: 'Introuvable ? Lancer une chasse',
    city_view: '🏙️ Ville', sat_view: '🛰️ Satellite', show_results: 'Voir les résultats ({n})',
    confirm_here_q: 'Est-ce ici ?', confirm_here_yes: 'Oui, ouvrir', confirm_here_no: 'Annuler',
    crash_title: 'Vos données sont en sécurité', crash_retry: 'Réessayer', update_title: 'Mise à jour disponible',
    update_now: 'Mettre à jour', update_later: 'Plus tard', settings_title: 'Paramètres & Confidentialité',
    lang_title: 'Langue', feedback_btn: 'Envoyer un avis', privacy_policy: 'Politique de confidentialité',
  },
  de: {
    tab_home: 'Start', tab_map: 'Karte', tab_calls: 'Jagden', tab_board: 'Rangliste', tab_profile: 'Profil',
    home_title_pre: 'was', home_title_em: 'jagen wir heute?', search_btn: 'Suchen', active_hunts: 'Aktive Jagden',
    featured_title: '🔥 Top-Missionen', see_all: 'Alle', ask_cta: 'Nicht gefunden? Jagd starten',
    city_view: '🏙️ Stadt', sat_view: '🛰️ Satellit', show_results: 'Ergebnisse ({n})',
    confirm_here_q: 'Ist es hier?', confirm_here_yes: 'Ja, öffnen', confirm_here_no: 'Abbrechen',
    crash_title: 'Deine Daten sind sicher', crash_retry: 'Erneut versuchen', update_title: 'Update verfügbar',
    update_now: 'Aktualisieren', update_later: 'Später', settings_title: 'Einstellungen & Datenschutz',
    lang_title: 'Sprache', feedback_btn: 'Feedback senden', privacy_policy: 'Datenschutz',
  },
  pt: {
    tab_home: 'Início', tab_map: 'Mapa', tab_calls: 'Caças', tab_board: 'Ranking', tab_profile: 'Perfil',
    home_title_pre: 'o que', home_title_em: 'caçamos hoje?', search_btn: 'Buscar', active_hunts: 'Caças ativas',
    featured_title: '🔥 Missões em destaque', see_all: 'Tudo', ask_cta: 'Não achou? Iniciar caça',
    city_view: '🏙️ Cidade', sat_view: '🛰️ Satélite', show_results: 'Ver resultados ({n})',
    confirm_here_q: 'É aqui?', confirm_here_yes: 'Sim, abrir', confirm_here_no: 'Cancelar',
    crash_title: 'Seus dados estão seguros', crash_retry: 'Tentar novamente', settings_title: 'Configurações e Privacidade',
    lang_title: 'Idioma', feedback_btn: 'Enviar feedback', privacy_policy: 'Política de Privacidade',
  },
  it: {
    tab_home: 'Home', tab_map: 'Mappa', tab_calls: 'Cacce', tab_board: 'Classifica', tab_profile: 'Profilo',
    home_title_pre: 'cosa', home_title_em: 'cerchiamo oggi?', search_btn: 'Cerca', active_hunts: 'Cacce attive',
    featured_title: '🔥 Missioni in evidenza', see_all: 'Tutti', ask_cta: 'Non lo trovi? Apri una caccia',
    city_view: '🏙️ Città', sat_view: '🛰️ Satellite', show_results: 'Mostra risultati ({n})',
    confirm_here_q: 'È questo il posto?', confirm_here_yes: 'Sì, apri', confirm_here_no: 'Annulla',
    crash_title: 'I tuoi dati sono al sicuro', crash_retry: 'Riprova', settings_title: 'Impostazioni e Privacy',
    lang_title: 'Lingua', feedback_btn: 'Invia feedback', privacy_policy: 'Informativa Privacy',
  },
  nl: {
    tab_home: 'Start', tab_map: 'Kaart', tab_calls: 'Jachten', tab_board: 'Top', tab_profile: 'Profiel',
    home_title_pre: 'wat', home_title_em: 'zoeken we?', search_btn: 'Zoek', active_hunts: 'Actieve jachten',
    city_view: '🏙️ Stad', sat_view: '🛰️ Satelliet', show_results: 'Resultaten ({n})',
    crash_title: 'Je gegevens zijn veilig', crash_retry: 'Opnieuw proberen', settings_title: 'Instellingen & Privacy',
    lang_title: 'Taal', feedback_btn: 'Feedback sturen', privacy_policy: 'Privacybeleid',
  },
  ru: {
    tab_home: 'Главная', tab_map: 'Карта', tab_calls: 'Запросы', tab_board: 'Лидеры', tab_profile: 'Профиль',
    home_title_pre: 'что', home_title_em: 'ищем сегодня?', search_btn: 'Найти', active_hunts: 'Активные поиски',
    featured_title: '🔥 Главные задания', see_all: 'Все', ask_cta: 'Не нашли? Открыть запрос',
    city_view: '🏙️ Город', sat_view: '🛰️ Спутник', show_results: 'Показать ({n})',
    confirm_here_q: 'Это здесь?', confirm_here_yes: 'Да, открыть', confirm_here_no: 'Отмена',
    crash_title: 'Ваши данные в безопасности', crash_retry: 'Повторить', settings_title: 'Настройки и конфиденциальность',
    lang_title: 'Язык', feedback_btn: 'Отправить отзыв', privacy_policy: 'Политика конфиденциальности',
  },
  ar: {
    tab_home: 'الرئيسية', tab_map: 'الخريطة', tab_calls: 'الطلبات', tab_board: 'الصدارة', tab_profile: 'حسابي',
    home_title_pre: 'عمّ', home_title_em: 'نبحث اليوم؟', search_btn: 'بحث', active_hunts: 'مهام نشطة',
    featured_title: '🔥 مهام مميزة', see_all: 'الكل', ask_cta: 'لم تجده؟ افتح طلباً',
    city_view: '🏙️ مدينة', sat_view: '🛰️ قمر صناعي', show_results: 'عرض النتائج ({n})',
    confirm_here_q: 'هل هذا هو المكان؟', confirm_here_yes: 'نعم، افتح', confirm_here_no: 'إلغاء',
    crash_title: 'بياناتك بأمان', crash_retry: 'إعادة المحاولة', settings_title: 'الإعدادات والخصوصية',
    lang_title: 'اللغة', feedback_btn: 'إرسال ملاحظات', privacy_policy: 'سياسة الخصوصية',
  },
  ja: {
    tab_home: 'ホーム', tab_map: 'マップ', tab_calls: 'ハント', tab_board: 'ランキング', tab_profile: 'プロフィール',
    home_title_pre: '今日は何を', home_title_em: '探しますか？', search_btn: '検索', active_hunts: '進行中のハント',
    featured_title: '🔥 注目のミッション', see_all: 'すべて', ask_cta: '見つからない？リクエストする',
    city_view: '🏙️ 地図', sat_view: '🛰️ 衛星', show_results: '結果を表示 ({n})',
    confirm_here_q: 'ここですか？', confirm_here_yes: 'はい', confirm_here_no: 'キャンセル',
    crash_title: 'データは安全です', crash_retry: '再試行', settings_title: '設定とプライバシー',
    lang_title: '言語', feedback_btn: 'フィードバック送信', privacy_policy: 'プライバシーポリシー',
  },
  ko: {
    tab_home: '홈', tab_map: '지도', tab_calls: '헌트', tab_board: '리더보드', tab_profile: '프로필',
    home_title_pre: '오늘 무엇을', home_title_em: '찾으시나요?', search_btn: '검색', active_hunts: '진행 중인 헌트',
    featured_title: '🔥 인기 미션', see_all: '전체', ask_cta: '못 찾으셨나요? 요청 올리기',
    city_view: '🏙️ 지도', sat_view: '🛰️ 위성', show_results: '결과 보기 ({n})',
    confirm_here_q: '여기가 맞나요?', confirm_here_yes: '예, 열기', confirm_here_no: '취소',
    crash_title: '데이터는 안전합니다', crash_retry: '다시 시도', settings_title: '설정 및 개인정보',
    lang_title: '언어', feedback_btn: '피드백 보내기', privacy_policy: '개인정보 처리방침',
  },
  'zh-Hans': {
    tab_home: '首页', tab_map: '地图', tab_calls: '搜寻', tab_board: '排行榜', tab_profile: '我的',
    home_title_pre: '今天想', home_title_em: '找什么？', search_btn: '搜索', active_hunts: '进行中的任务',
    featured_title: '🔥 热门任务', see_all: '全部', ask_cta: '没找到？发起求助',
    city_view: '🏙️ 城市', sat_view: '🛰️ 卫星', show_results: '查看结果 ({n})',
    confirm_here_q: '是这里吗？', confirm_here_yes: '是，打开', confirm_here_no: '取消',
    crash_title: '您的数据很安全', crash_retry: '重试', settings_title: '设置与隐私',
    lang_title: '语言', feedback_btn: '发送反馈', privacy_policy: '隐私政策',
  },
  'zh-Hant': {
    tab_home: '首頁', tab_map: '地圖', tab_calls: '搜尋', tab_board: '排行榜', tab_profile: '我的',
    home_title_pre: '今天想', home_title_em: '找什麼？', search_btn: '搜尋', active_hunts: '進行中的任務',
    featured_title: '🔥 熱門任務', see_all: '全部', ask_cta: '找不到？發起求助',
    city_view: '🏙️ 城市', sat_view: '🛰️ 衛星', show_results: '查看結果 ({n})',
    confirm_here_q: '是這裡嗎？', confirm_here_yes: '是，開啟', confirm_here_no: '取消',
    crash_title: '您的資料很安全', crash_retry: '重試', settings_title: '設定與隱私',
    lang_title: '語言', feedback_btn: '傳送意見回饋', privacy_policy: '隱私權政策',
  },
  hi: {
    tab_home: 'होम', tab_map: 'मैप', tab_calls: 'खोज', tab_board: 'लीडरबोर्ड', tab_profile: 'प्रोफ़ाइल',
    home_title_pre: 'आज क्या', home_title_em: 'खोजें?', search_btn: 'खोजें', active_hunts: 'सक्रिय खोज',
    city_view: '🏙️ शहर', sat_view: '🛰️ सैटेलाइट', show_results: 'परिणाम देखें ({n})',
    crash_title: 'आपका डेटा सुरक्षित है', crash_retry: 'पुनः प्रयास करें', settings_title: 'सेटिंग्स और गोपनीयता',
    lang_title: 'भाषा', feedback_btn: 'फ़ीडबैक भेजें', privacy_policy: 'गोपनीयता नीति',
  },
  id: {
    tab_home: 'Beranda', tab_map: 'Peta', tab_calls: 'Buruan', tab_board: 'Peringkat', tab_profile: 'Profil',
    home_title_pre: 'mau cari', home_title_em: 'apa hari ini?', search_btn: 'Cari', active_hunts: 'Buruan aktif',
    city_view: '🏙️ Kota', sat_view: '🛰️ Satelit', show_results: 'Lihat hasil ({n})',
    crash_title: 'Data Anda aman', crash_retry: 'Coba lagi', settings_title: 'Pengaturan & Privasi',
    lang_title: 'Bahasa', feedback_btn: 'Kirim Masukan', privacy_policy: 'Kebijakan Privasi',
  },
  pl: {
    tab_home: 'Start', tab_map: 'Mapa', tab_calls: 'Łowy', tab_board: 'Ranking', tab_profile: 'Profil',
    home_title_pre: 'czego dziś', home_title_em: 'szukamy?', search_btn: 'Szukaj', active_hunts: 'Aktywne łowy',
    city_view: '🏙️ Miasto', sat_view: '🛰️ Satelita', show_results: 'Pokaż wyniki ({n})',
    crash_title: 'Twoje dane są bezpieczne', crash_retry: 'Spróbuj ponownie', settings_title: 'Ustawienia i Prywatność',
    lang_title: 'Język', feedback_btn: 'Wyślij opinię', privacy_policy: 'Polityka prywatności',
  },
  sv: {
    tab_home: 'Hem', tab_map: 'Karta', tab_calls: 'Jakter', tab_board: 'Topplista', tab_profile: 'Profil',
    home_title_pre: 'vad', home_title_em: 'jagar vi idag?', search_btn: 'Sök', active_hunts: 'Aktiva jakter',
    city_view: '🏙️ Stad', sat_view: '🛰️ Satellit', show_results: 'Visa resultat ({n})',
    crash_title: 'Dina data är säkra', crash_retry: 'Försök igen', settings_title: 'Inställningar & Integritet',
    lang_title: 'Språk', feedback_btn: 'Skicka feedback', privacy_policy: 'Integritetspolicy',
  },
  uk: {
    tab_home: 'Головна', tab_map: 'Мапа', tab_calls: 'Пошуки', tab_board: 'Лідери', tab_profile: 'Профіль',
    home_title_pre: 'що', home_title_em: 'шукаємо сьогодні?', search_btn: 'Пошук', active_hunts: 'Активні пошуки',
    city_view: '🏙️ Місто', sat_view: '🛰️ Супутник', show_results: 'Показати ({n})',
    crash_title: 'Ваші дані в безпеці', crash_retry: 'Спробувати ще', settings_title: 'Налаштування та Приватність',
    lang_title: 'Мова', feedback_btn: 'Надіслати відгук', privacy_policy: 'Політика конфіденційності',
  },
  vi: {
    tab_home: 'Trang chủ', tab_map: 'Bản đồ', tab_calls: 'Săn tìm', tab_board: 'Xếp hạng', tab_profile: 'Hồ sơ',
    home_title_pre: 'hôm nay', home_title_em: 'tìm gì nào?', search_btn: 'Tìm', active_hunts: 'Nhiệm vụ mở',
    city_view: '🏙️ Thành phố', sat_view: '🛰️ Vệ tinh', show_results: 'Xem kết quả ({n})',
    crash_title: 'Dữ liệu của bạn an toàn', crash_retry: 'Thử lại', settings_title: 'Cài đặt & Quyền riêng tư',
    lang_title: 'Ngôn ngữ', feedback_btn: 'Gửi phản hồi', privacy_policy: 'Chính sách quyền riêng tư',
  },
};

export function resolveLocale(rawLang) {
  const raw = String(rawLang || '').trim();
  // Batmaz Labs 20-Dil Standardı: açılışta telefon dilini algılar, desteklenmeyen dillerde en (İngilizce) açılır
  if (!raw || raw === 'auto') return detectDeviceLang();
  if (LANG_SET.has(raw)) return raw;
  const low = raw.toLowerCase();
  if (low.startsWith('zh')) {
    return /tw|hk|mo|hant/.test(low) ? 'zh-Hant' : 'zh-Hans';
  }
  const base = low.split(/[-_]/)[0];
  if (LANG_SET.has(base)) return base;
  return 'en';
}

export function detectDeviceLang(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const list = nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : ['en'];
  for (const item of list) {
    const low = String(item || '').toLowerCase();
    if (!low) continue;
    if (low.startsWith('zh')) return /tw|hk|mo|hant/.test(low) ? 'zh-Hant' : 'zh-Hans';
    const base = low.split(/[-_]/)[0];
    if (LANG_SET.has(base)) return base;
  }
  return 'en';
}

let currentLang = detectDeviceLang();

export function getLang() {
  return currentLang;
}

export function setLang(pref) {
  currentLang = resolveLocale(pref);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  }
  return currentLang;
}

export function t(key, vars = null) {
  const pack = DICT[currentLang] || EN;
  let str = pack[key] ?? EN[key] ?? TR[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}
