// js/fitur-baru.js — All-in-One Upgrade v6.1 (Bank BCA Typography + 17 Emerald Circle White SVG Icons + Anti-Fail Menu Detector + Debounced Observer + Smart Kurs & NET PNL Recalc + No-Blur Profit Split + 4 Zona Sniper + Global Smart Number + Muslim + Donasi + Pembagi Profit + Simulasi SL/TP)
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

  // --- 0. 17 IKON SVG PUTIH BERSIH (GAYA LINGKARAN HIJAU EMERALD SEPERTI REFERENSI) ---
  // Class .p-f = fill putih, .p-s = stroke putih (tahan terhadap override CSS global)
  const MENU_ICONS = {
    'Masuk': '<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path class="p-f" fill="#ffffff" fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 5a1 1 0 1 0-2 0v4H7a1 1 0 1 0 0 2h4v4a1 1 0 1 0 2 0v-4h4a1 1 0 1 0 0-2h-4V7z"/></svg>',
    'Keluar': '<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path class="p-f" fill="#ffffff" fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM7 11a1 1 0 1 0 0 2h10a1 1 0 1 0 0-2H7z"/></svg>',
    'Transfer': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 9h14l-3.5-3.5"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M19 15H5l3.5 3.5"/></svg>',
    'Trading': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M6.5 6.5v11.5"/><rect class="p-f" fill="#ffffff" x="4.8" y="10.2" width="3.4" height="5.3" rx="0.9"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M12 5v14"/><rect class="p-f" fill="#ffffff" x="10.3" y="8.2" width="3.4" height="6.8" rx="0.9"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" d="M17.5 3.8v13.2"/><rect class="p-f" fill="#ffffff" x="15.8" y="6.8" width="3.4" height="5.7" rx="0.9"/></svg>',
    'Hutang': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m11 17 2 2a1 1 0 1 0 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m21 3 1 11h-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 4h8"/></svg>',
    'Scan Struk': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M4 8V6a2 2 0 0 1 2-2h2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M16 4h2a2 2 0 0 1 2 2v2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M20 16v2a2 2 0 0 1-2 2h-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M8 20H6a2 2 0 0 1-2-2v-2"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M7 12h10"/></svg>',
    'Target': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle class="p-s" cx="12" cy="12" r="8.2" fill="none" stroke="#ffffff" stroke-width="2.8"/><circle class="p-f" cx="12" cy="12" r="3.4" fill="#ffffff"/></svg>',
    'Budget': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M11 3.2A8.8 8.8 0 1 0 20.8 13H11V3.2z"/></svg>',
    'Otomatis': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M17 2.5l3 3-3 3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M4 11V9.5a4 4 0 0 1 4-4h12"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M7 21.5l-3-3 3-3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M20 13v1.5a4 4 0 0 1-4 4H4"/></svg>',
    'Lainnya': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect class="p-f" fill="#ffffff" x="3.5" y="3.5" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="13.2" y="3.5" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="3.5" y="13.2" width="7.3" height="7.3" rx="2"/><rect class="p-f" fill="#ffffff" x="13.2" y="13.2" width="7.3" height="7.3" rx="2"/></svg>',
    'Jurnal': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M2 5.5A2.5 2.5 0 0 1 4.5 3H9a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4.5A2.5 2.5 0 0 0 2 19V5.5z"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 5.5A2.5 2.5 0 0 0 19.5 3H15a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5h5A2.5 2.5 0 0 1 22 19V5.5z"/></svg>',
    'Materi': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 10L12 5 2 10l10 5 10-5z"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M6 12.2v4.3c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-4.3"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" d="M22 10v5"/></svg>',
    'Kalkulator': '<svg viewBox="0 0 24 24" width="23" height="23" aria-hidden="true"><rect class="p-s" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linejoin="round" x="4.5" y="2.5" width="15" height="19" rx="2.5"/><rect class="p-s" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round" x="8" y="6" width="8" height="3.3" rx="0.7"/><circle class="p-f" fill="#ffffff" cx="8.6" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="12" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="15.4" cy="13" r="1"/><circle class="p-f" fill="#ffffff" cx="8.6" cy="16.9" r="1"/><circle class="p-f" fill="#ffffff" cx="12" cy="16.9" r="1"/><circle class="p-f" fill="#ffffff" cx="15.4" cy="16.9" r="1"/></svg>',
    'Simulasi': '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M4 17l5.5-5.5 3.5 3.5L20 8"/><path class="p-s" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M15 8h5v5"/></svg>',
    'Muslim': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M20.8 13.4A8.6 8.6 0 0 1 10.6 3.2a8.6 8.6 0 1 0 10.2 10.2z"/></svg>',
    'Donasi': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M12 20.6l-1.35-1.23C5.85 15.02 3 12.44 3 9.25 3 6.67 5.02 4.75 7.5 4.75c1.45 0 2.86.68 3.75 1.75L12 7.4l.75-.9A4.87 4.87 0 0 1 16.5 4.75C18.98 4.75 21 6.67 21 9.25c0 3.19-2.85 5.77-7.65 10.12L12 20.6z"/></svg>',
    'Profit': '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="p-f" fill="#ffffff" d="M11 2.4A9.6 9.6 0 0 0 11 21.6V2.4zm2 0v8.6h8.6A9.6 9.6 0 0 0 13 2.4zm0 10.6v8.6a9.6 9.6 0 0 0 8.6-8.6H13z"/></svg>'
  };

  const MENU_NAMES = Object.keys(MENU_ICONS);
  const ANCHOR_NAMES = [
    'Masuk', 'Keluar', 'Transfer', 'Hutang', 'Scan Struk',
    'Target', 'Budget', 'Otomatis', 'Lainnya', 'Jurnal',
    'Materi', 'Kalkulator', 'Simulasi'
  ];
  const DOT_MENUS = ['Trading', 'Scan Struk', 'Jurnal', 'Materi'];

  // --- 1. GLOBAL SMART NUMBER PARSER (Support 20.000.000, 140,000, 10.5, 10,5, 0,01) ---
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
    const inputs = document.querySelectorAll('input[type="number"], input[data-smart-num="1"]');
    inputs.forEach(inp => {
      if (inp.dataset.smartBound === '1') return;
      const ph = (inp.placeholder || '').toLowerCase();
      const id = (inp.id || '').toLowerCase();
      const name = (inp.name || '').toLowerCase();
      const skip = /pct|percent|persen|rr|trade|day|month|year|pin|otp|pass|tel|phone|wa/.test(`${id} ${name}`) || /%|pin|otp/.test(ph);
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

  // --- 2. GLOBAL BANK BCA TYPOGRAPHY (OPEN SANS) & UI STYLES ---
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
      body, button, input, select, textarea, h1, h2, h3, h4, h5, h6, p, a, label, li, td, th, div, span, .ms-card {
        font-family: 'Open Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        font-variant-numeric: tabular-nums lining-nums;
      }
      i, .fa, .fas, .far, .fab, .material-icons, .material-symbols-outlined {
        font-family: inherit;
      }
      input, select {
        font-size: 13px !important;
        font-weight: 600 !important;
        letter-spacing: 0.005em;
        text-overflow: ellipsis;
      }
      button {
        font-weight: 600;
        letter-spacing: 0.01em;
      }

      /* === MODAL PREMIUM GAYA MYBCA DARK EMERALD === */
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
        border-radius: 22px;
        color: #f8fafc; padding: 20px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.03) inset;
        font-size: 13px;
      }
      .ms-title {
        font-family: 'Open Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
        font-size: 19px; font-weight: 700; color: #f8fafc;
        letter-spacing: -0.01em;
      }
      .ms-sub {
        font-size: 12px; color: #94a89e; margin-top: 2px;
        font-weight: 500;
      }
      .ms-label {
        font-size: 11px; font-weight: 700; color: #94a89e;
        text-transform: uppercase; letter-spacing: 0.06em;
        margin-bottom: 6px;
      }
      .ms-tabs {
        display: flex; gap: 4px; margin: 14px 0;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.07);
        padding: 4px; border-radius: 12px;
      }
      .ms-tab {
        flex: 1; padding: 9px; border: none; border-radius: 9px; cursor: pointer;
        font-size: 12.5px; font-weight: 600;
        background: transparent; color: #94a89e; transition: all 0.2s ease;
      }
      .ms-tab.active {
        background: linear-gradient(155deg, #16b979, #0c9463);
        color: #ffffff;
        box-shadow: 0 2px 10px rgba(16, 185, 129, 0.30);
      }
      .ms-input {
        width: 100%; box-sizing: border-box; padding: 10px 12px;
        border-radius: 11px; border: 1px solid rgba(255, 255, 255, 0.12);
        background: #050a08; color: #f8fafc;
        font-size: 13.5px; font-weight: 600; outline: none;
        transition: border-color 0.2s ease;
      }
      .ms-input:focus { border-color: rgba(16, 185, 129, 0.7); }
      .ms-btn-primary {
        width: 100%; margin-top: 10px; padding: 12px; border-radius: 12px;
        border: none; background: linear-gradient(155deg, #16b979, #0c9463);
        color: #ffffff; font-size: 13.5px; font-weight: 700;
        cursor: pointer; transition: 0.2s;
      }
      .ms-btn-primary:hover { filter: brightness(1.06); }
      .ms-row {
        display: flex; align-items: center; justify-content: space-between;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.07);
        border-radius: 12px; padding: 12px 14px; margin-bottom: 8px;
        cursor: pointer; transition: 0.18s;
      }
      .ms-row.done {
        border-color: rgba(16, 185, 129, 0.55);
        background: rgba(16, 185, 129, 0.11);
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
        background: rgba(255, 255, 255, 0.04);
        color: #10b981; font-size: 16px; font-weight: 700; cursor: pointer;
      }
      .ms-cal-dow {
        display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px;
        text-align: center; font-size: 10px; font-weight: 700;
        text-transform: uppercase; letter-spacing: 0.05em;
        color: #7c9186; margin-bottom: 6px;
      }
      .ms-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
      .ms-cal-cell {
        position: relative; aspect-ratio: 1; border-radius: 9px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        font-size: 12px; font-weight: 600; cursor: pointer;
        background: rgba(255, 255, 255, 0.025);
        border: 1px solid rgba(255, 255, 255, 0.06);
        color: #94a89e; transition: 0.15s;
      }
      .ms-cal-cell.empty { background: transparent; border-color: transparent; cursor: default; }
      .ms-cal-cell.partial { background: rgba(250, 204, 21, 0.12); border-color: rgba(250, 204, 21, 0.42); color: #fde047; }
      .ms-cal-cell.full { background: #10b981; border-color: #10b981; color: #ffffff; }
      .ms-cal-cell.selected { box-shadow: 0 0 0 1.5px #ffffff inset; }
      .ms-cal-dot { position: absolute; top: 3px; right: 3px; width: 4.5px; height: 4.5px; border-radius: 50%; background: #f87171; }
      .ms-tasbih-btn {
        width: 150px; height: 150px; border-radius: 50%;
        border: 2.5px solid #16b979;
        background: radial-gradient(circle, #103226, #070e0b);
        color: #f8fafc; font-size: 40px; font-weight: 700; cursor: pointer;
        margin: 16px auto; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 0 32px rgba(16, 185, 129, 0.25); user-select: none;
      }
      .ms-tasbih-btn:active { transform: scale(0.95); }
      .dn-card {
        display: block; text-decoration: none;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 14px; padding: 14px; margin-bottom: 10px; transition: all 0.2s;
      }
      .dn-card:hover { border-color: rgba(16, 185, 129, 0.55); background: rgba(16, 185, 129, 0.06); }

      /* === 17 IKON MENU UTAMA — LINGKARAN HIJAU EMERALD + IKON PUTIH ALA REFERENSI === */
      .preneur-prio-grid {
        align-items: start !important;
        grid-auto-rows: auto !important;
        overflow: visible !important;
        row-gap: 14px !important;
      }
      .preneur-prio-tile {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        align-self: start !important;
        position: relative !important;
        top: 0 !important;
        left: 0 !important;
        margin: 0 !important;
        padding: 4px 2px 6px 2px !important;
        transform: none !important;
        overflow: visible !important;
        cursor: pointer !important;
        -webkit-tap-highlight-color: transparent;
      }
      .preneur-prio-tile-inner-reset {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        position: relative !important;
        overflow: visible !important;
        width: auto !important;
        height: auto !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      .preneur-prio-circle {
        background: linear-gradient(155deg, #19ba7b 0%, #0d9263 100%) !important;
        background-color: #10a96f !important;
        background-image: linear-gradient(155deg, #19ba7b 0%, #0d9263 100%) !important;
        border: none !important;
        border-radius: 50% !important;
        box-shadow: 0 5px 14px rgba(5, 150, 105, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.24) !important;
        width: clamp(48px, 13.2vw, 54px) !important;
        height: clamp(48px, 13.2vw, 54px) !important;
        min-width: clamp(48px, 13.2vw, 54px) !important;
        min-height: clamp(48px, 13.2vw, 54px) !important;
        max-width: 54px !important;
        max-height: 54px !important;
        margin: 0 auto !important;
        padding: 0 !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        flex-shrink: 0 !important;
        position: relative !important;
        overflow: visible !important;
        transition: transform 0.14s ease, filter 0.14s ease !important;
      }
      .preneur-prio-circle > svg {
        display: block !important;
        filter: none !important;
        opacity: 1 !important;
      }
      .preneur-prio-circle > svg .p-f {
        fill: #ffffff !important;
        stroke: none !important;
      }
      .preneur-prio-circle > svg .p-s {
        fill: none !important;
        stroke: #ffffff !important;
      }
      .preneur-prio-tile:active .preneur-prio-circle {
        transform: scale(0.92) !important;
        filter: brightness(1.06) !important;
      }
      .preneur-prio-dot {
        position: absolute !important;
        top: 1px !important;
        right: 1px !important;
        width: 9.5px !important;
        height: 9.5px !important;
        min-width: 9.5px !important;
        min-height: 9.5px !important;
        border-radius: 50% !important;
        background: #ef4444 !important;
        border: 1.5px solid #0b110d !important;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45) !important;
        z-index: 8 !important;
        pointer-events: none !important;
      }
      .preneur-prio-label {
        font-family: 'Open Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
        font-size: 11.5px !important;
        font-weight: 600 !important;
        color: #f8fafc !important;
        letter-spacing: 0.005em !important;
        margin-top: 7px !important;
        line-height: 1.25 !important;
        text-align: center !important;
        white-space: nowrap !important;
        overflow: visible !important;
      }
    `;
    document.head.appendChild(style);
  }

  // --- 3. SINKRONISASI KURS USD/IDR LIVE OTOMATIS + HITUNG ULANG RUPIAH & NET PNL ---
  function getSavedLiveRate() {
    const saved = Number(localStorage.getItem(LIVE_RATE_KEY) || 0);
    return saved >= 10000 && saved <= 35000 ? saved : 0;
  }

  function readRateFromBeranda() {
    const nodes = Array.from(document.querySelectorAll('div, span, p'))
      .filter(el => el.children.length === 0 && !el.closest('.fb-modal'));
    for (const el of nodes) {
      const txt = el.textContent || '';
      const m = txt.match(/Kurs\s*USD\/IDR\s*:?\s*Rp\s*(\d{2}[.,]\d{3})(?!\d)/i);
      if (m) {
        const val = parseSmartNumber(m[1], 'IDR');
        if (val >= 10000 && val <= 35000) return Math.round(val);
      }
    }
    return 0;
  }

  function getLiveRate() {
    return getSavedLiveRate() || readRateFromBeranda() || 16800;
  }

  function formatIdr(n) {
    return 'Rp ' + Math.round(n).toLocaleString('id-ID');
  }

  function formatUsd(n) {
    return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function hideManualSyncButton() {
    document.querySelectorAll('button').forEach(btn => {
      if (/sync\s*kurs/i.test(btn.textContent || '')) {
        btn.style.setProperty('display', 'none', 'important');
      }
    });
  }

  function findTradingSuiteModal() {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, div, span'))
      .filter(el => el.children.length === 0 && /Preneur Trading Suite/i.test(el.textContent || ''));
    for (const h of headings) {
      let cur = h.parentElement;
      for (let i = 0; i < 6 && cur && cur !== document.body; i++) {
        if (/Jurnal/i.test(cur.textContent || '') && /Kalkulator/i.test(cur.textContent || '')) {
          return cur;
        }
        cur = cur.parentElement;
      }
    }
    return null;
  }

  function recalcTradingSuiteMath(rate) {
    const suite = findTradingSuiteModal();
    if (!suite || !rate || rate < 10000) return;

    const rateStr = rate.toLocaleString('id-ID');

    // A. Pembagi Profit Otomatis di tab Kalkulator: "$60.00 (Rp ...)"
    const walker = document.createTreeWalker(suite, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const tag = node.parentElement ? node.parentElement.tagName : '';
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'INPUT' || tag === 'TEXTAREA') continue;
      const val = node.nodeValue || '';
      if (!val.includes('Rp')) continue;

      if (/\$\d[\d.,]*\s*\(Rp\s*[\d.,]+\)/.test(val)) {
        const updated = val.replace(/(\$(\d[\d.,]*)\s*\(Rp\s*)([\d.,]+)(\))/g, (full, p1, usdRaw, idrRaw, p4) => {
          const usd = parseSmartNumber(usdRaw, 'USD');
          const oldIdr = parseSmartNumber(idrRaw, 'IDR');
          if (!usd || !oldIdr) return full;
          const ratio = oldIdr / usd;
          if (ratio < 12000 || ratio > 26000) return full;
          return `${p1}${Math.round(usd * rate).toLocaleString('id-ID')}${p4}`;
        });
        if (updated !== val) node.nodeValue = updated;
      }
    }

    // B. Kalkulator: "Risiko: $20.00" + "Setara Rupiah: Rp ... (Kurs ...)"
    suite.querySelectorAll('div, section').forEach(box => {
      const txt = box.textContent || '';
      if (!/Risiko:\s*\$/i.test(txt) || !/Setara Rupiah:\s*Rp/i.test(txt)) return;
      if (box.querySelectorAll('div, section').length > 6) return;
      const riskMatch = txt.match(/Risiko:\s*\$(\d[\d.,]*)/i);
      if (!riskMatch) return;
      const riskUsd = parseSmartNumber(riskMatch[1], 'USD');
      if (!riskUsd) return;
      const expectedIdrStr = Math.round(riskUsd * rate).toLocaleString('id-ID');

      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        const v = n.nodeValue || '';
        if (/Setara Rupiah:\s*Rp\s*[\d.,]+/i.test(v)) {
          const up = v
            .replace(/(Setara Rupiah:\s*Rp\s*)[\d.,]+/i, `$1${expectedIdrStr}`)
            .replace(/(\(\s*Kurs\s+)[\d.,]+(\s*\))/i, `$1${rateStr}$2`);
          if (up !== v) n.nodeValue = up;
        }
      }
    });

    // C. Baris Jurnal & kartu NET PNL (memperbaiki salah hitung NET PNL +Rp 266.491)
    suite.querySelectorAll('div').forEach(card => {
      if (card.children.length < 2 || card.children.length > 6) return;
      const leafEls = Array.from(card.querySelectorAll('div, span, p, strong'))
        .filter(el => el.children.length === 0);
      if (leafEls.length < 2 || leafEls.length > 8) return;

      const usdLeaf = leafEls.find(el => /^[+-]?\s*\d[\d.,]*\s*USD$/i.test((el.textContent || '').trim()));
      const rpLeaf = leafEls.find(el => /^[+-]?\s*Rp\s*[\d.,]+$/i.test((el.textContent || '').trim()));
      if (!usdLeaf || !rpLeaf) return;

      const usdMatch = usdLeaf.textContent.trim().match(/^([+-]?)\s*(\d[\d.,]*)\s*USD$/i);
      const rpMatch = rpLeaf.textContent.trim().match(/^([+-]?)\s*Rp\s*([\d.,]+)$/i);
      if (!usdMatch || !rpMatch) return;

      const usdVal = parseSmartNumber(usdMatch[2], 'USD');
      const oldIdr = parseSmartNumber(rpMatch[2], 'IDR');
      if (usdVal === 0 && oldIdr === 0) return;

      const isNetPnlCard = /NET\s*PNL/i.test(card.textContent || '');
      if (!isNetPnlCard) {
        if (!usdVal || !oldIdr) return;
        const ratio = oldIdr / usdVal;
        if (ratio < 12000 || ratio > 26000) return;
      }

      const sign = usdMatch[1] || rpMatch[1] || '';
      const nextText = `${sign}Rp ${Math.round(usdVal * rate).toLocaleString('id-ID')}`;
      if (rpLeaf.textContent.trim() !== nextText) {
        rpLeaf.textContent = nextText;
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
      const parentEl = node.parentElement;
      const parentTag = parentEl ? parentEl.tagName : '';
      if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'TEXTAREA' || parentTag === 'INPUT') {
        continue;
      }
      const val = node.nodeValue || '';
      let updated = val;

      // Hanya ganti angka tepat setelah kata "Kurs" agar nominal Rp lain tidak tertimpa
      if (/\bKurs\b/i.test(val)) {
        updated = updated.replace(
          /(\bKurs\b[\s\w\/():=-]{0,28}?)(Rp\s*)?(\d{2}[.,]\d{3})(?!\d)/gi,
          (m, prefix, rpPart) => `${prefix}${rpPart ? 'Rp ' : ''}${rateStr}`
        );
      }

      if (/1\s*USD\s*=\s*Rp/i.test(updated)) {
        updated = updated.replace(
          /(1\s*USD\s*=\s*Rp\s*)(\d{2}[.,]\d{3})(?!\d)/gi,
          `$1${rateStr}`
        );
      }

      // Tangani jika label "Kurs" dan "Rp 18.499" terpisah ke 2 span bersebelahan
      if (updated === val && /^Rp\s*\d{2}[.,]\d{3}$/i.test(val.trim()) && parentEl && parentEl.parentElement) {
        const sibParent = parentEl.parentElement;
        if (sibParent.children.length <= 3 && /\bKurs\b/i.test(sibParent.textContent || '')) {
          updated = formatted;
        }
      }

      if (updated !== val) node.nodeValue = updated;
    }

    // Input field kurs jika ada dan tidak sedang difokus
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

    recalcTradingSuiteMath(rate);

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
    const initial = getSavedLiveRate() || readRateFromBeranda();
    if (initial) applyRateToDOM(initial);

    for (const url of LIVE_RATE_URLS) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const rate = Math.round(data?.rates?.IDR || 0);
        if (rate >= 10000 && rate <= 35000) {
          localStorage.setItem(LIVE_RATE_KEY, String(rate));
          applyRateToDOM(rate);
          if (typeof window.__preneurRecalcSim === 'function') window.__preneurRecalcSim();
          if (typeof window.__preneurRecalcProfit === 'function') window.__preneurRecalcProfit();
          return;
        }
      } catch {}
    }

    const berandaRate = readRateFromBeranda();
    if (berandaRate) {
      localStorage.setItem(LIVE_RATE_KEY, String(berandaRate));
      applyRateToDOM(berandaRate);
    }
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
            <button id="ms-city-save" type="button" style="padding:10px 14px;border-radius:10px;border:none;background:linear-gradient(155deg,#16b979,#0c9463);color:#ffffff;font-size:12px;font-weight:700;cursor:pointer;">Set</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:6px;">
            <span id="ms-selected-label" style="color:#f8fafc;font-weight:700;">-</span>
            <span id="ms-streak-text" style="color:#16b979;font-weight:700;">Streak: 0 hari</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;margin-bottom:5px;">
            <span id="ms-progress-text">0/5 selesai</span>
            <span id="ms-special-badge" style="color:#f87171;font-weight:600;"></span>
          </div>
          <div style="width:100%;height:7px;background:#112218;border-radius:99px;overflow:hidden;margin-bottom:12px;">
            <div id="ms-progress-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#16b979,#0c9463);transition:width 0.25s;"></div>
          </div>
          <div id="ms-prayer-list"></div>
          <button id="ms-save-btn" type="button" class="ms-btn-primary">Simpan Sholat</button>

          <div class="ms-cal-wrap">
            <div class="ms-cal-head">
              <button id="ms-cal-prev" type="button" class="ms-nav-btn">&lsaquo;</button>
              <div style="text-align:center;">
                <div id="ms-cal-title" style="font-size:14px;font-weight:700;color:#f8fafc;">-</div>
                <div id="ms-month-summary" style="font-size:11px;color:#16b979;font-weight:600;">0 hari full bulan ini</div>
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
      btn.textContent = 'Tersimpan ✓';
      setTimeout(() => { btn.textContent = 'Simpan Sholat'; }, 1500);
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
          <div style="font-size:13px;font-weight:700;color:#16b979;">${item.title}</div>
          <span style="font-size:10px;color:#16b979;background:rgba(16,185,129,0.12);padding:2px 8px;border-radius:99px;white-space:nowrap;font-weight:600;">${item.source}</span>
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
      cell.innerHTML = `${special ? '<span class="ms-cal-dot"></span>' : ''}<span>${d}</span><span style="font-size:9px;opacity:0.88;">${done}/5</span>`;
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
      const rawTime = latestTimings[p.key] ? String(latestTimings[p.key]).split(' ')[0] : '--:--';
      const row = document.createElement('div');
      row.className = `ms-row${done ? ' done' : ''}`;
      row.innerHTML = `<div><div style="font-size:14px;font-weight:700;color:${done ? '#16b979' : '#f8fafc'};">${p.label}</div><div style="font-size:12px;color:#94a3b8;">${rawTime} WIB</div></div><div class="ms-check">${done ? '✓' : ''}</div>`;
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
              <span style="font-size:14px;font-weight:700;color:#f8fafc;">${item.name}</span>
              <span style="font-size:11px;font-weight:700;color:#16b979;background:rgba(16,185,129,0.14);padding:3px 8px;border-radius:99px;">Buka ↗</span>
            </div>
            <div style="font-size:12px;font-weight:600;color:#16b979;margin-bottom:3px;">${item.tag}</div>
            <div style="font-size:12px;color:#94a3b8;line-height:1.4;">${item.desc}</div>
          </a>
        `).join('')}
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('dn-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  }

  // --- 7. PEMBAGI PROFIT PINTAR (TANPA KEHILANGAN FOKUS SAAT MENGETIK %) ---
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
          <input id="ps-amount" type="text" inputmode="decimal" data-smart-num="1" class="ms-input" placeholder="Masukkan nominal" style="color:#16b979;font-size:16px !important;">
          <div id="ps-converted-preview" style="font-size:12px;color:#94a3b8;margin-top:5px;">Setara: $0.00 • Rp 0</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span class="ms-label" style="margin:0;">Alokasi ke 3 Dompet</span>
          <span id="ps-pct-total" style="font-size:12px;font-weight:700;color:#16b979;">Total: 100%</span>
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
    let splitRows = [];

    function updateCurrButtons() { modal.querySelectorAll('.ps-curr').forEach(b => b.classList.toggle('active', b.dataset.curr === cfg.currency)); }

    function buildSplitRowsOnce() {
      splitsContainer.innerHTML = '';
      splitRows = cfg.splits.map((sp, idx) => {
        const row = document.createElement('div');
        row.style.cssText = 'background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:10px 12px;margin-bottom:8px;';
        row.innerHTML = `
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
            <select data-idx="${idx}" class="ps-wallet-select ms-input" style="flex:1;padding:7px 10px;">
              ${DEFAULT_WALLETS.map(w => `<option value="${w}" ${sp.wallet === w ? 'selected' : ''}>${w}</option>`).join('')}
            </select>
            <div style="display:flex;align-items:center;gap:4px;">
              <input data-idx="${idx}" class="ps-pct-input ms-input" type="text" inputmode="numeric" value="${sp.pct}" style="width:58px;padding:7px 6px;color:#16b979;text-align:center;">
              <span style="font-size:12px;color:#94a3b8;font-weight:700;">%</span>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;">
            <span class="ps-part-usd" style="color:#16b979;font-weight:700;">$0.00</span>
            <span class="ps-part-idr" style="color:#f8fafc;font-weight:600;">Rp 0</span>
          </div>
        `;
        row.querySelector('.ps-wallet-select').onchange = (e) => {
          cfg.splits[idx].wallet = e.target.value;
          saveProfitConfig(cfg);
        };
        row.querySelector('.ps-pct-input').oninput = (e) => {
          const num = Math.max(0, Math.min(100, parseSmartNumber(e.target.value, 'IDR') || 0));
          cfg.splits[idx].pct = num;
          saveProfitConfig(cfg);
          updateSplitAmounts();
        };
        splitsContainer.appendChild(row);
        return {
          usdEl: row.querySelector('.ps-part-usd'),
          idrEl: row.querySelector('.ps-part-idr')
        };
      });
    }

    function updateSplitAmounts() {
      const rate = getLiveRate();
      rateInfo.textContent = `Kurs Live USD/IDR: ${formatIdr(rate)}`;
      const rawNum = parseSmartNumber(amountInput.value, cfg.currency);
      const { idr, usd } = convertToIdrAndUsd(rawNum, cfg.currency, rate);
      previewEl.textContent = `Setara: ${formatUsd(usd)} • ${formatIdr(idr)}`;
      let totalPct = 0;
      cfg.splits.forEach((sp, idx) => {
        const pct = Number(sp.pct) || 0;
        totalPct += pct;
        if (splitRows[idx]) {
          splitRows[idx].usdEl.textContent = formatUsd((usd * pct) / 100);
          splitRows[idx].idrEl.textContent = formatIdr((idr * pct) / 100);
        }
      });
      pctTotalEl.textContent = totalPct === 100 ? 'Total: 100%' : `Total: ${totalPct}% (sebaiknya 100%)`;
      pctTotalEl.style.color = totalPct === 100 ? '#16b979' : '#f87171';
    }
    window.__preneurRecalcProfit = updateSplitAmounts;

    function renderHistory() {
      const list = loadProfitHistory();
      document.getElementById('ps-history-count').textContent = `${list.length} catatan`;
      const listEl = document.getElementById('ps-history-list');
      if (!list.length) { listEl.innerHTML = `<div style="font-size:12px;color:#64748b;text-align:center;padding:12px 0;">Belum ada riwayat pembagian profit tersimpan.</div>`; return; }
      listEl.innerHTML = list.map((item, idx) => `
        <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:11px;padding:10px 12px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span style="font-size:13px;font-weight:700;color:#16b979;">+${Number(item.rawAmount).toLocaleString('id-ID')} ${item.currency}</span>
            <button data-del="${idx}" class="ps-del-btn" type="button" style="background:none;border:none;color:#f87171;font-size:11px;font-weight:700;cursor:pointer;">Hapus</button>
          </div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:5px;">${item.dateStr} • Kurs ${formatIdr(item.rate)}</div>
          ${item.splits.map(s => `<div style="display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;"><span>${s.wallet} (${s.pct}%)</span><span style="color:#16b979;font-weight:600;">${formatIdr(s.idr)}</span></div>`).join('')}
        </div>
      `).join('');
      listEl.querySelectorAll('.ps-del-btn').forEach(btn => btn.onclick = () => { const f = loadProfitHistory(); f.splice(Number(btn.dataset.del), 1); saveProfitHistory(f); renderHistory(); });
    }
    document.getElementById('ps-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    modal.querySelectorAll('.ps-curr').forEach(btn => btn.onclick = () => { cfg.currency = btn.dataset.curr; saveProfitConfig(cfg); updateCurrButtons(); updateSplitAmounts(); });
    amountInput.oninput = updateSplitAmounts;
    saveBtn.onclick = () => {
      const raw = parseSmartNumber(amountInput.value, cfg.currency);
      if (!raw || raw <= 0) { amountInput.focus(); return; }
      const rate = getLiveRate();
      const { idr, usd } = convertToIdrAndUsd(raw, cfg.currency, rate);
      const hist = loadProfitHistory();
      hist.unshift({ dateStr: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }), rawAmount: raw, currency: cfg.currency, rate, idr, usd, splits: cfg.splits.map(s => ({ wallet: s.wallet, pct: Number(s.pct) || 0, idr: (idr * (Number(s.pct) || 0)) / 100, usd: (usd * (Number(s.pct) || 0)) / 100 })) });
      saveProfitHistory(hist);
      renderHistory();
      saveBtn.textContent = 'Tersimpan ✓';
      setTimeout(() => { saveBtn.textContent = 'Simpan Pembagian Profit'; }, 1500);
    };
    updateCurrButtons();
    buildSplitRowsOnce();
    updateSplitAmounts();
    renderHistory();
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
          <div><div class="ms-label">Lot Size</div><input id="sp-lot" type="text" inputmode="decimal" class="ms-input" value="0.01" style="color:#16b979;"></div>
          <div><div class="ms-label">Harga Entry</div><input id="sp-entry" type="text" inputmode="decimal" class="ms-input" value="2650"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
          <div><div class="ms-label" style="color:#f87171;">Stop Loss (SL)</div><input id="sp-sl" type="text" inputmode="decimal" class="ms-input" value="2645" style="color:#fca5a5;border-color:rgba(248,113,113,0.4);"></div>
          <div><div class="ms-label" style="color:#16b979;">Take Profit (TP)</div><input id="sp-tp" type="text" inputmode="decimal" class="ms-input" value="2660" style="color:#16b979;border-color:rgba(16,185,129,0.45);"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
          <div style="background:rgba(248,113,113,0.08);border:1px solid rgba(248,113,113,0.35);border-radius:12px;padding:12px;">
            <div style="font-size:11px;font-weight:700;color:#fca5a5;margin-bottom:4px;">JIKA KENA SL</div>
            <div id="sp-sl-usd" style="font-size:18px;font-weight:700;color:#f87171;">-$5.00</div>
            <div id="sp-sl-idr" style="font-size:12px;color:#cbd5e1;margin-top:2px;">-Rp 84.000</div>
            <div id="sp-sl-pips" style="font-size:11px;color:#94a3b8;margin-top:4px;">50.0 pips</div>
          </div>
          <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.4);border-radius:12px;padding:12px;">
            <div style="font-size:11px;font-weight:700;color:#6ee7b7;margin-bottom:4px;">JIKA KENA TP</div>
            <div id="sp-tp-usd" style="font-size:18px;font-weight:700;color:#16b979;">+$10.00</div>
            <div id="sp-tp-idr" style="font-size:12px;color:#cbd5e1;margin-top:2px;">+Rp 168.000</div>
            <div id="sp-tp-pips" style="font-size:11px;color:#94a3b8;margin-top:4px;">100.0 pips</div>
          </div>
        </div>
        <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:13px;color:#94a3b8;font-weight:600;">Risk : Reward (RR)</span>
          <span id="sp-rr" style="font-size:15px;font-weight:700;color:#16b979;">1 : 2.00</span>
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
    window.__preneurRecalcSim = calc;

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

  // --- 9. OPENERS ---
  window.openMuslimModal = () => { injectMuslimModal(); document.getElementById('muslim-modal').classList.add('open'); renderPrayers(); fetchPrayerTimes(); };
  window.openDonasiModal = () => { injectDonasiModal(); document.getElementById('donasi-modal').classList.add('open'); };
  window.openProfitSplitterModal = () => {
    injectProfitSplitterModal();
    document.getElementById('profit-splitter-modal').classList.add('open');
    if (typeof window.__preneurRecalcProfit === 'function') window.__preneurRecalcProfit();
    syncLiveUsdIdr();
  };
  window.openSimulasiPosisiModal = () => {
    injectSimulasiPosisiModal();
    document.getElementById('sim-posisi-modal').classList.add('open');
    if (typeof window.__preneurRecalcSim === 'function') window.__preneurRecalcSim();
    syncLiveUsdIdr();
  };

  // --- 10. DETEKTOR GRID MENU UTAMA ANTI-GAGAL + UPGRADE 17 IKON LINGKARAN EMERALD PUTIH ---
  function isSmallRedDot(el) {
    if (!el || el.children.length > 0) return false;
    if ((el.textContent || '').trim() !== '') return false;
    const tag = el.tagName.toLowerCase();
    if (tag === 'svg' || tag === 'i' || tag === 'img') return false;
    const cs = getComputedStyle(el);
    const bg = (cs.backgroundColor || '').toLowerCase();
    const isRed = /rgb\((2[0-5]\d|1[89]\d),\s*([0-9]|[1-9]\d),\s*([0-9]|[1-9]\d)\)/.test(bg);
    const rect = el.getBoundingClientRect();
    const small = (rect.width > 0 && rect.width <= 16 && rect.height <= 16) ||
      (parseFloat(cs.width) > 0 && parseFloat(cs.width) <= 16);
    return isRed && small;
  }

  function findMenuGridAndTiles() {
    const candidates = Array.from(document.querySelectorAll('button, a, div, span, p, li'))
      .filter(el => el.children.length === 0 && !el.closest('.fb-modal') && ANCHOR_NAMES.includes((el.textContent || '').trim()));

    const containerScores = new Map();
    candidates.forEach(lbl => {
      const txt = (lbl.textContent || '').trim();
      let cur = lbl.parentElement;
      for (let depth = 0; depth < 5 && cur && cur !== document.body; depth++) {
        if (cur.children.length >= 4 && cur.children.length <= 28) {
          if (!containerScores.has(cur)) containerScores.set(cur, new Set());
          containerScores.get(cur).add(txt);
        }
        cur = cur.parentElement;
      }
    });

    let bestGrid = null;
    let bestScore = 0;
    let bestChildCount = Infinity;

    containerScores.forEach((foundSet, el) => {
      if (foundSet.size < 4) return;
      const rect = el.getBoundingClientRect();
      const visibleBonus = rect.width > 0 && rect.height > 0 ? 5 : 0;
      const score = foundSet.size * 10 + visibleBonus;
      if (score > bestScore || (score === bestScore && el.children.length < bestChildCount)) {
        bestScore = score;
        bestGrid = el;
        bestChildCount = el.children.length;
      }
    });

    if (!bestGrid) return { menuGrid: null, tilesByName: {} };

    const tilesByName = {};
    Array.from(bestGrid.children).forEach(child => {
      const leaf = Array.from(child.querySelectorAll('span, div, p, strong, label'))
        .concat([child])
        .find(el => el.children.length === 0 && MENU_NAMES.includes((el.textContent || '').trim()));
      if (leaf) {
        tilesByName[(leaf.textContent || '').trim()] = { tile: child, labelEl: leaf };
      }
    });

    return { menuGrid: bestGrid, tilesByName };
  }

  function applyIconToTile(tile, labelEl, name) {
    if (!tile || !labelEl || !MENU_ICONS[name]) return;

    tile.classList.add('preneur-prio-tile');
    labelEl.classList.add('preneur-prio-label');

    const existingIcon = tile.querySelector('svg, i');
    let iconBox = null;

    if (existingIcon) {
      let p = existingIcon.parentElement;
      while (p && p !== tile && p.tagName !== 'DIV' && p.tagName !== 'SPAN') {
        p = p.parentElement;
      }
      if (p && p !== tile) {
        iconBox = p;
      } else {
        iconBox = document.createElement('span');
        existingIcon.parentElement.insertBefore(iconBox, existingIcon);
        iconBox.appendChild(existingIcon);
      }
    } else {
      iconBox = tile.querySelector('.preneur-prio-circle');
    }

    if (!iconBox) return;

    let mid = iconBox.parentElement;
    while (mid && mid !== tile) {
      mid.classList.add('preneur-prio-tile-inner-reset');
      mid = mid.parentElement;
    }

    iconBox.classList.add('preneur-prio-circle');

    const shouldHaveDot = DOT_MENUS.includes(name);
    tile.querySelectorAll('span, div').forEach(el => {
      if (el === iconBox || el === labelEl) return;
      if (isSmallRedDot(el)) {
        if (shouldHaveDot) {
          el.classList.add('preneur-prio-dot');
          if (el.parentElement !== iconBox) iconBox.appendChild(el);
        } else {
          el.remove();
        }
      }
    });

    if (tile.dataset.bcaIconDone !== name) {
      tile.dataset.bcaIconDone = name;
      iconBox.querySelectorAll('svg, i').forEach(old => old.remove());
      const holder = document.createElement('span');
      holder.innerHTML = MENU_ICONS[name];
      const newSvg = holder.firstElementChild;
      if (newSvg) iconBox.insertBefore(newSvg, iconBox.firstChild);
    }
  }

  function cloneMenuTile(menuGrid, simTile, id, labelText, onClickFn) {
    const existing = document.getElementById(id);
    if (existing && existing.parentElement === menuGrid) return existing;
    if (existing) existing.remove();

    const clone = simTile.cloneNode(true);
    clone.id = id;
    clone.removeAttribute('onclick');
    clone.removeAttribute('data-sp-bound');
    clone.removeAttribute('data-bca-icon-done');

    clone.querySelectorAll('.preneur-prio-dot').forEach(d => d.remove());
    clone.querySelectorAll('span, div').forEach(el => { if (isSmallRedDot(el)) el.remove(); });

    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if ((node.nodeValue || '').trim() === 'Simulasi') {
        node.nodeValue = labelText;
      }
    }

    clone.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClickFn();
    });

    menuGrid.appendChild(clone);
    return clone;
  }

  function syncMenuGrid() {
    const { menuGrid, tilesByName } = findMenuGridAndTiles();
    if (!menuGrid) return;

    menuGrid.classList.add('preneur-prio-grid');

    const simEntry = tilesByName['Simulasi'];
    if (simEntry && simEntry.tile) {
      const simTile = simEntry.tile;

      cloneMenuTile(menuGrid, simTile, 'btn-menu-muslim', 'Muslim', window.openMuslimModal);
      cloneMenuTile(menuGrid, simTile, 'btn-menu-donasi', 'Donasi', window.openDonasiModal);
      cloneMenuTile(menuGrid, simTile, 'btn-menu-profit', 'Profit', window.openProfitSplitterModal);

      if (simTile.dataset.spBound !== '1') {
        simTile.dataset.spBound = '1';
        simTile.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          window.openSimulasiPosisiModal();
        }, true);
      }
    }

    const refreshed = findMenuGridAndTiles();
    Object.keys(refreshed.tilesByName).forEach(name => {
      const entry = refreshed.tilesByName[name];
      applyIconToTile(entry.tile, entry.labelEl, name);
    });
  }

  // --- 11. BOOTSTRAP UTAMA (DENGAN LOCK ANTI-LOOP + DEBOUNCE) ---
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

      const activeRate = getSavedLiveRate() || readRateFromBeranda();
      if (activeRate) applyRateToDOM(activeRate);
    } catch (err) {
      console.error('[Preneur fitur-baru v6.1]', err);
    } finally {
      isPatching = false;
    }
  }

  injectStyles();
  bootstrapAll();
  syncLiveUsdIdr();
  setInterval(syncLiveUsdIdr, 60 * 1000);
  setInterval(bootstrapAll, 1000);

  let moTimer = null;
  const observer = new MutationObserver(() => {
    if (isPatching) return;
    clearTimeout(moTimer);
    moTimer = setTimeout(bootstrapAll, 50);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
