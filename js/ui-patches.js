/**
 * Preneur UI Patches — Dark Mode Lock & Lightweight Helpers
 */
(function () {
  'use strict';

  // 1. Kunci permanen ke Dark Mode (sinkronisasi semua key lama & baru)
  function lockDarkMode() {
    const html = document.documentElement;
    html.classList.remove('preneur-light', 'light');
    html.classList.add('dark');
    html.setAttribute('data-theme', 'dark');

    try {
      localStorage.setItem('preneur_theme_mode', 'dark');
      localStorage.setItem('theme', 'dark');
    } catch (_) {}
  }

  // Jalankan secepat mungkin agar tidak flash light mode
  lockDarkMode();

  // 2. Helper format & sanitasi ringan
  window.PreneurUI = {
    lockDarkMode,

    refreshIcons() {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    },

    toast(message, type = 'info') {
      let container = document.getElementById('preneur-toast-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'preneur-toast-container';
        container.style.cssText =
          'position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:8px;pointer-events:none;';
        document.body.appendChild(container);
      }

      const el = document.createElement('div');
      const bg =
        type === 'error'
          ? '#7f1d1d'
          : type === 'success'
          ? '#065f46'
          : '#1e293b';
      el.textContent = message;
      el.style.cssText = `background:${bg};color:#f8fafc;padding:10px 16px;border-radius:10px;font-size:13px;border:1px solid rgba(255,255,255,.12);box-shadow:0 8px 24px rgba(0,0,0,.45);transition:opacity .25s ease;`;
      container.appendChild(el);

      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 260);
      }, 2800);
    },

    setActiveNav(tabId) {
      document.querySelectorAll('.bottom-nav [data-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
      });
    },
  };

  // 3. Inisialisasi saat DOM siap (pakai MutationObserver ringan jika perlu)
  function initUI() {
    lockDarkMode();
    window.PreneurUI.refreshIcons();

    const nav = document.querySelector('.bottom-nav');
    if (nav) {
      nav.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tab]');
        if (!btn) return;
        const tabId = btn.dataset.tab;
        window.PreneurUI.setActiveNav(tabId);
        if (typeof window.switchTab === 'function') {
          window.switchTab(tabId);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUI);
  } else {
    initUI();
  }
})();
