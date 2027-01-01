// js/fitur-baru.js — Modul Fitur Muslim Lengkap (Kalender Streak 30 Hari + Ayat Seribu Dinar) + Donasi Amanah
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

  // Platform Donasi Resmi & Amanah (Mulai dari nominal receh)
  const DONASI_LIST = [
    {
      name: 'Kitabisa',
      tag: 'Mulai Rp1.000 • QRIS / E-Wallet',
      desc: 'Sedekah subuh, bantu sesama, & kampanye terverifikasi resmi.',
      url: 'https://kitabisa.com/explore/zakat-dan-sedekah'
    },
    {
      name: 'BAZNAS RI',
      tag: 'Lembaga Resmi Pemerintah',
      desc: 'Bayar zakat, infak, dan sedekah harian secara aman & transparan.',
      url: 'https://baznas.go.id/bayarzakat'
    },
    {
      name: 'Dompet Dhuafa',
      tag: 'Mulai Rp1.000 • Kemanusiaan',
      desc: 'Program sedekah, pendidikan, kesehatan, dan bantuan bencana.',
      url: 'https://donasi.dompetdhuafa.org/'
    },
    {
      name: 'Rumah Zakat',
      tag: 'Infak & Sedekah Harian',
      desc: 'Lembaga amil zakat nasional untuk pemberdayaan masyarakat.',
      url: 'https://www.rumahzakat.org/'
    }
  ];

  function formatKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getTodayKey() {
    return formatKey(new Date());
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
      const k = formatKey(d);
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

  // --- Shared Styles ---
  function injectStyles() {
    if (document.getElementById('fitur-baru-styles')) return;
    const style = document.createElement('style');
    style.id = 'fitur-baru-styles';
    style.textContent = `
      .fb-modal {
        position: fixed; inset: 0; z-index: 9999;
        background: rgba(0, 0, 0, 0.78);
        backdrop-filter: blur(8px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
      }
      .fb-modal.open { display: flex; }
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
      .ms-cal-grid {
        display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 8px;
      }
      .ms-cal-cell {
        aspect-ratio: 1; border-radius: 9px; display: flex; flex-direction: column;
        align-items: center; justify-content: center; font-size: 11px; font-weight: 700;
        background: #101c15; border: 1px solid #1a3324; color: #64748b;
      }
      .ms-cal-cell.partial {
        background: rgba(250, 204, 21, 0.16); border-color: rgba(250, 204, 21, 0.45); color: #fde047;
      }
      .ms-cal-cell.full {
        background: #00FF88; border-color: #00FF88; color: #050a07;
      }
      .ms-cal-cell.today {
        box-shadow: 0 0 0 2px #ffffff inset;
      }
      .ms-tasbih-btn {
        width: 150px; height: 150px; border-radius: 50%;
        border: 3px solid #00FF88; background: radial-gradient(circle, #112a1c, #0a110d);
        color: #00FF88; font-size: 42px; font-weight: 800; cursor: pointer;
        margin: 16px auto; display: flex; align-items: center; justify-content: center;
        box-shadow: 0 0 28px rgba(0, 255, 136, 0.22); user-select: none;
      }
      .ms-tasbih-btn:active { transform: scale(0.95); }
      .dn-card {
        display: block; text-decoration: none;
        background: #0f1b14; border: 1px solid #1a3827; border-radius: 14px;
        padding: 14px; margin-bottom: 10px; transition: all 0.2s;
      }
      .dn-card:hover { border-color: #00FF88; background: rgba(0, 255, 136, 0.06); }
    `;
    document.head.appendChild(style);
  }

  // --- Modal Muslim ---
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

          <!-- Kalender Streak 30 Hari -->
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid #163322;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <span style="font-size:12px;font-weight:700;color:#f8fafc;">Riwayat 30 Hari Terakhir</span>
              <span id="ms-30d-summary" style="font-size:11px;color:#00FF88;font-weight:700;">0/30 full</span>
            </div>
            <div style="display:flex;gap:10px;font-size:10px;color:#94a3b8;margin-bottom:6px;">
              <span><b style="color:#00FF88;">■</b> Full (5/5)</span>
              <span><b style="color:#fde047;">■</b> Sebagian</span>
              <span><b style="color:#475569;">■</b> Kosong</span>
            </div>
            <div id="ms-calendar-30d" class="ms-cal-grid"></div>
          </div>
        </div>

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

        <div id="ms-panel-dzikir" style="display:none;"></div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('ms-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });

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
    document.getElementById('ms-city-save').onclick = () => {
      setCity(cityInput.value);
      fetchPrayerTimes();
    };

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

    const dzPanel = document.getElementById('ms-panel-dzikir');
    dzPanel.innerHTML = DZIKIR_LIST.map(item => `
      <div style="background:#0f1b14;border:1px solid #1a3827;border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <div style="font-size:12px;font-weight:700;color:#00FF88;">${item.title}</div>
          <span style="font-size:10px;color:#00FF88;background:rgba(0,255,136,0.12);padding:2px 8px;border-radius:99px;white-space:nowrap;">${item.source}</span>
        </div>
        <div style="font-size:18px;line-height:2;text-align:right;direction:rtl;color:#f8fafc;margin-bottom:6px;">${item.arab}</div>
        <div style="font-size:11px;font-style:italic;color:#cbd5e1;margin-bottom:4px;">${item.latin}</div>
        <div style="font-size:11px;color:#94a3b8;line-height:1.5;">${item.arti}</div>
      </div>
    `).join('');
  }

  // --- Modal Donasi / Sedekah Amanah ---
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
            <div style="font-size:18px;font-weight:800;color:#00FF88;">Donasi & Sedekah</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">Platform resmi & amanah — mulai dari nominal receh</div>
          </div>
          <button id="dn-close" type="button" style="background:none;border:none;color:#94a3b8;font-size:24px;cursor:pointer;line-height:1;">&times;</button>
        </div>

        <div style="background:rgba(0,255,136,0.08);border:1px solid rgba(0,255,136,0.25);border-radius:12px;padding:10px 12px;margin-bottom:14px;font-size:11px;color:#d1fae5;line-height:1.5;">
          Sisihkan sebagian rezeki atau profit trading harian untuk sedekah. Semua tautan di bawah mengarah langsung ke platform resmi & terdaftar.
        </div>

        <div>
          ${DONASI_LIST.map(item => `
            <a href="${item.url}" target="_blank" rel="noopener noreferrer" class="dn-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <span style="font-size:14px;font-weight:800;color:#f8fafc;">${item.name}</span>
                <span style="font-size:10px;font-weight:700;color:#00FF88;background:rgba(0,255,136,0.12);padding:3px 8px;border-radius:99px;">Buka ↗</span>
              </div>
              <div style="font-size:11px;font-weight:600;color:#00FF88;margin-bottom:3px;">${item.tag}</div>
              <div style="font-size:11px;color:#94a3b8;line-height:1.4;">${item.desc}</div>
            </a>
          `).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    document.getElementById('dn-close').onclick = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
  }

  let latestTimings = {};

  function renderCalendar30d(allData) {
    const calEl = document.getElementById('ms-calendar-30d');
    const sumEl = document.getElementById('ms-30d-summary');
    if (!calEl) return;

    const today = new Date();
    const todayKey = formatKey(today);
    let fullDays = 0;
    let html = '';

    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const k = formatKey(d);
      const rec = allData[k] || {};
      const done = PRAYER_KEYS.filter(p => rec[p.key]).length;
      if (done === 5) fullDays++;

      let cls = 'ms-cal-cell';
      if (done === 5) cls += ' full';
      else if (done > 0) cls += ' partial';
      if (k === todayKey) cls += ' today';

      const dayNum = d.getDate();
      html += `<div class="${cls}" title="${k}: ${done}/5 sholat"><span>${dayNum}</span><span style="font-size:8px;opacity:0.85;">${done}/5</span></div>`;
    }

    calEl.innerHTML = html;
    if (sumEl) sumEl.textContent = `${fullDays}/30 full`;
  }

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
    renderCalendar30d(allData);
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
    injectMuslimModal();
    document.getElementById('muslim-modal').classList.add('open');
    renderPrayers();
    fetchPrayerTimes();
  };

  window.openDonasiModal = function () {
    injectDonasiModal();
    document.getElementById('donasi-modal').classList.add('open');
  };

  // --- Otomatis Sisipkan Tombol "Muslim" & "Donasi" dengan Ikon Unik ---
  function cloneMenuTile(simTile, id, labelText, svgHtml, onClickFn) {
    if (document.getElementById(id)) return;
    const clone = simTile.cloneNode(true);
    clone.id = id;
    clone.removeAttribute('onclick');

    // Ganti teks "Simulasi"
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent.trim() === 'Simulasi') {
        node.textContent = labelText;
      }
    }

    // Ganti seluruh elemen SVG/ikon agar 100% berbeda dari Simulasi
    const oldIcon = clone.querySelector('svg, i');
    if (oldIcon) {
      const wrapper = document.createElement('span');
      wrapper.innerHTML = svgHtml;
      oldIcon.replaceWith(wrapper.firstElementChild);
    }

    clone.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onClickFn();
    };

    simTile.parentElement.appendChild(clone);
  }

  function injectMenuButtons() {
    if (document.getElementById('btn-menu-muslim') && document.getElementById('btn-menu-donasi')) {
      return true;
    }

    const allLabels = Array.from(document.querySelectorAll('button, a, div, span'))
      .filter(el => el.children.length === 0 && el.textContent.trim() === 'Simulasi');
    const simLabel = allLabels[allLabels.length - 1];
    if (!simLabel) return false;

    const simTile = simLabel.closest('button') || simLabel.closest('a') || simLabel.parentElement;
    if (!simTile || !simTile.parentElement) return false;

    // 1. Ikon Bulan Sabit untuk Muslim
    cloneMenuTile(
      simTile,
      'btn-menu-muslim',
      'Muslim',
      '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="color:#ffffff;"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
      window.openMuslimModal
    );

    // 2. Ikon Hati untuk Donasi
    cloneMenuTile(
      simTile,
      'btn-menu-donasi',
      'Donasi',
      '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style="color:#ffffff;"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
      window.openDonasiModal
    );

    return true;
  }

  injectMenuButtons();
  const observer = new MutationObserver(() => {
    if (injectMenuButtons()) observer.disconnect();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  let tries = 0;
  const timer = setInterval(() => {
    tries++;
    if (injectMenuButtons() || tries > 20) clearInterval(timer);
  }, 500);
})();
