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
      .oee-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        align-items: end;
      }
      .oee-grid-4 {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
        align-items: end;
      }
      @media (max-width: 900px) {
        .oee-grid-3, .oee-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 600px) {
        .oee-grid-3, .oee-grid-4 { grid-template-columns: 1fr; }
      }
      .oee-field label {
        display: block;
        font-size: 0.88rem;
        font-weight: 800;
        margin-bottom: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .oee-field input, .oee-field select {
        width: 100%;
        height: 48px;
        padding: 8px 12px;
        font-size: 1rem;
        font-weight: 600;
        border: 2px solid #111827;
        background: #FFFFFF;
      }
      .locked-field {
        background: #E2E8F0 !important;
        color: #0F172A !important;
        font-weight: 800 !important;
        cursor: not-allowed !important;
        pointer-events: none !important;
        user-select: none;
      }
      .item-box {
        border: 2px solid #111827;
        background: #F8FAFC;
        margin-bottom: 18px;
      }
      .item-box-header {
        background: #0F172A;
        color: #FFFFFF;
        padding: 10px 14px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-weight: 800;
        letter-spacing: 0.5px;
      }
      .item-box-body {
        padding: 14px;
      }
      .loss-table-wrap {
        overflow-x: auto;
      }
      .loss-sheet-table {
        width: 100%;
        border-collapse: collapse;
        min-width: 940px;
        background: #FFFFFF;
      }
      .loss-sheet-table th {
        background: #E2E8F0;
        border: 2px solid #111827;
        padding: 8px 6px;
        font-size: 0.88rem;
        font-weight: 800;
        text-align: center;
      }
      .loss-sheet-table td {
        border: 2px solid #111827;
        padding: 5px;
        vertical-align: middle;
      }
      .time-24-group {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
      }
      .time-24-group select {
        height: 40px;
        padding: 2px 6px;
        font-size: 0.92rem;
        font-weight: 700;
        border: 1.5px solid #64748B;
        background: #FFFFFF;
        min-width: 72px;
        width: 72px;
      }
      .btn-clear-time {
        height: 40px;
        width: 30px;
        background: #F1F5F9;
        border: 1.5px solid #64748B;
        color: #475569;
        font-weight: 900;
        cursor: pointer;
        flex-shrink: 0;
      }
      .btn-clear-time:hover {
        background: #FEE2E2;
        color: #DC2626;
        border-color: #DC2626;
      }
      .loss-sheet-table input.inp-ket-kegiatan,
      .loss-sheet-table select.inp-tipe-loss {
        width: 100%;
        height: 40px;
        padding: 4px 8px;
        font-size: 0.92rem;
        font-weight: 700;
        border: 1.5px solid #64748B;
        background: #FFFFFF;
      }
      .loss-sheet-table input.inp-menit-loss {
        width: 100%;
        height: 40px;
        border: 1.5px solid #64748B;
        text-align: center;
        font-size: 0.95rem;
      }
      .guide-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.86rem;
        margin-bottom: 14px;
      }
      .guide-table th, .guide-table td {
        border: 2px solid #111827;
        padding: 8px 10px;
        vertical-align: top;
        text-align: left;
      }
      .guide-table th {
        background: #F1F5F9;
        font-weight: 900;
        text-align: center;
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
        <div class="modal-header">
          <h3>PANDUAN PEMILIHAN TIPE LOSS & RUN</h3>
          <button type="button" id="btnCloseGuide" class="btn btn-danger" style="min-height:36px; padding:4px 12px;">TUTUP</button>
        </div>
        <div style="overflow-x:auto;">
          <table class="guide-table">
            <thead>
              <tr>
                <th style="width:140px;">Tipe Loss</th>
                <th style="width:270px;">Kapan Dipilih?</th>
                <th>Contoh Kasus</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="background:#0000FF; color:#FFFFFF; font-weight:900; text-align:center;">START UP</td>
                <td>Semua persiapan <strong>SEBELUM mesin RUN</strong> pertama kali (Awal shift / Awal minggu / awal jalan / awal ganti produk).</td>
                <td><ul><li>Pemanasan mesin & diehead awal shift / awal ganti produk</li><li>Checklist awal shift (cek magnet & cek pisau di jam awal / ganti produk)</li><li>Cleaning mesin di awal shift / awal ganti produk</li><li>Setting mesin di awal produksi / awal ganti produk</li></ul></td>
              </tr>
              <tr>
                <td style="background:#00FFAA; color:#111827; font-weight:900; text-align:center;">CHANGE JIG</td>
                <td>Bongkar-pasang komponen fisik / alat mekanis <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Bongkar / pasang diehead</li><li>Ganti screen / saringan kawat</li><li>Ganti pisau potong</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FF1493; color:#FFFFFF; font-weight:900; text-align:center;">SETUP LOSS</td>
                <td>Cleaning & penyetelan parameter akibat pergantian jenis produk/warna <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Cleaning mesin & cutting di tengah running mesin akibat bahan overload</li><li>Setel ulang parameter (speed, RPM, suhu) di tengah running mesin</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FF0000; color:#FFFFFF; font-weight:900; text-align:center;">FAILURE</td>
                <td>Mesin berhenti karena kerusakan / error mekanis yang butuh perbaikan teknis oleh maintenance atau operator dalam waktu <strong>lebih dari 10 menit</strong>.</td>
                <td><ul><li>Coupling spindle lepas / patah</li><li>Service main valve / drive error</li><li>Perbaikan spindle / motor</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FFE4E1; color:#111827; font-weight:900; text-align:center;">MINOR LOSS</td>
                <td>Mesin berhenti singkat (<strong>&lt; 5–10 menit</strong>) akibat gangguan ringan yang diatasi sendiri oleh operator.</td>
                <td><ul><li>Bahan tersangkut (jammed) sebentar</li><li>Sensor kotor lalu dibersihkan</li><li>Mesin overload sebentar lalu di-reset</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FFFF00; color:#111827; font-weight:900; text-align:center;">PLAN DOWNTIME</td>
                <td>Waktu berhenti yang sudah direncanakan dari jadwal kerja resmi pabrik.</td>
                <td><ul><li>Jam Istirahat resmi</li><li>Preventive Maintenance (PM) terencana</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FFA500; color:#111827; font-weight:900; text-align:center;">OTHER LOSS</td>
                <td>Kehilangan waktu yang tidak termasuk kategori di atas, misalnya menunggu material, menunggu QC, menunggu forklift, listrik padam, instruksi produksi, dan penyebab lainnya.</td>
                <td><ul><li>Mati listrik dari PLN</li><li>Menunggu bahan baku / nunggu hasil timbangan / nunggu tim Quality</li><li>Menunggu mix</li></ul></td>
              </tr>
              <tr>
                <td style="background:#198754; color:#FFFFFF; font-weight:900; text-align:center;">RUN</td>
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
                <td style="background:#FEE2E2; font-weight:800; text-align:center;">SEBELUM MESIN RUN (Awal Shift / Awal Produksi):</td>
              </tr>
              <tr>
                <td>Apapun kegiatannya untuk persiapan menjalankan mesin — baik itu pemanasan (heating), bongkar/pasang komponen (Change Jig), pencucian/pembilasan (Cleaning), maupun penyetelan parameter — jika dilakukan sebelum produk pertama keluar dan mesin belum RUN, <strong>WAJIB DIKATEGORIKAN SEBAGAI START UP</strong>.</td>
              </tr>
              <tr>
                <td style="background:#FEE2E2; font-weight:800; text-align:center;">SETELAH MESIN SEMPAT RUN (Tengah Shift):</td>
              </tr>
              <tr>
                <td>Bongkar-pasang komponen fisik masuk ke <strong>CHANGE JIG</strong></td>
              </tr>
              <tr>
                <td>Cleaning / Penyesuaian parameter karena bahan overload masuk ke <strong>SETUP LOSS</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- BANNER STATUS WORKING TIME OTOMATIS -->
    <div id="timeStatusBanner" class="time-banner">
      TARGET SHIFT: ${defaultPola} MENIT | TOTAL WORKING TIME: 0 MENIT | SISA: ${defaultPola} MENIT
    </div>

    <!-- KARTU 1: IDENTITAS PRODUKSI -->
    <div class="card">
      <h2 class="card-title">1. IDENTITAS PRODUKSI (${divisionInfo.nama.toUpperCase()})</h2>
      <div class="oee-grid-3">
        <div class="oee-field">
          <label for="inpTanggal">TANGGAL</label>
          <input type="date" id="inpTanggal" value="${today}">
        </div>
        <div class="oee-field">
          <label for="inpWeek">WEEK (OTOMATIS)</label>
          <input type="number" id="inpWeek" class="locked-field" value="${defaultWeek}" readonly tabindex="-1">
        </div>
        <div class="oee-field">
          <label for="inpPolaShift">POLA JAM KERJA</label>
          <select id="inpPolaShift">
            <option value="540" ${defaultPola === "540" ? "selected" : ""}>2 SHIFT (540 MENIT)</option>
            <option value="480" ${defaultPola === "480" ? "selected" : ""}>3 SHIFT SENIN-JUMAT (480 MENIT)</option>
            <option value="300" ${defaultPola === "300" ? "selected" : ""}>3 SHIFT SABTU (300 MENIT)</option>
          </select>
        </div>
        <div class="oee-field">
          <label for="inpMesin">MESIN</label>
          <select id="inpMesin">${machineOptions}</select>
        </div>
        <div class="oee-field">
          <label for="inpShift">SHIFT</label>
          <select id="inpShift">
            <option value="SHIFT 1">SHIFT 1</option>
            <option value="SHIFT 2">SHIFT 2</option>
            <option value="SHIFT 3">SHIFT 3</option>
          </select>
        </div>
        <div class="oee-field">
          <label for="inpOperator">OPERATOR</label>
          <input type="text" id="inpOperator" placeholder="Nama operator">
        </div>
      </div>
    </div>

    <!-- KARTU 2: DATA OUTPUT PRODUKSI -->
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px; gap:10px; flex-wrap:wrap;">
        <h2 style="font-size:1.15rem; font-weight:900;">2. OUTPUT PRODUKSI</h2>
        <button type="button" id="btnAddProd" class="btn btn-primary" style="min-height:42px; padding:6px 14px;">+ PRODUK</button>
      </div>
      <div id="prodRowsContainer"></div>
    </div>

    <!-- KARTU 3: CATATAN KEGIATAN & LOSSES PER PRODUK -->
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px; gap:10px; flex-wrap:wrap;">
        <h2 style="font-size:1.15rem; font-weight:900;">3. LOG KEGIATAN & LOSSES PER PRODUK (FORMAT 24 JAM)</h2>
        <button type="button" id="btnOpenGuide" class="btn btn-primary" style="min-height:42px; padding:6px 14px;">PANDUAN TIPE LOSS</button>
      </div>
      <div id="lossBlocksContainer"></div>
    </div>

    <!-- TOMBOL SIMPAN UTAMA -->
    <button type="button" id="btnSubmitForm" class="btn btn-success btn-block" style="font-size:1.15rem; min-height:56px;">
      SIMPAN LAPORAN PRODUKSI
    </button>
  `;

  // Event Modal Panduan Tipe Loss
  const guideModal = document.getElementById("guideLossModal");
  document.getElementById("btnOpenGuide").addEventListener("click", () => guideModal.classList.remove("hidden"));
  document.getElementById("btnCloseGuide").addEventListener("click", () => guideModal.classList.add("hidden"));
  guideModal.addEventListener("click", (e) => {
    if (e.target === guideModal) guideModal.classList.add("hidden");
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
    const prodVal = row.querySelector(".inp-produk").value.trim();
    row.querySelector(".prod-row-title").textContent = `PRODUK ${num}`;

    if (lossBlocks[idx]) {
      lossBlocks[idx].querySelector(".loss-block-title").textContent = prodVal
        ? `PRODUK ${num} — ${prodVal}`
        : `PRODUK ${num}`;
    }
  });
}

function addProductAndLossBlock() {
  const prodContainer = document.getElementById("prodRowsContainer");
  const lossContainer = document.getElementById("lossBlocksContainer");
  const nextNum = prodContainer.querySelectorAll(".prod-row").length + 1;

  const prodRow = document.createElement("div");
  prodRow.className = "prod-row item-box";
  prodRow.innerHTML = `
    <div class="item-box-header">
      <span class="prod-row-title">PRODUK ${nextNum}</span>
      <button type="button" class="btn btn-danger btn-remove-prod" style="min-height:34px; padding:2px 10px; font-size:0.85rem;">HAPUS</button>
    </div>
    <div class="item-box-body">
      <div class="oee-grid-3" style="margin-bottom:14px;">
        <div class="oee-field">
          <label>ITEM PRODUK</label>
          <input type="text" class="inp-produk" placeholder="Ketik item produk">
        </div>
        <div class="oee-field">
          <label>SPEED (KG/MENIT)</label>
          <input type="number" step="any" class="inp-speed" placeholder="0">
        </div>
        <div class="oee-field">
          <label>RESIDU / WASTE (KG)</label>
          <input type="number" step="any" class="inp-waste" value="0">
        </div>
      </div>
      <div class="oee-grid-4">
        <div class="oee-field">
          <label>OUTPUT (KG)</label>
          <input type="number" step="any" class="inp-output" placeholder="0">
        </div>
        <div class="oee-field">
          <label>RPM EXTRUDER</label>
          <input type="text" class="inp-rpm" placeholder="Isi RPM">
        </div>
        <div class="oee-field">
          <label>FEEDING</label>
          <input type="text" class="inp-feeding" placeholder="Isi Feeding">
        </div>
        <div class="oee-field">
          <label>WORKING TIME (OTOMATIS)</label>
          <input type="number" class="inp-wt-prod locked-field" value="0" readonly tabindex="-1">
        </div>
      </div>
    </div>
  `;

  const lossBlock = document.createElement("div");
  lossBlock.className = "loss-block item-box";
  lossBlock.innerHTML = `
    <div class="item-box-header">
      <span class="loss-block-title">PRODUK ${nextNum}</span>
      <button type="button" class="btn btn-primary btn-add-loss-row" style="min-height:34px; padding:2px 10px; font-size:0.85rem;">+ BARIS</button>
    </div>
    <div class="item-box-body loss-table-wrap">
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
  `;

  const tbody = lossBlock.querySelector(".loss-tbody");
  for (let i = 0; i < 4; i++) {
    appendLossTableRow(tbody);
  }

  lossBlock.querySelector(".btn-add-loss-row").addEventListener("click", () => {
    appendLossTableRow(tbody);
  });

  prodRow.querySelector(".inp-produk").addEventListener("input", syncProductIndices);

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
      <button type="button" class="btn-del-tr" title="Hapus baris" style="background:#DC2626; color:#FFF; border:none; width:32px; height:38px; font-weight:800; cursor:pointer;">X</button>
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
  const banner = document.getElementById("timeStatusBanner");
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

      // Hanya hitung sebagai pengurang Working Time jika Tipe Losess terisi dan BUKAN "RUN"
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

  banner.classList.remove("ready", "over");
  if (remaining === 0 && targetShift > 0) {
    banner.classList.add("ready");
    banner.textContent = `WAKTU PAS: WORKING TIME ${grandTotalWorkingTime} MENIT + LOSSES ${grandTotalLosses} MENIT = ${totalAccounted} / ${targetShift} MENIT`;
  } else if (remaining < 0) {
    banner.classList.add("over");
    banner.textContent = `MELEBIHI SHIFT! WORKING TIME ${grandTotalWorkingTime} + LOSSES ${grandTotalLosses} = ${totalAccounted} / ${targetShift} MENIT (LEBIH ${Math.abs(remaining)} MENIT)`;
  } else {
    banner.textContent = `TARGET SHIFT: ${targetShift} MENIT | WORKING TIME: ${grandTotalWorkingTime} MENIT | LOSSES: ${grandTotalLosses} MENIT | SISA: ${remaining} MENIT`;
  }
}

async function handleSubmitForm() {
  const tanggal = document.getElementById("inpTanggal").value;
  const week = document.getElementById("inpWeek").value;
  const mesin = document.getElementById("inpMesin").value;
  const shift = document.getElementById("inpShift").value;
  const operator = document.getElementById("inpOperator").value.trim();

  if (!tanggal || !operator) {
    await showDialog({ title: "DATA BELUM LENGKAP", message: "Tanggal dan Nama Operator wajib diisi." });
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
    const produk = row.querySelector(".inp-produk").value.trim();
    const speed = Number(row.querySelector(".inp-speed").value) || 0;
    const output = Number(row.querySelector(".inp-output").value) || 0;
    const waste = Number(row.querySelector(".inp-waste").value) || 0;
    const workingTimeProd = Number(row.querySelector(".inp-wt-prod").value) || 0;
    const rpm = row.querySelector(".inp-rpm").value.trim();
    const feeding = row.querySelector(".inp-feeding").value.trim();

    if (!produk || !rpm || !feeding) {
      await showDialog({
        title: "DATA PRODUK BELUM LENGKAP",
        message: `Pada ${prodLabel}, pastikan Item Produk, RPM Extruder, dan Feeding sudah diisi semua.`
      });
      return;
    }

    // Validasi ketat baris log kegiatan & losses pada blok produk ini
    if (lossBlocks[idx]) {
      const trList = lossBlocks[idx].querySelectorAll(".loss-tr");
      for (let rIdx = 0; rIdx < trList.length; rIdx++) {
        const tr = trList[rIdx];
        const rowNum = rIdx + 1;
        const dariH = tr.querySelector(".sel-dari-h");
        const dariM = tr.querySelector(".sel-dari-m");
        const sampaiH = tr.querySelector(".sel-sampai-h");
        const sampaiM = tr.querySelector(".sel-sampai-m");

        const sStr = getTimeString(dariH, dariM);
        const eStr = getTimeString(sampaiH, sampaiM);
        const durasi = Number(tr.querySelector(".inp-menit-loss").value) || 0;
        const ket = tr.querySelector(".inp-ket-kegiatan").value.trim();
        const kategori = tr.querySelector(".inp-tipe-loss").value;

        // 1. Cek jika Jam atau Menit hanya dipilih sebagian
        if (hasPartialTime(dariH, dariM) || hasPartialTime(sampaiH, sampaiM)) {
          await showDialog({
            title: "FORMAT JAM BELUM LENGKAP",
            message: `Pada ${prodLabel} (Baris ${rowNum}), pilihan Jam dan Menit harus diisi lengkap.`
          });
          return;
        }

        // 2. Cek jika jam Dari terisi (menggantung) tapi Sampai kosong
        if (sStr && !eStr) {
          await showDialog({
            title: "ADA JAM MENGGANTUNG",
            message: `Pada ${prodLabel} (Baris ${rowNum}), kolom "Dari (${sStr})" masih terisi tetapi "Sampai" kosong.\n\nJika sudah selesai, klik tombol "×" di samping jam ${sStr} untuk menghapusnya.`
          });
          return;
        }

        // 3. Cek jika jam Sampai terisi tapi Dari kosong
        if (!sStr && eStr) {
          await showDialog({
            title: "JAM MULAI KOSONG",
            message: `Pada ${prodLabel} (Baris ${rowNum}), kolom "Sampai (${eStr})" terisi tetapi "Dari" masih kosong.`
          });
          return;
        }

        // 4. Cek jika jam Dari & Sampai sudah terisi lengkap tetapi Tipe Losess belum dipilih
        if (sStr && eStr && !kategori) {
          await showDialog({
            title: "TIPE LOSSES BELUM DIPILIH",
            message: `Pada ${prodLabel} (Baris ${rowNum}, pukul ${sStr}–${eStr}), kolom "Tipe Losess" masih kosong.\n\nSilakan pilih "RUN" jika mesin berjalan lancar, atau pilih kategori loss yang sesuai.`
          });
          return;
        }

        // 5. Cek jika Tipe Losess atau Keterangan diisi tetapi jamnya kosong
        if ((kategori || ket) && (!sStr || !eStr)) {
          await showDialog({
            title: "JAM KEGIATAN BELUM DIISI",
            message: `Pada ${prodLabel} (Baris ${rowNum}), Anda sudah mengisi kegiatan/tipe loss tetapi jam "Dari" dan "Sampai" belum diisi.`
          });
          return;
        }

        // Simpan ke sheet LOSESS hanya jika Tipe Losess bukan RUN
        if (kategori && kategori !== "RUN" && durasi > 0) {
          losses.push({
            keterangan: `[${produk}] ${ket} (${sStr}-${eStr})`.trim(),
            kategori,
            durasi
          });
        }
      }
    }

    if (workingTimeProd <= 0) {
      await showDialog({
        title: "WORKING TIME MASIH 0",
        message: `Working Time pada ${prodLabel} (${produk}) masih 0 menit. Pastikan log kegiatan RUN / produksi pada tabel bawah sudah diisi jam mulai dan selesainya.`
      });
      return;
    }

    totalWorkingTime += workingTimeProd;
    produksi.push({ produk, speed, output, waste, workingTimeProd, rpm, feeding });
  }

  const confirmed = await showDialog({
    title: "KONFIRMASI SIMPAN",
    message: `Simpan laporan Divisi ${currentState.activeDivisi} - Mesin ${mesin} (${shift})?\n\n• Jumlah Produk: ${produksi.length}\n• Total Working Time: ${totalWorkingTime} menit\n• Catatan Losses: ${losses.length} item`,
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
      workingTimeTotal: totalWorkingTime,
      produksi,
      losses
    };

    const res = await apiPost(payload, "Menyimpan ke database spreadsheet...");
    await showDialog({ title: "BERHASIL TERSIMPAN", message: res.message });
    initForm(currentState);
  } catch (err) {
    await showDialog({ title: "GAGAL MENYIMPAN", message: err.message });
  }
}
