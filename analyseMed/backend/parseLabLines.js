/**
 * Parser لاستخراج (اسم التحليل + القيمة + الوحدة) من نص OCR.
 * التقييم ديناميكي: يعتمد على المدى المرجعي المستخرج من السطر نفسه.
 */

import { canonicalKey, isValidLabTest } from "./labTypes.js";
import {
  detectUnit,
  extractAllRefRanges,
  normalizeParsedEntry,
  pickBestRefRange,
  scoreParsedEntry,
} from "./labRefRange.js";

const UNITS =
  "%|mg\\/dL|g\\/dL|mmol\\/L|U\\/L|IU\\/L|mEq\\/L|ng\\/mL|pg\\/mL|µg\\/dL|ug\\/dL|g\\/L|G\\/l|T\\/l|fl|pg|10\\^9\\/L|10\\^12\\/L|mille\\/mm3|\\/mm3";

const LINE_PATTERNS = [
  new RegExp(
    `^\\s*(?<name>[A-Za-zÀ-ÿ\\u0600-\\u06FF][A-Za-zÀ-ÿ\\u0600-\\u06FF0-9\\s\\-.']+?)\\s*[:=]?\\s*(?<value>\\d+[,.]\\d+|\\d+)\\s*(?:(?:×|x)\\s*)?(?:10\\^?\\d+\\/L\\s*)?(?:${UNITS}\\b)?`,
    "i"
  ),
];

const KNOWN_TERM_PATTERNS = [
  { re: /\bleucocytes?\b/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bh[éeèô]maties?\b/i, name: "Hématies", kind: "rbc" },
  { re: /\bh[éeè]moglobine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[ôo]moglosine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[éeè]matocrite\b/i, name: "Hématocrite", kind: "hct" },
  { re: /\bplaquettes?\b/i, name: "PLAQUETTES", kind: "plt" },
  { re: /\bpolynucl[éeè]aires?\s+neutrophiles?\b/i, name: "Polynucléaires neutrophiles", kind: "pct" },
  { re: /\bneutrophiles?\b/i, name: "Neutrophiles", kind: "pct" },
  { re: /\blymphocytes?\b/i, name: "Lymphocytes", kind: "pct" },
  { re: /\bmonocytes?\b/i, name: "Monocytes", kind: "pct" },
  { re: /\b[ée]osinophiles?\b/i, name: "Éosinophiles", kind: "pct" },
  { re: /\bbasophiles?\b/i, name: "Basophiles", kind: "pct" },
  { re: /\bv\.?\s*g\.?\s*m\b/i, name: "V.G.M", kind: "vgm" },
  { re: /\bt\.?\s*g\.?\s*m\.?\s*h\b/i, name: "T.G.M.H", kind: "tgmh" },
  { re: /\bc\.?\s*c\.?\s*m\.?\s*h\b/i, name: "C.C.M.H", kind: "ccmh" },
  { re: /\bvolume\s+plaquettaire\b/i, name: "Volume Plaquettaire Moyen", kind: "mpv" },
  { re: /\bglucose\b/i, name: "Glucose", kind: "glucose" },
  { re: /\bglyc[éeè]mie\b/i, name: "Glycémie", kind: "glucose" },
];

function cleanName(name) {
  return String(name || "")
    .replace(/\s+/g, " ")
    .replace(/[|•·]/g, "")
    .trim()
    .slice(0, 120);
}

function cleanValue(value) {
  return String(value || "").replace(",", ".").trim();
}

