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
  let banner = document.getElementById("maintenanceBanner");

  if (!divInfo?.isMaintenance) {
    if (banner) banner.remove();
    return;
  }

  if (!banner) {
    banner = document.createElement("div");
    banner.id = "maintenanceBanner";
    banner.style.cssText = `
      background: #FEF3C7;
      border: 1.5px solid #F59E0B;
      color: #92400E;
      padding: 14px 18px;
      border-radius: 12px;
      margin: 0 0 16px 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 0.88rem;
      font-weight: 600;
    `;
    const firstPanel = document.querySelector(".tab-panel");
    if (firstPanel && firstPanel.parentNode) {
      firstPanel.parentNode.insertBefore(banner, firstPanel);
    } else if (mainApp) {
      mainApp.prepend(banner);
    }
  }

  const linkBtn = divInfo.spreadsheetUrl
    ? `<a href="${divInfo.spreadsheetUrl}" target="_blank" rel="noopener noreferrer"
          style="display:inline-flex; align-items:center; gap:6px; background:#18191D; color:#FBBF24; padding:8px 14px; border-radius:8px; text-decoration:none; font-size:0.8rem; font-weight:800; white-space:nowrap;">
         Buka Spreadsheet (Input Manual) ↗
       </a>`
    : "";

  banner.innerHTML = `
    <div>
      <strong style="display:block; font-size:0.9rem; color:#78350F; margin-bottom:2px;">
        ⚠ Mode Pemeliharaan — Divisi ${divInfo.nama}
      </strong>
      <span>Database divisi sedang dalam pemeliharaan. Silakan lakukan input manual langsung di Spreadsheet.</span>
    </div>
    ${linkBtn}
  `;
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

    // 1x panggilan API: langsung validasi PIN + ambil data divisi
    const res = await apiGet(
      { action: "init", pin, divisi: savedDiv },
      loadingLabel
    );

    AppState.user = res.user;
    AppState.initData = res.data;
    AppState.activeDivisi = res.data.divisionInfo.kode;
    sessionStorage.setItem("oee_active_div", AppState.activeDivisi);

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

    if (isManagement) {
      // MANAGEMENT langsung diarahkan ke Dashboard OEE
      if (navDashboardBtn) navDashboardBtn.click();
    } else {
      const savedTab = sessionStorage.getItem("oee_active_tab");
      if (savedTab) {
        const targetBtn = document.querySelector(`.tab-btn[data-tab="${savedTab}"]`);
        if (targetBtn && !targetBtn.classList.contains("hidden")) {
          targetBtn.click();
        }
      }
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

  // Atur visibilitas tab Input Produksi
  if (role === "MANAGEMENT") {
    navInputBtn?.classList.add("hidden");
  } else {
    navInputBtn?.classList.remove("hidden");
  }

  // Atur visibilitas tab Admin & PIN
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
  const banner = document.getElementById("maintenanceBanner");
  if (banner) banner.remove();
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
