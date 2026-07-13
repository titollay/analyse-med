/**
 * مقارنة القيمة بالمدى المرجعي + صياغة تفسير ودية.
 * المدى المرجعي يُستخرج ديناميكياً من OCR — بدون افتراض نطاق بالغين فقط.
 */

import { canonicalKey, isValidLabTest } from "./labTypes.js";
import {
  cleanValue,
  compareToRange as compareToRangeCore,
  extractRefRange,
  formatRangeText,
} from "./labRefRange.js";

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

export function enrichLabResult(entry) {
  if (!isValidLabTest(entry.testName)) return null;

  const ref = extractRefRange(entry.rawLine, entry.testName, entry.unit, entry.value);
  const comparison = compareToRange(entry.value, ref);
  const hint = getFriendlyHint(entry.testName, comparison.status);

  return {
    ...entry,
    refRange: ref?.raw ?? (ref ? formatRangeText(ref) : null),
    refMin: ref?.min ?? null,
    refMax: ref?.max ?? null,
    refSource: ref ? "ocr" : "none",
    ...comparison,
    interpretationHint: hint,
  };
}
