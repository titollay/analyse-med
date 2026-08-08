/**
 * Known laboratory test names + their "kind".
 *
 * Each entry carries:
 *   re    — regex that matches the name inside OCR text
 *   name  — canonical display name
 *   kind  — extraction-strategy key used by the segment extractors
 *
 * Overlap resolution (e.g. "polynucleaires neutrophiles" vs "neutrophiles") is
 * handled in scanTests by preferring the longest match. ABX Pentra and Siemens
 * French CBC layouts are covered.
 */

export const TEST_PATTERNS = [
  // --- White cells / counts ---
  { re: /\bnum[ée]ration\s+des\s+leucocytes?\b/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bleucocytes?\.+/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bleucocytes?\b/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bh[eéèô]maties?\.+/i, name: "Hématies", kind: "rbc" },
  { re: /\bh[eéèô]maties?\b/i, name: "Hématies", kind: "rbc" },
  { re: /\bh[eéè]moglobine\.+/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[eéè]moglobine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[ôo]moglosine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[eéè]matocrite\.+/i, name: "Hématocrite", kind: "hct" },
  { re: /\bh[eéè]matocrite\b/i, name: "Hématocrite", kind: "hct" },
  { re: /\bplaquettes?\.+/i, name: "PLAQUETTES", kind: "plt" },
  { re: /\bplaquettes?\b/i, name: "PLAQUETTES", kind: "plt" },

  // --- Differential (percentage + absolute) ---
  { re: /\bpoly\.?\s*neutrophiles?\.+/i, name: "Polynucléaires neutrophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+neutrophiles?\.+/i, name: "Polynucléaires neutrophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+neutrophiles?\b/i, name: "Polynucléaires neutrophiles", kind: "diff" },
  { re: /\bneutrophiles?\.+/i, name: "Neutrophiles", kind: "diff" },
  { re: /\bneutrophiles?\b/i, name: "Neutrophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+[eéè]osinophiles?\.+/i, name: "Polynucléaires éosinophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+[eéè]osinophiles?\b/i, name: "Polynucléaires éosinophiles", kind: "diff" },
  { re: /\b[eéè]osinophiles?\.+/i, name: "Éosinophiles", kind: "diff" },
  { re: /\b[eéè]osinophiles?\b/i, name: "Éosinophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+basophiles?\.+/i, name: "Polynucléaires basophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+basophiles?\b/i, name: "Polynucléaires basophiles", kind: "diff" },
  { re: /\bbasophiles?\.+/i, name: "Basophiles", kind: "diff" },
  { re: /\bbasophiles?\b/i, name: "Basophiles", kind: "diff" },
  { re: /\blymphocytes?\.+/i, name: "Lymphocytes", kind: "diff" },
  { re: /\blymphocytes?\b/i, name: "Lymphocytes", kind: "diff" },
  { re: /\bmonocytes?\.+/i, name: "Monocytes", kind: "diff" },
  { re: /\bmonocytes?\b/i, name: "Monocytes", kind: "diff" },

  // --- Red cell indices ---
  { re: /\bv\.?\s*g\.?\s*m\.+/i, name: "V.G.M", kind: "vgm" },
  { re: /\bv\.?\s*g\.?\s*m\.?\b/i, name: "V.G.M", kind: "vgm" },
  { re: /\bt\.?\s*[gc]\.?\s*m\.?\s*h\.+/i, name: "T.G.M.H", kind: "tgmh" },
  { re: /\bt\.?\s*[gc]\.?\s*m\.?\s*h\.?\b/i, name: "T.G.M.H", kind: "tgmh" },
  { re: /\bc\.?\s*c\.?\s*m\.?\s*h\.+/i, name: "C.C.M.H", kind: "ccmh" },
  { re: /\bc\.?\s*c\.?\s*m\.?\s*h\.?\b/i, name: "C.C.M.H", kind: "ccmh" },
  { re: /\bvolume\s+plaquettaire(?:\s+moyen)?\b/i, name: "Volume Plaquettaire Moyen", kind: "mpv" },
  { re: /\bv\.?\s*p\.?\s*m\b/i, name: "Volume Plaquettaire Moyen", kind: "mpv" },

  // --- Metabolism ---
  { re: /\bglucose\b/i, name: "Glucose", kind: "glucose" },
  { re: /\bglyc[éeè]mie\b/i, name: "Glycémie", kind: "glucose" },

  // --- Sedimentation ---
  { re: /\bvitesse\s+de\s+s[éeè]dimentation\b/i, name: "Vitesse de sédimentation", kind: "generic" },
  { re: /\bvs\b/i, name: "Vitesse de sédimentation", kind: "generic" },
];

/**
 * Fuzzy OCR corrections applied to the WHOLE text before scanning, so damaged
 * names can still be detected (e.g. "Homoglosine" -> "Hémoglobine").
 */
export function correctTestNameText(text) {
  return String(text || "")
    .replace(/\bsai\s*sophiles\b/gi, "Basophiles")
    .replace(/\bBas0philes\b/gi, "Basophiles")
    .replace(/\bBasophiies\b/gi, "Basophiles")
    .replace(/\bBasophlles\b/gi, "Basophiles")
    .replace(/\bHomoglosine\b/gi, "Hémoglobine")
    .replace(/\bHematocrite\b/gi, "Hématocrite")
    .replace(/\bHematies\b/gi, "Hématies")
    .replace(/g\/100m[l]?/gi, "g/100ml")
    .replace(/g\/d!l/gi, "g/dl")
    .replace(/μ3/gi, "fl")
    .replace(/P2/gi, "pg");
}
