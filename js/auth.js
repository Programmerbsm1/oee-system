import { apiGet, showDialog } from "./api.js";
import { initForm } from "./form.js";
import { initDashboard } from "./dashboard.js";
import { initAdmin } from "./admin.js";

export const AppState = {
  user: null,
  activeDivisi: null,
  initData: null
};

const loginModal = document.getElementById("loginModal");
const mainApp = document.getElementById("mainApp");
const pinInput = document.getElementById("pinInput");
const btnLogin = document.getElementById("btnLogin");
const loginError = document.getElementById("loginError");
const divisionSelector = document.getElementById("divisionSelector");
const navAdminBtn = document.getElementById("navAdminBtn");
const navWelcomeBtn = document.querySelector('.tab-btn[data-tab="tabWelcome"]');
const navInputBtn = document.querySelector('.tab-btn[data-tab="tabInput"]');
const navDashboardBtn = document.querySelector('.tab-btn[data-tab="tabDashboard"]');

function updateSidebarProfile(user) {
  const userNameText = document.getElementById("userNameText");
  const userRoleText = document.getElementById("userRoleText");
  const userAvatar = document.getElementById("userAvatar");

  const nama = user?.nama || "User";
  const role = (user?.role || "").replace(/_/g, " ");

  if (userNameText) userNameText.textContent = nama;
  if (userRoleText) userRoleText.textContent = role;

  if (userAvatar) {
    const initials = nama
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("");
    userAvatar.textContent = initials || "U";
  }
}

