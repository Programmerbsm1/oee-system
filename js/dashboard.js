import { apiGet, showDialog } from "./api.js";

let currentAppState = null;
let chartDailyInstance = null;
let chartWeeklyInstance = null;
let chartMonthlyInstance = null;
let chartBigLossesInstance = null;
let chartKetLossesInstance = null;

let latestDashboardData = null;
let selectedLossCategory = null;
let activeCardKey = null;

// Plugin menampilkan angka total menit tepat di atas setiap batang grafik
const barValueLabelPlugin = {
  id: "barValueLabelPlugin",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      if (dataset.type && dataset.type !== "bar") return;
      if (chart.config.type !== "bar" && !dataset.type) return;
      if (dataset.hideBarLabel) return;

      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;

      ctx.save();
      ctx.font = "700 11px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#18191D";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";

      meta.data.forEach((bar, index) => {
        const val = dataset.data[index];
        if (val === null || val === undefined) return;
        const formatted = Number(val).toLocaleString("id-ID", { maximumFractionDigits: 2 });
        ctx.fillText(formatted, bar.x, bar.y - 4);
      });
      ctx.restore();
    });
  }
};

// Fungsi Download PNG untuk tiap section (elemen dengan class .no-export otomatis disembunyikan saat capture)
async function downloadSectionAsPng(elementId, filenamePrefix) {
  const targetEl = document.getElementById(elementId);
  if (!targetEl) return;

  if (typeof html2canvas === "undefined") {
    await showDialog({
      title: "Library Belum Siap",
      message: "Library export PNG belum termuat. Silakan refresh halaman terlebih dahulu."
    });
    return;
  }

  const divCode = currentAppState?.activeDivisi || "OEE";
  const areaVal = document.getElementById("fltArea")?.value;
  const areaTag = areaVal && areaVal !== "ALL" ? `_${areaVal}` : "";
  const fileName = `${filenamePrefix}_${divCode}${areaTag}.png`;

  try {
    const canvas = await html2canvas(targetEl, {
      scale: 2,
      backgroundColor: "#FFFFFF",
      useCORS: true,
      ignoreElements: (el) => el.classList && el.classList.contains("no-export")
    });
    const link = document.createElement("a");
    link.download = fileName;
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (err) {
    await showDialog({
      title: "Gagal Export PNG",
      message: "Terjadi kendala saat membuat gambar laporan: " + err.message
    });
  }
}

export async function initDashboard(appState) {
  currentAppState = appState;
  selectedLossCategory = null;
  activeCardKey = appState.activeDivisi === "SPC_ADD" ? "SPC_ADD::SPC" : appState.activeDivisi;

  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const divNama = appState.initData?.divisionInfo?.nama || appState.activeDivisi;

  container.innerHTML = `
    <style>
      .db-section-box {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 16px;
        padding: 18px 20px;
        margin-bottom: 18px;
      }
      .db-div-hero-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
        gap: 12px;
      }
      .db-div-hero-card {
        background: #18191D;
        border: 2px solid #27272A;
        border-radius: 14px;
        padding: 16px 18px;
        color: #FFFFFF;
        cursor: pointer;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .db-div-hero-card:hover {
        transform: translateY(-2px);
        border-color: #F59E0B;
      }
      .db-div-hero-card.active-div-card {
        border-color: #F59E0B;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.25);
      }
      .db-div-hero-label {
        font-size: 0.76rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: #FBBF24;
        margin-bottom: 6px;
      }
      .db-div-hero-val {
        font-size: 1.9rem;
        font-weight: 800;
        line-height: 1.1;
        color: #FFFFFF;
      }
      .db-sub-kpi-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 12px;
        margin-top: 14px;
      }
      @media (max-width: 1100px) {
        .db-sub-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 600px) {
        .db-sub-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .db-kpi-card {
        background: #F9FAFB;
        border: 1px solid #E5E7EB;
        border-radius: 12px;
        padding: 14px 16px;
      }
      .db-kpi-title {
        font-size: 0.73rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        color: #6B7280;
        margin-bottom: 5px;
      }
      .db-kpi-num {
        font-size: 1.45rem;
        font-weight: 800;
        color: #111827;
        margin-bottom: 3px;
      }
      .db-kpi-desc {
        font-size: 0.72rem;
        color: #6B7280;
      }
      .db-filter-bar {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 12px;
        align-items: end;
      }
      @media (max-width: 1100px) {
        .db-filter-bar { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 600px) {
        .db-filter-bar { grid-template-columns: 1fr; }
      }
      .db-filter-item label {
        display: block;
        font-size: 0.76rem;
        font-weight: 700;
        color: #4B5563;
        margin-bottom: 5px;
      }
      .db-filter-item select, .db-search-input {
        width: 100%;
        height: 40px;
        padding: 0 10px;
        font-size: 0.86rem;
        font-weight: 600;
        color: #111827;
        border: 1.5px solid #D1D5DB;
        border-radius: 9px;
        background: #FFFFFF;
      }
      .db-trends-stack {
        display: grid;
        grid-template-columns: 1fr;
        gap: 18px;
        margin-bottom: 18px;
      }
      .chart-canvas-wide {
        position: relative;
        height: 290px;
        width: 100%;
      }
      .btn-png-export {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 12px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #18191D;
        background: #F3F4F6;
        border: 1px solid #D1D5DB;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .btn-png-export:hover {
        background: #FEF3C7;
        border-color: #F59E0B;
        color: #92400E;
      }
      .active-cat-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: #18191D;
        color: #FBBF24;
        padding: 5px 13px;
        border-radius: 999px;
        font-size: 0.78rem;
        font-weight: 800;
      }
      .db-table-wrap {
        overflow-x: auto;
        border: 1px solid #E5E7EB;
        border-radius: 10px;
        margin-top: 14px;
      }
      .db-data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.85rem;
      }
      .db-data-table th {
        background: #18191D;
        color: #FFFFFF;
        padding: 10px 14px;
        text-align: left;
        font-size: 0.75rem;
        font-weight: 800;
        text-transform: uppercase;
      }
      .db-data-table td {
        padding: 10px 14px;
        border-bottom: 1px solid #F3F4F6;
        color: #111827;
      }
      .db-data-table tr:hover td {
        background: #FFFBEB;
      }
      .badge-loss-cat {
        display: inline-block;
        padding: 3px 9px;
        border-radius: 6px;
        font-size: 0.74rem;
        font-weight: 800;
        background: #FEF3C7;
        color: #92400E;
        border: 1px solid #F59E0B;
      }
    </style>

    <!-- HEADER -->
    <div class="page-header-row">
      <div>
        <h1 class="page-title" id="dbPageTitle">Dashboard OEE — Divisi ${divNama}</h1>
        <p class="page-subtitle">Monitoring efektivitas produksi dan analisis 8 Big Losses.</p>
      </div>
      <button type="button" id="btnRefreshDb" class="btn btn-amber">Muat Ulang Data</button>
    </div>

    <!-- SECTION 1: OVERALL OEE PER DIVISI + METRIK DETAIL -->
    <div id="secOverallOee" class="db-section-box">
      <div class="card-header-flex" style="margin-bottom:14px;">
        <h2 class="card-title" id="secOverallTitle">Overall Performance — ${divNama}</h2>
        <button type="button" class="btn-png-export no-export" data-export-id="secOverallOee" data-export-name="Overall_OEE">
          <span>Download PNG</span>
        </button>
      </div>

      <div id="divHeroCardsContainer" class="db-div-hero-grid"></div>

      <div class="db-sub-kpi-grid">
        <div class="db-kpi-card">
          <div class="db-kpi-title">Availability (AR)</div>
          <div class="db-kpi-num" id="dbValAr">0%</div>
          <div class="db-kpi-desc">OT / LT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Performance (PR)</div>
          <div class="db-kpi-num" id="dbValPr">0%</div>
          <div class="db-kpi-desc">NOT / OT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Quality (QR)</div>
          <div class="db-kpi-num" id="dbValQr">0%</div>
          <div class="db-kpi-desc">VOT / NOT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Total Output</div>
          <div class="db-kpi-num" id="dbValOutput">0 kg</div>
          <div class="db-kpi-desc">Akumulasi produksi</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Total Waste</div>
          <div class="db-kpi-num" id="dbValWaste">0 kg</div>
          <div class="db-kpi-desc">Akumulasi residu</div>
        </div>
      </div>
    </div>

    <!-- BAR FILTER -->
    <div class="card" style="margin-bottom:18px;">
      <div class="db-filter-bar">
        <div class="db-filter-item">
          <label for="fltBulan">Bulan</label>
          <select id="fltBulan"><option value="ALL">Semua Bulan</option></select>
        </div>
        <div class="db-filter-item">
          <label for="fltWeek">Week</label>
          <select id="fltWeek"><option value="ALL">Semua Week</option></select>
        </div>
        <div class="db-filter-item" id="wrapFltArea">
          <label for="fltArea">Area</label>
          <select id="fltArea"><option value="ALL">Semua Area</option></select>
        </div>
        <div class="db-filter-item">
          <label for="fltMesin">Mesin</label>
          <select id="fltMesin"><option value="ALL">Semua Mesin</option></select>
        </div>
        <div class="db-filter-item">
          <label for="fltShift">Shift</label>
          <select id="fltShift">
            <option value="ALL">Semua Shift</option>
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
        </div>
        <div class="db-filter-item">
          <button type="button" id="btnResetFilter" class="btn btn-soft btn-block" style="height:40px;">Reset Filter</button>
        </div>
      </div>
    </div>

    <!-- SECTION 2, 3, 4: GRAFIK TREN MEMANJANG SATU-SATU (HARIAN, MINGGUAN, BULANAN) -->
    <div class="db-trends-stack">
      <div id="secTrendDaily" class="db-section-box" style="margin-bottom:0;">
        <div class="card-header-flex">
          <h2 class="card-title">Tren Harian (OEE & Output)</h2>
          <button type="button" class="btn-png-export no-export" data-export-id="secTrendDaily" data-export-name="Tren_Harian">
            <span>Download PNG</span>
          </button>
        </div>
        <div class="chart-canvas-wide">
          <canvas id="chartTrendDaily"></canvas>
        </div>
      </div>

      <div id="secTrendWeekly" class="db-section-box" style="margin-bottom:0;">
        <div class="card-header-flex">
          <h2 class="card-title">Tren Mingguan (OEE & Output)</h2>
          <button type="button" class="btn-png-export no-export" data-export-id="secTrendWeekly" data-export-name="Tren_Mingguan">
            <span>Download PNG</span>
          </button>
        </div>
        <div class="chart-canvas-wide">
          <canvas id="chartTrendWeekly"></canvas>
        </div>
      </div>

      <div id="secTrendMonthly" class="db-section-box" style="margin-bottom:0;">
        <div class="card-header-flex">
          <h2 class="card-title">Tren Bulanan (OEE & Output)</h2>
          <button type="button" class="btn-png-export no-export" data-export-id="secTrendMonthly" data-export-name="Tren_Bulanan">
            <span>Download PNG</span>
          </button>
        </div>
        <div class="chart-canvas-wide">
          <canvas id="chartTrendMonthly"></canvas>
        </div>
      </div>
    </div>

    <!-- SECTION 5: 8 BIG LOSSES (KLIK BATANG UNTUK FILTER BAWAH) -->
    <div id="secEightBigLosses" class="db-section-box">
      <div class="card-header-flex" style="flex-wrap:wrap; gap:10px;">
        <div>
          <h2 class="card-title">8 Big Losses — Total Menit menurut Tipe Losses</h2>
          <p class="no-export" style="font-size:0.78rem; color:#6B7280; margin:2px 0 0;">Klik salah satu batang kategori loss untuk menyaring rincian keterangan di bawah.</p>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <div id="selectedLossBadgeWrap" class="hidden" style="display:flex; align-items:center; gap:8px;">
            <span class="active-cat-pill" id="selectedLossBadgeText">Filter: -</span>
            <button type="button" id="btnClearLossCategory" class="btn btn-soft no-export" style="min-height:32px; padding:2px 12px; font-size:0.78rem;">Tampilkan Semua</button>
          </div>
          <button type="button" class="btn-png-export no-export" data-export-id="secEightBigLosses" data-export-name="8_Big_Losses">
            <span>Download PNG</span>
          </button>
        </div>
      </div>
      <div class="chart-canvas-wide">
        <canvas id="chartEightBigLosses"></canvas>
      </div>
    </div>

    <!-- SECTION 6: TOTAL MENIT MENURUT KETERANGAN & TABEL RINCIAN ALOKASI -->
    <div id="secKeteranganLosses" class="db-section-box" style="margin-bottom:40px;">
      <div class="card-header-flex" style="flex-wrap:wrap; gap:10px;">
        <h2 class="card-title" id="ketChartTitle">Total Menit menurut Keterangan Losses (Semua Kategori)</h2>
        <div class="no-export" style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <input type="text" id="dbKetSearch" class="db-search-input" placeholder="Cari keterangan loss..." style="width:220px;">
          <button type="button" id="btnExportLossCsv" class="btn btn-dark" style="height:36px; font-size:0.8rem;">Export CSV</button>
          <button type="button" class="btn-png-export" data-export-id="secKeteranganLosses" data-export-name="Keterangan_Losses">
            <span>Download PNG</span>
          </button>
        </div>
      </div>

      <div class="chart-canvas-wide" style="margin-bottom:18px;">
        <canvas id="chartKetLosses"></canvas>
      </div>

      <div class="db-table-wrap" id="dbLossKetTableWrap"></div>
    </div>
  `;

  // Pasang tombol Download PNG untuk semua section
  container.querySelectorAll(".btn-png-export").forEach((btn) => {
    btn.addEventListener("click", () => {
      downloadSectionAsPng(btn.dataset.exportId, btn.dataset.exportName);
    });
  });

  ["fltBulan", "fltWeek", "fltArea", "fltMesin", "fltShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => fetchAndRenderDashboard(false));
  });

  document.getElementById("btnResetFilter")?.addEventListener("click", () => {
    ["fltBulan", "fltWeek", "fltArea", "fltMesin", "fltShift"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "ALL";
    });
    selectedLossCategory = null;
    updateSelectedCategoryUI();
    fetchAndRenderDashboard(false);
  });

  document.getElementById("btnRefreshDb")?.addEventListener("click", () => fetchAndRenderDashboard(true));

  document.getElementById("btnClearLossCategory")?.addEventListener("click", () => {
    selectedLossCategory = null;
    updateSelectedCategoryUI();
    renderEightBigLossesChart(latestDashboardData?.eightBigLosses || []);
    renderKeteranganSection();
  });

  document.getElementById("dbKetSearch")?.addEventListener("input", renderKeteranganSection);
  document.getElementById("btnExportLossCsv")?.addEventListener("click", exportLossKeteranganCsv);

  await fetchAndRenderDashboard(true);
}

