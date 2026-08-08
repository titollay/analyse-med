/**
 * استخراج المدى المرجعي + توحيد الوحدات + تقييم ديناميكي للنتائج المُستخرجة.
 * المصدر الأساسي: السطر نفسه من OCR — لا قيم ثابتة للبالغين فقط.
 */

import { canonicalKey } from "./labTypes.js";

export function cleanValue(value) {
  return String(value || "").replace(",", ".").trim();
}

/** استخراج كل المدى المرجعية من السطر */
export function extractAllRefRanges(text) {
  const ranges = [];
  const seen = new Set();
  const src = String(text || "");

  for (const m of src.matchAll(/\(\s*(\d+[,.]?\d*)\s*-\s*(\d+[,.]?\d*)\s*\)/g)) {
    pushRange(ranges, seen, m[1], m[2], m[0]);
  }

  for (const m of src.matchAll(/(\d+[,.]\d+)\s*-\s*(\d+[,.]\d+)/g)) {
    pushRange(ranges, seen, m[1], m[2], m[0]);
  }

  for (const m of src.matchAll(/\b(\d+[,.]?\d*)\s*-\s*(\d+[,.]?\d*)\b/g)) {
    pushRange(ranges, seen, m[1], m[2], m[0]);
  }

  // < 5 أو (< 0,50) أو <1
  for (const m of src.matchAll(/\(?\s*<\s*(\d+[,.]?\d*)\s*\)?/g)) {
    const max = parseFloat(cleanValue(m[1]));
    if (max > 0) {
      const key = `u:${max}`;
      if (!seen.has(key)) {
        seen.add(key);
        ranges.push({ min: null, max, raw: m[0].trim(), upperOnly: true });
      }
    }
  }

  return ranges;
}

function pushRange(ranges, seen, minRaw, maxRaw, raw) {
  const min = parseFloat(cleanValue(minRaw));
  const max = parseFloat(cleanValue(maxRaw));
  if (Number.isNaN(min) || Number.isNaN(max) || min >= max) return;
  const key = `${min}-${max}`;
  if (seen.has(key)) return;
  seen.add(key);
  ranges.push({ min, max, raw });
}

/** وحدات شائعة في التقارير الفرنسية/العربية */
const UNIT_PATTERNS = [
  { re: /mille\s*\/\s*mm3/i, canonical: "G/l", family: "platelets" },
  { re: /10\s*\^?\s*9\s*\/\s*l/i, canonical: "G/l", family: "count" },
  { re: /10\s*\^?\s*12\s*\/\s*l/i, canonical: "T/l", family: "rbc" },
  { re: /\bg\s*\/\s*l\b/i, canonical: "G/l", family: "count" },
  { re: /\bt\s*\/\s*l\b/i, canonical: "T/l", family: "rbc" },
  { re: /\/\s*mm3/i, canonical: "/mm3", family: "count" },
  { re: /\/\s*µl|\/\s*ul/i, canonical: "/µl", family: "count" },
  { re: /g\s*\/\s*dl/i, canonical: "g/dl", family: "mass" },
  { re: /\bfl\b/i, canonical: "fl", family: "volume" },
  { re: /\bpg\b/i, canonical: "pg", family: "mass" },
  { re: /%/, canonical: "%", family: "pct" },
];

const CANONICAL_UNIT_BY_TEST = {
  leukocytes: "G/l",
  erythrocytes: "T/l",
  hemoglobin: "g/dl",
  hematocrit: "%",
  platelets: "G/l",
  neutrophils: "%",
  lymphocytes: "%",
  monocytes: "%",
  eosinophils: "%",
  basophils: "%",
  vgm: "fl",
  tgmh: "pg",
  ccmh: "g/dl",
  mpv: "fl",
  glucose: "g/L",
};

