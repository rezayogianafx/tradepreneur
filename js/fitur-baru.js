// js/fitur-baru.js — All-in-One Upgrade v5.4 (Fixed Missing applyPrioritasMenuIcons + 100% Uniform Emerald Icons + Auto-Sync Kurs All Modals + Auto-Fix 4 Zona Sniper + Smart Number + Muslim + Donasi + Pembagi Profit + Simulasi SL/TP)
(function () {
  const STORAGE_KEY = 'preneur_muslim_tracker_v1';
  const CITY_KEY = 'preneur_muslim_city_v1';
  const PROFIT_HISTORY_KEY = 'preneur_profit_split_history_v1';
  const PROFIT_CONFIG_KEY = 'preneur_profit_split_config_v1';
  const LIVE_RATE_KEY = 'preneur_live_usd_idr';
  const LIVE_RATE_URL = 'https://open.er-api.com/v6/latest/USD';

  // --- 1. GLOBAL SMART NUMBER PARSER (Support 20.000.000, 140,000, 10.5, 10,5) ---
  function parseSmartNumber(rawStr, mode = 'AUTO') {
    let s = String(rawStr ?? '').trim().replace(/\s+/g, '');
    if (!s) return 0;

    if (mode === 'IDR') {
      s = s.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');
      return parseFloat(s) || 0;
    }

    const dotCount = (s.match(/\./g) || []).length;
    const commaCount = (s.match(/,/g) || []).length;

    if (dotCount > 1 && commaCount === 0) return parseFloat(s.replace(/\./g, '')) || 0;
    if (commaCount > 1 && dotCount === 0) return parseFloat(s.replace(/,/g, '')) || 0;
    if (dotCount > 0 && commaCount > 0) {
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
      return parseFloat(s) || 0;
    }
    if (dotCount === 1 && /\.\d{3}$/.test(s) && mode === 'AUTO') {
      return parseFloat(s.replace(/\./g, '')) || 0;
    }
    if (commaCount === 1) {
      if (/,\d{3}$/.test(s) && mode === 'AUTO') return parseFloat(s.replace(/,/g, '')) || 0;
      s = s.replace(',', '.');
    }
    return parseFloat(s) || 0;
  }

  window.parseSmartNumber = parseSmartNumber;

  function upgradeGlobalNumericInputs() {
    const inputs = document.querySelectorAll('input[type="number"], input[data-smart-num="1"]');
    inputs.forEach(inp => {
      if (inp.dataset.smartBound === '1') return;
      const ph = (inp.placeholder || '').toLowerCase();
      const id = (inp.id || '').toLowerCase();
      const skip = /pct|percent|persen|rr|trade|day|month|year/.test(id) || /%/.test(ph);
      if (skip) return;

      inp.dataset.smartBound = '1';
      inp.setAttribute('data-smart-num', '1');
      if (inp.type === 'number') {
        inp.setAttribute('type', 'text');
        inp.setAttribute('inputmode', 'decimal');
      }

      inp.addEventListener('blur', () => {
        const val = inp.value;
        if (!val) return;
        const parsed = parseSmartNumber(val, 'AUTO');
        if (!isNaN(parsed) && parsed !== 0) {
          if (!inp.id.startsWith('ps-') && !inp.id.startsWith('sp-')) {
            inp.value = String(parsed);
            inp.dispatchEvent(new Event('input', { bubbles: true }));
            inp.dispatchEvent(new Event('change', { bubbles: true }));
          }
        }
      });
    });
  }

  // --- 2. GLOBAL CLASSIC PREMIUM BANKING TYPOGRAPHY & UI STYLES ---
  function injectStyles() {
    if (document.getElementById('fitur-baru-styles')) return;

    if (!document.getElementById('preneur-premium-fonts')) {
      const link = document.createElement('link');
      link.id = 'preneur-premium-fonts';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap';
      document.head.appendChild(link);
    }

    const style = document.createElement('style');
    style.id = 'fitur-baru-styles';
    style.textContent = `
      body, button, input, select, textarea, .ms-card {
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        font-variant-numeric: tabular-nums;
      }
      input, select {
        font-size: 13.5px !important;
        font-weight: 500 !important;
        letter-spacing: 0.01em;
        text-overflow: ellipsis;
      }
      button {
        letter-spacing: 0.02em;
        font-weight: 600;
      }
      #btn-menu-muslim, #btn-menu-donasi, #btn-menu-profit {
        transition: transform 0.15s ease;
      }
      #btn-menu-muslim:active, #btn-menu-donasi:active, #btn-menu-profit:active {
        transform: scale(0.95);
      }

      .fb-modal {
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(3, 6, 4, 0.84);
        backdrop-filter: blur(12px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
      }
      .fb-modal.open { display: flex; }
      .ms-card {
        width: 100%; max-width: 440px; max-height: 88vh; overflow-y: auto;
        background: linear-gradient(180deg, #0c1410 0%, #070c09 100%);
        border: 1px solid rgba(16, 185, 129, 0.28);
        border-radius: 22px;
        color: #f4f7f5; padding: 22px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.03) inset;
        font-size: 13px;
      }
      .ms-title {
        font-family: 'Playfair Display', Georgia, serif !important;
        font-size: 21px; font-weight: 700; color: #f8fafc;
        letter-spacing: 0.015em;
      }
      .ms-sub {
        font-size: 11.5px; color: #8b9d93; margin-top: 3px;
        letter-spacing: 0.02em; font-weight: 400;
      }
      .ms-label {
        font-size: 10.5px; font-weight: 600; color: #8b9d93;
        text-transform: uppercase; letter-spacing: 0.08em;
        margin-bottom: 6px;
      }
      .ms-tabs {
        display: flex; gap: 4px; margin: 16px 0;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.06);
        padding: 4px; border-radius: 12px;
      }
      .ms-tab {
        flex: 1; padding: 9px; border: none; border-radius: 9px; cursor: pointer;
        font-size: 12px; font-weight: 600; letter-spacing: 0.02em;
        background: transparent; color: #8b9d93; transition: all 0.2s ease;
      }
      .ms-tab.active {
        background: #10b981; color: #ffffff;
        box-shadow: 0 2px 10px rgba(16, 185, 129, 0.28);
      }
      .ms-input {
        width: 100%; box-sizing: border-box; padding: 11px 13px;
        border-radius: 11px; border: 1px solid rgba(255, 255, 255, 0.1);
        background: #050907; color: #f8fafc;
        font-size: 13.5px; font-weight: 600; outline: none;
        transition: border-color 0.2s ease;
      }
      .ms-input:focus { border-color: rgba(16, 185, 129, 0.65); }
      .ms-btn-primary {
        width: 100%; margin-top: 10px; padding: 12px; border-radius: 12px;
        border: none; background: #10b981; color: #ffffff;
        font-size: 13px; font-weight: 700; letter-spacing: 0.03em;
        cursor: pointer; transition: 0.2s;
      }
      .ms-btn-primary:hover { filter: brightness(1.06); }
      .ms-row {
        display: flex; align-items: center; justify-content: space-between;
        background: rgba(255, 255, 255, 0.025);
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 12px; padding: 12px 14px; margin-bottom: 8px;
        cursor: pointer; transition: 0.18s;
      }
      .ms-row.done {
        border-color: rgba(16, 185, 129, 0.5);
        background: rgba(16, 185, 129, 0.1);
      }
      .ms-check {
        width: 22px; height: 22px; border-radius: 50%;
        border: 1.5px solid #355443;
        display: flex; align-items: center; justify-content: center;
        font-size: 11px; font-weight: 700;
      }
      .ms-row.done .ms-check { background: #10b981; border-color: #10b981; color: #ffffff; }
      .ms-cal-wrap { margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255, 255, 255, 0.08); }
      .ms-cal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .ms-nav-btn {
        width: 30px; height: 30px; border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.03);
        color: #10b981; font-size: 16px; font-weight: 600; cursor: pointer;
      }
      .ms-cal-dow {
        display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px;
        text-align: center; font-size: 10px; font-weight: 600;
        text-transform: uppercase; letter-spacing: 0.06em;
        color: #6f8277; margin-bottom: 6px;
      }
      .ms-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
      .ms-cal-cell {
        position: relative; aspect-ratio: 1; border-radius: 9px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        font-size: 12px; font-weight: 600; cursor: pointer;
        background: rgba(255, 255, 255, 0.02);
        border: 1px solid rgba(255, 255, 255, 0.06);
        color: #8b9d93; transition: 0.15s;
      }
      .ms-cal-cell.empty { background: transparent; border-color: transparent; cursor: default; }
      .ms-cal-cell.partial { background: rgba(250, 204, 21, 0.12); border-color: rgba(250, 204, 21, 0.4); color: #fde047; }
      .ms-cal-cell.full { background: #10b981; border-color: #10b981; color: #ffffff; }
      .ms-cal-cell.selected { box-shadow: 0 0 0 1.5px #ffffff inset; }
      .ms-cal-dot { position: absolute; top: 3px; right: 3px; width: 4.5px; height: 4.5px; border-radius: 50%; background: #f87171; }
      .ms-tasbih-btn {
        width: 150px; height: 150px; border-radius: 50%;
        border: 2px solid rgba(16, 185, 129, 0.7);
        background: radial-gradient(circle, #0e2920, #070d0a);
        color: #10b981; font-size: 40px; font-weight: 600; cursor: pointer;
        margin: 16px auto; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 0 32px rgba(16, 185, 129, 0.22); user-select: none;
      }
      .ms-tasbih-btn:active { transform: scale(0.95); }
      .dn-card {
        display: block; text-decoration: none;
        background: rgba(255, 255, 255, 0.025);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px; padding: 14px; margin-bottom: 10px; transition: all 0.2s;
      }
      .dn-card:hover { border-color: rgba(16, 185, 129, 0.55); background: rgba(16, 185, 129, 0.06); }
    `;
    document.head.appendChild(style);
  }

  // --- 3. SINKRONISASI KURS USD/IDR LIVE OTOMATIS (BERANDA + JURNAL + MATERI + KALKULATOR + MODAL) ---
  function getSavedLiveRate() {
    const saved = Number(localStorage.getItem(LIVE_RATE_KEY) || 0);
    return saved > 10000 ? saved : 0;
  }

  function getLiveRate() {
    return getSavedLiveRate() || 16800;
  }

  function formatIdr(n) {
    return 'Rp ' + Math.round(n).toLocaleString('id-ID');
  }

  function formatUsd(n) {
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function hideManualSyncButton() {
    document.querySelectorAll('button').forEach(btn => {
      if (/sync kurs/i.test(btn.textContent || '')) {
        btn.style.display = 'none';
      }
    });
  }

  function applyRateToDOM(rate) {
    if (!rate || rate < 10000) return;
    const rateStr = rate.toLocaleString('id-ID');
    const formatted = `Rp ${rateStr}`;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parentTag = node.parentElement ? node.parentElement.tagName : '';
      if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'TEXTAREA' || parentTag === 'INPUT') {
        continue;
      }
      const val = node.nodeValue || '';
      if (/Kurs[\s\w\/():=-]*(?:Rp\s*)?[\d.,]{5,}/i.test(val) || /1\s*USD\s*=\s*Rp\s*[\d.,]{5,}/i.test(val)) {
        const updated = val
          .replace(/Rp\s*\d{2}[.,]?\d{3}(?:[.,]\d{1,2})?\b/gi, formatted)
          .replace(/(\bKurs:?)(\s+(?:USD\/IDR|Live|Dompet))?\s+(\d{2}[.,]?\d{3})\b/gi, (m, p1, p2) => `${p1}${p2 || ''} ${rateStr}`);
        if (updated !== val) node.nodeValue = updated;
      }
    }

    // Ikut selaraskan input angka kurs (misal di dalam tab Kalkulator) jika ada & tidak sedang diketik
    document.querySelectorAll('input').forEach(inp => {
      if (inp === document.activeElement) return;
      if (inp.id && (inp.id.startsWith('ps-') || inp.id.startsWith('sp-'))) return;
      const meta = `${inp.id || ''} ${inp.name || ''} ${inp.placeholder || ''}`.toLowerCase();
      if (/kurs|usd.?idr|exchange.?rate/.test(meta)) {
        const currVal = parseSmartNumber(inp.value, 'IDR');
        if (currVal >= 10000 && currVal <= 35000 && inp.dataset.lastSyncedRate !== String(rate)) {
          inp.dataset.lastSyncedRate = String(rate);
          inp.value = String(rate);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    });

    const psRate = document.getElementById('ps-rate-info');
    if (psRate) {
      const nextText = `Kurs Live USD/IDR: ${formatted}`;
      if (psRate.textContent !== nextText) psRate.textContent = nextText;
    }

    const spRate = document.getElementById('sp-rate-info');
    if (spRate && spRate.textContent.includes('Kurs')) {
      const nextText = spRate.textContent.replace(/Rp\s*[\d.,]+/i, formatted);
      if (spRate.textContent !== nextText) spRate.textContent = nextText;
    }
  }

  async function syncLiveUsdIdr() {
    const saved = getSavedLiveRate();
    if (saved) applyRateToDOM(saved);

    try {
      const res = await fetch(LIVE_RATE_URL);
      const data = await res.json();
      const rate = Math.round(data?.rates?.IDR || 0);
      if (!rate || rate < 10000) return;

      localStorage.setItem(LIVE_RATE_KEY, String(rate));
      applyRateToDOM(rate);
    } catch {}
  }

  // --- 4. AUTO-FIX POSISI "4 ZONA SNIPER" KE BAWAH HASIL ANALISA LIVE SEKARANG ---
  function fixSniperZonesPosition() {
    const allEls = Array.from(document.querySelectorAll('div, section'));
    const sniperLabel = allEls.find(el =>
      el.children.length === 0 && /4 ZONA SNIPER/i.test(el.textContent || '')
    );
    if (!sniperLabel) return;

    let sniperCard = sniperLabel.parentElement;
    while (sniperCard && sniperCard.parentElement && sniperCard.textContent.length < 250) {
      sniperCard = sniperCard.parentElement;
    }
    if (!sniperCard || sniperCard.dataset.sniperMoved === '1') return;

    const brokerLabel = allEls.find(el =>
      el.children.length === 0 && /BROKER REKOMENDASI/i.test(el.textContent || '')
    );
    if (!brokerLabel) return;

    let brokerCard = brokerLabel.parentElement;
    while (brokerCard && brokerCard.parentElement && brokerCard.parentElement !== document.body) {
      if (brokerCard.parentElement.querySelector('button') && /Analisa Live Sekarang/i.test(brokerCard.parentElement.textContent || '')) {
        break;
      }
      brokerCard = brokerCard.parentElement;
    }

    if (brokerCard && brokerCard.parentElement && sniperCard !== brokerCard) {
      brokerCard.parentElement.insertBefore(sniperCard, brokerCard);
      sniperCard.style.marginTop = '12px';
      sniperCard.style.marginBottom = '12px';
      sniperCard.dataset.sniperMoved = '1';
    }
  }

  // --- 5. MUSLIM TRACKER ---
  const PRAYER_KEYS = [
    { key: 'Fajr', label: 'Subuh' },
    { key: 'Dhuhr', label: 'Dzuhur' },
    { key: 'Asr', label: 'Ashar' },
    { key: 'Maghrib', label: 'Maghrib' },
    { key: 'Isha', label: 'Isya' }
  ];

  const MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  const SPECIAL_DAYS = {
    '01-01': 'Tahun Baru Masehi',
    '2027-01-06': 'Isra Mi’raj Nabi Muhammad SAW',
    '2027-02-06': 'Tahun Baru Imlek',
    '2027-02-08': 'Awal Ramadan 1448 H (Perkiraan)',
    '2027-03-09': 'Hari Raya Nyepi',
    '2027-03-10': 'Idul Fitri 1448 H (Perkiraan)',
    '2027-03-11': 'Cuti Bersama Idul Fitri',
    '05-01': 'Hari Buruh Internasional',
    '2027-05-17': 'Idul Adha 1448 H (Perkiraan)',
    '06-01': 'Hari Lahir Pancasila',
    '2027-06-06': 'Tahun Baru Islam 1449 H',
    '08-17': 'Hari Kemerdekaan RI',
    '2027-08-15': 'Maulid Nabi Muhammad SAW',
    '12-25': 'Hari Raya Natal'
  };

  function getSpecialDay(year, monthIdx, day) {
    const mm = String(monthIdx + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return SPECIAL_DAYS[`${year}-${mm}-${dd}`] || SPECIAL_DAYS[`${mm}-${dd}`] || null;
  }

  const DZIKIR_LIST = [
    {
      title: 'Ayat Seribu Dinar',
      source: 'QS. At-Talaq: 2–3',
      arab: 'وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا ۝ وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ ۚ وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ ۚ إِنَّ اللَّهَ بَالِغُ أَمْرِهِ ۚ قَدْ جَعَلَ اللَّهُ لِكُلِّ شَيْءٍ قَدْرًا',
      latin: 'Wa may yattaqillaaha yaj‘al lahuu makhrajaa. Wa yarzuqhu min haitsu laa yahtasib. Wa may yatawakkal ‘alallaahi fahuwa hasbuh. Innallaaha baalighu amrih. Qad ja‘alallaahu likulli syai-in qadraa.',
      arti: 'Barang siapa bertakwa kepada Allah, Dia akan membukakan jalan keluar dan memberi rezeki dari arah yang tidak disangka-sangka. Siapa yang bertawakal kepada Allah, Dia akan mencukupkannya. Sesungguhnya Allah melaksanakan urusan-Nya dan telah menetapkan ketentuan bagi segala sesuatu.'
    },
    {
      title: 'Doa Kelancaran Rezeki & Ilmu Bermanfaat',
      source: 'HR. Ibnu Majah',
      arab: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا وَرِزْقًا طَيِّبًا وَعَمَلًا مُتَقَبَّلًا',
      latin: 'Allaahumma innii as-aluka ‘ilman naafi’an wa rizqan thayyiban wa ‘amalan mutaqabbalan',
      arti: 'Ya Allah, aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang halal dan baik, serta amal yang diterima.'
    },
    {
      title: 'Doa Dzikir Pagi',
      source: 'HR. Muslim',
      arab: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ',
      latin: 'Ashbahnaa wa ashbahal mulku lillaah',
      arti: 'Kami memasuki waktu pagi dan segala kerajaan hanya milik Allah.'
    },
    {
      title: 'Istighfar Harian',
      source: 'HR. Abu Dawud & Tirmidzi',
      arab: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ',
      latin: 'Astaghfirullaahal ‘azhiim wa atuubu ilaih',
      arti: 'Aku memohon ampun kepada Allah Yang Maha Agung dan bertaubat kepada-Nya.'
    },
    {
      title: 'Sholawat Nabi (Ringkas)',
      source: 'HR. Bukhari & Muslim',
      arab: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
      latin: 'Allaahumma shalli ‘alaa Muhammad wa ‘alaa aali Muhammad',
      arti: 'Ya Allah, limpahkanlah rahmat kepada Nabi Muhammad dan keluarganya.'
    }
  ];

  const DONASI_LIST = [
    { name: 'Kitabisa', tag: 'Mulai Rp1.000 • QRIS / E-Wallet', desc: 'Sedekah subuh, bantu sesama, & kampanye terverifikasi resmi.', url: 'https://kitabisa.com/explore/zakat-dan-sedekah' },
    { name: 'BAZNAS RI', tag: 'Lembaga Resmi Pemerintah', desc: 'Bayar zakat, infak, dan sedekah harian secara aman & transparan.', url: 'https://baznas.go.id/bayarzakat' },
    { name: 'Dompet Dhuafa', tag: 'Mulai Rp1.000 • Kemanusiaan', desc: 'Program sedekah, pendidikan, kesehatan, dan bantuan bencana.', url: 'https://donasi.dompetdhuafa.org/' },
    { name: 'Rumah Zakat', tag: 'Infak & Sedekah Harian', desc: 'Lembaga amil zakat nasional untuk pemberdayaan masyarakat.', url: 'https://www.rumahzakat.org/' }
  ];

  function formatKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function formatHumanDate(key) {
    const [y, m, d] = key.split('-').map(Number);
    return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
  }
  function loadData() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; } }
  function saveData(d) { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); }
  function getCity() { return localStorage.getItem(CITY_KEY) || 'Tulungagung'; }
  function setCity(c) { localStorage.setItem(CITY_KEY, c.trim() || 'Tulungagung'); }

  function calculateStreak(allData) {
    let streak = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayRec = allData[formatKey(d)] || {};
      if (PRAYER_KEYS.filter(p => dayRec[p.key]).length === 5) streak++;
      else if (i > 0) break;
    }
    return streak;
  }

  const todayObj = new Date();
  let viewYear = todayObj.getFullYear();
  let viewMonth = todayObj.getMonth();
  let selectedDateKey = formatKey(todayObj);
  let latestTimings = {};

  function injectMuslimModal() {
    injectStyles();
    if (document.getElementById('muslim-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'muslim-modal';
    modal.className = 'fb-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div class="ms-title">Muslim Tracker</div>
            <div id="ms-subtitle" class="ms-sub">Memuat jadwal sholat...</div>
          </div>
          <button id="ms-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>

        <div class="ms-tabs">
          <button type="button" class="ms-tab active" data-tab="sholat">Sholat 5</button>
          <button type="button" class="ms-tab" data-tab="tasbih">Tasbih</button>
          <button type="button" class="ms-tab" data-tab="dzikir">Dzikir & Doa</button>
        </div>

        <div id="ms-panel-sholat">
          <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center;">
            <input id="ms-city-input" type="text" class="ms-input" placeholder="Nama kota (cth: Tulungagung)" style="flex:1;">
            <button id="ms-city-save" type="button" style="padding:10px 14px;border-radius:10px;border:none;background:#10b981;color:#ffffff;font-size:12px;font-weight:800;cursor:pointer;">Set</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:6px;">
            <span id="ms-selected-label" style="color:#f8fafc;font-weight:700;">1 Januari 2027</span>
            <span id="ms-streak-text" style="color:#10b981;font-weight:700;">Streak: 0 hari</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:5px;">
            <span id="ms-progress-text">0/5 selesai</span>
            <span id="ms-special-badge" style="color:#f87171;font-weight:600;"></span>
          </div>
          <div style="width:100%;height:7px;background:#112218;border-radius:99px;overflow:hidden;margin-bottom:12px;">
            <div id="ms-progress-bar" style="width:0%;height:100%;background:#10b981;transition:width 0.25s;"></div>
          </div>
          <div id="ms-prayer-list"></div>
          <button id="ms-save-btn" type="button" class="ms-btn-primary">Simpan Sholat</button>

          <div class="ms-cal-wrap">
            <div class="ms-cal-head">
              <button id="ms-cal-prev" type="button" class="ms-nav-btn">&lsaquo;</button>
              <div style="text-align:center;">
                <div id="ms-cal-title" style="font-size:14px;font-weight:800;color:#f8fafc;">Januari 2027</div>
                <div id="ms-month-summary" style="font-size:11px;color:#10b981;font-weight:600;">0 hari full bulan ini</div>
              </div>
              <button id="ms-cal-next" type="button" class="ms-nav-btn">&rsaquo;</button>
            </div>
            <div style="display:flex;justify-content:center;gap:10px;font-size:11px;color:#94a3b8;margin-bottom:8px;">
              <span><b style="color:#10b981;">■</b> Full</span>
              <span><b style="color:#fde047;">■</b> Sebagian</span>
              <span><b style="color:#f87171;">●</b> Hari Besar</span>
            </div>
            <div class="ms-cal-dow">${DAY_HEADERS.map(h => `<div>${h}</div>`).join('')}</div>
            <div id="ms-calendar-grid" class="ms-cal-grid"></div>
            <div id="ms-special-note" style="display:none;margin-top:10px;background:rgba(248,113,113,0.1);border:1px solid rgba(248,113,113,0.35);border-radius:10px;padding:8px 12px;font-size:12px;color:#fecaca;"></div>
          </div>
        </div>

        <div id="ms-panel-tasbih" style="display:none;text-align:center;">
          <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Ketuk lingkaran untuk berdzikir</div>
          <div style="display:flex;justify-content:center;gap:8px;margin-top:10px;">
            <button type="button" class="ms-target" data-t="33" style="padding:5px 14px;border-radius:99px;border:1px solid #10b981;background:#10b981;color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">33</button>
            <button type="button" class="ms-target" data-t="99" style="padding:5px 14px;border-radius:99px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;">99</button>
            <button type="button" class="ms-target" data-t="100" style="padding:5px 14px;border-radius:99px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;">100</button>
          </div>
          <button id="ms-tasbih-btn" type="button" class="ms-tasbih-btn">0</button>
          <div id="ms-tasbih-info" style="font-size:12px;color:#94a3b8;margin-bottom:10px;">Target: 33</div>
          <button id="ms-tasbih-reset" type="button" style="padding:8px 20px;border-radius:10px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:12px;font-weight:700;cursor:pointer;">Reset</button>
        </div>

        <div id="ms-panel-dzikir" style="display:none;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('ms-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    modal.querySelectorAll('.ms-tab').forEach(btn => {
      btn.onclick = () => {
        modal.querySelectorAll('.ms-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        document.getElementById('ms-panel-sholat').style.display = tab === 'sholat' ? 'block' : 'none';
        document.getElementById('ms-panel-tasbih').style.display = tab === 'tasbih' ? 'block' : 'none';
        document.getElementById('ms-panel-dzikir').style.display = tab === 'dzikir' ? 'block' : 'none';
      };
    });

    const cityInput = document.getElementById('ms-city-input');
    cityInput.value = getCity();
    document.getElementById('ms-city-save').onclick = () => { setCity(cityInput.value); fetchPrayerTimes(); };
    document.getElementById('ms-cal-prev').onclick = () => { viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } renderCalendar(loadData()); };
    document.getElementById('ms-cal-next').onclick = () => { viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } renderCalendar(loadData()); };
    document.getElementById('ms-save-btn').onclick = () => {
      const btn = document.getElementById('ms-save-btn');
      saveData(loadData());
      btn.textContent = 'Tersimpan ✓'; btn.style.background = '#059669';
      setTimeout(() => { btn.textContent = 'Simpan Sholat'; btn.style.background = '#10b981'; }, 1500);
    };

    let tCount = 0, tTarget = 33;
    const tBtn = document.getElementById('ms-tasbih-btn'), tInfo = document.getElementById('ms-tasbih-info');
    modal.querySelectorAll('.ms-target').forEach(tb => {
      tb.onclick = () => {
        tTarget = Number(tb.dataset.t);
        modal.querySelectorAll('.ms-target').forEach(x => { x.style.background = '#0f1b14'; x.style.color = '#cbd5e1'; x.style.borderColor = '#1d3b27'; });
        tb.style.background = '#10b981'; tb.style.color = '#ffffff'; tb.style.borderColor = '#10b981';
        tInfo.textContent = `Target: ${tTarget}`;
      };
    });
    tBtn.onclick = () => {
      tCount++; tBtn.textContent = tCount;
      if (navigator.vibrate) navigator.vibrate(tCount === tTarget ? [60, 40, 60] : 20);
      tInfo.textContent = tCount >= tTarget ? `Alhamdulillah! Target ${tTarget} tercapai` : `Target: ${tTarget}`;
    };
    document.getElementById('ms-tasbih-reset').onclick = () => { tCount = 0; tBtn.textContent = '0'; tInfo.textContent = `Target: ${tTarget}`; };

    document.getElementById('ms-panel-dzikir').innerHTML = DZIKIR_LIST.map(item => `
      <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <div style="font-size:13px;font-weight:700;color:#10b981;">${item.title}</div>
          <span style="font-size:10px;color:#10b981;background:rgba(16,185,129,0.12);padding:2px 8px;border-radius:99px;white-space:nowrap;">${item.source}</span>
        </div>
        <div style="font-size:18px;line-height:2;text-align:right;direction:rtl;color:#f8fafc;margin-bottom:6px;">${item.arab}</div>
        <div style="font-size:12px;font-style:italic;color:#cbd5e1;margin-bottom:4px;">${item.latin}</div>
        <div style="font-size:12px;color:#94a3b8;line-height:1.5;">${item.arti}</div>
      </div>
    `).join('');
  }

  function renderCalendar(allData) {
    const grid = document.getElementById('ms-calendar-grid');
    const title = document.getElementById('ms-cal-title');
    const summary = document.getElementById('ms-month-summary');
    const noteEl = document.getElementById('ms-special-note');
    if (!grid || !title) return;

    title.textContent = `${MONTH_NAMES[viewMonth]} ${viewYear}`;
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
    const offset = firstDayJs === 0 ? 6 : firstDayJs - 1;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    let fullDays = 0;
    grid.innerHTML = '';

    for (let i = 0; i < offset; i++) {
      const empty = document.createElement('div');
      empty.className = 'ms-cal-cell empty';
      grid.appendChild(empty);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const k = formatKey(new Date(viewYear, viewMonth, d));
      const rec = allData[k] || {};
      const done = PRAYER_KEYS.filter(p => rec[p.key]).length;
      if (done === 5) fullDays++;
      const special = getSpecialDay(viewYear, viewMonth, d);
      const cell = document.createElement('div');
      cell.className = 'ms-cal-cell';
      if (done === 5) cell.classList.add('full');
      else if (done > 0) cell.classList.add('partial');
      if (k === selectedDateKey) cell.classList.add('selected');
      cell.innerHTML = `${special ? '<span class="ms-cal-dot"></span>' : ''}<span>${d}</span><span style="font-size:9px;opacity:0.85;">${done}/5</span>`;
      cell.onclick = () => { selectedDateKey = k; renderPrayers(); };
      grid.appendChild(cell);
    }
    if (summary) summary.textContent = `${fullDays} hari full bulan ini`;
    const [sy, sm, sd] = selectedDateKey.split('-').map(Number);
    const activeSpecial = getSpecialDay(sy, sm - 1, sd);
    if (noteEl) {
      noteEl.style.display = activeSpecial ? 'block' : 'none';
      if (activeSpecial) noteEl.textContent = `${sd} ${MONTH_NAMES[sm - 1]} ${sy}: ${activeSpecial}`;
    }
  }

  function renderPrayers() {
    const listEl = document.getElementById('ms-prayer-list');
    if (!listEl) return;
    const allData = loadData();
    const rec = allData[selectedDateKey] || {};
    let doneCount = 0;
    listEl.innerHTML = '';
    PRAYER_KEYS.forEach(p => {
      const done = Boolean(rec[p.key]);
      if (done) doneCount++;
      const row = document.createElement('div');
      row.className = `ms-row${done ? ' done' : ''}`;
      row.innerHTML = `<div><div style="font-size:14px;font-weight:700;color:${done ? '#10b981' : '#f8fafc'};">${p.label}</div><div style="font-size:12px;color:#94a3b8;">${latestTimings[p.key] || '--:--'} WIB</div></div><div class="ms-check">${done ? '✓' : ''}</div>`;
      row.onclick = () => {
        const fresh = loadData();
        if (!fresh[selectedDateKey]) fresh[selectedDateKey] = {};
        fresh[selectedDateKey][p.key] = !fresh[selectedDateKey][p.key];
        saveData(fresh);
        renderPrayers();
      };
      listEl.appendChild(row);
    });
    document.getElementById('ms-selected-label').textContent = formatHumanDate(selectedDateKey);
    document.getElementById('ms-progress-text').textContent = `${doneCount}/5 selesai`;
    document.getElementById('ms-progress-bar').style.width = `${Math.round((doneCount / 5) * 100)}%`;
    document.getElementById('ms-streak-text').textContent = `Streak: ${calculateStreak(allData)} hari`;
    const [sy, sm, sd] = selectedDateKey.split('-').map(Number);
    document.getElementById('ms-special-badge').textContent = getSpecialDay(sy, sm - 1, sd) || '';
    renderCalendar(allData);
  }

  async function fetchPrayerTimes() {
    const city = getCity();
    const sub = document.getElementById('ms-subtitle');
    if (sub) sub.textContent = `Memuat jadwal ${city}...`;
    try {
      const res = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=Indonesia&method=20`);
      const json = await res.json();
      if (json?.code === 200 && json?.data?.timings) {
        latestTimings = json.data.timings;
        const h = json.data.date?.hijri;
        if (sub) sub.textContent = `${city} • ${h ? `${h.day} ${h.month?.en} ${h.year} H` : ''}`;
        renderPrayers();
      } else if (sub) sub.textContent = `${city} • Jadwal offline`;
    } catch { if (sub) sub.textContent = `${city} • Gagal memuat jadwal`; }
  }

  // --- 6. DONASI & SEDEKAH ---
  function injectDonasiModal() {
    injectStyles();
    if (document.getElementById('donasi-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'donasi-modal';
    modal.className = 'fb-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>
            <div class="ms-title">Donasi & Sedekah</div>
            <div class="ms-sub">Platform resmi & amanah — mulai dari nominal receh</div>
          </div>
          <button id="dn-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>
        <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.28);border-radius:12px;padding:10px 12px;margin-bottom:14px;font-size:12px;color:#d1fae5;line-height:1.5;">
          Sisihkan sebagian rezeki atau profit trading harian untuk sedekah. Semua tautan di bawah mengarah langsung ke platform resmi & terdaftar.
        </div>
        ${DONASI_LIST.map(item => `
          <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="dn-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span style="font-size:14px;font-weight:800;color:#f8fafc;">${item.name}</span>
              <span style="font-size:11px;font-weight:700;color:#10b981;background:rgba(16,185,129,0.14);padding:3px 8px;border-radius:99px;">Buka ↗</span>
            </div>
            <div style="font-size:12px;font-weight:600;color:#10b981;margin-bottom:3px;">${item.tag}</div>
            <div style="font-size:12px;color:#94a3b8;line-height:1.4;">${item.desc}</div>
          </a>
        `).join('')}
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('dn-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  }

  // --- 7. PEMBAGI PROFIT PINTAR ---
  const DEFAULT_WALLETS = ['Dompet Utama', 'Dana Darurat', 'Investasi', 'Modal Trading', 'Sedekah / Zakat', 'Bank Jago'];
  function loadProfitConfig() {
    try {
      const cfg = JSON.parse(localStorage.getItem(PROFIT_CONFIG_KEY) || '{}');
      return {
        currency: cfg.currency || 'USD',
        splits: Array.isArray(cfg.splits) && cfg.splits.length === 3 ? cfg.splits : [
          { wallet: 'Dompet Utama', pct: 50 },
          { wallet: 'Dana Darurat', pct: 20 },
          { wallet: 'Investasi', pct: 30 }
        ]
      };
    } catch {
      return { currency: 'USD', splits: [{ wallet: 'Dompet Utama', pct: 50 }, { wallet: 'Dana Darurat', pct: 20 }, { wallet: 'Investasi', pct: 30 }] };
    }
  }
  function saveProfitConfig(cfg) { localStorage.setItem(PROFIT_CONFIG_KEY, JSON.stringify(cfg)); }
  function loadProfitHistory() { try { return JSON.parse(localStorage.getItem(PROFIT_HISTORY_KEY) || '[]'); } catch { return []; } }
  function saveProfitHistory(list) { localStorage.setItem(PROFIT_HISTORY_KEY, JSON.stringify(list)); }
  function convertToIdrAndUsd(val, currency, rate) {
    if (currency === 'IDR') return { idr: val, usd: val / rate };
    if (currency === 'CENT') return { idr: (val / 100) * rate, usd: val / 100 };
    return { idr: val * rate, usd: val };
  }

  function injectProfitSplitterModal() {
    injectStyles();
    if (document.getElementById('profit-splitter-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'profit-splitter-modal';
    modal.className = 'fb-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div class="ms-title">Pembagi Profit</div>
            <div id="ps-rate-info" class="ms-sub">Kurs Live USD/IDR: Memuat...</div>
          </div>
          <button id="ps-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>
        <div class="ms-label">Mata Uang Profit</div>
        <div class="ms-tabs" style="margin-top:0;margin-bottom:12px;">
          <button type="button" class="ms-tab ps-curr" data-curr="USD">USD ($)</button>
          <button type="button" class="ms-tab ps-curr" data-curr="IDR">IDR (Rp)</button>
          <button type="button" class="ms-tab ps-curr" data-curr="CENT">CENT (¢)</button>
        </div>
        <div style="margin-bottom:12px;">
          <div class="ms-label">Total Profit</div>
          <input id="ps-amount" type="text" inputmode="decimal" data-smart-num="1" class="ms-input" placeholder="Masukkan nominal" style="color:#10b981;font-size:16px !important;">
          <div id="ps-converted-preview" style="font-size:12px;color:#94a3b8;margin-top:5px;">Setara: $0.00 • Rp 0</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span class="ms-label" style="margin:0;">Alokasi ke 3 Dompet</span>
          <span id="ps-pct-total" style="font-size:12px;font-weight:700;color:#10b981;">Total: 100%</span>
        </div>
        <div id="ps-splits-container"></div>
        <button id="ps-save-btn" type="button" class="ms-btn-primary">Simpan Pembagian Profit</button>
        <div style="margin-top:16px;padding-top:12px;border-top:1px solid #163322;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-size:13px;font-weight:700;color:#f8fafc;">Riwayat Pembagian Tersimpan</span>
            <span id="ps-history-count" style="font-size:11px;color:#94a3b8;">0 catatan</span>
          </div>
          <div id="ps-history-list" style="max-height:200px;overflow-y:auto;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let cfg = loadProfitConfig();
    const rateInfo = document.getElementById('ps-rate-info');
    const amountInput = document.getElementById('ps-amount');
    const previewEl = document.getElementById('ps-converted-preview');
    const splitsContainer = document.getElementById('ps-splits-container');
    const pctTotalEl = document.getElementById('ps-pct-total');
    const saveBtn = document.getElementById('ps-save-btn');

    function updateCurrButtons() { modal.querySelectorAll('.ps-curr').forEach(b => b.classList.toggle('active', b.dataset.curr === cfg.currency)); }
    function renderSplits() {
      const rate = getLiveRate();
      rateInfo.textContent = `Kurs Live USD/IDR: ${formatIdr(rate)}`;
      const rawNum = parseSmartNumber(amountInput.value, cfg.currency);
      const { idr, usd } = convertToIdrAndUsd(rawNum, cfg.currency, rate);
      previewEl.textContent = `Setara: ${formatUsd(usd)} • ${formatIdr(idr)}`;
      let totalPct = 0;
      splitsContainer.innerHTML = '';
      cfg.splits.forEach((sp, idx) => {
        totalPct += Number(sp.pct) || 0;
        const partIdr = (idr * (Number(sp.pct) || 0)) / 100;
        const partUsd = (usd * (Number(sp.pct) || 0)) / 100;
        const row = document.createElement('div');
        row.style.cssText = 'background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:10px 12px;margin-bottom:8px;';
        row.innerHTML = `
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
            <select data-idx="${idx}" class="ps-wallet-select ms-input" style="flex:1;padding:7px 10px;">
              ${DEFAULT_WALLETS.map(w => `<option value="${w}" ${sp.wallet === w ? 'selected' : ''}>${w}</option>`).join('')}
            </select>
            <div style="display:flex;align-items:center;gap:4px;">
              <input data-idx="${idx}" class="ps-pct-input ms-input" type="number" min="0" max="100" value="${sp.pct}" style="width:58px;padding:7px 6px;color:#10b981;text-align:center;">
              <span style="font-size:12px;color:#94a3b8;font-weight:700;">%</span>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;">
            <span style="color:#10b981;font-weight:700;">${formatUsd(partUsd)}</span>
            <span style="color:#cbd5e1;font-weight:600;">${formatIdr(partIdr)}</span>
          </div>
        `;
        splitsContainer.appendChild(row);
      });
      pctTotalEl.textContent = `Total: ${totalPct}%`;
      pctTotalEl.style.color = totalPct === 100 ? '#10b981' : '#f87171';
      splitsContainer.querySelectorAll('.ps-wallet-select').forEach(sel => sel.onchange = () => { cfg.splits[Number(sel.dataset.idx)].wallet = sel.value; saveProfitConfig(cfg); });
      splitsContainer.querySelectorAll('.ps-pct-input').forEach(inp => inp.oninput = () => { cfg.splits[Number(inp.dataset.idx)].pct = Number(inp.value) || 0; saveProfitConfig(cfg); renderSplits(); });
    }
    function renderHistory() {
      const list = loadProfitHistory();
      document.getElementById('ps-history-count').textContent = `${list.length} catatan`;
      const listEl = document.getElementById('ps-history-list');
      if (!list.length) { listEl.innerHTML = `<div style="font-size:12px;color:#64748b;text-align:center;padding:12px 0;">Belum ada riwayat pembagian profit tersimpan.</div>`; return; }
      listEl.innerHTML = list.map((item, idx) => `
        <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:11px;padding:10px 12px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:13px;font-weight:800;color:#10b981;">+${Number(item.rawAmount).toLocaleString('id-ID')} ${item.currency}</span>
            <button data-del="${idx}" class="ps-del-btn" type="button" style="background:none;border:none;color:#f87171;font-size:11px;font-weight:700;cursor:pointer;">Hapus</button>
          </div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:5px;">${item.dateStr} • Kurs ${formatIdr(item.rate)}</div>
          ${item.splits.map(s => `<div style="display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;"><span>${s.wallet} (${s.pct}%)</span><span style="color:#10b981;font-weight:600;">${formatIdr(s.idr)}</span></div>`).join('')}
        </div>
      `).join('');
      listEl.querySelectorAll('.ps-del-btn').forEach(btn => btn.onclick = () => { const f = loadProfitHistory(); f.splice(Number(btn.dataset.del), 1); saveProfitHistory(f); renderHistory(); });
    }
    document.getElementById('ps-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    modal.querySelectorAll('.ps-curr').forEach(btn => btn.onclick = () => { cfg.currency = btn.dataset.curr; saveProfitConfig(cfg); updateCurrButtons(); renderSplits(); });
    amountInput.oninput = renderSplits;
    saveBtn.onclick = () => {
      const raw = parseSmartNumber(amountInput.value, cfg.currency);
      if (!raw || raw <= 0) { amountInput.focus(); return; }
      const rate = getLiveRate();
      const { idr, usd } = convertToIdrAndUsd(raw, cfg.currency, rate);
      const hist = loadProfitHistory();
      hist.unshift({ dateStr: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }), rawAmount: raw, currency: cfg.currency, rate, idr, usd, splits: cfg.splits.map(s => ({ wallet: s.wallet, pct: Number(s.pct) || 0, idr: (idr * (Number(s.pct) || 0)) / 100, usd: (usd * (Number(s.pct) || 0)) / 100 })) });
      saveProfitHistory(hist);
      renderHistory();
      saveBtn.textContent = 'Tersimpan ✓'; saveBtn.style.background = '#059669';
      setTimeout(() => { saveBtn.textContent = 'Simpan Pembagian Profit'; saveBtn.style.background = '#10b981'; }, 1500);
    };
    updateCurrButtons(); renderSplits(); renderHistory();
  }

  // --- 8. SIMULASI POSISI SL / TP ---
  function injectSimulasiPosisiModal() {
    injectStyles();
    if (document.getElementById('sim-posisi-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'sim-posisi-modal';
    modal.className = 'fb-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div class="ms-title">Simulasi SL / TP</div>
            <div id="sp-rate-info" class="ms-sub">Hitung minus & profit sebelum entry</div>
          </div>
          <button id="sp-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>
        <div class="ms-tabs" style="margin-top:0;margin-bottom:12px;">
          <button type="button" class="ms-tab active" data-side="BUY">BUY</button>
          <button type="button" class="ms-tab" data-side="SELL">SELL</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div><div class="ms-label">Pair</div><select id="sp-pair" class="ms-input"><option value="XAUUSD">XAUUSD (Gold)</option><option value="EURUSD">EURUSD / GBPUSD</option><option value="BTCUSD">BTCUSD</option></select></div>
          <div><div class="ms-label">Jenis Akun</div><select id="sp-acct" class="ms-input"><option value="STD">Standard</option><option value="CENT">Cent (÷100)</option></select></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div><div class="ms-label">Lot Size</div><input id="sp-lot" type="text" inputmode="decimal" class="ms-input" value="0.01" style="color:#10b981;"></div>
          <div><div class="ms-label">Harga Entry</div><input id="sp-entry" type="text" inputmode="decimal" class="ms-input" value="2650"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
          <div><div class="ms-label" style="color:#f87171;">Stop Loss (SL)</div><input id="sp-sl" type="text" inputmode="decimal" class="ms-input" value="2645" style="color:#fca5a5;border-color:rgba(248,113,113,0.4);"></div>
          <div><div class="ms-label" style="color:#10b981;">Take Profit (TP)</div><input id="sp-tp" type="text" inputmode="decimal" class="ms-input" value="2660" style="color:#10b981;border-color:rgba(16,185,129,0.45);"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div style="background:rgba(248,113,113,0.08);border:1px solid rgba(248,113,113,0.35);border-radius:12px;padding:12px;">
            <div style="font-size:11px;font-weight:700;color:#fca5a5;margin-bottom:4px;">JIKA KENA SL</div>
            <div id="sp-sl-usd" style="font-size:18px;font-weight:800;color:#f87171;">-$5.00</div>
            <div id="sp-sl-idr" style="font-size:12px;color:#cbd5e1;margin-top:2px;">-Rp 84.000</div>
            <div id="sp-sl-pips" style="font-size:11px;color:#94a3b8;margin-top:4px;">50.0 pips</div>
          </div>
          <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.4);border-radius:12px;padding:12px;">
            <div style="font-size:11px;font-weight:700;color:#6ee7b7;margin-bottom:4px;">JIKA KENA TP</div>
            <div id="sp-tp-usd" style="font-size:18px;font-weight:800;color:#10b981;">+$10.00</div>
            <div id="sp-tp-idr" style="font-size:12px;color:#cbd5e1;margin-top:2px;">+Rp 168.000</div>
            <div id="sp-tp-pips" style="font-size:11px;color:#94a3b8;margin-top:4px;">100.0 pips</div>
          </div>
        </div>
        <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:13px;color:#94a3b8;font-weight:600;">Risk : Reward (RR)</span>
          <span id="sp-rr" style="font-size:15px;font-weight:800;color:#10b981;">1 : 2.00</span>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let side = 'BUY';
    const pairEl = document.getElementById('sp-pair'), acctEl = document.getElementById('sp-acct');
    const lotEl = document.getElementById('sp-lot'), entryEl = document.getElementById('sp-entry');
    const slEl = document.getElementById('sp-sl'), tpEl = document.getElementById('sp-tp');

    function calc() {
      const rate = getLiveRate();
      document.getElementById('sp-rate-info').textContent = `Kurs Live: ${formatIdr(rate)} • Mode ${side}`;
      const pair = pairEl.value;
      const contract = pair === 'XAUUSD' ? 100 : pair === 'BTCUSD' ? 1 : 100000;
      const pipSize = pair === 'XAUUSD' ? 0.1 : pair === 'BTCUSD' ? 1 : 0.0001;
      const acctMult = acctEl.value === 'CENT' ? 0.01 : 1;

      const lot = Math.max(0, parseSmartNumber(lotEl.value, 'USD'));
      const entry = parseSmartNumber(entryEl.value, 'USD');
      const sl = parseSmartNumber(slEl.value, 'USD');
      const tp = parseSmartNumber(tpEl.value, 'USD');

      const slDiff = side === 'BUY' ? (entry - sl) : (sl - entry);
      const tpDiff = side === 'BUY' ? (tp - entry) : (entry - tp);
      const slUsd = Math.abs(slDiff) * lot * contract * acctMult;
      const tpUsd = Math.abs(tpDiff) * lot * contract * acctMult;
      const slSign = slDiff >= 0 ? '-' : '+', tpSign = tpDiff >= 0 ? '+' : '-';

      document.getElementById('sp-sl-usd').textContent = `${slSign}${formatUsd(slUsd)}`;
      document.getElementById('sp-sl-idr').textContent = `${slSign}${formatIdr(slUsd * rate)}`;
      document.getElementById('sp-sl-pips').textContent = `${(Math.abs(slDiff) / pipSize).toFixed(1)} pips`;
      document.getElementById('sp-tp-usd').textContent = `${tpSign}${formatUsd(tpUsd)}`;
      document.getElementById('sp-tp-idr').textContent = `${tpSign}${formatIdr(tpUsd * rate)}`;
      document.getElementById('sp-tp-pips').textContent = `${(Math.abs(tpDiff) / pipSize).toFixed(1)} pips`;
      document.getElementById('sp-rr').textContent = `1 : ${(slUsd > 0 ? tpUsd / slUsd : 0).toFixed(2)}`;
    }

    document.getElementById('sp-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    modal.querySelectorAll('[data-side]').forEach(btn => btn.onclick = () => { side = btn.dataset.side; modal.querySelectorAll('[data-side]').forEach(b => b.classList.remove('active')); btn.classList.add('active'); calc(); });
    pairEl.onchange = () => {
      if (pairEl.value === 'XAUUSD') { entryEl.value = 2650; slEl.value = 2645; tpEl.value = 2660; }
      else if (pairEl.value === 'BTCUSD') { entryEl.value = 95000; slEl.value = 94500; tpEl.value = 96500; }
      else { entryEl.value = 1.0850; slEl.value = 1.0830; tpEl.value = 1.0900; }
      calc();
    };
    [acctEl, lotEl, entryEl, slEl, tpEl].forEach(el => el.addEventListener('input', calc));
    calc();
  }

  // --- 9. OPENERS & MENU INJECTION ---
  window.openMuslimModal = () => { injectMuslimModal(); document.getElementById('muslim-modal').classList.add('open'); renderPrayers(); fetchPrayerTimes(); };
  window.openDonasiModal = () => { injectDonasiModal(); document.getElementById('donasi-modal').classList.add('open'); };
  window.openProfitSplitterModal = () => {
    injectProfitSplitterModal();
    document.getElementById('profit-splitter-modal').classList.add('open');
    syncLiveUsdIdr();
  };
  window.openSimulasiPosisiModal = () => {
    injectSimulasiPosisiModal();
    document.getElementById('sim-posisi-modal').classList.add('open');
    syncLiveUsdIdr();
  };

  function cloneMenuTile(simTile, id, labelText, svgHtml, onClickFn) {
    if (document.getElementById(id)) return;
    const clone = simTile.cloneNode(true);
    clone.id = id;
    clone.removeAttribute('onclick');
    clone.removeAttribute('data-sp-bound');
    clone.removeAttribute('data-prio-done');
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) { if (node.textContent.trim() === 'Simulasi') node.textContent = labelText; }
    const oldIcon = clone.querySelector('svg, i');
    if (oldIcon) { const w = document.createElement('span'); w.innerHTML = svgHtml; oldIcon.replaceWith(w.firstElementChild); }
    clone.onclick = (e) => { e.preventDefault(); e.stopPropagation(); onClickFn(); };
    simTile.parentElement.appendChild(clone);
  }

  // --- 10. 100% SERAGAM HIJAU LANGGANAN (#10b981) & SEJAJAR UNTUK SEMUA 17 IKON MENU UTAMA ---
  function applyPrioritasMenuIcons() {
    if (document.getElementById('preneur-prioritas-icons')) return;
    const st = document.createElement('style');
    st.id = 'preneur-prioritas-icons';
    st.textContent = `
      .preneur-prio-grid {
        align-items: start !important;
      }
      .preneur-prio-tile {
        background: transparent !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        align-self: start !important;
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        top: auto !important;
        transform: none !important;
      }
      .preneur-prio-circle {
        background: linear-gradient(145deg, rgba(16, 185, 129, 0.18), rgba(5, 150, 105, 0.30)) !important;
        background-color: transparent !important;
        background-image: linear-gradient(145deg, rgba(16, 185, 129, 0.18), rgba(5, 150, 105, 0.30)) !important;
        border: 1px solid rgba(16, 185, 129, 0.38) !important;
        border-radius: 18px !important;
        box-shadow: 0 6px 16px rgba(6, 44, 30, 0.40), 0 0 0 1px rgba(255, 255, 255, 0.04) inset !important;
        width: 52px !important;
        height: 52px !important;
        min-width: 52px !important;
        min-height: 52px !important;
        max-width: 52px !important;
        max-height: 52px !important;
        margin: 0 auto !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        color: #10b981 !important;
        transition: transform 0.2s ease !important;
      }
      .preneur-prio-circle svg,
      .preneur-prio-circle i,
      .preneur-prio-circle i::before,
      .preneur-prio-circle i::after {
        color: #10b981 !important;
        opacity: 1 !important;
      }
      .preneur-prio-circle svg,
      .preneur-prio-circle i {
        filter: drop-shadow(0 0 5px rgba(16, 185, 129, 0.28));
      }
      .preneur-prio-circle svg[fill="none"],
      .preneur-prio-circle svg[fill="none"] path,
      .preneur-prio-circle svg[fill="none"] circle,
      .preneur-prio-circle svg[fill="none"] rect,
      .preneur-prio-circle svg[fill="none"] polygon,
      .preneur-prio-circle svg[fill="none"] polyline,
      .preneur-prio-circle svg[fill="none"] line,
      .preneur-prio-circle svg[fill="none"] ellipse {
        fill: none !important;
        stroke: #10b981 !important;
      }
      .preneur-prio-tile:active .preneur-prio-circle {
        transform: scale(0.92) !important;
      }
      .preneur-prio-label {
        font-family: 'Inter', sans-serif !important;
        font-size: 11.5px !important;
        font-weight: 500 !important;
        color: #e2e8f0 !important;
        letter-spacing: 0.01em !important;
        margin-top: 6px !important;
        text-align: center !important;
        line-height: 1.25 !important;
      }
    `;
    document.head.appendChild(st);
  }

  function isLightOrGreenColor(col) {
    if (!col) return false;
    const c = col.trim().toLowerCase();
    if (c === 'none' || c === 'transparent' || c === 'rgba(0, 0, 0, 0)') return false;
    if (c === 'currentcolor' || c === 'white' || c === '#fff' || c === '#ffffff') return true;
    const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (m) {
      const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
      const a = m[4] === undefined ? 1 : Number(m[4]);
      if (a === 0) return false;
      if (r + g + b >= 380) return true;
      if (g > r + 20 && g > b + 20) return true;
      return false;
    }
    const hx = c.replace('#', '');
    if (hx.length === 3) {
      const r = parseInt(hx[0] + hx[0], 16);
      const g = parseInt(hx[1] + hx[1], 16);
      const b = parseInt(hx[2] + hx[2], 16);
      return (r + g + b >= 380) || (g > r + 20 && g > b + 20);
    }
    if (hx.length === 6) {
      const r = parseInt(hx.slice(0, 2), 16);
      const g = parseInt(hx.slice(2, 4), 16);
      const b = parseInt(hx.slice(4, 6), 16);
      return (r + g + b >= 380) || (g > r + 20 && g > b + 20);
    }
    return false;
  }

  function styleIconGraphic(iconEl) {
    if (!iconEl || iconEl.dataset.prioIconDone === '1') return;
    iconEl.dataset.prioIconDone = '1';

    const targetColor = '#10b981';
    iconEl.style.setProperty('color', targetColor, 'important');

    if (iconEl.tagName.toLowerCase() !== 'svg') return;

    const svgFillAttr = (iconEl.getAttribute('fill') || '').trim().toLowerCase();
    const svgStrokeAttr = (iconEl.getAttribute('stroke') || '').trim().toLowerCase();
    const isStrokeSvg = svgFillAttr === 'none' || (Boolean(svgStrokeAttr) && svgStrokeAttr !== 'none' && !svgFillAttr);

    if (isStrokeSvg) {
      iconEl.style.setProperty('fill', 'none', 'important');
      iconEl.style.setProperty('stroke', targetColor, 'important');
    } else {
      const svgCs = getComputedStyle(iconEl);
      if (svgCs.fill !== 'none' && isLightOrGreenColor(svgCs.fill)) {
        iconEl.style.setProperty('fill', targetColor, 'important');
      }
    }

    const shapes = iconEl.querySelectorAll('path, circle, rect, polygon, polyline, line, ellipse');
    shapes.forEach(sh => {
      const fillAttr = (sh.getAttribute('fill') || '').trim().toLowerCase();
      const strokeAttr = (sh.getAttribute('stroke') || '').trim().toLowerCase();
      const cs = getComputedStyle(sh);

      if (fillAttr === 'none' || (isStrokeSvg && !fillAttr) || cs.fill === 'none') {
        sh.style.setProperty('fill', 'none', 'important');
      } else if (fillAttr === 'currentcolor' || isLightOrGreenColor(fillAttr) || isLightOrGreenColor(cs.fill)) {
        sh.style.setProperty('fill', targetColor, 'important');
      }

      if (strokeAttr && strokeAttr !== 'none') {
        if (strokeAttr === 'currentcolor' || isLightOrGreenColor(strokeAttr) || isLightOrGreenColor(cs.stroke)) {
          sh.style.setProperty('stroke', targetColor, 'important');
        }
      } else if (cs.stroke && cs.stroke !== 'none' && isLightOrGreenColor(cs.stroke)) {
        sh.style.setProperty('stroke', targetColor, 'important');
      }
    });
  }

  function tagMenuIconsForPrioritas() {
    applyPrioritasMenuIcons();
    const menuNames = [
      'Masuk', 'Keluar', 'Transfer', 'Trading', 'Hutang',
      'Scan Struk', 'Target', 'Budget', 'Otomatis', 'Lainnya',
      'Jurnal', 'Materi', 'Kalkulator', 'Simulasi', 'Muslim', 'Donasi', 'Profit'
    ];

    const simLabels = Array.from(document.querySelectorAll('button, a, div, span'))
      .filter(el => el.children.length === 0 && el.textContent.trim() === 'Simulasi' && !el.closest('.fb-modal'));
    const simLabel = simLabels[simLabels.length - 1];
    const simTile = simLabel ? (simLabel.closest('button') || simLabel.closest('a') || simLabel.parentElement) : null;
    const menuGrid = simTile ? simTile.parentElement : null;

    if (menuGrid) {
      menuGrid.classList.add('preneur-prio-grid');
    }

    const searchRoot = menuGrid || document;

    menuNames.forEach(name => {
      const labels = Array.from(searchRoot.querySelectorAll('button, a, div, span'))
        .filter(el =>
          el.children.length === 0 &&
          el.textContent.trim() === name &&
          !el.closest('.fb-modal') &&
          !el.closest('nav')
        );

      const labelEl = labels[labels.length - 1];
      if (!labelEl) return;

      const tile = labelEl.closest('button') || labelEl.closest('a') || labelEl.parentElement;
      if (!tile) return;

      tile.classList.add('preneur-prio-tile');
      tile.classList.remove('preneur-prio-gold');
      labelEl.classList.add('preneur-prio-label');

      const iconEl = tile.querySelector('svg, i');
      if (iconEl) {
        let iconBox = iconEl.parentElement;
        while (iconBox && iconBox !== tile && iconBox.tagName !== 'DIV' && iconBox.tagName !== 'SPAN') {
          iconBox = iconBox.parentElement;
        }
        if (iconBox && iconBox !== tile) {
          iconBox.classList.add('preneur-prio-circle');
        }
        styleIconGraphic(iconEl);
      }
    });
  }

  let isPatching = false;
  function bootstrapAll() {
    if (isPatching) return false;
    isPatching = true;
    try {
      injectStyles();
      upgradeGlobalNumericInputs();
      hideManualSyncButton();
      fixSniperZonesPosition();

      const savedRate = getSavedLiveRate();
      if (savedRate) applyRateToDOM(savedRate);

      const allLabels = Array.from(document.querySelectorAll('button, a, div, span'))
        .filter(el => el.children.length === 0 && el.textContent.trim() === 'Simulasi' && !el.closest('.fb-modal'));
      const simLabel = allLabels[allLabels.length - 1];
      if (simLabel) {
        const simTile = simLabel.closest('button') || simLabel.closest('a') || simLabel.parentElement;
        if (simTile && simTile.parentElement) {
          cloneMenuTile(simTile, 'btn-menu-muslim', 'Muslim', '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>', window.openMuslimModal);
          cloneMenuTile(simTile, 'btn-menu-donasi', 'Donasi', '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>', window.openDonasiModal);
          cloneMenuTile(simTile, 'btn-menu-profit', 'Profit', '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M11 2v20c-5.07-.5-9-4.79-9-10s3.93-9.5 9-10zm2 0v8.99h9c-.47-4.72-4.28-8.52-9-8.99zm0 11.01V22c4.72-.47 8.53-4.27 9-8.99h-9z"/></svg>', window.openProfitSplitterModal);

          if (simTile.dataset.spBound !== '1') {
            simTile.dataset.spBound = '1';
            simTile.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); window.openSimulasiPosisiModal(); }, true);
          }
        }
      }

      tagMenuIconsForPrioritas();
      return true;
    } finally {
      isPatching = false;
    }
  }

  injectStyles();
  bootstrapAll();
  syncLiveUsdIdr();
  setInterval(syncLiveUsdIdr, 60 * 1000);
  setInterval(() => {
    upgradeGlobalNumericInputs();
    tagMenuIconsForPrioritas();
    hideManualSyncButton();
    fixSniperZonesPosition();
    const savedRate = getSavedLiveRate();
    if (savedRate) applyRateToDOM(savedRate);
  }, 1000);

  let moTimer = null;
  const observer = new MutationObserver(() => {
    if (isPatching) return;
    clearTimeout(moTimer);
    moTimer = setTimeout(() => {
      bootstrapAll();
    }, 120);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
