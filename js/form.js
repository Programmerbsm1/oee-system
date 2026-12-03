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
  if (diff < 0) diff += 1440; // dukung pergantian tengah malam Shift 3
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
    .map((l) => `<option value="${l.keterangan}">[${l.kategori}]</option>`)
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
        min-width: 820px;
        background: #FFFFFF;
      }
      .loss-sheet-table th {
        background: #E2E8F0;
        border: 2px solid #111827;
        padding: 8px 6px;
        font-size: 0.86rem;
        font-weight: 800;
        text-align: center;
      }
      .loss-sheet-table td {
        border: 2px solid #111827;
        padding: 4px;
        vertical-align: middle;
      }
      .time-24-group {
        display: flex;
        align-items: center;
        gap: 3px;
      }
      .time-24-group select {
        height: 40px;
        padding: 2px 4px;
        font-size: 0.92rem;
        font-weight: 700;
        border: 1px solid #94A3B8;
        background: #FFFFFF;
        width: 58px;
      }
      .btn-clear-time {
        height: 40px;
        width: 28px;
        background: #F1F5F9;
        border: 1px solid #94A3B8;
        color: #475569;
        font-weight: 800;
        cursor: pointer;
        flex-shrink: 0;
      }
      .btn-clear-time:hover {
        background: #FEE2E2;
        color: #DC2626;
      }
      .loss-sheet-table input.inp-ket-kegiatan,
      .loss-sheet-table select.inp-tipe-loss {
        width: 100%;
        height: 40px;
        padding: 4px 8px;
        font-size: 0.92rem;
        font-weight: 600;
        border: 1px solid #94A3B8;
        background: #FFFFFF;
      }
      .loss-sheet-table input.inp-menit-loss {
        width: 100%;
        height: 40px;
        border: 1px solid #94A3B8;
        text-align: center;
        font-size: 0.95rem;
      }
    </style>

    <datalist id="lossList">${lossDatalist}</datalist>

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
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px;">
        <h2 style="font-size:1.15rem; font-weight:800;">2. OUTPUT PRODUKSI</h2>
        <button type="button" id="btnAddProd" class="btn btn-primary" style="min-height:42px; padding:6px 14px;">+ PRODUK</button>
      </div>
      <div id="prodRowsContainer"></div>
    </div>

    <!-- KARTU 3: CATATAN KEGIATAN & LOSSES PER PRODUK -->
    <div class="card">
      <div style="border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px;">
        <h2 style="font-size:1.15rem; font-weight:800;">3. LOG KEGIATAN & LOSSES PER PRODUK (FORMAT 24 JAM)</h2>
      </div>
      <div id="lossBlocksContainer"></div>
    </div>

    <!-- TOMBOL SIMPAN UTAMA -->
    <button type="button" id="btnSubmitForm" class="btn btn-success btn-block" style="font-size:1.15rem; min-height:56px;">
      SIMPAN LAPORAN PRODUKSI
    </button>
  `;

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

  // 1. Blok Input Produk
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

  // 2. Blok Tabel Kegiatan & Losses Pasangan untuk Produk tersebut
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
            <th style="width:165px;">Dari (Jam 24H)</th>
            <th style="width:165px;">Sampai (Jam 24H)</th>
            <th style="width:75px;">Menit</th>
            <th>Keterangan Kegiatan</th>
            <th style="width:195px;">Tipe Losess</th>
            <th style="width:42px;"></th>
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
        <option value="">— (RUNNING / TANPA LOSS)</option>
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
      <button type="button" class="btn-del-tr" title="Hapus baris" style="background:#DC2626; color:#FFF; border:none; width:30px; height:36px; font-weight:800; cursor:pointer;">X</button>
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

    // Auto-estafet: saat jam Sampai terisi lengkap, isi jam Dari pada baris berikutnya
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

  // Auto-isi Tipe Losess dari KAMUS_LOSSES
  inpKet.addEventListener("input", () => {
    const val = inpKet.value.trim().toUpperCase();
    const found = currentState.initData.lossesDictionary.find((l) => l.keterangan.toUpperCase() === val);
    if (found) inpTipe.value = found.kategori.toUpperCase();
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

      // Hanya hitung sebagai pengurang Working Time jika baris memiliki Tipe Losess
      if (tipeLoss && rowMenit > 0) {
        prodLossMinutes += rowMenit;
      }
    });

    // Opsi A: Rentang Jam Awal s/d Akhir per Produk dikurangi losses produk tersebut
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
  let prodValid = true;

  prodRows.forEach((row, idx) => {
    const produk = row.querySelector(".inp-produk").value.trim();
    const speed = Number(row.querySelector(".inp-speed").value) || 0;
    const output = Number(row.querySelector(".inp-output").value) || 0;
    const waste = Number(row.querySelector(".inp-waste").value) || 0;
    const workingTimeProd = Number(row.querySelector(".inp-wt-prod").value) || 0;
    const rpm = row.querySelector(".inp-rpm").value.trim();
    const feeding = row.querySelector(".inp-feeding").value.trim();

    if (!produk || !rpm || !feeding) prodValid = false;
    totalWorkingTime += workingTimeProd;
    produksi.push({ produk, speed, output, waste, workingTimeProd, rpm, feeding });

    if (lossBlocks[idx]) {
      lossBlocks[idx].querySelectorAll(".loss-tr").forEach((tr) => {
        const dari = getTimeString(tr.querySelector(".sel-dari-h"), tr.querySelector(".sel-dari-m"));
        const sampai = getTimeString(tr.querySelector(".sel-sampai-h"), tr.querySelector(".sel-sampai-m"));
        const durasi = Number(tr.querySelector(".inp-menit-loss").value) || 0;
        const ket = tr.querySelector(".inp-ket-kegiatan").value.trim();
        const kategori = tr.querySelector(".inp-tipe-loss").value;

        // Simpan ke sheet LOSESS hanya baris yang memiliki Tipe Losess dan durasi > 0
        if (kategori && durasi > 0) {
          const jamInfo = (dari && sampai) ? ` (${dari}-${sampai})` : "";
          losses.push({
            keterangan: `[${produk || "PRODUK " + (idx + 1)}] ${ket}${jamInfo}`.trim(),
            kategori,
            durasi
          });
        }
      });
    }
  });

  if (!prodValid || produksi.length === 0) {
    await showDialog({ title: "DATA PRODUK BELUM LENGKAP", message: "Pastikan Item Produk, RPM Extruder, dan Feeding pada setiap produk sudah diisi." });
    return;
  }

  const confirmed = await showDialog({
    title: "KONFIRMASI SIMPAN",
    message: `Simpan laporan Divisi ${currentState.activeDivisi} - Mesin ${mesin} (${shift}) dengan Total Working Time ${totalWorkingTime} menit (${produksi.length} produk, ${losses.length} catatan losses)?`,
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
