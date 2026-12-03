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

export function initForm(appState) {
  currentState = appState;
  const container = document.getElementById("tabInput");
  if (!container) return;

  const { divisionInfo, products, lossesDictionary } = appState.initData;
  const today = new Date().toISOString().split("T")[0];
  const defaultWeek = getISOWeek(today);
  const defaultPola = getDefaultPolaShift(today);

  const machineOptions = divisionInfo.mesin
    .map((m) => `<option value="${m}">${m}</option>`)
    .join("");

  const productDatalist = products
    .map((p) => `<option value="${p.kode}">Speed: ${p.speed} kg/menit</option>`)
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
        margin-bottom: 16px;
      }
      .item-box-header {
        background: #111827;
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
    </style>

    <datalist id="productList">${productDatalist}</datalist>
    <datalist id="lossList">${lossDatalist}</datalist>

    <!-- BANNER STATUS WAKTU OTOMATIS -->
    <div id="timeStatusBanner" class="time-banner">
      TARGET SHIFT: ${defaultPola} MENIT | TERPAKAI: 0 MENIT | SISA: ${defaultPola} MENIT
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

    <!-- KARTU 2: DATA OUTPUT PRODUK -->
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px;">
        <h2 style="font-size:1.15rem; font-weight:800;">2. OUTPUT PRODUKSI</h2>
        <button type="button" id="btnAddProd" class="btn btn-primary" style="min-height:42px; padding:6px 14px;">+ PRODUK</button>
      </div>
      <div id="prodRowsContainer"></div>
    </div>

    <!-- KARTU 3: DATA LOSSES / DOWNTIME -->
    <div class="card">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:10px; margin-bottom:16px;">
        <h2 style="font-size:1.15rem; font-weight:800;">3. CATATAN LOSSES (8 BIG LOSSES)</h2>
        <button type="button" id="btnAddLoss" class="btn btn-primary" style="min-height:42px; padding:6px 14px;">+ LOSSES</button>
      </div>
      <div id="lossRowsContainer"></div>
      <p id="emptyLossHint" style="color:#475569; font-weight:600;">Belum ada catatan losses. Klik "+ LOSSES" jika terjadi downtime.</p>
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

  document.getElementById("btnAddProd").addEventListener("click", () => addProductRow());
  document.getElementById("btnAddLoss").addEventListener("click", () => addLossRow());
  document.getElementById("btnSubmitForm").addEventListener("click", handleSubmitForm);

  addProductRow();
  recalculateTimeBalance();
}

function refreshProductLabelsAndDropdowns() {
  const prodRows = document.querySelectorAll(".prod-row");
  const optionsHtml = [];

  prodRows.forEach((row, idx) => {
    const num = idx + 1;
    const titleEl = row.querySelector(".prod-row-title");
    if (titleEl) titleEl.textContent = `PRODUK ${num}`;

    const prodName = row.querySelector(".inp-produk").value.trim();
    const labelText = prodName ? `PRODUK ${num} (${prodName})` : `PRODUK ${num}`;
    optionsHtml.push(`<option value="${labelText}">${labelText}</option>`);
  });

  document.querySelectorAll(".inp-loss-produk").forEach((sel) => {
    const prevVal = sel.value;
    sel.innerHTML = optionsHtml.join("");
    if ([...sel.options].some((o) => o.value === prevVal)) {
      sel.value = prevVal;
    }
  });
}

