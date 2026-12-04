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

export function showDialog({ title = "INFORMASI", message = "", confirmText = "OK", cancelText = null }) {
  return new Promise((resolve) => {
    const modal = document.getElementById("dialogModal");
    const titleEl = document.getElementById("dialogTitle");
    const msgEl = document.getElementById("dialogMessage");
    const btnConfirm = document.getElementById("dialogConfirmBtn") || document.getElementById("dialogConfirm");
    const btnCancel = document.getElementById("dialogCancelBtn") || document.getElementById("dialogCancel");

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
