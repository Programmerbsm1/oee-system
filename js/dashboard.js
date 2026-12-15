import { apiGet, showDialog } from "./api.js";

let currentAppState = null;
let rawPayload = null;
let selectedAreaScope = "ALL";
let selectedLossCategory = null;

let chartDaily = null;
let chartWeekly = null;
let chartMonthly = null;
let chartBigLosses = null;
let chartKetLosses = null;

const EIGHT_BIG_LOSSES_ORDER = [
  "START UP",
  "CHANGE JIG",
  "SPEED LOSS",
  "DEFECT LOSS",
  "OTHER LOSS",
  "FAILURE",
  "SETUP LOSS",
  "MINOR STOP LOSS"
];

const BULAN_URUTAN = [
  "JAN", "FEB", "MAR", "APR", "MEI", "JUN",
  "JUL", "AGU", "SEP", "OKT", "NOV", "DES"
];

// Plugin menampilkan angka pada SETIAP titik garis & SETIAP batang grafik
const dataLabelsPlugin = {
  id: "dataLabelsPlugin",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;

      const isLine = dataset.type === "line";
      const isBar = dataset.type === "bar" || (!dataset.type && chart.config.type === "bar");

      meta.data.forEach((el, index) => {
        const rawVal = dataset.data[index];
        if (rawVal === null || rawVal === undefined) return;

        const num = Number(rawVal);
        const formatted = isLine
          ? `${num.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
          : num.toLocaleString("id-ID", { maximumFractionDigits: 1 });

        if (isLine) {
          ctx.font = "700 10px 'Plus Jakarta Sans', sans-serif";
          const textW = ctx.measureText(formatted).width;
          const padX = 5;
          const boxW = textW + padX * 2;
          const boxH = 16;
          const boxX = el.x - boxW / 2;
          const boxY = Math.max(4, el.y - boxH - 7);

          ctx.fillStyle = "#18191D";
          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(boxX, boxY, boxW, boxH, 4);
          } else {
            ctx.rect(boxX, boxY, boxW, boxH);
          }
          ctx.fill();

          ctx.fillStyle = "#FBBF24";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(formatted, el.x, boxY + boxH / 2);
        } else if (isBar) {
          ctx.font = "700 10.5px 'Plus Jakarta Sans', sans-serif";
          ctx.textAlign = "center";
          if (dataset.type === "bar") {
            if (el.height > 20) {
              ctx.fillStyle = "#18191D";
              ctx.textBaseline = "top";
              ctx.fillText(formatted, el.x, el.y + 5);
            }
          } else {
            ctx.fillStyle = "#111827";
            ctx.textBaseline = "bottom";
            ctx.fillText(formatted, el.x, el.y - 4);
          }
        }
      });
    });

    ctx.restore();
  }
};

async function downloadSectionAsPng(elementId, filePrefix) {
  const targetEl = document.getElementById(elementId);
  if (!targetEl) return;

  if (typeof html2canvas === "undefined") {
    await showDialog({
      title: "Library Export Belum Siap",
      message: "Silakan muat ulang halaman (Ctrl+Shift+R) agar library export gambar aktif."
    });
    return;
  }

  const divTag = getActiveDivisionLabel().replace(/[^a-zA-Z0-9]+/g, "_");
  const fileName = `${filePrefix}_${divTag}.png`;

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
      message: err.message
    });
  }
}

function getActiveDivisionLabel() {
  if (!rawPayload) return currentAppState?.activeDivisi || "OEE";
  if (rawPayload.divisionCode === "SPC_ADD" && selectedAreaScope !== "ALL") {
    return selectedAreaScope.toUpperCase();
  }
  return rawPayload.divisionName || rawPayload.divisionCode;
}

export async function initDashboard(appState) {
  currentAppState = appState;
  selectedLossCategory = null;
  selectedAreaScope = appState.activeDivisi === "SPC_ADD" ? "SPC" : "ALL";

  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const isSuperAdmin = appState.user?.role === "SUPER_ADMIN";

  container.innerHTML = `
    <style>
      @keyframes dbShimmer {
        0% { background-position: -600px 0; }
        100% { background-position: 600px 0; }
      }
      @keyframes dbStripeMove {
        0% { background-position: 0 0; }
        100% { background-position: 28px 0; }
      }
      @keyframes dbPulseDot {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.45); opacity: 0.45; }
      }
      @keyframes dbSpin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }

      /* TOMBOL MUAT ULANG DATA PROFESIONAL */
      .btn-sync-pro {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        height: 42px;
        padding: 0 18px;
        background: #18191D;
        color: #FFFFFF;
        border: 1.5px solid #2E3038;
        border-radius: 11px;
        font-size: 0.85rem;
        font-weight: 700;
        letter-spacing: 0.2px;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(24, 25, 29, 0.14);
        transition: all 0.18s ease;
        white-space: nowrap;
      }
      .btn-sync-pro:hover:not(:disabled) {
        background: #23252C;
        border-color: #F59E0B;
        color: #FBBF24;
        transform: translateY(-1px);
        box-shadow: 0 6px 16px rgba(24, 25, 29, 0.2);
      }
      .btn-sync-pro:disabled {
        opacity: 0.78;
        cursor: wait;
      }
      .btn-sync-pro svg {
        color: #F59E0B;
        flex-shrink: 0;
      }
      .btn-sync-pro.is-syncing svg {
        animation: dbSpin 0.85s linear infinite;
      }

      /* BANNER PROGRESS TELEMETRY NON-BLOCKING */
      .db-telemetry-bar {
        background: #18191D;
        color: #FFFFFF;
        border-radius: 14px;
        padding: 14px 18px;
        margin-bottom: 18px;
        border: 1px solid #2E3038;
        box-shadow: 0 8px 24px rgba(24, 25, 29, 0.12);
        transition: opacity 0.25s ease;
      }
      .db-telemetry-bar.hidden {
        display: none !important;
      }
      .db-telemetry-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        margin-bottom: 10px;
        flex-wrap: wrap;
      }
      .db-telemetry-status {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 0.84rem;
        font-weight: 600;
        color: #F3F4F6;
      }
      .db-live-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #F59E0B;
        animation: dbPulseDot 1.1s infinite ease-in-out;
        flex-shrink: 0;
      }
      .db-telemetry-meta {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .db-elapsed-pill {
        font-size: 0.75rem;
        font-weight: 700;
        color: #9CA3AF;
        background: #25272E;
        padding: 3px 9px;
        border-radius: 6px;
        font-variant-numeric: tabular-nums;
      }
      .db-telemetry-pct {
        color: #FBBF24;
        font-size: 0.98rem;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        min-width: 44px;
        text-align: right;
      }
      .db-progress-track {
        width: 100%;
        height: 7px;
        background: #27272A;
        border-radius: 999px;
        overflow: hidden;
      }
      .db-progress-fill {
        height: 100%;
        width: 0%;
        background-color: #F59E0B;
        background-image: linear-gradient(
          45deg,
          rgba(255, 255, 255, 0.22) 25%,
          transparent 25%,
          transparent 50%,
          rgba(255, 255, 255, 0.22) 50%,
          rgba(255, 255, 255, 0.22) 75%,
          transparent 75%,
          transparent
        );
        background-size: 28px 28px;
        animation: dbStripeMove 0.75s linear infinite;
        border-radius: 999px;
        transition: width 0.22s cubic-bezier(0.22, 1, 0.36, 1);
      }

      /* SKELETON SHIMMER UNTUK KARTU SAAT LOADING */
      .skeleton-box {
        background: #E5E7EB;
        background-image: linear-gradient(90deg, #E5E7EB 0px, #F3F4F6 80px, #E5E7EB 160px);
        background-size: 600px 100%;
        animation: dbShimmer 1.3s infinite linear;
        border-radius: 8px;
      }
      .skeleton-dark {
        background: #23252C;
        background-image: linear-gradient(90deg, #23252C 0px, #2E313A 80px, #23252C 160px);
        background-size: 600px 100%;
        animation: dbShimmer 1.3s infinite linear;
      }

      .db-section-box {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 16px;
        padding: 18px 20px;
        margin-bottom: 18px;
      }
      .db-section-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 14px;
      }

      /* GRID PRESISI 7 KARTU DIVISI (4 ATAS + 3 BAWAH SEIMBANG DI DESKTOP) */
      .db-all-div-grid {
        display: grid;
        grid-template-columns: repeat(12, minmax(0, 1fr));
        gap: 12px;
      }
      .db-all-div-card {
        grid-column: span 3; /* Default 4 kartu per baris */
        background: #18191D;
        border: 1.5px solid #27272A;
        border-radius: 13px;
        padding: 16px 18px;
        color: #FFFFFF;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        transition: transform 0.16s ease, border-color 0.16s ease;
      }
      .db-all-div-card:hover {
        transform: translateY(-2px);
        border-color: #F59E0B;
      }
      /* Jika total tepat 7 kartu: 4 di baris pertama, 3 kartu terakhir melebar penuh (span 4) */
      .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5) {
        grid-column: span 4;
      }
      @media (max-width: 1024px) {
        .db-all-div-card,
        .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5) {
          grid-column: span 4; /* 3 per baris di tablet */
        }
        .db-all-div-grid.is-seven .db-all-div-card:last-child {
          grid-column: span 12;
        }
      }
      @media (max-width: 640px) {
        .db-all-div-card,
        .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5),
        .db-all-div-grid.is-seven .db-all-div-card:last-child {
          grid-column: span 6; /* 2 per baris di HP */
        }
        .db-all-div-grid.is-seven .db-all-div-card:last-child {
          grid-column: span 12;
        }
      }
      .db-all-div-name {
        font-size: 0.74rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.55px;
        color: #FBBF24;
        margin-bottom: 6px;
      }
      .db-all-div-oee {
        font-size: 1.85rem;
        font-weight: 800;
        line-height: 1.1;
        color: #FFFFFF;
        font-variant-numeric: tabular-nums;
      }

      .db-div-selector-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .db-div-dropdown {
        height: 40px;
        padding: 0 14px;
        font-size: 0.88rem;
        font-weight: 700;
        color: #FFFFFF;
        background: #18191D;
        border: 1.5px solid #F59E0B;
        border-radius: 10px;
        cursor: pointer;
      }
      .db-kpi-5grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 12px;
      }
      @media (max-width: 1100px) {
        .db-kpi-5grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 600px) {
        .db-kpi-5grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .db-kpi-card {
        background: #F9FAFB;
        border: 1px solid #E5E7EB;
        border-radius: 13px;
        padding: 15px 16px;
      }
      .db-kpi-card.is-hero {
        background: #18191D;
        border-color: #18191D;
        color: #FFFFFF;
      }
      .db-kpi-title {
        font-size: 0.73rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        color: #6B7280;
        margin-bottom: 6px;
      }
      .db-kpi-card.is-hero .db-kpi-title {
        color: #FBBF24;
      }
      .db-kpi-num {
        font-size: 1.55rem;
        font-weight: 800;
        color: #111827;
        margin-bottom: 3px;
        font-variant-numeric: tabular-nums;
      }
      .db-kpi-card.is-hero .db-kpi-num {
        color: #FFFFFF;
      }
      .db-kpi-sub {
        font-size: 0.72rem;
        color: #6B7280;
      }
      .db-kpi-card.is-hero .db-kpi-sub {
        color: #D1D5DB;
      }
      .db-inline-filters {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .db-mini-select {
        height: 35px;
        padding: 0 10px;
        font-size: 0.81rem;
        font-weight: 600;
        color: #111827;
        background: #F9FAFB;
        border: 1px solid #D1D5DB;
        border-radius: 8px;
        cursor: pointer;
      }
      .db-mini-select:focus {
        outline: none;
        border-color: #F59E0B;
        background: #FFFFFF;
      }
      .btn-png-export {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 35px;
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
      .chart-canvas-wide {
        position: relative;
        height: 300px;
        width: 100%;
      }
      .active-cat-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: #18191D;
        color: #FBBF24;
        padding: 5px 12px;
        border-radius: 999px;
        font-size: 0.78rem;
        font-weight: 800;
      }
      @media (max-width: 640px) {
        .db-section-box { padding: 14px; }
        .chart-canvas-wide { height: 260px; }
        .btn-sync-pro { width: 100%; }
      }
    </style>

    <!-- HEADER UTAMA -->
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Dashboard OEE — PT Bukit Surya Mas</h1>
        <p class="page-subtitle">Analitik performa produksi, tren OEE & Output, serta 8 Big Losses.</p>
      </div>
      <button type="button" id="btnRefreshDb" class="btn-sync-pro">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="23 4 23 10 17 10"></polyline>
          <polyline points="1 20 1 14 7 14"></polyline>
          <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
        </svg>
        <span id="btnRefreshDbText">Muat Ulang Data</span>
      </button>
    </div>

    <!-- NON-BLOCKING LIVE PROGRESS TELEMETRY BAR -->
    <div id="dbProgressBox" class="db-telemetry-bar hidden">
      <div class="db-telemetry-top">
        <div class="db-telemetry-status">
          <span class="db-live-dot"></span>
          <span id="dbProgressLabel">Menyiapkan data analitik...</span>
        </div>
        <div class="db-telemetry-meta">
          <span id="dbElapsedTimer" class="db-elapsed-pill">0.0s</span>
          <span id="dbProgressPct" class="db-telemetry-pct">0%</span>
        </div>
      </div>
      <div class="db-progress-track">
        <div id="dbProgressFill" class="db-progress-fill"></div>
      </div>
    </div>

    <!-- BAGIAN 1: ALL DIVISI OVERALL OEE (KHUSUS SUPER ADMIN, 7 KARTU SEIMBANG 4 + 3) -->
    ${isSuperAdmin ? `
      <div id="secAllDivisions" class="db-section-box">
        <div class="db-section-head">
          <h2 class="card-title">Overall OEE — Seluruh Divisi</h2>
          <button type="button" class="btn-png-export no-export" data-export-id="secAllDivisions" data-export-name="All_Divisi_OEE">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
        <div id="allDivisionsGrid" class="db-all-div-grid is-seven"></div>
      </div>
    ` : ""}

    <!-- BAGIAN 2: DETAIL DIVISI (DROPDOWN DIVISI + OVERALL OEE, AR, PR, QR, OUTPUT) -->
    <div id="secDivisionDetail" class="db-section-box">
      <div class="db-section-head">
        <div class="db-div-selector-wrap">
          <h2 class="card-title" id="detailDivHeading">Performance Divisi</h2>
          ${isSuperAdmin ? `
            <select id="dbDivisionDropdown" class="db-div-dropdown no-export" aria-label="Pilih Divisi"></select>
          ` : ""}
        </div>
        <button type="button" class="btn-png-export no-export" data-export-id="secDivisionDetail" data-export-name="Performance_Divisi">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          <span>Download PNG</span>
        </button>
      </div>

      <div class="db-kpi-5grid">
        <div class="db-kpi-card is-hero">
          <div class="db-kpi-title">Overall OEE</div>
          <div class="db-kpi-num" id="kpiOeeVal">0,00%</div>
          <div class="db-kpi-sub">VOT / LT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Availability (AR)</div>
          <div class="db-kpi-num" id="kpiArVal">0,00%</div>
          <div class="db-kpi-sub">OT / LT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Performance (PR)</div>
          <div class="db-kpi-num" id="kpiPrVal">0,00%</div>
          <div class="db-kpi-sub">NOT / OT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Quality (QR)</div>
          <div class="db-kpi-num" id="kpiQrVal">0,00%</div>
          <div class="db-kpi-sub">VOT / NOT</div>
        </div>
        <div class="db-kpi-card">
          <div class="db-kpi-title">Total Output</div>
          <div class="db-kpi-num" id="kpiOutputVal">0,0 kg</div>
          <div class="db-kpi-sub">Akumulasi produksi</div>
        </div>
      </div>
    </div>

    <!-- BAGIAN 3: TREN HARIAN -->
    <div id="secTrendDaily" class="db-section-box">
      <div class="db-section-head">
        <h2 class="card-title">Tren Harian — OEE (%) & Output (kg)</h2>
        <div class="db-inline-filters no-export">
          <select id="fltDailyBulan" class="db-mini-select"><option value="ALL">Semua Bulan</option></select>
          <select id="fltDailyWeek" class="db-mini-select"><option value="ALL">Semua Week</option></select>
          <select id="fltDailyMesin" class="db-mini-select"><option value="ALL">Semua Mesin</option></select>
          <select id="fltDailyShift" class="db-mini-select">
            <option value="ALL">Semua Shift</option>
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <button type="button" class="btn-png-export" data-export-id="secTrendDaily" data-export-name="Tren_Harian">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
      </div>
      <div class="chart-canvas-wide">
        <canvas id="canvasTrendDaily"></canvas>
      </div>
    </div>

    <!-- BAGIAN 4: TREN MINGGUAN -->
    <div id="secTrendWeekly" class="db-section-box">
      <div class="db-section-head">
        <h2 class="card-title">Tren Mingguan — OEE (%) & Output (kg)</h2>
        <div class="db-inline-filters no-export">
          <select id="fltWeeklyBulan" class="db-mini-select"><option value="ALL">Semua Bulan</option></select>
          <select id="fltWeeklyMesin" class="db-mini-select"><option value="ALL">Semua Mesin</option></select>
          <select id="fltWeeklyShift" class="db-mini-select">
            <option value="ALL">Semua Shift</option>
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <button type="button" class="btn-png-export" data-export-id="secTrendWeekly" data-export-name="Tren_Mingguan">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
      </div>
      <div class="chart-canvas-wide">
        <canvas id="canvasTrendWeekly"></canvas>
      </div>
    </div>

    <!-- BAGIAN 5: TREN BULANAN -->
    <div id="secTrendMonthly" class="db-section-box">
      <div class="db-section-head">
        <h2 class="card-title">Tren Bulanan — OEE (%) & Output (kg)</h2>
        <div class="db-inline-filters no-export">
          <select id="fltMonthlyMesin" class="db-mini-select"><option value="ALL">Semua Mesin</option></select>
          <select id="fltMonthlyShift" class="db-mini-select">
            <option value="ALL">Semua Shift</option>
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <button type="button" class="btn-png-export" data-export-id="secTrendMonthly" data-export-name="Tren_Bulanan">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
      </div>
      <div class="chart-canvas-wide">
        <canvas id="canvasTrendMonthly"></canvas>
      </div>
    </div>

    <!-- BAGIAN 6: 8 BIG LOSSES -->
    <div id="secEightBigLosses" class="db-section-box">
      <div class="db-section-head">
        <div>
          <h2 class="card-title" id="bigLossHeading">8 Big Losses — Total Menit menurut Tipe Losses</h2>
          <p class="no-export" style="font-size:0.77rem; color:#6B7280; margin:2px 0 0;">Klik salah satu batang untuk menyaring grafik keterangan losses di bawah.</p>
        </div>
        <div class="db-inline-filters no-export">
          <select id="fltLossBulan" class="db-mini-select"><option value="ALL">Bulan: Semua</option></select>
          <select id="fltLossWeek" class="db-mini-select"><option value="ALL">Week: Semua</option></select>
          <select id="fltLossTanggal" class="db-mini-select"><option value="ALL">Tanggal: Semua</option></select>
          <select id="fltLossMesin" class="db-mini-select"><option value="ALL">Mesin: Semua</option></select>
          <select id="fltLossShift" class="db-mini-select">
            <option value="ALL">Shift: Semua</option>
            <option value="1">Shift 1</option>
            <option value="2">Shift 2</option>
            <option value="3">Shift 3</option>
          </select>
          <button type="button" class="btn-png-export" data-export-id="secEightBigLosses" data-export-name="8_Big_Losses">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
      </div>

      <div id="activeCatPillRow" class="hidden no-export" style="margin-bottom:10px; display:flex; align-items:center; gap:8px;">
        <span class="active-cat-pill" id="activeCatPillLabel">Filter: -</span>
        <button type="button" id="btnResetLossCat" class="btn btn-soft" style="min-height:30px; padding:2px 10px; font-size:0.76rem;">Tampilkan Semua</button>
      </div>

      <div class="chart-canvas-wide">
        <canvas id="canvasEightBigLosses"></canvas>
      </div>
    </div>

    <!-- BAGIAN 7: TOTAL MENIT MENURUT KETERANGAN LOSSES -->
    <div id="secKeteranganLosses" class="db-section-box" style="margin-bottom:40px;">
      <div class="db-section-head">
        <h2 class="card-title" id="ketLossHeading">Total Menit menurut Keterangan Losses</h2>
        <div class="db-inline-filters no-export">
          <button type="button" class="btn-png-export" data-export-id="secKeteranganLosses" data-export-name="Keterangan_Losses">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span>Download PNG</span>
          </button>
        </div>
      </div>
      <div class="chart-canvas-wide">
        <canvas id="canvasKeteranganLosses"></canvas>
      </div>
    </div>
  `;

  container.querySelectorAll(".btn-png-export").forEach((btn) => {
    btn.addEventListener("click", () => {
      downloadSectionAsPng(btn.dataset.exportId, btn.dataset.exportName);
    });
  });

  document.getElementById("dbDivisionDropdown")?.addEventListener("change", async (e) => {
    const dd = e.target;
    const val = dd.value;
    const [divCode, areaPart] = val.split("::");
    const nextAreaScope = areaPart || "ALL";
    const isSameDivisionSheet = rawPayload && rawPayload.divisionCode === divCode;

    currentAppState.activeDivisi = divCode;
    selectedAreaScope = nextAreaScope;
    selectedLossCategory = null;

    const topSelector = document.getElementById("divisionSelector");
    if (topSelector) topSelector.value = divCode;

    // Tutup fokus dropdown native sebelum merender ulang agar tidak glitch visual
    dd.blur();

    // Jika pindah antara SPC <-> Additive (spreadsheet sama), langsung filter instan di browser tanpa reload server!
    if (isSameDivisionSheet) {
      populateAllChartFilters();
      renderDivisionKpiSection();
      renderDailyChartOnly();
      renderWeeklyChartOnly();
      renderMonthlyChartOnly();
      renderLossesSectionOnly();
      return;
    }

    dd.disabled = true;
    try {
      await loadDashboardPayloadWithProgress();
    } finally {
      dd.disabled = false;
    }
  });

  ["fltDailyBulan", "fltDailyWeek", "fltDailyMesin", "fltDailyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderDailyChartOnly);
  });
  ["fltWeeklyBulan", "fltWeeklyMesin", "fltWeeklyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderWeeklyChartOnly);
  });
  ["fltMonthlyMesin", "fltMonthlyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderMonthlyChartOnly);
  });
  ["fltLossBulan", "fltLossWeek", "fltLossTanggal", "fltLossMesin", "fltLossShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderLossesSectionOnly);
  });

  document.getElementById("btnResetLossCat")?.addEventListener("click", () => {
    selectedLossCategory = null;
    renderLossesSectionOnly();
  });

  document.getElementById("btnRefreshDb")?.addEventListener("click", loadDashboardPayloadWithProgress);

  await loadDashboardPayloadWithProgress();
}

function renderLoadingSkeletons() {
  const allGrid = document.getElementById("allDivisionsGrid");
  if (allGrid && !rawPayload) {
    allGrid.className = "db-all-div-grid is-seven";
    allGrid.innerHTML = Array.from({ length: 7 }).map(() => `
      <div class="db-all-div-card">
        <div class="skeleton-dark" style="width:62%; height:12px; border-radius:4px; margin-bottom:10px;"></div>
        <div class="skeleton-dark" style="width:78%; height:28px; border-radius:6px;"></div>
      </div>
    `).join("");
  }

  if (!rawPayload) {
    ["kpiOeeVal", "kpiArVal", "kpiPrVal", "kpiQrVal", "kpiOutputVal"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = `<span class="skeleton-box" style="display:inline-block; width:84px; height:24px;"></span>`;
    });
  }
}

function setSyncButtonState(isSyncing) {
  const btn = document.getElementById("btnRefreshDb");
  const txt = document.getElementById("btnRefreshDbText");
  if (!btn || !txt) return;
  btn.disabled = isSyncing;
  btn.classList.toggle("is-syncing", isSyncing);
  txt.textContent = isSyncing ? "Menyinkronkan..." : "Muat Ulang Data";
}

function setTelemetryProgress(pct, stageText, elapsedSec) {
  const defaultOverlay = document.getElementById("loadingOverlay");
  if (defaultOverlay) defaultOverlay.classList.add("hidden");

  const box = document.getElementById("dbProgressBox");
  const label = document.getElementById("dbProgressLabel");
  const pctEl = document.getElementById("dbProgressPct");
  const fill = document.getElementById("dbProgressFill");
  const timerEl = document.getElementById("dbElapsedTimer");
  if (!box) return;

  box.classList.remove("hidden");
  if (label) label.textContent = stageText;
  if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
  if (fill) fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  if (timerEl && elapsedSec !== undefined) timerEl.textContent = `${elapsedSec.toFixed(1)}s`;
}

function hideTelemetryProgress() {
  const defaultOverlay = document.getElementById("loadingOverlay");
  if (defaultOverlay) defaultOverlay.classList.add("hidden");

  const box = document.getElementById("dbProgressBox");
  if (box) {
    setTimeout(() => box.classList.add("hidden"), 450);
  }
}

async function loadDashboardPayloadWithProgress() {
  setSyncButtonState(true);
  renderLoadingSkeletons();

  const startTime = performance.now();
  let currentPct = 6;
  setTelemetryProgress(currentPct, "Menghubungkan ke server Google Sheets...", 0);

  // Pastikan overlay spinner lama tidak muncul di depan
  const suppressOldOverlay = setInterval(() => {
    const oldOv = document.getElementById("loadingOverlay");
    if (oldOv && !oldOv.classList.contains("hidden")) oldOv.classList.add("hidden");
  }, 40);

  // Kurva asimtotik halus: tidak pernah berhenti mendadak di 85%, terus bergerak & menampilkan detik
  const stages = [
    { threshold: 25, text: "Membuka koneksi master database OEE..." },
    { threshold: 50, text: "Mengambil catatan produksi & efisiensi waktu..." },
    { threshold: 75, text: "Menghitung agregasi OEE antar divisi..." },
    { threshold: 90, text: "Menyusun data 8 Big Losses & tren..." },
    { threshold: 98, text: "Finalisasi paket data dari server..." }
  ];

  const progressTimer = setInterval(() => {
    const elapsedSec = (performance.now() - startTime) / 1000;
    // Semakin mendekati 97%, langkah mengecil secara alami tanpa pernah freeze
    const remaining = 97 - currentPct;
    currentPct += Math.max(0.25, remaining * 0.055);
    if (currentPct > 97) currentPct = 97;

    const activeStage = stages.find((s) => currentPct <= s.threshold) || stages[stages.length - 1];
    setTelemetryProgress(currentPct, activeStage.text, elapsedSec);
  }, 180);

  try {
    const res = await apiGet({
      action: "dashboard",
      divisi: currentAppState.activeDivisi
    });

    clearInterval(progressTimer);
    clearInterval(suppressOldOverlay);

    const totalSec = (performance.now() - startTime) / 1000;
    setTelemetryProgress(100, `Data berhasil dimuat (${totalSec.toFixed(1)} detik)`, totalSec);

    rawPayload = res.data;

    populateDivisionDropdown();
    renderAllDivisionsTopCards();
    populateAllChartFilters();
    renderDivisionKpiSection();
    renderDailyChartOnly();
    renderWeeklyChartOnly();
    renderMonthlyChartOnly();
    renderLossesSectionOnly();

    hideTelemetryProgress();
  } catch (err) {
    clearInterval(progressTimer);
    clearInterval(suppressOldOverlay);
    hideTelemetryProgress();
    await showDialog({
      title: "Gagal Memuat Dashboard",
      message: err.message
    });
  } finally {
    setSyncButtonState(false);
  }
}

function formatNumID(num, decimals = 1) {
  return Number(num || 0).toLocaleString("id-ID", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function populateDivisionDropdown() {
  const dd = document.getElementById("dbDivisionDropdown");
  if (!dd || !rawPayload?.allDivisionCards) return;

  const currentVal = selectedAreaScope !== "ALL"
    ? `${rawPayload.divisionCode}::${selectedAreaScope}`
    : rawPayload.divisionCode;

  const newValues = rawPayload.allDivisionCards.map((c) =>
    c.area !== "ALL" ? `${c.kode}::${c.area}` : c.kode
  );
  const existingValues = [...dd.options].map((o) => o.value);

  const isSameOptions =
    newValues.length === existingValues.length &&
    newValues.every((v, idx) => v === existingValues[idx]);

  if (!isSameOptions) {
    dd.innerHTML = rawPayload.allDivisionCards.map((c) => {
      const optVal = c.area !== "ALL" ? `${c.kode}::${c.area}` : c.kode;
      return `<option value="${optVal}">${c.nama}</option>`;
    }).join("");
  }

  if (dd.value !== currentVal && newValues.includes(currentVal)) {
    dd.value = currentVal;
  }
}

function renderAllDivisionsTopCards() {
  const grid = document.getElementById("allDivisionsGrid");
  if (!grid || !rawPayload?.allDivisionCards) return;

  const cards = rawPayload.allDivisionCards;
  // Aktifkan layout presisi 4 + 3 jika total kartu berjumlah 7
  grid.classList.toggle("is-seven", cards.length === 7);

  grid.innerHTML = cards.map((c) => `
    <div class="db-all-div-card">
      <div class="db-all-div-name">${c.nama}</div>
      <div class="db-all-div-oee">${formatNumID(c.oee, 2)}%</div>
    </div>
  `).join("");
}

function getScopedCalcRows() {
  if (!rawPayload?.calc) return [];
  if (selectedAreaScope === "ALL") return rawPayload.calc;
  return rawPayload.calc.filter((r) => String(r[3] || "").toUpperCase() === selectedAreaScope.toUpperCase());
}

function getScopedLossRows() {
  if (!rawPayload?.loss) return [];
  if (selectedAreaScope === "ALL") return rawPayload.loss;
  return rawPayload.loss.filter((r) => String(r[3] || "").toUpperCase() === selectedAreaScope.toUpperCase());
}

function renderDivisionKpiSection() {
  const label = getActiveDivisionLabel();
  const headEl = document.getElementById("detailDivHeading");
  const bigLossHead = document.getElementById("bigLossHeading");
  if (headEl) headEl.textContent = `Performance Divisi — ${label}`;
  if (bigLossHead) bigLossHead.textContent = `8 Big Losses ${label} — Total Menit menurut Tipe Losses`;

  const rows = getScopedCalcRows();
  let sumLT = 0, sumOT = 0, sumNOT = 0, sumVOT = 0, sumOut = 0;

  for (let i = 0; i < rows.length; i++) {
    sumLT += rows[i][6];
    sumOT += rows[i][7];
    sumNOT += rows[i][8];
    sumVOT += rows[i][9];
    sumOut += rows[i][10];
  }

  const ar = sumLT > 0 ? (sumOT / sumLT) * 100 : 0;
  const pr = sumOT > 0 ? (sumNOT / sumOT) * 100 : 0;
  const qr = sumNOT > 0 ? (sumVOT / sumNOT) * 100 : 0;
  const oee = sumLT > 0 ? (sumVOT / sumLT) * 100 : 0;

  document.getElementById("kpiOeeVal").textContent = `${formatNumID(oee, 2)}%`;
  document.getElementById("kpiArVal").textContent = `${formatNumID(ar, 2)}%`;
  document.getElementById("kpiPrVal").textContent = `${formatNumID(pr, 2)}%`;
  document.getElementById("kpiQrVal").textContent = `${formatNumID(qr, 2)}%`;
  document.getElementById("kpiOutputVal").textContent = `${formatNumID(sumOut, 1)} kg`;
}

function fillSelectOptions(id, items, defaultText, prefix = "") {
  const el = document.getElementById(id);
  if (!el) return;
  let html = `<option value="ALL">${defaultText}</option>`;
  items.forEach((v) => {
    html += `<option value="${v}">${prefix}${v}</option>`;
  });
  el.innerHTML = html;
}

function populateAllChartFilters() {
  const calcRows = getScopedCalcRows();
  const lossRows = getScopedLossRows();

  const bulanSet = new Set();
  const weekSet = new Set();
  const tglSet = new Set();
  const mesinSet = new Set(
    selectedAreaScope === "SPC" ? ["SHJ30D5"] :
    selectedAreaScope === "Additive" ? ["TE65"] :
    (rawPayload?.defaultMachines || [])
  );

  calcRows.forEach((r) => {
    if (r[0]) tglSet.add(r[0]);
    if (r[1]) bulanSet.add(r[1]);
    if (r[2]) weekSet.add(r[2]);
    if (r[4]) mesinSet.add(r[4]);
  });
  lossRows.forEach((r) => {
    if (r[0]) tglSet.add(r[0]);
    if (r[1]) bulanSet.add(r[1]);
    if (r[2]) weekSet.add(r[2]);
    if (r[4]) mesinSet.add(r[4]);
  });

  const bulanList = Array.from(bulanSet).sort((a, b) => BULAN_URUTAN.indexOf(a) - BULAN_URUTAN.indexOf(b));
  const weekList = Array.from(weekSet).sort((a, b) => Number(a) - Number(b));
  const tglList = Array.from(tglSet).reverse();
  const mesinList = Array.from(mesinSet);

  fillSelectOptions("fltDailyBulan", bulanList, "Semua Bulan");
  fillSelectOptions("fltDailyWeek", weekList, "Semua Week", "Week ");
  fillSelectOptions("fltDailyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltWeeklyBulan", bulanList, "Semua Bulan");
  fillSelectOptions("fltWeeklyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltMonthlyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltLossBulan", bulanList, "Bulan: Semua");
  fillSelectOptions("fltLossWeek", weekList, "Week: Semua", "Week ");
  fillSelectOptions("fltLossTanggal", tglList, "Tanggal: Semua");
  fillSelectOptions("fltLossMesin", mesinList, "Mesin: Semua");
}

function buildComboTrendChart(canvasId, oldInstance, dataPoints) {
  const ctx = document.getElementById(canvasId)?.getContext("2d");
  if (!ctx) return null;
  if (oldInstance) oldInstance.destroy();

  return new Chart(ctx, {
    plugins: [dataLabelsPlugin],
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
          pointRadius: 4.5,
          pointBackgroundColor: "#18191D",
          pointBorderColor: "#FBBF24",
          pointBorderWidth: 1.5,
          tension: 0.25,
          yAxisID: "y",
          order: 1
        },
        {
          type: "bar",
          label: "Output (kg)",
          data: dataPoints.map((d) => d.output),
          backgroundColor: "rgba(245, 158, 11, 0.85)",
          borderRadius: 6,
          yAxisID: "y1",
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      layout: { padding: { top: 26 } },
      scales: {
        y: {
          type: "linear",
          position: "left",
          beginAtZero: true,
          suggestedMax: 110,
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

function renderDailyChartOnly() {
  const fBln = document.getElementById("fltDailyBulan")?.value || "ALL";
  const fWk = document.getElementById("fltDailyWeek")?.value || "ALL";
  const fMsn = document.getElementById("fltDailyMesin")?.value || "ALL";
  const fShf = document.getElementById("fltDailyShift")?.value || "ALL";

  const rows = getScopedCalcRows();
  const map = {};

  rows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fWk !== "ALL" && r[2] !== fWk) return;
    if (fMsn !== "ALL" && r[4] !== fMsn) return;
    if (fShf !== "ALL" && r[5] !== fShf) return;

    const tgl = r[0];
    if (!tgl) return;
    if (!map[tgl]) map[tgl] = { label: tgl, lt: 0, vot: 0, output: 0 };
    map[tgl].lt += r[6];
    map[tgl].vot += r[9];
    map[tgl].output += r[10];
  });

  const points = Object.values(map).slice(-25).map((d) => ({
    label: d.label,
    oee: d.lt > 0 ? Number(((d.vot / d.lt) * 100).toFixed(1)) : 0,
    output: Math.round(d.output)
  }));

  chartDaily = buildComboTrendChart("canvasTrendDaily", chartDaily, points);
}

function renderWeeklyChartOnly() {
  const fBln = document.getElementById("fltWeeklyBulan")?.value || "ALL";
  const fMsn = document.getElementById("fltWeeklyMesin")?.value || "ALL";
  const fShf = document.getElementById("fltWeeklyShift")?.value || "ALL";

  const rows = getScopedCalcRows();
  const map = {};

  rows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fMsn !== "ALL" && r[4] !== fMsn) return;
    if (fShf !== "ALL" && r[5] !== fShf) return;

    const wk = r[2];
    if (!wk) return;
    if (!map[wk]) map[wk] = { wkNum: Number(wk) || 0, label: "W" + wk, lt: 0, vot: 0, output: 0 };
    map[wk].lt += r[6];
    map[wk].vot += r[9];
    map[wk].output += r[10];
  });

  const points = Object.values(map)
    .sort((a, b) => a.wkNum - b.wkNum)
    .map((w) => ({
      label: w.label,
      oee: w.lt > 0 ? Number(((w.vot / w.lt) * 100).toFixed(1)) : 0,
      output: Math.round(w.output)
    }));

  chartWeekly = buildComboTrendChart("canvasTrendWeekly", chartWeekly, points);
}

function renderMonthlyChartOnly() {
  const fMsn = document.getElementById("fltMonthlyMesin")?.value || "ALL";
  const fShf = document.getElementById("fltMonthlyShift")?.value || "ALL";

  const rows = getScopedCalcRows();
  const map = {};

  rows.forEach((r) => {
    if (fMsn !== "ALL" && r[4] !== fMsn) return;
    if (fShf !== "ALL" && r[5] !== fShf) return;

    const bln = r[1];
    if (!bln) return;
    if (!map[bln]) map[bln] = { label: bln, lt: 0, vot: 0, output: 0 };
    map[bln].lt += r[6];
    map[bln].vot += r[9];
    map[bln].output += r[10];
  });

  const points = Object.values(map)
    .sort((a, b) => BULAN_URUTAN.indexOf(a.label) - BULAN_URUTAN.indexOf(b.label))
    .map((m) => ({
      label: m.label,
      oee: m.lt > 0 ? Number(((m.vot / m.lt) * 100).toFixed(1)) : 0,
      output: Math.round(m.output)
    }));

  chartMonthly = buildComboTrendChart("canvasTrendMonthly", chartMonthly, points);
}

function renderLossesSectionOnly() {
  const fBln = document.getElementById("fltLossBulan")?.value || "ALL";
  const fWk = document.getElementById("fltLossWeek")?.value || "ALL";
  const fTgl = document.getElementById("fltLossTanggal")?.value || "ALL";
  const fMsn = document.getElementById("fltLossMesin")?.value || "ALL";
  const fShf = document.getElementById("fltLossShift")?.value || "ALL";

  const bigLossTotals = {};
  EIGHT_BIG_LOSSES_ORDER.forEach((cat) => { bigLossTotals[cat] = 0; });

  const ketMap = {};
  const lossRows = getScopedLossRows();

  lossRows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fWk !== "ALL" && r[2] !== fWk) return;
    if (fTgl !== "ALL" && r[0] !== fTgl) return;
    if (fMsn !== "ALL" && r[4] !== fMsn) return;
    if (fShf !== "ALL" && r[5] !== fShf) return;

    const menit = r[6];
    const ket = r[7];
    const kat = r[8];

    bigLossTotals[kat] = (bigLossTotals[kat] || 0) + menit;
    const aggKey = `${kat}|||${ket}`;
    ketMap[aggKey] = (ketMap[aggKey] || 0) + menit;
  });

  const calcRows = getScopedCalcRows();
  let sumPerf = 0, sumDef = 0;
  calcRows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fWk !== "ALL" && r[2] !== fWk) return;
    if (fTgl !== "ALL" && r[0] !== fTgl) return;
    if (fMsn !== "ALL" && r[4] !== fMsn) return;
    if (fShf !== "ALL" && r[5] !== fShf) return;
    if (r[11] > 0) sumPerf += r[11];
    if (r[12] > 0) sumDef += r[12];
  });

  if (bigLossTotals["SPEED LOSS"] === 0 && sumPerf > 0) {
    bigLossTotals["SPEED LOSS"] = Number(sumPerf.toFixed(2));
    ketMap["SPEED LOSS|||speedloss"] = Number(sumPerf.toFixed(2));
  }
  if (bigLossTotals["DEFECT LOSS"] === 0 && sumDef > 0) {
    bigLossTotals["DEFECT LOSS"] = Number(sumDef.toFixed(2));
    ketMap["DEFECT LOSS|||defect / reject produk"] = Number(sumDef.toFixed(2));
  }

  const bigLossSorted = EIGHT_BIG_LOSSES_ORDER.map((cat) => ({
    kategori: cat,
    menit: Number((bigLossTotals[cat] || 0).toFixed(2))
  })).sort((a, b) => b.menit - a.menit);

  const pillRow = document.getElementById("activeCatPillRow");
  const pillLabel = document.getElementById("activeCatPillLabel");
  const ketHead = document.getElementById("ketLossHeading");

  if (selectedLossCategory) {
    if (pillRow) { pillRow.classList.remove("hidden"); pillRow.style.display = "flex"; }
    if (pillLabel) pillLabel.textContent = `Kategori Dipilih: ${selectedLossCategory}`;
    if (ketHead) ketHead.textContent = `Total Menit menurut Keterangan — ${selectedLossCategory}`;
  } else {
    if (pillRow) { pillRow.classList.add("hidden"); pillRow.style.display = "none"; }
    if (ketHead) ketHead.textContent = "Total Menit menurut Keterangan Losses (Semua Kategori)";
  }

  const ctxBig = document.getElementById("canvasEightBigLosses")?.getContext("2d");
  if (ctxBig) {
    if (chartBigLosses) chartBigLosses.destroy();
    const labels = bigLossSorted.map((i) => i.kategori);
    const values = bigLossSorted.map((i) => i.menit);

    chartBigLosses = new Chart(ctxBig, {
      type: "bar",
      plugins: [dataLabelsPlugin],
      data: {
        labels,
        datasets: [{
          label: "Total Menit",
          data: values,
          backgroundColor: labels.map((c) => {
            if (!selectedLossCategory) return "#F59E0B";
            return selectedLossCategory === c ? "#18191D" : "rgba(245, 158, 11, 0.25)";
          }),
          borderRadius: 7
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elems) => {
          if (!elems || !elems.length) return;
          const clicked = labels[elems[0].index];
          selectedLossCategory = selectedLossCategory === clicked ? null : clicked;
          renderLossesSectionOnly();
        },
        plugins: { legend: { display: false } },
        layout: { padding: { top: 24 } },
        scales: { y: { beginAtZero: true, title: { display: true, text: "Menit" } } }
      }
    });
  }

  const mergedKet = {};
  Object.entries(ketMap).forEach(([key, menit]) => {
    const [kat, ket] = key.split("|||");
    if (selectedLossCategory && kat !== selectedLossCategory) return;
    mergedKet[ket] = (mergedKet[ket] || 0) + menit;
  });

  const sortedKet = Object.entries(mergedKet)
    .map(([keterangan, menit]) => ({ keterangan, menit: Number(menit.toFixed(2)) }))
    .sort((a, b) => b.menit - a.menit);

  let chartKetItems = sortedKet.slice(0, 18);
  if (sortedKet.length > 18) {
    const restSum = sortedKet.slice(18).reduce((s, x) => s + x.menit, 0);
    chartKetItems.push({ keterangan: "Lainnya", menit: Number(restSum.toFixed(2)) });
  }

  const ctxKet = document.getElementById("canvasKeteranganLosses")?.getContext("2d");
  if (ctxKet) {
    if (chartKetLosses) chartKetLosses.destroy();
    chartKetLosses = new Chart(ctxKet, {
      type: "bar",
      plugins: [dataLabelsPlugin],
      data: {
        labels: chartKetItems.map((i) => i.keterangan),
        datasets: [{
          label: "Total Menit",
          data: chartKetItems.map((i) => i.menit),
          backgroundColor: chartKetItems.map((i) => (i.keterangan === "Lainnya" ? "#9CA3AF" : "#18191D")),
          hoverBackgroundColor: "#F59E0B",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        layout: { padding: { top: 24 } },
        scales: {
          x: { ticks: { maxRotation: 35, minRotation: 20, font: { size: 11 } } },
          y: { beginAtZero: true, title: { display: true, text: "Menit" } }
        }
      }
    });
  }
}
