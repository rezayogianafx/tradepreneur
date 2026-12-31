// =====================================================
// PRENEUR — TRADING SUITE, ANALYST & JURNAL PRO
// (Load setelah js/app-core.js)
// =====================================================

let equityChartInstance = null;

function saveTrade(e) {
  e.preventDefault();
  state.trades.unshift({
    id: uid(),
    pair: document.getElementById('tr-pair').value.trim().toUpperCase(),
    side: document.getElementById('tr-side').value,
    lot: Number(document.getElementById('tr-lot').value),
    pnl: Number(document.getElementById('tr-pnl').value),
    note: document.getElementById('tr-note').value.trim(),
    date: todayISO()
  });
  saveState();
  closeModal('modal-trading');
  renderAll();
  showToast('Jurnal trading tersimpan!', 'success');
}

function deleteTrade(id) {
  if (!confirm('Hapus jurnal trade ini?')) return;
  state.trades = state.trades.filter(t => t.id !== id);
  saveState();
  renderAll();
}

function calcLot() {
  const bal = Number(document.getElementById('rc-balance').value) || 0;
  const riskPct = Number(document.getElementById('rc-risk').value) || 0;
  const sl = Number(document.getElementById('rc-sl').value) || 1;
  const riskUsd = bal * (riskPct / 100);
  const lot = riskUsd / (sl * 10);
  document.getElementById('rc-risk-usd').textContent = formatUsd(riskUsd);
  document.getElementById('rc-lot-result').textContent = lot.toFixed(2);
}

function calcProfitSplit() {
  const profit = Number(document.getElementById('ps-profit').value) || 0;
  const c = Number(document.getElementById('ps-pct-capital').value) || 0;
  const s = Number(document.getElementById('ps-pct-save').value) || 0;
  const l = Number(document.getElementById('ps-pct-life').value) || 0;
  document.getElementById('ps-out-capital').textContent = formatRp(Math.round(profit * c / 100));
  document.getElementById('ps-out-save').textContent = formatRp(Math.round(profit * s / 100));
  document.getElementById('ps-out-life').textContent = formatRp(Math.round(profit * l / 100));
}

function renderSopChecklist() {
  const el = document.getElementById('sop-list');
  if (!el) return;
  el.innerHTML = state.sop.map(item => `
    <label class="flex items-center gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-100 cursor-pointer">
      <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleSop('${item.id}')" class="w-4 h-4 accent-[#1D7FF2] shrink-0">
      <span class="text-xs font-semibold ${item.done ? 'line-through text-slate-400' : 'text-ink'}">${escapeHtml(item.text)}</span>
    </label>
  `).join('');
}

function toggleSop(id) {
  const item = state.sop.find(x => x.id === id);
  if (item) {
    item.done = !item.done;
    saveState();
    renderSopChecklist();
  }
}

function resetSopChecks() {
  state.sop.forEach(x => { x.done = false; });
  saveState();
  renderSopChecklist();
  showToast('Checklist SOP direset.', 'info');
}

function calcLeverage() {
  const acc = document.getElementById('lev-account-type').value;
  const lev = Number(document.getElementById('lev-ratio').value) || 500;
  const lot = Number(document.getElementById('lev-lot').value) || 0;
  const price = Number(document.getElementById('lev-price').value) || 1;
  const contract = acc === 'standard' ? 100000 : (acc === 'cent' ? 1000 : 10000);
  const marginUsd = (lot * contract * price) / lev;
  document.getElementById('lev-margin-result').textContent = formatUsd(marginUsd);
  document.getElementById('lev-idr-result').textContent = '≈ ' + formatRp(Math.round(marginUsd * usdIdrRate));
}

function renderEquityChart() {
  const ctx = document.getElementById('trading-equity-chart');
  if (!ctx) return;
  const chronological = [...state.trades].reverse();
  let acc = 0;
  const labels = ['Start'];
  const points = [0];
  chronological.forEach((t, i) => {
    acc += Number(t.pnl) || 0;
    labels.push(`#${i + 1}`);
    points.push(Number(acc.toFixed(2)));
  });
  if (equityChartInstance) equityChartInstance.destroy();
  equityChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Equity ($)',
        data: points,
        borderColor: '#4F46E5',
        backgroundColor: 'rgba(79, 70, 229, 0.12)',
        fill: true,
        tension: 0.35,
        pointRadius: 3
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { ticks: { font: { size: 10 } } }
      }
    }
  });
}

