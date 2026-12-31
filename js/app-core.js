/**
 * Preneur App Core — Single Source of Truth untuk Berita & Calendar
 */
(function () {
  'use strict';

  const state = {
    newsList: [],
    filterMode: 'all', // 'all' | 'high' | 'medium'
    countdownTimerId: null,
  };

  // Format sisa waktu ke string HH:MM:SS
  function formatCountdown(targetTimeMs) {
    const diff = targetTimeMs - Date.now();
    if (diff <= 0) return 'LIVE / SELESAI';
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }

  // Update semua elemen countdown dalam 1 interval saja
  function startSingleCountdownLoop() {
    if (state.countdownTimerId) {
      clearInterval(state.countdownTimerId);
    }
    state.countdownTimerId = setInterval(() => {
      document.querySelectorAll('[data-news-time]').forEach((el) => {
        const ts = Number(el.dataset.newsTime);
        if (!Number.isNaN(ts)) {
          el.textContent = formatCountdown(ts);
        }
      });
    }, 1000);
  }

  // Set filter berita (all / high / medium)
  window.setNewsFilterMode = function setNewsFilterMode(mode) {
    state.filterMode = mode || 'all';
    document.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.newsFilter === state.filterMode);
    });
    window.renderHighImpactNews(state.newsList);
  };

  // Render daftar berita (satu versi bersih)
  window.renderHighImpactNews = function renderHighImpactNews(items) {
    if (Array.isArray(items)) {
      state.newsList = items;
    }

    const container = document.getElementById('high-impact-news-list');
    if (!container) return;

    const filtered = state.newsList.filter((item) => {
      if (state.filterMode === 'all') return true;
      return String(item.impact || '').toLowerCase() === state.filterMode;
    });

    if (!filtered.length) {
      container.innerHTML =
        '<div style="padding:16px;text-align:center;color:#94a3b8;font-size:13px;">Tidak ada berita untuk filter ini.</div>';
      return;
    }

    container.innerHTML = filtered
      .map((n, idx) => {
        const impact = String(n.impact || 'medium').toLowerCase();
        const badgeColor =
          impact === 'high'
            ? '#ef4444'
            : impact === 'medium'
            ? '#f59e0b'
            : '#64748b';
        const ts = n.timestamp || Date.now();
        const safeTitle = String(n.title || 'Untitled Event').replace(
          /</g,
          '&lt;'
        );
        const currency = String(n.currency || 'USD').toUpperCase();

        return `
          <div class="news-card" style="padding:12px;border-radius:12px;background:#0f172a;border:1px solid #1e293b;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:${badgeColor}22;color:${badgeColor};">
                ${currency} • ${impact.toUpperCase()}
              </span>
              <span data-news-time="${ts}" style="font-size:12px;font-variant-numeric:tabular-nums;color:#cbd5e1;">
                ${formatCountdown(ts)}
              </span>
            </div>
            <div style="font-size:14px;font-weight:600;color:#f8fafc;margin-bottom:8px;">
              ${safeTitle}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#94a3b8;">
              <span>Forecast: ${n.forecast ?? '-'} | Prev: ${n.previous ?? '-'}</span>
              <button type="button" onclick="window.analyzeSingleNewsWithAI(${idx})"
                style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer;">
                Analisa AI
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    startSingleCountdownLoop();
    window.PreneurUI?.refreshIcons();
  };

  // Analisa satu berita dengan AI (satu versi bersih)
  window.analyzeSingleNewsWithAI = async function analyzeSingleNewsWithAI(idx) {
    const item = state.newsList[idx];
    if (!item) return;

    window.PreneurUI?.toast(`Menganalisa: ${item.title}...`, 'info');
    if (typeof window.onNewsAnalyzeRequest === 'function') {
      await window.onNewsAnalyzeRequest(item);
    }
  };
})();
