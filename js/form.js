import { apiGet, apiPost, showDialog } from "./api.js";

let currentState = null;
let hasUnsavedChanges = false;
let isSubmitting = false;

// State status shift terpakai (Tanggal + Mesin)
let usedShiftsMap = {};
let isTrainingDiv = false;
let shiftStatusReady = false;
let shiftCheckSeq = 0;
let shiftCheckTimer = null;
let lastCheckedKey = "";

// Perhitungan Week dimulai dari hari Minggu - Sabtu
function getSundayStartWeek(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return "";
  const target = new Date(y, m - 1, d);
  const jan1 = new Date(y, 0, 1);
  const jan1Day = jan1.getDay(); // 0 = Minggu, 6 = Sabtu
  const daysSinceJan1 = Math.round((target - jan1) / 86400000);
  return Math.floor((daysSinceJan1 + jan1Day) / 7) + 1;
}

// Konversi YYYY-MM-DD -> dd/mm/yy (contoh: 14/12/26)
function isoToDisplayDate2(isoStr) {
  if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return "";
  const [y, m, d] = isoStr.split("-");
  return `${d}/${m}/${y.slice(-2)}`;
}

// Konversi dd/mm/yy -> YYYY-MM-DD
function display2ToIsoDate(dispStr) {
  const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(dispStr.trim());
  if (!match) return "";
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = 2000 + Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return "";
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getLocalTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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

function setFieldError(inputEl, message) {
  if (!inputEl) return;
  const fieldWrap = inputEl.closest(".saas-field");
  if (!fieldWrap) return;
  let hint = fieldWrap.querySelector(".field-error-hint");

  if (message) {
    inputEl.classList.add("input-invalid");
    if (!hint) {
      hint = document.createElement("div");
      hint.className = "field-error-hint";
      fieldWrap.appendChild(hint);
    }
    hint.textContent = message;
  } else {
    inputEl.classList.remove("input-invalid");
    if (hint) hint.remove();
  }
}

function setShiftHint(text, stateClass = "") {
  const hint = document.getElementById("shiftStatusHint");
  if (!hint) return;
  hint.className = stateClass ? `shift-status-hint ${stateClass}` : "shift-status-hint";
  hint.textContent = text;
}

function resetShiftOptionsUI() {
  const inpShift = document.getElementById("inpShift");
  if (!inpShift) return;
  ["1", "2", "3"].forEach((n) => {
    const opt = inpShift.querySelector(`option[value="SHIFT ${n}"]`);
    if (opt) {
      opt.disabled = false;
      opt.textContent = `SHIFT ${n}`;
    }
  });
}

function updateShiftHintBySelection(resetInfo = null) {
  if (isTrainingDiv) {
    setShiftHint("Mode TRAINING — semua shift boleh diinput berulang.", "");
    return;
  }
  if (!shiftStatusReady) return;

  const inpShift = document.getElementById("inpShift");
  if (!inpShift) return;

  const selectedVal = inpShift.value;
  const usedKeys = ["1", "2", "3"].filter((n) => Boolean(usedShiftsMap[n]));
  const usedLabels = usedKeys.map(
    (n) => `Shift ${n} (${usedShiftsMap[n].operator || "-"})`
  );

  if (usedKeys.length >= 3) {
    setShiftHint(
      "Semua shift (1, 2, 3) sudah diinput untuk tanggal & mesin ini.",
      "is-danger"
    );
    return;
  }

  if (resetInfo) {
    setShiftHint(
      `${resetInfo.shiftLabel} sudah tercatat (${resetInfo.operator}) pada tanggal & mesin ini. Pilih shift lain.`,
      "is-warn"
    );
    return;
  }

  if (selectedVal) {
    const num = selectedVal.replace(/^SHIFT\s*/i, "").trim();
    if (usedShiftsMap[num]) {
      setShiftHint(
        `${selectedVal} sudah tercatat (${usedShiftsMap[num].operator || "-"}). Pilih shift lain.`,
        "is-warn"
      );
    } else {
      setShiftHint(
        `${selectedVal} tersedia untuk tanggal & mesin ini.`,
        "is-ok"
      );
    }
    return;
  }

  if (usedLabels.length > 0) {
    setShiftHint(
      `Sudah tercatat: ${usedLabels.join(", ")} — pilih shift yang tersedia.`,
      "is-warn"
    );
  } else {
    setShiftHint("Belum ada laporan untuk tanggal & mesin ini.", "is-ok");
  }
}

function applyUsedShiftsUI(usedMap) {
  const inpShift = document.getElementById("inpShift");
  if (!inpShift) return;

  usedShiftsMap = usedMap || {};
  const prevValue = inpShift.value;
  let wasReset = false;

  ["1", "2", "3"].forEach((n) => {
    const opt = inpShift.querySelector(`option[value="SHIFT ${n}"]`);
    if (!opt) return;
    const info = usedShiftsMap[n];
    if (info && !isTrainingDiv) {
      opt.disabled = true;
      opt.textContent = `SHIFT ${n} — Sudah diinput (${info.operator || "-"})`;
      if (prevValue === `SHIFT ${n}`) {
        inpShift.value = "";
        wasReset = true;
      }
    } else {
      opt.disabled = false;
      opt.textContent = `SHIFT ${n}`;
    }
  });

  if (wasReset) {
    const prevNum = prevValue.replace(/^SHIFT\s*/i, "").trim();
    const op = usedShiftsMap[prevNum]?.operator || "-";
    updateShiftHintBySelection({ shiftLabel: prevValue, operator: op });
  } else {
    updateShiftHintBySelection();
  }
}

function scheduleRefreshUsedShifts(delayMs = 0, force = false) {
  clearTimeout(shiftCheckTimer);
  shiftCheckTimer = setTimeout(() => {
    refreshUsedShifts(force);
  }, delayMs);
}

async function refreshUsedShifts(force = false) {
  const inpTanggalDisplay = document.getElementById("inpTanggalDisplay");
  const inpMesin = document.getElementById("inpMesin");
  const inpShift = document.getElementById("inpShift");
  if (!inpTanggalDisplay || !inpMesin || !inpShift || !currentState) return;

  const activeDiv = currentState.activeDivisi || currentState.initData?.divisionInfo?.kode || "";
  isTrainingDiv = String(activeDiv).toUpperCase().trim() === "TRAINING";

  if (isTrainingDiv) {
    usedShiftsMap = {};
    shiftStatusReady = true;
    lastCheckedKey = "";
    resetShiftOptionsUI();
    setShiftHint("Mode TRAINING — semua shift boleh diinput berulang.", "");
    return;
  }

  const tanggal = display2ToIsoDate(inpTanggalDisplay.value);
  const mesin = inpMesin.value;

  if (!tanggal || !mesin) {
    shiftCheckSeq++;
    usedShiftsMap = {};
    shiftStatusReady = false;
    lastCheckedKey = "";
    resetShiftOptionsUI();
    setShiftHint("", "");
    return;
  }

  const key = `${activeDiv}|${tanggal}|${mesin}`;
  if (!force && key === lastCheckedKey) return;

  const mySeq = ++shiftCheckSeq;
  lastCheckedKey = key;
  usedShiftsMap = {};
  shiftStatusReady = false;
  resetShiftOptionsUI();
  setFieldError(inpShift, "");
  setShiftHint("Memeriksa shift yang sudah diinput...", "is-loading");

  try {
    const res = await apiGet(
      { action: "used_shifts", divisi: activeDiv, tanggal, mesin },
      "",
      { silent: true, timeoutMs: 20000 }
    );
    if (mySeq !== shiftCheckSeq) return;

    if (res.isTraining) {
      isTrainingDiv = true;
      usedShiftsMap = {};
      shiftStatusReady = true;
      resetShiftOptionsUI();
      setShiftHint("Mode TRAINING — semua shift boleh diinput berulang.", "");
      return;
    }

    usedShiftsMap = res.usedShifts || {};
    shiftStatusReady = true;
    applyUsedShiftsUI(usedShiftsMap);
  } catch (err) {
    if (mySeq !== shiftCheckSeq) return;
    lastCheckedKey = "";
    usedShiftsMap = {};
    shiftStatusReady = false;
    resetShiftOptionsUI();
    setShiftHint(
      "Status shift belum terbaca (validasi duplikat tetap dicek saat simpan).",
      "is-loading"
    );
  }
}

export function initForm(appState) {
  currentState = appState;
  hasUnsavedChanges = false;
  isSubmitting = false;
  usedShiftsMap = {};
  shiftStatusReady = false;
  lastCheckedKey = "";
  clearTimeout(shiftCheckTimer);
  shiftCheckSeq++;

  if (!window.__oeeBeforeUnloadAttached) {
    window.__oeeBeforeUnloadAttached = true;
    window.addEventListener("beforeunload", (e) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  const container = document.getElementById("tabInput");
  if (!container) return;

  const { divisionInfo, lossesDictionary } = appState.initData;
  const todayISO = getLocalTodayISO();
  const todayDisplay = isoToDisplayDate2(todayISO);
  const defaultWeek = getSundayStartWeek(todayISO);
  const defaultPola = getDefaultPolaShift(todayISO);

  const isMultiArea = divisionInfo.kode === "SPC_ADD" || divisionInfo.nama.includes("&");
  const areaFieldHtml = isMultiArea
    ? `
      <div class="saas-field">
        <label for="inpAreaSpesifik">Area Produksi</label>
        <select id="inpAreaSpesifik">
          <option value="SPC">SPC</option>
          <option value="Additive">Additive</option>
        </select>
      </div>
    `
    : "";

  const machineOptions = divisionInfo.mesin
    .map((m) => `<option value="${m}">${m}</option>`)
    .join("");

  const lossDatalist = lossesDictionary
    .map((l) => {
      const ketLower = String(l.keterangan || "").toLowerCase();
      return `<option value="${ketLower}">${l.kategori ? "[" + l.kategori + "]" : ""}</option>`;
    })
    .join("");

  container.innerHTML = `
    <style>
      .saas-grid-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
        align-items: start;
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
      .saas-field select option:disabled {
        color: #9CA3AF;
        background: #F9FAFB;
      }
      .shift-status-hint {
        margin-top: 5px;
        font-size: 0.74rem;
        font-weight: 600;
        line-height: 1.35;
        color: #6B7280;
        min-height: 16px;
      }
      .shift-status-hint.is-loading { color: #6B7280; }
      .shift-status-hint.is-warn { color: #B45309; }
      .shift-status-hint.is-danger { color: #DC2626; }
      .shift-status-hint.is-ok { color: #047857; }
      .date-dmy-wrap {
        position: relative;
        display: flex;
        align-items: center;
      }
      .date-dmy-wrap input[type="text"] {
        padding-right: 42px;
      }
      .btn-calendar-trigger {
        position: absolute;
        right: 6px;
        width: 32px;
        height: 32px;
        border: none;
        background: #F3F4F6;
        border-radius: 8px;
        color: #374151;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 0.15s;
      }
      .btn-calendar-trigger:hover {
        background: #FEF3C7;
        color: #B45309;
      }
      .hidden-native-date {
        position: absolute;
        right: 6px;
        width: 32px !important;
        height: 32px !important;
        opacity: 0;
        pointer-events: none;
      }
      .input-invalid {
        border-color: #EF4444 !important;
        background: #FEF2F2 !important;
        box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.14) !important;
      }
      .field-error-hint {
        margin-top: 5px;
        font-size: 0.75rem;
        font-weight: 600;
        color: #DC2626;
        line-height: 1.35;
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
      .loss-sheet-table input.inp-ket-kegiatan {
        text-transform: lowercase;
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
      .floating-guide-btn {
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 900;
        display: inline-flex;
        align-items: center;
        gap: 9px;
        background: #18191D;
        color: #FFFFFF;
        border: 1.5px solid #374151;
        border-radius: 999px;
        padding: 12px 20px;
        font-size: 0.88rem;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.35), 0 4px 10px -2px rgba(0, 0, 0, 0.2);
        transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
      }
      .floating-guide-btn:hover {
        background: #111827;
        border-color: #F59E0B;
        transform: translateY(-2px);
        box-shadow: 0 14px 28px -5px rgba(0, 0, 0, 0.42);
      }
      @media (max-width: 640px) {
        .floating-guide-btn {
          right: 16px;
          bottom: 16px;
          padding: 10px 16px;
          font-size: 0.82rem;
        }
      }
    </style>

    <datalist id="lossList">${lossDatalist}</datalist>

    <!-- FLOATING BUTTON PANDUAN TIPE LOSS -->
    <button type="button" id="btnOpenGuide" class="floating-guide-btn" title="Buka Panduan Klasifikasi Tipe Loss">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.3">
        <circle cx="12" cy="12" r="10"></circle>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>
      <span>Panduan Tipe Loss</span>
    </button>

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
              <h3 style="margin:0;">Panduan Klasifikasi Loss & RUN</h3>
              <span style="font-size:0.8rem; color:#6B7280;">Standar pencatatan OEE PT Bukit Surya Mas</span>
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
                <td>Semua persiapan <strong>SEBELUM mesin RUN</strong> pertama kali (awal shift, awal minggu, atau awal ganti produk).</td>
                <td><ul><li>Pemanasan mesin & diehead awal shift / awal ganti produk</li><li>Checklist awal shift (cek magnet & pisau)</li><li>Cleaning mesin di awal shift / awal ganti produk</li><li>Setting parameter awal produksi</li></ul></td>
              </tr>
              <tr>
                <td style="background:#059669; color:#FFFFFF; font-weight:800; text-align:center;">CHANGE JIG</td>
                <td>Bongkar-pasang komponen fisik / mekanis <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Bongkar / pasang diehead</li><li>Ganti screen / saringan kawat</li><li>Ganti pisau potong</li></ul></td>
              </tr>
              <tr>
                <td style="background:#DB2777; color:#FFFFFF; font-weight:800; text-align:center;">SETUP LOSS</td>
                <td>Cleaning & penyetelan parameter akibat pergantian jenis produk/warna <strong>SETELAH mesin sempat RUN</strong>.</td>
                <td><ul><li>Cleaning mesin & cutting di tengah running akibat bahan overload</li><li>Setel ulang parameter (speed, RPM, suhu) di tengah running</li></ul></td>
              </tr>
              <tr>
                <td style="background:#DC2626; color:#FFFFFF; font-weight:800; text-align:center;">FAILURE</td>
                <td>Mesin berhenti karena kerusakan / error mekanis yang membutuhkan perbaikan teknis <strong>&gt; 10 menit</strong>.</td>
                <td><ul><li>Coupling spindle lepas / patah</li><li>Service main valve / drive error</li><li>Perbaikan spindle / motor</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FCE7F3; color:#9D174D; font-weight:800; text-align:center;">MINOR LOSS</td>
                <td>Mesin berhenti singkat (<strong>&lt; 5–10 menit</strong>) akibat gangguan ringan yang diatasi sendiri oleh operator.</td>
                <td><ul><li>Bahan tersangkut (jammed) sebentar</li><li>Sensor kotor lalu dibersihkan</li><li>Mesin overload sebentar lalu di-reset</li></ul></td>
              </tr>
              <tr>
                <td style="background:#FACC15; color:#111827; font-weight:800; text-align:center;">PLAN DOWNTIME</td>
                <td>Waktu berhenti terencana sesuai jadwal resmi pabrik.</td>
                <td><ul><li>Jam istirahat resmi</li><li>Preventive Maintenance (PM) terjadwal</li></ul></td>
              </tr>
              <tr>
                <td style="background:#F97316; color:#FFFFFF; font-weight:800; text-align:center;">OTHER LOSS</td>
                <td>Kehilangan waktu di luar kategori di atas (menunggu material, QC, forklift, listrik padam, instruksi produksi).</td>
                <td><ul><li>Listrik padam (PLN)</li><li>Menunggu bahan baku / hasil timbangan / tim Quality</li><li>Menunggu proses mix</li></ul></td>
              </tr>
              <tr>
                <td style="background:#15803D; color:#FFFFFF; font-weight:800; text-align:center;">RUN</td>
                <td>Mesin berjalan normal dan menghasilkan produk.</td>
                <td><ul><li>Proses produksi berjalan lancar tanpa kendala</li></ul></td>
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
                <td style="background:#FEF2F2; font-weight:700;">1. Sebelum Mesin RUN (Awal Shift / Awal Produksi):</td>
              </tr>
              <tr>
                <td>Seluruh aktivitas persiapan — pemanasan (heating), bongkar/pasang komponen, pencucian (cleaning), maupun penyetelan parameter — sebelum produk pertama keluar dan mesin belum RUN <strong>wajib dicatat sebagai START UP</strong>.</td>
              </tr>
              <tr>
                <td style="background:#FEF2F2; font-weight:700;">2. Setelah Mesin Sempat RUN (Tengah Shift):</td>
              </tr>
              <tr>
                <td>Bongkar-pasang komponen fisik masuk ke <strong>CHANGE JIG</strong>, sedangkan cleaning atau penyesuaian parameter akibat bahan overload masuk ke <strong>SETUP LOSS</strong>.</td>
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
        <p class="page-subtitle">Pencatatan output mesin dan log aktivitas operasional harian secara real-time.</p>
      </div>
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
          <label for="inpTanggalDisplay">Tanggal Produksi (dd/mm/yy)</label>
          <div class="date-dmy-wrap">
            <input type="text" id="inpTanggalDisplay" value="${todayDisplay}" placeholder="dd/mm/yy" maxlength="8">
            <input type="date" id="inpTanggalISO" class="hidden-native-date" value="${todayISO}" tabindex="-1">
            <button type="button" id="btnPickDate" class="btn-calendar-trigger" title="Pilih dari kalender">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
            </button>
          </div>
        </div>
        <div class="saas-field">
          <label for="inpWeek">Week (Minggu–Sabtu)</label>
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
        ${areaFieldHtml}
        <div class="saas-field">
          <label for="inpMesin">Mesin</label>
          <select id="inpMesin">${machineOptions}</select>
        </div>
        <div class="saas-field">
          <label for="inpShift">Shift</label>
          <select id="inpShift">
            <option value="">-- Pilih Shift --</option>
            <option value="SHIFT 1">SHIFT 1</option>
            <option value="SHIFT 2">SHIFT 2</option>
            <option value="SHIFT 3">SHIFT 3</option>
          </select>
          <div id="shiftStatusHint" class="shift-status-hint"></div>
        </div>
        <div class="saas-field">
          <label for="inpOperator">Nama Operator</label>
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
        <h2 class="card-title">3. Log Kegiatan & Losses per Produk</h2>
      </div>
      <div id="lossBlocksContainer"></div>
    </div>

    <!-- TOMBOL SIMPAN UTAMA -->
    <button type="button" id="btnSubmitForm" class="btn btn-amber btn-block" style="min-height:52px; font-size:1rem; margin-bottom:56px;">
      Simpan Laporan Produksi
    </button>
  `;

  if (!container.dataset.inputListenerAttached) {
    container.dataset.inputListenerAttached = "1";
    container.addEventListener("input", () => {
      hasUnsavedChanges = true;
    });
  }

  const guideModal = document.getElementById("guideLossModal");
  document.getElementById("btnOpenGuide").addEventListener("click", () => guideModal.classList.remove("hidden"));
  document.getElementById("btnCloseGuide").addEventListener("click", () => guideModal.classList.add("hidden"));
  guideModal.addEventListener("click", (e) => {
    if (e.target === guideModal) guideModal.classList.add("hidden");
  });

  // Auto UPPERCASE Nama Operator
  const inpOperator = document.getElementById("inpOperator");
  inpOperator.addEventListener("input", () => {
    const start = inpOperator.selectionStart;
    const end = inpOperator.selectionEnd;
    inpOperator.value = inpOperator.value.toUpperCase();
    inpOperator.setSelectionRange(start, end);
  });

  // Sinkronisasi Tanggal dd/mm/yy <-> ISO Date Picker & Week Minggu-Sabtu
  const inpTanggalDisplay = document.getElementById("inpTanggalDisplay");
  const inpTanggalISO = document.getElementById("inpTanggalISO");
  const btnPickDate = document.getElementById("btnPickDate");
  const inpWeek = document.getElementById("inpWeek");
  const inpPolaShift = document.getElementById("inpPolaShift");
  const inpMesin = document.getElementById("inpMesin");
  const inpShift = document.getElementById("inpShift");

  const applyIsoDate = (isoVal) => {
    if (!isoVal) return;
    inpTanggalISO.value = isoVal;
    inpTanggalDisplay.value = isoToDisplayDate2(isoVal);
    setFieldError(inpTanggalDisplay, "");
    inpWeek.value = getSundayStartWeek(isoVal);
    if (inpPolaShift.value !== "540") {
      inpPolaShift.value = getDefaultPolaShift(isoVal);
    }
    recalculateAll();
    scheduleRefreshUsedShifts(0);
  };

  btnPickDate.addEventListener("click", () => {
    if (typeof inpTanggalISO.showPicker === "function") {
      inpTanggalISO.showPicker();
    } else {
      inpTanggalISO.click();
    }
  });

  inpTanggalISO.addEventListener("change", () => {
    if (inpTanggalISO.value) applyIsoDate(inpTanggalISO.value);
  });

  inpTanggalDisplay.addEventListener("input", () => {
    let digits = inpTanggalDisplay.value.replace(/\D/g, "").slice(0, 6);
    if (digits.length > 4) {
      inpTanggalDisplay.value = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      inpTanggalDisplay.value = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    } else {
      inpTanggalDisplay.value = digits;
    }

    const iso = display2ToIsoDate(inpTanggalDisplay.value);
    if (iso) {
      inpTanggalISO.value = iso;
      setFieldError(inpTanggalDisplay, "");
      inpWeek.value = getSundayStartWeek(iso);
      if (inpPolaShift.value !== "540") {
        inpPolaShift.value = getDefaultPolaShift(iso);
      }
      recalculateAll();
      scheduleRefreshUsedShifts(350);
    } else {
      shiftCheckSeq++;
      clearTimeout(shiftCheckTimer);
      usedShiftsMap = {};
      shiftStatusReady = false;
      lastCheckedKey = "";
      resetShiftOptionsUI();
      setShiftHint("", "");
    }
  });

  inpTanggalDisplay.addEventListener("blur", () => {
    const iso = display2ToIsoDate(inpTanggalDisplay.value);
    if (!iso) {
      inpTanggalISO.value = "";
      setFieldError(inpTanggalDisplay, "Format tanggal wajib dd/mm/yy (contoh: 14/12/26).");
      shiftCheckSeq++;
      usedShiftsMap = {};
      shiftStatusReady = false;
      lastCheckedKey = "";
      resetShiftOptionsUI();
      setShiftHint("", "");
    } else {
      setFieldError(inpTanggalDisplay, "");
    }
  });

  inpMesin.addEventListener("change", () => {
    setFieldError(inpShift, "");
    scheduleRefreshUsedShifts(0);
  });

  inpShift.addEventListener("change", () => {
    setFieldError(inpShift, "");
    updateShiftHintBySelection();
  });

  inpPolaShift.addEventListener("change", recalculateAll);
  document.getElementById("btnAddProd").addEventListener("click", () => addProductAndLossBlock());
  document.getElementById("btnSubmitForm").addEventListener("click", handleSubmitForm);

  addProductAndLossBlock();
  recalculateAll();

  // Sinkronisasi otomatis Area Produksi <-> Mesin untuk SPC_ADD
  const inpAreaSpesifik = document.getElementById("inpAreaSpesifik");
  if (inpAreaSpesifik && inpMesin) {
    const areaMachineMap = {
      SPC: ["SHJ36D5"],
      Additive: ["TE65"]
    };

    const syncMesinByArea = () => {
      const selectedArea = inpAreaSpesifik.value;
      const allowedMachines = areaMachineMap[selectedArea] || divisionInfo.mesin;
      inpMesin.innerHTML = allowedMachines
        .map((m) => `<option value="${m}">${m}</option>`)
        .join("");
      setFieldError(inpShift, "");
      scheduleRefreshUsedShifts(0);
    };

    inpAreaSpesifik.addEventListener("change", syncMesinByArea);
    syncMesinByArea();
  } else {
    scheduleRefreshUsedShifts(0);
  }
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

  const validateItemField = () => {
    const start = inpProduk.selectionStart;
    const end = inpProduk.selectionEnd;
    inpProduk.value = inpProduk.value.toUpperCase();
    if (start !== null && end !== null) inpProduk.setSelectionRange(start, end);

    const val = inpProduk.value;
    if (val === "") {
      setFieldError(inpProduk, "");
    } else if (!isValidItemCode(val)) {
      setFieldError(inpProduk, 'Tulis menyambung (huruf & angka saja, tanpa spasi, "-", atau "_").');
    } else {
      setFieldError(inpProduk, "");
    }
    syncProductIndices();
  };

  inpProduk.addEventListener("input", validateItemField);
  inpProduk.addEventListener("blur", validateItemField);

  const decimalFields = [
    { el: inpSpeed, label: "Speed" },
    { el: inpOutput, label: "Output" },
    { el: inpWaste, label: "Residu" }
  ];

  decimalFields.forEach(({ el, label }) => {
    const validateDec = () => {
      const val = el.value.trim();
      if (val === "") {
        setFieldError(el, "");
      } else if (val.includes(",")) {
        setFieldError(el, 'Gunakan titik "." untuk desimal, bukan koma ",".');
      } else if (!isValidDotNumber(val)) {
        setFieldError(el, `${label} hanya boleh berisi angka dan titik "."`);
      } else {
        setFieldError(el, "");
      }
    };
    el.addEventListener("input", validateDec);
    el.addEventListener("blur", validateDec);
  });

  const numericFields = [
    { el: inpRpm, label: "RPM Extruder" },
    { el: inpFeeding, label: "Feeding" }
  ];

  numericFields.forEach(({ el, label }) => {
    const validateNum = () => {
      const val = el.value.trim();
      if (val === "") {
        setFieldError(el, "");
      } else if (val.includes(",")) {
        setFieldError(el, 'Gunakan titik "." untuk desimal, bukan koma ",".');
      } else if (!isValidDotNumber(val)) {
        setFieldError(el, `${label} hanya boleh diisi angka.`);
      } else {
        setFieldError(el, "");
      }
    };
    el.addEventListener("input", validateNum);
    el.addEventListener("blur", validateNum);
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
          <label>Kode Item Produk</label>
          <input type="text" class="inp-produk" placeholder="Contoh: MBBK7501" style="text-transform:uppercase;">
        </div>
        <div class="saas-field">
          <label>Speed (kg/menit)</label>
          <input type="text" inputmode="decimal" class="inp-speed" placeholder="Contoh: 4.5">
        </div>
        <div class="saas-field">
          <label>Output (kg)</label>
          <input type="text" inputmode="decimal" class="inp-output" placeholder="Contoh: 1250.5">
        </div>
      </div>
      <div class="saas-grid-3">
        <div class="saas-field">
          <label>Residu / Waste (kg)</label>
          <input type="text" inputmode="decimal" class="inp-waste" value="0">
        </div>
        <div class="saas-field">
          <label>RPM Extruder</label>
          <input type="text" inputmode="decimal" class="inp-rpm" placeholder="Contoh: 350">
        </div>
        <div class="saas-field">
          <label>Feeding</label>
          <input type="text" inputmode="decimal" class="inp-feeding" placeholder="Contoh: 45">
        </div>
      </div>
      <div style="margin-top:14px; padding-top:14px; border-top:1px dashed #E5E7EB; display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <div>
          <div style="font-size:0.82rem; font-weight:700; color:#111827;">Working Time Produk</div>
          <div style="font-size:0.76rem; color:#6B7280;">Otomatis dihitung dari rentang jam RUN dikurangi total losses produk ini</div>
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
              <th style="width:195px;">Dari (24 Jam)</th>
              <th style="width:195px;">Sampai (24 Jam)</th>
              <th style="width:78px;">Durasi</th>
              <th>Keterangan Kegiatan</th>
              <th style="width:190px;">Tipe Losses</th>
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
        <button type="button" class="btn-clear-time btn-clear-dari" title="Reset jam mulai">×</button>
      </div>
    </td>
    <td>
      <div class="time-24-group">
        <select class="sel-sampai-h">${HOUR_OPTIONS}</select>
        <span>:</span>
        <select class="sel-sampai-m">${MIN_OPTIONS}</select>
        <button type="button" class="btn-clear-time btn-clear-sampai" title="Reset jam selesai">×</button>
      </div>
    </td>
    <td><input type="number" class="inp-menit-loss locked-field" value="0" readonly tabindex="-1"></td>
    <td><input type="text" list="lossList" class="inp-ket-kegiatan" placeholder="pilih atau ketik aktivitas"></td>
    <td>
      <select class="inp-tipe-loss">
        <option value="">Pilih tipe...</option>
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

  // Auto lowercase saat mengetik atau memilih dari rekomendasi
  inpKet.addEventListener("input", () => {
    const start = inpKet.selectionStart;
    const end = inpKet.selectionEnd;
    inpKet.value = inpKet.value.toLowerCase();
    if (start !== null && end !== null) {
      inpKet.setSelectionRange(start, end);
    }

    const valUpper = inpKet.value.trim().toUpperCase();
    const found = currentState.initData.lossesDictionary.find(
      (l) => l.keterangan.toUpperCase() === valUpper
    );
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
      kpiBadge.textContent = "Waktu Shift Sesuai Target";
      kpiRemNote.classList.add("status-ok");
      kpiRemNote.textContent = "Alokasi 100% lengkap";
    } else if (remaining < 0) {
      kpiBadge.classList.add("status-warn");
      kpiBadge.textContent = `Melebihi ${Math.abs(remaining)} mnt`;
      kpiRemNote.classList.add("status-warn");
      kpiRemNote.textContent = "Periksa kembali rentang jam";
    } else {
      kpiBadge.textContent = `Tercatat ${totalAccounted} / ${targetShift} mnt`;
      kpiRemNote.textContent = "Sisa alokasi waktu";
    }
  }
}

async function handleSubmitForm() {
  if (isSubmitting) return;

  const btnSubmit = document.getElementById("btnSubmitForm");
  isSubmitting = true;
  if (btnSubmit) btnSubmit.disabled = true;

  try {
    const inpTanggalDisplay = document.getElementById("inpTanggalDisplay");
    const inpShift = document.getElementById("inpShift");
    const tanggalDisplay = inpTanggalDisplay.value.trim();
    const tanggal = display2ToIsoDate(tanggalDisplay);
    const week = document.getElementById("inpWeek").value;
    const areaSelected = document.getElementById("inpAreaSpesifik")?.value || currentState.initData.divisionInfo.nama;
    const mesin = document.getElementById("inpMesin").value;
    const shift = inpShift.value;
    const inpOperatorEl = document.getElementById("inpOperator");
    const operator = inpOperatorEl.value.trim().toUpperCase();
    inpOperatorEl.value = operator;
    const inputBy = currentState.user?.nama || "";

    if (!tanggal) {
      setFieldError(inpTanggalDisplay, "Format tanggal wajib dd/mm/yy (contoh: 14/12/26).");
      await showDialog({
        title: "Tanggal Produksi Tidak Valid",
        message: "Harap isi Tanggal Produksi dengan format dd/mm/yy (contoh: 14/12/26)."
      });
      return;
    }

    if (!shift) {
      setFieldError(inpShift, "Harap pilih Shift terlebih dahulu.");
      await showDialog({
        title: "Shift Belum Dipilih",
        message: "Harap pilih Shift (SHIFT 1, SHIFT 2, atau SHIFT 3) secara manual sebelum menyimpan laporan."
      });
      return;
    }

    const shiftNumKey = shift.replace(/^SHIFT\s*/i, "").trim();
    if (!isTrainingDiv && usedShiftsMap[shiftNumKey]) {
      const info = usedShiftsMap[shiftNumKey];
      setFieldError(inpShift, `${shift} sudah diinput (${info.operator || "-"}).`);
      await showDialog({
        title: "Shift Sudah Pernah Diinput",
        message: `Laporan Tanggal ${tanggalDisplay}, Mesin ${mesin}, ${shift} sudah tercatat!\n\n• Operator tercatat: ${info.operator || "-"}\n• Diinput oleh: ${info.inputBy || "-"}\n\nSilakan pilih Shift lain yang belum diinput.`
      });
      return;
    }

    if (!operator) {
      await showDialog({
        title: "Identitas Produksi Belum Lengkap",
        message: "Harap isi Nama Operator terlebih dahulu."
      });
      return;
    }

    const prodRows = document.querySelectorAll(".prod-row");
    const lossBlocks = document.querySelectorAll(".loss-block");

    const produksi = [];
    const losses = [];
    let totalWorkingTime = 0;

    for (let idx = 0; idx < prodRows.length; idx++) {
      const row = prodRows[idx];
      const prodLabel = `Produk ${idx + 1}`;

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

      if (!rawProduk) {
        setFieldError(inpProduk, "Kode item wajib diisi.");
        await showDialog({ title: "Kode Item Kosong", message: `Harap isi Kode Item Produk pada ${prodLabel}.` });
        return;
      }
      if (!isValidItemCode(rawProduk)) {
        setFieldError(inpProduk, 'Tulis menyambung (huruf & angka saja, tanpa spasi, "-", atau "_").');
        await showDialog({
          title: "Format Kode Item Tidak Valid",
          message: `Kode item "${rawProduk}" pada ${prodLabel} tidak sesuai standar.\n\nGunakan huruf kapital dan angka yang menyambung tanpa spasi, tanda hubung (-), atau garis bawah (_). Contoh: MBBK7501.`
        });
        return;
      }

      const decChecks = [
        { str: speedStr, name: "Speed (kg/menit)", el: inpSpeed },
        { str: outputStr, name: "Output (kg)", el: inpOutput },
        { str: wasteStr, name: "Residu / Waste (kg)", el: inpWaste }
      ];

      for (const item of decChecks) {
        if (item.str === "") {
          setFieldError(item.el, `${item.name} wajib diisi.`);
          await showDialog({ title: "Data Belum Lengkap", message: `Harap isi kolom ${item.name} pada ${prodLabel}.` });
          return;
        }
        if (item.str.includes(",")) {
          setFieldError(item.el, 'Gunakan titik "." untuk desimal, bukan koma ",".');
          await showDialog({
            title: "Format Desimal Tidak Valid",
            message: `Nilai "${item.str}" pada ${item.name} (${prodLabel}) menggunakan koma.\n\nGunakan tanda titik (.) sebagai pemisah desimal. Contoh: 4.5.`
          });
          return;
        }
        if (!isValidDotNumber(item.str)) {
          setFieldError(item.el, `${item.name} wajib berupa angka.`);
          await showDialog({
            title: `Nilai ${item.name} Tidak Valid`,
            message: `Kolom ${item.name} pada ${prodLabel} harus berisi angka valid.`
          });
          return;
        }
      }

      const numChecks = [
        { str: rpmStr, name: "RPM Extruder", el: inpRpm },
        { str: feedingStr, name: "Feeding", el: inpFeeding }
      ];

      for (const item of numChecks) {
        if (item.str === "") {
          setFieldError(item.el, `${item.name} wajib diisi.`);
          await showDialog({ title: "Data Belum Lengkap", message: `Harap isi kolom ${item.name} pada ${prodLabel}.` });
          return;
        }
        if (item.str.includes(",")) {
          setFieldError(item.el, 'Gunakan titik "." untuk desimal, bukan koma ",".');
          await showDialog({
            title: "Format Angka Tidak Valid",
            message: `Nilai "${item.str}" pada ${item.name} (${prodLabel}) menggunakan koma. Gunakan tanda titik (.) untuk desimal.`
          });
          return;
        }
        if (!isValidDotNumber(item.str)) {
          setFieldError(item.el, `${item.name} wajib berupa angka.`);
          await showDialog({
            title: `${item.name} Wajib Angka`,
            message: `Kolom ${item.name} pada ${prodLabel} hanya boleh berisi angka.`
          });
          return;
        }
      }

      const speed = Number(speedStr);
      const output = Number(outputStr);
      const waste = Number(wasteStr);
      const rpm = Number(rpmStr);
      const feeding = Number(feedingStr);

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
          const ket = inpKet.value.trim().toLowerCase();
          inpKet.value = ket;
          const kategori = inpTipe.value;

          if (hasPartialTime(dariH, dariM) || hasPartialTime(sampaiH, sampaiM)) {
            await showDialog({
              title: "Format Jam Belum Lengkap",
              message: `Pada ${prodLabel} baris ke-${rowNum}, harap lengkapi pilihan jam dan menit.`
            });
            return;
          }

          if (sStr && !eStr) {
            await showDialog({
              title: "Jam Selesai Belum Diisi",
              message: `Pada ${prodLabel} baris ke-${rowNum}, waktu mulai (${sStr}) sudah diisi tetapi waktu selesai masih kosong.\n\nJika aktivitas sudah selesai di baris sebelumnya, klik tombol "×" di samping jam ${sStr} untuk mengosongkannya.`
            });
            return;
          }

          if (!sStr && eStr) {
            await showDialog({
              title: "Jam Mulai Belum Diisi",
              message: `Pada ${prodLabel} baris ke-${rowNum}, waktu selesai (${eStr}) sudah diisi tetapi waktu mulai masih kosong.`
            });
            return;
          }

          const hasTime = Boolean(sStr && eStr);
          const hasDesc = Boolean(ket);
          const hasType = Boolean(kategori);

          if (hasTime || hasDesc || hasType) {
            if (!hasTime) {
              await showDialog({
                title: "Rentang Waktu Belum Diisi",
                message: `Pada ${prodLabel} baris ke-${rowNum}, keterangan atau tipe loss sudah diisi tetapi jam mulai dan selesai masih kosong.`
              });
              return;
            }

            if (!hasDesc && !hasType) {
              await showDialog({
                title: "Detail Aktivitas Belum Diisi",
                message: `Pada ${prodLabel} baris ke-${rowNum} (${sStr}–${eStr}), harap isi Keterangan Kegiatan dan pilih Tipe Losses.`
              });
              return;
            }

            if (!hasDesc) {
              await showDialog({
                title: "Keterangan Kegiatan Kosong",
                message: `Pada ${prodLabel} baris ke-${rowNum} (${sStr}–${eStr}), harap isi Keterangan Kegiatan.`
              });
              return;
            }

            if (!hasType) {
              await showDialog({
                title: "Tipe Losses Belum Dipilih",
                message: `Pada ${prodLabel} baris ke-${rowNum} (${sStr}–${eStr}), harap pilih Tipe Losses (atau pilih RUN jika mesin beroperasi normal).`
              });
              return;
            }
          }

          if (kategori && durasi > 0) {
            losses.push({
              produk: rawProduk,
              dari: sStr,
              sampai: eStr,
              durasi,
              keterangan: ket,
              kategori
            });
          }
        }
      }

      if (workingTimeProd <= 0) {
        await showDialog({
          title: "Working Time Masih 0 Menit",
          message: `Working Time untuk ${prodLabel} (${rawProduk}) masih 0 menit.\n\nPastikan log aktivitas RUN pada tabel di bawah sudah memiliki jam mulai dan jam selesai.`
        });
        return;
      }

      totalWorkingTime += workingTimeProd;
      produksi.push({ produk: rawProduk, speed, output, waste, workingTimeProd, rpm, feeding });
    }

    const confirmed = await showDialog({
      title: "Konfirmasi Simpan Laporan",
      message: `Pastikan Tanggal, Mesin, dan Shift sudah sesuai sebelum menyimpan.\n\n• Tanggal: ${tanggalDisplay} (Week ${week})\n• Area / Mesin: ${areaSelected} — ${mesin}\n• Shift: ${shift}\n• Pelapor: ${inputBy}\n• Operator: ${operator}\n• Jumlah Produk: ${produksi.length} item\n• Total Working Time: ${totalWorkingTime} menit\n• Log Aktivitas: ${losses.length} entri`,
      confirmText: "Simpan Laporan",
      cancelText: "Periksa Kembali"
    });

    if (!confirmed) return;

    const payload = {
      action: "submit_production",
      divisi: currentState.activeDivisi,
      area: areaSelected,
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

    const res = await apiPost(payload, "Menyimpan laporan produksi...");
    hasUnsavedChanges = false;
    await showDialog({
      title: "Laporan Tersimpan",
      message: res.message,
      type: "success"
    });
    initForm(currentState);
  } catch (err) {
    await showDialog({ title: "Gagal Menyimpan", message: err.message });
    // Segarkan status shift apabila gagal karena sudah diinput user lain
    scheduleRefreshUsedShifts(0, true);
  } finally {
    isSubmitting = false;
    if (btnSubmit) btnSubmit.disabled = false;
  }
}
