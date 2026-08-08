/**
 * مقارنة القيمة بالمدى المرجعي + صياغة تفسير ودية.
 * الأولوية: مدى OCR إن وُجد وكان منطقياً، وإلا قيم قاعدة donnees_analyse.
 */

import { canonicalKey, isValidLabTest } from "./labTypes.js";
import {
  cleanValue,
  compareToRange as compareToRangeCore,
  extractRefRange,
  formatRangeText,
  isPlausibleRef,
  scoreParsedEntry,
} from "./labRefRange.js";
import {
  alignValueToDbUnit,
  lookupDbRefRange,
} from "./lookupRefRange.js";

// إعادة تصدير للتوافق
export { extractRefRange, formatRangeText };

function compareToRange(value, ref) {
  const result = compareToRangeCore(value, ref);
  return {
    status: result.status,
    statusLabel: result.statusLabel,
    statusLabelFr: result.statusLabelFr,
  };
}

function compareTextNormal(value, textNormal) {
  const v = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const n = String(textNormal || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!v || !n) {
    return { status: "unknown", statusLabel: "غير محدد", statusLabelFr: "non déterminé" };
  }
  const neg = /negatif|negative|absent|nil/.test(n);
  const isNeg = /negatif|negative|absent|nil|non reactif/.test(v);
  const isPos = /positif|positive|reactif/.test(v);
  if (neg) {
    if (isNeg || v === n) {
      return { status: "normal", statusLabel: "طبيعي", statusLabelFr: "normal" };
    }
    if (isPos) {
      return { status: "high", statusLabel: "مرتفع", statusLabelFr: "élevé" };
    }
  }
  if (v === n || v.includes(n) || n.includes(v)) {
    return { status: "normal", statusLabel: "طبيعي", statusLabelFr: "normal" };
  }
  return { status: "unknown", statusLabel: "غير محدد", statusLabelFr: "non déterminé" };
}

/**
 * اختر المدى: الاعتماد فقط على قاعدة البيانات (donnees_analyse)
 * يتم تجاهل المراجع من OCR تماماً لضمان الدقة والاتساق
 */
export function resolveRefRange(entry, { sex = null, preferOcr = false, dbMatchId = null } = {}) {
  // الاعتماد على قاعدة البيانات (donnees_analyse) مع مطابقة الذكاء الاصطناعي Groq
  const dbRef = lookupDbRefRange(entry.testName, {
    unit: entry.unit,
    value: entry.value,
    sex,
    dbMatchId: dbMatchId || entry.dbMatchId || null,
  });

  if (dbRef) return { ref: dbRef, source: "db" };
  return { ref: null, source: "none" };
}

const FRIENDLY_HINTS_AR = {
  leukocytes: {
    normal:
      "كريات الدم البيضاء لديك ضمن المدى الطبيعي، وهذا مؤشر ممتاز على أن جهازك المناعي يعمل بشكل جيد ولا يوجد ما يدل على التهاب واضح.",
    low: "عدد كريات الدم البيضاء أقل من المدى الطبيعي. يُنصح بمراجعة الطبيب لمعرفة السبب.",
    high: "عدد كريات الدم البيضاء أعلى من المدى الطبيعي، ما قد يشير إلى التهاب. راجع طبيبك.",
  },
  erythrocytes: {
    normal: "عدد كريات الدم الحمراء لديك طبيعي، وهذا يعني أن نقل الأكسجين في الدم يتم بشكل جيد.",
    low: "عدد كريات الدم الحمراء أقل من الطبيعي، ما قد يكون مرتبطاً بفقر الدم. راجع طبيبك.",
    high: "عدد كريات الدم الحمراء أعلى من الطبيعي. يحتاج الأمر لتفسير طبي.",
  },
  hemoglobin: {
    normal:
      "مستوى الهيموغلوبين لديك طبيعي، وهذا مؤشر ممتاز على قدرة الدم على حمل الأكسجين.",
    low: "مستوى الهيموغلوبين منخفض، ما قد يشير إلى فقر دم. راجع طبيبك.",
    high: "مستوى الهيموغلوبين أعلى من الطبيعي. ناقش النتيجة مع الطبيب.",
  },
  hematocrit: {
    normal: "نسبة الهيماتوكريت لديك طبيعية.",
    low: "نسبة الهيماتوكريت منخفضة. قد تكون مرتبطة بفقر الدم.",
    high: "نسبة الهيماتوكريت مرتفعة. يحتاج الأمر لتقييم طبي.",
  },
  platelets: {
    normal: "عدد الصفائح الدموية لديك طبيعي، وهذا مهم لتجلط الدم بشكل سليم.",
    low: "عدد الصفائح الدموية منخفض. راجع طبيبك.",
    high: "عدد الصفائح الدموية مرتفع. يحتاج الأمر لمتابعة طبية.",
  },
  neutrophils: {
    normal: "نسبة الخلايا العدلة طبيعية.",
    low: "نسبة الخلايا العدلة منخفضة.",
    high: "نسبة الخلايا العدلة مرتفعة، غالباً مرتبطة بالتهاب أو عدوى.",
  },
  lymphocytes: {
    normal: "نسبة الخلايا اللمفاوية طبيعية.",
    low: "نسبة الخلايا اللمفاوية منخفضة.",
    high: "نسبة الخلايا اللمفاوية مرتفعة.",
  },
  monocytes: {
    normal: "نسبة الخلايا الوحيدة طبيعية.",
    low: "نسبة الخلايا الوحيدة منخفضة.",
    high: "نسبة الخلايا الوحيدة مرتفعة.",
  },
  eosinophils: {
    normal: "نسبة الحمضات طبيعية.",
    low: "نسبة الحمضات منخفضة.",
    high: "نسبة الحمضات مرتفعة.",
  },
  basophils: {
    normal: "نسبة القعدات طبيعية.",
    low: "نسبة القعدات منخفضة.",
    high: "نسبة القعدات مرتفعة.",
  },
  vgm: {
    normal: "حجم الكريات الحمراء (VGM) ضمن الطبيعي.",
    low: "VGM منخفض.",
    high: "VGM مرتفع.",
  },
  tgmh: {
    normal: "TGMH ضمن الطبيعي.",
    low: "TGMH منخفض.",
    high: "TGMH مرتفع قليلاً. راجع طبيبك.",
  },
  ccmh: {
    normal: "CCMH ضمن الطبيعي.",
    low: "CCMH منخفض.",
    high: "CCMH مرتفع.",
  },
  mpv: {
    normal: "حجم الصفائح الدموية متوسط ضمن الطبيعي.",
    low: "حجم الصفائح منخفض.",
    high: "حجم الصفائح مرتفع قليلاً. راجع طبيبك.",
  },
};

