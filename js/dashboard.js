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

// Plugin label angka: OEE (%) di atas titik garis, Output (kg) di pangkal bawah batang (ukuran besar & jelas untuk PPT)
const dataLabelsPlugin = {
  id: "dataLabelsPlugin",
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    ctx.save();

    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;

      const isLine = dataset.type === "line";
      const isComboBar = dataset.type === "bar";
      const isSingleBar = !dataset.type && chart.config.type === "bar";

      meta.data.forEach((el, index) => {
        const rawVal = dataset.data[index];
        if (rawVal === null || rawVal === undefined) return;

        const num = Number(rawVal);
        const formatted = isLine
          ? `${num.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
          : Math.round(num).toLocaleString("id-ID");

        if (isLine) {
          ctx.font = "800 13.5px 'Plus Jakarta Sans', sans-serif";
          const textW = ctx.measureText(formatted).width;
          const padX = 8;
          const boxW = textW + padX * 2;
          const boxH = 24;
          const boxX = el.x - boxW / 2;
          const boxY = Math.max(4, el.y - boxH - 10);

          ctx.fillStyle = "#18191D";
          ctx.beginPath();
          if (ctx.roundRect) {
            ctx.roundRect(boxX, boxY, boxW, boxH, 6);
          } else {
            ctx.rect(boxX, boxY, boxW, boxH);
          }
          ctx.fill();

          ctx.fillStyle = "#FBBF24";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(formatted, el.x, boxY + boxH / 2 + 0.5);
        } else if (isComboBar) {
          // Taruh di pangkal bawah batang (di atas sumbu X) agar tidak pernah bertabrakan dengan titik garis OEE
          if (el.height > 24) {
            ctx.font = "800 13.5px 'Plus Jakarta Sans', sans-serif";
            ctx.fillStyle = "#18191D";
            ctx.textAlign = "center";
            ctx.textBaseline = "bottom";
            ctx.fillText(formatted, el.x, el.base - 9);
          }
        } else if (isSingleBar) {
          // Grafik batang tunggal (8 Big Losses & Keterangan Losses)
          ctx.font = "800 13px 'Plus Jakarta Sans', sans-serif";
          ctx.fillStyle = "#111827";
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText(formatted, el.x, el.y - 5);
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
  const fileName = `${filePrefix}_${divTag}_HD.png`;

  try {
    const canvas = await html2canvas(targetEl, {
      scale: 4, // Kualitas HD tinggi untuk PPT (tajam saat diperbesar)
      backgroundColor: "#FFFFFF",
      useCORS: true,
      logging: false,
      imageTimeout: 0,
      ignoreElements: (el) => el.classList && el.classList.contains("no-export")
    });
    const link = document.createElement("a");
    link.download = fileName;
    link.href = canvas.toDataURL("image/png", 1.0);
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

  // Otomatis sembunyikan dropdown top bar di Dashboard/Admin, dan munculkan lagi di Input Produksi
  const syncTopDivisionVisibility = () => {
    const topDivSelect = document.getElementById("divisionSelector");
    if (!topDivSelect) return;
    const topWrapper = topDivSelect.closest(".div-switcher, .topbar-right, .division-picker") || topDivSelect.parentElement;
    if (!topWrapper) return;

    const inputTab = document.getElementById("tabInput");
    const isInputVisible = inputTab && !inputTab.classList.contains("hidden");

    if (isInputVisible && appState.user?.role === "SUPER_ADMIN") {
      topWrapper.classList.remove("hidden");
    } else {
      topWrapper.classList.add("hidden");
    }
  };

  syncTopDivisionVisibility();

  if (!window.__oeeTopDivObserver) {
    window.__oeeTopDivObserver = new MutationObserver(syncTopDivisionVisibility);
    ["tabDashboard", "tabInput", "tabAdmin"].forEach((tabId) => {
      const el = document.getElementById(tabId);
      if (el) {
        window.__oeeTopDivObserver.observe(el, { attributes: true, attributeFilter: ["class"] });
      }
    });
  }

  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const isSuperAdmin = appState.user?.role === "SUPER_ADMIN";
  const isManagement = appState.user?.role === "MANAGEMENT";
  const canViewAllDivisions = isSuperAdmin || isManagement;
  
  container.innerHTML = `
    <style>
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

      /* MODAL LOADING TENGAH LAYAR DENGAN BACKDROP BLUR */
      .db-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(15, 17, 21, 0.48);
        backdrop-filter: blur(7px);
        -webkit-backdrop-filter: blur(7px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .db-modal-backdrop.hidden {
        display: none !important;
      }
      .db-loader-dialog {
        width: 100%;
        max-width: 420px;
        background: #18191D;
        color: #FFFFFF;
        border-radius: 16px;
        padding: 22px 24px;
        border: 1.5px solid #2E3038;
        box-shadow: 0 24px 56px rgba(0, 0, 0, 0.42);
      }
      .db-loader-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 14px;
      }
      .db-loader-badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.7px;
        text-transform: uppercase;
        color: #FBBF24;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.28);
        padding: 4px 10px;
        border-radius: 6px;
      }
      .db-live-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #FBBF24;
        animation: dbPulseDot 1s infinite ease-in-out;
      }
      .db-loader-main {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        margin-bottom: 10px;
      }
      .db-loader-stage {
        font-size: 0.84rem;
        font-weight: 600;
        color: #E5E7EB;
      }
      .db-loader-pct {
        color: #FBBF24;
        font-size: 1.18rem;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
      }
      .db-progress-track {
        width: 100%;
        height: 8px;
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
          rgba(255, 255, 255, 0.24) 25%,
          transparent 25%,
          transparent 50%,
          rgba(255, 255, 255, 0.24) 50%,
          rgba(255, 255, 255, 0.24) 75%,
          transparent 75%,
          transparent
        );
        background-size: 28px 28px;
        animation: dbStripeMove 0.7s linear infinite;
        border-radius: 999px;
        transition: width 0.22s cubic-bezier(0.22, 1, 0.36, 1);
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
        grid-column: span 3;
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
      .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5) {
        grid-column: span 4;
      }
      @media (max-width: 1024px) {
        .db-all-div-card,
        .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5) {
          grid-column: span 4;
        }
        .db-all-div-grid.is-seven .db-all-div-card:last-child {
          grid-column: span 12;
        }
      }
      @media (max-width: 640px) {
        .db-all-div-card,
        .db-all-div-grid.is-seven .db-all-div-card:nth-child(n+5),
        .db-all-div-grid.is-seven .db-all-div-card:last-child {
          grid-column: span 6;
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
        height: 315px;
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
        .chart-canvas-wide { height: 270px; }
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

    <!-- MODAL LOADING TENGAH LAYAR (BACKDROP BLUR + PROGRESS BAR) -->
    <div id="dbProgressBox" class="db-modal-backdrop hidden">
      <div class="db-loader-dialog">
        <div class="db-loader-header">
          <span class="db-loader-badge">
            <span class="db-live-dot"></span>
            PRODUCTION ANALYTICS
          </span>
        </div>
        <div class="db-loader-main">
          <span id="dbProgressLabel" class="db-loader-stage">Connecting to server...</span>
          <span id="dbProgressPct" class="db-loader-pct">0%</span>
        </div>
        <div class="db-progress-track">
          <div id="dbProgressFill" class="db-progress-fill"></div>
        </div>
      </div>
    </div>

    <!-- BAGIAN 1: ALL DIVISI OVERALL OEE -->
    ${canViewAllDivisions ? `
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

    <!-- BAGIAN 2: DETAIL DIVISI -->
    <div id="secDivisionDetail" class="db-section-box">
      <div class="db-section-head">
        <div class="db-div-selector-wrap">
          <h2 class="card-title" id="detailDivHeading">Performance Divisi</h2>
          ${canViewAllDivisions ? `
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

    <!-- BAGIAN 3: TREN HARIAN (CASCADING: BULAN -> WEEK) -->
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

    <!-- BAGIAN 6: 8 BIG LOSSES (CASCADING: BULAN -> WEEK -> TANGGAL) -->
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
    <div id="secKeteranganLosses" class="db-section-box" style="margin-bottom:20px;">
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

    dd.blur();

    if (isSameDivisionSheet) {
      renderAllViewsFromPayload();
      return;
    }

    dd.disabled = true;
    try {
      await loadDashboardPayloadWithProgress(false);
    } finally {
      dd.disabled = false;
    }
  });

  // CASCADING FILTER TREN HARIAN: Pilih Bulan -> otomatis update opsi Week
  document.getElementById("fltDailyBulan")?.addEventListener("change", () => {
    syncDailyWeekOptions();
    renderDailyChartOnly();
  });
  ["fltDailyWeek", "fltDailyMesin", "fltDailyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderDailyChartOnly);
  });

  // Filter Tren Mingguan & Bulanan
  ["fltWeeklyBulan", "fltWeeklyMesin", "fltWeeklyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderWeeklyChartOnly);
  });
  ["fltMonthlyMesin", "fltMonthlyShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderMonthlyChartOnly);
  });

  // CASCADING FILTER 8 BIG LOSSES: Bulan -> Week -> Tanggal
  document.getElementById("fltLossBulan")?.addEventListener("change", () => {
    syncLossWeekAndDateOptions(true);
    renderLossesSectionOnly();
  });
  document.getElementById("fltLossWeek")?.addEventListener("change", () => {
    syncLossWeekAndDateOptions(false);
    renderLossesSectionOnly();
  });
  ["fltLossTanggal", "fltLossMesin", "fltLossShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", renderLossesSectionOnly);
  });

  document.getElementById("btnResetLossCat")?.addEventListener("click", () => {
    selectedLossCategory = null;
    renderLossesSectionOnly();
  });

  document.getElementById("btnRefreshDb")?.addEventListener("click", () => {
    loadDashboardPayloadWithProgress(true);
  });

  renderSpreadsheetSection(appState);
  await loadDashboardPayloadWithProgress(false);
}

