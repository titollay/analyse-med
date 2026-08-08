/** أنواع التحاليل المعروفة — مصدر واحد للحقيقة + كتالوج قاعدة loinic */

import { isKnownInCatalog } from "./lookupRefRange.js";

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
  "urea",
  "creatinine",
  "crp",
  "cholesterol",
  "triglycerides",
  "hdl",
  "hba1c",
  "asat",
  "alat",
  "bilirubin",
  "sodium",
  "potassium",
  "chloride",
  "calcium",
  "ferritin",
  "uric_acid",
]);

function dictKey(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** تصحيح أسماء OCR التالفة قبل التحقق */
export function fuzzyCorrectTestName(name) {
  const raw = String(name || "").trim();
  const k = dictKey(raw);
  if (!k) return raw;

  if (/sai\s*sophiles|bas0ph|basophiies|basophlles|basophl|\bbasoph\b|\bbaso\b/.test(k)) {
    return "Basophiles";
  }
  if (/eosino/.test(k) && !/polynucl/.test(k)) return "Éosinophiles";
  if (/homoglosine|hemoglob/.test(k)) return "Hémoglobine";
  if (/hematocrite|hematocrit/.test(k)) return "Hématocrite";
  if (/hematies|erythrocytes/.test(k)) return "Hématies";
  if (/^leuc|^wbc$|^gb$/.test(k)) return "Leucocytes";
  if (/plaqu/.test(k)) return "PLAQUETTES";
  if (/lympho/.test(k)) return "Lymphocytes";
  if (/monocyte/.test(k)) return "Monocytes";
  if (/neutroph/.test(k) && !/polynucl/.test(k)) return "Neutrophiles";
  if (/^v[\s.]*g[\s.]*m/.test(k) || k === "vgm" || k === "mcv") return "V.G.M";
  if (/^t[\s.]*[gc][\s.]*m[\s.]*h|tgmh|tcmh|mch$/.test(k)) return "T.G.M.H";
  if (/^c[\s.]*c[\s.]*m[\s.]*h|ccmh|mchc/.test(k)) return "C.C.M.H";

  return raw;
}

export function canonicalKey(name) {
  const k = dictKey(fuzzyCorrectTestName(name));
  if (/homoglosine|hemoglobine|^hb$|hemoglobin/.test(k)) return "hemoglobin";
  if (/leucocytes|globules blancs|\bwbc\b|\bgb\b/.test(k)) return "leukocytes";
  if (/hematies|globules rouges|erythrocytes|\brbc\b/.test(k)) return "erythrocytes";
  if (/hematocrite|^hct$|hematocrit/.test(k)) return "hematocrit";
  if (/plaquettes|thrombocytes|platelets|\bplt\b/.test(k)) return "platelets";
  if (/neutroph|polynucleaires neutrophiles/.test(k)) return "neutrophils";
  if (/lympho/.test(k)) return "lymphocytes";
  if (/monocyte/.test(k)) return "monocytes";
  if (/eosino/.test(k)) return "eosinophils";
  if (/basoph|sai\s*sophiles/.test(k)) return "basophils";
  if (/v[\s.]*g[\s.]*m|vgm|\bmcv\b/.test(k)) return "vgm";
  if (/t[\s.]*[gc][\s.]*m[\s.]*h|tgmh|tcmh|\bmch\b/.test(k)) return "tgmh";
  if (/c[\s.]*c[\s.]*m[\s.]*h|ccmh|\bmchc\b/.test(k)) return "ccmh";
  if (/volume plaquettaire|vpm|mpv/.test(k)) return "mpv";
  if (/glycemie|glucose|blood sugar/.test(k)) return "glucose";
  if (/uree|urea|\bbun\b/.test(k)) return "urea";
  if (/creatinine|\bcreat\b/.test(k)) return "creatinine";
  if (/\bcrp\b|proteine c reactive/.test(k)) return "crp";
  if (/cholesterol|chol/.test(k) && !/hdl|ldl/.test(k)) return "cholesterol";
  if (/triglycerides|\btg\b/.test(k)) return "triglycerides";
  if (/\bhdl\b/.test(k)) return "hdl";
  if (/hba1c|glycated|hemoglobine glyquee/.test(k)) return "hba1c";
  if (/asat|tgo|\bast\b/.test(k)) return "asat";
  if (/alat|tgp|\balt\b/.test(k)) return "alat";
  if (/bilirubine|bilirubin/.test(k)) return "bilirubin";
  if (/sodium|\bna\+?\b/.test(k)) return "sodium";
  if (/potassium|\bk\+?\b/.test(k)) return "potassium";
  if (/chlore|chloride|\bcl-?\b/.test(k)) return "chloride";
  if (/calcium|calcemie/.test(k)) return "calcium";
  if (/ferritine|ferritin/.test(k)) return "ferritin";
  if (/acide urique|uric acid/.test(k)) return "uric_acid";
  return k;
}

/** أسماء تحاليل مقبولة */
export function isValidLabTest(name) {
  const corrected = fuzzyCorrectTestName(name);
  const raw = String(corrected || "").trim();
  if (raw.length < 3) return false;

  const key = canonicalKey(corrected);
  if (KNOWN_KEYS.has(key)) return true;

  if (!/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s\-.'%/()]{2,80}$/.test(raw)) return false;
  try {
    return isKnownInCatalog(raw);
  } catch {
    return false;
  }
}