const GENERIC_HINTS_AR = {
  normal: "هذه النتيجة ضمن المدى الطبيعي، وهذا مؤشر مطمئن.",
  low: "هذه النتيجة أقل من المدى الطبيعي. راجع طبيبك.",
  high: "هذه النتيجة أعلى من المدى الطبيعي. راجع طبيبك.",
  unknown: "راجع طبيبك لتفسير هذه النتيجة.",
};

export function getFriendlyHint(testName, status) {
  const key = canonicalKey(testName);
  const hints = FRIENDLY_HINTS_AR[key];
  if (hints && hints[status]) return hints[status];
  return GENERIC_HINTS_AR[status] || GENERIC_HINTS_AR.unknown;
}

export function enrichLabResult(entry, options = {}) {
  if (!isValidLabTest(entry.testName)) return null;

  // صفائح 100–900 مع /mm3 → غالباً G/l (208 × 10³)
  let unit = entry.unit || "";
  let value = entry.value;
  const key = canonicalKey(entry.testName);
  const num = parseFloat(String(value).replace(",", "."));
  if (
    key === "platelets" &&
    Number.isFinite(num) &&
    num >= 100 &&
    num <= 900 &&
    /\/mm3/i.test(unit)
  ) {
    unit = "G/l";
  }

  const normalizedEntry = { ...entry, unit, value };

  const { ref, source } = resolveRefRange(normalizedEntry, {
    preferOcr: true,
    ...options,
  });
  let compareValue = normalizedEntry.value;
  const displayUnit = normalizedEntry.unit || "";

  if (source === "db" && ref?.dbUnit) {
    const aligned = alignValueToDbUnit(
      normalizedEntry.value,
      normalizedEntry.unit,
      ref.dbUnit,
    );
    if (Number.isFinite(aligned.value)) {
      compareValue = aligned.value;
    }
  }

  let comparison;
  if (ref?.textNormal) {
    comparison = compareTextNormal(normalizedEntry.value, ref.textNormal);
  } else {
    comparison = compareToRange(compareValue, ref);
  }

  const hint = getFriendlyHint(normalizedEntry.testName, comparison.status);
  const rangeText = ref?.raw ?? (ref ? formatRangeText(ref) : null);

  let rawScore = 0;
  try {
    rawScore = scoreParsedEntry({
      ...normalizedEntry,
      unit: displayUnit,
    });
  } catch {
    rawScore = 40;
  }
  // حد أدنى: قيمة + وحدة مستخرجة ⇒ ليست 0%
  if (normalizedEntry.value && displayUnit) rawScore = Math.max(rawScore, 45);
  else if (normalizedEntry.value) rawScore = Math.max(rawScore, 30);
  const confidence = Math.max(0, Math.min(100, Math.round(rawScore)));

  return {
    ...normalizedEntry,
    unit: displayUnit || normalizedEntry.unit,
    valueForCompare: compareValue,
    reference: rangeText || normalizedEntry.reference || "",
    refRange: rangeText,
    refMin: ref?.min ?? null,
    refMax: ref?.max ?? null,
    refUpperOnly: Boolean(ref?.upperOnly),
    refSource: source,
    refSex: ref?.sexUsed || null,
    dbParam: ref?.dbParam || null,
    dbCategory: ref?.category || null,
    dbTypeAnalyse: ref?.typeAnalyse || null,
    ocrLine: normalizedEntry.ocrLine || normalizedEntry.rawLine || null,
    ...comparison,
    interpretationHint: hint,
    confidence,
  };
}
