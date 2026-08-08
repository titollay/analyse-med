import fetch from "node-fetch";
import { mergeDrugData } from "./mergeDrugData.js";

/**
 * Helper to call Groq AI for drug label summarization
 */
async function summarizeDrugWithGroq({ brandName, rawText, groqChat }) {
  if (!groqChat || !rawText || rawText.trim().length === 0) return null;

  const system = `Tu es un pharmacologue clinicien expert. Tu DOIS retourner UNIQUEMENT du JSON valide, sans aucun texte avant ou après.
N'invente aucune donnée. Tout doit être rédigé en français médical clair et accessible.
Format JSON requis (et SEULEMENT ce format):
{
  "indications": "...",
  "clinical_pharmacology": "...",
  "adult_dosage": "...",
  "pediatric_dosage": "...",
  "contraindications": "...",
  "warnings": "...",
  "side_effects_common": ["..."],
  "side_effects_serious": ["..."],
  "drug_interactions": "...",
  "pregnancy": "...",
  "pediatric_use": "...",
  "geriatric_use": "...",
  "storage": "..."
}`;

  const userPrompt = `Médicament : ${brandName}\nDonnées brutes :\n${rawText.substring(0, 8000)}\n\nIMPORTANT: Retourne SEULEMENT le JSON, sans "Voici les", sans introduction, sans explication.`;

  try {
    const aiResponse = await groqChat({ system, user: userPrompt, response_format: { type: "json_object" } });
    if (!aiResponse) return null;

    let jsonStr = aiResponse.trim();
    
    // Remove markdown code blocks if present
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.replace(/^```json/, "").replace(/```$/, "").trim();
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```/, "").replace(/```$/, "").trim();
    }
    
    // Remove any introductory text before JSON
    const jsonStart = jsonStr.indexOf('{');
    const jsonEnd = jsonStr.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd !== -1) {
      jsonStr = jsonStr.substring(jsonStart, jsonEnd + 1);
    }

    // Try to parse JSON
    try {
      return JSON.parse(jsonStr);
    } catch (parseError) {
      // If JSON is malformed, try to fix common issues
      console.warn(`⚠️ JSON parse error for ${brandName}, attempting repair...`);
      
      // Fix unterminated strings by adding closing quotes
      let repaired = jsonStr.replace(/"([^"]*)$/gm, '"$1"');
      
      // Fix trailing commas
      repaired = repaired.replace(/,(\s*[}\]])/g, '$1');
      
      try {
        return JSON.parse(repaired);
      } catch (repairError) {
        console.warn(`⚠️ JSON repair failed for ${brandName}:`, repairError.message);
        return null;
      }
    }
  } catch (err) {
    console.warn(`⚠️ Groq AI summarization failed for ${brandName}:`, err.message || err);
    return null;
  }
}

/**
 * Fetch openFDA Drug Label
 */
export async function fetchOpenFDA(brandName) {
  try {
    const encoded = encodeURIComponent(brandName);
    const url = `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encoded}"+openfda.substance_name:"${encoded}"&limit=1`;
    const res = await fetch(url);
    if (!res.ok) {
      const fallbackUrl = `https://api.fda.gov/drug/label.json?search=openfda.brand_name:"${encoded}"&limit=1`;
      const fallbackRes = await fetch(fallbackUrl);
      if (!fallbackRes.ok) return null;
      return await fallbackRes.json();
    }
    return await res.json();
  } catch (err) {
    console.warn(`openFDA fetch failed for ${brandName}:`, err.message);
    return null;
  }
}

/**
 * Fetch French Giygas Drug API
 * Note: API returns a direct array, not { results: [] }
 * Fields: cis, elementPharmaceutique, formePharmaceutique, voiesAdministration,
 *   statusAutorisation, etatComercialisation, dateAMM, titulaire,
 *   composition (array), generiques (array), presentation (array), conditions (array)
 */