function addProductRow() {
  const container = document.getElementById("prodRowsContainer");
  const nextNum = container.querySelectorAll(".prod-row").length + 1;

  const row = document.createElement("div");
  row.className = "prod-row item-box";

  row.innerHTML = `
    <div class="item-box-header">
      <span class="prod-row-title">PRODUK ${nextNum}</span>
      <button type="button" class="btn btn-danger btn-remove-prod" style="min-height:34px; padding:2px 10px; font-size:0.85rem;">HAPUS</button>
    </div>
    <div class="item-box-body">
      <div class="oee-grid-3" style="margin-bottom:14px;">
        <div class="oee-field">
          <label>ITEM PRODUK</label>
          <input type="text" list="productList" class="inp-produk" placeholder="Pilih / ketik item produk">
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
          <input type="number" class="inp-wt-prod" placeholder="Menit jalan">
        </div>
      </div>
    </div>
  `;

  const inpProduk = row.querySelector(".inp-produk");
  const inpSpeed = row.querySelector(".inp-speed");

  inpProduk.addEventListener("input", () => {
    const val = inpProduk.value.trim().toUpperCase();
    const found = currentState.initData.products.find((p) => p.kode.toUpperCase() === val);
    if (found) inpSpeed.value = found.speed;
    refreshProductLabelsAndDropdowns();
  });

  row.querySelector(".inp-wt-prod").addEventListener("input", recalculateTimeBalance);

  row.querySelector(".btn-remove-prod").addEventListener("click", () => {
    if (document.querySelectorAll(".prod-row").length > 1) {
      row.remove();
      refreshProductLabelsAndDropdowns();
      recalculateTimeBalance();
    }
  });

  container.appendChild(row);
  refreshProductLabelsAndDropdowns();
  recalculateTimeBalance();
}

function addLossRow() {
  const container = document.getElementById("lossRowsContainer");
  const hint = document.getElementById("emptyLossHint");
  if (hint) hint.classList.add("hidden");

  const nextNum = container.querySelectorAll(".loss-row").length + 1;
  const row = document.createElement("div");
  row.className = "loss-row item-box";
  row.style.background = "#FEF2F2";

  row.innerHTML = `
    <div class="item-box-header" style="background:#991B1B;">
      <span class="loss-row-title">LOSSES ${nextNum}</span>
      <button type="button" class="btn btn-danger btn-remove-loss" style="min-height:34px; padding:2px 10px; font-size:0.85rem; background:#FFFFFF; color:#111827;">HAPUS</button>
    </div>
    <div class="item-box-body">
      <div class="oee-grid-4">
        <div class="oee-field">
          <label>UNTUK PRODUK</label>
          <select class="inp-loss-produk"></select>
        </div>
        <div class="oee-field">
          <label>KETERANGAN LOSSES</label>
          <input type="text" list="lossList" class="inp-loss-ket" placeholder="Pilih / ketik penyebab">
        </div>
        <div class="oee-field">
          <label>KATEGORI 8 BIG LOSSES</label>
          <select class="inp-loss-kat">
            <option value="START UP">START UP</option>
            <option value="CHANGE JIG">CHANGE JIG</option>
            <option value="SPEED LOSS">SPEED LOSS</option>
            <option value="DEFECT LOSS">DEFECT LOSS</option>
            <option value="OTHER LOSS">OTHER LOSS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="SETUP LOSS">SETUP LOSS</option>
            <option value="MINOR STOP">MINOR STOP</option>
          </select>
        </div>
        <div class="oee-field">
          <label>DURASI (MENIT)</label>
          <input type="number" class="inp-loss-durasi" placeholder="0">
        </div>
      </div>
    </div>
  `;

  const inpKet = row.querySelector(".inp-loss-ket");
  const inpKat = row.querySelector(".inp-loss-kat");
  inpKet.addEventListener("input", () => {
    const val = inpKet.value.trim().toUpperCase();
    const found = currentState.initData.lossesDictionary.find((l) => l.keterangan.toUpperCase() === val);
    if (found) inpKat.value = found.kategori.toUpperCase();
  });

  row.querySelector(".inp-loss-durasi").addEventListener("input", recalculateTimeBalance);

  row.querySelector(".btn-remove-loss").addEventListener("click", () => {
    row.remove();
    document.querySelectorAll(".loss-row-title").forEach((el, idx) => {
      el.textContent = `LOSSES ${idx + 1}`;
    });
    if (document.querySelectorAll(".loss-row").length === 0 && hint) {
      hint.classList.remove("hidden");
    }
    recalculateTimeBalance();
  });

  container.appendChild(row);
  refreshProductLabelsAndDropdowns();
}