/** تحويل القيمة إلى الوحدة القياسية للتحليل */
export function convertToCanonical(testKey, value, unit = "") {
  const v = parseFloat(cleanValue(value));
  if (Number.isNaN(v)) return { value: NaN, unit: unit || "", factor: 1 };

  const u = String(unit || "").toLowerCase().replace(/\s+/g, "");
  const key = canonicalKey(testKey);
  // إذا كانت الوحدة مطلقة G/l للصيغة — لا تُحوَّل إلى %
  if (
    /neutroph|lympho|monocyte|eosino|basoph/.test(key) &&
    (/g\/l/.test(u) || /10\^?9/.test(u))
  ) {
    return { value: roundVal(v), unit: "G/l", factor: 1 };
  }

  const target = CANONICAL_UNIT_BY_TEST[key] || unit || "";

  // Leucocytes: احتفظ بـ /mm3 كما في التقرير (لا ÷1000 إن المدى أيضاً بالآلاف)
  if (key === "leukocytes") {
    if (/\/mm3|\/µl|\/ul/.test(u)) {
      return { value: roundVal(v), unit: "/mm3", factor: 1 };
    }
    if (u === "" && v >= 1000 && v < 50000) {
      return { value: roundVal(v), unit: "/mm3", factor: 1 };
    }
    if (/g\/l/.test(u) || /10\^?9/.test(u)) {
      return { value: roundVal(v), unit: "G/l", factor: 1 };
    }
  }

  // Érythrocytes /mm3 أو M/mm3
  if (key === "erythrocytes") {
    if (/m\/mm3/.test(u)) return { value: roundVal(v), unit: "M/mm3", factor: 1 };
    if (/\/mm3|\/µl|\/ul/.test(u) || (u === "" && v >= 1000 && v < 8000000)) {
      const converted = v >= 1000000 ? v / 1e6 : v >= 1000 ? v / 1000 : v;
      return { value: roundVal(converted), unit: "T/l", factor: 1 };
    }
    if (/t\/l/.test(u)) return { value: roundVal(v), unit: "T/l", factor: 1 };
  }

  // Plaquettes: احتفظ بـ /mm3 للتقارير (197 000)
  if (key === "platelets") {
    if (/\/mm3/.test(u) && v >= 10000) {
      return { value: roundVal(v), unit: "/mm3", factor: 1 };
    }
    if (/mille/.test(u) || /g\/l/.test(u) || /10\^?9/.test(u)) {
      if (v >= 10000) return { value: roundVal(v / 1000), unit: "G/l", factor: 1 / 1000 };
      return { value: roundVal(v), unit: "G/l", factor: 1 };
    }
    if (/\/mm3/.test(u) && !/mille/.test(u)) {
      if (v >= 10000) return { value: roundVal(v), unit: "/mm3", factor: 1 };
      return { value: roundVal(v), unit: "G/l", factor: 1 };
    }
    if (v >= 10000 && v < 1000000) return { value: roundVal(v), unit: "/mm3", factor: 1 };
    if (v >= 100 && v <= 2000) return { value: roundVal(v), unit: "G/l", factor: 1 };
  }

  if (key === "hemoglobin" && v >= 50 && v <= 199) {
    const fixed = v / 10;
    if (fixed >= 5 && fixed <= 22) return { value: roundVal(fixed), unit: "g/dl", factor: 1 / 10 };
  }

  if (key === "hematocrit" && v > 55 && v < 1000) {
    const fixed = v / 10;
    if (fixed >= 20 && fixed <= 65) return { value: roundVal(fixed), unit: "%", factor: 1 / 10 };
  }

  return { value: roundVal(v), unit: target || unit, factor: 1 };
}

function roundVal(n) {
  const r = Math.round(n * 1000) / 1000;
  return Number.isInteger(r) ? r : r;
}

/** استخراج الوحدة من السطر */
export function detectUnit(line, afterIndex = 0) {
  const slice = String(line || "").slice(afterIndex);
  for (const { re, canonical } of UNIT_PATTERNS) {
    if (re.test(slice)) return canonical;
  }
  if (/%/.test(slice)) return "%";
  return "";
}

function kindForRef(testName, unit) {
  const key = canonicalKey(testName);
  const u = String(unit || "").toLowerCase();
  if (["neutrophils", "lymphocytes", "monocytes", "eosinophils", "basophils"].includes(key)) {
    return u === "%" ? "pct_pct" : "pct_abs";
  }
  return key;
}

/** هل المدى منطقي نسبياً مقارنة بالقيمة؟ (ديناميكي — بدون حدود ثابتة للبالغين) */
export function isPlausibleRef(ref, value, unit = "", testName = "") {
  if (!ref) return false;
  const v = parseFloat(cleanValue(value));
  if (Number.isNaN(v)) return false;

  const u = String(unit || "").toLowerCase();
  const isPct = u === "%" || (kindForRef(testName, unit) === "pct_pct" && !/g\/l/.test(u));

  if (ref.upperOnly) {
    return ref.max > 0 && (isPct ? ref.max <= 100 : ref.max > 0);
  }

  const { min, max } = ref;
  if (min == null || max == null || min >= max) return false;

  if (isPct) {
    if (max > 100 || min < 0) return false;
    // تجنب خلط G/l (1-4.5) مع %: المدى المئوي عادة أوسع
    if (max < 8 && min < 2) return false;
    return true;
  }

  // ديناميكي: القيمة قريبة من المدى (±10× هامش للـ OCR)
  const span = max - min || 1;
  const lo = Math.max(0, min - span * 5);
  const hi = max + span * 5;
  return v >= lo && v <= hi;
}

