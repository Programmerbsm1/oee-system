import { CONFIG } from "./config.js";

function injectDialogStyles() {
  const existing = document.getElementById("proDialogStyles");
  if (existing) return;

  const style = document.createElement("style");
  style.id = "proDialogStyles";
  style.textContent = `
    #dialogModal.overlay {
      position: fixed !important;
      inset: 0 !important;
      background: rgba(15, 23, 42, 0.65) !important;
      backdrop-filter: blur(4px) !important;
      -webkit-backdrop-filter: blur(4px) !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      padding: 16px !important;
      z-index: 9999 !important;
      animation: dlgFadeIn 0.16s ease-out;
    }
    #dialogModal.hidden {
      display: none !important;
    }
    #dialogModal .modal-box {
      width: 100% !important;
      max-width: 440px !important;
      background: #FFFFFF !important;
      color: #0F172A !important;
      border: 1px solid #E2E8F0 !important;
      border-radius: 18px !important;
      padding: 24px !important;
      box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.35), 0 4px 16px -4px rgba(15, 23, 42, 0.12) !important;
      animation: dlgPopIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    #dialogModal .dialog-header {
      display: flex !important;
      align-items: center !important;
      gap: 14px !important;
      margin-bottom: 14px !important;
    }
    #dialogModal .dialog-icon-wrap {
      width: 44px !important;
      height: 44px !important;
      border-radius: 12px !important;
      display: flex !important;
      align-items: center !important;
      justify-content: center !important;
      flex-shrink: 0 !important;
    }
    #dialogModal #dialogTitle {
      margin: 0 !important;
      font-size: 1.12rem !important;
      font-weight: 800 !important;
      color: #0F172A !important;
      opacity: 1 !important;
      letter-spacing: -0.01em !important;
      line-height: 1.3 !important;
    }
    #dialogModal #dialogMessage {
      font-size: 0.94rem !important;
      font-weight: 500 !important;
      color: #1E293B !important;
      opacity: 1 !important;
      line-height: 1.6 !important;
      white-space: pre-line !important;
      margin-bottom: 22px !important;
      padding-left: 2px !important;
    }
    #dialogModal .dialog-actions,
    #dialogModal .modal-footer {
      display: flex !important;
      justify-content: flex-end !important;
      gap: 10px !important;
      border-top: 1px solid #E2E8F0 !important;
      padding-top: 16px !important;
    }
    #dialogModal button {
      min-height: 42px !important;
      padding: 0 20px !important;
      border-radius: 10px !important;
      font-size: 0.9rem !important;
      font-weight: 700 !important;
      cursor: pointer !important;
      opacity: 1 !important;
      transition: all 0.15s ease !important;
    }
    #dialogModal .btn-dlg-cancel {
      background: #F1F5F9 !important;
      color: #334155 !important;
      border: 1.5px solid #CBD5E1 !important;
    }
    #dialogModal .btn-dlg-cancel:hover {
      background: #E2E8F0 !important;
      color: #0F172A !important;
    }
    #dialogModal .btn-dlg-amber {
      background: #F59E0B !important;
      color: #111827 !important;
      border: none !important;
      box-shadow: 0 2px 6px rgba(245, 158, 11, 0.3) !important;
    }
    #dialogModal .btn-dlg-amber:hover {
      background: #D97706 !important;
    }
    #dialogModal .btn-dlg-danger {
      background: #DC2626 !important;
      color: #FFFFFF !important;
      border: none !important;
      box-shadow: 0 2px 6px rgba(220, 38, 38, 0.28) !important;
    }
    #dialogModal .btn-dlg-danger:hover {
      background: #B91C1C !important;
    }
    #dialogModal .btn-dlg-success {
      background: #18191D !important;
      color: #FFFFFF !important;
      border: none !important;
    }
    #dialogModal .btn-dlg-success:hover {
      background: #0F172A !important;
    }
    @keyframes dlgFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes dlgPopIn {
      from { opacity: 0; transform: scale(0.95) translateY(6px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
  `;
  document.head.appendChild(style);
}

export function showLoading(text = "Memproses data... Mohon tunggu") {
  const overlay = document.getElementById("loadingOverlay");
  const label = document.getElementById("loadingText");
  if (label) label.textContent = text;
  if (overlay) overlay.classList.remove("hidden");
}

export function hideLoading() {
  const overlay = document.getElementById("loadingOverlay");
  if (overlay) overlay.classList.add("hidden");
}

