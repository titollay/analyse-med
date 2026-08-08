import io

content = r'''
/**
 * Parser to extract (test name + value + unit) from OCR text.
 *
 * Principle (per the repeated-42 diagnosis):
 *   OCR -> split into lines -> for each line -> if a known test name is found
 *   -> take the number on that SAME line -> if none, only the NEXT line -> stop.
 * We do NOT scan 10 following lines, and we do NOT grab the first random
 * number inside a big "window". Each number is consumed once (no reuse).
 */

import { canonicalKey, isValidLabTest, fuzzyCorrectTestName } from "./labTypes.js";
import {
  detectUnit,
  normalizeParsedEntry,
  scoreParsedEntry,
} from "./labRefRange.js";

const KNOWN_TERM_PATTERNS = [
  { re: /\bnum[ée]ration\s+des\s+leucocytes?\b/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bleucocytes?\b/i, name: "Leucocytes", kind: "wbc" },
  { re: /\bh[eéèô]maties?\b/i, name: "Hématies", kind: "rbc" },
  { re: /\bh[eéè]moglobine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[ôo]moglosine\b/i, name: "Hémoglobine", kind: "hb" },
  { re: /\bh[eéè]matocrite\b/i, name: "Hématocrite", kind: "hct" },
  { re: /\bplaquettes?\b/i, name: "PLAQUETTES", kind: "plt" },
  { re: /\bpolynucl[eéèê]aires?\s+neutrophiles?\b/i, name: "Polynucléaires neutrophiles", kind: "diff" },
  { re: /\bneutrophiles?\b/i, name: "Neutrophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+[eéè]osinophiles?\b/i, name: "Polynucléaires éosinophiles", kind: "diff" },
  { re: /\b[eéè]osinophiles?\b/i, name: "Éosinophiles", kind: "diff" },
  { re: /\bpolynucl[eéèê]aires?\s+basophiles?\b/i, name: "Polynucléaires basophiles", kind: "diff" },
  { re: /\bbasophiles?\b/i, name: "Basophiles", kind: "diff" },
  { re: /\blymphocytes?\b/i, name: "Lymphocytes", kind: "diff" },
  { re: /\bmonocytes?\b/i, name: "Monocytes", kind: "diff" },
  { re: /\bv\.?\s*g\.?\s*m\.?\b/i, name: "V.G.M", kind: "vgm" },
  { re: /\bt\.?\s*[gc]\.?\s*m\.?\s*h\.?\b/i, name: "T.G.M.H", kind: "tgmh" },
  { re: /\bc\.?\s*c\.?\s*m\.?\s*h\.?\b/i, name: "C.C.M.H", kind: "ccmh" },
  { re: /\bvolume\s+plaquettaire(?:\s+moyen)?\b/i, name: "Volume Plaquettaire Moyen", kind: "mpv" },
  { re: /\bv\.?\s*p\.?\s*m\b/i, name: "Volume Plaquettaire Moyen", kind: "mpv" },
  { re: /\bglucose\b/i, name: "Glucose", kind: "glucose" },
  { re: /\bglyc[éeè]mie\b/i, name: "Glycémie", kind: "glucose" },
];

const REF_SPAN_PATTERNS = [
  /[\(\[]?\s*\d+[,.]?\d*\s*-\s*\d+[,.]?\d*\s*[\)\]]?/g,
  /[<>]\s*\d+[,.]?\d*/g,
  /\b\d{1,2}\s*-\s*\d{1,2}\s*ans\b/gi,
];

function cleanValue(value) {
  return String(value || "")
    .replace(/\s+/g, "")
    .replace(",", ".")
    .trim();
}

function lineHasTestName(line) {
  return KNOWN_TERM_PATTERNS.some(({ re }) => re.test(line));
}

function extractNumbers(line) {
  const found = [];
  const seen = new Set();
  const covered = [];

  for (const m of line.matchAll(/\b(\d{1,3}(?:\s\d{3})+)\b/g)) {
    const key = `${m.index}:${m[1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    covered.push({ start: m.index, end: m.index + m[0].length });
    found.push({ value: parseInt(m[1].replace(/\s/g, ""), 10), raw: m[1], index: m.index });
  }

  for (const m of line.matchAll(/(\d+)[,.](\d+)/g)) {
    if (covered.some((c) => m.index >= c.start && m.index < c.end)) continue;
    const key = `${m.index}:${m[1]}.${m[2]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    covered.push({ start: m.index, end: m.index + m[0].length });
    found.push({ value: parseFloat(`${m[1]}.${m[2]}`), raw: m[0], index: m.index });
  }

  for (const m of line.matchAll(/\b(\d{1,7})\b/g)) {
    const val = parseInt(m[1], 10);
    const key = `${m.index}:${val}`;
    if (seen.has(key)) continue;
    if (val >= 1900 && val <= 2100) continue;
    if (covered.some((c) => m.index >= c.start && m.index < c.end)) continue;
    found.push({ value: val, raw: m[1], index: m.index });
  }

  return found.sort((a, b) => a.index - b.index);
}

function indexInRefSpan(line, index) {
  for (const re of REF_SPAN_PATTERNS) {
    re.lastIndex = 0;
    for (const m of line.matchAll(re)) {
      if (index >= m.index && index < m.index + m[0].length) return true;
    }
  }
  return false;
}

function tryClaim(localIndex, consumed, line) {
  if (consumed.has(localIndex)) return false;
  if (indexInRefSpan(line, localIndex)) return false;
  consumed.add(localIndex);
  return true;
}

function pickValueInLine(kind, line, nameEndIndex, consumed) {
  const after = line.slice(nameEndIndex);
  if (!after.trim()) return null;

  const numbers = extractNumbers(after).filter((n) => {
    const localIdx = nameEndIndex + n.index;
    if (consumed.has(localIdx)) return false;
    if (indexInRefSpan(line, localIdx)) return false;
    return true;
  });

  if (!numbers.length) return null;

  const firstLocal = nameEndIndex + numbers[0].index;
  const slice = line.slice(firstLocal);

  if (kind === "diff") {
    const pct = slice.match(/^(\d+[,.]\d+|\d+)\s*%/);
    if (pct) {
      const v = parseFloat(cleanValue(pct[1]));
      if (v > 0 && v <= 100 && tryClaim(firstLocal + pct.index, consumed, line)) {
        return { value: String(v), unit: "%" };
      }
    }
    const plain = slice.match(/^(\d+[,.]\d+|\d{1,3})\b/);
    if (plain) {
      const v = parseFloat(cleanValue(plain[1]));
      if (v > 0 && v <= 100 && tryClaim(firstLocal + plain.index, consumed, line)) {
        return { value: String(v), unit: "%" };
      }
    }
    return null;
  }

  if (kind === "plt") {
    const spaced = slice.match(/^(\d{1,3}(?:\s\d{3})+)\s*(?:\/\s*mm|mm)?/i);
    if (spaced) {
      const v = parseInt(cleanValue(spaced[1]).replace(/\s/g, ""), 10);
      if (v >= 1000 && tryClaim(firstLocal + spaced.index, consumed, line)) {
        return { value: String(v), unit: "/mm3" };
      }
    }
    const big = slice.match(/^(\d{5,7})\b/);
    if (big) {
      const v = parseInt(big[1], 10);
      if (v >= 1000 && tryClaim(firstLocal + big.index, consumed, line)) {
        return { value: String(v), unit: "/mm3" };
      }
    }
    const gl = slice.match(/^(\d{2,4})\s*(G\s*\/\s*l|g\s*\/\s*l)/i);
    if (gl) {
      const v = parseFloat(cleanValue(gl[1]));
      if (v >= 50 && v <= 2000 && tryClaim(firstLocal + gl.index, consumed, line)) {
        return { value: String(v), unit: "G/l" };
      }
    }
    const mid = slice.match(/^(\d{2,3})\b/);
    if (mid) {
      const v = parseInt(mid[1], 10);
      if (v >= 100 && v <= 900 && tryClaim(firstLocal + mid.index, consumed, line)) {
        return { value: String(v), unit: "G/l" };
      }
    }
    return null;
  }

  if (kind === "hb") {
    const gdl = slice.match(/^(\d+[,.]\d+|\d+)\s*g\s*(?:\/?\s*d?l|\/?\s*100)/i);
    if (gdl) {
      const v = parseFloat(cleanValue(gdl[1]));
      if (v >= 5 && v <= 22 && tryClaim(firstLocal + gdl.index, consumed, line)) {
        return { value: String(v), unit: "g/dl" };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+)\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (v >= 5 && v <= 22 && tryClaim(firstLocal + dec.index, consumed, line)) {
        return { value: String(v), unit: "g/dl" };
      }
    }
    return null;
  }

  if (kind === "hct") {
    const pct = slice.match(/^(\d+[,.]\d+|\d+)\s*%/);
    if (pct) {
      const v = parseFloat(cleanValue(pct[1]));
      if (v >= 20 && v <= 65 && tryClaim(firstLocal + pct.index, consumed, line)) {
        return { value: String(v), unit: "%" };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+)\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (v >= 25 && v <= 60 && tryClaim(firstLocal + dec.index, consumed, line)) {
        return { value: String(v), unit: "%" };
      }
    }
    return null;
  }

  if (kind === "wbc") {
    const spaced = slice.match(/^(\d{1,3}(?:\s\d{3})+)\s*(?:\/\s*mm|mm)?/i);
    if (spaced) {
      const v = parseInt(cleanValue(spaced[1]).replace(/\s/g, ""), 10);
      if (v >= 1000 && tryClaim(firstLocal + spaced.index, consumed, line)) {
        return { value: String(v), unit: "/mm3" };
      }
    }
    const gl = slice.match(/^(\d+[,.]\d+|\d+)\s*G\s*\/\s*l/i);
    if (gl) {
      const v = parseFloat(cleanValue(gl[1]));
      if (v >= 1 && v <= 50 && tryClaim(firstLocal + gl.index, consumed, line)) {
        return { value: String(v), unit: "G/l" };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+|\d{3,5})\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (tryClaim(firstLocal + dec.index, consumed, line)) {
        if (v >= 1000) return { value: String(v), unit: "/mm3" };
        if (v >= 1 && v <= 50) return { value: String(v), unit: "G/l" };
      }
    }
    return null;
  }

  if (kind === "rbc") {
    const mmm = slice.match(/^(\d+[,.]\d+)\s*(M\s*\/\s*mm|T\s*\/\s*l)/i);
    if (mmm) {
      const v = parseFloat(cleanValue(mmm[1]));
      if (v >= 2 && v <= 8 && tryClaim(firstLocal + mmm.index, consumed, line)) {
        return { value: String(v), unit: /M/i.test(mmm[0]) ? "M/mm3" : "T/l" };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+)\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (v >= 2 && v <= 8 && tryClaim(firstLocal + dec.index, consumed, line)) {
        return { value: String(v), unit: "T/l" };
      }
    }
    return null;
  }

  if (kind === "mpv") {
    const withUnit = slice.match(/^(\d+[,.]\d+|\d+)\s*(fl|µ3|u3)\b/i);
    if (withUnit) {
      const v = parseFloat(cleanValue(withUnit[1]));
      if (v >= 5 && v <= 20 && tryClaim(firstLocal + withUnit.index, consumed, line)) {
        return { value: String(v), unit: "fl" };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+)\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (v >= 5 && v <= 20 && tryClaim(firstLocal + dec.index, consumed, line)) {
        return { value: String(v), unit: "fl" };
      }
    }
    return null;
  }

  if (kind === "vgm" || kind === "tgmh" || kind === "ccmh") {
    const unitRe =
      kind === "vgm" ? "(?:fl|µ3|u3)" : kind === "tgmh" ? "pg" : "(?:g\\s*/?\\s*(?:dl|100))";
    const withUnit = slice.match(new RegExp(`^(\\d+[,.]\\d+|\\d+)\\s*${unitRe}`, "i"));
    const ranges = { vgm: [60, 120], tgmh: [20, 40], ccmh: [28, 38] };
    const [lo, hi] = ranges[kind];
    if (withUnit) {
      const v = parseFloat(cleanValue(withUnit[1]));
      if (v >= lo && v <= hi && tryClaim(firstLocal + withUnit.index, consumed, line)) {
        return {
          value: String(v),
          unit: kind === "vgm" ? "fl" : kind === "tgmh" ? "pg" : "g/dl",
        };
      }
    }
    const dec = slice.match(/^(\d+[,.]\d+|\d{2,3})\b/);
    if (dec) {
      const v = parseFloat(cleanValue(dec[1]));
      if (v >= lo && v <= hi && tryClaim(firstLocal + dec.index, consumed, line)) {
        return {
          value: String(v),
          unit: kind === "vgm" ? "fl" : kind === "tgmh" ? "pg" : "g/dl",
        };
      }
    }
    return null;
  }

  const near = slice.match(/^(\d+[,.]\d+|\d+)\s*(g\s*\/\s*l|mg\s*\/\s*dl|mmol)?/i);
  if (near) {
    const v = parseFloat(cleanValue(near[1]));
    if (v > 0 && tryClaim(firstLocal + near.index, consumed, line)) {
      return {
        value: cleanValue(near[1]),
        unit: near[2] ? near[2].replace(/\s/g, "") : "g/L",
      };
    }
  }

  return null;
}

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
    if (!prev) {
      byKey.set(key, r);
      continue;
    }
    const scoreNew = scoreParsedEntry(r);
    const scorePrev = scoreParsedEntry(prev);
    if (scoreNew > scorePrev) byKey.set(key, r);
    else if (scoreNew === scorePrev && r.testName.length > prev.testName.length) {
      byKey.set(key, r);
    }
  }
  return [...byKey.values()];
}

function scanKnownTermsInLine(line, consumed) {
  const found = [];
  const sorted = [...KNOWN_TERM_PATTERNS].sort(
    (a, b) => b.re.source.length - a.re.source.length,
  );
  const usedSpans = [];

  for (const { re, name, kind } of sorted) {
    const m = line.match(re);
    if (!m) continue;
    const span = { start: m.index, end: m.index + m[0].length };
    if (usedSpans.some((s) => !(span.end <= s.start || span.start >= s.end))) continue;

    const nameEnd = m.index + m[0].length;
    const picked = pickValueInLine(kind, line, nameEnd, consumed);
    if (!picked || !picked.value) continue;

    usedSpans.push(span);
    found.push(
      withNormalizedValue({
        testName: name,
        value: picked.value,
        unit: picked.unit,
        rawLine: line.trim(),
        ocrLine: line.trim(),
        source: "known-term",
      }),
    );
  }
  return found;
}

function splitOcrByKnownTerms(text) {
  const splitters = KNOWN_TERM_PATTERNS.map((p) => p.re);
  let out = String(text);
  for (const re of splitters) {
    re.lastIndex = 0;
    out = out.replace(re, (m) => `\n${m}`);
  }
  return out;
}

function scanKnownTermsInText(ocrText) {
  let text = String(ocrText || "");
  const lineCount = text.split(/\r?\n/).filter((l) => l.trim().length > 3).length;
  if (lineCount < 5 && text.length > 120) {
    text = splitOcrByKnownTerms(text);
  }

  const lines = text.split(/\r?\n/);
  const results = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().length < 3) continue;

    const consumed = new Set();
    let found = scanKnownTermsInLine(line, consumed);

    if (!found.length) {
      const next = lines[i + 1] || "";
      if (next.trim() && /\d/.test(next)) {
        const combinedNext = `${line} ${next}`.slice(0, 200);
        found = scanKnownTermsInLine(combinedNext, consumed);
      }
    }

    results.push(...found);
  }
  return results;
}

function fuzzyCorrectOcrText(text) {
  return text
    .replace(/\bsai\s*sophiles\b/gi, "Basophiles")
    .replace(/\bBas0philes\b/gi, "Basophiles")
    .replace(/\bBasophiies\b/gi, "Basophiles")
    .replace(/\bBasophlles\b/gi, "Basophiles")
    .replace(/\bHomoglosine\b/gi, "Hémoglobine")
    .replace(/\bHematocrite\b/gi, "Hématocrite")
    .replace(/\bHematies\b/gi, "Hématies");
}

export function parseLabLines(ocrText) {
  const corrected = fuzzyCorrectOcrText(String(ocrText || ""));
  const known = scanKnownTermsInText(corrected);

  const merged = dedupeResults(known)
    .map((r) => {
      const fixed = fuzzyCorrectTestName(r.testName);
      return fixed && fixed !== r.testName ? { ...r, testName: fixed } : r;
    })
    .filter((r) => isValidLabTest(r.testName));

  return merged.length > 0 ? merged : [];
}

export { scoreParsedEntry };
'''

path = r"C:\Users\Taha\Desktop\analyse-med\analyseMed\backend\parseLabLines.js"
with io.open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(content)

print("written", content.count("\n") + 1, "lines")