export async function fetchFrenchAPI(brandName) {
  try {
    const encoded = encodeURIComponent(brandName);
    const searchUrl = `https://medicaments-api.giygas.dev/v1/medicaments?search=${encoded}&limit=5`;
    const searchRes = await fetch(searchUrl);
    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();

    // API returns direct array
    const results = Array.isArray(searchData)
      ? searchData
      : (searchData?.results || []);

    if (!results || results.length === 0) return null;

    // Best match: name starts with brandName (case-insensitive)
    const lowerName = brandName.toLowerCase();
    const match =
      results.find(r => (r.elementPharmaceutique || "").toLowerCase().startsWith(lowerName)) ||
      results.find(r => (r.nom || "").toLowerCase() === lowerName) ||
      results[0];

    // The search result already contains full data (composition, presentation, generiques, conditions)
    // Return it directly — no need for a secondary detail fetch
    return match;
  } catch (err) {
    console.warn(`French API fetch failed for ${brandName}:`, err.message);
    return null;
  }
}

/**
 * Search local Moroccan Database (medicaments table)
 */
export async function searchMoroccanDrugs(query, pool) {
  if (!query || query.trim().length === 0) return { primary: null, alternatives: [] };
  const term = query.trim();

  const [rows] = await pool.query(
    `SELECT * FROM medicaments 
     WHERE Nom = ? OR \`Substance Active\` = ? 
     LIMIT 1`,
    [term, term]
  );

  const primary = rows[0] || null;
  let alternatives = [];

  if (primary && primary["Substance Active"]) {
    const [altRows] = await pool.query(
      `SELECT * FROM medicaments 
       WHERE \`Substance Active\` = ? AND Nom != ? 
       LIMIT 15`,
      [primary["Substance Active"], primary.Nom]
    );
    alternatives = altRows;
  }

  return { primary, alternatives };
}

/**
 * Fast Google-style Autocomplete suggestions (< 50ms)
 */
export async function getSearchSuggestions(query, pool) {
  if (!query || query.trim().length === 0) return [];
  const term = `%${query.trim()}%`;

  const [rows] = await pool.query(
    `SELECT * FROM medicaments 
     WHERE Nom LIKE ? OR \`Substance Active\` LIKE ? 
     ORDER BY CHAR_LENGTH(Nom) ASC 
     LIMIT 10`,
    [term, term]
  );

  return rows.map(r => ({
    name: r.Nom,
    dosage: r.Dosage,
    substance: r["Substance Active"],
    presentation: r.Présentation,
    price_mad: r.PPV
  }));
}

/**
 * Main 3-Tier Cascading Drug Details with SWR & Data Merging
 */
export async function getDrugDetails({ brandName, pool, groqChat }) {
  if (!brandName || brandName.trim().length === 0) throw new Error("Brand name is required");
  const cleanName = brandName.trim();

  // 1. MySQL Cache Check
  const [cachedRows] = await pool.query(
    `SELECT * FROM drug_details WHERE brand_name = ? LIMIT 1`,
    [cleanName]
  );

  if (cachedRows.length > 0) {
    const cached = cachedRows[0];
    const lastChecked = new Date(cached.last_checked || cached.updated_at).getTime();
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const isStale = (now - lastChecked) > thirtyDaysMs;

    const formattedCache = formatDbRecord(cached);

    // ─── Self-Healing Cache ───────────────────────────────────────────────
    // If clinical data is missing but raw_french or raw_fda exists in DB,
    // re-merge + re-summarize in place (no new external API calls needed).
    const hasClinical = !!(
      formattedCache.indications ||
      formattedCache.warnings ||
      formattedCache.contraindications ||
      formattedCache.adult_dosage
    );
    const hasRawData = !!(formattedCache.raw_french || formattedCache.raw_fda);

    if (!hasClinical && hasRawData) {
      console.log(`🔧 Self-healing incomplete cache for "${cleanName}" — re-merging from stored raw data...`);

      // Get Morocco data for price / alternatives
      const moroccoResult = await searchMoroccanDrugs(cleanName, pool);

      const remerged = await reprocessFromRawCache({
        brandName: cleanName,
        rawFda: formattedCache.raw_fda,
        rawFrench: formattedCache.raw_french,
        moroccanData: moroccoResult?.primary || null,
        pool,
        groqChat,
      });

      if (remerged) return remerged;
    }
    // ─────────────────────────────────────────────────────────────────────

    if (isStale) {
      console.log(`⏱️ Drug cache stale for "${cleanName}". Returning SWR cache & refreshing background...`);
      refreshDrugDetailsInBackground({ brandName: cleanName, pool, groqChat }).catch(err =>
        console.warn(`Background refresh error for ${cleanName}:`, err.message)
      );
    }

    return { data: formattedCache, cached: true, stale: isStale };
  }

  // 2. Cache Miss: Execute Parallel Fetch & Merge
  return await fetchAndMergeDrugDetails({ brandName: cleanName, pool, groqChat });
}