function renderSpreadsheetSection(appState) {
  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const oldSection = document.getElementById("dbSpreadsheetSection");
  if (oldSection) oldSection.remove();

  const role = appState.user?.role || "";
  const canViewAll = role === "SUPER_ADMIN" || role === "MANAGEMENT";
  const allDivs = appState.initData?.divisionsList || [];
  const activeDiv = appState.initData?.divisionInfo;

  // SUPER_ADMIN & MANAGEMENT lihat semua divisi; SPV & KEPALA_SHIFT hanya divisinya sendiri
  const targetList = canViewAll
    ? allDivs
    : (activeDiv ? [activeDiv] : []);

  if (!targetList.length) return;

  const section = document.createElement("div");
  section.id = "dbSpreadsheetSection";
  section.className = "db-section-box no-export";
  section.style.marginBottom = "40px";

  const cardsHtml = targetList.map((d) => {
    const isMaint = String(d.status || "").toUpperCase() === "MAINTENANCE";
    const badgeBg = isMaint ? "#FEF3C7" : "#DCFCE7";
    const badgeColor = isMaint ? "#92400E" : "#166534";
    const statusLabel = d.status || "ONLINE";
    const url = d.spreadsheetUrl || "";

    return `
      <div style="
        border: 1px solid #E5E7EB;
        border-radius: 12px;
        padding: 14px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        background: #F9FAFB;
      ">
        <div style="min-width:0;">
          <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px; flex-wrap:wrap;">
            <span style="font-size:0.9rem; font-weight:800; color:#111827;">Divisi ${d.nama}</span>
            <span style="font-size:0.68rem; font-weight:800; padding:2px 8px; border-radius:999px; background:${badgeBg}; color:${badgeColor};">
              ${statusLabel}
            </span>
          </div>
          <div style="font-size:0.75rem; color:#6B7280; font-family:ui-monospace, monospace;">
            ${d.kode}
          </div>
        </div>

        ${url
          ? `<a href="${url}" target="_blank" rel="noopener noreferrer"
                style="display:inline-flex; align-items:center; gap:6px; background:#18191D; color:#FBBF24; padding:8px 14px; border-radius:8px; text-decoration:none; font-size:0.78rem; font-weight:800; white-space:nowrap;">
               Buka Sheet ↗
             </a>`
          : `<span style="font-size:0.75rem; color:#9CA3AF;">Link belum diatur</span>`
        }
      </div>
    `;
  }).join("");

  section.innerHTML = `
    <div style="margin-bottom:14px;">
      <h2 class="card-title" style="margin:0;">
        ${canViewAll ? "Akses Spreadsheet — Seluruh Divisi" : `Akses Spreadsheet — Divisi ${activeDiv?.nama || ""}`}
      </h2>
      <p style="margin:3px 0 0; font-size:0.78rem; color:#6B7280;">
        Klik tombol untuk membuka Google Sheet secara langsung di tab baru.
      </p>
    </div>
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px;">
      ${cardsHtml}
    </div>
  `;

  container.appendChild(section);
}