export function showDialog({
  title = "Informasi",
  message = "",
  confirmText = "OK",
  cancelText = null,
  type = "warning"
}) {
  injectDialogStyles();

  return new Promise((resolve) => {
    const modal = document.getElementById("dialogModal");
    const titleEl = document.getElementById("dialogTitle");
    const msgEl = document.getElementById("dialogMessage");
    const btnConfirm = document.getElementById("dialogConfirmBtn") || document.getElementById("dialogConfirm");
    const btnCancel = document.getElementById("dialogCancelBtn") || document.getElementById("dialogCancel");
    const iconWrap = modal ? modal.querySelector(".dialog-icon-wrap") : null;

    if (iconWrap) {
      if (type === "success") {
        iconWrap.style.background = "#DCFCE7";
        iconWrap.innerHTML = `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        `;
      } else if (type === "danger") {
        iconWrap.style.background = "#FEE2E2";
        iconWrap.innerHTML = `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
        `;
      } else {
        iconWrap.style.background = "#FEF3C7";
        iconWrap.innerHTML = `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97706" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
        `;
      }
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    btnConfirm.textContent = confirmText;

    btnConfirm.classList.remove("btn-dlg-amber", "btn-dlg-danger", "btn-dlg-success");
    if (type === "success") {
      btnConfirm.classList.add("btn-dlg-success");
    } else if (type === "danger") {
      btnConfirm.classList.add("btn-dlg-danger");
    } else {
      btnConfirm.classList.add("btn-dlg-amber");
    }

    if (cancelText) {
      btnCancel.textContent = cancelText;
      btnCancel.classList.remove("hidden");
      btnCancel.classList.add("btn-dlg-cancel");
    } else {
      btnCancel.classList.add("hidden");
    }

    modal.classList.remove("hidden");

    const cleanup = (result) => {
      modal.classList.add("hidden");
      btnConfirm.onclick = null;
      btnCancel.onclick = null;
      resolve(result);
    };

    btnConfirm.onclick = () => cleanup(true);
    btnCancel.onclick = () => cleanup(false);
  });
}

// Proteksi otomatis saat tombol Keluar / Logout diklik
function initLogoutGuard() {
  if (window.__oeeLogoutGuardAttached) return;
  window.__oeeLogoutGuardAttached = true;

  document.addEventListener(
    "click",
    async (e) => {
      const trigger = e.target.closest(
        "#btnLogout, #logoutBtn, [data-action='logout'], .btn-logout, .logout-btn, button, a"
      );
      if (!trigger) return;

      const id = (trigger.id || "").toLowerCase();
      const cls = (typeof trigger.className === "string" ? trigger.className : "").toLowerCase();
      const text = (trigger.textContent || "").trim().toLowerCase();

      const isLogoutControl =
        id.includes("logout") ||
        id.includes("keluar") ||
        cls.includes("logout") ||
        cls.includes("keluar") ||
        trigger.dataset.action === "logout" ||
        text === "keluar" ||
        text === "logout" ||
        text === "keluar sesi";

      if (!isLogoutControl) return;

      if (trigger.dataset.logoutConfirmed === "1") {
        delete trigger.dataset.logoutConfirmed;
        return;
      }

      e.preventDefault();
      e.stopImmediatePropagation();

      const confirmed = await showDialog({
        title: "Keluar dari Sesi?",
        message: "Pastikan seluruh data laporan produksi sudah disimpan.\n\nApakah Anda yakin ingin mengakhiri sesi dan kembali ke halaman login?",
        confirmText: "Ya, Keluar Sesi",
        cancelText: "Batal",
        type: "danger"
      });

      if (confirmed) {
        trigger.dataset.logoutConfirmed = "1";
        trigger.click();
      }
    },
    true
  );
}

initLogoutGuard();

async function fetchJsonSafe(url, options = {}, timeoutMs = 35000, timeoutMsg = "") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const rawText = await res.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(
        "Server sedang padat menerima banyak akses bersamaan. Mohon tunggu 5–10 detik lalu coba lagi."
      );
    }
    if (!data.success) throw new Error(data.message || "Terjadi kesalahan pada server.");
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(
        timeoutMsg || "Waktu tunggu habis. Mohon periksa koneksi internet dan coba beberapa saat lagi."
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiGet(params = {}, loadingText = "Memuat data...", options = {}) {
  const { silent = false, timeoutMs = 35000 } = options;
  if (!silent) showLoading(loadingText);
  try {
    const pin = sessionStorage.getItem("oee_pin") || params.pin || "";
    const query = new URLSearchParams({ ...params, pin }).toString();
    return await fetchJsonSafe(`${CONFIG.API_URL}?${query}`, {}, timeoutMs);
  } finally {
    if (!silent) hideLoading();
  }
}

export async function apiPost(payload = {}, loadingText = "Menyimpan data...") {
  showLoading(loadingText);
  try {
    const pin = sessionStorage.getItem("oee_pin") || payload.pin || "";
    return await fetchJsonSafe(
      CONFIG.API_URL,
      {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...payload, pin })
      },
      90000,
      "Waktu tunggu simpan habis. JANGAN langsung klik Simpan ulang — cek dulu apakah data sudah masuk agar tidak double input."
    );
  } finally {
    hideLoading();
  }
}
