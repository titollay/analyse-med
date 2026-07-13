/** أنواع التحاليل المعروفة — مصدر واحد للحقيقة */

export const KNOWN_KEYS = new Set([
  "leukocytes",
  "erythrocytes",
  "hemoglobin",
  "hematocrit",
  "platelets",
  "neutrophils",
  "lymphocytes",
  "monocytes",
  "eosinophils",
  "basophils",
  "vgm",
  "tgmh",
  "ccmh",
  "mpv",
  "glucose",
]);

function dictKey(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function canonicalKey(name) {
  const k = dictKey(name);
  if (/homoglosine|hemoglobine|^hb$/.test(k)) return "hemoglobin";
  if (/leucocytes|globules blancs/.test(k)) return "leukocytes";
  if (/hematies|globules rouges/.test(k)) return "erythrocytes";
  if (/hematocrite|^hct$/.test(k)) return "hematocrit";
  if (/plaquettes|thrombocytes/.test(k)) return "platelets";
  if (/neutroph|polynucleaires neutrophiles/.test(k)) return "neutrophils";
  if (/lympho/.test(k)) return "lymphocytes";
  if (/monocyte/.test(k)) return "monocytes";
  if (/eosino/.test(k)) return "eosinophils";
  if (/basoph/.test(k)) return "basophils";
  if (/v[\s.]*g[\s.]*m|vgm/.test(k)) return "vgm";
  if (/t[\s.]*g[\s.]*m[\s.]*h|tgmh/.test(k)) return "tgmh";
  if (/c[\s.]*c[\s.]*m[\s.]*h|ccmh/.test(k)) return "ccmh";
  if (/volume plaquettaire|vpm|mpv/.test(k)) return "mpv";
  if (/glycemie|^glucose$/.test(k)) return "glucose";
  return k;
}

export function isValidLabTest(name) {
  return KNOWN_KEYS.has(canonicalKey(name));
}