// =====================================================
// MTF SIGNAL & PRENEUR ANALIS (LIVE + SCREENSHOT)
// =====================================================
function resolveMTFSignal(htfBias, ltfSignal, hasMSS, hasIDMSweep, tradeStyle) {
  const htf = (htfBias || '').toUpperCase();
  const ltf = (ltfSignal || '').toUpperCase();

  if (!htf || !ltf || htf === 'NEUTRAL' || ltf === 'NEUTRAL') {
    return {
      action: 'WAIT',
      badge: 'NETRAL',
      color: 'slate',
      risk: '0%',
      reason: 'Belum ada bias jelas di TF besar/kecil.'
    };
  }

  if (htf === ltf) {
    return {
      action: ltf,
      badge: 'A+ ALIGNED',
      color: 'emerald',
      risk: 'Normal (1-2%)',
      reason: `H4/D1 dan M15/H1 kompak ${ltf}. Eksekusi searah tren.`
    };
  }

  if (hasMSS || hasIDMSweep) {
    return {
      action: ltf,
      badge: 'COUNTER-TREND SCALP',
      color: 'amber',
      risk: 'Ketat (0.5% / SL 25 pips)',
      reason: `Bias H4/D1 masih ${htf}, tapi TF kecil valid ${ltf} (MSS/IDM). Ambil cepat sampai zona HTF.`
    };
  }

  return {
    action: 'WAIT',
    badge: 'CONFLICT / SKIP',
    color: 'rose',
    risk: '0%',
    reason: `H4/D1 (${htf}) bentrok dengan M15 (${ltf}) tanpa konfirmasi MSS. Hindari gocekan.`
  };
}