function renderMaintenanceBanner(divInfo) {
  let screen = document.getElementById("maintenanceFullScreen");

  if (!divInfo?.isMaintenance) {
    if (screen) screen.remove();
    return;
  }

  // Sembunyikan aplikasi utama & login modal
  mainApp?.classList.add("hidden");
  loginModal?.classList.add("hidden");

  if (!screen) {
    screen = document.createElement("div");
    screen.id = "maintenanceFullScreen";
    screen.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: #0F1014;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
    `;
    document.body.appendChild(screen);
  }

  const linkBtn = divInfo.spreadsheetUrl
    ? `<a href="${divInfo.spreadsheetUrl}" target="_blank" rel="noopener noreferrer"
          style="display:inline-flex; align-items:center; justify-content:center; gap:8px; width:100%; background:#F59E0B; color:#18191D; padding:13px 20px; border-radius:10px; text-decoration:none; font-size:0.9rem; font-weight:800; box-sizing:border-box; transition:background 0.15s ease;">
         Buka Spreadsheet (Input Manual) ↗
       </a>`
    : "";

  screen.innerHTML = `
    <div style="
      width: 100%;
      max-width: 460px;
      background: #18191D;
      border: 1.5px solid #2E3038;
      border-radius: 20px;
      padding: 36px 28px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    ">
      <div style="
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: rgba(251, 191, 36, 0.12);
        border: 1px solid rgba(251, 191, 36, 0.35);
        color: #FBBF24;
        padding: 6px 14px;
        border-radius: 999px;
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.6px;
        text-transform: uppercase;
        margin-bottom: 20px;
      ">
        <span style="width:8px; height:8px; border-radius:50%; background:#FBBF24; display:inline-block;"></span>
        Mode Pemeliharaan
      </div>

      <h1 style="margin:0 0 10px; font-size:1.45rem; font-weight:800; color:#FFFFFF; letter-spacing:-0.3px;">
        Divisi ${divInfo.nama}
      </h1>

      <p style="margin:0 0 28px; font-size:0.9rem; line-height:1.6; color:#9CA3AF;">
        Sistem sedang dalam pemeliharaan. Untuk sementara, silakan lakukan input data secara manual langsung di Spreadsheet.
      </p>

      <div style="display:flex; flex-direction:column; gap:10px;">
        ${linkBtn}
        <button type="button" id="btnMaintLogout"
          style="width:100%; background:#27272A; color:#E5E7EB; border:1px solid #3F3F46; padding:12px 20px; border-radius:10px; font-size:0.86rem; font-weight:700; cursor:pointer;">
          Keluar / Ganti Akun
        </button>
      </div>
    </div>
  `;

  document.getElementById("btnMaintLogout")?.addEventListener("click", () => {
    sessionStorage.removeItem("oee_pin");
    sessionStorage.removeItem("oee_active_div");
    sessionStorage.removeItem("oee_active_tab");
    screen.remove();
    pinInput.value = "";
    mainApp?.classList.add("hidden");
    loginModal?.classList.remove("hidden");
  });
}

async function handleLogin(pinValue, isRestore = false) {
  const pin = String(pinValue || "").trim();
  if (!pin) {
    loginError.textContent = "Silakan masukkan PIN terlebih dahulu.";
    loginError.classList.remove("hidden");
    loginModal.classList.remove("hidden");
    return;
  }

  loginError.classList.add("hidden");
  try {
    sessionStorage.setItem("oee_pin", pin);

    const savedDiv = sessionStorage.getItem("oee_active_div") || "";
    const loadingLabel = isRestore
      ? "Memulihkan sesi kerja..."
      : "Memverifikasi PIN & memuat workspace...";

    const res = await apiGet(
      { action: "init", pin, divisi: savedDiv },
      loadingLabel
    );

    AppState.user = res.user;
    AppState.initData = res.data;
    AppState.activeDivisi = res.data.divisionInfo.kode;
    sessionStorage.setItem("oee_active_div", AppState.activeDivisi);

    // Jika divisi dalam mode MAINTENANCE (non Super Admin), tampilkan halaman penuh saja
    if (res.data.divisionInfo?.isMaintenance) {
      renderMaintenanceBanner(res.data.divisionInfo);
      return;
    }

    updateSidebarProfile(res.user);
    renderDivisionSelector(res.data.divisionsList, AppState.activeDivisi);

    const isManagement = res.user.role === "MANAGEMENT";
    if (!isManagement) {
      initForm(AppState);
    }
    initDashboard(AppState);

    loginModal.classList.add("hidden");
    mainApp.classList.remove("hidden");
    setupRoleUI();
    renderMaintenanceBanner(res.data.divisionInfo);

    // Paksa SEMUA ROLE (Super Admin, Management, SPV, Kepala Shift) ke Konsep OEE saat masuk
    sessionStorage.setItem("oee_active_tab", "tabWelcome");
    if (navWelcomeBtn) {
      navWelcomeBtn.click();
    } else {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
      document.querySelector('.tab-btn[data-tab="tabWelcome"]')?.classList.add("active");
      document.getElementById("tabWelcome")?.classList.remove("hidden");
    }
  } catch (err) {
    sessionStorage.removeItem("oee_pin");
    sessionStorage.removeItem("oee_active_div");
    loginError.textContent = err.message;
    loginError.classList.remove("hidden");
    mainApp.classList.add("hidden");
    loginModal.classList.remove("hidden");
  }
}

export async function loadDivisionContext(divisiCode, customLoadingText) {
  const message = customLoadingText || `Memuat workspace Divisi ${divisiCode}...`;
  const res = await apiGet({ action: "init", divisi: divisiCode }, message);
  AppState.initData = res.data;
  AppState.activeDivisi = res.data.divisionInfo.kode;
  sessionStorage.setItem("oee_active_div", AppState.activeDivisi);

  if (res.data.divisionInfo?.isMaintenance) {
    renderMaintenanceBanner(res.data.divisionInfo);
    return;
  }

  renderDivisionSelector(res.data.divisionsList, AppState.activeDivisi);
  if (AppState.user.role !== "MANAGEMENT") {
    initForm(AppState);
  }
  initDashboard(AppState);
  renderMaintenanceBanner(res.data.divisionInfo);
}

function renderDivisionSelector(divisionsList, activeCode) {
  divisionSelector.innerHTML = "";
  divisionsList.forEach((div) => {
    const opt = document.createElement("option");
    opt.value = div.kode;
    opt.textContent = `Divisi ${div.nama}`;
    if (div.kode === activeCode) opt.selected = true;
    divisionSelector.appendChild(opt);
  });
  divisionSelector.disabled = AppState.user.role !== "SUPER_ADMIN";
}

function setupRoleUI() {
  const role = AppState.user.role;

  if (role === "MANAGEMENT") {
    navInputBtn?.classList.add("hidden");
  } else {
    navInputBtn?.classList.remove("hidden");
  }

  if (role === "SUPER_ADMIN") {
    navAdminBtn?.classList.remove("hidden");
    initAdmin(AppState);
  } else {
    navAdminBtn?.classList.add("hidden");
  }
}

btnLogin.addEventListener("click", () => handleLogin(pinInput.value, false));
pinInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleLogin(pinInput.value, false);
});

const togglePinBtn = document.getElementById("togglePinBtn");
const eyeIcon = document.getElementById("eyeIcon");

if (togglePinBtn && pinInput) {
  togglePinBtn.addEventListener("click", () => {
    const isHidden = pinInput.type === "password";
    pinInput.type = isHidden ? "text" : "password";
    eyeIcon.innerHTML = isHidden
      ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>`
      : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
  });
}

divisionSelector.addEventListener("change", async (e) => {
  try {
    await loadDivisionContext(e.target.value);
  } catch (err) {
    await showDialog({ title: "Akses Ditolak", message: err.message });
  }
});

document.getElementById("btnLogout").addEventListener("click", () => {
  sessionStorage.removeItem("oee_pin");
  sessionStorage.removeItem("oee_active_div");
  sessionStorage.removeItem("oee_active_tab");
  pinInput.value = "";
  mainApp.classList.add("hidden");
  loginModal.classList.remove("hidden");
  const screen = document.getElementById("maintenanceFullScreen");
  if (screen) screen.remove();
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    const targetId = btn.getAttribute("data-tab");
    sessionStorage.setItem("oee_active_tab", targetId);
    document.getElementById(targetId).classList.remove("hidden");
  });
});

// Cek sesi saat halaman dibuka / di-refresh
const savedPin = sessionStorage.getItem("oee_pin");
if (savedPin) {
  handleLogin(savedPin, true);
} else {
  loginModal.classList.remove("hidden");
}