function extractNumbers(line) {
  const found = [];
  const seen = new Set();

  for (const m of line.matchAll(/(\d+)[,.](\d+)/g)) {
    const val = parseFloat(`${m[1]}.${m[2]}`);
    const key = `${m.index}:${val}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({ value: val, raw: m[0], hasDecimal: true, index: m.index });
    }
  }

  for (const m of line.matchAll(/\b(\d{2,7})\b/g)) {
    const val = parseInt(m[1], 10);
    const key = `${m.index}:${val}`;
    if (seen.has(key)) continue;
    if (val >= 1900 && val <= 2100) continue;
    seen.add(key);
    found.push({ value: val, raw: m[1], hasDecimal: false, index: m.index });
  }

  return found.sort((a, b) => a.index - b.index);
}

/** استبعاد الأرقام الموجودة داخل المدى المرجعي (مثل 12-16 أو 150-400) */
function extractValueCandidates(line) {
  const refSpans = [];
  for (const m of line.matchAll(/[\(\[]?\s*\d+[,.]?\d*\s*-\s*\d+[,.]?\d*\s*[\)\]]?/g)) {
    refSpans.push({ start: m.index, end: m.index + m[0].length });
  }

  const inRefSpan = (index, length = 1) =>
    refSpans.some((s) => index >= s.start && index < s.end);

  return extractNumbers(line).filter((n) => !inRefSpan(n.index, n.raw.length));
}

function pickValueNearRef(nums, line, unitHint = "") {
  const ranges = extractAllRefRanges(line);
  if (ranges.length === 0 || nums.length === 0) return null;

  let best = null;
  let bestScore = -1;
  for (const n of nums) {
    for (const ref of ranges) {
      if (ref.upperOnly) {
        if (n.value <= ref.max * 1.5) {
          const s = 50 - Math.abs(n.value - ref.max);
          if (s > bestScore) {
            bestScore = s;
            best = n;
          }
        }
        continue;
      }
      const span = ref.max - ref.min || 1;
      if (n.value >= ref.min - span && n.value <= ref.max + span) {
        const inside = n.value >= ref.min && n.value <= ref.max ? 100 : 60;
        const s = inside - Math.abs(n.value - (ref.min + ref.max) / 2) / span;
        if (s > bestScore) {
          bestScore = s;
          best = n;
        }
      }
      // OCR قرأ 301700 بدل 301.7 — جرّب ÷1000
      if (n.value >= 10000) {
        const scaled = n.value / 1000;
        if (scaled >= ref.min - span && scaled <= ref.max + span) {
          const s = 80 - Math.abs(scaled - (ref.min + ref.max) / 2);
          if (s > bestScore) {
            bestScore = s;
            best = { ...n, value: scaled, scaled: true };
          }
        }
      }
    }
  }
  return best;
}

function pickValueForKind(kind, line, afterIndex = 0) {
  const slice = line.slice(afterIndex);
  const nums = extractValueCandidates(line)
    .filter((n) => n.index >= afterIndex)
    .map((n) => ({ ...n, index: n.index }));
  const unit = detectUnit(slice, 0);

  if (nums.length === 0) return { value: "", unit: "" };

  const refPick = pickValueNearRef(nums, line, unit);
  if (refPick) {
    return {
      value: String(refPick.value),
      unit: unit || defaultUnitForKind(kind),
    };
  }

  if (kind === "pct") {
    const pctDec = slice.match(/(\d+)[,.](\d+)\s*%/);
    if (pctDec) return { value: cleanValue(`${pctDec[1]},${pctDec[2]}`), unit: "%" };
    const pctInt = slice.match(/(\d{1,3})\s*%/);
    if (pctInt) {
      let v = parseInt(pctInt[1], 10);
      if (v >= 100) v = v / 10;
      return { value: String(v), unit: "%" };
    }
    const dec = nums.find((n) => n.hasDecimal && n.value > 0 && n.value <= 100);
    if (dec) return { value: String(dec.value), unit: "%" };
  }

  if (kind === "plt") {
    const u = detectUnit(slice, 0);
    const dec = nums.find((n) => n.hasDecimal && n.value >= 50 && n.value <= 2000);
    if (dec) return { value: String(dec.value), unit: u || "G/l" };
    const hit = nums.find((n) => n.value >= 100 && n.value <= 2000);
    if (hit) return { value: String(hit.value), unit: u || "G/l" };
    const big = nums.find((n) => n.value >= 10000 && n.value < 1000000);
    if (big) return { value: String(roundVal(big.value / 1000)), unit: u || "G/l" };
  }

  if (kind === "hb") {
    const gdl = slice.match(/(\d+)[,.](\d+)\s*g\/?dl/i);
    if (gdl) return { value: cleanValue(`${gdl[1]},${gdl[2]}`), unit: "g/dl" };
    const dec = nums.find((n) => n.hasDecimal && n.value >= 5 && n.value <= 22);
    if (dec) return { value: String(dec.value), unit: "g/dl" };
  }

  if (kind === "hct") {
    const pct = slice.match(/(\d+)[,.](\d+)\s*%/);
    if (pct) return { value: cleanValue(`${pct[1]},${pct[2]}`), unit: "%" };
    const hit = nums.find((n) => n.value >= 20 && n.value <= 65);
    if (hit) return { value: String(hit.value), unit: "%" };
  }

  if (kind === "wbc" || kind === "rbc") {
    const u = kind === "wbc" ? "G/l" : "T/l";
    const dec = nums.find((n) => n.hasDecimal && n.value > 0 && n.value < 30);
    if (dec) return { value: String(dec.value), unit: u };
    const big = nums.find((n) => !n.hasDecimal && n.value >= 1000 && n.value < 100000);
    if (big) return { value: String((big.value / 1000).toFixed(2)), unit: u };
  }

  if (kind === "tgmh" || kind === "ccmh" || kind === "mpv" || kind === "vgm") {
    const dec = nums.find((n) => n.hasDecimal && n.value > 0 && n.value < 200);
    if (dec) {
      return {
        value: String(dec.value),
        unit: kind === "mpv" || kind === "vgm" ? "fl" : kind === "tgmh" ? "pg" : "g/dl",
      };
    }
    const whole = nums.find((n) => n.value >= 5 && n.value < 200);
    if (whole) return { value: String(whole.value), unit: kind === "mpv" || kind === "vgm" ? "fl" : "" };
  }

  const dec = nums.find((n) => n.hasDecimal);
  if (dec) return { value: String(dec.value), unit: unit || "" };
  return { value: String(nums[0].value), unit: unit || "" };
}

function roundVal(n) {
  const r = Math.round(n * 1000) / 1000;
  return Number.isInteger(r) ? r : r;
}

function defaultUnitForKind(kind) {
  const map = {
    wbc: "G/l",
    rbc: "T/l",
    hb: "g/dl",
    hct: "%",
    plt: "G/l",
    pct: "%",
    vgm: "fl",
    tgmh: "pg",
    ccmh: "g/dl",
    mpv: "fl",
  };
  return map[kind] || "";
}

/** @deprecated استخدم normalizeParsedEntry من labRefRange */
export function normalizeLabValue(testName, value, unit = "", rawLine = "") {
  const entry = normalizeParsedEntry({ testName, value, unit, rawLine });
  return entry.value;
}

function withNormalizedValue(entry) {
  return normalizeParsedEntry(entry);
}

function dedupeResults(results) {
  const byKey = new Map();
  for (const r of results) {
    const key = canonicalKey(r.testName);
    const prev = byKey.get(key);
    if (!prev || scoreParsedEntry(r) > scoreParsedEntry(prev)) byKey.set(key, r);
  }
  return [...byKey.values()];
}

function parseLine(line) {
  for (const pattern of LINE_PATTERNS) {
    const match = line.match(pattern);
    if (!match?.groups?.name || !match?.groups?.value) continue;

    const name = cleanName(match.groups.name);
    const value = cleanValue(match.groups.value);
    const unit = detectUnit(line, match.index || 0);
    if (name.length >= 2 && value) {
      return withNormalizedValue({ testName: name, value, unit, rawLine: line, source: "line-pattern" });
    }
  }
  return null;
}

function scanKnownTermsInLine(line) {
  const found = [];
  for (const { re, name, kind } of KNOWN_TERM_PATTERNS) {
    const m = line.match(re);
    if (!m) continue;

    const { value, unit } = pickValueForKind(kind, line, m.index);
    if (!value) continue;

    found.push(
      withNormalizedValue({
        testName: name,
        value,
        unit,
        rawLine: line,
        source: "known-term",
      })
    );
  }
  return found;
}

function scanKnownTermsInText(ocrText) {
  const lines = String(ocrText || "").split(/\r?\n/);
  const results = [];
  for (const line of lines) {
    if (line.trim().length < 3) continue;
    results.push(...scanKnownTermsInLine(line));
  }
  return results;
}

export function parseLabLines(ocrText) {
  const lines = String(ocrText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results = [];
  for (const line of lines) {
    const parsed = parseLine(line);
    if (parsed) results.push(parsed);
  }

  const known = [
    ...scanKnownTermsInText(ocrText),
    ...scanKnownTermsInLine(String(ocrText || "").replace(/\s+/g, " ")),
  ];

  const merged = dedupeResults([...known, ...results]).filter((r) => isValidLabTest(r.testName));

  return merged.length > 0 ? merged : [];
}

// تصدير للاختبار
export { scoreParsedEntry, pickBestRefRange };
