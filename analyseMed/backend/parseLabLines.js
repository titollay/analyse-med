/**
 * parseLabLines — Validation and Normalization for Layout-Aware OCR results.
 *
 * Since OCR Service now uses OpenCV + Surya Layout Detection + Surya OCR,
 * this module no longer extracts data from raw text.
 * 
 * New responsibilities:
 *   - Validation: Verify data integrity and required fields
 *   - Normalization: Standardize values, units, and test names
 *   - Data Cleaning: Remove invalid entries and duplicates
 *   - Fuzzy Correction: Fix OCR errors in test names
 *
 * Public API:
 *   validateAndNormalize(parsedTests) -> [{ testName, value, unit, reference, confidence, ... }]
 *   normalizeLabValue(testName, value, unit) -> normalized value
 *   normalizeTestName(testName) -> corrected test name
 */

import {
  canonicalKey,
  isValidLabTest,
  fuzzyCorrectTestName,
} from "./labTypes.js";
import { normalizeParsedEntry, scoreParsedEntry } from "./labRefRange.js";
import { cleanValue, scanTests, buildSegments, extractFromSegment, makeClaimRegistry } from "./parserCore.js";
import { TEST_PATTERNS, correctTestNameText } from "./parserPatterns.js";
import { generateTestPatternsFromCatalog } from "./lookupRefRange.js";
import fs from "fs";

function logToFile(...args) {
  const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : a).join(' ') + '\n';
  fs.appendFileSync('./parseLabLines.log', message);
}

/**
 * Validate a single test entry from Layout-Aware OCR
 */
function validateTestEntry(test) {
  const errors = [];
  const warnings = [];

  // Check required fields
  if (!test.name || typeof test.name !== 'string' || test.name.trim().length === 0) {
    errors.push('Missing or invalid test name');
  }

  if (!test.value || test.value.toString().trim().length === 0) {
    errors.push('Missing or invalid value');
  }

  // Check confidence threshold
  const confidence = test.confidence || 0.0;
  if (confidence < 0.5) {
    warnings.push(`Low confidence: ${confidence.toFixed(2)}`);
  }

  // Mark as uncertain if confidence is below threshold
  const isUncertain = confidence < 0.7;

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    isUncertain
  };
}

/**
 * Normalize a test entry
 */
function normalizeTestEntry(test) {
  const testName = test.name || '';
  const value = test.value || '';
  const unit = test.unit || '';
  const reference = test.reference || '';

  // Normalize value using existing normalization logic
  const normalizedEntry = normalizeParsedEntry({
    testName,
    value,
    unit,
    rawLine: `${testName} ${value} ${unit} ${reference}`.trim()
  });

  // Fuzzy correct test name
  const correctedName = fuzzyCorrectTestName(testName);
  const finalName = correctedName && correctedName !== testName ? correctedName : testName;

  return {
    ...test,
    name: finalName,
    value: normalizedEntry.value,
    unit: normalizedEntry.unit,
    reference: reference,
    normalized: true
  };
}

/**
 * Remove duplicate test entries based on canonical key
 */
function dedupeResults(results) {
  const byKey = new Map();
  for (const r of results) {
    const key = canonicalKey(r.name);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, r);
      continue;
    }
    // Keep the entry with higher confidence
    const scoreNew = r.confidence || 0.0;
    const scorePrev = prev.confidence || 0.0;
    if (scoreNew > scorePrev) {
      byKey.set(key, r);
    }
  }
  return [...byKey.values()];
}

/**
 * Filter out invalid test entries
 */
function filterInvalidResults(results) {
  return results.filter(r => {
    const validation = validateTestEntry(r);
    return validation.valid;
  });
}

/**
 * Main function: Validate and normalize parsed tests from Layout-Aware OCR
 * 
 * @param {Array} parsedTests - Array of test entries from OCR Service
 * @returns {Array} - Validated and normalized test entries
 */
export function validateAndNormalize(parsedTests) {
  logToFile('=== validateAndNormalize called ===');
  logToFile('Input tests count:', parsedTests?.length || 0);

  if (!Array.isArray(parsedTests) || parsedTests.length === 0) {
    logToFile('ERROR: No input tests');
    return [];
  }

  // Step 1: Validate entries
  const validated = [];
  for (const test of parsedTests) {
    const validation = validateTestEntry(test);
    if (validation.valid) {
      validated.push({
        ...test,
        is_uncertain: validation.isUncertain,
        warnings: validation.warnings
      });
    } else {
      logToFile('Invalid test entry:', test.name, validation.errors);
    }
  }

  logToFile('Validated entries:', validated.length);

  // Step 2: Normalize entries
  const normalized = validated.map(test => normalizeTestEntry(test));
  logToFile('Normalized entries:', normalized.length);

  // Step 3: Filter by valid lab test names
  const filtered = normalized.filter(r => isValidLabTest(r.name));
  logToFile('Filtered entries (valid test names):', filtered.length);

  // Step 4: Remove duplicates
  const deduped = dedupeResults(filtered);
  logToFile('Deduplicated entries:', deduped.length);

  logToFile('Final results:', deduped);

  return deduped.length > 0 ? deduped : [];
}

/**
 * Normalize a lab value (backward compatibility)
 */
export function normalizeLabValue(testName, value, unit = "", rawLine = "") {
  const entry = normalizeParsedEntry({ testName, value, unit, rawLine });
  return entry.value;
}

/**
 * Normalize a test name (backward compatibility)
 */
export function normalizeTestName(testName) {
  const corrected = fuzzyCorrectTestName(testName);
  return corrected || testName;
}

/**
 * Legacy function for backward compatibility with raw OCR text
 * This is kept for fallback scenarios where Layout-Aware OCR is not available
 */
export function parseLabLines(ocrText) {
  logToFile('=== parseLabLines (legacy) called ===');
  logToFile('WARNING: Using legacy OCR text parsing. Layout-Aware OCR should be preferred.');
  
  const corrected = correctTestNameText(ocrText || "");
  if (!corrected.trim()) {
    return [];
  }

  const staticPatterns = TEST_PATTERNS;
  const dynamicPatterns = generateTestPatternsFromCatalog();
  const allPatterns = [...staticPatterns];
  const seenNames = new Set(staticPatterns.map(p => p.name.toLowerCase()));
  
  for (const pattern of dynamicPatterns) {
    const nameLower = pattern.name.toLowerCase();
    if (!seenNames.has(nameLower)) {
      seenNames.add(nameLower);
      allPatterns.push(pattern);
    }
  }

  const tests = scanTests(corrected, allPatterns);
  if (tests.length === 0) {
    return [];
  }

  const segments = buildSegments(corrected, tests);
  const claim = makeClaimRegistry();
  const raw = [];

  for (const seg of segments) {
    const extracted = extractFromSegment(seg, corrected, claim);
    if (extracted && extracted.value) {
      raw.push({
        testName: seg.owner.name,
        value: extracted.value,
        unit: extracted.unit || "",
        rawLine: seg.text.trim(),
        ocrLine: corrected.slice(seg.start, seg.end).trim(),
        source: "legacy-parser",
      });
    }
  }

  const merged = dedupeResults(raw)
    .map((r) => {
      const fixed = fuzzyCorrectTestName(r.testName);
      return fixed && fixed !== r.testName ? { ...r, testName: fixed } : r;
    })
    .filter((r) => isValidLabTest(r.testName));

  return merged.length > 0 ? merged : [];
}

export { scoreParsedEntry, normalizeParsedEntry, cleanValue };
