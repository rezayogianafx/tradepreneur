// js/fitur-baru.js — Modul Fitur Muslim Lengkap (Otomatis nempel di slot ke-5 baris bawah)
(function () {
  const STORAGE_KEY = 'preneur_muslim_tracker_v1';
  const CITY_KEY = 'preneur_muslim_city_v1';

  const PRAYER_KEYS = [
    { key: 'Fajr', label: 'Subuh' },
    { key: 'Dhuhr', label: 'Dzuhur' },
    { key: 'Asr', label: 'Ashar' },
    { key: 'Maghrib', label: 'Maghrib' },
    { key: 'Isha', label: 'Isya' }
  ];

  const DZIKIR_LIST = [
    {
      title: 'Ayat / Dzikir Pagi',
      arab: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ',
      latin: 'Ashbahnaa wa ashbahal mulku lillaah',
      arti: 'Kami memasuki waktu pagi dan kerajaan hanya milik Allah.'
    },
    {
      title: 'Sayyidul Istighfar (Ringkas)',
      arab: 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ وَأَتُوبُ إِلَيْهِ',
      latin: 'Astaghfirullaahal ‘azhiim wa atuubu ilaih',
      arti: 'Aku memohon ampun kepada Allah Yang Maha Agung dan bertaubat kepada-Nya.'
    },
    {
      title: 'Doa Kelancaran Rezeki',
      arab: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا وَرِزْقًا طَيِّبًا وَعَمَلًا مُتَقَبَّلًا',
      latin: 'Allaahumma innii as-aluka ‘ilman naafi’an wa rizqan thayyiban wa ‘amalan mutaqabbalan',
      arti: 'Ya Allah, aku memohon ilmu yang bermanfaat, rezeki yang halal, dan amal yang diterima.'
    },
    {
      title: 'Sholawat Ringkas',
      arab: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ',
      latin: 'Allaahumma shalli ‘alaa Muhammad wa ‘alaa aali Muhammad',
      arti: 'Ya Allah, limpahkanlah rahmat kepada Nabi Muhammad dan keluarganya.'
    }
  ];

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function loadData() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function getCity() {
    return localStorage.getItem(CITY_KEY) || 'Tulungagung';
  }

  function setCity(city) {
    localStorage.setItem(CITY_KEY, city.trim() || 'Tulungagung');
  }

  function calculateStreak(allData) {
    let streak = 0;
    const now = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dayRec = allData[k] || {};
      const doneCount = PRAYER_KEYS.filter(p => dayRec[p.key]).length;
      if (doneCount === 5) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }
    return streak;
  }

  // --- Inject Modal HTML & Styles ---
  function injectModal() {
    if (document.getElementById('muslim-modal')) return;

    const style = document.createElement('style');
    style.textContent = `
      #muslim-modal {
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(0, 0, 0, 0.78);
        backdrop-filter: blur(8px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
      }
      #muslim-modal.open { display: flex; }
      .ms-card {
        width: 100%; max-width: 440px; max-height: 88vh; overflow-y: auto;
        background: #0a110d; border: 1px solid #163322; border-radius: 20px;
        color: #f8fafc; padding: 20px; font-family: system-ui, -apple-system, sans-serif;
        box-shadow: 0 20px 50px rgba(0,0,0,0.6);
      }
      .ms-tabs { display: flex; gap: 6px; margin: 14px 0; background: #0f1b14; padding: 4px; border-radius: 12px; }
      .ms-tab {
        flex: 1; padding: 8px; border: none; border-radius: 9px; cursor: pointer;
        font-size: 12px; font-weight: 700; background: transparent; color: #94a3b8;
        transition: all 0.2s;
      }
      .ms-tab.active { background: #00FF88; color: #050a07; }
      .ms-row {
        display: flex; align-items: center; justify-content: space-between;
        background: #0f1b14; border: 1px solid #1a3827; border-radius: 12px;
        padding: 12px 14px; margin-bottom: 8px; cursor: pointer; transition: 0.15s;
      }
      .ms-row.done { border-color: #00FF88; background: rgba(0, 255, 136, 0.08); }
      .ms-check {
        width: 22px; height: 22px; border-radius: 50%; border: 2px solid #335c44;
        display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold;
      }
      .ms-row.done .ms-check { background: #00FF88; border-color: #00FF88; color: #050a07; }
      .ms-tasbih-btn {
        width: 150px; height: 150px; border-radius: 50%;
        border: 3px solid #00FF88; background: radial-gradient(circle, #112a1c, #0a110d);
        color: #00FF88; font-size: 42px; font-weight: 800; cursor: pointer;
        margin: 16px auto; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 0 28px rgba(0, 255, 136, 0.22); user-select: none;
      }
      .ms-tasbih-btn:active { transform: scale(0.95); }
    `;
    document.head.appendChild(style);

    const modal = document.createElement('div');
    modal.id = 'muslim-modal';
    modal.innerHTML = `
      <div class="ms-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:18px;font-weight:800;color:#00FF88;letter-spacing:0.3px;">Muslim Tracker</div>
            <div id="ms-subtitle" style="font-size:11px;color:#94a3b8;margin-top:2px;">Memuat jadwal sholat...</div>
          </div>
          <button id="ms-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>

        <div class="ms-tabs">
          <button type="button" class="ms-tab active" data-tab="sholat">Sholat 5</button>
          <button type="button" class="ms-tab" data-tab="tasbih">Tasbih</button>
          <button type="button" class="ms-tab" data-tab="dzikir">Dzikir & Doa</button>
        </div>

        <!-- TAB SHOLAT -->
        <div id="ms-panel-sholat">
          <div style="display:flex;gap:8px;margin-bottom:12px;align-items:center;">
            <input id="ms-city-input" type="text" placeholder="Nama kota (cth: Tulungagung)"
              style="flex:1;padding:8px 12px;border-radius:10px;border:1px solid #1d3b27;background:#050a07;color:#fff;font-size:12px;outline:none;">
            <button id="ms-city-save" type="button"
              style="padding:8px 12px;border-radius:10px;border:none;background:#00FF88;color:#050a07;font-size:12px;font-weight:700;cursor:pointer;">Set</button>
          </div>

          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;">
            <span id="ms-progress-text" style="color:#cbd5e1;">0/5 selesai hari ini</span>
            <span id="ms-streak-text" style="color:#00FF88;font-weight:700;">Streak: 0 hari</span>
          </div>
          <div style="width:100%;height:7px;background:#112218;border-radius:99px;overflow:hidden;margin-bottom:14px;">
            <div id="ms-progress-bar" style="width:0%;height:100%;background:#00FF88;transition:width 0.25s;"></div>
          </div>

          <div id="ms-prayer-list"></div>
        </div>

        <!-- TAB TASBIH -->
        <div id="ms-panel-tasbih" style="display:none;text-align:center;">
          <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Ketuk lingkaran untuk berdzikir</div>
          <div style="display:flex;justify-content:center;gap:8px;margin-top:10px;">
            <button type="button" class="ms-target" data-t="33" style="padding:4px 12px;border-radius:99px;border:1px solid #00FF88;background:#00FF88;color:#050a07;font-size:11px;font-weight:700;cursor:pointer;">33</button>
            <button type="button" class="ms-target" data-t="99" style="padding:4px 12px;border-radius:99px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:11px;font-weight:700;cursor:pointer;">99</button>
            <button type="button" class="ms-target" data-t="100" style="padding:4px 12px;border-radius:99px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:11px;font-weight:700;cursor:pointer;">100</button>
          </div>
          <button id="ms-tasbih-btn" type="button" class="ms-tasbih-btn">0</button>
          <div id="ms-tasbih-info" style="font-size:12px;color:#94a3b8;margin-bottom:10px;">Target: 33</div>
          <button id="ms-tasbih-reset" type="button" style="padding:7px 18px;border-radius:10px;border:1px solid #1d3b27;background:#0f1b14;color:#cbd5e1;font-size:12px;cursor:pointer;">Reset</button>
        </div>

        <!-- TAB DZIKIR -->
        <div id="ms-panel-dzikir" style="display:none;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    // Close handlers
    document.getElementById('ms-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });

    // Tabs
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

    // City save
    const cityInput = document.getElementById('ms-city-input');
    cityInput.value = getCity();
    document.getElementById('ms-city-save').onclick = () => {
      setCity(cityInput.value);
      fetchPrayerTimes();
    };

    // Tasbih logic
    let tasbihCount = 0;
    let tasbihTarget = 33;
    const tBtn = document.getElementById('ms-tasbih-btn');
    const tInfo = document.getElementById('ms-tasbih-info');
    modal.querySelectorAll('.ms-target').forEach(tb => {
      tb.onclick = () => {
        tasbihTarget = Number(tb.dataset.t);
        modal.querySelectorAll('.ms-target').forEach(x => {
          x.style.background = '#0f1b14';
          x.style.color = '#cbd5e1';
          x.style.borderColor = '#1d3b27';
        });
        tb.style.background = '#00FF88';
        tb.style.color = '#050a07';
        tb.style.borderColor = '#00FF88';
        tInfo.textContent = `Target: ${tasbihTarget}`;
      };
    });
    tBtn.onclick = () => {
      tasbihCount++;
      tBtn.textContent = tasbihCount;
      if (navigator.vibrate) navigator.vibrate(tasbihCount === tasbihTarget ? [60, 40, 60] : 20);
      tInfo.textContent = tasbihCount >= tasbihTarget ? `Alhamdulillah! Target ${tasbihTarget} tercapai` : `Target: ${tasbihTarget}`;
    };
    document.getElementById('ms-tasbih-reset').onclick = () => {
      tasbihCount = 0;
      tBtn.textContent = '0';
      tInfo.textContent = `Target: ${tasbihTarget}`;
    };

    // Render Dzikir
    const dzPanel = document.getElementById('ms-panel-dzikir');
    dzPanel.innerHTML = DZIKIR_LIST.map(item => `
      <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="font-size:12px;font-weight:700;color:#00FF88;margin-bottom:6px;">${item.title}</div>
        <div style="font-size:18px;line-height:1.9;text-align:right;direction:rtl;color:#f8fafc;margin-bottom:6px;">${item.arab}</div>
        <div style="font-size:11px;font-style:italic;color:#cbd5e1;margin-bottom:4px;">${item.latin}</div>
        <div style="font-size:11px;color:#94a3b8;">${item.arti}</div>
      </div>
    `).join('');
  }

  let latestTimings = {};

  function renderPrayers() {
    const listEl = document.getElementById('ms-prayer-list');
    if (!listEl) return;
    const allData = loadData();
    const todayKey = getTodayKey();
    const todayRec = allData[todayKey] || {};

    let doneCount = 0;
    listEl.innerHTML = '';

    PRAYER_KEYS.forEach(p => {
      const done = Boolean(todayRec[p.key]);
      if (done) doneCount++;
      const timeStr = latestTimings[p.key] || '--:--';

      const row = document.createElement('div');
      row.className = `ms-row${done ? ' done' : ''}`;
      row.innerHTML = `
        <div>
          <div style="font-size:14px;font-weight:700;color:${done ? '#00FF88' : '#f8fafc'};">${p.label}</div>
          <div style="font-size:11px;color:#94a3b8;">${timeStr} WIB</div>
        </div>
        <div class="ms-check">${done ? '✓' : ''}</div>
      `;
      row.onclick = () => {
        const fresh = loadData();
        if (!fresh[todayKey]) fresh[todayKey] = {};
        fresh[todayKey][p.key] = !fresh[todayKey][p.key];
        saveData(fresh);
        renderPrayers();
      };
      listEl.appendChild(row);
    });

    const pct = Math.round((doneCount / 5) * 100);
    document.getElementById('ms-progress-text').textContent = `${doneCount}/5 selesai hari ini`;
    document.getElementById('ms-progress-bar').style.width = `${pct}%`;
    document.getElementById('ms-streak-text').textContent = `Streak: ${calculateStreak(allData)} hari`;
  }

  async function fetchPrayerTimes() {
    const city = getCity();
    const sub = document.getElementById('ms-subtitle');
    if (sub) sub.textContent = `Memuat jadwal ${city}...`;
    try {
      const res = await fetch(
        `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=Indonesia&method=20`
      );
      const json = await res.json();
      if (json?.code === 200 && json?.data?.timings) {
        latestTimings = json.data.timings;
        const hijri = json.data.date?.hijri;
        const hijriStr = hijri ? `${hijri.day} ${hijri.month?.en} ${hijri.year} H` : '';
        if (sub) sub.textContent = `${city} • ${hijriStr}`;
        renderPrayers();
      } else if (sub) {
        sub.textContent = `${city} • Jadwal offline`;
      }
    } catch {
      if (sub) sub.textContent = `${city} • Gagal memuat jadwal`;
    }
  }

  window.openMuslimModal = function () {
    injectModal();
    document.getElementById('muslim-modal').classList.add('open');
    renderPrayers();
    fetchPrayerTimes();
  };

  // --- Otomatis Sisipkan Tombol "Muslim" di sebelah kanan tombol "Simulasi" ---
  function injectMenuButton() {
    if (document.getElementById('btn-menu-muslim')) return;
    const allLabels = Array.from(document.querySelectorAll('button, a, div'))
      .filter(el => el.children.length === 0 && el.textContent.trim() === 'Simulasi');
    const simLabel = allLabels[allLabels.length - 1];
    if (!simLabel) return;

    const simTile = simLabel.closest('button') || simLabel.parentElement;
    if (!simTile || !simTile.parentElement) return;

    const clone = simTile.cloneNode(true);
    clone.id = 'btn-menu-muslim';
    clone.removeAttribute('onclick');

    // Ganti teks "Simulasi" jadi "Muslim"
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent.trim() === 'Simulasi') {
        node.textContent = 'Muslim';
      }
    }

    // Ganti ikon SVG dengan ikon bulan sabit
    const svg = clone.querySelector('svg');
    if (svg) {
      svg.innerHTML = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill="currentColor"></path>';
    }

    clone.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.openMuslimModal();
    };

    simTile.parentElement.appendChild(clone);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(injectMenuButton, 300));
  } else {
    setTimeout(injectMenuButton, 300);
  }
})();