async function processLiveChartAnalysis() {
  const pair = (document.getElementById('selectPair')?.value || 'XAUUSD').trim().toUpperCase();
  if (typeof checkFeatureLimit === 'function' && !checkFeatureLimit('liveChart', pair)) return;

  const timeframe = (document.getElementById('selectTf')?.value || 'M15').trim().toUpperCase();
  const execMode = (document.getElementById('selectExecMode')?.value || 'LIVE').toUpperCase();
  const tradeStyle = (document.getElementById('selectTradeStyle')?.value || 'SCALP').toUpperCase();
  const method = (document.getElementById('selectMethod')?.value || 'ALL').toUpperCase();
  const statusEl = document.getElementById('chart-analis-status');
  const resEl = document.getElementById('chart-analis-result');
  if (statusEl) statusEl.classList.remove('hidden');
  if (resEl) resEl.classList.add('hidden');

  if (statusEl) {
    statusEl.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i>
      <span>Menarik data ${pair} (${timeframe}) • Mode ${execMode === 'LIMIT' ? 'Pending Limit' : 'Live Market'}...</span>`;
    if (window.lucide?.createIcons) lucide.createIcons();
  }

  try {
    const res = await fetch('/api/analyze-chart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pair, timeframe, execMode, tradeStyle, method })
    });
    const data = await res.json();

    if (!res.ok || !data) {
      throw new Error(data?.error || 'Gagal memuat analisa live.');
    }
    if (typeof recordFeatureUsage === 'function') recordFeatureUsage('liveChart');

    const mtfRaw = data.mtf || {};
    const d1Bias = (mtfRaw.D1 || data.d1Bias || data.htfBias || data.signal || 'NEUTRAL').toUpperCase();
    const h4Bias = (mtfRaw.H4 || data.h4Bias || data.htfBias || data.signal || 'NEUTRAL').toUpperCase();
    const h1Bias = (mtfRaw.H1 || data.h1Bias || data.ltfSignal || data.signal || 'NEUTRAL').toUpperCase();
    const m15Bias = (mtfRaw.M15 || data.m15Bias || data.ltfSignal || data.signal || 'NEUTRAL').toUpperCase();

    const htfBias = (h4Bias !== 'NEUTRAL' ? h4Bias : d1Bias);
    const ltfSignal = (m15Bias !== 'NEUTRAL' ? m15Bias : h1Bias);

    const hasMSS = Boolean(data.hasMSS ?? data.bms ?? data.mss ?? /mss|bms|choch/i.test(JSON.stringify(data)));
    const hasIDM = Boolean(data.hasIDMSweep ?? data.idmSwept ?? /idm|sweep/i.test(JSON.stringify(data)));

    const mtf = resolveMTFSignal(htfBias, ltfSignal, hasMSS, hasIDM, tradeStyle);

    const execLabel = data.signal
      ? data.signal
      : mtf.action === 'WAIT'
        ? 'WAIT / NO ENTRY'
        : execMode === 'BUY_LIMIT'
          ? 'BUY LIMIT'
          : execMode === 'SELL_LIMIT'
            ? 'SELL LIMIT'
            : (execMode === 'LIMIT' || execMode === 'AUTO_LIMIT')
              ? `${mtf.action} LIMIT`
              : `${mtf.action} NOW (MARKET)`;

    const entryZone = data.entry || data.entryZone || data.price || '-';
    const slPrice = data.sl || data.stopLoss || '-';
    const tp1Price = data.tp1 || data.tp || '-';
    const tp2Price = data.tp2 || data.stdv || '-';
    const rrRatio = data.rr || data.riskReward || '1:3+';
    const slPipsOk = data.slPips ? Number(data.slPips) <= 25 : true;

    const badgeStyle = mtf.color === 'emerald'
      ? 'bg-emerald-500 text-slate-950'
      : mtf.color === 'amber'
        ? 'bg-amber-400 text-slate-950'
        : mtf.color === 'rose'
          ? 'bg-rose-500 text-white'
          : 'bg-slate-600 text-white';

    const tfPill = (tf, val) => {
      const v = String(val || 'NEUTRAL').toUpperCase();
      const cls = v === 'BUY' ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
        : v === 'SELL' ? 'text-rose-400 border-rose-500/40 bg-rose-500/10'
        : 'text-slate-400 border-white/10 bg-white/5';
      return `<div class="rounded-lg border px-1.5 py-1 text-center ${cls}">
        <p class="text-[9px] font-bold text-slate-400">${tf}</p>
        <p class="text-[10px] font-extrabold">${v}</p>
      </div>`;
    };

    if (resEl) {
      resEl.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <p class="text-[10px] uppercase tracking-wider font-bold text-slate-400">${pair} • ${timeframe} • ${tradeStyle}</p>
            <p class="text-sm font-extrabold text-white mt-0.5">${execLabel}</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[9px] font-extrabold shrink-0 ${badgeStyle}">${mtf.badge}</span>
        </div>

        <div class="grid grid-cols-4 gap-1.5">
          ${tfPill('D1', d1Bias)}
          ${tfPill('H4', h4Bias)}
          ${tfPill('H1', h1Bias)}
          ${tfPill('M15', m15Bias)}
        </div>

        <div class="rounded-xl bg-black/30 border border-white/10 p-2.5 text-[11px] text-slate-200 leading-relaxed">
          <p>${mtf.reason}</p>
          <p class="text-[10px] text-emerald-400 font-bold mt-1">Risk: ${mtf.risk}</p>
        </div>

        ${mtf.action !== 'WAIT' ? `
          <div class="grid grid-cols-2 gap-1.5 text-[11px]">
            <div class="rounded-xl bg-white/5 border border-white/10 p-2">
              <p class="text-[9px] uppercase text-slate-400 font-bold">${execMode === 'LIMIT' ? 'Zona Limit (OB/FVG)' : 'Area Entry Live'}</p>
              <p class="font-extrabold text-white mt-0.5">${entryZone}</p>
            </div>
            <div class="rounded-xl bg-rose-500/10 border border-rose-500/30 p-2">
              <p class="text-[9px] uppercase text-rose-400 font-bold">Stop Loss (SL)</p>
              <p class="font-extrabold text-rose-300 mt-0.5">${slPrice}</p>
            </div>
            <div class="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2">
              <p class="text-[9px] uppercase text-emerald-400 font-bold">TP 1 (Aman)</p>
              <p class="font-extrabold text-emerald-300 mt-0.5">${tp1Price}</p>
            </div>
            <div class="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2">
              <p class="text-[9px] uppercase text-emerald-400 font-bold">TP 2 (STDV / ${rrRatio})</p>
              <p class="font-extrabold text-emerald-300 mt-0.5">${tp2Price}</p>
            </div>
          </div>
        ` : ''}

        <div class="flex flex-wrap gap-1.5 pt-1 text-[10px] font-bold">
          <span class="px-2 py-0.5 rounded-lg border ${hasIDM ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-white/10 text-slate-400'}">${hasIDM ? '✓' : '○'} IDM Swept</span>
          <span class="px-2 py-0.5 rounded-lg border ${hasMSS ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-white/10 text-slate-400'}">${hasMSS ? '✓' : '○'} BMS/MSS Valid</span>
          <span class="px-2 py-0.5 rounded-lg border ${slPipsOk ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-amber-400/40 text-amber-300'}">${slPipsOk ? '✓' : '!'} SL ≤ 25 pips</span>
          <span class="px-2 py-0.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">✓ STDV ${rrRatio}</span>
        </div>
      `;
      resEl.classList.remove('hidden');
    }
  } catch (err) {
    if (resEl) {
      resEl.innerHTML = `<p class="text-xs text-rose-400 font-bold">Gagal analisa: ${err?.message || 'Coba lagi beberapa saat.'}</p>`;
      resEl.classList.remove('hidden');
    }
  } finally {
    if (statusEl) statusEl.classList.add('hidden');
  }
}