function renderRecentPerhitunganSection() {
  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const oldSec = document.getElementById("secRecentPerhitungan");
  if (oldSec) oldSec.remove();

  const rows = getScopedCalcRows();
  // Ambil 20 baris terakhir & balik urutan agar input terbaru ada di paling atas
  const recentRows = rows.slice(-20).reverse();

  const section = document.createElement("div");
  section.id = "secRecentPerhitungan";
  section.className = "db-section-box no-export";
  section.style.marginBottom = "18px";

  const tbodyHtml = recentRows.length
    ? recentRows.map((r) => `
        <tr>
          <td style="font-weight:700; white-space:nowrap;">${r[0] || "-"}</td>
          <td>${r[1] || "-"}</td>
          <td>${r[2] ? "W" + r[2] : "-"}</td>
          <td>${r[3] || "-"}</td>
          <td style="font-weight:600;">${r[4] || "-"}</td>
          <td>${r[5] ? "Shift " + r[5] : "-"}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[6], 0)}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[7], 0)}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[8], 0)}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[9], 0)}</td>
          <td style="text-align:right; font-weight:800; color:#111827; font-variant-numeric:tabular-nums;">${formatNumID(r[10], 1)}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[11], 0)}</td>
          <td style="text-align:right; font-variant-numeric:tabular-nums;">${formatNumID(r[12], 0)}</td>
        </tr>
      `).join("")
    : `<tr><td colspan="13" style="text-align:center; padding:18px; color:#6B7280;">Belum ada data perhitungan untuk divisi ini.</td></tr>`;

  section.innerHTML = `
    <div class="db-section-head">
      <div>
        <h2 class="card-title" style="margin:0;">Riwayat Input Terbaru — PERHITUNGAN (${getActiveDivisionLabel()})</h2>
        <p style="margin:3px 0 0; font-size:0.78rem; color:#6B7280;">Menampilkan 20 data terakhir yang sudah masuk ke tab PERHITUNGAN (terbaru di paling atas).</p>
      </div>
    </div>
    <div style="width:100%; overflow-x:auto; border:1px solid #E5E7EB; border-radius:12px;">
      <table style="width:100%; border-collapse:collapse; font-size:0.8rem; min-width:920px;">
        <thead>
          <tr style="background:#18191D; color:#FBBF24; text-align:left;">
            <th style="padding:10px 10px;">Tanggal</th>
            <th style="padding:10px 8px;">Bulan</th>
            <th style="padding:10px 8px;">Week</th>
            <th style="padding:10px 8px;">Area</th>
            <th style="padding:10px 8px;">Mesin</th>
            <th style="padding:10px 8px;">Shift</th>
            <th style="padding:10px 8px; text-align:right;">LT</th>
            <th style="padding:10px 8px; text-align:right;">OT</th>
            <th style="padding:10px 8px; text-align:right;">NOT</th>
            <th style="padding:10px 8px; text-align:right;">VOT</th>
            <th style="padding:10px 10px; text-align:right;">Output (kg)</th>
            <th style="padding:10px 8px; text-align:right;">Perf. Loss</th>
            <th style="padding:10px 10px; text-align:right;">Defect Loss</th>
          </tr>
        </thead>
        <tbody style="background:#FFFFFF; color:#374151;">
          ${tbodyHtml}
        </tbody>
      </table>
    </div>
  `;

  section.querySelectorAll("tbody tr").forEach((tr) => {
    tr.style.borderBottom = "1px solid #F3F4F6";
    tr.querySelectorAll("td").forEach((td) => {
      td.style.padding = "9px 8px";
    });
  });

  // Sisipkan tepat di atas section Akses Spreadsheet (jika ada)
  const spreadsheetSec = document.getElementById("dbSpreadsheetSection");
  if (spreadsheetSec && spreadsheetSec.parentNode === container) {
    container.insertBefore(section, spreadsheetSec);
  } else {
    container.appendChild(section);
  }
}