/**
 * Re-process an existing DB cache row using stored raw_fda / raw_french data.
 * This fixes incomplete records without making new external API calls.
 */
async function reprocessFromRawCache({ brandName, rawFda, rawFrench, moroccanData, pool, groqChat }) {
  try {
    let merged = mergeDrugData({
      brandName,
      fdaData: rawFda || null,
      frenchData: rawFrench || null,
      moroccanData: moroccanData || null,
    });

    // Always summarize with Groq if any clinical data is missing
    if (groqChat) {
      console.log(`🤖 Groq AI summarizing from stored raw data for "${brandName}"...`);
      const rawText = [
        rawFda ? JSON.stringify(rawFda).substring(0, 4000) : "",
        rawFrench ? JSON.stringify(rawFrench).substring(0, 3000) : "",
        moroccanData ? `Substance: ${moroccanData["Substance Active"] || ""}, Dosage: ${moroccanData.Dosage || ""}` : "",
      ].filter(Boolean).join("\n\n");

      const aiSummary = await summarizeDrugWithGroq({ brandName, rawText, groqChat });
      if (aiSummary) {
        const clinicalFields = [
          "indications","clinical_pharmacology","adult_dosage","pediatric_dosage",
          "contraindications","warnings","side_effects_common","side_effects_serious",
          "drug_interactions","pregnancy","storage",
        ];
        for (const f of clinicalFields) {
          if (aiSummary[f]) {
            merged[f] = aiSummary[f];
            merged.field_sources[`${f}_source`] = "Groq AI";
          }
        }
      }
    }

    // Update existing cache row in DB
    await pool.query(
      `UPDATE drug_details SET
        generic_name=?, manufacturer=?, active_ingredient=?, route_of_administration=?,
        indications=?, adult_dosage=?, pediatric_dosage=?, contraindications=?, warnings=?,
        side_effects_common=?, side_effects_serious=?, drug_interactions=?, pregnancy=?,
        pediatric_use=?, geriatric_use=?, clinical_pharmacology=?, storage=?,
        forme_pharmaceutique=?, date_amm=?, statut_autorisation=?, etat_commercialisation=?,
        conditions_prescription=?, compositions=?, presentations=?, generiques_info=?,
        field_sources=?, confidence_score=?, last_checked=CURDATE()
       WHERE brand_name = ?`,
      [
        merged.generic_name, merged.manufacturer, merged.active_ingredient, merged.route_of_administration,
        merged.indications, merged.adult_dosage, merged.pediatric_dosage, merged.contraindications, merged.warnings,
        JSON.stringify(merged.side_effects_common || []), JSON.stringify(merged.side_effects_serious || []),
        merged.drug_interactions, merged.pregnancy, merged.pediatric_use, merged.geriatric_use,
        merged.clinical_pharmacology, merged.storage, merged.forme_pharmaceutique,
        merged.date_amm, merged.statut_autorisation, merged.etat_commercialisation,
        JSON.stringify(merged.conditions_prescription || null),
        JSON.stringify(merged.compositions || null),
        JSON.stringify(merged.presentations || null),
        JSON.stringify(merged.generiques_info || null),
        JSON.stringify(merged.field_sources || {}), merged.confidence_score,
        brandName,
      ]
    );
    console.log(`✅ Self-healed cache for "${brandName}" (confidence: ${merged.confidence_score}%)`);

    return { data: merged, cached: true, stale: false, self_healed: true };
  } catch (err) {
    console.warn(`⚠️ reprocessFromRawCache failed for "${brandName}":`, err.message);
    return null;
  }
}

