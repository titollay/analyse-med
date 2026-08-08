/**
 * مطابقة التحاليل مع جداول:
 * categories → types_analyse → donnees_analyse
 * واستخدام valeur_min/max (homme/femme) كمراجع موثوقة.
 */

function dictKey(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/%+.#\-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normUnit(u) {
  return String(u || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/µ/g, "u")
    .replace(/μ/g, "u");
}

/** مرادفات شائعة: مفتاح OCR → كلمات مطابقة في القاعدة */
const ALIASES = [
  { keys: ["leucocytes", "globules blancs", "wbc", "gb", "white blood"], match: ["globules blancs", "leucocytes", "gb"] },
  { keys: ["hematies", "erythrocytes", "globules rouges", "rbc", "gr"], match: ["globules rouges", "hematies"] },
  { keys: ["hemoglobine", "hemoglobin", "hb"], match: ["hemoglobine"] },
  { keys: ["hematocrite", "hematocrit", "hct"], match: ["hematocrite"] },
  { keys: ["plaquettes", "platelets", "plt", "thrombocytes"], match: ["plaquettes"] },
  { keys: ["neutrophiles", "neutrophils", "pnn"], match: ["neutrophiles"] },
  { keys: ["lymphocytes", "lympho"], match: ["lymphocytes"] },
  { keys: ["monocytes"], match: ["monocytes"] },
  { keys: ["eosinophiles", "eosinophils"], match: ["eosinophiles"] },
  { keys: ["basophiles", "basophils"], match: ["basophiles"] },
  { keys: ["vgm", "mcv"], match: ["volume globulaire moyen", "vgm"] },
  { keys: ["tgmh", "mch"], match: ["tgmh", "teneur"] },
  { keys: ["ccmh", "mchc"], match: ["ccmh", "concentration"] },
  { keys: ["mpv", "vpm"], match: ["volume plaquettaire", "mpv", "vpm"] },
  { keys: ["glycemie", "glucose", "blood sugar", "fasting glucose"], match: ["glucose", "glycemie", "blood sugar"] },
  { keys: ["uree", "urea", "bun"], match: ["uree"] },
  { keys: ["creatinine", "creat"], match: ["creatinine"] },
  { keys: ["asat", "tgo", "ast"], match: ["asat", "tgo"] },
  { keys: ["alat", "tgp", "alt"], match: ["alat", "tgp"] },
  { keys: ["crp"], match: ["proteine c reactive", "crp"] },
  { keys: ["cholesterol", "chol"], match: ["cholesterol"] },
  { keys: ["triglycerides", "tg"], match: ["triglycerides"] },
  { keys: ["hdl"], match: ["hdl"] },
  { keys: ["hba1c", "glycated hemoglobin", "hemoglobin a1c"], match: ["hba1c", "glyquee", "glycated"] },
  { keys: ["ferritine", "ferritin"], match: ["ferritine"] },
  { keys: ["sodium", "na+"], match: ["sodium"] },
  { keys: ["potassium", "k+"], match: ["potassium"] },
  { keys: ["chlore", "cl-"], match: ["chlore"] },
  { keys: ["bilirubine"], match: ["bilirubine"] },
  { keys: ["acide urique", "uric acid"], match: ["acide urique"] },
];

let catalog = [];
let loadedAt = 0;

export function getAnalyseCatalog() {
  return catalog;
}

export function isKnownInCatalog(testName) {
  return Boolean(findBestDbMatch(testName, "", null));
}