function setSyncButtonState(isSyncing) {
  const btn = document.getElementById("btnRefreshDb");
  const txt = document.getElementById("btnRefreshDbText");
  if (!btn || !txt) return;
  btn.disabled = isSyncing;
  btn.classList.toggle("is-syncing", isSyncing);
  txt.textContent = isSyncing ? "Syncing..." : "Muat Ulang Data";
}

function setTelemetryProgress(pct, stageText) {
  const defaultOverlay = document.getElementById("loadingOverlay");
  if (defaultOverlay) defaultOverlay.classList.add("hidden");

  const box = document.getElementById("dbProgressBox");
  const label = document.getElementById("dbProgressLabel");
  const pctEl = document.getElementById("dbProgressPct");
  const fill = document.getElementById("dbProgressFill");
  if (!box) return;

  box.classList.remove("hidden");
  if (label) label.textContent = stageText;
  if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
  if (fill) fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
}

function hideTelemetryProgress() {
  const defaultOverlay = document.getElementById("loadingOverlay");
  if (defaultOverlay) defaultOverlay.classList.add("hidden");

  const box = document.getElementById("dbProgressBox");
  if (box) {
    setTimeout(() => box.classList.add("hidden"), 280);
  }
}

function renderAllViewsFromPayload() {
  populateDivisionDropdown();
  renderAllDivisionsTopCards();
  populateAllChartFilters();
  renderDivisionKpiSection();
  renderDailyChartOnly();
  renderWeeklyChartOnly();
  renderMonthlyChartOnly();
  renderLossesSectionOnly();
  renderRecentPerhitunganSection();
}

