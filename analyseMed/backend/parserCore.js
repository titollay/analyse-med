/**
 * Segment-based extraction core for lab OCR.
 *
 * Public helpers used by parseLabLines:
 *   scanTests(text)              -> [{ index, end, name, kind }]
 *   buildSegments(text, tests)   -> [{ owner, start, end, text }]
 *   extractFromSegment(kind, seg, claimed) -> { value, unit } | null
 *   makeClaimRegistry()           -> { claim(absIndex), has(absIndex) }
 *
 * Everything is anchored to ABSOLUTE character positions in the original OCR
 * string, so line breaks are irrelevant and cross-test value leakage is
 * structurally impossible.
 */

import { TEST_PATTERNS } from "./parserPatterns.js";

// ─────────────────────────────────────────────────────────────────────────────
// 1. NUMBER / VALUE PRIMITIVES
// ─────────────────────────────────────────────────────────────────────────────

export function cleanValue(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .replace(",", ".")
    .trim();
}

const REF_SPAN_PATTERNS = [
  /[([]?\s*\d+[,.]?\d*\s*-\s*\d+[,.]?\d*\s*[)\]]?/g,
  /[<>]\s*\d+[,.]?\d*/g,
  /\b\d{1,2}\s*-\s*\d{1,2}\s*ans\b/gi,
];

/** Is `absIndex` inside any reference-range span? (must be excluded as a value) */
function indexInRefSpan(text, absIndex) {
  for (const re of REF_SPAN_PATTERNS) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      if (absIndex >= m.index && absIndex < m.index + m[0].length) return true;
    }
  }
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. SCAN TEST NAMES (exact positions, whole text)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find every occurrence of every known test name in the OCR text.
 * Returns matches sorted by position; overlapping matches are resolved by
 * keeping the one with the longest pattern source.
 */
export function scanTests(text, patterns = null) {
  const str = String(text || "");
  const hits = [];
  const testPatterns = patterns || TEST_PATTERNS;

  for (const { re, name, kind } of testPatterns) {
    const gre = new RegExp(
      re.source,
      re.flags.includes("g") ? re.flags : re.flags + "g",
    );
    gre.lastIndex = 0;
    for (const m of str.matchAll(gre)) {
      hits.push({
        index: m.index,
        end: m.index + m[0].length,
        name,
        kind,
        len: m[0].length,
      });
    }
  }

  hits.sort((a, b) => a.index - b.index || b.len - a.len);

  // Drop a shorter hit that is fully contained in a longer one at the same spot.
  const kept = [];
  for (const h of hits) {
    const overlaps = kept.some(
      (k) => h.index >= k.index && h.end <= k.end && h.len <= k.len,
    );
    if (!overlaps) kept.push(h);
  }
  return kept;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. BUILD SEGMENTS BETWEEN CONSECUTIVE TESTS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Each segment is the text that starts right AFTER a test name and ends right
 * BEFORE the next detected test name. The owning test is the name that precedes
 * the segment. Extraction is confined to [seg.start, seg.end).
 */
export function buildSegments(text, tests) {
  const segs = [];
  for (let i = 0; i < tests.length; i++) {
    const owner = tests[i];
    const start = owner.end;
    const end = i + 1 < tests.length ? tests[i + 1].index : text.length;
    segs.push({
      owner,
      start,
      end,
      text: text.slice(start, end),
    });
  }
  return segs;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. CLAIM REGISTRY — guarantees a value is never reused
// ─────────────────────────────────────────────────────────────────────────────

export function makeClaimRegistry() {
  const claimed = new Set();
  return {
    has: (absIndex) => claimed.has(absIndex),
    claim: (absIndex) => {
      if (claimed.has(absIndex)) return false;
      claimed.add(absIndex);
      return true;
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. PER-KIND SEGMENT EXTRACTORS
// ─────────────────────────────────────────────────────────────────────────────
//
// Each extractor receives:
//   seg       — { owner, start, end, text }
//   text      — the full OCR string (to compute absolute positions)
//   claim     — registry.claim(absIndex)
// It may ONLY read text inside [seg.start, seg.end). It returns
// { value, unit } or null. When it consumes a number it claims its absolute
// index so no other test can touch it.

function inSeg(seg, absIndex) {
  return absIndex >= seg.start && absIndex < seg.end;
}

function tryClaim(seg, claim, text, absIndex) {
  if (!inSeg(seg, absIndex)) return false;
  if (indexInRefSpan(text, absIndex)) return false;
  return claim.claim(absIndex);
}

function extractDiff(seg, text, claim) {
  const slice = seg.text;

  // البحث عن الرقم مع % في أي مكان في الـ segment
  let m = slice.match(/(\d+[,.]\d+|\d+)\s*%/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 0 && v <= 100 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "%" };
    }
  }

  // البحث عن أي رقم صغير (0-100) كنسبة مئوية افتراضية
  m = slice.match(/(\d+[,.]\d+|\d{1,3})\b/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 0 && v <= 100 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "%" };
    }
  }
  return null;
}

function extractPlt(seg, text, claim) {
  const slice = seg.text;
  // 197 000 /mm3  or  197000 /mm3
  let m = slice.match(/(\d{1,3}(?:\s\d{3})+|\d{5,7})\s*(?:\/\s*mm|mm)?/i);
  if (m) {
    const at = seg.start + m.index;
    const v = parseInt(cleanValue(m[1]).replace(/\s/g, ""), 10);
    if (v >= 1000 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "/mm3" };
    }
  }
  // 208 G/l
  m = slice.match(/(\d{2,4})\s*(G\s*\/\s*l|g\s*\/\s*l)/i);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 50 && v <= 2000 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "G/l" };
    }
  }
  // 208 (no unit on Siemens) -> G/l
  m = slice.match(/^(\d{2,3})\b/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseInt(m[1], 10);
    if (v >= 100 && v <= 900 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "G/l" };
    }
  }
  return null;
}