async function fetchAndRenderDashboard(populateOptions) {
  const fltBulan = document.getElementById("fltBulan")?.value || "ALL";
  const fltWeek = document.getElementById("fltWeek")?.value || "ALL";
  const fltArea = document.getElementById("fltArea")?.value || "ALL";
  const fltMesin = document.getElementById("fltMesin")?.value || "ALL";
  const fltShift = document.getElementById("fltShift")?.value || "ALL";

  try {
    const res = await apiGet(
      {
        action: "dashboard",
        divisi: currentAppState.activeDivisi,
        bulan: fltBulan,
        week: fltWeek,
        area: fltArea,
        mesin: fltMesin,
        shift: fltShift
      },
      "Memuat analitik OEE..."
    );

    latestDashboardData = res.data;

    const divTitle = latestDashboardData.divisionName || currentAppState.activeDivisi;
    const areaSuffix = fltArea && fltArea !== "ALL" ? ` (${fltArea})` : "";
    const pageTitleEl = document.getElementById("dbPageTitle");
    const overallTitleEl = document.getElementById("secOverallTitle");
    if (pageTitleEl) pageTitleEl.textContent = `Dashboard OEE — Divisi ${divTitle}${areaSuffix}`;
    if (overallTitleEl) overallTitleEl.textContent = `Overall Performance — ${divTitle}${areaSuffix}`;

    if (populateOptions && latestDashboardData?.filters) {
      populateFilterSelect("fltBulan", latestDashboardData.filters.bulanList, "Semua Bulan");
      populateFilterSelect("fltWeek", latestDashboardData.filters.weekList, "Semua Week", "Week ");
      populateFilterSelect("fltMesin", latestDashboardData.filters.mesinList, "Semua Mesin");

      const areas = latestDashboardData.filters.areaList || [];
      const wrapArea = document.getElementById("wrapFltArea");
      if (areas.length > 1) {
        if (wrapArea) wrapArea.style.display = "";
        populateFilterSelect("fltArea", areas, "Semua Area");
        if (fltArea && fltArea !== "ALL") {
          document.getElementById("fltArea").value = fltArea;
        }
      } else {
        if (wrapArea) wrapArea.style.display = "none";
      }
    }

    renderDivisionHeroCards(latestDashboardData.divisionCards || []);
    renderSubKpiCards(latestDashboardData.summary);
    renderTrendCharts(latestDashboardData);
    renderEightBigLossesChart(latestDashboardData.eightBigLosses || []);
    updateSelectedCategoryUI();
    renderKeteranganSection();
  } catch (err) {
    await showDialog({
      title: "Gagal Memuat Dashboard",
      message: err.message
    });
  }
}

