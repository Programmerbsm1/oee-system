import { apiGet, apiPost, showDialog } from "./api.js";

let currentUsers = [];
let currentDivisions = [];
let adminAppState = null;

export async function initAdmin(appState) {
  adminAppState = appState;
  const container = document.getElementById("tabAdmin");
  if (!container) return;

  if (appState.user?.role !== "SUPER_ADMIN") {
    container.innerHTML = `
      <div class="adm-box">
        <h2 style="margin:0 0 6px;">Akses Ditolak</h2>
        <p style="margin:0; color:#6B7280;">Halaman Admin & PIN hanya dapat diakses oleh SUPER_ADMIN.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <style>
      .adm-box {
        background: #FFFFFF;
        border: 1px solid #E5E7EB;
        border-radius: 16px;
        padding: 20px;
        margin-bottom: 18px;
      }
      .adm-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 14px;
      }
      .adm-title {
        font-size: 1.05rem;
        font-weight: 800;
        color: #111827;
        margin: 0;
      }
      .adm-sub {
        font-size: 0.78rem;
        color: #6B7280;
        margin: 2px 0 0;
      }
      .adm-table-wrap {
        width: 100%;
        overflow-x: auto;
        border: 1px solid #E5E7EB;
        border-radius: 12px;
      }
      .adm-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.84rem;
        min-width: 640px;
      }
      .adm-table th {
        background: #18191D;
        color: #FBBF24;
        text-align: left;
        padding: 11px 12px;
        font-size: 0.74rem;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }
      .adm-table td {
        padding: 11px 12px;
        border-bottom: 1px solid #F3F4F6;
        color: #111827;
        vertical-align: middle;
      }
      .adm-table tr:last-child td {
        border-bottom: none;
      }
      .adm-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.3px;
      }
      .adm-badge.is-active {
        background: #DCFCE7;
        color: #166534;
      }
      .adm-badge.is-off {
        background: #FEE2E2;
        color: #991B1B;
      }
      .adm-badge.is-maint {
        background: #FEF3C7;
        color: #92400E;
      }
      .adm-badge.is-role {
        background: #18191D;
        color: #FBBF24;
      }
      .adm-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 36px;
        padding: 0 14px;
        border-radius: 9px;
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid transparent;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .adm-btn-amber {
        background: #F59E0B;
        color: #18191D;
      }
      .adm-btn-amber:hover {
        background: #D97706;
        color: #FFFFFF;
      }
      .adm-btn-dark {
        background: #18191D;
        color: #FFFFFF;
      }
      .adm-btn-dark:hover {
        background: #27272A;
        color: #FBBF24;
      }
      .adm-btn-soft {
        background: #F3F4F6;
        color: #111827;
        border-color: #D1D5DB;
      }
      .adm-btn-soft:hover {
        background: #FEF3C7;
        border-color: #F59E0B;
        color: #92400E;
      }
      .adm-form-panel {
        background: #F9FAFB;
        border: 1.5px solid #E5E7EB;
        border-radius: 12px;
        padding: 16px;
        margin-bottom: 14px;
      }
      .adm-form-panel.hidden {
        display: none !important;
      }
      .adm-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
      }
      @media (max-width: 768px) {
        .adm-grid { grid-template-columns: 1fr; }
      }
      .adm-field label {
        display: block;
        font-size: 0.74rem;
        font-weight: 800;
        color: #374151;
        margin-bottom: 5px;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }
      .adm-field input,
      .adm-field select {
        width: 100%;
        height: 38px;
        padding: 0 11px;
        font-size: 0.84rem;
        border: 1px solid #D1D5DB;
        border-radius: 8px;
        background: #FFFFFF;
        color: #111827;
        box-sizing: border-box;
      }
      .adm-field input:focus,
      .adm-field select:focus {
        outline: none;
        border-color: #F59E0B;
      }
      .adm-form-actions {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        margin-top: 14px;
      }
      .adm-code-pill {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.76rem;
        background: #F3F4F6;
        padding: 2px 7px;
        border-radius: 5px;
        color: #374151;
      }
    </style>

    <div class="page-header-row">
      <div>
        <h1 class="page-title">Admin & PIN — PT Bukit Surya Mas</h1>
        <p class="page-subtitle">Kelola akses PIN pengguna, koneksi Spreadsheet divisi, dan status maintenance.</p>
      </div>
      <button type="button" id="btnReloadAdmin" class="adm-btn adm-btn-dark">Muat Ulang Data</button>
    </div>

    <!-- BAGIAN 1: KELOLA PENGGUNA & PIN -->
    <div class="adm-box">
      <div class="adm-head">
        <div>
          <h2 class="adm-title">1. Kelola Pengguna & PIN Akses</h2>
          <p class="adm-sub">Kosongkan kolom PIN saat edit jika tidak ingin mengubah PIN lama.</p>
        </div>
        <button type="button" id="btnShowAddUser" class="adm-btn adm-btn-amber">+ Tambah Pengguna</button>
      </div>

      <div id="admUserFormPanel" class="adm-form-panel hidden">
        <div class="adm-grid">
          <div class="adm-field">
            <label>ID User (Otomatis jika baru)</label>
            <input type="text" id="usrId" placeholder="Otomatis" readonly style="background:#E5E7EB;">
          </div>
          <div class="adm-field">
            <label>Nama Lengkap</label>
            <input type="text" id="usrNama" placeholder="Contoh: Budi Santoso">
          </div>
          <div class="adm-field">
            <label>Role</label>
            <select id="usrRole">
              <option value="SPV">SPV</option>
              <option value="KEPALA_SHIFT">KEPALA_SHIFT</option>
              <option value="MANAGEMENT">MANAGEMENT</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </select>
          </div>
          <div class="adm-field">
            <label>Divisi</label>
            <select id="usrDivisi"></select>
          </div>
          <div class="adm-field">
            <label>PIN (6 Digit)</label>
            <input type="text" id="usrPin" maxlength="6" inputmode="numeric" placeholder="••••••">
          </div>
          <div class="adm-field">
            <label>Status</label>
            <select id="usrStatus">
              <option value="AKTIF">AKTIF</option>
              <option value="NONAKTIF">NONAKTIF</option>
            </select>
          </div>
        </div>
        <div class="adm-form-actions">
          <button type="button" id="btnCancelUserForm" class="adm-btn adm-btn-soft">Batal</button>
          <button type="button" id="btnSaveUser" class="adm-btn adm-btn-dark">Simpan Pengguna</button>
        </div>
      </div>

      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Nama</th>
              <th>Role</th>
              <th>Divisi</th>
              <th>PIN</th>
              <th>Status</th>
              <th style="text-align:right;">Aksi</th>
            </tr>
          </thead>
          <tbody id="admUsersTbody">
            <tr><td colspan="7" style="text-align:center; color:#6B7280;">Memuat data pengguna...</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- BAGIAN 2: KELOLA DATABASE DIVISI & STATUS MAINTENANCE -->
    <div class="adm-box" style="margin-bottom:40px;">
      <div class="adm-head">
        <div>
          <h2 class="adm-title">2. Database Divisi & Status Maintenance</h2>
          <p class="adm-sub">Atur Spreadsheet ID, daftar mesin (pisahkan koma), dan mode pemeliharaan per divisi.</p>
        </div>
        <button type="button" id="btnShowAddDiv" class="adm-btn adm-btn-amber">+ Tambah Divisi</button>
      </div>

      <div id="admDivFormPanel" class="adm-form-panel hidden">
        <div class="adm-grid">
          <div class="adm-field">
            <label>Kode Divisi</label>
            <input type="text" id="divKode" placeholder="Contoh: BLACK">
          </div>
          <div class="adm-field">
            <label>Nama Divisi</label>
            <input type="text" id="divNama" placeholder="Contoh: Black Masterbatch">
          </div>
          <div class="adm-field">
            <label>Status</label>
            <select id="divStatus">
              <option value="ONLINE">ONLINE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
            </select>
          </div>
          <div class="adm-field" style="grid-column: span 2;">
            <label>Spreadsheet ID</label>
            <input type="text" id="divSsId" placeholder="ID dari URL Google Sheet divisi">
          </div>
          <div class="adm-field">
            <label>Daftar Mesin (pisahkan koma)</label>
            <input type="text" id="divMesin" placeholder="SHJ75, SHJ65">
          </div>
        </div>
        <div class="adm-form-actions">
          <button type="button" id="btnCancelDivForm" class="adm-btn adm-btn-soft">Batal</button>
          <button type="button" id="btnSaveDiv" class="adm-btn adm-btn-dark">Simpan Divisi</button>
        </div>
      </div>

      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama Divisi</th>
              <th>Spreadsheet ID</th>
              <th>Mesin</th>
              <th>Status</th>
              <th style="text-align:right;">Aksi</th>
            </tr>
          </thead>
          <tbody id="admDivsTbody">
            <tr><td colspan="6" style="text-align:center; color:#6B7280;">Memuat data divisi...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  bindAdminEvents();
  await loadAdminData();
}

function bindAdminEvents() {
  document.getElementById("btnReloadAdmin")?.addEventListener("click", loadAdminData);

  // Form User
  document.getElementById("btnShowAddUser")?.addEventListener("click", () => openUserForm(null));
  document.getElementById("btnCancelUserForm")?.addEventListener("click", () => {
    document.getElementById("admUserFormPanel")?.classList.add("hidden");
  });
  document.getElementById("btnSaveUser")?.addEventListener("click", saveUserFromForm);

  // Form Divisi
  document.getElementById("btnShowAddDiv")?.addEventListener("click", () => openDivForm(null));
  document.getElementById("btnCancelDivForm")?.addEventListener("click", () => {
    document.getElementById("admDivFormPanel")?.classList.add("hidden");
  });
  document.getElementById("btnSaveDiv")?.addEventListener("click", saveDivFromForm);
}

async function loadAdminData() {
  const overlay = document.getElementById("loadingOverlay");
  const loadText = document.getElementById("loadingText");
  if (overlay) {
    if (loadText) loadText.textContent = "Loading admin configuration...";
    overlay.classList.remove("hidden");
  }

  try {
    const res = await apiGet({ action: "admin_get" });
    currentUsers = res.users || [];
    currentDivisions = res.divisions || [];

    populateUserDivisionSelect();
    renderUsersTable();
    renderDivisionsTable();
  } catch (err) {
    await showDialog({ title: "Gagal Memuat Admin", message: err.message });
  } finally {
    if (overlay) overlay.classList.add("hidden");
  }
}

function populateUserDivisionSelect() {
  const sel = document.getElementById("usrDivisi");
  if (!sel) return;
  let html = `<option value="ALL">ALL (Semua Divisi)</option>`;
  currentDivisions.forEach((d) => {
    html += `<option value="${d.kode}">${d.kode} — ${d.nama}</option>`;
  });
  sel.innerHTML = html;
}

function renderUsersTable() {
  const tbody = document.getElementById("admUsersTbody");
  if (!tbody) return;

  if (!currentUsers.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#6B7280;">Belum ada data pengguna.</td></tr>`;
    return;
  }

  const eyeIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const eyeOffIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

  tbody.innerHTML = currentUsers.map((u, idx) => {
    const isAktif = String(u.status || "").toUpperCase() === "AKTIF";
    return `
      <tr>
        <td><span class="adm-code-pill">${u.id}</span></td>
        <td style="font-weight:700;">${u.nama}</td>
        <td><span class="adm-badge is-role">${u.role}</span></td>
        <td>${u.divisi}</td>
        <td>
          <div style="display:inline-flex; align-items:center; gap:6px;">
            <span class="adm-code-pill pin-display" id="pinText_${idx}" data-shown="0">••••••</span>
            <button type="button" class="btn-eye-pin" data-idx="${idx}" title="Lihat/Sembunyikan PIN"
              style="background:none; border:none; padding:4px; cursor:pointer; color:#6B7280; display:inline-flex; align-items:center;">
              ${eyeIcon}
            </button>
          </div>
        </td>
        <td>
          <span class="adm-badge ${isAktif ? "is-active" : "is-off"}">
            ${u.status}
          </span>
        </td>
        <td style="text-align:right;">
          <button type="button" class="adm-btn adm-btn-soft btn-edit-usr" data-idx="${idx}">Edit / Reset PIN</button>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll(".btn-eye-pin").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      const user = currentUsers[idx];
      const textEl = document.getElementById(`pinText_${idx}`);
      if (!textEl) return;

      const isShown = textEl.dataset.shown === "1";
      if (isShown) {
        textEl.textContent = "••••••";
        textEl.dataset.shown = "0";
        btn.innerHTML = eyeIcon;
      } else {
        textEl.textContent = user.pin || "-";
        textEl.dataset.shown = "1";
        btn.innerHTML = eyeOffIcon;
      }
    });
  });

  tbody.querySelectorAll(".btn-edit-usr").forEach((btn) => {
    btn.addEventListener("click", () => {
      openUserForm(currentUsers[Number(btn.dataset.idx)]);
    });
  });
}

function renderDivisionsTable() {
  const tbody = document.getElementById("admDivsTbody");
  if (!tbody) return;

  if (!currentDivisions.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#6B7280;">Belum ada data divisi.</td></tr>`;
    return;
  }

  tbody.innerHTML = currentDivisions.map((d, idx) => {
    const isMaint = String(d.status || "").toUpperCase() === "MAINTENANCE";
    const shortId = d.ssId ? `${String(d.ssId).slice(0, 12)}…` : "-";
    return `
      <tr>
        <td><span class="adm-code-pill">${d.kode}</span></td>
        <td style="font-weight:700;">${d.nama}</td>
        <td title="${d.ssId || ""}"><span class="adm-code-pill">${shortId}</span></td>
        <td>${d.mesin || "-"}</td>
        <td>
          <span class="adm-badge ${isMaint ? "is-maint" : "is-active"}">
            ${d.status}
          </span>
        </td>
        <td style="text-align:right; white-space:nowrap;">
          <button type="button" class="adm-btn adm-btn-soft btn-toggle-maint" data-idx="${idx}">
            ${isMaint ? "Set Online" : "Set Maintenance"}
          </button>
          <button type="button" class="adm-btn adm-btn-dark btn-edit-div" data-idx="${idx}">Edit</button>
        </td>
      </tr>
    `;
  }).join("");

  tbody.querySelectorAll(".btn-edit-div").forEach((btn) => {
    btn.addEventListener("click", () => {
      openDivForm(currentDivisions[Number(btn.dataset.idx)]);
    });
  });

  tbody.querySelectorAll(".btn-toggle-maint").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const div = currentDivisions[Number(btn.dataset.idx)];
      const nextStatus = String(div.status).toUpperCase() === "MAINTENANCE" ? "ONLINE" : "MAINTENANCE";
      await saveDivisionPayload({ ...div, status: nextStatus });
    });
  });
}