async function processChartAnalysis(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const statusEl = document.getElementById('chart-analis-status');
  const resEl = document.getElementById('chart-analis-result');
  statusEl.classList.remove('hidden');
  resEl.classList.add('hidden');
  statusEl.textContent = 'Membaca struktur chart & time window...';

  try {
    const { imageBase64, mimeType } = await compressReceiptImage(file, 1280, 0.85);
    const res = await fetch('/api/analyze-chart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64, mimeType })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }

    const isBuy = data.decision === 'BUY';
    const pillClass = isBuy ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
    const dotColor = isBuy ? 'bg-emerald-400' : 'bg-rose-400';

    const reasonsHtml = (data.reasons || []).map((r, i) => `
      <div class="text-slate-300 leading-relaxed">${i + 1}. ${escapeHtml(r)}</div>
    `).join('');

    if (resEl) {
      resEl.innerHTML = `
        <div class="border-b border-slate-800 pb-2">
          <div class="font-bold text-white text-xs tracking-wide">PRENEUR ANALIS [ By : AxFx Community ]</div>
          <div class="text-[11px] text-slate-400 mt-1">Pair: <b class="text-slate-200">${escapeHtml(data.pair)}</b> • TF: <b class="text-slate-200">${escapeHtml(data.timeframe)}</b></div>
        </div>

        <div>
          <div class="text-[10px] uppercase text-slate-400 font-bold mb-1">Keputusan:</div>
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-bold text-xs ${pillClass}">
            <span class="w-2 h-2 rounded-full ${dotColor}"></span>
            ${escapeHtml(data.decision)}
          </span>
        </div>

        <div class="space-y-1 text-slate-200 font-medium pt-1">
          <div>Entry: <b class="text-white">${escapeHtml(data.entry)}</b></div>
          <div>Stop Loss: <b class="text-rose-300">${escapeHtml(data.sl)}</b></div>
          <div>Take Profit 1: <b class="text-emerald-300">${escapeHtml(data.tp1)}</b></div>
          <div>Take Profit 2: <b class="text-emerald-300">${escapeHtml(data.tp2)}</b></div>
          <div>Risk Reward: <b class="text-blue-300">${escapeHtml(data.rr)}</b></div>
          <div>Confidence: <b class="text-emerald-300">High (${escapeHtml(data.confidence)})</b></div>
        </div>

        <div class="border-t border-slate-800 pt-2 space-y-1">
          <div class="text-[11px] font-bold text-white">Alasan Analisa (Alchemist Time & Price Action)</div>
          ${reasonsHtml}
        </div>
      `;

      statusEl.classList.add('hidden');
      resEl.classList.remove('hidden');
    }
  } catch (err) {
    statusEl.classList.add('hidden');
    showToast(`Gagal analisa chart: ${err?.message || 'Coba ulangi'}`, 'error');
  } finally {
    event.target.value = '';
  }
}

function copyTradingProIbLink() {
  const ibUrl = 'http://secure.tradingpro-id.com/links/go/22461';
  const labelEl = document.getElementById('copy-ib-link-text');

  const showCopied = () => {
    if (!labelEl) return;
    const original = labelEl.textContent;
    labelEl.textContent = 'Tersalin!';
    setTimeout(() => {
      labelEl.textContent = original || 'Salin Link IB';
    }, 1800);
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(ibUrl).then(showCopied).catch(() => {
      const temp = document.createElement('textarea');
      temp.value = ibUrl;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      showCopied();
    });
  } else {
    const temp = document.createElement('textarea');
    temp.value = ibUrl;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
    showCopied();
  }
}

// =====================================================
// MENU LAINNYA (JURNAL TRADING PRO + PANDUAN)
// =====================================================
(function () {
  function injectLainnyaAndJournalPro() {
    const lainnyaBtn = Array.from(document.querySelectorAll('#view-beranda button')).find(
      b => (b.textContent || '').trim() === 'Lainnya'
    );
    if (lainnyaBtn) {
      lainnyaBtn.setAttribute('onclick', 'openLainnyaMenu()');
    }

    const panel = document.getElementById('act-panel-trading');
    if (panel) {
      const pnlCard = document.getElementById('trading-total-pnl')?.closest('.grid');
      if (pnlCard) pnlCard.classList.add('hidden');

      panel.querySelectorAll('button').forEach(btn => {
        const act = btn.getAttribute('onclick') || '';
        if (
          act.includes('modal-trading') ||
          act.includes('modal-risk-calc') ||
          act.includes('modal-profit-split') ||
          act.includes('modal-sop-trading') ||
          act.includes('modal-leverage-calc') ||
          act.includes('modal-panduan')
        ) {
          const row = btn.closest('.grid.grid-cols-2');
          if (row) row.classList.add('hidden');
          else btn.classList.add('hidden');
        }
      });

      const eqCard = document.getElementById('trading-equity-chart')?.closest('.ui-card');
      if (eqCard) eqCard.classList.add('hidden');

      const oldList = document.getElementById('aktivitas-trading-list');
      if (oldList) oldList.classList.add('hidden');
    }

    const oldInlineBtn = document.getElementById('btn-open-jurnal-pro-inline');
    if (oldInlineBtn) oldInlineBtn.classList.add('hidden');

    if (window.lucide?.createIcons) lucide.createIcons();
  }

  window.openLainnyaMenu = function () {
    let ov = document.getElementById('modal-lainnya-menu');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'modal-lainnya-menu';
      ov.className = 'modal-overlay open';
      ov.innerHTML = `
        <div class="modal-sheet space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-ink">Menu Lainnya</h3>
              <p class="text-[11px] text-muted">Alat profesional & panduan Preneur</p>
            </div>
            <button type="button" onclick="closeModal('modal-lainnya-menu')"
              class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <div class="space-y-2.5">
            <button type="button" onclick="closeModal('modal-lainnya-menu'); openJurnalProModal();"
              class="w-full p-4 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between text-left shadow-sm hover:opacity-95 transition">
              <div class="flex items-center gap-3.5">
                <div class="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                  <i data-lucide="book-marked" class="w-5 h-5"></i>
                </div>
                <div>
                  <p class="text-sm font-extrabold">Jurnal Trading Profesional</p>
                  <p class="text-[11px] text-slate-300 mt-0.5">Statistik, filter pair, setup, emosi & export CSV</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-5 h-5 text-white/70"></i>
            </button>

            <button type="button" onclick="closeModal('modal-lainnya-menu'); openModal('modal-panduan');"
              class="w-full p-4 rounded-2xl bg-blue-50/70 border border-blue-100 text-ink flex items-center justify-between text-left hover:bg-blue-50 transition">
              <div class="flex items-center gap-3.5">
                <div class="w-11 h-11 rounded-2xl bg-white text-brand-600 border border-blue-100 flex items-center justify-center shrink-0">
                  <i data-lucide="book-open" class="w-5 h-5"></i>
                </div>
                <div>
                  <p class="text-sm font-extrabold text-ink">Panduan Preneur</p>
                  <p class="text-[11px] text-muted mt-0.5">Cara pakai multi-dompet, scan struk & suite trading</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-5 h-5 text-slate-400"></i>
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(ov);
      ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('open'); });
      if (window.lucide?.createIcons) lucide.createIcons();
    } else {
      ov.classList.add('open');
    }
  };

  let jpFilter = 'all';
  let jpSearch = '';

  function computeJpStats(trades) {
    const wins = trades.filter(t => Number(t.pnl) > 0);
    const losses = trades.filter(t => Number(t.pnl) < 0);
    const totalPnl = trades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
    const grossWin = wins.reduce((s, t) => s + Number(t.pnl), 0);
    const grossLoss = Math.abs(losses.reduce((s, t) => s + Number(t.pnl), 0));
    const wr = trades.length ? Math.round((wins.length / trades.length) * 100) : 0;
    const pf = grossLoss > 0 ? (grossWin / grossLoss).toFixed(2) : (grossWin > 0 ? '∞' : '0.00');
    return { totalPnl, wr, pf, count: trades.length };
  }

  function renderJurnalProList() {
    const trades = Array.isArray(state?.trades) ? state.trades : [];
    const st = computeJpStats(trades);

    const pnlEl = document.getElementById('jp-stat-pnl');
    if (pnlEl) {
      pnlEl.textContent = (st.totalPnl >= 0 ? '+' : '-') + '$' + Math.abs(st.totalPnl).toFixed(2);
      pnlEl.className = `text-base font-extrabold mt-0.5 ${st.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
    }
    const wrEl = document.getElementById('jp-stat-wr');
    if (wrEl) wrEl.textContent = st.wr + '%';
    const pfEl = document.getElementById('jp-stat-pf');
    if (pfEl) pfEl.textContent = st.pf;
    const cntEl = document.getElementById('jp-stat-count');
    if (cntEl) cntEl.textContent = st.count;

    const filtered = trades.filter(t => {
      if (jpFilter === 'BUY' && t.side !== 'BUY') return false;
      if (jpFilter === 'SELL' && t.side !== 'SELL') return false;
      if (jpFilter === 'WIN' && Number(t.pnl) <= 0) return false;
      if (jpFilter === 'LOSS' && Number(t.pnl) >= 0) return false;
      if (jpSearch) {
        const hay = `${t.pair} ${t.note || ''} ${t.setup || ''} ${t.session || ''} ${t.emotion || ''}`.toLowerCase();
        if (!hay.includes(jpSearch)) return false;
      }
      return true;
    });

    const listEl = document.getElementById('jp-list');
    if (!listEl) return;

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="rounded-2xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center space-y-1">
          <p class="text-xs font-bold text-slate-500">Belum ada jurnal yang sesuai</p>
          <p class="text-[11px] text-slate-400">Klik tombol "+ Tambah Trade" di atas untuk mencatat.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map(t => {
      const isWin = Number(t.pnl) >= 0;
      const sideBadge = t.side === 'BUY'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';
      return `
        <div class="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${sideBadge}">${escapeHtml(t.side)}</span>
                <span class="text-sm font-extrabold text-ink">${escapeHtml(t.pair)}</span>
                <span class="text-[11px] font-semibold text-slate-400">• ${t.lot} lot</span>
              </div>
              <p class="text-[10px] font-medium text-slate-400 mt-0.5">${escapeHtml(t.date || '')}${t.session ? ' • Sesi ' + escapeHtml(t.session) : ''}</p>
            </div>
            <div class="text-right shrink-0">
              <p class="text-sm font-extrabold ${isWin ? 'text-emerald-600' : 'text-rose-600'}">${isWin ? '+' : '-'}$${Math.abs(Number(t.pnl) || 0).toFixed(2)}</p>
              <button type="button" onclick="deleteTradeFromPro('${t.id}')" class="text-[10px] font-bold text-slate-400 hover:text-rose-500">Hapus</button>
            </div>
          </div>

          ${(t.setup || t.emotion) ? `
            <div class="flex items-center gap-1.5 flex-wrap">
              ${t.setup ? `<span class="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 text-[10px] font-bold">Setup: ${escapeHtml(t.setup)}</span>` : ''}
              ${t.emotion ? `<span class="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-[10px] font-bold">${escapeHtml(t.emotion)}</span>` : ''}
            </div>
          ` : ''}

          ${t.note ? `<p class="text-[11px] text-slate-600 bg-slate-50 rounded-xl px-2.5 py-2 leading-relaxed">${escapeHtml(t.note)}</p>` : ''}
        </div>
      `;
    }).join('');
  }

  window.deleteTradeFromPro = function (id) {
    if (!confirm('Hapus jurnal trade ini?')) return;
    state.trades = state.trades.filter(t => t.id !== id);
    saveState();
    renderAll();
    renderJurnalProList();
    showToast('Jurnal trade dihapus.', 'info');
  };

  window.openJurnalProModal = function () {
    let ov = document.getElementById('modal-jurnal-pro');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'modal-jurnal-pro';
      ov.className = 'modal-overlay open';
      ov.innerHTML = `
        <div class="modal-sheet space-y-4 !max-h-[94vh]">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-ink">Jurnal Trading Profesional</h3>
              <p class="text-[10px] text-muted">Evaluasi setup, emosi & performa secara rapi</p>
            </div>
            <button type="button" onclick="closeModal('modal-jurnal-pro')"
              class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
              <i data-lucide="x" class="w-4 h-4"></i>
            </button>
          </div>

          <div class="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-4 text-white grid grid-cols-4 gap-2 text-center shadow-sm">
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase">Total PnL</p>
              <p id="jp-stat-pnl" class="text-sm font-extrabold text-emerald-400 mt-0.5">$0.00</p>
            </div>
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase">Win Rate</p>
              <p id="jp-stat-wr" class="text-sm font-extrabold text-blue-300 mt-0.5">0%</p>
            </div>
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase">Profit Factor</p>
              <p id="jp-stat-pf" class="text-sm font-extrabold text-amber-300 mt-0.5">0.00</p>
            </div>
            <div>
              <p class="text-[9px] font-bold text-slate-400 uppercase">Trades</p>
              <p id="jp-stat-count" class="text-sm font-extrabold text-white mt-0.5">0</p>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" id="jp-toggle-form"
              class="py-2.5 rounded-xl bg-[#1D7FF2] hover:bg-[#156BD1] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition">
              <i data-lucide="plus" class="w-4 h-4"></i><span>Tambah Trade</span>
            </button>
            <button type="button" id="jp-export-csv"
              class="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition">
              <i data-lucide="download" class="w-4 h-4"></i><span>Export CSV</span>
            </button>
          </div>

          <form id="jp-form" class="hidden rounded-2xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-2.5">
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">Pair / Aset</label>
                <input type="text" id="jp-pair" class="ui-input text-xs uppercase font-bold" placeholder="XAUUSD" required>
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">Posisi</label>
                <select id="jp-side" class="ui-input text-xs font-bold">
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">Lot</label>
                <input type="number" step="0.01" id="jp-lot" class="ui-input text-xs font-bold" placeholder="0.01" required>
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">PnL ($)</label>
                <input type="number" step="0.01" id="jp-pnl" class="ui-input text-xs font-bold" placeholder="25 atau -10" required>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">Sesi Pasar</label>
                <select id="jp-session" class="ui-input text-xs">
                  <option value="London">London</option>
                  <option value="New York">New York</option>
                  <option value="Asia">Asia</option>
                  <option value="Overlap">Overlap</option>
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-1">Kondisi Emosi</label>
                <select id="jp-emotion" class="ui-input text-xs">
                  <option value="Disiplin">Disiplin</option>
                  <option value="Percaya Diri">Percaya Diri</option>
                  <option value="FOMO">FOMO</option>
                  <option value="Ragu">Ragu</option>
                  <option value="Revenge">Revenge</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-600 mb-1">Setup / Strategi</label>
              <input type="text" id="jp-setup" class="ui-input text-xs" placeholder="Contoh: BOS + FVG M15, Liquidity Sweep">
            </div>
            <div>
              <label class="block text-[10px] font-bold text-slate-600 mb-1">Catatan Evaluasi</label>
              <input type="text" id="jp-note" class="ui-input text-xs" placeholder="Alasan entry & pelajaran dari trade ini">
            </div>
            <button type="submit" class="w-full py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold">Simpan ke Jurnal Pro</button>
          </form>

          <div class="space-y-2">
            <input type="text" id="jp-search" class="ui-input py-2 text-xs" placeholder="Cari pair, setup, emosi, atau catatan...">
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              ${['all', 'BUY', 'SELL', 'WIN', 'LOSS'].map(f => `
                <button type="button" data-jpf="${f}" class="jp-filter-btn px-3 py-1 rounded-full text-[10px] font-bold shrink-0 ${f === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}">
                  ${f === 'all' ? 'Semua' : f}
                </button>
              `).join('')}
            </div>
          </div>

          <div id="jp-list" class="space-y-2.5 pb-4"></div>
        </div>
      `;
      document.body.appendChild(ov);

      ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('open'); });
      ov.querySelector('#jp-toggle-form').addEventListener('click', () => {
        ov.querySelector('#jp-form').classList.toggle('hidden');
      });
      ov.querySelector('#jp-form').addEventListener('submit', (e) => {
        e.preventDefault();
        state.trades.unshift({
          id: uid(),
          pair: document.getElementById('jp-pair').value.trim().toUpperCase(),
          side: document.getElementById('jp-side').value,
          lot: Number(document.getElementById('jp-lot').value),
          pnl: Number(document.getElementById('jp-pnl').value),
          session: document.getElementById('jp-session').value,
          emotion: document.getElementById('jp-emotion').value,
          setup: document.getElementById('jp-setup').value.trim(),
          note: document.getElementById('jp-note').value.trim(),
          date: todayISO()
        });
        saveState();
        renderAll();
        e.target.reset();
        e.target.classList.add('hidden');
        renderJurnalProList();
        showToast('Jurnal Trading Pro tersimpan!', 'success');
      });
      ov.querySelector('#jp-search').addEventListener('input', (e) => {
        jpSearch = e.target.value.trim().toLowerCase();
        renderJurnalProList();
      });
      ov.querySelectorAll('.jp-filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          jpFilter = btn.dataset.jpf;
          ov.querySelectorAll('.jp-filter-btn').forEach(b => {
            b.className = `jp-filter-btn px-3 py-1 rounded-full text-[10px] font-bold shrink-0 ${b.dataset.jpf === jpFilter ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`;
          });
          renderJurnalProList();
        });
      });
      ov.querySelector('#jp-export-csv').addEventListener('click', () => {
        const trades = Array.isArray(state?.trades) ? state.trades : [];
        if (!trades.length) return showToast('Belum ada data jurnal.', 'info');
        const rows = [['Tanggal', 'Pair', 'Posisi', 'Lot', 'PnL ($)', 'Sesi', 'Emosi', 'Setup', 'Catatan']];
        trades.forEach(t => rows.push([
          t.date, t.pair, t.side, t.lot, t.pnl,
          t.session || '', t.emotion || '',
          String(t.setup || '').replace(/,/g, ' '),
          String(t.note || '').replace(/,/g, ' ')
        ]));
        const csv = rows.map(r => r.join(',')).join('\n');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        a.download = `preneur-jurnal-pro-${todayISO()}.csv`;
        a.click();
        showToast('Jurnal Pro CSV berhasil diunduh!', 'success');
      });
    } else {
      ov.classList.add('open');
    }

    renderJurnalProList();
    if (window.lucide?.createIcons) lucide.createIcons();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectLainnyaAndJournalPro);
  } else {
    injectLainnyaAndJournalPro();
  }
})();
