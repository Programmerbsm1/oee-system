import { apiGet, showDialog } from "./api.js";

let currentAppState = null;
let chartTrendInstance = null;
let chartMachineInstance = null;
let chartLossCatInstance = null;
let chartTopActInstance = null;

let activeTableTab = "records"; // "records" | "losses"
let latestDashboardData = null;

export async function initDashboard(appState) {
  currentAppState = appState;
  const container = document.getElementById("tabDashboard");
  if (!container) return;

  const divNama = appState.initData?.divisionInfo?.nama || appState.activeDivisi;

  container.innerHTML = `
    <style>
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
      .db-filter-item select:focus, .db-search-input:focus {
        outline: none;
        border-color: #F59E0B;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.16);
      }
      .db-kpi-grid {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 14px;
        margin-bottom: 20px;
      }
      @media (max-width: 1200px) {
        .db-kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
      @media (max-width: 640px) {
        .db-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      .db-kpi-card {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 14px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .db-kpi-card.hero-oee {
        background: #18191D;
        border-color: #18191D;
        color: #FFFFFF;
      }
      .db-kpi-title {
        font-size: 0.76rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        color: #6B7280;
        margin-bottom: 6px;
      }
      .hero-oee .db-kpi-title {
        color: #FBBF24;
      }
      .db-kpi-num {
        font-size: 1.65rem;
        font-weight: 800;
        line-height: 1.15;
        color: #111827;
        margin-bottom: 6px;
      }
      .hero-oee .db-kpi-num {
        color: #FFFFFF;
      }
      .db-kpi-desc {
        font-size: 0.73rem;
        color: #6B7280;
        line-height: 1.35;
      }
      .hero-oee .db-kpi-desc {
        color: #D1D5DB;
      }
      .db-charts-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px;
        margin-bottom: 20px;
      }
      @media (max-width: 960px) {
        .db-charts-grid { grid-template-columns: 1fr; }
      }
      .chart-canvas-wrap {
        position: relative;
        height: 290px;
        width: 100%;
      }
      .db-subtabs {
        display: inline-flex;
        background: #F3F4F6;
        padding: 4px;
        border-radius: 10px;
        gap: 4px;
      }
      .db-subtab-btn {
        border: none;
        background: transparent;
        padding: 7px 14px;
        font-size: 0.82rem;
        font-weight: 700;
        color: #4B5563;
        border-radius: 8px;
        cursor: pointer;
        transition: all 0.15s;
      }
      .db-subtab-btn.active {
        background: #18191D;
        color: #FFFFFF;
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
        min-width: 760px;
        font-size: 0.84rem;
      }
      .db-data-table th {
        background: #F9FAFB;
        padding: 10px 12px;
        text-align: left;
        font-size: 0.75rem;
        font-weight: 800;
        color: #374151;
        text-transform: uppercase;
        border-bottom: 1px solid #E5E7EB;
      }
      .db-data-table td {
        padding: 9px 12px;
        border-bottom: 1px solid #F3F4F6;
        color: #111827;
        font-weight: 500;
      }
      .db-data-table tr:hover td {
        background: #FFFBEB;
      }
      .badge-metric {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 6px;
        font-size: 0.78rem;
        font-weight: 700;
        background: #F3F4F6;
        color: #111827;
      }
      .badge-loss-cat {
        display: inline-block;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 0.74rem;
        font-weight: 800;
        background: #FEF3C7;
        color: #92400E;
      }
    </style>

    <!-- HEADER DASHBOARD -->
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Dashboard OEE — Divisi ${divNama}</h1>
        <p class="page-subtitle">Evaluasi efektivitas mesin (OEE = VOT/LT), rasio waktu, dan pareto downtime produksi.</p>
      </div>
      <div style="display:flex; gap:8px;">
        <button type="button" id="btnRefreshDb" class="btn btn-amber">Muat Ulang Data</button>
      </div>
    </div>

    <!-- BAR FILTER INTERAKTIF -->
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

    <!-- 6 KARTU KPI UTAMA -->
    <div class="db-kpi-grid">
      <div class="db-kpi-card hero-oee">
        <div class="db-kpi-title">Total OEE</div>
        <div class="db-kpi-num" id="dbValOee">0%</div>
        <div class="db-kpi-desc">VOT / LT — Efektivitas mesin</div>
      </div>
      <div class="db-kpi-card">
        <div class="db-kpi-title">Availability (AR)</div>
        <div class="db-kpi-num" id="dbValAr">0%</div>
        <div class="db-kpi-desc">OT / LT — Kelancaran operasi</div>
      </div>
      <div class="db-kpi-card">
        <div class="db-kpi-title">Performance (PR)</div>
        <div class="db-kpi-num" id="dbValPr">0%</div>
        <div class="db-kpi-desc">NOT / OT — Kecepatan optimal</div>
      </div>
      <div class="db-kpi-card">
        <div class="db-kpi-title">Quality (QR)</div>
        <div class="db-kpi-num" id="dbValQr">0%</div>
        <div class="db-kpi-desc">VOT / NOT — Produk bagus vs waste</div>
      </div>
      <div class="db-kpi-card">
        <div class="db-kpi-title">Total Output</div>
        <div class="db-kpi-num" id="dbValOutput">0 kg</div>
        <div class="db-kpi-desc" id="dbMetaRecords">0 catatan produksi</div>
      </div>
      <div class="db-kpi-card">
        <div class="db-kpi-title">Total Waste</div>
        <div class="db-kpi-num" id="dbValWaste">0 kg</div>
        <div class="db-kpi-desc" id="dbMetaTime">LT: 0 mnt | VOT: 0 mnt</div>
      </div>
    </div>

    <!-- BARIS GRAFIK 1: TREN HARIAN & KOMPARASI MESIN -->
    <div class="db-charts-grid">
      <div class="card">
        <div class="card-header-flex">
          <h2 class="card-title">Tren Harian OEE, AR, PR, QR (%)</h2>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chartOeeTrend"></canvas>
        </div>
      </div>
      <div class="card">
        <div class="card-header-flex">
          <h2 class="card-title">Performa OEE (%) & Output (kg) per Mesin</h2>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chartMachineComp"></canvas>
        </div>
      </div>
    </div>

    <!-- BARIS GRAFIK 2: PARETO KATEGORI LOSS & TOP 10 AKTIVITAS LOSS -->
    <div class="db-charts-grid">
      <div class="card">
        <div class="card-header-flex">
          <h2 class="card-title">Pareto Kategori Losses (Menit)</h2>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chartLossCategory"></canvas>
        </div>
      </div>
      <div class="card">
        <div class="card-header-flex">
          <h2 class="card-title">Top 10 Keterangan Kegiatan Loss (Menit)</h2>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chartTopActivities"></canvas>
        </div>
      </div>
    </div>

    <!-- TABEL RINCIAN DATA & EXPORT CSV -->
    <div class="card" style="margin-bottom:40px;">
      <div class="card-header-flex" style="flex-wrap:wrap; gap:12px;">
        <div class="db-subtabs">
          <button type="button" class="db-subtab-btn active" data-subtab="records">Riwayat Performa Produksi</button>
          <button type="button" class="db-subtab-btn" data-subtab="losses">Detail Log Losses</button>
        </div>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <input type="text" id="dbTableSearch" class="db-search-input" placeholder="Cari produk, mesin, atau keterangan..." style="width:250px;">
          <button type="button" id="btnExportCsv" class="btn btn-dark" style="height:40px;">Export CSV</button>
        </div>
      </div>
      <div class="db-table-wrap" id="dbTableContainer"></div>
    </div>
  `;

  // Event listeners filter
  ["fltBulan", "fltWeek", "fltArea", "fltMesin", "fltShift"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", () => fetchAndRenderDashboard(false));
  });

  document.getElementById("btnResetFilter")?.addEventListener("click", () => {
    ["fltBulan", "fltWeek", "fltArea", "fltMesin", "fltShift"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "ALL";
    });
    fetchAndRenderDashboard(false);
  });

  document.getElementById("btnRefreshDb")?.addEventListener("click", () => fetchAndRenderDashboard(true));

  // Sub-tab tabel
  container.querySelectorAll(".db-subtab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".db-subtab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeTableTab = btn.dataset.subtab;
      renderActiveTable();
    });
  });

  document.getElementById("dbTableSearch")?.addEventListener("input", renderActiveTable);
  document.getElementById("btnExportCsv")?.addEventListener("click", exportCurrentTableCsv);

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

    if (populateOptions && latestDashboardData?.filters) {
      populateFilterSelect("fltBulan", latestDashboardData.filters.bulanList, "Semua Bulan");
      populateFilterSelect("fltWeek", latestDashboardData.filters.weekList, "Semua Week", "Week ");
      populateFilterSelect("fltMesin", latestDashboardData.filters.mesinList, "Semua Mesin");

      const areas = latestDashboardData.filters.areaList || [];
      const wrapArea = document.getElementById("wrapFltArea");
      if (areas.length > 1) {
        if (wrapArea) wrapArea.style.display = "";
        populateFilterSelect("fltArea", areas, "Semua Area");
      } else {
        if (wrapArea) wrapArea.style.display = "none";
      }
    }

    renderKpiCards(latestDashboardData.summary);
    renderCharts(latestDashboardData);
    renderActiveTable();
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