function openUserForm(user) {
  const panel = document.getElementById("admUserFormPanel");
  if (!panel) return;
  panel.classList.remove("hidden");

  document.getElementById("usrId").value = user ? user.id : "";
  document.getElementById("usrNama").value = user ? user.nama : "";
  document.getElementById("usrRole").value = user ? user.role : "SPV";
  document.getElementById("usrDivisi").value = user ? user.divisi : (currentDivisions[0]?.kode || "ALL");
  document.getElementById("usrPin").value = "";
  document.getElementById("usrStatus").value = user ? user.status : "AKTIF";
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function openDivForm(div) {
  const panel = document.getElementById("admDivFormPanel");
  if (!panel) return;
  panel.classList.remove("hidden");

  const kodeEl = document.getElementById("divKode");
  kodeEl.value = div ? div.kode : "";
  kodeEl.readOnly = Boolean(div);
  kodeEl.style.background = div ? "#E5E7EB" : "#FFFFFF";

  document.getElementById("divNama").value = div ? div.nama : "";
  const currentStatus = div ? String(div.status || "").trim().toUpperCase() : "ONLINE";
  document.getElementById("divStatus").value = currentStatus === "MAINTENANCE" ? "MAINTENANCE" : "ONLINE";
  document.getElementById("divSsId").value = div ? div.ssId : "";
  document.getElementById("divMesin").value = div ? div.mesin : "";
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

async function saveUserFromForm() {
  const id = document.getElementById("usrId").value.trim();
  const nama = document.getElementById("usrNama").value.trim();
  const role = document.getElementById("usrRole").value;
  const divisi = document.getElementById("usrDivisi").value;
  const pinInput = document.getElementById("usrPin").value.trim();
  const status = document.getElementById("usrStatus").value;

  if (!nama) {
    await showDialog({ title: "Validasi", message: "Nama lengkap wajib diisi." });
    return;
  }
  if (!id && pinInput.length < 4) {
    await showDialog({ title: "Validasi", message: "PIN untuk pengguna baru wajib diisi (4–6 digit)." });
    return;
  }

  const overlay = document.getElementById("loadingOverlay");
  const loadText = document.getElementById("loadingText");
  if (overlay) {
    if (loadText) loadText.textContent = "Saving user & PIN...";
    overlay.classList.remove("hidden");
  }

  try {
    const res = await apiPost({
      action: "admin_save_user",
      userData: {
        id,
        nama,
        role,
        divisi,
        pin: pinInput || "••••••",
        status
      }
    });
    document.getElementById("admUserFormPanel")?.classList.add("hidden");
    await showDialog({ title: "Berhasil", message: res.message || "Data pengguna berhasil disimpan." });
    await loadAdminData();
  } catch (err) {
    await showDialog({ title: "Gagal Menyimpan", message: err.message });
  } finally {
    if (overlay) overlay.classList.add("hidden");
  }
}

async function saveDivFromForm() {
  const kode = document.getElementById("divKode").value.trim().toUpperCase();
  const nama = document.getElementById("divNama").value.trim();
  const status = document.getElementById("divStatus").value;
  const ssId = document.getElementById("divSsId").value.trim();
  const mesin = document.getElementById("divMesin").value.trim();

  if (!kode || !nama) {
    await showDialog({ title: "Validasi", message: "Kode dan Nama Divisi wajib diisi." });
    return;
  }

  await saveDivisionPayload({ kode, nama, ssId, mesin, status });
}

async function saveDivisionPayload(divData) {
  const overlay = document.getElementById("loadingOverlay");
  const loadText = document.getElementById("loadingText");
  if (overlay) {
    if (loadText) loadText.textContent = "Updating division database...";
    overlay.classList.remove("hidden");
  }

  try {
    const res = await apiPost({
      action: "admin_save_division",
      divData
    });
    document.getElementById("admDivFormPanel")?.classList.add("hidden");
    await showDialog({ title: "Berhasil", message: res.message || "Data divisi berhasil diperbarui." });
    await loadAdminData();
  } catch (err) {
    await showDialog({ title: "Gagal Menyimpan", message: err.message });
  } finally {
    if (overlay) overlay.classList.add("hidden");
  }
}
