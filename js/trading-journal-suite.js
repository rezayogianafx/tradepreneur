<!-- === PATCH: JURNAL TRADING + KALKULATOR LOT + PEMBAGI PROFIT (PRENEUR) === -->
<script id="preneur-journal-lot-split-js">
(function () {
  const JOURNAL_KEY = 'preneur_trade_journal_v1';
  const SPLIT_KEY = 'preneur_profit_split_v1';

  const loadJournal = () => {
    try { return JSON.parse(localStorage.getItem(JOURNAL_KEY) || '[]'); } catch { return []; }
  };
  const saveJournal = (rows) => {
    try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(rows)); } catch {}
  };

  function calcLotSize({ balance, riskPct, slPips, accountType, pair }) {
    const bal = Math.max(0, Number(balance) || 0);
    const risk = Math.max(0, Number(riskPct) || 0) / 100;
    const sl = Math.max(0.1, Number(slPips) || 1);
    const riskMoney = bal * risk;

    // Nilai pip per 1.00 lot (estimasi praktis untuk XAUUSD, BTCUSD, & akun Cent/IDR)
    let pipValuePerLot = 10;
    if (/btc/i.test(pair)) pipValuePerLot = 1;
    else if (/jpy/i.test(pair)) pipValuePerLot = 6.7;

    if (accountType === 'cent') {
      // 1 USD = 100 USc -> 1 lot cent ~ $0.10/pip setara akun standar
      pipValuePerLot = 0.1;
    } else if (accountType === 'idr') {
      const rate = Number(localStorage.getItem('preneur_usd_idr_rate') || 16000);
      pipValuePerLot = pipValuePerLot * rate;
    }

    const rawLot = riskMoney / (sl * pipValuePerLot);
    const lot = Math.max(0.01, Math.floor(rawLot * 100) / 100);
    return { riskMoney, lot };
  }

  function calcProfitSplit({ grossProfit, ownerPct, reservePct, taxPct }) {
    const profit = Math.max(0, Number(grossProfit) || 0);
    const o = Math.max(0, Number(ownerPct) || 0);
    const r = Math.max(0, Number(reservePct) || 0);
    const t = Math.max(0, Number(taxPct) || 0);
    const totalPct = o + r + t || 100;

    return {
      totalPct,
      ownerAmount: (profit * o) / 100,
      reserveAmount: (profit * r) / 100,
      taxAmount: (profit * t) / 100
    };
  }

  function ensureModal() {
    let ov = document.getElementById('modal-jurnal-trading');
    if (ov) return ov;

    ov = document.createElement('div');
    ov.id = 'modal-jurnal-trading';
    ov.className = 'modal-overlay';
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.classList.remove('open'); });

    const savedSplit = (() => {
      try { return JSON.parse(localStorage.getItem(SPLIT_KEY) || '{}'); } catch { return {}; }
    })();

    ov.innerHTML = `
      <div class="modal-sheet space-y-4 max-h-[88vh] overflow-y-auto">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-base font-extrabold text-ink">Jurnal Trading, Lot &amp; Pembagi Profit</h3>
            <p class="text-[10px] text-muted">Support XAUUSD, BTCUSD • Standard, Cent &amp; IDR</p>
          </div>
          <button type="button" id="close-jurnal-trading" onclick="document.getElementById('modal-jurnal-trading').classList.remove('open')" class="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold">✕</button>
        </div>

        <!-- 1. Kalkulator Lot & Risiko -->
        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2.5">
          <div class="text-xs font-extrabold text-ink">1. Kalkulator Atur Lot</div>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <label class="space-y-1">
              <span class="text-[10px] text-muted">Pair</span>
              <select id="jt-pair" class="w-full rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900">
                <option value="XAUUSD">XAUUSD</option>
                <option value="BTCUSD">BTCUSD</option>
                <option value="USDJPY">USDJPY</option>
              </select>
            </label>
            <label class="space-y-1">
              <span class="text-[10px] text-muted">Jenis Akun</span>
              <select id="jt-acc" class="w-full rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900">
                <option value="cent">Cent (TradingPro / Valetax)</option>
                <option value="standard">Standard (USD)</option>
                <option value="idr">Akun IDR</option>
              </select>
            </label>
            <label class="space-y-1">
              <span class="text-[10px] text-muted">Modal / Saldo</span>
              <input id="jt-balance" type="number" value="1000" class="w-full rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900" />
            </label>
            <label class="space-y-1">
              <span class="text-[10px] text-muted">Risk (%) &amp; SL (Pips)</span>
              <div class="flex gap-1.5">
                <input id="jt-risk" type="number" step="0.5" value="2" class="w-1/2 rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
                <input id="jt-sl" type="number" step="1" value="30" class="w-1/2 rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
              </div>
            </label>
          </div>
          <div id="jt-lot-result" class="text-xs font-bold text-emerald-500 pt-1">Rekomendasi Lot: 0.01 | Risiko: 20.00</div>
        </div>

        <!-- 2. Input Jurnal Trading -->
        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2.5">
          <div class="text-xs font-extrabold text-ink">2. Catat Trade Baru</div>
          <div class="grid grid-cols-3 gap-2 text-xs">
            <select id="jt-side" class="rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900">
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
            <input id="jt-lot-input" type="number" step="0.01" placeholder="Lot" class="rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900" />
            <input id="jt-pnl" type="number" step="0.01" placeholder="PnL (+/-)" class="rounded-xl px-2.5 py-2 border border-slate-300 bg-white text-slate-900" />
          </div>
          <input id="jt-note" type="text" placeholder="Catatan setup (mis. NFP sweep, OB H1, rebate)" class="w-full rounded-xl px-2.5 py-2 text-xs border border-slate-300 bg-white text-slate-900" />
          <button type="button" id="jt-add-btn" class="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold">Simpan ke Jurnal</button>
          <div id="jt-list" class="space-y-1.5 max-h-40 overflow-y-auto text-[11px]"></div>
        </div>

        <!-- 3. Pembagi Profit -->
        <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2.5">
          <div class="text-xs font-extrabold text-ink">3. Pembagi Profit Otomatis</div>
          <div class="grid grid-cols-4 gap-1.5 text-xs">
            <input id="ps-profit" type="number" value="100" placeholder="Profit" class="rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
            <input id="ps-owner" type="number" value="${savedSplit.owner ?? 60}" placeholder="Owner %" class="rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
            <input id="ps-reserve" type="number" value="${savedSplit.reserve ?? 30}" placeholder="Modal %" class="rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
            <input id="ps-tax" type="number" value="${savedSplit.tax ?? 10}" placeholder="Zakat/Cad %" class="rounded-xl px-2 py-2 border border-slate-300 bg-white text-slate-900" />
          </div>
          <div id="ps-result" class="text-[11px] font-semibold text-ink space-y-0.5"></div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const refreshLot = () => {
      const res = calcLotSize({
        balance: ov.querySelector('#jt-balance').value,
        riskPct: ov.querySelector('#jt-risk').value,
        slPips: ov.querySelector('#jt-sl').value,
        accountType: ov.querySelector('#jt-acc').value,
        pair: ov.querySelector('#jt-pair').value
      });
      ov.querySelector('#jt-lot-result').textContent =
        `Rekomendasi Lot: ${res.lot.toFixed(2)} | Risiko: ${res.riskMoney.toFixed(2)}`;
      const lotInput = ov.querySelector('#jt-lot-input');
      if (lotInput && !lotInput.dataset.manual) lotInput.value = res.lot.toFixed(2);
    };

    const refreshSplit = () => {
      const owner = Number(ov.querySelector('#ps-owner').value || 0);
      const reserve = Number(ov.querySelector('#ps-reserve').value || 0);
      const tax = Number(ov.querySelector('#ps-tax').value || 0);
      localStorage.setItem(SPLIT_KEY, JSON.stringify({ owner, reserve, tax }));

      const r = calcProfitSplit({
        grossProfit: ov.querySelector('#ps-profit').value,
        ownerPct: owner,
        reservePct: reserve,
        taxPct: tax
      });
      const warn = r.totalPct !== 100 ? ` (Total ${r.totalPct}% — cek porsi)` : '';
      ov.querySelector('#ps-result').innerHTML =
        `<div>Pribadi/Owner (${owner}%): <b>${r.ownerAmount.toFixed(2)}</b></div>` +
        `<div>Compound/Modal (${reserve}%): <b>${r.reserveAmount.toFixed(2)}</b></div>` +
        `<div>Cadangan/Sosial (${tax}%): <b>${r.taxAmount.toFixed(2)}</b>${warn}</div>`;
    };

    const renderList = () => {
      const rows = loadJournal();
      const el = ov.querySelector('#jt-list');
      if (!rows.length) {
        el.innerHTML = '<div class="text-muted">Belum ada catatan trade.</div>';
        return;
      }
      el.innerHTML = rows.slice(0, 15).map((r) => `
        <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200/50">
          <span><b>${r.pair}</b> ${r.side} ${r.lot} lot <span class="text-muted">${r.note || ''}</span></span>
          <span class="${r.pnl >= 0 ? 'text-emerald-500' : 'text-rose-500'} font-bold">${r.pnl >= 0 ? '+' : ''}${r.pnl}</span>
        </div>
      `).join('');
    };

    ['#jt-pair', '#jt-acc', '#jt-balance', '#jt-risk', '#jt-sl'].forEach((sel) => {
      ov.querySelector(sel).addEventListener('input', refreshLot);
      ov.querySelector(sel).addEventListener('change', refreshLot);
    });
    ov.querySelector('#jt-lot-input').addEventListener('input', (e) => { e.target.dataset.manual = '1'; });

    ['#ps-profit', '#ps-owner', '#ps-reserve', '#ps-tax'].forEach((sel) => {
      ov.querySelector(sel).addEventListener('input', refreshSplit);
    });

    ov.querySelector('#jt-add-btn').addEventListener('click', () => {
      const pnl = Number(ov.querySelector('#jt-pnl').value);
      if (Number.isNaN(pnl)) return;
      const rows = loadJournal();
      rows.unshift({
        id: Date.now(),
        pair: ov.querySelector('#jt-pair').value,
        side: ov.querySelector('#jt-side').value,
        lot: Number(ov.querySelector('#jt-lot-input').value || 0.01),
        pnl,
        note: ov.querySelector('#jt-note').value.trim(),
        at: new Date().toISOString()
      });
      saveJournal(rows);
      ov.querySelector('#jt-pnl').value = '';
      ov.querySelector('#jt-note').value = '';
      renderList();
    });

    refreshLot();
    refreshSplit();
    renderList();
    return ov;
  }

  window.openJurnalProModal = function () {
    const ov = ensureModal();
    ov.classList.add('open');
  };
})();
</script>
