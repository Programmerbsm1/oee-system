import { CONFIG } from "./config.js";

function injectDialogStyles() {
  if (document.getElementById("proDialogStyles")) return;
  const style = document.createElement("style");
  style.id = "proDialogStyles";
  style.textContent = `
    #dialogModal.overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.58);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 9999;
      animation: dlgFadeIn 0.16s ease-out;
    }
    #dialogModal.hidden {
      display: none !important;
    }
    #dialogModal .modal-box {
      width: 100%;
      max-width: 430px;
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 18px;
      padding: 24px;
      box-shadow: 0 24px 48px -12px rgba(15, 23, 42, 0.28), 0 4px 16px -4px rgba(15, 23, 42, 0.1);
      animation: dlgPopIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    #dialogModal .dialog-header {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 14px;
    }
    #dialogModal .dialog-icon-wrap {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    #dialogModal #dialogTitle {
      margin: 0;
      font-size: 1.06rem;
      font-weight: 800;
      color: #0F172A;
      letter-spacing: -0.01em;
      line-height: 1.3;
    }
    #dialogModal #dialogMessage {
      font-size: 0.9rem;
      color: #475569;
      line-height: 1.6;
      white-space: pre-line;
      margin-bottom: 22px;
      padding-left: 2px;
    }
    #dialogModal .dialog-actions,
    #dialogModal .modal-footer {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      border-top: 1px solid #F1F5F9;
      padding-top: 16px;
    }
    #dialogModal button {
      min-height: 40px;
      padding: 0 18px;
      border-radius: 10px;
      font-size: 0.88rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    #dialogModal .btn-dlg-cancel {
      background: #F8FAFC;
      color: #475569;
      border: 1.5px solid #E2E8F0;
    }
    #dialogModal .btn-dlg-cancel:hover {
      background: #F1F5F9;
      color: #0F172A;
    }
    #dialogModal .btn-dlg-amber {
      background: #F59E0B;
      color: #111827;
      border: none;
      box-shadow: 0 2px 6px rgba(245, 158, 11, 0.3);
    }
    #dialogModal .btn-dlg-amber:hover {
      background: #D97706;
    }
    #dialogModal .btn-dlg-danger {
      background: #DC2626;
      color: #FFFFFF;
      border: none;
      box-shadow: 0 2px 6px rgba(220, 38, 38, 0.28);
    }
    #dialogModal .btn-dlg-danger:hover {
      background: #B91C1C;
    }
    #dialogModal .btn-dlg-success {
      background: #18191D;
      color: #FFFFFF;
      border: none;
    }
    #dialogModal .btn-dlg-success:hover {
      background: #0F172A;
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

export async function apiGet(params = {}, loadingText = "Memuat data...") {
  showLoading(loadingText);
  try {
    const pin = sessionStorage.getItem("oee_pin") || params.pin || "";
    const query = new URLSearchParams({ ...params, pin }).toString();
    const res = await fetch(`${CONFIG.API_URL}?${query}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.message || "Terjadi kesalahan pada server.");
    return data;
  } finally {
    hideLoading();
  }
}

export async function apiPost(payload = {}, loadingText = "Menyimpan data...") {
  showLoading(loadingText);
  try {
    const pin = sessionStorage.getItem("oee_pin") || payload.pin || "";
    const res = await fetch(CONFIG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...payload, pin })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || "Gagal menyimpan data.");
    return data;
  } finally {
    hideLoading();
  }
}