function renderKpiCards(summary) {
  if (!summary) return;
  document.getElementById("dbValOee").textContent = `${formatNumID(summary.oee, 2)}%`;
  document.getElementById("dbValAr").textContent = `${formatNumID(summary.availability, 2)}%`;
  document.getElementById("dbValPr").textContent = `${formatNumID(summary.performance, 2)}%`;
  document.getElementById("dbValQr").textContent = `${formatNumID(summary.quality, 2)}%`;
  document.getElementById("dbValOutput").textContent = `${formatNumID(summary.totalOutput, 1)} kg`;
  document.getElementById("dbValWaste").textContent = `${formatNumID(summary.totalWaste, 1)} kg`;
  document.getElementById("dbMetaRecords").textContent = `${summary.recordCount} catatan produksi`;
  document.getElementById("dbMetaTime").textContent = `LT: ${summary.totalLoadingTime} mnt | VOT: ${summary.totalValueOperatingTime} mnt`;
}

function renderCharts(data) {
  if (typeof Chart === "undefined" || !data) return;

  // 1. Grafik Tren Harian
  const ctxTrend = document.getElementById("chartOeeTrend")?.getContext("2d");
  if (ctxTrend) {
    if (chartTrendInstance) chartTrendInstance.destroy();
    const trend = data.trend || [];
    chartTrendInstance = new Chart(ctxTrend, {
      type: "line",
      data: {
        labels: trend.map((t) => t.tanggal),
        datasets: [
          {
            label: "OEE (%)",
            data: trend.map((t) => t.oee),
            borderColor: "#18191D",
            backgroundColor: "rgba(24, 25, 29, 0.1)",
            borderWidth: 2.8,
            tension: 0.25,
            fill: true
          },
          {
            label: "AR (%)",
            data: trend.map((t) => t.ar),
            borderColor: "#0EA5E9",
            borderWidth: 2,
            tension: 0.25
          },
          {
            label: "PR (%)",
            data: trend.map((t) => t.pr),
            borderColor: "#F59E0B",
            borderWidth: 2,
            tension: 0.25
          },
          {
            label: "QR (%)",
            data: trend.map((t) => t.qr),
            borderColor: "#10B981",
            borderWidth: 2,
            tension: 0.25
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          y: { beginAtZero: true, suggestedMax: 100 }
        }
      }
    });
  }

  // 2. Grafik Komparasi Mesin
  const ctxMachine = document.getElementById("chartMachineComp")?.getContext("2d");
  if (ctxMachine) {
    if (chartMachineInstance) chartMachineInstance.destroy();
    const machines = data.machineComparison || [];
    chartMachineInstance = new Chart(ctxMachine, {
      type: "bar",
      data: {
        labels: machines.map((m) => m.mesin),
        datasets: [
          {
            label: "OEE (%)",
            data: machines.map((m) => m.oee),
            backgroundColor: "#F59E0B",
            borderRadius: 6,
            yAxisID: "y"
          },
          {
            label: "Output (kg)",
            data: machines.map((m) => m.output),
            backgroundColor: "#18191D",
            borderRadius: 6,
            yAxisID: "y1"
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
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

  // 3. Pareto Kategori Losses
  const ctxLossCat = document.getElementById("chartLossCategory")?.getContext("2d");
  if (ctxLossCat) {
    if (chartLossCatInstance) chartLossCatInstance.destroy();
    const losses = data.losses || [];
    chartLossCatInstance = new Chart(ctxLossCat, {
      type: "bar",
      data: {
        labels: losses.map((l) => l.kategori),
        datasets: [
          {
            label: "Durasi Loss (Menit)",
            data: losses.map((l) => l.menit),
            backgroundColor: "#DC2626",
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true } }
      }
    });
  }

  // 4. Top 10 Keterangan Kegiatan Loss
  const ctxTopAct = document.getElementById("chartTopActivities")?.getContext("2d");
  if (ctxTopAct) {
    if (chartTopActInstance) chartTopActInstance.destroy();
    const acts = data.topActivities || [];
    chartTopActInstance = new Chart(ctxTopAct, {
      type: "bar",
      data: {
        labels: acts.map((a) => a.keterangan),
        datasets: [
          {
            label: "Total Menit",
            data: acts.map((a) => a.menit),
            backgroundColor: "#2563EB",
            borderRadius: 6
          }
        ]
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true } }
      }
    });
  }
}

function renderActiveTable() {
  const wrap = document.getElementById("dbTableContainer");
  if (!wrap || !latestDashboardData) return;

  const query = (document.getElementById("dbTableSearch")?.value || "").trim().toLowerCase();

  if (activeTableTab === "records") {
    const rows = (latestDashboardData.records || []).filter((r) =>
      !query ||
      r.tanggal.toLowerCase().includes(query) ||
      r.area.toLowerCase().includes(query) ||
      r.mesin.toLowerCase().includes(query) ||
      r.produk.toLowerCase().includes(query)
    );

    if (rows.length === 0) {
      wrap.innerHTML = `<div style="padding:24px; text-align:center; color:#6B7280; font-weight:600;">Tidak ada data performa produksi yang sesuai filter.</div>`;
      return;
    }

    wrap.innerHTML = `
      <table class="db-data-table">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Week</th>
            <th>Area</th>
            <th>Mesin</th>
            <th>Shift</th>
            <th>Produk</th>
            <th>Output (kg)</th>
            <th>OEE</th>
            <th>AR</th>
            <th>PR</th>
            <th>QR</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td>${r.tanggal}</td>
              <td>${r.week}</td>
              <td>${r.area}</td>
              <td><strong>${r.mesin}</strong></td>
              <td>Shift ${r.shift}</td>
              <td>${r.produk}</td>
              <td>${formatNumID(r.output, 1)}</td>
              <td><span class="badge-metric" style="background:#18191D; color:#FBBF24;">${formatNumID(r.oee, 1)}%</span></td>
              <td><span class="badge-metric">${formatNumID(r.ar, 1)}%</span></td>
              <td><span class="badge-metric">${formatNumID(r.pr, 1)}%</span></td>
              <td><span class="badge-metric">${formatNumID(r.qr, 1)}%</span></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  } else {
    const rows = (latestDashboardData.lossDetails || []).filter((r) =>
      !query ||
      r.tanggal.toLowerCase().includes(query) ||
      r.mesin.toLowerCase().includes(query) ||
      r.produk.toLowerCase().includes(query) ||
      r.kategori.toLowerCase().includes(query) ||
      r.keterangan.toLowerCase().includes(query)
    );

    if (rows.length === 0) {
      wrap.innerHTML = `<div style="padding:24px; text-align:center; color:#6B7280; font-weight:600;">Tidak ada catatan losses yang sesuai filter.</div>`;
      return;
    }

    wrap.innerHTML = `
      <table class="db-data-table">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Area</th>
            <th>Mesin</th>
            <th>Shift</th>
            <th>Produk</th>
            <th>Tipe Loss</th>
            <th>Keterangan Kegiatan</th>
            <th>Durasi</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td>${r.tanggal}</td>
              <td>${r.area}</td>
              <td><strong>${r.mesin}</strong></td>
              <td>Shift ${r.shift}</td>
              <td>${r.produk}</td>
              <td><span class="badge-loss-cat">${r.kategori}</span></td>
              <td>${r.keterangan}</td>
              <td><strong>${r.menit} mnt</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    `;
  }
}

function exportCurrentTableCsv() {
  if (!latestDashboardData) return;
  const divCode = currentAppState.activeDivisi || "OEE";
  let csvRows = [];
  let filename = "";

  if (activeTableTab === "records") {
    filename = `OEE_Performa_${divCode}.csv`;
    csvRows.push(["Tanggal", "Bulan", "Week", "Area", "Mesin", "Shift", "Produk", "Output (kg)", "OEE (%)", "AR (%)", "PR (%)", "QR (%)"].join(","));
    (latestDashboardData.records || []).forEach((r) => {
      csvRows.push([r.tanggal, r.bulan, r.week, r.area, r.mesin, r.shift, r.produk, r.output, r.oee, r.ar, r.pr, r.qr].join(","));
    });
  } else {
    filename = `OEE_Losses_${divCode}.csv`;
    csvRows.push(["Tanggal", "Area", "Mesin", "Shift", "Produk", "Kategori", "Keterangan", "Durasi (Menit)"].join(","));
    (latestDashboardData.lossDetails || []).forEach((r) => {
      const safeKet = `"${String(r.keterangan || "").replace(/"/g, '""')}"`;
      csvRows.push([r.tanggal, r.area, r.mesin, r.shift, r.produk, r.kategori, safeKet, r.menit].join(","));
    });
  }

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
