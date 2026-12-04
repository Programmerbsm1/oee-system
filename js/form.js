import { apiPost, showDialog } from "./api.js";

let currentState = null;

function getISOWeek(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr + "T00:00:00");
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function getDefaultPolaShift(dateStr) {
  if (!dateStr) return "480";
  const day = new Date(dateStr + "T00:00:00").getDay();
  return day === 6 ? "300" : "480";
}

function buildTimeOptions(maxVal, placeholder) {
  let html = `<option value="">${placeholder}</option>`;
  for (let i = 0; i < maxVal; i++) {
    const pad = String(i).padStart(2, "0");
    html += `<option value="${pad}">${pad}</option>`;
  }
  return html;
}

const HOUR_OPTIONS = buildTimeOptions(24, "Jam");
const MIN_OPTIONS = buildTimeOptions(60, "Mnt");

function getTimeString(hSel, mSel) {
  if (!hSel.value || !mSel.value) return "";
  return `${hSel.value}:${mSel.value}`;
}

function hasPartialTime(hSel, mSel) {
  return (hSel.value && !mSel.value) || (!hSel.value && mSel.value);
}

function setTimeString(hSel, mSel, timeStr) {
  if (!timeStr || !timeStr.includes(":")) {
    hSel.value = "";
    mSel.value = "";
    return;
  }
  const [h, m] = timeStr.split(":");
  hSel.value = h;
  mSel.value = m;
}

function calcDiffMinutes(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  const [sh, sm] = startStr.split(":").map(Number);
  const [eh, em] = endStr.split(":").map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff < 0) diff += 1440;
  return diff;
}

function isValidDotNumber(valStr) {
  return /^\d+(\.\d+)?$/.test(valStr);
}

function isValidItemCode(valStr) {
  return /^[A-Z0-9]+$/.test(valStr);
}

