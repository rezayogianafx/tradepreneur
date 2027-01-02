// js/fitur-baru.js — v6.3 (Fix Floating Icons Over Modal, Fix Grid 5-Col Only on Home, Stable Live Kurs, All-Pair 4 Zona Sniper)
(function () {
  const STORAGE_KEY = 'preneur_muslim_tracker_v1';
  const CITY_KEY = 'preneur_muslim_city_v1';
  const PROFIT_HISTORY_KEY = 'preneur_profit_split_history_v1';
  const PROFIT_CONFIG_KEY = 'preneur_profit_split_config_v1';
  const LIVE_RATE_KEY = 'preneur_live_usd_idr';
  const LIVE_RATE_URLS = [
    'https://open.er-api.com/v6/latest/USD',
    'https://api.exchangerate-api.com/v4/latest/USD'
  ];

  // --- 0. 17 IKON SVG PUTIH BERSIH ---
  const MENU_ICONS = {
    'Masuk': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-f" fill="#ffffff" fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 5a1 1 0 1 0-2 0v4H7a1 1 0 1 0 0 2h4v4a1 1 0 1 0 2 0v-4h4a1 1 0 1 0 0-2h-4V7z"/></svg>',
    'Keluar': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-f" fill="#ffffff" fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM7 11a1 1 0 1 0 0 2h10a1 1 0 1 0 0-2H7z"/></svg>',
    'Transfer': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 9h14l-3.5-3.5"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M19 15H5l3.5 3.5"/></svg>',
    'Trading': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M6.5 6.5v11.5"/><rect class="p-f" fill="#ffffff" x="4.8" y="10.2" width="3.4" height="5.3" rx="0.9"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M12 5v14"/><rect class="p-f" fill="#ffffff" x="10.3" y="8.2" width="3.4" height="6.8" rx="0.9"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M17.5 3.8v13.2"/><rect class="p-f" fill="#ffffff" x="15.8" y="6.8" width="3.4" height="5.7" rx="0.9"/></svg>',
    'Hutang': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m11 17 2 2a1 1 0 1 0 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m21 3 1 11h-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 4h8"/></svg>',
    'Scan Struk': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M4 8V6a2 2 0 0 1 2-2h2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M16 4h2a2 2 0 0 1 2 2v2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M20 16v2a2 2 0 0 1-2 2h-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M8 20H6a2 2 0 0 1-2-2v-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M7 12h10"/></svg>',
    'Target': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><circle class="p-s" cx="12" cy="12" r="8.2" fill="none" stroke="#ffffff" stroke-width="2.8"/><circle class="p-f" cx="12" cy="12" r="3.4" fill="#ffffff"/></svg>',
    'Budget': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M11 3.2A8.8 8.8 0 1 0 20.8 13H11V3.2z"/></svg>',
    'Otomatis': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M17 2.5l3 3-3 3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M4 11V9.5a4 4 0 0 1 4-4h12"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M7 21.5l-3-3 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M20 13v1.5a4 4 0 0 1-4 4H4"/></svg>',
    'Lainnya': '<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><rect class="p-f" fill="#ffffff" x="3.5" y="3.5" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="13.2" y="3.5" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="3.5" y="13.2" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="13.2" y="13.2" width="7.3" height="7.3" rx="2"/></svg>',
    'Jurnal': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M2 5.5A2.5 2.5 0 0 1 4.5 3H9a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4.5A2.5 2.5 0 0 0 2 19V5.5z"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 5.5A2.5 2.5 0 0 0 19.5 3H15a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5h5A2.5 2.5 0 0 1 22 19V5.5z"/></svg>',
    'Materi': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 10L12 5 2 10l10 5 10-5z"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M6 12.2v4.3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4.3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 10v5"/></svg>',
    'Kalkulator': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linejoin="round" x="4.5" y="2.5" width="15" height="19" rx="2.5"/><rect class="p-s" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round" x="8" y="6" width="8" height="3.3" rx="0.7"/><circle class="p-f" fill="#ffffff" cx="8.6" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="12" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="15.4" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="8.6" cy="16.9" r="1"/><circle class="p-f" fill="#ffffff" cx="12" cy="16.9" r="1"/><circle class="p-f" fill="#ffffff" cx="15.4" cy="16.9" r="1"/></svg>',
    'Simulasi': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M4 17l5.5-5.5 3.5 3.5L20 8"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M15 8h5v5"/></svg>',
    'Muslim': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M20.8 13.4A8.6 8.6 0 0 1 10.6 3.2a8.6 8.6 0 1 0 10.2 10.2z"/></svg>',
    'Donasi': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M12 20.6l-1.35-1.23C5.85 15.02 3 12.44 3 9.25 3 6.67 5.02 4.75 7.5 4.75c1.45 0 2.86.68 3.75 1.75L12 7.4l.75-.9A4.87 4.87 0 0 1 16.5 4.75C18.98 4.75 21 6.67 21 9.25c0 3.19-2.85 5.77-7.65 10.12L12 20.6z"/></svg>',
    'Profit': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M11 2.4A9.6 9.6 0 0 0 11 21.6V2.4zm2 0v8.6h8.6A9.6 9.6 0 0 0 13 2.4zm0 10.6v8.6a9.6 9.6 0 0 0 8.6-8.6H13z"/></svg>'
  };

  const MENU_NAMES = Object.keys(MENU_ICONS);
  const CORE_HOME_ANCHORS = [
    'Masuk', 'Keluar', 'Transfer', 'Hutang', 'Scan Struk',
    'Target', 'Budget', 'Otomatis', 'Lainnya', 'Jurnal',
    'Materi', 'Kalkulator', 'Simulasi'
  ];
  const DOT_MENUS = ['Trading', 'Scan Struk', 'Jurnal', 'Materi'];

  // --- 1. GLOBAL SMART NUMBER PARSER ---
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
      if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
      return parseFloat(s) || 0;
    }
    if (dotCount === 1 && commaCount === 0 && !/^0\./.test(s) && /\.\d{3}$/.test(s) && mode === 'AUTO') {
      return parseFloat(s.replace(/\./g, '')) || 0;
    }
    if (commaCount === 1 && dotCount === 0) {
      if (!/^0,/.test(s) && /,\d{3}$/.test(s) && (mode === 'AUTO' || mode === 'USD' || mode === 'CENT')) {
        return parseFloat(s.replace(/,/g, '')) || 0;
      }
      s = s.replace(',', '.');
    }
    return parseFloat(s) || 0;
  }
  window.parseSmartNumber = parseSmartNumber;

  function upgradeGlobalNumericInputs() {
    document.querySelectorAll('input[type="number"], input[data-smart-num="1"]').forEach(inp => {
      if (inp.dataset.smartBound === '1') return;
      const meta = `${inp.id || ''} ${inp.name || ''} ${inp.placeholder || ''}`.toLowerCase();
      if (/pct|percent|persen|rr|trade|day|month|year|pin|otp|pass|tel|phone|wa|%/.test(meta)) return;
      inp.dataset.smartBound = '1';
      inp.setAttribute('data-smart-num', '1');
      if (inp.type === 'number') {
        inp.setAttribute('type', 'text');
        inp.setAttribute('inputmode', 'decimal');
      }
    });
  }

  // --- 2. SAFE STYLES & CLEAN EMERALD GRID (NO FLOATING / NO MODAL OVERLAP) ---
  function injectStyles() {
    if (!document.getElementById('preneur-bca-font')) {
      const link = document.createElement('link');
      link.id = 'preneur-bca-font';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;500;600;700;800&display=swap';
      document.head.appendChild(link);
    }

    if (document.getElementById('fitur-baru-styles')) return;
    const style = document.createElement('style');
    style.id = 'fitur-baru-styles';
    style.textContent = `
      body, button, input, select, textarea, h1, h2, h3, h4, h5, h6, .ms-card, .preneur-prio-label {
        font-family: 'Open Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
        font-variant-numeric: tabular-nums lining-nums;
      }

      /* === MODAL PREMIUM DARK EMERALD (Selalu di atas grid menu!) === */
      .fb-modal {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(3, 6, 4, 0.85);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
      }
      .fb-modal.open { display: flex; }
      .ms-card {
        width: 100%; max-width: 440px; max-height: 88vh; overflow-y: auto;
        background: linear-gradient(180deg, #0d1612 0%, #070d0a 100%);
        border: 1px solid rgba(16, 185, 129, 0.3);
        border-radius: 22px; color: #f8fafc; padding: 20px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255,255,255,0.03) inset;
        font-size: 13px;
      }
      .ms-title { font-size: 19px; font-weight: 700; color: #f8fafc; }
      .ms-sub { font-size: 12px; color: #94a89e; margin-top: 2px; font-weight: 500; }
      .ms-label { font-size: 11px; font-weight: 700; color: #94a89e; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 6px; }
      .ms-tabs { display: flex; gap: 4px; margin: 14px 0; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07); padding: 4px; border-radius: 12px; }
      .ms-tab { flex: 1; padding: 9px; border: none; border-radius: 9px; cursor: pointer; font-size: 12.5px; font-weight: 600; background: transparent; color: #94a89e; }
      .ms-tab.active { background: linear-gradient(155deg, #16b979, #0c9463); color: #ffffff; }
      .ms-input { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 11px; border: 1px solid rgba(255,255,255,0.12); background: #050a08; color: #f8fafc; font-size: 13.5px; font-weight: 600; outline: none; }
      .ms-btn-primary { width: 100%; margin-top: 10px; padding: 12px; border-radius: 12px; border: none; background: linear-gradient(155deg, #16b979, #0c9463); color: #ffffff; font-size: 13.5px; font-weight: 700; cursor: pointer; }
      .ms-row { display: flex; align-items: center; justify-content: space-between; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); border-radius: 12px; padding: 12px 14px; margin-bottom: 8px; cursor: pointer; }
      .ms-row.done { border-color: rgba(16,185,129,0.55); background: rgba(16,185,129,0.11); }
      .ms-check { width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid #355443; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }
      .ms-row.done .ms-check { background: #10b981; border-color: #10b981; color: #ffffff; }
      .ms-cal-wrap { margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.08); }
      .ms-cal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
      .ms-nav-btn { width: 30px; height: 30px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.04); color: #10b981; font-size: 16px; font-weight: 700; cursor: pointer; }
      .ms-cal-dow { display: grid; grid-template-columns: repeat(7,1fr); gap: 5px; text-align: center; font-size: 10px; font-weight: 700; color: #7c9186; margin-bottom: 6px; }
      .ms-cal-grid { display: grid; grid-template-columns: repeat(7,1fr); gap: 5px; }
      .ms-cal-cell { position: relative; aspect-ratio: 1; border-radius: 9px; display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; cursor: pointer; background: rgba(255,255,255,0.025); border: 1px solid rgba(255,255,255,0.06); color: #94a89e; }
      .ms-cal-cell.empty { background: transparent; border-color: transparent; cursor: default; }
      .ms-cal-cell.partial { background: rgba(250,204,21,0.12); border-color: rgba(250,204,21,0.42); color: #fde047; }
      .ms-cal-cell.full { background: #10b981; border-color: #10b981; color: #ffffff; }
      .ms-cal-cell.selected { box-shadow: 0 0 0 1.5px #ffffff inset; }
      .ms-cal-dot { position: absolute; top: 3px; right: 3px; width: 4.5px; height: 4.5px; border-radius: 50%; background: #f87171; }
      .ms-tasbih-btn { width: 150px; height: 150px; border-radius: 50%; border: 2.5px solid #16b979; background: radial-gradient(circle, #103226, #070e0b); color: #f8fafc; font-size: 40px; font-weight: 700; cursor: pointer; margin: 16px auto; display: flex; align-items: center; justify-content: center; }
      .dn-card { display: block; text-decoration: none; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 14px; margin-bottom: 10px; }

      /* === 17 IKON MENU UTAMA (HANYA DI DALAM GRID BERANDA, TIDAK MELAYANG!) === */
      .preneur-prio-grid {
        display: grid !important;
        grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
        align-items: start !important;
        justify-items: center !important;
        column-gap: 4px !important;
        row-gap: 14px !important;
        position: relative !important;
        z-index: 1 !important;
        width: 100% !important;
      }
      .preneur-prio-tile {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 4px 1px !important;
        position: relative !important;
        z-index: 1 !important;
        cursor: pointer !important;
      }
      .preneur-prio-circle {
        background: linear-gradient(155deg, #19ba7b 0%, #0d9263 100%) !important;
        border: none !important;
        border-radius: 50% !important;
        box-shadow: 0 4px 12px rgba(5, 150, 105, 0.28), inset 0 1px 1px rgba(255,255,255,0.22) !important;
        width: 48px !important;
        height: 48px !important;
        min-width: 48px !important;
        min-height: 48px !important;
        margin: 0 auto !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        position: relative !important;
      }
      .preneur-prio-circle > svg { display: block !important; opacity: 1 !important; }
      .preneur-prio-circle > svg .p-f { fill: #ffffff !important; stroke: none !important; }
      .preneur-prio-circle > svg .p-s { fill: none !important; stroke: #ffffff !important; }
      .preneur-prio-dot {
        position: absolute !important;
        top: 0px !important;
        right: 0px !important;
        width: 9px !important;
        height: 9px !important;
        border-radius: 50% !important;
        background: #ef4444 !important;
        border: 1.5px solid #0b110d !important;
        pointer-events: none !important;
      }
      .preneur-prio-label {
        font-size: 11px !important;
        font-weight: 600 !important;
        color: #f8fafc !important;
        margin-top: 6px !important;
        line-height: 1.2 !important;
        text-align: center !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        max-width: 100% !important;
      }
    `;
    document.head.appendChild(style);
  }

  // --- 3. KURS USD/IDR STABIL (TIDAK KEDIP-KEDIP / LONCAT) ---
  let cachedRate = Number(localStorage.getItem(LIVE_RATE_KEY) || 0);
  if (cachedRate < 10000 || cachedRate > 35000) cachedRate = 16800;

  function getLiveRate() { return cachedRate; }
  function formatIdr(n) { return 'Rp ' + Math.round(n).toLocaleString('id-ID'); }
  function formatUsd(n) { return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function hideManualSyncButton() {
    document.querySelectorAll('button').forEach(btn => {
      if (/sync\s*kurs/i.test(btn.textContent || '')) btn.style.setProperty('display', 'none', 'important');
    });
  }

  function applyRateToDOM(rate) {
    if (!rate || rate < 10000) return;
    const rateStr = rate.toLocaleString('id-ID');
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parentTag = node.parentElement ? node.parentElement.tagName : '';
      if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'TEXTAREA' || parentTag === 'INPUT') continue;
      const val = node.nodeValue || '';
      if (!val.includes('Kurs') && !val.includes('USD')) continue;
      let updated = val;
      if (/\bKurs\s*USD\/IDR\b/i.test(updated)) {
        updated = updated.replace(/(\bKurs\s*USD\/IDR[\s:=-]{0,6})(Rp\s*)?(\d{2}[.,]\d{3})(?!\d)/gi, (m, p1, p2) => `${p1}${p2 ? 'Rp ' : ''}${rateStr}`);
      }
      if (/1\s*USD\s*=\s*Rp/i.test(updated)) {
        updated = updated.replace(/(1\s*USD\s*=\s*Rp\s*)(\d{2}[.,]\d{3})(?!\d)/gi, `$1${rateStr}`);
      }
      if (updated !== val) node.nodeValue = updated;
    }
    const psRate = document.getElementById('ps-rate-info');
    if (psRate) psRate.textContent = `Kurs Live USD/IDR: ${formatIdr(rate)}`;
  }

  async function syncLiveUsdIdr() {
    for (const url of LIVE_RATE_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const rate = Math.round(data?.rates?.IDR || 0);
        if (rate >= 10000 && rate <= 35000) {
          if (rate !== cachedRate) {
            cachedRate = rate;
            localStorage.setItem(LIVE_RATE_KEY, String(rate));
          }
          applyRateToDOM(cachedRate);
          if (typeof window.__preneurRecalcSim === 'function') window.__preneurRecalcSim();
          if (typeof window.__preneurRecalcProfit === 'function') window.__preneurRecalcProfit();
          return;
        }
      } catch {}
    }
  }

  // --- 4. AUTO-FIX "4 ZONA SNIPER" UNTUK SEMUA PAIR (XAUUSD, BTCUSD, EURUSD, DLL.) ---
  function fixSniperZonesPosition() {
    const allEls = Array.from(document.querySelectorAll('div, section'));
    const sniperLabels = allEls.filter(el => el.children.length === 0 && /4 ZONA SNIPER/i.test(el.textContent || ''));
    const brokerLabel = allEls.find(el => el.children.length === 0 && /BROKER REKOMENDASI/i.test(el.textContent || ''));
    if (!brokerLabel || !sniperLabels.length) return;

    let brokerCard = brokerLabel.parentElement;
    while (brokerCard && brokerCard.parentElement && brokerCard.parentElement !== document.body) {
      if (/Analisa Live Sekarang/i.test(brokerCard.parentElement.textContent || '')) break;
      brokerCard = brokerCard.parentElement;
    }
    if (!brokerCard || !brokerCard.parentElement) return;

    sniperLabels.forEach(sniperLabel => {
      let sniperCard = sniperLabel.parentElement;
      while (sniperCard && sniperCard.parentElement && sniperCard.textContent.length < 220) sniperCard = sniperCard.parentElement;
      if (sniperCard && sniperCard !== brokerCard && sniperCard.nextElementSibling !== brokerCard) {
        brokerCard.parentElement.insertBefore(sniperCard, brokerCard);
        sniperCard.style.marginTop = '12px';
        sniperCard.style.marginBottom = '12px';
      }
    });
  }

  // --- 5. MUSLIM TRACKER ---
  const PRAYER_KEYS = [
    { key: 'Fajr', label: 'Subuh' }, { key: 'Dhuhr', label: 'Dzuhur' },
    { key: 'Asr', label: 'Ashar' }, { key: 'Maghrib', label: 'Maghrib' }, { key: 'Isha', label: 'Isya' }
  ];
  const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const DZIKIR_LIST = [
    { title: 'Ayat Seribu Dinar', source: 'QS. At-Talaq: 2–3', arab: 'وَمَن يَتَّقِ اللَّهَ يَجْعَل لَّهُ مَخْرَجًا ۝ وَيَرْزُقْهُ مِنْ حَيْثُ لَا يَحْتَسِبُ', latin: 'Wa may yattaqillaaha yaj‘al lahuu makhrajaa. Wa yarzuqhu min haitsu laa yahtasib.', arti: 'Barang siapa bertakwa kepada Allah, Dia akan membukakan jalan keluar dan memberi rezeki dari arah yang tidak disangka-sangka.' },
    { title: 'Istighfar Harian', source: 'HR. Abu Dawud & Tirmidzi', arab: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ', latin: 'Astaghfirullaahal ‘azhiim wa atuubu ilaih', arti: 'Aku memohon ampun kepada Allah Yang Maha Agung dan bertaubat kepada-Nya.' }
  ];
  const DONASI_LIST = [
    { name: 'Kitabisa', tag: 'Mulai Rp1.000 • QRIS / E-Wallet', desc: 'Sedekah subuh, bantu sesama, & kampanye terverifikasi resmi.', url: 'https://kitabisa.com/explore/zakat-dan-sedekah' },
    { name: 'BAZNAS RI', tag: 'Lembaga Resmi Pemerintah', desc: 'Bayar zakat, infak, dan sedekah harian secara aman & transparan.', url: 'https://baznas.go.id/bayarzakat' },
    { name: 'Dompet Dhuafa', tag: 'Mulai Rp1.000 • Kemanusiaan', desc: 'Program sedekah, pendidikan, kesehatan, dan bantuan bencana.', url: 'https://donasi.dompetdhuafa.org/' }
  ];

  function formatKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function formatHumanDate(key) { const [y, m, d] = key.split('-').map(Number); return `${d} ${MONTH_NAMES[m - 1]} ${y}`; }
  function loadData() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; } }
  function saveData(d) { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); }
  function getCity() { return localStorage.getItem(CITY_KEY) || 'Tulungagung'; }
  function setCity(c) { localStorage.setItem(CITY_KEY, c.trim() || 'Tulungagung'); }

  const todayObj = new Date();
  let viewYear = todayObj.getFullYear(), viewMonth = todayObj.getMonth(), selectedDateKey = formatKey(todayObj), latestTimings = {};

  function injectMuslimModal() {
    injectStyles();
    if (document.getElementById('muslim-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'muslim-modal'; modal.className = 'fb-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div><div class="ms-title">Muslim Tracker</div><div id="ms-subtitle" class="ms-sub">Memuat jadwal sholat...</div></div>
          <button id="ms-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;">&times;</button>
        </div>
        <div class="ms-tabs">
          <button type="button" class="ms-tab active" data-tab="sholat">Sholat 5</button>
          <button type="button" class="ms-tab" data-tab="tasbih">Tasbih</button>
          <button type="button" class="ms-tab" data-tab="dzikir">Dzikir & Doa</button>
        </div>
        <div id="ms-panel-sholat">
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <input id="ms-city-input" type="text" class="ms-input" placeholder="Nama kota" style="flex:1;">
            <button id="ms-city-save" type="button" style="padding:10px 14px;border-radius:10px;border:none;background:#10b981;color:#fff;font-weight:700;cursor:pointer;">Set</button>
          </div>
          <div id="ms-prayer-list"></div>
          <button id="ms-save-btn" type="button" class="ms-btn-primary">Simpan Sholat</button>
        </div>
        <div id="ms-panel-tasbih" style="display:none;text-align:center;">
          <button id="ms-tasbih-btn" type="button" class="ms-tasbih-btn">0</button>
          <button id="ms-tasbih-reset" type="button" style="padding:8px 20px;border-radius:10px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-weight:700;cursor:pointer;">Reset</button>
        </div>
        <div id="ms-panel-dzikir" style="display:none;">${DZIKIR_LIST.map(i => `<div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:12px;margin-bottom:10px;"><b style="color:#16b979;">${i.title}</b><div style="font-size:18px;text-align:right;margin:8px 0;">${i.arab}</div><div style="font-size:12px;color:#94a3b8;">${i.arti}</div></div>`).join('')}</div>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('ms-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    modal.querySelectorAll('.ms-tab').forEach(btn => btn.onclick = () => {
      modal.querySelectorAll('.ms-tab').forEach(b => b.classList.remove('active')); btn.classList.add('active');
      document.getElementById('ms-panel-sholat').style.display = btn.dataset.tab === 'sholat' ? 'block' : 'none';
      document.getElementById('ms-panel-tasbih').style.display = btn.dataset.tab === 'tasbih' ? 'block' : 'none';
      document.getElementById('ms-panel-dzikir').style.display = btn.dataset.tab === 'dzikir' ? 'block' : 'none';
    });
    const ci = document.getElementById('ms-city-input'); ci.value = getCity();
    document.getElementById('ms-city-save').onclick = () => { setCity(ci.value); fetchPrayerTimes(); };
    let tc = 0; const tb = document.getElementById('ms-tasbih-btn');
    tb.onclick = () => { tc++; tb.textContent = tc; };
    document.getElementById('ms-tasbih-reset').onclick = () => { tc = 0; tb.textContent = '0'; };
  }

  function renderPrayers() {
    const listEl = document.getElementById('ms-prayer-list'); if (!listEl) return;
    const allData = loadData(), rec = allData[selectedDateKey] || {};
    listEl.innerHTML = '';
    PRAYER_KEYS.forEach(p => {
      const done = Boolean(rec[p.key]);
      const row = document.createElement('div');
      row.className = `ms-row${done ? ' done' : ''}`;
      row.innerHTML = `<div><b style="color:${done ? '#16b979' : '#fff'};">${p.label}</b><div style="font-size:12px;color:#94a3b8;">${latestTimings[p.key] ? String(latestTimings[p.key]).split(' ')[0] : '--:--'} WIB</div></div><div class="ms-check">${done ? '✓' : ''}</div>`;
      row.onclick = () => { const f = loadData(); if (!f[selectedDateKey]) f[selectedDateKey] = {}; f[selectedDateKey][p.key] = !f[selectedDateKey][p.key]; saveData(f); renderPrayers(); };
      listEl.appendChild(row);
    });
  }

  async function fetchPrayerTimes() {
    try {
      const res = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(getCity())}&country=Indonesia&method=20`);
      const json = await res.json();
      if (json?.code === 200 && json?.data?.timings) {
        latestTimings = json.data.timings;
        document.getElementById('ms-subtitle').textContent = getCity();
        renderPrayers();
      }
    } catch {}
  }

  // --- 6. DONASI & SEDEKAH ---
  function injectDonasiModal() {
    injectStyles();
    if (document.getElementById('donasi-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'donasi-modal'; modal.className = 'fb-modal';
    modal.innerHTML = `<div class="ms-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><div class="ms-title">Donasi & Sedekah</div><button id="dn-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;">&times;</button></div>${DONASI_LIST.map(i => `<a href="${i.url}" target="_blank" rel="noopener noreferrer" class="dn-card"><div style="display:flex;justify-content:space-between;"><b style="color:#fff;">${i.name}</b><span style="color:#16b979;font-size:11px;font-weight:700;">Buka ↗</span></div><div style="color:#16b979;font-size:12px;margin:2px 0;">${i.tag}</div><div style="color:#94a3b8;font-size:12px;">${i.desc}</div></a>`).join('')}</div>`;
    document.body.appendChild(modal);
    document.getElementById('dn-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  }

  // --- 7. PEMBAGI PROFIT ---
  function injectProfitSplitterModal() {
    injectStyles();
    if (document.getElementById('profit-splitter-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'profit-splitter-modal'; modal.className = 'fb-modal';
    modal.innerHTML = `<div class="ms-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div><div class="ms-title">Pembagi Profit</div><div id="ps-rate-info" class="ms-sub">Kurs Live: ${formatIdr(getLiveRate())}</div></div><button id="ps-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;">&times;</button></div><input id="ps-amount" type="text" inputmode="decimal" class="ms-input" placeholder="Nominal profit (USD)" style="color:#16b979;"><div id="ps-out" style="margin-top:12px;font-size:13px;color:#cbd5e1;">50% Utama • 20% Darurat • 30% Investasi</div></div>`;
    document.body.appendChild(modal);
    document.getElementById('ps-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    const ai = document.getElementById('ps-amount'), out = document.getElementById('ps-out');
    function recalc() {
      const rate = getLiveRate(), usd = parseSmartNumber(ai.value, 'USD');
      document.getElementById('ps-rate-info').textContent = `Kurs Live: ${formatIdr(rate)}`;
      out.innerHTML = `<div>50% Utama: <b style="color:#16b979;">${formatIdr(usd * 0.5 * rate)}</b></div><div>20% Darurat: <b style="color:#16b979;">${formatIdr(usd * 0.2 * rate)}</b></div><div>30% Investasi: <b style="color:#16b979;">${formatIdr(usd * 0.3 * rate)}</b></div>`;
    }
    window.__preneurRecalcProfit = recalc;
    ai.addEventListener('input', recalc);
    recalc();
  }

  // --- 8. SIMULASI POSISI SL / TP ---
  function injectSimulasiPosisiModal() {
    injectStyles();
    if (document.getElementById('sim-posisi-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'sim-posisi-modal'; modal.className = 'fb-modal';
    modal.innerHTML = `<div class="ms-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div><div class="ms-title">Simulasi SL / TP</div><div id="sp-rate-info" class="ms-sub">Kurs Live: ${formatIdr(getLiveRate())}</div></div><button id="sp-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;">&times;</button></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;"><input id="sp-lot" class="ms-input" value="0.01" placeholder="Lot"><input id="sp-entry" class="ms-input" value="2650" placeholder="Entry"><input id="sp-sl" class="ms-input" value="2645" placeholder="SL"><input id="sp-tp" class="ms-input" value="2660" placeholder="TP"></div><div id="sp-res" style="margin-top:12px;color:#16b979;font-weight:700;"></div></div>`;
    document.body.appendChild(modal);
    document.getElementById('sp-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    function calc() {
      const rate = getLiveRate();
      document.getElementById('sp-rate-info').textContent = `Kurs Live: ${formatIdr(rate)}`;
      const lot = parseSmartNumber(document.getElementById('sp-lot').value, 'USD');
      const e = parseSmartNumber(document.getElementById('sp-entry').value, 'USD');
      const sl = parseSmartNumber(document.getElementById('sp-sl').value, 'USD');
      const tp = parseSmartNumber(document.getElementById('sp-tp').value, 'USD');
      const slU = Math.abs(e - sl) * lot * 100, tpU = Math.abs(tp - e) * lot * 100;
      document.getElementById('sp-res').textContent = `SL: -${formatUsd(slU)} (${formatIdr(slU * rate)}) | TP: +${formatUsd(tpU)} (${formatIdr(tpU * rate)})`;
    }
    window.__preneurRecalcSim = calc;
    ['sp-lot', 'sp-entry', 'sp-sl', 'sp-tp'].forEach(id => document.getElementById(id).addEventListener('input', calc));
    calc();
  }

  // --- 9. OPENERS ---
  window.openMuslimModal = () => { injectMuslimModal(); document.getElementById('muslim-modal').classList.add('open'); renderPrayers(); fetchPrayerTimes(); };
  window.openDonasiModal = () => { injectDonasiModal(); document.getElementById('donasi-modal').classList.add('open'); };
  window.openProfitSplitterModal = () => { injectProfitSplitterModal(); document.getElementById('profit-splitter-modal').classList.add('open'); syncLiveUsdIdr(); };
  window.openSimulasiPosisiModal = () => { injectSimulasiPosisiModal(); document.getElementById('sim-posisi-modal').classList.add('open'); syncLiveUsdIdr(); };

  // --- 10. DETEKTOR KETAT GRID 5-KOLOM HANYA DI BERANDA (ANTI MELAYANG!) ---
  function findStrictHomeMenuGrid() {
    const candidates = Array.from(document.querySelectorAll('button, a, div, span, p'))
      .filter(el => el.children.length === 0 && !el.closest('.fb-modal') && CORE_HOME_ANCHORS.includes((el.textContent || '').trim()));

    const scores = new Map();
    candidates.forEach(lbl => {
      const txt = (lbl.textContent || '').trim();
      let cur = lbl.parentElement;
      for (let d = 0; d < 4 && cur && cur !== document.body; d++) {
        // Wajib punya minimal 10 child agar tidak pernah salah pilih container kecil / modal!
        if (cur.children.length >= 10 && cur.children.length <= 24) {
          if (!scores.has(cur)) scores.set(cur, new Set());
          scores.get(cur).add(txt);
        }
        cur = cur.parentElement;
      }
    });

    let bestGrid = null, bestScore = 0;
    scores.forEach((set, el) => {
      if (set.size >= 8 && set.size > bestScore) { bestScore = set.size; bestGrid = el; }
    });
    return bestGrid;
  }

  function ensureExtraTile(menuGrid, id, labelText, onClickFn) {
    const existing = document.getElementById(id);
    if (existing && existing.parentElement === menuGrid) return;
    if (existing) existing.remove();
    const btn = document.createElement('button');
    btn.id = id; btn.type = 'button'; btn.className = 'preneur-prio-tile';
    btn.innerHTML = `<div class="preneur-prio-circle">${MENU_ICONS[labelText] || ''}</div><span class="preneur-prio-label">${labelText}</span>`;
    btn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClickFn(); });
    menuGrid.appendChild(btn);
  }

  function syncMenuGrid() {
    const menuGrid = findStrictHomeMenuGrid();
    if (!menuGrid) return;
    menuGrid.classList.add('preneur-prio-grid');
    ensureExtraTile(menuGrid, 'btn-menu-muslim', 'Muslim', window.openMuslimModal);
    ensureExtraTile(menuGrid, 'btn-menu-donasi', 'Donasi', window.openDonasiModal);
    ensureExtraTile(menuGrid, 'btn-menu-profit', 'Profit', window.openProfitSplitterModal);
  }

  // --- 11. BOOTSTRAP ---
  let isPatching = false;
  function bootstrapAll() {
    if (isPatching) return;
    isPatching = true;
    try {
      injectStyles();
      upgradeGlobalNumericInputs();
      hideManualSyncButton();
      fixSniperZonesPosition();
      syncMenuGrid();
    } catch (err) {
      console.error('[Preneur fitur-baru v6.3]', err);
    } finally {
      isPatching = false;
    }
  }

  injectStyles();
  bootstrapAll();
  syncLiveUsdIdr();
  setInterval(syncLiveUsdIdr, 60 * 1000);
  setInterval(bootstrapAll, 1500);
})();