/**
 * Execute Parallel External API Fetch, Merge, AI Summarization, and Cache
 */
export async function fetchAndMergeDrugDetails({ brandName, pool, groqChat }) {
  console.log(`🌐 Parallel fetching openFDA, French API & Moroccan DB for "${brandName}"...`);

  const [fdaResult, frenchResult, moroccoResult] = await Promise.allSettled([
    fetchOpenFDA(brandName),
    fetchFrenchAPI(brandName),
    searchMoroccanDrugs(brandName, pool),
  ]);

  const fdaData = fdaResult.status === "fulfilled" ? fdaResult.value : null;
  const frenchData = frenchResult.status === "fulfilled" ? frenchResult.value : null;
  const moroccanData = moroccoResult.status === "fulfilled" ? moroccoResult.value?.primary : null;

  if (!fdaData && !frenchData && !moroccanData) {
    throw new Error(`Drug "${brandName}" not found in Moroccan, FDA, or French databases.`);
  }

  // Merge datasets using standalone merge engine
  let merged = mergeDrugData({
    brandName,
    fdaData,
    frenchData,
    moroccanData,
  });

  // ── Groq AI Summarization ────────────────────────────────────────────────
  // Always try Groq when ANY clinical field is missing.
  // Include ALL available raw data (French JSON, FDA JSON, Morocco info)
  // so Groq has enough context even when one API has no clinical text.
  if (merged.needs_groq && groqChat) {
    console.log(`🤖 Triggering Groq AI summarization for "${brandName}" (FDA:${!!fdaData}, FR:${!!frenchData}, MA:${!!moroccanData})...`);

    const contextParts = [];
    if (frenchData) contextParts.push(`[French BDPM data]\n${JSON.stringify(frenchData).substring(0, 4000)}`);
    if (fdaData) contextParts.push(`[openFDA data]\n${JSON.stringify(fdaData).substring(0, 3000)}`);
    if (moroccanData) {
      contextParts.push(
        `[Moroccan catalog]\nNom: ${moroccanData.Nom || ""}\n` +
        `Substance active: ${moroccanData["Substance Active"] || ""}\n` +
        `Dosage: ${moroccanData.Dosage || ""}\n` +
        `Présentation: ${moroccanData["Présentation"] || ""}`
      );
    }
    // Add any already-merged text fields
    if (merged.indications) contextParts.push(`[Indications]\n${merged.indications}`);
    if (merged.warnings) contextParts.push(`[Warnings]\n${merged.warnings}`);
    if (merged.dosage) contextParts.push(`[Dosage]\n${merged.dosage}`);

    const rawText = contextParts.filter(Boolean).join("\n\n");

    if (rawText.trim().length > 50) {
      const aiSummary = await summarizeDrugWithGroq({ brandName, rawText, groqChat });
      if (aiSummary) {
        const clinicalFields = [
          "indications","clinical_pharmacology","adult_dosage","pediatric_dosage",
          "contraindications","warnings","side_effects_common","side_effects_serious",
          "drug_interactions","pregnancy","storage","geriatric_use","pediatric_use",
        ];
        for (const f of clinicalFields) {
          if (aiSummary[f]) {
            merged[f] = aiSummary[f];
            merged.field_sources[`${f}_source`] = "Groq AI";
          }
        }
      }
    } else {
      console.warn(`⚠️ Skipping Groq for "${brandName}": context too short (${rawText.length} chars)`);
    }
  }

  // ── Save to drug_details MySQL table ─────────────────────────────────────
  // Use DELETE + INSERT to guarantee exactly ONE record per drug name.
  // ON DUPLICATE KEY UPDATE only works with UNIQUE index which may not exist.
  try {
    const saveValues = [
      merged.brand_name, merged.generic_name, merged.manufacturer,
      merged.active_ingredient, merged.route_of_administration,
      merged.indications, merged.adult_dosage, merged.pediatric_dosage,
      merged.contraindications, merged.warnings,
      JSON.stringify(merged.side_effects_common || []), JSON.stringify(merged.side_effects_serious || []),
      merged.drug_interactions, merged.pregnancy, merged.pediatric_use,
      merged.geriatric_use, merged.clinical_pharmacology, merged.storage,
      merged.forme_pharmaceutique, merged.date_amm, merged.statut_autorisation,
      merged.etat_commercialisation,
      JSON.stringify(merged.conditions_prescription || null), JSON.stringify(merged.compositions || null),
      JSON.stringify(merged.presentations || null), JSON.stringify(merged.generiques_info || null),
      JSON.stringify(merged.raw_fda || null), JSON.stringify(merged.raw_french || null),
      JSON.stringify(merged.field_sources || {}), merged.confidence_score, merged.schema_version,
    ];

    // Delete any existing records with same brand_name (removes duplicates too)
    await pool.query(`DELETE FROM drug_details WHERE brand_name = ?`, [merged.brand_name]);

    await pool.query(
      `INSERT INTO drug_details
        (brand_name, generic_name, manufacturer, active_ingredient, route_of_administration,
         indications, adult_dosage, pediatric_dosage, contraindications, warnings,
         side_effects_common, side_effects_serious, drug_interactions, pregnancy,
         pediatric_use, geriatric_use, clinical_pharmacology, storage,
         forme_pharmaceutique, date_amm, statut_autorisation, etat_commercialisation,
         conditions_prescription, compositions, presentations, generiques_info,
         raw_fda, raw_french, field_sources, confidence_score, schema_version, last_checked)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE())`,
      saveValues
    );
    console.log(`💾 Saved "${brandName}" to drug_details (Confidence: ${merged.confidence_score}% | FDA:${!!fdaData} FR:${!!frenchData} MA:${!!moroccanData}).`);
  } catch (dbErr) {
    console.warn(`⚠️ Could not save "${brandName}" to DB:`, dbErr.message);
  }

  // Attach Moroccan alternatives & price if present
  if (moroccoResult.status === "fulfilled" && moroccoResult.value) {
    merged.moroccan_alternatives = moroccoResult.value.alternatives || [];
    if (!merged.price_mad && moroccoResult.value.primary?.PPV) {
      merged.price_mad = moroccoResult.value.primary.PPV;
    }
  }

  return { data: merged, cached: false, stale: false };
}

/**
 * Background Refresh Handler (Stale-While-Revalidate)
 */
export async function refreshDrugDetailsInBackground({ brandName, pool, groqChat }) {
  try {
    await fetchAndMergeDrugDetails({ brandName, pool, groqChat });
    console.log(`✅ Background refresh completed for "${brandName}".`);
  } catch (err) {
    console.warn(`⚠️ Background refresh failed for "${brandName}":`, err.message);
  }
}

/**
 * Format DB Record JSON fields safely
 */
function formatDbRecord(row) {
  const parseJson = (val) => {
    if (!val) return null;
    if (typeof val === "object") return val;
    try { return JSON.parse(val); } catch { return null; }
  };

  return {
    ...row,
    side_effects_common: parseJson(row.side_effects_common) || [],
    side_effects_serious: parseJson(row.side_effects_serious) || [],
    conditions_prescription: parseJson(row.conditions_prescription),
    compositions: parseJson(row.compositions),
    presentations: parseJson(row.presentations),
    generiques_info: parseJson(row.generiques_info),
    raw_fda: parseJson(row.raw_fda),
    raw_french: parseJson(row.raw_french),
    field_sources: parseJson(row.field_sources) || {},
  };
}