export function initForm(appState) {
  currentState = appState;
  const container = document.getElementById("tabInput");
  if (!container) return;

  const { divisionInfo, lossesDictionary } = appState.initData;
  const today = new Date().toISOString().split("T")[0];
  const defaultWeek = getISOWeek(today);
  const defaultPola = getDefaultPolaShift(today);

  const machineOptions = divisionInfo.mesin
    .map((m) => `<option value="${m}">${m}</option>`)
    .join("");

  const lossDatalist = lossesDictionary
    .map((l) => `<option value="${l.keterangan}">${l.kategori ? "[" + l.kategori + "]" : ""}</option>`)
    .join("");

  container.innerHTML = `
    <style>
      .saas-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
        align-items: end;
      }
      @media (max-width: 960px) {
        .saas-grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 580px) {
        .saas-grid-3 { grid-template-columns: 1fr; }
      }
      .saas-field label {
        display: block;
        font-size: 0.8rem;
        font-weight: 700;
        color: #374151;
        margin-bottom: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .saas-field input, .saas-field select {
        width: 100%;
        height: 44px;
        padding: 0 12px;
        font-size: 0.92rem;
        font-weight: 600;
        color: #111827;
        border: 1.5px solid #D1D5DB;
        border-radius: 10px;
        background: #FFFFFF;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      .saas-field input:focus, .saas-field select:focus {
        outline: none;
        border-color: #F59E0B;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.16);
      }
      .input-invalid {
        border-color: #EF4444 !important;
        background: #FEF2F2 !important;
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.14) !important;
      }
      .locked-field {
        background: #F3F4F6 !important;
        color: #111827 !important;
        border-color: #E5E7EB !important;
        font-weight: 800 !important;
        cursor: not-allowed !important;
        pointer-events: none !important;
        user-select: none;
      }
      .sub-block {
        border: 1px solid #E5E7EB;
        border-radius: 14px;
        background: #FAFAFA;
        margin-bottom: 16px;
        overflow: hidden;
      }
      .sub-block-header {
        background: #18191D;
        color: #FFFFFF;
        padding: 11px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 0.88rem;
        font-weight: 700;
      }
      .sub-block-body {
        padding: 16px;
      }
      .loss-table-wrap {
        overflow-x: auto;
        border-radius: 10px;
        border: 1px solid #E5E7EB;
        background: #FFFFFF;
      }
      .loss-sheet-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 920px;
      }
      .loss-sheet-table th {
        background: #F9FAFB;
        border-bottom: 1px solid #E5E7EB;
        padding: 10px 8px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #4B5563;
        text-transform: uppercase;
        letter-spacing: 0.4px;
        text-align: center;
      }
      .loss-sheet-table td {
        border-bottom: 1px solid #F3F4F6;
        padding: 8px 6px;
        vertical-align: middle;
      }
      .time-24-group {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .time-24-group select {
        height: 38px;
        padding: 0 6px;
        font-size: 0.86rem;
        font-weight: 700;
        border: 1.5px solid #D1D5DB;
        border-radius: 8px;
        background: #FFFFFF;
        min-width: 72px;
        width: 72px;
      }
      .btn-clear-time {
        height: 38px;
        width: 28px;
        background: #F3F4F6;
        border: 1px solid #E5E7EB;
        border-radius: 8px;
        color: #6B7280;
        font-weight: 800;
        cursor: pointer;
        flex-shrink: 0;
        transition: all 0.15s;
      }
      .btn-clear-time:hover {
        background: #FEE2E2;
        color: #DC2626;
        border-color: #FECACA;
      }
      .loss-sheet-table input.inp-ket-kegiatan,
      .loss-sheet-table select.inp-tipe-loss {
        width: 100%;
        height: 38px;
        padding: 0 10px;
        font-size: 0.88rem;
        font-weight: 600;
        border: 1.5px solid #D1D5DB;
        border-radius: 8px;
        background: #FFFFFF;
      }
      .loss-sheet-table input.inp-menit-loss {
        width: 100%;
        height: 38px;
        border: 1px solid #E5E7EB;
        border-radius: 8px;
        text-align: center;
        font-size: 0.88rem;
      }
      .guide-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.84rem;
        margin-bottom: 16px;
        border-radius: 10px;
        overflow: hidden;
      }
      .guide-table th, .guide-table td {
        border: 1px solid #E5E7EB;
        padding: 10px 12px;
        vertical-align: top;
        text-align: left;
      }
      .guide-table th {
        background: #F9FAFB;
        font-weight: 800;
        color: #111827;
      }
      .guide-table ul {
        padding-left: 16px;
        margin: 0;
      }
    </style>

    <datalist id="lossList">${lossDatalist}</datalist>

    <!-- MODAL POPUP PANDUAN TIPE LOSS -->
    <div id="guideLossModal" class="overlay hidden">
      <div class="modal-box modal-wide">
        <div class="dialog-header" style="justify-content:space-between; border-bottom:1px solid #E5E7EB; padding-bottom:14px;">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="dialog-icon-wrap">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.2">
                <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
                <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
              </svg>
            </div>
            <div>
              <h3 style="margin:0;">Panduan Pemilihan Tipe Loss & RUN</h3>
              <span style="font-size:0.8rem; color:#6B7280;">Standar klasifikasi OEE PT Bukit Surya Mas</span>
            </div>
          </div>
          <button type="button" id="btnCloseGuide" class="btn btn-soft">Tutup</button>
        </div>

        <div style="overflow-x:auto; margin-top:14px;">
          <table class="guide-table">
            <thead>
              <tr>
                <th style="width:140px;">Tipe Loss</th>
                <th style="width:260px;">Kapan Dipilih?</th>
                <th>Contoh Kasus di Lapangan</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="background:#1D4ED8; color:#FFFFFF; font-weight:800; text-align:center;">START UP</td>
                <td>Semua persiapan <strong>SEBELUM mesin RUN</strong> pertama kali (Awal shift / Awal minggu / awal jalan / awal ganti produk).</td>
                <td><ul><li>Pemanasan mesin & diehead awal shift / awal ganti produk</li><li>Checklist awal shift (cek magnet & cek pisau di jam awal / ganti produk)</li><li>Cleaning mesin di awal shift / awal ganti produk</li><li>Setting mesin di awal produksi / awal ganti produk</li></ul></td>
              </tr>
              <tr>
                <td style="background:#059669; color:#FFFFFF; font-weight:800; text-align:center;">CHANGE JIG</td>
                <td>Bongkar-pasang komponen fisik / alat mekanis <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Bongkar / pasang diehead</li><li>Ganti screen / saringan kawat</li><li>Ganti pisau potong</li></ul></td>
              </tr>
              <tr>
                <td style="background:#DB2777; color:#FFFFFF; font-weight:800; text-align:center;">SETUP LOSS</td>
                <td>Cleaning & penyetelan parameter akibat pergantian jenis produk/warna <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Cleaning mesin & cutting di tengah running mesin akibat bahan overload</li><li>Setel ulang parameter (speed, RPM, suhu) di tengah running mesin</li></ul></td>
              </tr>
              <tr>
                <td style="background:#DC2626; color:#FFFFFF; font-weight:800; text-align:center;">FAILURE</td>
                <td>Mesin berhenti karena kerusakan / error mekanis yang butuh perbaikan teknis oleh maintenance atau operator dalam waktu <strong>lebih dari 10 menit</strong>.</td>
                <td><ul><li>Coupling spindle lepas / patah</li><li>Service main valve / drive error</li><li>Perbaikan spindle / motor</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FCE7F3; color:#9D174D; font-weight:800; text-align:center;">MINOR LOSS</td>
                <td>Mesin berhenti singkat (<strong>&lt; 5–10 menit</strong>) akibat gangguan ringan yang diatasi sendiri oleh operator.</td>
                <td><ul><li>Bahan tersangkut (jammed) sebentar</li><li>Sensor kotor lalu dibersihkan</li><li>Mesin overload sebentar lalu di-reset</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FACC15; color:#111827; font-weight:800; text-align:center;">PLAN DOWNTIME</td>
                <td>Waktu berhenti yang sudah direncanakan dari jadwal kerja resmi pabrik.</td>
                <td><ul><li>Jam Istirahat resmi</li><li>Preventive Maintenance (PM) terencana</li></ul></td>
              </tr>
              <tr>
                <td style="background:#F97316; color:#FFFFFF; font-weight:800; text-align:center;">OTHER LOSS</td>
                <td>Kehilangan waktu di luar kategori di atas (menunggu material, QC, forklift, listrik padam, instruksi produksi, dll).</td>
                <td><ul><li>Mati listrik dari PLN</li><li>Menunggu bahan baku / hasil timbangan / tim Quality</li><li>Menunggu mix</li></ul></td>
              </tr>
              <tr>
                <td style="background:#15803D; color:#FFFFFF; font-weight:800; text-align:center;">RUN</td>
                <td>Mesin berjalan lancar dan sedang menghasilkan produk.</td>
                <td><ul><li>Proses produksi jalan lancar tanpa kendala</li></ul></td>
              </tr>
            </tbody>
          </table>

          <table class="guide-table">
            <thead>
              <tr>
                <th style="background:#DC2626; color:#FFFFFF;">ATURAN UTAMA (CRITICAL RULES)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="background:#FEF2F2; font-weight:700;">1. SEBELUM MESIN RUN (Awal Shift / Awal Produksi):</td>
              </tr>
              <tr>
                <td>Apapun kegiatannya untuk persiapan menjalankan mesin — pemanasan (heating), bongkar/pasang komponen (Change Jig), pencucian (Cleaning), maupun penyetelan parameter — jika dilakukan sebelum produk pertama keluar dan mesin belum RUN, <strong>WAJIB DIKATEGORIKAN SEBAGAI START UP</strong>.</td>
              </tr>
              <tr>
                <td style="background:#FEF2F2; font-weight:700;">2. SETELAH MESIN SEMPAT RUN (Tengah Shift):</td>
              </tr>
              <tr>
                <td>Bongkar-pasang komponen fisik masuk ke <strong>CHANGE JIG</strong>, sedangkan Cleaning / Penyesuaian parameter karena bahan overload masuk ke <strong>SETUP LOSS</strong>.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- HEADER HALAMAN -->
    <div class="page-header-row">
      <div>
        <h1 class="page-title">Laporan Produksi — Divisi ${divisionInfo.nama}</h1>
        <p class="page-subtitle">Input hasil output mesin dan log kegiatan operasional harian secara real-time.</p>
      </div>
      <button type="button" id="btnOpenGuide" class="btn btn-dark">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.2">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
          <line x1="12" y1="17" x2="12.01" y2="17"></line>
        </svg>
        <span>Panduan Tipe Loss</span>
      </button>
    </div>

    <!-- 4 KARTU KPI RINGKASAN WAKTU SHIFT -->
    <div class="kpi-strip">
      <div class="kpi-box dark-hero">
        <div class="kpi-label">Total Working Time</div>
        <div class="kpi-value" id="kpiWorkingTime">0 mnt</div>
        <div class="kpi-meta" id="kpiStatusBadge">Menunggu log jam</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Target Pola Shift</div>
        <div class="kpi-value" id="kpiTargetShift">${defaultPola} mnt</div>
        <div class="kpi-meta">Standar jadwal kerja</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Total Losses</div>
        <div class="kpi-value" id="kpiTotalLosses">0 mnt</div>
        <div class="kpi-meta">Akumulasi downtime</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Sisa Alokasi Shift</div>
        <div class="kpi-value" id="kpiRemaining">${defaultPola} mnt</div>
        <div class="kpi-meta" id="kpiRemainingNote">Belum teralokasi</div>
      </div>
    </div>

    <!-- KARTU 1: IDENTITAS PRODUKSI -->
    <div class="card">
      <div class="card-header-flex">
        <h2 class="card-title">1. Identitas Produksi</h2>
      </div>
      <div class="saas-grid-3">
        <div class="saas-field">
          <label for="inpTanggal">Tanggal Produksi</label>
          <input type="date" id="inpTanggal" value="${today}">
        </div>
        <div class="saas-field">
          <label for="inpWeek">Week (Otomatis)</label>
          <input type="number" id="inpWeek" class="locked-field" value="${defaultWeek}" readonly tabindex="-1">
        </div>
        <div class="saas-field">
          <label for="inpPolaShift">Pola Jam Kerja</label>
          <select id="inpPolaShift">
            <option value="540" ${defaultPola === "540" ? "selected" : ""}>2 Shift (540 Menit)</option>
            <option value="480" ${defaultPola === "480" ? "selected" : ""}>3 Shift Senin–Jumat (480 Menit)</option>
            <option value="300" ${defaultPola === "300" ? "selected" : ""}>3 Shift Sabtu (300 Menit)</option>
          </select>
        </div>
        <div class="saas-field">
          <label for="inpMesin">Mesin</label>
          <select id="inpMesin">${machineOptions}</select>
        </div>
        <div class="saas-field">
          <label for="inpShift">Shift</label>
          <select id="inpShift">
            <option value="SHIFT 1">SHIFT 1</option>
            <option value="SHIFT 2">SHIFT 2</option>
            <option value="SHIFT 3">SHIFT 3</option>
          </select>
        </div>
        <div class="saas-field">
          <label for="inpOperator">Nama Operator (Huruf Besar)</label>
          <input type="text" id="inpOperator" placeholder="Contoh: IBNU" style="text-transform:uppercase;">
        </div>
      </div>
    </div>

    <!-- KARTU 2: DATA OUTPUT PRODUKSI -->
    <div class="card">
      <div class="card-header-flex">
        <h2 class="card-title">2. Output Produksi</h2>
        <button type="button" id="btnAddProd" class="btn btn-amber">+ Tambah Produk</button>
      </div>
      <div id="prodRowsContainer"></div>
    </div>

    <!-- KARTU 3: CATATAN KEGIATAN & LOSSES PER PRODUK -->
    <div class="card">
      <div class="card-header-flex">
        <h2 class="card-title">3. Log Kegiatan & Losses per Produk (Format 24 Jam)</h2>
      </div>
      <div id="lossBlocksContainer"></div>
    </div>

    <!-- TOMBOL SIMPAN UTAMA -->
    <button type="button" id="btnSubmitForm" class="btn btn-amber btn-block" style="min-height:52px; font-size:1rem;">
      Simpan Laporan Produksi
    </button>
  `;

  const guideModal = document.getElementById("guideLossModal");
  document.getElementById("btnOpenGuide").addEventListener("click", () => guideModal.classList.remove("hidden"));
  document.getElementById("btnCloseGuide").addEventListener("click", () => guideModal.classList.add("hidden"));
  guideModal.addEventListener("click", (e) => {
    if (e.target === guideModal) guideModal.classList.add("hidden");
  });

  // Auto UPPERCASE Nama Operator secara real-time
  const inpOperator = document.getElementById("inpOperator");
  inpOperator.addEventListener("input", () => {
    const start = inpOperator.selectionStart;
    const end = inpOperator.selectionEnd;
    inpOperator.value = inpOperator.value.toUpperCase();
    inpOperator.setSelectionRange(start, end);
  });

  const inpTanggal = document.getElementById("inpTanggal");
  const inpWeek = document.getElementById("inpWeek");
  const inpPolaShift = document.getElementById("inpPolaShift");

  inpTanggal.addEventListener("change", () => {
    inpWeek.value = getISOWeek(inpTanggal.value);
    if (inpPolaShift.value !== "540") {
      inpPolaShift.value = getDefaultPolaShift(inpTanggal.value);
    }
    recalculateAll();
  });

  inpPolaShift.addEventListener("change", recalculateAll);
  document.getElementById("btnAddProd").addEventListener("click", () => addProductAndLossBlock());
  document.getElementById("btnSubmitForm").addEventListener("click", handleSubmitForm);

  addProductAndLossBlock();
  recalculateAll();
}

