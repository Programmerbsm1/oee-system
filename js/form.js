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

function calcDiffMinutes(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  const [sh, sm] = startStr.split(":").map(Number);
  const [eh, em] = endStr.split(":").map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 0;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff < 0) diff += 1440; // dukung pergantian hari pada Shift 3 (misal 23:45 -> 00:15)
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
      .oee-field input[readonly] {
        background: #E2E8F0;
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
        min-width: 720px;
        background: #FFFFFF;
      }
      .loss-sheet-table th {
        background: #E2E8F0;
        border: 2px solid #111827;
        padding: 8px;
        font-size: 0.88rem;
        font-weight: 800;
        text-align: center;
      }
      .loss-sheet-table td {
        border: 2px solid #111827;
        padding: 4px;
      }
      .loss-sheet-table input, .loss-sheet-table select {
        width: 100%;
        height: 42px;
        padding: 4px 8px;
        font-size: 0.95rem;
        font-weight: 600;
        border: 1px solid #CBD5E1;
        background: #FFFFFF;
      }
      .loss-sheet-table input[readonly] {
        background: #F1F5F9;
        text-align: center;
        font-weight: 800;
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
          <label for="inpWeek">WEEK</label>
          <input type="number" id="inpWeek" value="${defaultWeek}" readonly>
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

    <!-- KARTU 3: CATATAN LOSSES PER PRODUK -->
    <div class="card">
      <div style="border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px;">
        <h2 style="font-size:1.15rem; font-weight:800;">3. CATATAN LOSSES / KEGIATAN PER PRODUK</h2>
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
    recalculateTimeBalance();
  });

  inpPolaShift.addEventListener("change", recalculateTimeBalance);
  document.getElementById("btnAddProd").addEventListener("click", () => addProductAndLossBlock());
  document.getElementById("btnSubmitForm").addEventListener("click", handleSubmitForm);

  // Buat 1 blok Produk 1 + tabel Losses Produk 1 secara default
  addProductAndLossBlock();
  recalculateTimeBalance();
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
          <label>WORKING TIME (MENIT)</label>
          <input type="number" class="inp-wt-prod" placeholder="Menit">
        </div>
      </div>
    </div>
  `;

  // 2. Blok Tabel Losses Pasangan untuk Produk tersebut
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
            <th style="width:125px;">Dari (Jam)</th>
            <th style="width:125px;">Sampai (Jam)</th>
            <th style="width:85px;">Menit</th>
            <th>Keterangan Kegiatan</th>
            <th style="width:185px;">Tipe Losess</th>
            <th style="width:46px;"></th>
          </tr>
        </thead>
        <tbody class="loss-tbody"></tbody>
      </table>
    </div>
  `;

  const tbody = lossBlock.querySelector(".loss-tbody");
  // Tambah 3 baris kosong awal persis seperti lembar spreadsheet
  for (let i = 0; i < 3; i++) {
    appendLossTableRow(tbody);
  }

  lossBlock.querySelector(".btn-add-loss-row").addEventListener("click", () => {
    appendLossTableRow(tbody);
  });

  prodRow.querySelector(".inp-produk").addEventListener("input", syncProductIndices);
  prodRow.querySelector(".inp-wt-prod").addEventListener("input", recalculateTimeBalance);

  prodRow.querySelector(".btn-remove-prod").addEventListener("click", () => {
    if (document.querySelectorAll(".prod-row").length > 1) {
      prodRow.remove();
      lossBlock.remove();
      syncProductIndices();
      recalculateTimeBalance();
    }
  });

  prodContainer.appendChild(prodRow);
  lossContainer.appendChild(lossBlock);
  syncProductIndices();
  recalculateTimeBalance();
}

