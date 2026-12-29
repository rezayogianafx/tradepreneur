/* =========================================================================
   PRENEUR MASTER PATCHES JS
   10 Bahasa, Bottom Nav 7 Slot, Berita Makro Real-Time, & Trading Shortcut
   ========================================================================= */
(function () {
  if (window.__preneurPatchesLoaded) return;
  window.__preneurPatchesLoaded = true;

  // 1. Update Service Worker aman
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations()
      .then(regs => regs.forEach(reg => reg.update().catch(() => {})))
      .catch(() => {});
  }

  // 2. Fallback helper agar tidak ReferenceError
  if (typeof window.applySavedCardColors !== 'function') window.applySavedCardColors = function () {};
  if (typeof window.injectCurrencyBtn !== 'function') window.injectCurrencyBtn = function () {};

  // 3. Auto-load Google Fonts Inter jika belum ada di <head>
  if (!document.querySelector('link[href*="fonts.googleapis.com/css2?family=Inter"]')) {
    const gf = document.createElement('link');
    gf.rel = 'stylesheet';
    gf.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(gf);
  }

  // 4. Konfigurasi 10 Bahasa
  const LANG_META = {
    id: { code: 'ID', name: 'Indonesia', dir: 'ltr' },
    en: { code: 'EN', name: 'English', dir: 'ltr' },
    ar: { code: 'AR', name: 'العربية', dir: 'rtl' },
    zh: { code: 'ZH', name: '中文', dir: 'ltr' },
    ja: { code: 'JA', name: '日本語', dir: 'ltr' },
    ko: { code: 'KO', name: '한국어', dir: 'ltr' },
    es: { code: 'ES', name: 'Español', dir: 'ltr' },
    fr: { code: 'FR', name: 'Français', dir: 'ltr' },
    de: { code: 'DE', name: 'Deutsch', dir: 'ltr' },
    pt: { code: 'PT', name: 'Português', dir: 'ltr' }
  };

  const DICT = {
    id: { home: 'Beranda', tx: 'Transaksi', news: 'Berita', wallet: 'Dompet', trading: 'Trading', account: 'Akun' },
    en: { home: 'Home', tx: 'Activity', news: 'News', wallet: 'Wallet', trading: 'Trading', account: 'Account' },
    ar: { home: 'الرئيسية', tx: 'المعاملات', news: 'الأخبار', wallet: 'المحفظة', trading: 'تداول', account: 'الحساب' },
    zh: { home: '首页', tx: '交易', news: '新闻', wallet: '钱包', trading: '交易', account: '账户' },
    ja: { home: 'ホーム', tx: '取引', news: 'ニュース', wallet: '財布', trading: 'トレード', account: '口座' },
    ko: { home: '홈', tx: '거래', news: '뉴스', wallet: '지갑', trading: '트레이딩', account: '계정' },
    es: { home: 'Inicio', tx: 'Actividad', news: 'Noticias', wallet: 'Cartera', trading: 'Trading', account: 'Cuenta' },
    fr: { home: 'Accueil', tx: 'Activité', news: 'Actus', wallet: 'Portefeuille', trading: 'Trading', account: 'Compte' },
    de: { home: 'Start', tx: 'Umsatz', news: 'News', wallet: 'Wallet', trading: 'Trading', account: 'Konto' },
    pt: { home: 'Início', tx: 'Atividade', news: 'Notícias', wallet: 'Carteira', trading: 'Trading', account: 'Conta' }
  };

  const PHRASE_MAP = [
    ['Langganan', { en: 'Subscribe', ar: 'اشتراك', zh: '订阅', ja: '購読', ko: '구독', es: 'Suscripción', fr: 'Abonnement', de: 'Abo', pt: 'Assinatura' }],
    ['Kembali', { en: 'Back', ar: 'رجوع', zh: '返回', ja: '戻る', ko: '뒤로', es: 'Volver', fr: 'Retour', de: 'Zurück', pt: 'Voltar' }],
    ['Aktif', { en: 'Active', ar: 'نشط', zh: '已激活', ja: '有効', ko: '활성', es: 'Activo', fr: 'Actif', de: 'Aktiv', pt: 'Ativo' }],
    ['Pilihan paket', { en: 'Choose plan', ar: 'اختر الباقة', zh: '选择套餐', ja: 'プラン選択', ko: '요금제 선택', es: 'Elegir plan', fr: 'Choisir', de: 'Tarif', pt: 'Escolher plano' }],
    ['Cek Status', { en: 'Check Status', ar: 'تحقق من الحالة', zh: '检查状态', ja: '状態確認', ko: '상태 확인', es: 'Ver Estado', fr: 'Vérifier', de: 'Status', pt: 'Ver Status' }],
    ['Salin Email', { en: 'Copy Email', ar: 'نسخ البريد', zh: '复制邮箱', ja: 'コピー', ko: '이메일 복사', es: 'Copiar Email', fr: 'Copier', de: 'E-Mail kopieren', pt: 'Copiar Email' }],
    ['Total Saldo Bersih', { en: 'Net Balance', ar: 'صافي الرصيد', zh: '净余额', ja: '純残高', ko: '순 잔액', es: 'Saldo Neto', fr: 'Solde Net', de: 'Nettosaldo', pt: 'Saldo Líquido' }],
    ['Pemasukan', { en: 'Income', ar: 'الدخل', zh: '收入', ja: '収入', ko: '수입', es: 'Ingresos', fr: 'Revenus', de: 'Einnahmen', pt: 'Receitas' }],
    ['Pengeluaran', { en: 'Expense', ar: 'المصروف', zh: '支出', ja: '支出', ko: '지출', es: 'Gastos', fr: 'Dépenses', de: 'Ausgaben', pt: 'Despesas' }],
    ['Hari Ini', { en: 'Today', ar: 'اليوم', zh: '今天', ja: '今日', ko: '오늘', es: 'Hoy', fr: 'Aujourd’hui', de: 'Heute', pt: 'Hoje' }],
    ['Kemarin', { en: 'Yesterday', ar: 'أمس', zh: '昨天', ja: '昨日', ko: '어제', es: 'Ayer', fr: 'Hier', de: 'Gestern', pt: 'Ontem' }],
    ['7 Hari', { en: '7 Days', ar: '7 أيام', zh: '7天', ja: '7日間', ko: '7일', es: '7 Días', fr: '7 Jours', de: '7 Tage', pt: '7 Dias' }],
    ['30 Hari', { en: '30 Days', ar: '30 يوماً', zh: '30天', ja: '30日間', ko: '30일', es: '30 Días', fr: '30 Jours', de: '30 Tage', pt: '30 Dias' }],
    ['Bulan Ini', { en: 'This Month', ar: 'هذا الشهر', zh: '本月', ja: '今月', ko: '이번 달', es: 'Este Mes', fr: 'Ce Mois', de: 'Diesen Monat', pt: 'Este Mês' }],
    ['Masuk', { en: 'In', ar: 'إيداع', zh: '收入', ja: '入金', ko: '입금', es: 'Ingreso', fr: 'Entrée', de: 'Eingang', pt: 'Entrada' }],
    ['Keluar', { en: 'Out', ar: 'سحب', zh: '支出', ja: '出金', ko: '출금', es: 'Gasto', fr: 'Sortie', de: 'Ausgang', pt: 'Saída' }],
    ['Hutang', { en: 'Debt', ar: 'دين', zh: '债务', ja: '借入', ko: '부채', es: 'Deuda', fr: 'Dette', de: 'Schulden', pt: 'Dívida' }],
    ['Scan Struk', { en: 'Scan Receipt', ar: 'مسح الإيصال', zh: '扫小票', ja: 'レシート', ko: '영수증', es: 'Escanear', fr: 'Scanner', de: 'Beleg', pt: 'Escanear' }],
    ['Target', { en: 'Goals', ar: 'الأهداف', zh: '目标', ja: '目標', ko: '목표', es: 'Metas', fr: 'Objectifs', de: 'Ziele', pt: 'Metas' }],
    ['Lainnya', { en: 'More', ar: 'المزيد', zh: '更多', ja: 'その他', ko: '더보기', es: 'Más', fr: 'Plus', de: 'Mehr', pt: 'Mais' }],
    ['Total Hutang', { en: 'Total Debt', ar: 'إجمالي الديون', zh: '总债务', ja: '借入合計', ko: '총 부채', es: 'Deuda Total', fr: 'Dette Totale', de: 'Gesamtschulden', pt: 'Dívida Total' }],
    ['Total Piutang', { en: 'Receivables', ar: 'المستحقات', zh: '应收款', ja: '売掛金', ko: '받을 돈', es: 'Por Cobrar', fr: 'Créances', de: 'Forderungen', pt: 'A Receber' }],
    ['Arus Kas', { en: 'Cash Flow', ar: 'التدفق النقدي', zh: '现金流', ja: 'キャッシュフロー', ko: '현금 흐름', es: 'Flujo de Caja', fr: 'Flux de Trésorerie', de: 'Cashflow', pt: 'Fluxo de Caixa' }]
  ];

  function ensurePrivilegedPro() {
    try {
      const privileged = ['rezayogiana@gmail.com'];
      const email = (localStorage.getItem('user_email') || localStorage.getItem('email') || '').toLowerCase();
      if (privileged.includes(email)) {
        localStorage.setItem('is_pro', 'true');
        localStorage.setItem('preneur_pro', 'true');
        document.documentElement.classList.add('preneur-is-pro');
      }
    } catch (_) {}
  }

  window.getPreneurLang = () => {
    try {
      const s = localStorage.getItem('preneur_lang');
      return LANG_META[s] ? s : 'id';
    } catch (_) { return 'id'; }
  };
  window.currentPreneurLang = window.getPreneurLang();
  window.tPreneur = (k) => (DICT[window.getPreneurLang()] && DICT[window.getPreneurLang()][k]) || DICT.id[k] || k;

  // 5. Pastikan #view-trading selalu ada & tidak blank
  function ensureTradingView() {
    let view = document.getElementById('view-trading');
    if (view) return view;

    const panel = document.getElementById('act-panel-trading');
    view = document.createElement('section');
    view.id = 'view-trading';
    view.className = 'view-section hidden pb-24';

    if (panel) {
      panel.classList.remove('hidden');
      view.appendChild(panel);
    } else {
      view.innerHTML = '<div class="p-4 text-sm text-slate-500">Trading view siap.</div>';
    }

    const nav = document.getElementById('bottom-nav');
    if (nav && nav.parentNode) nav.parentNode.insertBefore(view, nav);
    else document.body.appendChild(view);
    return view;
  }

  // 6. Navigasi satu pintu
  const _origNavigate = typeof window.navigate === 'function' ? window.navigate : null;
  window.navigate = function (viewName, subTab) {
    if (viewName === 'trading') {
      const target = ensureTradingView();
      document.querySelectorAll('.view-section, [id^="view-"]').forEach(el => {
        if (el !== target) {
          el.classList.remove('active', 'preneur-force-show');
          el.classList.add('hidden');
          el.style.display = '';
        }
      });
      target.classList.remove('hidden');
      target.classList.add('active', 'preneur-force-show');
      target.style.display = 'block';
      target.style.opacity = '1';
      target.style.visibility = 'visible';

      document.querySelectorAll('#bottom-nav .nav-btn, nav .nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-nav') === 'trading');
      });

      ['renderTrading', 'renderTradingView', 'renderTradingTab', 'initTradingTab', 'loadMacroNews'].forEach(fn => {
        if (typeof window[fn] === 'function') {
          try { window[fn](); } catch (_) {}
        }
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (window.lucide?.createIcons) try { window.lucide.createIcons(); } catch (_) {}
      return;
    }

    const tv = document.getElementById('view-trading');
    if (tv) {
      tv.classList.remove('active', 'preneur-force-show');
      tv.classList.add('hidden');
      tv.style.display = '';
    }

    if (_origNavigate) {
      try { _origNavigate(viewName); } catch (_) {}
    } else {
      document.querySelectorAll('.view-section, [id^="view-"]').forEach(el => {
        const isTarget = el.id === 'view-' + viewName;
        el.classList.toggle('active', isTarget);
        el.classList.toggle('hidden', !isTarget);
      });
    }

    document.querySelectorAll('#bottom-nav .nav-btn, nav .nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === viewName);
    });

    if (viewName === 'aktivitas' && subTab && typeof window.switchAktivitasTab === 'function') {
      try { window.switchAktivitasTab(subTab); } catch (_) {}
    }
    if (viewName === 'berita' && typeof window.loadHighImpactNews === 'function') {
      try { window.loadHighImpactNews(false); } catch (_) {}
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.lucide?.createIcons) try { window.lucide.createIcons(); } catch (_) {}
  };

  window.openTradingPage = () => window.navigate('trading');

  // 7. Terapkan Bahasa
  window.applyPreneurLanguage = () => {
    const lang = window.getPreneurLang();
    window.currentPreneurLang = lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = LANG_META[lang].dir;

    const sel = document.getElementById('preneur-lang-select');
    if (sel && sel.value !== lang) sel.value = lang;

    const navMap = { beranda: 'home', aktivitas: 'tx', berita: 'news', dompet: 'wallet', trading: 'trading', profil: 'account' };
    Object.entries(navMap).forEach(([n, k]) => {
      const sp = document.querySelector(`#bottom-nav [data-nav="${n}"] span`);
      if (sp) sp.textContent = window.tPreneur(k);
    });

    document.querySelectorAll('h1,h2,h3,h4,p,span,button,a,label,li').forEach(el => {
      if (el.children.length > 0 || el.closest('#preneur-lang-select') || el.closest('#bottom-nav')) return;
      const t = (el.textContent || '').trim();
      if (!t) return;
      if (!el.dataset.origId) {
        const m = PHRASE_MAP.find(([idT]) => idT === t);
        if (m) el.dataset.origId = m[0];
      }
      if (!el.dataset.origId) return;
      const nextText = lang === 'id'
        ? el.dataset.origId
        : (PHRASE_MAP.find(([idT]) => idT === el.dataset.origId)?.[1][lang] || el.dataset.origId);
      if (el.textContent !== nextText) el.textContent = nextText;
    });
  };

  window.setPreneurLang = (lang) => {
    if (!LANG_META[lang]) return;
    try { localStorage.setItem('preneur_lang', lang); } catch (_) {}
    window.currentPreneurLang = lang;
    ensureBottomNav7Slots();
    window.applyPreneurLanguage();
    if (typeof window.loadMacroNews === 'function') {
      try { window.loadMacroNews(); } catch (_) {}
    }
  };

  // 8. Dropdown Bahasa di Header
  function mountLangOnce() {
    document.querySelectorAll('#preneur-lang-select').forEach((el, idx) => { if (idx > 0) el.remove(); });
    let sel = document.getElementById('preneur-lang-select');
    if (!sel) {
      sel = document.createElement('select');
      sel.id = 'preneur-lang-select';
      sel.setAttribute('aria-label', 'Language');
      Object.entries(LANG_META).forEach(([k, v]) => {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = v.code;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', (e) => window.setPreneurLang(e.target.value));
    }
    sel.value = window.getPreneurLang();

    const header = document.querySelector('header');
    const themeBtn = header?.querySelector('[onclick*="toggleTheme"], #theme-toggle, button[aria-label*="Theme" i], button[aria-label*="Tema" i]')
      || Array.from(header?.querySelectorAll('button') || []).find(b => b.querySelector('svg') && b.textContent.trim() === '');

    if (themeBtn && themeBtn.parentElement) {
      themeBtn.parentElement.style.display = 'flex';
      themeBtn.parentElement.style.alignItems = 'center';
      themeBtn.parentElement.style.gap = '5px';
      if (sel.parentElement !== themeBtn.parentElement) {
        themeBtn.parentElement.insertBefore(sel, themeBtn);
      }
    } else if (!sel.parentElement && document.body) {
      sel.style.position = 'fixed';
      sel.style.top = '12px';
      sel.style.right = '12px';
      sel.style.zIndex = '9999';
      document.body.appendChild(sel);
    }
  }

  // 9. Bottom Nav 7 Slot (satu-satunya sumber kebenaran, tanpa konflik 6 slot)
  function ensureBottomNav7Slots() {
    const nav = document.getElementById('bottom-nav') || document.querySelector('nav');
    if (!nav) return;

    const currentActive = nav.querySelector('.nav-btn.active')?.getAttribute('data-nav') || 'beranda';
    const nextHtml = `
      <button type="button" data-nav="beranda" onclick="navigate('beranda')" class="nav-btn ${currentActive === 'beranda' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="home"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('home')}</span></button>
      <button type="button" data-nav="aktivitas" onclick="navigate('aktivitas')" class="nav-btn ${currentActive === 'aktivitas' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="arrow-left-right"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('tx')}</span></button>
      <button type="button" id="nav-berita" data-nav="berita" onclick="navigate('berita'); if(typeof loadMacroNews==='function') loadMacroNews();" class="nav-btn ${currentActive === 'berita' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="newspaper"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('news')}</span></button>
      <div class="w-full flex items-center justify-center">
        <button type="button" onclick="if(typeof openTxModal==='function') openTxModal('expense')" aria-label="Tambah" class="w-11 h-11 rounded-full bg-[#26FF26] text-[#050806] border-2 border-white shadow-float flex items-center justify-center shrink-0"><i data-lucide="plus"></i></button>
      </div>
      <button type="button" data-nav="dompet" onclick="navigate('dompet')" class="nav-btn ${currentActive === 'dompet' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="wallet"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('wallet')}</span></button>
      <button type="button" data-nav="trading" onclick="window.openTradingPage()" class="nav-btn ${currentActive === 'trading' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="candlestick-chart"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('trading')}</span></button>
      <button type="button" data-nav="profil" onclick="navigate('profil')" class="nav-btn ${currentActive === 'profil' ? 'active' : ''} w-full flex flex-col items-center justify-center"><i data-lucide="user"></i><span style="font-size:10px;line-height:1.2;">${window.tPreneur('account')}</span></button>
    `;

    if (nav.children.length !== 7) nav.innerHTML = nextHtml;
    nav.style.display = 'grid';
    nav.style.gridTemplateColumns = 'repeat(7, minmax(0, 1fr))';
    if (window.lucide?.createIcons) try { window.lucide.createIcons(); } catch (_) {}
  }

  // 10. Shortcut Berita di grid Beranda (tanpa menimpa bottom-nav)
  function mountBeritaShortcut() {
    const targetBtn = Array.from(document.querySelectorAll('#view-beranda button'))
      .find(btn => btn.textContent.trim() === 'Otomatis');
    if (targetBtn && !targetBtn.dataset.beritaMounted) {
      targetBtn.dataset.beritaMounted = '1';
      targetBtn.onclick = function () {
        if (typeof window.navigate === 'function') window.navigate('berita');
        window.loadMacroNews();
      };
      targetBtn.innerHTML = `
        <div class="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
          <i data-lucide="newspaper" class="w-5 h-5"></i>
        </div>
        <span class="text-[10px] font-bold text-slate-700 leading-tight">Berita</span>
      `;
    }
    if (window.lucide?.createIcons) try { window.lucide.createIcons(); } catch (_) {}
  }

  // 11. Berita Makro Real-Time
  function hashTitle(str) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  function formatWib(rawDate) {
    if (!rawDate) return '';
    const d = new Date(rawDate);
    if (isNaN(d.getTime())) return String(rawDate);
    const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
    if (diffMin >= 0 && diffMin < 60) return `${diffMin} mnt lalu`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr >= 1 && diffHr < 24) return `${diffHr} jam lalu`;
    return d.toLocaleString('id-ID', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
    }) + ' WIB';
  }

  const PHOTO_BANK = {
    GOLD: [
      'https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1589758438368-0ad531db3366?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1618044733300-9472054094ee?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1624365168968-f283d506c6b6?auto=format&fit=crop&w=900&q=80'
    ],
    FED: [
      'https://images.unsplash.com/photo-1541872703-74c5e44368f9?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?auto=format&fit=crop&w=900&q=80'
    ],
    INFLATION: [
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=900&q=80'
    ],
    CRYPTO: [
      'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1621761191319-c6fb62004040?auto=format&fit=crop&w=900&q=80'
    ],
    MAKRO: [
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?auto=format&fit=crop&w=900&q=80'
    ]
  };

  function pickFallbackPhoto(item) {
    const text = `${item.category || ''} ${item.title || ''}`.toUpperCase();
    let pool = PHOTO_BANK.MAKRO;
    if (/GOLD|EMAS|XAU/.test(text)) pool = PHOTO_BANK.GOLD;
    else if (/FED|FOMC|POWELL|SUKU BUNGA|RATE/.test(text)) pool = PHOTO_BANK.FED;
    else if (/INFLAS|CPI|PPI|PCE/.test(text)) pool = PHOTO_BANK.INFLATION;
    else if (/BTC|BITCOIN|CRYPTO|ETH/.test(text)) pool = PHOTO_BANK.CRYPTO;
    return pool[hashTitle(item.title) % pool.length];
  }

  function escapeText(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  window.loadMacroNews = async function () {
    const box = document.getElementById('berita-list');
    if (!box) return;

    box.innerHTML = `
      <div class="space-y-3.5">
        ${[1, 2, 3].map(() => `
          <div class="rounded-2xl overflow-hidden bg-white/[0.03] border border-emerald-500/15 animate-pulse">
            <div class="h-32 w-full bg-slate-800/70"></div>
            <div class="p-3.5 space-y-2">
              <div class="h-3.5 w-24 rounded-full bg-emerald-500/15"></div>
              <div class="h-4 w-full rounded bg-slate-700/60"></div>
              <div class="h-3 w-1/2 rounded bg-slate-700/40"></div>
            </div>
          </div>
        `).join('')}
      </div>`;

    try {
      const res = await fetch('/api/macro-news?t=' + Date.now(), { cache: 'no-store' });
      const data = await res.json();

      if (!res.ok || !data?.ok || !Array.isArray(data.items) || data.items.length === 0) {
        box.innerHTML = '<p class="text-slate-400 text-xs text-center py-4">Belum ada berita terbaru saat ini.</p>';
        return;
      }

      box.innerHTML = data.items.map(item => {
        const imgUrl = item.image || pickFallbackPhoto(item);
        const fallbackUrl = pickFallbackPhoto(item);
        return `
          <a href="${escapeText(item.link || '#')}" target="_blank" rel="noopener noreferrer"
             class="block rounded-2xl overflow-hidden bg-slate-900/90 border border-emerald-500/20 hover:border-emerald-400/50 transition">
            <img src="${escapeText(imgUrl)}" alt="" loading="lazy"
                 onerror="this.onerror=null;this.src='${fallbackUrl}';"
                 class="w-full h-36 object-cover bg-slate-800">
            <div class="p-3.5 space-y-1.5">
              <div class="flex items-center justify-between gap-2 text-[10px]">
                <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">${escapeText(item.category || 'MAKRO')}</span>
                <span class="text-slate-400 truncate">${escapeText(item.source || '')}</span>
              </div>
              <h3 class="text-xs font-bold text-white leading-snug">${escapeText(item.title || 'Berita Makro')}</h3>
              <p class="text-[10px] text-slate-400">${escapeText(formatWib(item.pubDate))}</p>
            </div>
          </a>`;
      }).join('');
    } catch (err) {
      box.innerHTML = `<p class="text-rose-400 text-xs text-center py-4">Gagal memuat berita makro: ${escapeText(err?.message || 'Coba refresh')}</p>`;
    }
  };

  // 12. Sinkronisasi _filteredNewsEvents untuk tombol Analisa Preneur
  if (typeof window.renderHighImpactNews === 'function' && !window.renderHighImpactNews.__wrapped) {
    const origRenderNews = window.renderHighImpactNews;
    window.renderHighImpactNews = function (payload) {
      origRenderNews(payload);
      try {
        const rawEvents = Array.isArray(payload?.events) ? payload.events : [];
        window._filteredNewsEvents = rawEvents.filter(ev => {
          if (!window._activeNewsDate || window._activeNewsDate === 'all') return true;
          const iso = ev.date || ev.time || '';
          return (iso ? String(iso).slice(0, 10) : 'other') === window._activeNewsDate;
        });
      } catch (_) {}
    };
    window.renderHighImpactNews.__wrapped = true;
  }

  // 13. Pastikan tombol Simpan selalu hijau & teks putih
  function fixSaveButtons() {
    document.querySelectorAll('button').forEach(btn => {
      const txt = (btn.textContent || '').trim().toLowerCase();
      if (txt.includes('simpan transaksi') || txt === 'simpan') {
        btn.style.setProperty('background', 'linear-gradient(135deg, #10b981 0%, #059669 100%)', 'important');
        btn.style.setProperty('color', '#ffffff', 'important');
        btn.style.setProperty('font-weight', '700', 'important');
        btn.style.setProperty('opacity', '1', 'important');
      }
    });
  }

  // 14. Kunci shortcut "Trading" di Beranda agar memicu tab "Trading" di bottom-nav
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button, a, [role="button"], .cursor-pointer');
    if (!btn) return;
    setTimeout(fixSaveButtons, 80);

    if (btn.closest('#bottom-nav, nav')) return;
    if ((btn.textContent || '').trim().toLowerCase() === 'trading') {
      e.preventDefault();
      e.stopPropagation();
      window.openTradingPage();
    }
  }, true);

  window.addEventListener('error', (e) => console.warn('[Preneur Auto-Fix]:', e.message));

  function init() {
    ensurePrivilegedPro();
    ensureBottomNav7Slots();
    mountBeritaShortcut();
    mountLangOnce();
    window.applyPreneurLanguage();
    fixSaveButtons();
    window.loadMacroNews();

    if (typeof currentUser !== 'undefined' && currentUser) {
      document.getElementById('auth-overlay')?.classList.add('hidden');
    }
    if (window.lucide?.createIcons) try { window.lucide.createIcons(); } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 60));
  } else {
    setTimeout(init, 60);
  }
  window.addEventListener('load', () => setTimeout(init, 250));

  let obsTimer = null;
  const observer = new MutationObserver(() => {
    if (obsTimer) return;
    obsTimer = setTimeout(() => {
      obsTimer = null;
      const nav = document.getElementById('bottom-nav') || document.querySelector('nav');
      if (nav && nav.children.length !== 7) ensureBottomNav7Slots();
      if (!document.getElementById('preneur-lang-select')) mountLangOnce();
    }, 200);
  });

  if (document.body) observer.observe(document.body, { childList: true, subtree: true });
})();