export async function loadAnalyseCatalog(pool) {
  const [rows] = await pool.query(`
    SELECT
      d.id,
      d.nom_parametre,
      d.unite,
      d.valeur_min_homme,
      d.valeur_max_homme,
      d.valeur_min_femme,
      d.valeur_max_femme,
      d.valeur_normale_texte,
      t.id AS type_id,
      t.nom AS type_nom,
      c.id AS category_id,
      c.nom AS category_nom
    FROM donnees_analyse d
    JOIN types_analyse t ON t.id = d.type_id
    JOIN categories c ON c.id = t.category_id
  `);

  catalog = (rows || []).map((r) => ({
    id: r.id,
    nom: r.nom_parametre,
    nomKey: dictKey(r.nom_parametre),
    typeNom: r.type_nom,
    typeKey: dictKey(r.type_nom),
    categoryNom: r.category_nom,
    unit: r.unite || "",
    unitKey: normUnit(r.unite),
    minH: numOrNull(r.valeur_min_homme),
    maxH: numOrNull(r.valeur_max_homme),
    minF: numOrNull(r.valeur_min_femme),
    maxF: numOrNull(r.valeur_max_femme),
    normaleTexte: r.valeur_normale_texte || null,
  }));

  loadedAt = Date.now();
  return catalog.length;
}