function appendLossTableRow(tbody) {
  const tr = document.createElement("tr");
  tr.className = "loss-tr";
  tr.innerHTML = `
    <td><input type="time" class="inp-jam-dari"></td>
    <td><input type="time" class="inp-jam-sampai"></td>
    <td><input type="number" class="inp-menit-loss" value="0" readonly></td>
    <td><input type="text" list="lossList" class="inp-ket-kegiatan" placeholder="Pilih / ketik kegiatan"></td>
    <td>
      <select class="inp-tipe-loss">
        <option value="">-- Pilih Tipe --</option>
        <option value="START UP">START UP</option>
        <option value="CHANGE JIG">CHANGE JIG</option>
        <option value="SPEED LOSS">SPEED LOSS</option>
        <option value="DEFECT LOSS">DEFECT LOSS</option>
        <option value="OTHER LOSS">OTHER LOSS</option>
        <option value="FAILURE">FAILURE</option>
        <option value="SETUP LOSS">SETUP LOSS</option>
        <option value="MINOR STOP">MINOR STOP</option>
      </select>
    </td>
    <td style="text-align:center;">
      <button type="button" class="btn-del-tr" title="Hapus baris" style="background:#DC2626; color:#FFF; border:none; width:32px; height:36px; font-weight:800; cursor:pointer;">X</button>
    </td>
  `;

  const inpDari = tr.querySelector(".inp-jam-dari");
  const inpSampai = tr.querySelector(".inp-jam-sampai");
  const inpMenit = tr.querySelector(".inp-menit-loss");
  const inpKet = tr.querySelector(".inp-ket-kegiatan");
  const inpTipe = tr.querySelector(".inp-tipe-loss");

  const updateRowMinutes = () => {
    inpMenit.value = calcDiffMinutes(inpDari.value, inpSampai.value);
    recalculateTimeBalance();
  };

  inpDari.addEventListener("change", updateRowMinutes);
  inpSampai.addEventListener("change", updateRowMinutes);

  // Auto-isi Tipe Losess jika keterangan cocok di KAMUS_LOSSES
  inpKet.addEventListener("input", () => {
    const val = inpKet.value.trim().toUpperCase();
    const found = currentState.initData.lossesDictionary.find((l) => l.keterangan.toUpperCase() === val);
    if (found) inpTipe.value = found.kategori.toUpperCase();
  });

  tr.querySelector(".btn-del-tr").addEventListener("click", () => {
    if (tbody.querySelectorAll(".loss-tr").length > 1) {
      tr.remove();
      recalculateTimeBalance();
    }
  });

  tbody.appendChild(tr);
}

function recalculateTimeBalance() {
  const banner = document.getElementById("timeStatusBanner");
  const targetShift = Number(document.getElementById("inpPolaShift")?.value) || 0;

  let totalWorkingTime = 0;
  document.querySelectorAll(".inp-wt-prod").forEach((el) => {
    totalWorkingTime += Number(el.value) || 0;
  });

  let totalLossMenit = 0;
  document.querySelectorAll(".inp-menit-loss").forEach((el) => {
    totalLossMenit += Number(el.value) || 0;
  });

  const remaining = targetShift - totalWorkingTime;

  banner.classList.remove("ready", "over");
  if (remaining === 0 && targetShift > 0) {
    banner.classList.add("ready");
    banner.textContent = `WORKING TIME PAS: ${totalWorkingTime} / ${targetShift} MENIT | TOTAL LOSSES: ${totalLossMenit} MENIT | SISA: 0 MENIT`;
  } else if (remaining < 0) {
    banner.classList.add("over");
    banner.textContent = `MELEBIHI TARGET SHIFT! WORKING TIME: ${totalWorkingTime} / ${targetShift} MENIT (LEBIH ${Math.abs(remaining)} MENIT) | LOSSES: ${totalLossMenit} MENIT`;
  } else {
    banner.textContent = `TARGET SHIFT: ${targetShift} MENIT | WORKING TIME: ${totalWorkingTime} MENIT | SISA: ${remaining} MENIT | LOSSES: ${totalLossMenit} MENIT`;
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

    if (!produk || workingTimeProd <= 0) prodValid = false;
    totalWorkingTime += workingTimeProd;
    produksi.push({ produk, speed, output, waste, workingTimeProd, rpm, feeding });

    // Ambil seluruh baris losses yang terisi pada blok produk ini
    if (lossBlocks[idx]) {
      lossBlocks[idx].querySelectorAll(".loss-tr").forEach((tr) => {
        const dari = tr.querySelector(".inp-jam-dari").value;
        const sampai = tr.querySelector(".inp-jam-sampai").value;
        const durasi = Number(tr.querySelector(".inp-menit-loss").value) || 0;
        const ket = tr.querySelector(".inp-ket-kegiatan").value.trim();
        const kategori = tr.querySelector(".inp-tipe-loss").value;

        if (durasi > 0 || ket) {
          const jamInfo = (dari && sampai) ? ` (${dari}-${sampai})` : "";
          losses.push({
            keterangan: `[${produk || "PRODUK " + (idx + 1)}] ${ket}${jamInfo}`.trim(),
            kategori: kategori || "OTHER LOSS",
            durasi
          });
        }
      });
    }
  });

  if (!prodValid || produksi.length === 0) {
    await showDialog({ title: "DATA PRODUK BELUM LENGKAP", message: "Pastikan Item Produk dan Working Time (Menit) pada setiap produk sudah diisi." });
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
