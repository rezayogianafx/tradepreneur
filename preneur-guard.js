(function () {
  const BACKUP_KEY = 'preneur_auto_backup_data';
  const BACKUP_META_KEY = 'preneur_auto_backup_meta';
  const BYPASS_KEY = 'pg_admin_bypass';

  let lastError = null;
  let maintRoot = null;
  let errorPill = null;
  let recoveryModal = null;

  function onBodyReady(fn) {
    if (document.body) fn();
    else document.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  function injectStyles() {
    if (document.getElementById('pg-styles')) return;
    const style = document.createElement('style');
    style.id = 'pg-styles';
    style.textContent = `
      .pg-overlay {
        position: fixed; inset: 0; z-index: 2147483640;
        display: flex; align-items: center; justify-content: center;
        padding: 20px; box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        background:
          radial-gradient(circle at 20% 20%, rgba(37, 99, 235, 0.28), transparent 45%),
          radial-gradient(circle at 80% 80%, rgba(245, 158, 11, 0.16), transparent 42%),
          #060a14;
        color: #f8fafc;
      }
      .pg-card {
        width: 100%; max-width: 420px;
        background: rgba(15, 23, 42, 0.82);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-radius: 26px;
        padding: 28px 24px;
        box-sizing: border-box;
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.55);
        text-align: center;
        animation: pgFadeUp 0.35s ease;
      }
      @keyframes pgFadeUp {
        from { opacity: 0; transform: translateY(12px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .pg-icon-wrap {
        width: 66px; height: 66px; margin: 0 auto 18px;
        border-radius: 20px;
        display: flex; align-items: center; justify-content: center;
        background: linear-gradient(145deg, rgba(37, 99, 235, 0.28), rgba(245, 158, 11, 0.18));
        border: 1px solid rgba(96, 165, 250, 0.35);
      }
      .pg-spin {
        animation: pgSpin 8s linear infinite;
        transform-origin: center;
      }
      @keyframes pgSpin {
        to { transform: rotate(360deg); }
      }
      .pg-badge {
        display: inline-flex; align-items: center; gap: 7px;
        padding: 5px 12px; border-radius: 999px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(251, 191, 36, 0.32);
        color: #fcd34d; font-size: 11px; font-weight: 700;
        letter-spacing: 0.04em; text-transform: uppercase;
        margin-bottom: 14px;
      }
      .pg-dot {
        width: 7px; height: 7px; border-radius: 999px; background: #fbbf24;
        box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.7);
        animation: pgPulse 1.8s infinite;
      }
      @keyframes pgPulse {
        0% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.65); }
        70% { box-shadow: 0 0 0 8px rgba(251, 191, 36, 0); }
        100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
      }
      .pg-title {
        margin: 0 0 10px; font-size: 22px; font-weight: 800;
        line-height: 1.25; letter-spacing: -0.02em; color: #ffffff;
      }
      .pg-desc {
        margin: 0 0 18px; font-size: 13.5px; line-height: 1.6; color: #cbd5e1;
      }
      .pg-bar {
        width: 100%; height: 6px; border-radius: 999px;
        background: rgba(148, 163, 184, 0.18);
        overflow: hidden; margin-bottom: 14px; position: relative;
      }
      .pg-bar::after {
        content: ""; position: absolute; inset: 0 auto 0 -45%;
        width: 45%; border-radius: 999px;
        background: linear-gradient(90deg, #3b82f6, #f59e0b);
        animation: pgSlide 1.7s ease-in-out infinite;
      }
      @keyframes pgSlide {
        0% { left: -45%; }
        100% { left: 100%; }
      }
      .pg-meta {
        display: flex; align-items: center; justify-content: center;
        flex-wrap: wrap; gap: 8px; margin-bottom: 20px;
      }
      .pg-chip {
        font-size: 11px; font-weight: 600; color: #94a3b8;
        background: rgba(148, 163, 184, 0.1);
        border: 1px solid rgba(148, 163, 184, 0.16);
        padding: 4px 10px; border-radius: 999px;
      }
      .pg-actions {
        display: flex; flex-direction: column; gap: 10px;
      }
      .pg-btn {
        width: 100%; border: 0; border-radius: 14px;
        padding: 12px 16px; font-size: 13px; font-weight: 700;
        cursor: pointer; text-decoration: none; box-sizing: border-box;
        transition: transform 0.12s ease, opacity 0.15s ease;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .pg-btn:active { transform: scale(0.98); }
      .pg-btn-primary {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: #ffffff;
        box-shadow: 0 10px 24px rgba(37, 99, 235, 0.35);
      }
      .pg-btn-secondary {
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.22);
      }
      .pg-btn-danger {
        background: rgba(225, 29, 72, 0.18);
        color: #fda4af;
        border: 1px solid rgba(244, 63, 94, 0.35);
      }
      .pg-note {
        margin-top: 12px; font-size: 11px; color: #94a3b8; min-height: 16px;
      }
      .pg-code {
        text-align: left; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px; line-height: 1.5; color: #fca5a5;
        background: rgba(2, 6, 23, 0.85);
        border: 1px solid rgba(248, 113, 113, 0.28);
        border-radius: 12px; padding: 12px; margin: 12px 0 16px;
        word-break: break-word; max-height: 140px; overflow-y: auto;
      }
      .pg-top-pill {
        position: fixed; top: 12px; left: 12px; z-index: 2147483630;
        display: inline-flex; align-items: center; gap: 6px;
        padding: 7px 12px; border-radius: 999px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 11px; font-weight: 700; cursor: pointer;
        border: 1px solid rgba(248, 113, 113, 0.45);
        background: rgba(15, 23, 42, 0.94); color: #fecaca;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      }
      .pg-top-pill.pg-admin {
        border-color: rgba(251, 191, 36, 0.45); color: #fde68a;
      }
      .pg-restore-bar {
        position: fixed; top: 12px; left: 12px; right: 12px; z-index: 2147483635;
        max-width: 440px; margin: 0 auto;
        background: rgba(15, 23, 42, 0.96); color: #f8fafc;
        border: 1px solid rgba(251, 191, 36, 0.45);
        border-radius: 16px; padding: 12px 14px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .pg-restore-bar p { margin: 0; font-size: 12px; line-height: 1.4; color: #e2e8f0; }
      .pg-mini-btn {
        border: 0; border-radius: 10px; padding: 7px 11px; font-size: 11px;
        font-weight: 700; cursor: pointer; white-space: nowrap;
      }
    `;
    document.head.appendChild(style);
  }

  function safeParse(str, fallback) {
    try { return JSON.parse(str); } catch (e) { return fallback; }
  }

  function readAllUserData() {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k === BACKUP_KEY || k === BACKUP_META_KEY) continue;
        out[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return out;
  }

  function calcSize(obj) {
    return Object.keys(obj).reduce((sum, k) => sum + k.length + String(obj[k] || '').length, 0);
  }

  function runBackupGuard() {
    try {
      const curr = readAllUserData();
      const currSize = calcSize(curr);
      const prev = safeParse(localStorage.getItem(BACKUP_KEY) || 'null', null);
      const prevSize = prev && typeof prev === 'object' ? calcSize(prev) : 0;

      if (prevSize >= 80 && currSize < prevSize * 0.2) {
        onBodyReady(() => showRestoreBar(prev));
        return;
      }
      if (currSize > 0) {
        localStorage.setItem(BACKUP_KEY, JSON.stringify(curr));
        localStorage.setItem(BACKUP_META_KEY, JSON.stringify({
          updatedAt: new Date().toISOString(),
          keys: Object.keys(curr).length,
          size: currSize
        }));
      }
    } catch (e) {}
  }

  function showRestoreBar(backupObj) {
    if (document.getElementById('pg-restore-bar')) return;
    injectStyles();
    const bar = document.createElement('div');
    bar.id = 'pg-restore-bar';
    bar.className = 'pg-restore-bar';

    const text = document.createElement('p');
    text.textContent = 'Data sebelumnya terdeteksi berkurang drastis. Mau dipulihkan dari cadangan otomatis?';

    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.gap = '6px';

    const btnRestore = document.createElement('button');
    btnRestore.className = 'pg-mini-btn';
    btnRestore.style.background = '#f59e0b';
    btnRestore.style.color = '#0f172a';
    btnRestore.textContent = 'Pulihkan';
    btnRestore.onclick = function () {
      window.preneurRestoreBackup(backupObj);
    };

    const btnDismiss = document.createElement('button');
    btnDismiss.className = 'pg-mini-btn';
    btnDismiss.style.background = 'rgba(255,255,255,0.12)';
    btnDismiss.style.color = '#e2e8f0';
    btnDismiss.textContent = 'Tutup';
    btnDismiss.onclick = function () {
      bar.remove();
    };

    wrap.appendChild(btnRestore);
    wrap.appendChild(btnDismiss);
    bar.appendChild(text);
    bar.appendChild(wrap);
    document.body.appendChild(bar);
  }

  window.preneurExportBackup = function () {
    const data = readAllUserData();
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Preneur',
      data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'backup-preneur-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  window.preneurRestoreBackup = function (customObj) {
    const data = customObj || safeParse(localStorage.getItem(BACKUP_KEY) || 'null', null);
    if (!data || typeof data !== 'object') {
      alert('Belum ada cadangan otomatis yang tersimpan.');
      return;
    }
    try {
      Object.keys(data).forEach((k) => {
        if (k === BACKUP_KEY || k === BACKUP_META_KEY) return;
        if (typeof data[k] === 'string') localStorage.setItem(k, data[k]);
      });
      location.reload();
    } catch (e) {
      alert('Gagal memulihkan cadangan: ' + String(e.message || e));
    }
  };

  window.preneurResetCacheOnly = async function () {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) {}
    location.replace(location.pathname + '?v=' + Date.now());
  };

  async function fetchMaintenanceConfig() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    try {
      const res = await fetch('/maintenance.json?t=' + Date.now(), {
        cache: 'no-store',
        signal: ctrl.signal
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      clearTimeout(timer);
      return null;
    }
  }

  function showMaintenance(cfg) {
    onBodyReady(() => {
      injectStyles();
      if (maintRoot) maintRoot.remove();
      maintRoot = document.createElement('div');
      maintRoot.id = 'pg-maintenance-root';
      maintRoot.className = 'pg-overlay';

      const card = document.createElement('div');
      card.className = 'pg-card';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'pg-icon-wrap';
      iconWrap.innerHTML =
        '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="pg-spin">' +
        '<circle cx="12" cy="12" r="3"></circle>' +
        '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
        '</svg>';

      const badge = document.createElement('div');
      badge.className = 'pg-badge';
      const dot = document.createElement('span');
      dot.className = 'pg-dot';
      badge.appendChild(dot);
      badge.appendChild(document.createTextNode('Maintenance Mode'));

      const title = document.createElement('h1');
      title.className = 'pg-title';
      title.textContent = cfg.title || 'Preneur Lagi Upgrade Sistem';

      const desc = document.createElement('p');
      desc.className = 'pg-desc';
      desc.textContent = cfg.message || 'Lagi ada pembaruan biar aplikasi makin cepat dan rapi. Data kamu tetap aman.';

      const bar = document.createElement('div');
      bar.className = 'pg-bar';

      const meta = document.createElement('div');
      meta.className = 'pg-meta';
      if (cfg.version) {
        const vChip = document.createElement('span');
        vChip.className = 'pg-chip';
        vChip.textContent = cfg.version;
        meta.appendChild(vChip);
      }
      if (cfg.eta) {
        const eChip = document.createElement('span');
        eChip.className = 'pg-chip';
        eChip.textContent = cfg.eta;
        meta.appendChild(eChip);
      }

      const actions = document.createElement('div');
      actions.className = 'pg-actions';

      const note = document.createElement('div');
      note.className = 'pg-note';

      const retryBtn = document.createElement('button');
      retryBtn.className = 'pg-btn pg-btn-primary';
      retryBtn.textContent = 'Cek Status Sekarang';
      retryBtn.onclick = async function () {
        retryBtn.disabled = true;
        retryBtn.textContent = 'Mengecek...';
        const latest = await fetchMaintenanceConfig();
        if (latest && latest.enabled === false) {
          maintRoot.remove();
          document.documentElement.style.overflow = '';
          location.reload();
          return;
        }
        retryBtn.disabled = false;
        retryBtn.textContent = 'Cek Status Sekarang';
        note.textContent = 'Masih proses upgrade, coba cek lagi sebentar lagi ya.';
      };
      actions.appendChild(retryBtn);

      if (typeof cfg.supportUrl === 'string' && /^https?:\/\//i.test(cfg.supportUrl)) {
        const link = document.createElement('a');
        link.className = 'pg-btn pg-btn-secondary';
        link.href = cfg.supportUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = cfg.supportLabel || 'Info Update';
        actions.appendChild(link);
      }

      card.appendChild(iconWrap);
      card.appendChild(badge);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(bar);
      card.appendChild(meta);
      card.appendChild(actions);
      card.appendChild(note);
      maintRoot.appendChild(card);

      document.documentElement.style.overflow = 'hidden';
      document.body.appendChild(maintRoot);
    });
  }

  function showAdminBypassBadge() {
    onBodyReady(() => {
      if (document.getElementById('pg-admin-pill')) return;
      injectStyles();
      const pill = document.createElement('button');
      pill.id = 'pg-admin-pill';
      pill.className = 'pg-top-pill pg-admin';
      pill.textContent = 'Preview Admin • Keluar';
      pill.onclick = function () {
        sessionStorage.removeItem(BYPASS_KEY);
        location.replace(location.pathname);
      };
      document.body.appendChild(pill);
    });
  }

  function showErrorPill() {
    onBodyReady(() => {
      if (!lastError) return;
      injectStyles();
      if (!errorPill) {
        errorPill = document.createElement('button');
        errorPill.id = 'pg-error-pill';
        errorPill.className = 'pg-top-pill';
        errorPill.textContent = 'Ada Error Kode • Lihat Detail';
        errorPill.onclick = openRecoveryModal;
        document.body.appendChild(errorPill);
      }
    });
  }

  function openRecoveryModal() {
    onBodyReady(() => {
      injectStyles();
      if (recoveryModal) recoveryModal.remove();
      recoveryModal = document.createElement('div');
      recoveryModal.className = 'pg-overlay';

      const card = document.createElement('div');
      card.className = 'pg-card';

      const title = document.createElement('h2');
      title.className = 'pg-title';
      title.style.fontSize = '19px';
      title.textContent = 'Terdeteksi Error di Aplikasi';

      const desc = document.createElement('p');
      desc.className = 'pg-desc';
      desc.style.marginBottom = '6px';
      desc.textContent = 'Data kamu aman. Salin pesan di bawah ini buat dibenerin atau bersihin cache lama.';

      const codeBox = document.createElement('div');
      codeBox.className = 'pg-code';
      codeBox.textContent = lastError || 'Error tidak diketahui';

      const actions = document.createElement('div');
      actions.className = 'pg-actions';

      const btnCopy = document.createElement('button');
      btnCopy.className = 'pg-btn pg-btn-primary';
      btnCopy.textContent = 'Salin Pesan Error';
      btnCopy.onclick = async function () {
        try {
          await navigator.clipboard.writeText(lastError || '');
          btnCopy.textContent = 'Berhasil Disalin';
        } catch (e) {
          btnCopy.textContent = 'Gagal Salin, Screenshot Aja';
        }
      };

      const btnBackup = document.createElement('button');
      btnBackup.className = 'pg-btn pg-btn-secondary';
      btnBackup.textContent = 'Download Backup Data (.json)';
      btnBackup.onclick = window.preneurExportBackup;

      const btnClear = document.createElement('button');
      btnClear.className = 'pg-btn pg-btn-secondary';
      btnClear.textContent = 'Refresh & Bersihkan Cache Lama';
      btnClear.onclick = window.preneurResetCacheOnly;

      const btnClose = document.createElement('button');
      btnClose.className = 'pg-btn pg-btn-danger';
      btnClose.textContent = 'Tutup Panel';
      btnClose.onclick = function () {
        recoveryModal.remove();
        recoveryModal = null;
      };

      actions.appendChild(btnCopy);
      actions.appendChild(btnBackup);
      actions.appendChild(btnClear);
      actions.appendChild(btnClose);

      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(codeBox);
      card.appendChild(actions);
      recoveryModal.appendChild(card);
      document.body.appendChild(recoveryModal);
    });
  }

  function recordError(msg) {
    if (!msg || /ResizeObserver loop/i.test(msg)) return;
    if (!lastError) {
      lastError = msg;
      showErrorPill();
      setTimeout(() => {
        const bodyEmpty = document.body && document.body.innerText.replace(/\s+/g, '').length < 25;
        if (bodyEmpty && !maintRoot) openRecoveryModal();
      }, 1500);
    }
  }

  window.addEventListener('error', function (e) {
    if (e.target && e.target !== window) return;
    const loc = e.filename ? '\nFile: ' + e.filename + ':' + e.lineno + ':' + e.colno : '';
    recordError((e.message || 'Runtime Error') + loc);
  });

  window.addEventListener('unhandledrejection', function (e) {
    const r = e.reason;
    const msg = r && r.message ? r.message : String(r || 'Promise Error');
    recordError('Promise: ' + msg);
  });

  // Jalanin backup otomatis dulu sebelum kode index.html sempet jalan
  runBackupGuard();

  // Cek mode preview & status maintenance
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview') === '1') sessionStorage.setItem(BYPASS_KEY, '1');
    if (params.get('preview') === '0') sessionStorage.removeItem(BYPASS_KEY);
  } catch (e) {}

  fetchMaintenanceConfig().then((cfg) => {
    if (!cfg || cfg.enabled !== true) return;
    let bypassed = false;
    try { bypassed = sessionStorage.getItem(BYPASS_KEY) === '1'; } catch (e) {}
    if (bypassed) showAdminBypassBadge();
    else showMaintenance(cfg);
  });
})();