function syncProductIndices() {
  const prodRows = document.querySelectorAll(".prod-row");
  const lossBlocks = document.querySelectorAll(".loss-block");

  prodRows.forEach((row, idx) => {
    const num = idx + 1;
    const prodVal = row.querySelector(".inp-produk").value;
    row.querySelector(".prod-row-title").textContent = `PRODUK ${num}`;

    if (lossBlocks[idx]) {
      lossBlocks[idx].querySelector(".loss-block-title").textContent = prodVal
        ? `PRODUK ${num} — ${prodVal}`
        : `PRODUK ${num}`;
    }
  });
}

function attachStrictValidation(prodRow) {
  const inpProduk = prodRow.querySelector(".inp-produk");
  const inpSpeed = prodRow.querySelector(".inp-speed");
  const inpOutput = prodRow.querySelector(".inp-output");
  const inpWaste = prodRow.querySelector(".inp-waste");
  const inpRpm = prodRow.querySelector(".inp-rpm");
  const inpFeeding = prodRow.querySelector(".inp-feeding");

  // 2. Item Produk: Auto Huruf Besar + Wajib Nyambung (Tanpa Spasi, "-", atau "_")
  inpProduk.addEventListener("input", () => {
    const start = inpProduk.selectionStart;
    const end = inpProduk.selectionEnd;
    inpProduk.value = inpProduk.value.toUpperCase();
    inpProduk.setSelectionRange(start, end);

    const val = inpProduk.value;
    if (val !== "" && !isValidItemCode(val)) {
      inpProduk.classList.add("input-invalid");
    } else {
      inpProduk.classList.remove("input-invalid");
    }
    syncProductIndices();
  });

  inpProduk.addEventListener("blur", async () => {
    const val = inpProduk.value;
    if (val !== "" && !isValidItemCode(val)) {
      inpProduk.classList.add("input-invalid");
      await showDialog({
        title: "Format Item Produk Salah",
        message: `Item Produk "${val}" tidak valid.\n\nPenulisan Item Produk wajib HURUF BESAR semua, NYAMBUNG (tanpa spasi), dan DILARANG menggunakan tanda strip (-), garis bawah (_), atau simbol lainnya.\n\nContoh benar: MBBK7501`
      });
    }
  });

  // 3. Speed, Output, Residu: Wajib Angka & Koma Pakai Titik (.)
  const decimalFields = [
    { el: inpSpeed, label: "Speed (kg/menit)" },
    { el: inpOutput, label: "Output (kg)" },
    { el: inpWaste, label: "Residu / Waste (kg)" }
  ];

  decimalFields.forEach(({ el, label }) => {
    el.addEventListener("input", () => {
      const val = el.value.trim();
      if (val !== "" && !isValidDotNumber(val)) {
        el.classList.add("input-invalid");
      } else {
        el.classList.remove("input-invalid");
      }
    });

    el.addEventListener("blur", async () => {
      const val = el.value.trim();
      if (val === "") return;
      if (val.includes(",")) {
        el.classList.add("input-invalid");
        await showDialog({
          title: "Gunakan Titik (.) untuk Koma",
          message: `Pada kolom ${label} ("${val}"), penulisan angka desimal wajib menggunakan TITIK (.), bukan koma (,).\n\nContoh benar: 12.5`
        });
      } else if (!isValidDotNumber(val)) {
        el.classList.add("input-invalid");
        await showDialog({
          title: `Format ${label} Tidak Valid`,
          message: `Kolom ${label} wajib diisi angka (gunakan titik "." untuk desimal).`
        });
      }
    });
  });

  // 4. RPM & Feeding: Wajib Angka
  const numericFields = [
    { el: inpRpm, label: "RPM Extruder" },
    { el: inpFeeding, label: "Feeding" }
  ];

  numericFields.forEach(({ el, label }) => {
    el.addEventListener("input", () => {
      const val = el.value.trim();
      if (val !== "" && !isValidDotNumber(val)) {
        el.classList.add("input-invalid");
      } else {
        el.classList.remove("input-invalid");
      }
    });

    el.addEventListener("blur", async () => {
      const val = el.value.trim();
      if (val === "") return;
      if (val.includes(",")) {
        el.classList.add("input-invalid");
        await showDialog({
          title: "Gunakan Titik (.) untuk Desimal",
          message: `Pada kolom ${label} ("${val}"), gunakan tanda titik (.) untuk desimal, bukan koma (,).`
        });
      } else if (!isValidDotNumber(val)) {
        el.classList.add("input-invalid");
        await showDialog({
          title: `${label} Wajib Angka`,
          message: `Kolom ${label} ("${val}") wajib diisi angka saja tanpa huruf atau spasi.`
        });
      }
    });
  });
}