function extractHb(seg, text, claim) {
  const slice = seg.text;
  const candidates = [];
  
  // البحث عن جميع الأرقام مع الوحدات
  const unitMatches = slice.matchAll(/(\d+[,.]\d+|\d+)\s*(?:g\s*\/?\s*(?:d?l|100)|g\/100ml|g\/100m)/gi);
  for (const m of unitMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 5 && v <= 22) {
      candidates.push({ value: v, unit: "g/dl", index: m.index });
    }
  }
  
  // البحث عن أي رقم في النطاق الصحيح للهيموغلوبين
  const numMatches = slice.matchAll(/(\d+[,.]\d+|\d+)/g);
  for (const m of numMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 5 && v <= 22) {
      candidates.push({ value: v, unit: "g/dl", index: m.index });
    }
  }
  
  // اختيار الرقم الأقرب للنطاق الطبيعي (12-16 g/dl للرجال، 11-15 g/dl للنساء)
  candidates.sort((a, b) => {
    const aDist = Math.abs(a.value - 13.5);
    const bDist = Math.abs(b.value - 13.5);
    return aDist - bDist;
  });
  
  for (const candidate of candidates) {
    const at = seg.start + candidate.index;
    if (tryClaim(seg, claim, text, at)) {
      return { value: String(candidate.value), unit: candidate.unit };
    }
  }
  
  return null;
}

function extractHct(seg, text, claim) {
  const slice = seg.text;
  let m = slice.match(/(\d+[,.]\d+|\d+)\s*%/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 20 && v <= 65 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "%" };
    }
  }
  m = slice.match(/(\d+[,.]\d+)\b/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 25 && v <= 60 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "%" };
    }
  }
  m = slice.match(/(\d{2})\b/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseInt(m[1], 10);
    if (v >= 25 && v <= 60 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "%" };
    }
  }
  return null;
}

function extractWbc(seg, text, claim) {
  const slice = seg.text;
  const candidates = [];
  
  // البحث عن جميع الأرقام في الـ segment
  const allMatches = slice.matchAll(/(\d{1,3}(?:\s\d{3})+|\d{3,7})\s*(?:\/\s*mm|mm)?/gi);
  for (const m of allMatches) {
    const v = parseInt(cleanValue(m[1]).replace(/\s/g, ""), 10);
    if (v >= 1000 && v <= 20000) {
      candidates.push({ value: v, unit: "/mm3", index: m.index });
    }
  }
  
  const gMatches = slice.matchAll(/(\d+[,.]\d+|\d+)\s*G\s*\/\s*l/gi);
  for (const m of gMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 1 && v <= 50) {
      candidates.push({ value: v, unit: "G/l", index: m.index });
    }
  }
  
  // البحث عن أي رقم في النطاق الصحيح
  const numMatches = slice.matchAll(/(\d+[,.]\d+|\d{3,5})\b/g);
  for (const m of numMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 1000 && v <= 20000) {
      candidates.push({ value: v, unit: "/mm3", index: m.index });
    } else if (v >= 1 && v <= 50) {
      candidates.push({ value: v, unit: "G/l", index: m.index });
    }
  }
  
  // اختيار الرقم الأقرب للنطاق الطبيعي (4000-10000 /mm3 أو 4-10 G/l)
  candidates.sort((a, b) => {
    const aNorm = a.unit === "/mm3" ? a.value / 1000 : a.value;
    const bNorm = b.unit === "/mm3" ? b.value / 1000 : b.value;
    const aDist = Math.abs(aNorm - 7); // 7 هو منتصف النطاق الطبيعي
    const bDist = Math.abs(bNorm - 7);
    return aDist - bDist;
  });
  
  for (const candidate of candidates) {
    const at = seg.start + candidate.index;
    if (tryClaim(seg, claim, text, at)) {
      return { value: String(candidate.value), unit: candidate.unit };
    }
  }
  
  return null;
}