function numOrNull(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function aliasBoost(queryKey, row) {
  let best = 0;
  for (const a of ALIASES) {
    const qHit = a.keys.some((k) => queryKey.includes(k) || k.includes(queryKey));
    if (!qHit) continue;
    const rHit = a.match.some(
      (m) => row.nomKey.includes(m) || row.typeKey.includes(m) || m.includes(row.nomKey),
    );
    if (rHit) best = Math.max(best, 40);
  }
  return best;
}

function nameScore(queryKey, row) {
  if (!queryKey || queryKey.length < 2) return 0;
  if (row.nomKey === queryKey) return 100;
  if (row.nomKey.includes(queryKey) || queryKey.includes(row.nomKey)) {
    const ratio =
      Math.min(queryKey.length, row.nomKey.length) /
      Math.max(queryKey.length, row.nomKey.length);
    return 70 + Math.round(ratio * 20);
  }

  const qTokens = queryKey.split(" ").filter((t) => t.length > 2);
  const rTokens = new Set(
    `${row.nomKey} ${row.typeKey}`.split(" ").filter((t) => t.length > 2),
  );
  if (!qTokens.length) return 0;
  const hits = qTokens.filter((t) => [...rTokens].some((r) => r.includes(t) || t.includes(r)));
  const overlap = hits.length / qTokens.length;
  if (overlap >= 0.5) return Math.round(40 + overlap * 30);

  return aliasBoost(queryKey, row);
}

function unitScore(queryUnit, row, value, testName = "") {
  const qu = normUnit(queryUnit);
  const rowHasHash = row.nomKey.includes("#");
  const testHasHashOrSoit = String(testName || "").includes("#") || /soit/i.test(testName);

  if (qu === "%" && rowHasHash) {
    return -50; // Penalty: percentage unit must not match # count parameter
  }
  if (qu === "%" && !rowHasHash) {
    return 35; // Boost: percentage unit matching percentage parameter
  }
  const isCountUnit = qu.includes("/mm3") || qu.includes("10^") || qu.includes("10e") || qu.includes("/ul") || qu.includes("g/l");
  if ((isCountUnit || testHasHashOrSoit) && rowHasHash) {
    return 45; // Boost: absolute count unit or 'Soit' matching # count parameter
  }
  if (isCountUnit && !rowHasHash && catalog.some((c) => c.nomKey === row.nomKey + "#")) {
    return -35; // Prefer the '#' variant when count unit is present
  }

  if (!qu && !row.unitKey) return 5;
  if (qu && row.unitKey) {
    if (qu === row.unitKey) return 45;
    // اختلاف كتابة فقط: g/dl vs g/dL already normalized
    if (qu.replace(/\//g, "") === row.unitKey.replace(/\//g, "")) return 40;
    if (qu.includes(row.unitKey) || row.unitKey.includes(qu)) return 28;
    if (sameUnitFamily(qu, row.unitKey)) return 15;
    // وحدة مختلفة بوضوح → عقوبة حتى لا تُفضَّل صفوف إنجليزية بوحدة أخرى
    return -20;
  }
  // بدون وحدة OCR: فضّل الصف الذي قيمته قريبة من المدى
  if (!qu && value != null) {
    const v = Number(String(value).replace(",", "."));
    if (!Number.isFinite(v)) return 0;
    const { min, max } = pickSexRange(row, null);
    if (min != null && max != null && v >= min * 0.5 && v <= max * 2) return 12;
    if (min != null && max != null && v >= min * 0.1 && v <= max * 10) return 4;
  }
  return 0;
}

function sameUnitFamily(a, b) {
  const families = [
    ["g/l", "mg/dl", "mmol/l"],
    ["/mm3", "g/l", "10^9/l", "10e9/l", "10^3/ul", "10e3/ul", "10^3/l", "/ul"],
    ["m/mm3", "t/l", "10^12/l"],
    ["%", "pct"],
    ["fl", "um3"],
    ["pg"],
    ["ui/l", "u/l", "iu/l"],
    ["g/dl"],
  ];
  return families.some((fam) => fam.some((x) => a.includes(x)) && fam.some((x) => b.includes(x)));
}

function pickSexRange(row, sex) {
  const s = String(sex || "").toLowerCase();
  const male = s.startsWith("h") || s.startsWith("m") || s === "homme" || s === "male";
  const female = s.startsWith("f") || s === "femme" || s === "female" || s === "woman";

  if (male && (row.minH != null || row.maxH != null)) {
    return { min: row.minH, max: row.maxH, sexUsed: "homme" };
  }
  if (female && (row.minF != null || row.maxF != null)) {
    return { min: row.minF, max: row.maxF, sexUsed: "femme" };
  }

  // جنس غير معروف: متوسط الحدود إن اختلفت، وإلا نفس القيم
  const mins = [row.minH, row.minF].filter((x) => x != null);
  const maxs = [row.maxH, row.maxF].filter((x) => x != null);
  if (!mins.length && !maxs.length) return { min: null, max: null, sexUsed: null };

  const min = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : null;
  const max = maxs.length ? maxs.reduce((a, b) => a + b, 0) / maxs.length : null;
  return {
    min: min != null ? Math.round(min * 100) / 100 : null,
    max: max != null ? Math.round(max * 100) / 100 : null,
    sexUsed: "average",
  };
}

/**
 * حوّل القيمة إلى وحدة صف القاعدة إن أمكن (للمقارنة الصحيحة).
 * مثال: Leucocytes 11.8 G/l ↔ قاعدة 4000–11000 /mm3
 */
export function alignValueToDbUnit(value, fromUnit, dbUnit) {
  const v = Number(String(value).replace(",", "."));
  if (!Number.isFinite(v)) return { value: NaN, converted: false };

  const from = normUnit(fromUnit);
  const to = normUnit(dbUnit);

  if (!from || !to || from === to) return { value: v, converted: false };

  // WBC / platelets counts
  if (
    (from.includes("g/l") || from.includes("10^9") || from.includes("10e9")) &&
    (to.includes("/mm3") || to.includes("/ul"))
  ) {
    return { value: v * 1000, converted: true };
  }
  if (
    (from.includes("/mm3") || from.includes("/ul")) &&
    (to.includes("g/l") || to.includes("10^9"))
  ) {
    return { value: v / 1000, converted: true };
  }

  // Glucose g/L ↔ mg/dL
  if (from.includes("g/l") && to.includes("mg/dl")) return { value: v * 100, converted: true };
  if (from.includes("mg/dl") && to.includes("g/l")) return { value: v / 100, converted: true };

  // Hemoglobin g/L ↔ g/dL
  if (from === "g/l" && to.includes("g/dl")) return { value: v / 10, converted: true };
  if (from.includes("g/dl") && to === "g/l") return { value: v * 10, converted: true };

  // Cholesterol g/L ↔ mg/dL
  if (from.includes("g/l") && to.includes("mg/dl") && v < 20) {
    return { value: v * 100, converted: true };
  }

  return { value: v, converted: false };
}

export function findBestDbMatch(testName, unit = "", value = null) {
  if (!catalog.length) return null;
  const q = dictKey(testName);
  if (q.length < 2) return null;

  let best = null;
  let bestScore = 0;

  for (const row of catalog) {
    const ns = nameScore(q, row);
    if (ns < 35) continue;
    const us = unitScore(unit, row, value, testName);
    const score = ns + us;
    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }

  if (!best || bestScore < 40) return null;
  return { row: best, score: bestScore };
}

/**
 * استخدام Groq AI لمطابقة التحاليل المستخرجة مع جدول donnees_analyse في قاعدة البيانات loinic
 */
export async function groqMatchWithDbCatalog(parsedLines, catalog, groqChat) {
  if (!parsedLines || parsedLines.length === 0 || !catalog || catalog.length === 0 || !groqChat) {
    return {};
  }

  const catalogSummary = catalog.map((c) => ({
    id: c.id,
    name: c.nom,
    unit: c.unit,
    category: c.categoryNom,
    type: c.typeNom,
  }));

  const userPrompt = `You are a medical database matching AI.
Match each extracted lab test name below to its corresponding parameter in the database catalog (from table donnees_analyse in database loinic).

EXTRACTED OCR TESTS:
${JSON.stringify(parsedLines.map((t) => ({ testName: t.testName, value: t.value, unit: t.unit })), null, 2)}

DATABASE PARAMETERS (donnees_analyse):
${JSON.stringify(catalogSummary.slice(0, 250), null, 2)}

CRITICAL RULES FOR DIFFERENTIAL COUNTS (# vs %):
1. Parameters ending with '#' or containing '(#)' in donnees_analyse (e.g. "POLYNUCLEAIRENEUTROPHILE#", "Polynucléaires Basophiles (#)", "Polynucléaires Éosinophiles (#)") represent ABSOLUTE COUNTS (units: 10^3/µL, /mm3, 10^9/L, G/L).
2. Parameters WITHOUT '#' (e.g. "POLYNUCLEAIRENEUTROPHILE", "Polynucléaires Basophiles", "Polynucléaires Éosinophiles") represent PERCENTAGES (unit: %).
3. "Soit:" Lines: In medical lab reports, "Soit: 3240 /mm3" specifies the absolute count (#) equivalent of the preceding percentage test. Always match "Soit" lines or tests with absolute count units to the '#' parameter in the catalog!
4. Match test entries with unit '%' to the non-'#' database parameter.
5. Match test entries with count units (10^3/µL, /mm3, /µL, G/L) or preceded by "Soit" to the '#' database parameter.
6. Match medical synonyms, abbreviations, French/English variations (e.g. "Hématies" -> "Globules Rouges / Erythrocytes", "WBC" -> "Leucocytes", "VGM" -> "Volume Globulaire Moyen", "Hb" -> "Hémoglobine", "PLT" -> "Plaquettes").

Return ONLY a valid JSON object mapping each testName to database parameter ID:
Example:
{
  "Polynucléaires Neutrophiles": 15,
  "Soit: 3240 /mm3": 16
}`;

  try {
    const responseText = await groqChat({
      system: "You match extracted medical tests to database parameter IDs in valid JSON format.",
      user: userPrompt,
    });

    const start = responseText.indexOf("{");
    const end = responseText.lastIndexOf("}");
    if (start !== -1 && end !== -1) {
      const mapping = JSON.parse(responseText.slice(start, end + 1));
      return mapping || {};
    }
  } catch (err) {
    console.warn("Groq DB catalog matching warning:", err?.message || err);
  }

  return {};
}

/**
 * يعيد مدى مرجعي من القاعدة جاهز لـ compareToRange
 */
export function lookupDbRefRange(testName, { unit = "", value = null, sex = null, dbMatchId = null } = {}) {
  let found = null;
  if (dbMatchId != null) {
    const row = catalog.find((r) => r.id === Number(dbMatchId));
    if (row) found = { row, score: 95 };
  }

  if (!found) {
    found = findBestDbMatch(testName, unit, value);
  }
  if (!found) return null;

  const { row, score } = found;
  const { min, max, sexUsed } = pickSexRange(row, sex);

  // نصي فقط (Négatif / Normal)
  if ((min == null && max == null) && row.normaleTexte) {
    return {
      min: null,
      max: null,
      raw: row.normaleTexte,
      textNormal: row.normaleTexte,
      upperOnly: false,
      source: "db",
      score,
      sexUsed,
      dbParam: row.nom,
      dbUnit: row.unit,
      category: row.categoryNom,
      typeAnalyse: row.typeNom,
      dbId: row.id,
    };
  }

  if (min == null && max == null) return null;

  // إذا المدى يبدأ من 0 غالباً upper-bound clinically (CRP, ASAT…)
  const upperOnly = min === 0 && max != null && max > 0;

  return {
    min: upperOnly ? null : min,
    max,
    raw: upperOnly ? `< ${max}` : `${min} - ${max}`,
    upperOnly,
    source: "db",
    score,
    sexUsed,
    dbParam: row.nom,
    dbUnit: row.unit,
    category: row.categoryNom,
    typeAnalyse: row.typeNom,
    dbId: row.id,
  };
}

export function catalogStats() {
  return { count: catalog.length, loadedAt };
}

/**
 * توليد أنماط Regex من أسماء التحاليل في قاعدة البيانات
 * لاستخدامها في parserPatterns.js
 */
export function generateTestPatternsFromCatalog() {
  const patterns = [];
  const seenNames = new Set();

  for (const item of catalog) {
    const name = item.nom;
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);

    // تحويل الاسم إلى Regex pattern
    // مثال: "Hémoglobine" -> /\bh[eéè]moglobine\b/i
    const regexPattern = nameToRegex(name);
    if (regexPattern) {
      patterns.push({
        re: regexPattern,
        name: name,
        kind: inferKind(name, item.unit),
      });
    }
  }

  return patterns;
}

/**
 * تحويل اسم تحليل إلى Regex pattern
 */
function nameToRegex(name) {
  if (!name || name.length < 3) return null;

  // إزالة الحروف الخاصة وإضافة word boundaries
  const escaped = name
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');

  // التعامل مع الحروف المتشابهة (é/è/ê)
  const withVariants = escaped
    .replace(/e/g, '[eéèê]')
    .replace(/a/g, '[aàâ]')
    .replace(/o/g, '[oôö]')
    .replace(/i/g, '[iîï]')
    .replace(/u/g, '[uûü]')
    .replace(/c/g, '[cç]');

  try {
    return new RegExp(`\\b${withVariants}\\b`, 'i');
  } catch {
    return null;
  }
}

/**
 * استنتاج نوع التحليل (kind) بناءً على الاسم والوحدة
 */
function inferKind(name, unit) {
  const n = name.toLowerCase();
  const u = (unit || '').toLowerCase();

  // Differential counts
  if (/neutroph|lympho|monocyte|eosino|basoph/.test(n)) return 'diff';
  
  // White cells
  if (/leucoc|globul.*blanc|wbc|gb/.test(n)) return 'wbc';
  
  // Red cells
  if (/hemati|globul.*rouge|rbc|gr/.test(n)) return 'rbc';
  
  // Hemoglobin
  if (/hemoglob|hb/.test(n)) return 'hb';
  
  // Hematocrit
  if (/hematocrit|hct/.test(n)) return 'hct';
  
  // Platelets
  if (/plaquet|thromboc|plt/.test(n)) return 'plt';
  
  // Red cell indices
  if (/vgm|mcv/.test(n)) return 'vgm';
  if (/tgmh|tcmh|mch/.test(n)) return 'tgmh';
  if (/ccmh|mchc/.test(n)) return 'ccmh';
  if (/mpv|vpm/.test(n)) return 'mpv';
  
  // Glucose
  if (/glucose|glycem|blood sugar/.test(n)) return 'glucose';
  
  // Generic based on unit
  if (u.includes('%')) return 'diff';
  if (u.includes('/mm3') || u.includes('g/l')) return 'wbc';
  if (u.includes('g/dl')) return 'hb';
  if (u.includes('fl')) return 'vgm';
  
  return 'generic';
}