function addProductAndLossBlock() {
  const prodContainer = document.getElementById("prodRowsContainer");
  const lossContainer = document.getElementById("lossBlocksContainer");
  const nextNum = prodContainer.querySelectorAll(".prod-row").length + 1;

  const prodRow = document.createElement("div");
  prodRow.className = "prod-row sub-block";
  prodRow.innerHTML = `
    <div class="sub-block-header">
      <span class="prod-row-title">PRODUK ${nextNum}</span>
      <button type="button" class="btn btn-danger-soft btn-remove-prod" style="min-height:32px; padding:2px 10px; font-size:0.78rem;">Hapus</button>
    </div>
    <div class="sub-block-body">
      <div class="saas-grid-3" style="margin-bottom:14px;">
        <div class="saas-field">
          <label>Item Produk (Nyambung Tanpa Simbol)</label>
          <input type="text" class="inp-produk" placeholder="Contoh: MBBK7501" style="text-transform:uppercase;">
        </div>
        <div class="saas-field">
          <label>Speed (kg/menit — Desimal Titik)</label>
          <input type="text" inputmode="decimal" class="inp-speed" placeholder="Contoh: 4.5">
        </div>
        <div class="saas-field">
          <label>Output (kg — Desimal Titik)</label>
          <input type="text" inputmode="decimal" class="inp-output" placeholder="Contoh: 1250.5">
        </div>
      </div>
      <div class="saas-grid-3">
        <div class="saas-field">
          <label>Residu / Waste (kg — Desimal Titik)</label>
          <input type="text" inputmode="decimal" class="inp-waste" value="0">
        </div>
        <div class="saas-field">
          <label>RPM Extruder (Wajib Angka)</label>
          <input type="text" inputmode="decimal" class="inp-rpm" placeholder="Contoh: 350">
        </div>
        <div class="saas-field">
          <label>Feeding (Wajib Angka)</label>
          <input type="text" inputmode="decimal" class="inp-feeding" placeholder="Contoh: 45">
        </div>
      </div>
      <div style="margin-top:14px; padding-top:14px; border-top:1px dashed #E5E7EB; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-size:0.82rem; font-weight:700; color:#111827;">Working Time Produk (Otomatis)</div>
          <div style="font-size:0.76rem; color:#6B7280;">Dihitung otomatis dari rentang jam RUN dikurangi total losses produk ini</div>
        </div>
        <div style="display:flex; align-items:center; gap:8px;">
          <input type="number" class="inp-wt-prod locked-field" value="0" readonly tabindex="-1" style="width:110px; height:40px; text-align:center; border-radius:10px; border:1.5px solid #E5E7EB; font-size:0.98rem;">
          <span style="font-size:0.84rem; font-weight:700; color:#374151;">Menit</span>
        </div>
      </div>
    </div>
  `;

  attachStrictValidation(prodRow);

  const lossBlock = document.createElement("div");
  lossBlock.className = "loss-block sub-block";
  lossBlock.innerHTML = `
    <div class="sub-block-header">
      <span class="loss-block-title">PRODUK ${nextNum}</span>
      <button type="button" class="btn btn-amber btn-add-loss-row" style="min-height:32px; padding:2px 12px; font-size:0.78rem;">+ Baris</button>
    </div>
    <div class="sub-block-body">
      <div class="loss-table-wrap">
        <table class="loss-sheet-table">
          <thead>
            <tr>
              <th style="width:195px;">Dari (Jam 24H)</th>
              <th style="width:195px;">Sampai (Jam 24H)</th>
              <th style="width:78px;">Menit</th>
              <th>Keterangan Kegiatan</th>
              <th style="width:190px;">Tipe Losess</th>
              <th style="width:44px;"></th>
            </tr>
          </thead>
          <tbody class="loss-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  const tbody = lossBlock.querySelector(".loss-tbody");
  for (let i = 0; i < 4; i++) {
    appendLossTableRow(tbody);
  }

  lossBlock.querySelector(".btn-add-loss-row").addEventListener("click", () => {
    appendLossTableRow(tbody);
  });

  prodRow.querySelector(".btn-remove-prod").addEventListener("click", () => {
    if (document.querySelectorAll(".prod-row").length > 1) {
      prodRow.remove();
      lossBlock.remove();
      syncProductIndices();
      recalculateAll();
    }
  });

  prodContainer.appendChild(prodRow);
  lossContainer.appendChild(lossBlock);
  syncProductIndices();
  recalculateAll();
}

function appendLossTableRow(tbody) {
  const tr = document.createElement("tr");
  tr.className = "loss-tr";
  tr.innerHTML = `
    <td>
      <div class="time-24-group">
        <select class="sel-dari-h">${HOUR_OPTIONS}</select>
        <span>:</span>
        <select class="sel-dari-m">${MIN_OPTIONS}</select>
        <button type="button" class="btn-clear-time btn-clear-dari" title="Hapus jam mulai">×</button>
      </div>
    </td>
    <td>
      <div class="time-24-group">
        <select class="sel-sampai-h">${HOUR_OPTIONS}</select>
        <span>:</span>
        <select class="sel-sampai-m">${MIN_OPTIONS}</select>
        <button type="button" class="btn-clear-time btn-clear-sampai" title="Hapus jam selesai">×</button>
      </div>
    </td>
    <td><input type="number" class="inp-menit-loss locked-field" value="0" readonly tabindex="-1"></td>
    <td><input type="text" list="lossList" class="inp-ket-kegiatan" placeholder="Pilih / ketik kegiatan"></td>
    <td>
      <select class="inp-tipe-loss">
        <option value="">-- Pilih Tipe --</option>
        <option value="RUN">RUN</option>
        <option value="START UP">START UP</option>
        <option value="CHANGE JIG">CHANGE JIG</option>
        <option value="SETUP LOSS">SETUP LOSS</option>
        <option value="FAILURE">FAILURE</option>
        <option value="MINOR LOSS">MINOR LOSS</option>
        <option value="PLAN DOWNTIME">PLAN DOWNTIME</option>
        <option value="SPEED LOSS">SPEED LOSS</option>
        <option value="DEFECT LOSS">DEFECT LOSS</option>
        <option value="OTHER LOSS">OTHER LOSS</option>
      </select>
    </td>
    <td style="text-align:center;">
      <button type="button" class="btn-del-tr btn-danger-soft" title="Hapus baris" style="width:32px; height:36px; border-radius:8px; font-weight:800; cursor:pointer;">×</button>
    </td>
  `;

  const dariH = tr.querySelector(".sel-dari-h");
  const dariM = tr.querySelector(".sel-dari-m");
  const sampaiH = tr.querySelector(".sel-sampai-h");
  const sampaiM = tr.querySelector(".sel-sampai-m");
  const inpMenit = tr.querySelector(".inp-menit-loss");
  const inpKet = tr.querySelector(".inp-ket-kegiatan");
  const inpTipe = tr.querySelector(".inp-tipe-loss");

  const handleTimeChange = (isEndChanged) => {
    const startStr = getTimeString(dariH, dariM);
    const endStr = getTimeString(sampaiH, sampaiM);
    inpMenit.value = calcDiffMinutes(startStr, endStr);

    if (isEndChanged && endStr) {
      const nextTr = tr.nextElementSibling;
      if (nextTr && nextTr.classList.contains("loss-tr")) {
        const nextDariH = nextTr.querySelector(".sel-dari-h");
        const nextDariM = nextTr.querySelector(".sel-dari-m");
        setTimeString(nextDariH, nextDariM, endStr);
        const nextEndStr = getTimeString(nextTr.querySelector(".sel-sampai-h"), nextTr.querySelector(".sel-sampai-m"));
        nextTr.querySelector(".inp-menit-loss").value = calcDiffMinutes(endStr, nextEndStr);
      }
    }
    recalculateAll();
  };

  dariH.addEventListener("change", () => handleTimeChange(false));
  dariM.addEventListener("change", () => handleTimeChange(false));
  sampaiH.addEventListener("change", () => handleTimeChange(true));
  sampaiM.addEventListener("change", () => handleTimeChange(true));

  tr.querySelector(".btn-clear-dari").addEventListener("click", () => {
    setTimeString(dariH, dariM, "");
    inpMenit.value = 0;
    recalculateAll();
  });

  tr.querySelector(".btn-clear-sampai").addEventListener("click", () => {
    setTimeString(sampaiH, sampaiM, "");
    inpMenit.value = 0;
    recalculateAll();
  });

  inpKet.addEventListener("input", () => {
    const val = inpKet.value.trim().toUpperCase();
    const found = currentState.initData.lossesDictionary.find((l) => l.keterangan.toUpperCase() === val);
    if (found && found.kategori) {
      inpTipe.value = found.kategori.toUpperCase();
    }
    recalculateAll();
  });

  inpTipe.addEventListener("change", recalculateAll);

  tr.querySelector(".btn-del-tr").addEventListener("click", () => {
    if (tbody.querySelectorAll(".loss-tr").length > 1) {
      tr.remove();
      recalculateAll();
    }
  });

  tbody.appendChild(tr);
}

function recalculateAll() {
  const targetShift = Number(document.getElementById("inpPolaShift")?.value) || 0;

  const prodRows = document.querySelectorAll(".prod-row");
  const lossBlocks = document.querySelectorAll(".loss-block");

  let grandTotalWorkingTime = 0;
  let grandTotalLosses = 0;

  prodRows.forEach((pRow, idx) => {
    const wtInput = pRow.querySelector(".inp-wt-prod");
    const lBlock = lossBlocks[idx];
    if (!lBlock || !wtInput) return;

    let firstStartStr = "";
    let lastEndStr = "";
    let prodLossMinutes = 0;

    lBlock.querySelectorAll(".loss-tr").forEach((tr) => {
      const sStr = getTimeString(tr.querySelector(".sel-dari-h"), tr.querySelector(".sel-dari-m"));
      const eStr = getTimeString(tr.querySelector(".sel-sampai-h"), tr.querySelector(".sel-sampai-m"));
      const rowMenit = Number(tr.querySelector(".inp-menit-loss").value) || 0;
      const tipeLoss = tr.querySelector(".inp-tipe-loss").value;

      if (sStr && !firstStartStr) firstStartStr = sStr;
      if (eStr) lastEndStr = eStr;

      if (tipeLoss && tipeLoss !== "RUN" && rowMenit > 0) {
        prodLossMinutes += rowMenit;
      }
    });

    const spanMinutes = (firstStartStr && lastEndStr) ? calcDiffMinutes(firstStartStr, lastEndStr) : 0;
    const netWorkingTime = Math.max(0, spanMinutes - prodLossMinutes);

    wtInput.value = netWorkingTime;
    grandTotalWorkingTime += netWorkingTime;
    grandTotalLosses += prodLossMinutes;
  });

  const totalAccounted = grandTotalWorkingTime + grandTotalLosses;
  const remaining = targetShift - totalAccounted;

  const kpiWT = document.getElementById("kpiWorkingTime");
  const kpiTarget = document.getElementById("kpiTargetShift");
  const kpiLoss = document.getElementById("kpiTotalLosses");
  const kpiRem = document.getElementById("kpiRemaining");
  const kpiBadge = document.getElementById("kpiStatusBadge");
  const kpiRemNote = document.getElementById("kpiRemainingNote");

  if (kpiWT) kpiWT.textContent = `${grandTotalWorkingTime} mnt`;
  if (kpiTarget) kpiTarget.textContent = `${targetShift} mnt`;
  if (kpiLoss) kpiLoss.textContent = `${grandTotalLosses} mnt`;
  if (kpiRem) kpiRem.textContent = `${remaining} mnt`;

  if (kpiBadge && kpiRemNote) {
    kpiBadge.className = "kpi-meta";
    kpiRemNote.className = "kpi-meta";
    if (remaining === 0 && targetShift > 0) {
      kpiBadge.classList.add("status-ok");
      kpiBadge.textContent = "Waktu Shift Pas 100%";
      kpiRemNote.classList.add("status-ok");
      kpiRemNote.textContent = "Lengkap sesuai target";
    } else if (remaining < 0) {
      kpiBadge.classList.add("status-warn");
      kpiBadge.textContent = `Melebihi ${Math.abs(remaining)} mnt`;
      kpiRemNote.classList.add("status-warn");
      kpiRemNote.textContent = "Cek kembali rentang jam";
    } else {
      kpiBadge.textContent = `Total ${totalAccounted} / ${targetShift} mnt`;
      kpiRemNote.textContent = "Sisa menit tersedia";
    }
  }
}

async function handleSubmitForm() {
  const tanggal = document.getElementById("inpTanggal").value;
  const week = document.getElementById("inpWeek").value;
  const mesin = document.getElementById("inpMesin").value;
  const shift = document.getElementById("inpShift").value;
  const inpOperatorEl = document.getElementById("inpOperator");
  const operator = inpOperatorEl.value.trim().toUpperCase();
  inpOperatorEl.value = operator;
  const inputBy = currentState.user?.nama || "";

  if (!tanggal || !operator) {
    await showDialog({ title: "Data Belum Lengkap", message: "Tanggal produksi dan Nama Operator wajib diisi." });
    return;
  }

  const prodRows = document.querySelectorAll(".prod-row");
  const lossBlocks = document.querySelectorAll(".loss-block");

  const produksi = [];
  const losses = [];
  let totalWorkingTime = 0;

  for (let idx = 0; idx < prodRows.length; idx++) {
    const row = prodRows[idx];
    const prodLabel = `PRODUK ${idx + 1}`;

    const inpProduk = row.querySelector(".inp-produk");
    const inpSpeed = row.querySelector(".inp-speed");
    const inpOutput = row.querySelector(".inp-output");
    const inpWaste = row.querySelector(".inp-waste");
    const inpRpm = row.querySelector(".inp-rpm");
    const inpFeeding = row.querySelector(".inp-feeding");

    inpProduk.value = inpProduk.value.toUpperCase();
    const rawProduk = inpProduk.value;
    const speedStr = inpSpeed.value.trim();
    const outputStr = inpOutput.value.trim();
    const wasteStr = inpWaste.value.trim();
    const workingTimeProd = Number(row.querySelector(".inp-wt-prod").value) || 0;
    const rpmStr = inpRpm.value.trim();
    const feedingStr = inpFeeding.value.trim();

    // Validasi 2: Item Produk wajib diisi, huruf besar, nyambung tanpa spasi, tanpa "-" atau "_"
    if (!rawProduk) {
      await showDialog({ title: "Data Produk Kosong", message: `Pada ${prodLabel}, Item Produk wajib diisi.` });
      return;
    }
    if (!isValidItemCode(rawProduk)) {
      inpProduk.classList.add("input-invalid");
      await showDialog({
        title: "Format Item Produk Salah",
        message: `Pada ${prodLabel} ("${rawProduk}"), penulisan Item Produk wajib HURUF BESAR semua, NYAMBUNG (tanpa spasi), dan DILARANG memakai tanda strip (-), garis bawah (_), atau simbol lainnya.`
      });
      return;
    }

    // Validasi 3: Speed, Output, Residu wajib angka & koma pakai titik (.)
    const decChecks = [
      { str: speedStr, name: "Speed (kg/menit)", el: inpSpeed },
      { str: outputStr, name: "Output (kg)", el: inpOutput },
      { str: wasteStr, name: "Residu / Waste (kg)", el: inpWaste }
    ];

    for (const item of decChecks) {
      if (item.str === "") {
        item.el.classList.add("input-invalid");
        await showDialog({ title: "Data Belum Lengkap", message: `Pada ${prodLabel}, kolom ${item.name} wajib diisi.` });
        return;
      }
      if (item.str.includes(",")) {
        item.el.classList.add("input-invalid");
        await showDialog({
          title: "Gunakan Titik (.) untuk Koma",
          message: `Pada ${prodLabel}, kolom ${item.name} ("${item.str}") menggunakan koma.\n\nWajib gunakan tanda TITIK (.) sebagai pemisah desimal.`
        });
        return;
      }
      if (!isValidDotNumber(item.str)) {
        item.el.classList.add("input-invalid");
        await showDialog({
          title: `Format ${item.name} Salah`,
          message: `Pada ${prodLabel}, kolom ${item.name} wajib diisi angka valid dengan titik (.) untuk desimal.`
        });
        return;
      }
    }

    // Validasi 4: RPM & Feeding wajib angka
    const numChecks = [
      { str: rpmStr, name: "RPM Extruder", el: inpRpm },
      { str: feedingStr, name: "Feeding", el: inpFeeding }
    ];

    for (const item of numChecks) {
      if (item.str === "") {
        item.el.classList.add("input-invalid");
        await showDialog({ title: "Data Belum Lengkap", message: `Pada ${prodLabel}, kolom ${item.name} wajib diisi.` });
        return;
      }
      if (item.str.includes(",")) {
        item.el.classList.add("input-invalid");
        await showDialog({
          title: "Gunakan Titik (.) untuk Desimal",
          message: `Pada ${prodLabel}, kolom ${item.name} ("${item.str}") wajib memakai titik (.) jika desimal, bukan koma (,).`
        });
        return;
      }
      if (!isValidDotNumber(item.str)) {
        item.el.classList.add("input-invalid");
        await showDialog({
          title: `${item.name} Wajib Angka`,
          message: `Pada ${prodLabel}, kolom ${item.name} ("${item.str}") wajib diisi angka saja.`
        });
        return;
      }
    }

    const speed = Number(speedStr);
    const output = Number(outputStr);
    const waste = Number(wasteStr);
    const rpm = Number(rpmStr);
    const feeding = Number(feedingStr);

    // Validasi 5: Log Kegiatan & Losses (4 kolom wajib sejajar: Dari, Sampai, Keterangan, Tipe Losess)
    if (lossBlocks[idx]) {
      const trList = lossBlocks[idx].querySelectorAll(".loss-tr");
      for (let rIdx = 0; rIdx < trList.length; rIdx++) {
        const tr = trList[rIdx];
        const rowNum = rIdx + 1;
        const dariH = tr.querySelector(".sel-dari-h");
        const dariM = tr.querySelector(".sel-dari-m");
        const sampaiH = tr.querySelector(".sel-sampai-h");
        const sampaiM = tr.querySelector(".sel-sampai-m");
        const inpKet = tr.querySelector(".inp-ket-kegiatan");
        const inpTipe = tr.querySelector(".inp-tipe-loss");

        const sStr = getTimeString(dariH, dariM);
        const eStr = getTimeString(sampaiH, sampaiM);
        const durasi = Number(tr.querySelector(".inp-menit-loss").value) || 0;
        const ket = inpKet.value.trim();
        const kategori = inpTipe.value;

        // Cek jam menggantung (hanya pilih jam tanpa menit atau sebaliknya)
        if (hasPartialTime(dariH, dariM) || hasPartialTime(sampaiH, sampaiM)) {
          await showDialog({
            title: "Format Jam Belum Lengkap",
            message: `Pada ${prodLabel} (Baris ${rowNum}), pilihan Jam dan Menit harus diisi lengkap.`
          });
          return;
        }

        // Cek salah satu jam kosong (Dari terisi tapi Sampai kosong, atau sebaliknya)
        if (sStr && !eStr) {
          await showDialog({
            title: "Jam Sampai Belum Diisi",
            message: `Pada ${prodLabel} (Baris ${rowNum}), kolom "Dari (${sStr})" sudah terisi tetapi "Sampai" masih kosong.\n\nJika kegiatan sudah selesai di baris sebelumnya, klik tombol "×" di samping jam ${sStr} untuk menghapusnya.`
          });
          return;
        }

        if (!sStr && eStr) {
          await showDialog({
            title: "Jam Dari Belum Diisi",
            message: `Pada ${prodLabel} (Baris ${rowNum}), kolom "Sampai (${eStr})" sudah terisi tetapi "Dari" masih kosong.`
          });
          return;
        }

        const hasTime = Boolean(sStr && eStr);
        const hasDesc = Boolean(ket);
        const hasType = Boolean(kategori);

        // Jika salah satu terisi (jam / keterangan / tipe), maka keempat-empatnya WAJIB terisi lengkap
        if (hasTime || hasDesc || hasType) {
          if (!hasTime) {
            await showDialog({
              title: "Jam Dari & Sampai Wajib Diisi",
              message: `Pada ${prodLabel} (Baris ${rowNum}), Anda sudah mengisi Keterangan Kegiatan / Tipe Losess, tetapi jam "Dari" dan "Sampai" belum diisi.`
            });
            return;
          }

          if (!hasDesc && !hasType) {
            await showDialog({
              title: "Keterangan & Tipe Losess Wajib Diisi",
              message: `Pada ${prodLabel} (Baris ${rowNum}, pukul ${sStr}–${eStr}), kolom "Keterangan Kegiatan" dan "Tipe Losess" masih kosong.`
            });
            return;
          }

          if (!hasDesc) {
            await showDialog({
              title: "Keterangan Kegiatan Wajib Diisi",
              message: `Pada ${prodLabel} (Baris ${rowNum}, pukul ${sStr}–${eStr}), kolom "Keterangan Kegiatan" masih kosong.\n\nSilakan isi keterangan kegiatannya (misal: Running normal, Pemanasan mesin, dll).`
            });
            return;
          }

          if (!hasType) {
            await showDialog({
              title: "Tipe Losess Wajib Dipilih",
              message: `Pada ${prodLabel} (Baris ${rowNum}, pukul ${sStr}–${eStr}), kolom "Tipe Losess" belum dipilih.\n\nSilakan pilih "RUN" jika mesin berjalan lancar, atau pilih kategori loss yang sesuai.`
            });
            return;
          }
        }

        if (kategori && kategori !== "RUN" && durasi > 0) {
          losses.push({
            keterangan: `[${rawProduk}] ${ket} (${sStr}-${eStr})`.trim(),
            kategori,
            durasi
          });
        }
      }
    }

    if (workingTimeProd <= 0) {
      await showDialog({
        title: "Working Time Masih 0",
        message: `Working Time pada ${prodLabel} (${rawProduk}) masih 0 menit. Pastikan log kegiatan RUN / produksi pada tabel bawah sudah diisi jam mulai dan selesainya.`
      });
      return;
    }

    totalWorkingTime += workingTimeProd;
    produksi.push({ produk: rawProduk, speed, output, waste, workingTimeProd, rpm, feeding });
  }

  const confirmed = await showDialog({
    title: "Konfirmasi Simpan Laporan",
    message: `Simpan laporan Divisi ${currentState.activeDivisi} - Mesin ${mesin} (${shift})?\n\n• Akun Penginput: ${inputBy}\n• Operator: ${operator}\n• Jumlah Produk: ${produksi.length}\n• Total Working Time: ${totalWorkingTime} menit\n• Catatan Losses: ${losses.length} item`,
    confirmText: "Ya, Simpan Sekarang",
    cancelText: "Periksa Lagi"
  });

  if (!confirmed) return;

  try {
    const payload = {
      action: "submit_production",
      divisi: currentState.activeDivisi,
      area: currentState.initData.divisionInfo.nama,
      tanggal,
      week,
      mesin,
      shift,
      operator,
      inputBy,
      workingTimeTotal: totalWorkingTime,
      produksi,
      losses
    };

    const res = await apiPost(payload, "Menyimpan ke database spreadsheet...");
    await showDialog({ title: "Berhasil Tersimpan", message: res.message });
    initForm(currentState);
  } catch (err) {
    await showDialog({ title: "Gagal Menyimpan", message: err.message });
  }
}