async function loadDashboardPayloadWithProgress(forceRefresh = false) {
  const divCode = currentAppState.activeDivisi;
  const sessionKey = `OEE_DASH_CACHE_V4_${divCode}`;

  if (!forceRefresh) {
    try {
      const saved = sessionStorage.getItem(sessionKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Date.now() - parsed.ts < 300000 && parsed.data) {
          rawPayload = parsed.data;
          renderAllViewsFromPayload();
          return;
        }
      }
    } catch (e) {}
  }

  setSyncButtonState(true);

  let currentPct = 8;
  setTelemetryProgress(currentPct, "Connecting to server...");

  const suppressOldOverlay = setInterval(() => {
    const oldOv = document.getElementById("loadingOverlay");
    if (oldOv && !oldOv.classList.contains("hidden")) oldOv.classList.add("hidden");
  }, 40);

  const stages = [
    { threshold: 26, text: "Authenticating session..." },
    { threshold: 54, text: "Fetching production metrics..." },
    { threshold: 80, text: "Synchronizing division telemetry..." },
    { threshold: 97, text: "Preparing analytics dataset..." }
  ];

  const progressTimer = setInterval(() => {
    const remaining = 97 - currentPct;
    currentPct += Math.max(0.3, remaining * 0.065);
    if (currentPct > 97) currentPct = 97;

    const activeStage = stages.find((s) => currentPct <= s.threshold) || stages[stages.length - 1];
    setTelemetryProgress(currentPct, activeStage.text);
  }, 150);

  try {
    const res = await apiGet({
      action: "dashboard",
      divisi: divCode
    });

    clearInterval(progressTimer);
    clearInterval(suppressOldOverlay);

    setTelemetryProgress(98, "Rendering analytics charts...");

    rawPayload = res.data;
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify({ ts: Date.now(), data: rawPayload }));
    } catch (e) {}

    renderAllViewsFromPayload();

    setTelemetryProgress(100, "Synchronization complete");
    hideTelemetryProgress();
  } catch (err) {
    clearInterval(progressTimer);
    clearInterval(suppressOldOverlay);
    hideTelemetryProgress();
    await showDialog({
      title: "Connection Error",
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

function fillSelectOptions(id, items, defaultText, prefix = "", preserveCurrent = false) {
  const el = document.getElementById(id);
  if (!el) return;
  const prevVal = el.value;
  let html = `<option value="ALL">${defaultText}</option>`;
  items.forEach((v) => {
    html += `<option value="${v}">${prefix}${v}</option>`;
  });
  el.innerHTML = html;

  if (preserveCurrent && prevVal !== "ALL" && items.includes(prevVal)) {
    el.value = prevVal;
  } else {
    el.value = "ALL";
  }
}

// Sinkronisasi cascading Week berdasarkan Bulan pada Tren Harian
function syncDailyWeekOptions() {
  const fBln = document.getElementById("fltDailyBulan")?.value || "ALL";
  const calcRows = getScopedCalcRows();
  const weekSet = new Set();

  calcRows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (r[2]) weekSet.add(r[2]);
  });

  const weekList = Array.from(weekSet).sort((a, b) => Number(a) - Number(b));
  fillSelectOptions("fltDailyWeek", weekList, "Semua Week", "Week ", true);
}

// Sinkronisasi cascading Week & Tanggal berdasarkan Bulan/Week pada 8 Big Losses
function syncLossWeekAndDateOptions(updateWeek) {
  const fBln = document.getElementById("fltLossBulan")?.value || "ALL";
  const lossRows = getScopedLossRows();
  const calcRows = getScopedCalcRows();

  if (updateWeek) {
    const weekSet = new Set();
    lossRows.forEach((r) => {
      if (fBln !== "ALL" && r[1] !== fBln) return;
      if (r[2]) weekSet.add(r[2]);
    });
    calcRows.forEach((r) => {
      if (fBln !== "ALL" && r[1] !== fBln) return;
      if (r[2]) weekSet.add(r[2]);
    });
    const weekList = Array.from(weekSet).sort((a, b) => Number(a) - Number(b));
    fillSelectOptions("fltLossWeek", weekList, "Week: Semua", "Week ", true);
  }

  const fWk = document.getElementById("fltLossWeek")?.value || "ALL";
  const tglSet = new Set();
  lossRows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fWk !== "ALL" && r[2] !== fWk) return;
    if (r[0]) tglSet.add(r[0]);
  });
  calcRows.forEach((r) => {
    if (fBln !== "ALL" && r[1] !== fBln) return;
    if (fWk !== "ALL" && r[2] !== fWk) return;
    if (r[0]) tglSet.add(r[0]);
  });

  const tglList = Array.from(tglSet).reverse();
  fillSelectOptions("fltLossTanggal", tglList, "Tanggal: Semua", "", true);
}