function extractRbc(seg, text, claim) {
  const slice = seg.text;
  const candidates = [];
  
  // البحث عن جميع الأرقام مع الوحدات
  const unitMatches = slice.matchAll(/(\d+[,.]\d+)\s*(M\s*\/\s*mm|T\s*\/\s*l)/gi);
  for (const m of unitMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 2 && v <= 8) {
      candidates.push({ value: v, unit: /M/i.test(m[0]) ? "M/mm3" : "T/l", index: m.index });
    }
  }
  
  // البحث عن أي رقم في النطاق الصحيح
  const numMatches = slice.matchAll(/(\d+[,.]\d+)\b/g);
  for (const m of numMatches) {
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 2 && v <= 8) {
      candidates.push({ value: v, unit: "T/l", index: m.index });
    }
  }
  
  // اختيار الرقم الأقرب للنطاق الطبيعي (4-6 M/mm3)
  candidates.sort((a, b) => {
    const aNorm = a.unit === "M/mm3" ? a.value : a.value;
    const bNorm = b.unit === "M/mm3" ? b.value : b.value;
    const aDist = Math.abs(aNorm - 5);
    const bDist = Math.abs(bNorm - 5);
    return aDist - bDist;
  });
  
  for (const candidate of candidates) {
    const at = seg.start + candidate.index;
    if (tryClaim(seg, claim, text, at)) {
      return { value: String(candidate.value), unit: candidate.unit };
    }
  }
  
  return null;
}

function extractMpv(seg, text, claim) {
  const slice = seg.text;
  let m = slice.match(/(\d+[,.]\d+|\d+)\s*(fl|µ3|u3)\b/i);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 5 && v <= 20 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "fl" };
    }
  }
  m = slice.match(/(\d+[,.]\d+)\b/);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v >= 5 && v <= 20 && tryClaim(seg, claim, text, at)) {
      return { value: String(v), unit: "fl" };
    }
  }
  return null;
}

function extractIndex(kind) {
  const unit = kind === "vgm" ? "fl" : kind === "tgmh" ? "pg" : "g/dl";
  const unitRe =
    kind === "vgm"
      ? "(?:fl|µ3|u3)"
      : kind === "tgmh"
        ? "pg"
        : "(?:g\\s*/?\\s*(?:dl|100))";
  const [lo, hi] =
    kind === "vgm" ? [60, 120] : kind === "tgmh" ? [20, 40] : [28, 38];

  return (seg, text, claim) => {
    const slice = seg.text;

    // التعديل: إضافة ^\s*[:\.\-\s]*\s* لضمان أن الرقم هو القيمة المجاورة لاسم التحليل مباشرة
    let m = slice.match(
      new RegExp(`^\\s*[:\\.\\-\\s]*\\s*(\\d+[,.]\\d+|\\d+)\\s*${unitRe}`, "i"),
    );
    if (m) {
      const at = seg.start + m.index;
      const v = parseFloat(cleanValue(m[1]));
      if (v >= lo && v <= hi && tryClaim(seg, claim, text, at)) {
        return { value: String(v), unit };
      }
    }

    m = slice.match(/^\s*[:\.\-\s]*\s*(\d+[,.]\d+|\d{2,3})\b/);
    if (m) {
      const at = seg.start + m.index;
      const v = parseFloat(cleanValue(m[1]));
      if (v >= lo && v <= hi && tryClaim(seg, claim, text, at)) {
        return { value: String(v), unit };
      }
    }
    return null;
  };
}

function extractGeneric(seg, text, claim) {
  const slice = seg.text;
  const m = slice.match(/(\d+[,.]\d+|\d+)\s*(g\s*\/\s*l|mg\s*\/\s*dl|mmol)?/i);
  if (m) {
    const at = seg.start + m.index;
    const v = parseFloat(cleanValue(m[1]));
    if (v > 0 && tryClaim(seg, claim, text, at)) {
      return {
        value: cleanValue(m[1]),
        unit: m[2] ? m[2].replace(/\s/g, "") : "g/L",
      };
    }
  }
  return null;
}

const EXTRACTORS = {
  diff: extractDiff,
  plt: extractPlt,
  hb: extractHb,
  hct: extractHct,
  wbc: extractWbc,
  rbc: extractRbc,
  mpv: extractMpv,
  vgm: extractIndex("vgm"),
  tgmh: extractIndex("tgmh"),
  ccmh: extractIndex("ccmh"),
  glucose: extractGeneric,
  generic: extractGeneric,
};

/**
 * Extract a value ONLY inside `seg` for its owning test kind.
 * Returns { value, unit } or null. Claims consumed number globally.
 */
export function extractFromSegment(seg, text, claim) {
  const fn = EXTRACTORS[seg.owner.kind] || extractGeneric;
  return fn(seg, text, claim);
}