function recalculateTimeBalance() {
  const banner = document.getElementById("timeStatusBanner");
  const totalTarget = Number(document.getElementById("inpPolaShift")?.value) || 0;

  let prodMinutes = 0;
  document.querySelectorAll(".inp-wt-prod").forEach((el) => {
    prodMinutes += Number(el.value) || 0;
  });

  let lossMinutes = 0;
  document.querySelectorAll(".inp-loss-durasi").forEach((el) => {
    lossMinutes += Number(el.value) || 0;
  });

  const used = prodMinutes + lossMinutes;
  const remaining = totalTarget - used;

  banner.classList.remove("ready", "over");
  if (remaining === 0 && totalTarget > 0) {
    banner.classList.add("ready");
    banner.textContent = `WAKTU PAS (100%): TARGET ${totalTarget} MENIT | TERPAKAI ${used} MENIT (PROD: ${prodMinutes} + LOSS: ${lossMinutes}) | SISA 0 MENIT`;
  } else if (remaining < 0) {
    banner.classList.add("over");
    banner.textContent = `MELEBIHI TARGET SHIFT! TARGET ${totalTarget} MENIT | TERPAKAI ${used} MENIT | LEBIH ${Math.abs(remaining)} MENIT`;
  } else {
    banner.textContent = `TARGET SHIFT: ${totalTarget} MENIT | TERPAKAI: ${used} MENIT (PROD: ${prodMinutes} + LOSS: ${lossMinutes}) | SISA: ${remaining} MENIT`;
  }
}

async function handleSubmitForm() {
  const tanggal = document.getElementById("inpTanggal").value;
  const week = document.getElementById("inpWeek").value;
  const workingTimeTotal = Number(document.getElementById("inpPolaShift").value) || 0;
  const mesin = document.getElementById("inpMesin").value;
  const shift = document.getElementById("inpShift").value;
  const operator = document.getElementById("inpOperator").value.trim();

  if (!tanggal || !operator) {
    await showDialog({ title: "DATA BELUM LENGKAP", message: "Tanggal dan Nama Operator wajib diisi." });
    return;
  }

  const produksi = [];
  let prodValid = true;
  document.querySelectorAll(".prod-row").forEach((row) => {
    const produk = row.querySelector(".inp-produk").value.trim();
    const speed = Number(row.querySelector(".inp-speed").value) || 0;
    const output = Number(row.querySelector(".inp-output").value) || 0;
    const waste = Number(row.querySelector(".inp-waste").value) || 0;
    const workingTimeProd = Number(row.querySelector(".inp-wt-prod").value) || 0;
    const rpm = row.querySelector(".inp-rpm").value.trim();
    const feeding = row.querySelector(".inp-feeding").value.trim();

    if (!produk || workingTimeProd <= 0) prodValid = false;
    produksi.push({ produk, speed, output, waste, workingTimeProd, rpm, feeding });
  });

  if (!prodValid || produksi.length === 0) {
    await showDialog({ title: "DATA PRODUK BELUM LENGKAP", message: "Pastikan Item Produk dan Working Time (Menit) pada setiap produk sudah diisi." });
    return;
  }

  const losses = [];
  document.querySelectorAll(".loss-row").forEach((row) => {
    const produkRef = row.querySelector(".inp-loss-produk").value;
    const ketAsli = row.querySelector(".inp-loss-ket").value.trim();
    const kategori = row.querySelector(".inp-loss-kat").value;
    const durasi = Number(row.querySelector(".inp-loss-durasi").value) || 0;
    if (ketAsli && durasi > 0) {
      losses.push({
        keterangan: `[${produkRef}] ${ketAsli}`,
        kategori,
        durasi
      });
    }
  });

  const confirmed = await showDialog({
    title: "KONFIRMASI SIMPAN",
    message: `Simpan laporan Divisi ${currentState.activeDivisi} - Mesin ${mesin} (${shift}) sebanyak ${produksi.length} produk dan ${losses.length} item losses?`,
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
      workingTimeTotal,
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