function populateFilterSelect(selectId, items, allLabel, prefix = "") {
  const sel = document.getElementById(selectId);
  if (!sel) return;
  const currentVal = sel.value;
  let html = `<option value="ALL">${allLabel}</option>`;
  (items || []).forEach((item) => {
    html += `<option value="${item}">${prefix}${item}</option>`;
  });
  sel.innerHTML = html;
  if ([...sel.options].some((o) => o.value === currentVal)) {
    sel.value = currentVal;
  }
}

function formatNumID(num, decimals = 1) {
  return Number(num || 0).toLocaleString("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

// Kartu Overall OEE paling atas (tanpa keterangan di bawah angkanya, SPC & ADDITIVE terpisah)
function renderDivisionHeroCards(cards) {
  const wrap = document.getElementById("divHeroCardsContainer");
  if (!wrap) return;

  const currentArea = document.getElementById("fltArea")?.value || "ALL";

  wrap.innerHTML = cards.map((c) => {
    let isActive = false;
    if (c.kode === currentAppState.activeDivisi) {
      if (c.kode === "SPC_ADD") {
        isActive = (currentArea === "ALL" && c.areaFilter === "SPC") || (currentArea.toUpperCase() === c.areaFilter.toUpperCase());
      } else {
        isActive = true;
      }
    }

    return `
      <div class="db-div-hero-card ${isActive ? "active-div-card" : ""}"
           data-div-kode="${c.kode}"
           data-area-filter="${c.areaFilter || "ALL"}">
        <div class="db-div-hero-label">OVERALL OEE — ${c.nama}</div>
        <div class="db-div-hero-val">${formatNumID(c.oee, 2)}%</div>
      </div>
    `;
  }).join("");

  // Klik kartu divisi di SUPER_ADMIN: langsung ganti divisi & area di dalam dashboard tanpa reset tab
  if (latestDashboardData?.isSuperAdmin) {
    wrap.querySelectorAll(".db-div-hero-card").forEach((cardEl) => {
      cardEl.addEventListener("click", async () => {
        const targetKode = cardEl.dataset.divKode;
        const targetArea = cardEl.dataset.areaFilter || "ALL";
        if (!targetKode) return;

        currentAppState.activeDivisi = targetKode;
        selectedLossCategory = null;

        // Sinkronkan dropdown divisi di topbar tanpa memicu reload shell penuh
        const divSelector = document.getElementById("divisionSelector");
        if (divSelector) divSelector.value = targetKode;

        // Reset filter bulan/week/mesin/shift dan pasang filter area jika SPC atau Additive
        ["fltBulan", "fltWeek", "fltMesin", "fltShift"].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = "ALL";
        });
        const fltAreaEl = document.getElementById("fltArea");
        if (fltAreaEl) {
          if (targetArea !== "ALL") {
            fltAreaEl.innerHTML = `<option value="ALL">Semua Area</option><option value="${targetArea}">${targetArea}</option>`;
            fltAreaEl.value = targetArea;
          } else {
            fltAreaEl.value = "ALL";
          }
        }

        await fetchAndRenderDashboard(true);
      });
    });
  }
}

