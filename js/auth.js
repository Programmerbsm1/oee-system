import { apiGet, apiPost, showDialog } from "./api.js";
import { initForm } from "./form.js";
import { initDashboard } from "./dashboard.js";
import { initAdmin } from "./admin.js";

const SESSION_KEY = "oee_bsm_session_v1";

export const appState = {
  user: null,
  activeDivisi: "",
  initData: null
};

document.addEventListener("DOMContentLoaded", async () => {
  bindLoginEvents();
  bindNavigationEvents();
  await restoreSessionIfAvailable();
});

function bindLoginEvents() {
  const btnLogin = document.getElementById("btnLogin");
  const pinInput = document.getElementById("pinInput");
  const togglePinBtn = document.getElementById("togglePinBtn");
  const eyeIcon = document.getElementById("eyeIcon");
  const btnLogout = document.getElementById("btnLogout");

  if (togglePinBtn && pinInput && eyeIcon) {
    togglePinBtn.addEventListener("click", (e) => {
      e.preventDefault();
      const isPassword = pinInput.getAttribute("type") === "password";
      pinInput.setAttribute("type", isPassword ? "text" : "password");

      eyeIcon.innerHTML = isPassword
        ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line>`
        : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle>`;
    });
  }

  if (btnLogin) {
    btnLogin.addEventListener("click", () => handleLogin());
  }

  if (pinInput) {
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleLogin();
    });
  }

  if (btnLogout) {
    btnLogout.addEventListener("click", async () => {
      const ok = await showDialog({
        title: "Keluar Sesi",
        message: "Apakah Anda yakin ingin keluar dari sesi saat ini?",
        confirmText: "Ya, Keluar",
        cancelText: "Batal"
      });
      if (!ok) return;

      sessionStorage.removeItem(SESSION_KEY);
      appState.user = null;
      appState.initData = null;
      document.getElementById("pinInput").value = "";
      document.getElementById("mainApp").classList.add("hidden");
      document.getElementById("loginModal").classList.remove("hidden");
    });
  }
}

function updateUserProfileUI(user) {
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

async function restoreSessionIfAvailable() {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return;

  try {
    const saved = JSON.parse(raw);
    if (!saved || !saved.pin) return;
    await handleLogin(saved.pin, saved.activeDivisi, true);
  } catch (err) {
    sessionStorage.removeItem(SESSION_KEY);
  }
}

async function handleLogin(savedPin = null, savedDivisi = null, isSilentRestore = false) {
  const pinInput = document.getElementById("pinInput");
  const errorBox = document.getElementById("loginError");
  const pin = savedPin || (pinInput ? pinInput.value.trim() : "");

  if (!pin) {
    if (errorBox) {
      errorBox.textContent = "Silakan masukkan PIN terlebih dahulu.";
      errorBox.classList.remove("hidden");
    }
    return;
  }

  if (errorBox) errorBox.classList.add("hidden");

  try {
    const authRes = await apiPost(
      { action: "verify_pin", pin },
      isSilentRestore ? "Memulihkan sesi..." : "Memverifikasi PIN..."
    );

    appState.user = authRes.user;
    updateUserProfileUI(authRes.user);

    const divSelector = document.getElementById("divisionSelector");
    if (divSelector) {
      divSelector.innerHTML = authRes.user.allowedDivisi
        .map((div) => `<option value="${div}">Divisi ${div}</option>`)
        .join("");

      if (savedDivisi && authRes.user.allowedDivisi.includes(savedDivisi)) {
        divSelector.value = savedDivisi;
      }

      appState.activeDivisi = divSelector.value;
      divSelector.onchange = async () => {
        appState.activeDivisi = divSelector.value;
        saveSession(pin, appState.activeDivisi);
        await loadDivisionWorkspace(appState.activeDivisi);
      };
    }

    saveSession(pin, appState.activeDivisi);

    const navAdminBtn = document.getElementById("navAdminBtn");
    if (navAdminBtn) {
      if (authRes.user.role === "SUPER_ADMIN") {
        navAdminBtn.classList.remove("hidden");
      } else {
        navAdminBtn.classList.add("hidden");
      }
    }

    document.getElementById("loginModal").classList.add("hidden");
    document.getElementById("mainApp").classList.remove("hidden");

    await loadDivisionWorkspace(appState.activeDivisi);
  } catch (err) {
    sessionStorage.removeItem(SESSION_KEY);
    if (errorBox) {
      errorBox.textContent = err.message;
      errorBox.classList.remove("hidden");
    }
  }
}

function saveSession(pin, activeDivisi) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ pin, activeDivisi }));
}

async function loadDivisionWorkspace(divisi) {
  const initRes = await apiGet({ action: "init", divisi }, `Memuat data Divisi ${divisi}...`);
  appState.initData = initRes;

  initForm(appState);
  initDashboard(appState);

  if (appState.user.role === "SUPER_ADMIN") {
    initAdmin(appState);
  }
}

function bindNavigationEvents() {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-tab");

      tabButtons.forEach((b) => b.classList.remove("active"));
      tabPanels.forEach((p) => p.classList.add("hidden"));

      btn.classList.add("active");
      const targetPanel = document.getElementById(targetId);
      if (targetPanel) targetPanel.classList.remove("hidden");
    });
  });
}