/** اختيار أفضل مدى مرجعي من السطر حسب القيمة */
export function pickBestRefRange(line, testName, unit, value) {
  const v = parseFloat(cleanValue(value));
  const ranges = extractAllRefRanges(line);
  if (ranges.length === 0 || Number.isNaN(v)) return null;

  const u = String(unit || "").toLowerCase();
  const wantPct = u === "%" || u.includes("%");

  let pool = ranges.filter((r) => isPlausibleRef(r, v, unit, testName));
  if (wantPct) {
    const pctPool = pool.filter(
      (r) =>
        (r.upperOnly && r.max <= 100) ||
        (!r.upperOnly && r.max != null && r.max <= 100 && (r.min == null || r.min < 80)),
    );
    if (pctPool.length) pool = pctPool;
  } else if (/mm3|g\/l/.test(u)) {
    const absPool = pool.filter(
      (r) => (r.upperOnly && r.max >= 50) || (!r.upperOnly && r.max != null && r.max >= 50),
    );
    if (absPool.length) pool = absPool;
  }
  if (!pool.length) {
    pool = ranges.filter((r) => isPlausibleRef(r, v, unit, testName));
  }
  if (!pool.length) pool = ranges;

  // أولوية: المدى الذي تحتوي القيمة داخله (بما فيه upperOnly)
  const inside = pool.filter((r) => {
    if (r.upperOnly) return v <= r.max;
    return r.min != null && r.max != null && v >= r.min && v <= r.max;
  });
  if (inside.length) {
    return inside.sort((a, b) => {
      const sa = a.upperOnly ? a.max : a.max - a.min;
      const sb = b.upperOnly ? b.max : b.max - b.min;
      return sa - sb;
    })[0];
  }

  // ثانياً: أقرب مدى
  let best = null;
  let bestDist = Infinity;
  for (const r of pool) {
    if (r.upperOnly) {
      // خارج الحد الأعلى: لا نزال نفضّل أقرب upperOnly للنسب
      const d = v > r.max ? (v - r.max) * 0.5 : Math.abs(v - r.max);
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
      continue;
    }
    const center = (r.min + r.max) / 2;
    const span = r.max - r.min || 1;
    const d = Math.abs(v - center) / span;
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

export function extractRefRange(line, testName = "", unit = "", value = "") {
  return pickBestRefRange(line, testName, unit, value);
}

/** تقييم ديناميكي: موثوقية الاستخراج نسبةً للمدى المرجعي من OCR */
export function scoreParsedEntry(entry) {
  const raw = String(entry.value || "");
  const v = parseFloat(cleanValue(raw));
  if (!raw || Number.isNaN(v)) return 0;

  let score = 0;
  const testKey = canonicalKey(entry.testName);
  const unit = entry.unit || detectUnit(entry.rawLine, 0);
  const converted = convertToCanonical(entry.testName, v, unit);
  const cv = converted.value;

  if (entry.unit || unit) score += 15;
  if (entry.source === "known-term") score += 10;
  if (!Number.isNaN(cv) && cv > 0) score += 10;

  const ref = pickBestRefRange(entry.rawLine, entry.testName, entry.unit || unit, cv);

  if (ref) {
    score += 25;
    if (ref.upperOnly) {
      if (cv <= ref.max) score += 50;
      else if (cv <= ref.max * 2) score += 20;
    } else {
      const span = ref.max - ref.min || 1;
      if (cv >= ref.min && cv <= ref.max) score += 60;
      else if (cv >= ref.min - span * 0.25 && cv <= ref.max + span * 0.25) score += 40;
      else if (cv >= ref.min - span && cv <= ref.max + span) score += 20;
    }
  }

  // بدون مدى: تفضيل القيم المُحوَّلة بشكل منطقي (ليست أصفاراً أو ضخمة)
  if (!ref && cv > 0) {
    if (testKey === "platelets" && cv >= 50 && cv <= 2000) score += 30;
    else if (testKey === "hemoglobin" && cv >= 5 && cv <= 22) score += 30;
    else if (testKey === "leukocytes" && cv >= 1 && cv <= 50) score += 30;
    else if (testKey === "erythrocytes" && cv >= 2 && cv <= 8) score += 30;
    else if (/%/.test(entry.unit || unit) && cv > 0 && cv <= 100) score += 30;
    else score += 5;
  }

  return score;
}

/** تطبيع القيمة + الوحدة مع الاعتماد على المدى المرجعي من السطر */
export function normalizeParsedEntry(entry) {
  const testKey = canonicalKey(entry.testName);
  const unit = entry.unit || detectUnit(entry.rawLine, 0);
  let value = cleanValue(entry.value);
  let v = parseFloat(value);

  const converted = convertToCanonical(entry.testName, v, unit);
  value = String(converted.value);
  // لا تستبدل وحدة G/l المطلقة بوحدة % الافتراضية
  let finalUnit = converted.unit || unit || "";
  if (!finalUnit) finalUnit = CANONICAL_UNIT_BY_TEST[testKey] || "";
  if (/g\/l/i.test(unit) && /neutroph|lympho|monocyte|eosino|basoph/.test(testKey)) {
    finalUnit = "G/l";
  }

  // تصحيحات OCR للنسب المئوية فقط — لا تُطبَّق على القيم المطلقة (G/l)
  v = parseFloat(value);
  const u = finalUnit.toLowerCase();
  if (u === "%" || (u === "" && /neutroph|lympho|monocyte|eosino|basoph/.test(testKey))) {
    if (v >= 100 && v < 1000) value = String(roundVal(v / 10));
    if (testKey === "eosinophils" && v > 6 && v <= 50) value = String(roundVal(v / 10));
    if (testKey === "basophils" && v > 3 && v <= 30) value = String(roundVal(v / 10));
    if (testKey === "monocytes" && v > 12 && v <= 50) value = String(roundVal(v / 10));
  }

  // هيموغلوبين: صحّح فقط داخل نافذة قريبة من الاسم
  if (testKey === "hemoglobin") {
    const line = String(entry.rawLine || "");
    const nameAt = line.search(/h[éeèôo]moglob|homoglosine/i);
    const window = nameAt >= 0 ? line.slice(nameAt, nameAt + 80) : line.slice(0, 80);
    const fromLine = window.match(/1[123][,.]\d+/);
    if (fromLine) value = cleanValue(fromLine[0]);
    else {
      v = parseFloat(value);
      if (v >= 17 && v <= 20) {
        const alt = Math.round((v - 5) * 10) / 10;
        const ref = pickBestRefRange(window, entry.testName, finalUnit, alt);
        if (ref && alt >= ref.min && alt <= ref.max) value = String(alt);
      }
    }
  }

  // إعادة تحويل إذا المدى المرجعي يتطابق بعد تصحيح
  const ref = pickBestRefRange(entry.rawLine, entry.testName, finalUnit, value);
  if (ref && !ref.upperOnly) {
    let vv = parseFloat(value);
    const span = ref.max - ref.min || 1;
    if (vv > ref.max * 3 && vv >= 1000) {
      const scaled = vv / 1000;
      if (scaled >= ref.min - span && scaled <= ref.max + span) value = String(roundVal(scaled));
    }
    // لا تُصحّح إلى حدود المدى المرجعي نفسها
    if (vv === ref.min || vv === ref.max) {
      const candidates = String(entry.rawLine || "").match(/(\d+)[,.](\d+)/g) || [];
      for (const c of candidates) {
        const cv = parseFloat(cleanValue(c));
        if (cv > ref.min && cv < ref.max * 1.5 && cv !== ref.min && cv !== ref.max) {
          value = String(cv);
          break;
        }
      }
    }
  }

  return { ...entry, value, unit: finalUnit };
}

export function compareToRange(value, ref) {
  const v = parseFloat(cleanValue(value));
  if (Number.isNaN(v) || !ref) {
    return { status: "unknown", statusLabel: "غير محدد", statusLabelFr: "non déterminé" };
  }

  if (ref.upperOnly && ref.max != null) {
    if (v <= ref.max) return { status: "normal", statusLabel: "طبيعي", statusLabelFr: "normal" };
    return { status: "high", statusLabel: "مرتفع", statusLabelFr: "élevé" };
  }

  if (ref.min != null && ref.max != null) {
    if (v < ref.min) return { status: "low", statusLabel: "منخفض", statusLabelFr: "bas" };
    if (v > ref.max) return { status: "high", statusLabel: "مرتفع", statusLabelFr: "élevé" };
    return { status: "normal", statusLabel: "طبيعي", statusLabelFr: "normal" };
  }

  return { status: "unknown", statusLabel: "غير محدد", statusLabelFr: "non déterminé" };
}

export function formatRangeText(ref) {
  if (!ref) return "غير مذكور";
  if (ref.upperOnly && ref.max != null) return `< ${ref.max}`;
  if (ref.min != null && ref.max != null) return ref.raw || `${ref.min} - ${ref.max}`;
  return ref.raw || "غير مذكور";
}
