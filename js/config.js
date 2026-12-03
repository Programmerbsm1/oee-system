export const CONFIG = {
  // Ganti dengan URL Web App dari Google Apps Script (Code.gs) setelah deploy
  API_URL: "https://script.google.com/macros/s/AKfycbxeEwdm8HW16rP7noCz-ldGVKIPKc-axUg8utdY8VGoPtVUtHDLEYXnFSwwLCg6htjS/exec",

  // Referensi 7 Divisi & Mesin Standar
  DIVISIONS_REF: [
    { kode: "BLACK", nama: "Black", mesin: ["SHJ75", "TE75"] },
    { kode: "WHITE", nama: "White", mesin: ["SHJ50", "SHJ72"] },
    { kode: "COLOR", nama: "Color Reguler", mesin: ["SHJ50D"] },
    { kode: "SPC", nama: "SPC", mesin: ["SHJ30D5"] },
    { kode: "ADD", nama: "Additive", mesin: ["TE65"] },
    { kode: "FC", nama: "FC", mesin: ["FC1"] },
    { kode: "GUDANG", nama: "Gudang", mesin: ["PM500A"] }
  ],

  // Urutan baku 8 Big Losses
  EIGHT_BIG_LOSSES: [
    "START UP",
    "CHANGE JIG",
    "SPEED LOSS",
    "DEFECT LOSS",
    "OTHER LOSS",
    "FAILURE",
    "SETUP LOSS",
    "MINOR STOP"
  ]
};
