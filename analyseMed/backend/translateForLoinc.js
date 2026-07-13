/**
 * ترجمة أسماء التحاليل إلى الإنجليزية قبل البحث في LOINC.
 * 1) قاموس محلي سريع (فرنسي/عربي شائع)
 * 2) Groq للباقي
 */

const LOCAL_DICT = {
  leucocytes: "Leukocytes",
  leucocyte: "Leukocyte",
  "globules blancs": "Leukocytes",
  hematies: "Erythrocytes",
  hematie: "Erythrocyte",
  "globules rouges": "Erythrocytes",
  hemoglobine: "Hemoglobin",
  homoglosine: "Hemoglobin",
  hb: "Hemoglobin",
  hematocrite: "Hematocrit",
  hct: "Hematocrit",
  plaquettes: "Platelets",
  thrombocytes: "Platelets",
  "polynucleaires neutrophiles": "Neutrophils",
  neutrophiles: "Neutrophils",
  lymphocytes: "Lymphocytes",
  monocytes: "Monocytes",
  eosinophiles: "Eosinophils",
  basophiles: "Basophils",
  glycemie: "Glucose",
  glucose: "Glucose",
  creatinine: "Creatinine",
  cholesterol: "Cholesterol",
  triglycerides: "Triglycerides",
  "cholesterol total": "Cholesterol",
  urée: "Urea",
  uree: "Urea",
  "acide urique": "Uric acid",
  ferritine: "Ferritin",
  fer: "Iron",
  tsh: "TSH",
  "vitesse de sedimentation": "ESR",
  vs: "ESR",
  "كريات بيضاء": "Leukocytes",
  "كريات حمراء": "Erythrocytes",
  "هيموغلوبين": "Hemoglobin",
  "هيموجلوبين": "Hemoglobin",
  "صفائح دموية": "Platelets",
  "سكر": "Glucose",
  "سكر الدم": "Glucose",
  "كوليسترول": "Cholesterol",
  "كرياتينين": "Creatinine",
};

function stripAccents(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function dictKey(s) {
  return stripAccents(s).toLowerCase().trim();
}

function looksEnglish(s) {
  return /^[a-z0-9\s\-./%]+$/i.test(stripAccents(s));
}

function lookupLocal(name) {
  const key = dictKey(name);
  if (LOCAL_DICT[key]) return LOCAL_DICT[key];

  // مطابقة جزئية: "Leucocytes (GB)" -> leucocytes
  for (const [k, v] of Object.entries(LOCAL_DICT)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return null;
}

function parseTranslationJson(text) {
  const raw = String(text || "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1) return {};
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return {};
  }
}

/**
 * @param {string[]} names
 * @param {(args: {system?: string, user: string}) => Promise<string>} groqChat
 * @returns {Promise<Record<string, string>>}
 */
export async function translateTestNamesForLoinc(names, groqChat) {
  const unique = [...new Set(names.map((n) => String(n || "").trim()).filter(Boolean))];
  const result = {};
  const needsGroq = [];

  for (const name of unique) {
    const local = lookupLocal(name);
    if (local) {
      result[name] = local;
      continue;
    }
    if (looksEnglish(name)) {
      result[name] = name;
      continue;
    }
    needsGroq.push(name);
  }

  if (needsGroq.length > 0 && groqChat) {
    const list = needsGroq.map((n, i) => `${i + 1}. ${n}`).join("\n");
    const prompt = `Translate these medical lab test names to standard English LOINC terms.
Return ONLY valid JSON object: { "original name": "English term" }
Use short standard names (e.g. Leukocytes, Hemoglobin, Platelets, Neutrophils).
Do not add explanations.

Names:
${list}`;

    const raw = await groqChat({
      system: "You translate lab test names to English for LOINC database lookup. JSON only.",
      user: prompt,
    });

    const parsed = parseTranslationJson(raw);
    for (const name of needsGroq) {
      result[name] = parsed[name] || parsed[name.trim()] || name;
    }
  } else {
    for (const name of needsGroq) result[name] = name;
  }

  return result;
}

/**
 * @param {string} originalName
 * @param {(q: string) => Promise<object|null>} findLoincFn
 * @param {(args: {system?: string, user: string}) => Promise<string>} groqChat
 * @param {string|null} preTranslated English term if already translated (batch)
 */
export async function findLoincWithTranslation(originalName, findLoincFn, groqChat, preTranslated = null) {
  const original = String(originalName || "").trim();
  if (!original) return { match: null, originalQuery: "", searchedTerms: [] };

  let english = preTranslated;
  if (!english) {
    const translations = await translateTestNamesForLoinc([original], groqChat);
    english = translations[original] || original;
  }

  const tried = [];
  for (const term of [english, original]) {
    const q = term.trim();
    if (!q || tried.includes(q)) continue;
    tried.push(q);
    const match = await findLoincFn(q);
    if (match) {
      return {
        match,
        originalQuery: original,
        englishQuery: english !== original ? english : null,
        searchedWith: q,
        translated: q === english && english !== original,
      };
    }
  }

  return {
    match: null,
    originalQuery: original,
    englishQuery: english !== original ? english : null,
    searchedTerms: tried,
    translated: english !== original,
  };
}