function renderSubKpiCards(summary) {
  if (!summary) return;
  document.getElementById("dbValAr").textContent = `${formatNumID(summary.availability, 2)}%`;
  document.getElementById("dbValPr").textContent = `${formatNumID(summary.performance, 2)}%`;
  document.getElementById("dbValQr").textContent = `${formatNumID(summary.quality, 2)}%`;
  document.getElementById("dbValOutput").textContent = `${formatNumID(summary.totalOutput, 1)} kg`;
  document.getElementById("dbValWaste").textContent = `${formatNumID(summary.totalWaste, 1)} kg`;
}

function buildOeeOutputTrendChart(canvasId, oldInstance, dataPoints) {
  const ctx = document.getElementById(canvasId)?.getContext("2d");
  if (!ctx) return null;
  if (oldInstance) oldInstance.destroy();

  return new Chart(ctx, {
    data: {
      labels: dataPoints.map((d) => d.label),
      datasets: [
        {
          type: "line",
          label: "OEE (%)",
          data: dataPoints.map((d) => d.oee),
          borderColor: "#18191D",
          backgroundColor: "#18191D",
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.25,
          yAxisID: "y"
        },
        {
          type: "bar",
          label: "Output (kg)",
          data: dataPoints.map((d) => d.output),
          backgroundColor: "rgba(245, 158, 11, 0.82)",
          borderRadius: 6,
          hideBarLabel: true,
          yAxisID: "y1"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        y: {
          type: "linear",
          position: "left",
          beginAtZero: true,
          suggestedMax: 100,
          title: { display: true, text: "OEE (%)" }
        },
        y1: {
          type: "linear",
          position: "right",
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          title: { display: true, text: "Output (kg)" }
        }
      }
    }
  });
}

function renderTrendCharts(data) {
  if (typeof Chart === "undefined" || !data) return;
  chartDailyInstance = buildOeeOutputTrendChart("chartTrendDaily", chartDailyInstance, data.trendDaily || []);
  chartWeeklyInstance = buildOeeOutputTrendChart("chartTrendWeekly", chartWeeklyInstance, data.trendWeekly || []);
  chartMonthlyInstance = buildOeeOutputTrendChart("chartTrendMonthly", chartMonthlyInstance, data.trendMonthly || []);
}

function renderEightBigLossesChart(bigLosses) {
  const ctx = document.getElementById("chartEightBigLosses")?.getContext("2d");
  if (!ctx) return;
  if (chartBigLossesInstance) chartBigLossesInstance.destroy();

  const labels = bigLosses.map((item) => item.kategori);
  const values = bigLosses.map((item) => item.menit);

  // Warna selaras tema: Amber (#F59E0B) untuk normal, Dark Charcoal (#18191D) untuk yang dipilih
  const barColors = labels.map((cat) => {
    if (!selectedLossCategory) return "#F59E0B";
    return selectedLossCategory === cat ? "#18191D" : "rgba(245, 158, 11, 0.25)";
  });

  chartBigLossesInstance = new Chart(ctx, {
    type: "bar",
    plugins: [barValueLabelPlugin],
    data: {
      labels,
      datasets: [
        {
          label: "Total Menit",
          data: values,
          backgroundColor: barColors,
          borderRadius: 7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (event, elements) => {
        if (!elements || elements.length === 0) return;
        const idx = elements[0].index;
        const clickedCat = labels[idx];
        selectedLossCategory = (selectedLossCategory === clickedCat) ? null : clickedCat;
        updateSelectedCategoryUI();
        renderEightBigLossesChart(bigLosses);
        renderKeteranganSection();
      },
      plugins: {
        legend: { display: false }
      },
      layout: {
        padding: { top: 24 }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: { display: true, text: "Menit" }
        }
      }
    }
  });
}

function updateSelectedCategoryUI() {
  const wrap = document.getElementById("selectedLossBadgeWrap");
  const badgeText = document.getElementById("selectedLossBadgeText");
  const titleEl = document.getElementById("ketChartTitle");

  if (!wrap || !badgeText || !titleEl) return;

  if (selectedLossCategory) {
    wrap.classList.remove("hidden");
    wrap.style.display = "flex";
    badgeText.textContent = `Kategori Aktif: ${selectedLossCategory}`;
    titleEl.textContent = `Total Menit menurut Keterangan — ${selectedLossCategory}`;
  } else {
    wrap.classList.add("hidden");
    wrap.style.display = "none";
    titleEl.textContent = "Total Menit menurut Keterangan Losses (Semua Kategori)";
  }
}

function getFilteredKeteranganRows() {
  if (!latestDashboardData) return [];
  const allRows = latestDashboardData.lossKeteranganList || [];
  const searchQuery = (document.getElementById("dbKetSearch")?.value || "").trim().toLowerCase();

  return allRows.filter((row) => {
    if (selectedLossCategory && row.kategori !== selectedLossCategory) return false;
    if (searchQuery && !row.keterangan.toLowerCase().includes(searchQuery) && !row.kategori.toLowerCase().includes(searchQuery)) {
      return false;
    }
    return true;
  });
}

function renderKeteranganSection() {
  const filteredRows = getFilteredKeteranganRows();

  const ctxKet = document.getElementById("chartKetLosses")?.getContext("2d");
  if (ctxKet) {
    if (chartKetLossesInstance) chartKetLossesInstance.destroy();

    const mergedMap = {};
    filteredRows.forEach((r) => {
      mergedMap[r.keterangan] = (mergedMap[r.keterangan] || 0) + r.menit;
    });
    const sortedKet = Object.entries(mergedMap)
      .map(([keterangan, menit]) => ({ keterangan, menit: Number(menit.toFixed(2)) }))
      .sort((a, b) => b.menit - a.menit);

    let chartItems = sortedKet.slice(0, 18);
    if (sortedKet.length > 18) {
      const lainnyaSum = sortedKet.slice(18).reduce((acc, cur) => acc + cur.menit, 0);
      chartItems.push({ keterangan: "Lainnya", menit: Number(lainnyaSum.toFixed(2)) });
    }

    chartKetLossesInstance = new Chart(ctxKet, {
      type: "bar",
      plugins: [barValueLabelPlugin],
      data: {
        labels: chartItems.map((i) => i.keterangan),
        datasets: [
          {
            label: "Total Menit",
            data: chartItems.map((i) => i.menit),
            backgroundColor: chartItems.map((i) => (i.keterangan === "Lainnya" ? "#9CA3AF" : "#18191D")),
            hoverBackgroundColor: "#F59E0B",
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        layout: { padding: { top: 24 } },
        scales: {
          x: {
            ticks: { maxRotation: 35, minRotation: 20, font: { size: 11 } }
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: "Menit" }
          }
        }
      }
    });
  }

  const tableWrap = document.getElementById("dbLossKetTableWrap");
  if (!tableWrap) return;

  if (filteredRows.length === 0) {
    tableWrap.innerHTML = `<div style="padding:24px; text-align:center; color:#6B7280; font-weight:600;">Tidak ada data keterangan loss untuk kategori/filter ini.</div>`;
    return;
  }

  const totalMenitFiltered = filteredRows.reduce((sum, r) => sum + r.menit, 0);

  tableWrap.innerHTML = `
    <table class="db-data-table">
      <thead>
        <tr>
          <th style="width:52px;">No</th>
          <th style="width:170px;">Tipe Losses</th>
          <th>Keterangan Kegiatan</th>
          <th style="width:130px; text-align:right;">Frekuensi</th>
          <th style="width:160px; text-align:right;">Total Menit</th>
          <th style="width:120px; text-align:right;">Proporsi</th>
        </tr>
      </thead>
      <tbody>
        ${filteredRows.map((r, idx) => {
          const pct = totalMenitFiltered > 0 ? (r.menit / totalMenitFiltered) * 100 : 0;
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><span class="badge-loss-cat">${r.kategori}</span></td>
              <td><strong>${r.keterangan}</strong></td>
              <td style="text-align:right;">${r.frekuensi}x</td>
              <td style="text-align:right;"><strong>${formatNumID(r.menit, r.menit % 1 === 0 ? 0 : 2)} mnt</strong></td>
              <td style="text-align:right;">${formatNumID(pct, 1)}%</td>
            </tr>
          `;
        }).join("")}
      </tbody>
      <tfoot>
        <tr style="background:#FFFBEB; font-weight:800;">
          <td colspan="4" style="text-align:right;">TOTAL ALOKASI WAKTU</td>
          <td style="text-align:right; color:#B45309;">${formatNumID(totalMenitFiltered, totalMenitFiltered % 1 === 0 ? 0 : 2)} mnt</td>
          <td style="text-align:right;">100,0%</td>
        </tr>
      </tfoot>
    </table>
  `;
}

function exportLossKeteranganCsv() {
  const rows = getFilteredKeteranganRows();
  if (!rows.length) return;

  const divCode = currentAppState.activeDivisi || "OEE";
  const catSuffix = selectedLossCategory ? `_${selectedLossCategory.replace(/\s+/g, "_")}` : "";
  const filename = `8_Big_Losses_${divCode}${catSuffix}.csv`;

  const csvLines = [
    ["Tipe Losses", "Keterangan Kegiatan", "Frekuensi", "Total Menit"].join(",")
  ];
  rows.forEach((r) => {
    const safeKet = `"${String(r.keterangan || "").replace(/"/g, '""')}"`;
    csvLines.push([r.kategori, safeKet, r.frekuensi, r.menit].join(","));
  });

  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