function populateAllChartFilters() {
  const calcRows = getScopedCalcRows();
  const lossRows = getScopedLossRows();

  const bulanSet = new Set();
  const mesinSet = new Set(
    selectedAreaScope === "SPC" ? ["SHJ30D5"] :
    selectedAreaScope === "Additive" ? ["TE65"] :
    (rawPayload?.defaultMachines || [])
  );

  calcRows.forEach((r) => {
    if (r[1]) bulanSet.add(r[1]);
    if (r[4]) mesinSet.add(r[4]);
  });
  lossRows.forEach((r) => {
    if (r[1]) bulanSet.add(r[1]);
    if (r[4]) mesinSet.add(r[4]);
  });

  const bulanList = Array.from(bulanSet).sort((a, b) => BULAN_URUTAN.indexOf(a) - BULAN_URUTAN.indexOf(b));
  const mesinList = Array.from(mesinSet);

  fillSelectOptions("fltDailyBulan", bulanList, "Semua Bulan");
  syncDailyWeekOptions();
  fillSelectOptions("fltDailyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltWeeklyBulan", bulanList, "Semua Bulan");
  fillSelectOptions("fltWeeklyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltMonthlyMesin", mesinList, "Semua Mesin");

  fillSelectOptions("fltLossBulan", bulanList, "Bulan: Semua");
  syncLossWeekAndDateOptions(true);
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
          pointRadius: 5,
          pointBackgroundColor: "#18191D",
          pointBorderColor: "#FBBF24",
          pointBorderWidth: 1.8,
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
      devicePixelRatio: Math.max(window.devicePixelRatio || 1, 2),
      interaction: { mode: "index", intersect: false },
      layout: { padding: { top: 38 } },
      scales: {
        x: {
          ticks: { font: { size: 12, weight: "600" } }
        },
        y: {
          type: "linear",
          position: "left",
          beginAtZero: true,
          suggestedMax: 118,
          ticks: { font: { size: 12, weight: "600" } },
          title: { display: true, text: "OEE (%)", font: { size: 12, weight: "700" } }
        },
        y1: {
          type: "linear",
          position: "right",
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          ticks: { font: { size: 12, weight: "600" } },
          title: { display: true, text: "Output (kg)", font: { size: 12, weight: "700" } }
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
        devicePixelRatio: Math.max(window.devicePixelRatio || 1, 2),
        onClick: (evt, elems) => {
          if (!elems || !elems.length) return;
          const clicked = labels[elems[0].index];
          selectedLossCategory = selectedLossCategory === clicked ? null : clicked;
          renderLossesSectionOnly();
        },
        plugins: { legend: { display: false } },
        layout: { padding: { top: 30 } },
        scales: {
          x: { ticks: { font: { size: 11.5, weight: "600" } } },
          y: { beginAtZero: true, ticks: { font: { size: 11.5, weight: "600" } }, title: { display: true, text: "Menit", font: { size: 12, weight: "700" } } }
        }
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
        devicePixelRatio: Math.max(window.devicePixelRatio || 1, 2),
        plugins: { legend: { display: false } },
        layout: { padding: { top: 30 } },
        scales: {
          x: { ticks: { maxRotation: 35, minRotation: 20, font: { size: 11.5, weight: "600" } } },
          y: { beginAtZero: true, ticks: { font: { size: 11.5, weight: "600" } }, title: { display: true, text: "Menit", font: { size: 12, weight: "700" } } }
        }
      }
    });
  }
}
