import { CONFIG } from "./config.js";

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
  title = "INFORMASI",
  message = "",
  confirmText = "OK",
  cancelText = null,
  type = "warning"
}) {
  return new Promise((resolve) => {
    const modal = document.getElementById("dialogModal");
    const titleEl = document.getElementById("dialogTitle");
    const msgEl = document.getElementById("dialogMessage");
    const btnConfirm = document.getElementById("dialogConfirmBtn") || document.getElementById("dialogConfirm");
    const btnCancel = document.getElementById("dialogCancelBtn") || document.getElementById("dialogCancel");
    const iconWrap = modal ? modal.querySelector(".dialog-icon-wrap") : null;

    if (iconWrap) {
      if (!iconWrap.dataset.defaultHtml) {
        iconWrap.dataset.defaultHtml = iconWrap.innerHTML;
        iconWrap.dataset.defaultBg = iconWrap.style.background || "";
      }

      if (type === "success") {
        iconWrap.style.background = "#DCFCE7";
        iconWrap.innerHTML = `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#16A34A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        `;
      } else {
        iconWrap.style.background = iconWrap.dataset.defaultBg;
        iconWrap.innerHTML = iconWrap.dataset.defaultHtml;
      }
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    btnConfirm.textContent = confirmText;

    if (cancelText) {
      btnCancel.textContent = cancelText;
      btnCancel.classList.remove("hidden");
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
