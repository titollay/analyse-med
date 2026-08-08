/**
 * Standalone Drug Data Merging Engine
 * Combines data from openFDA, French Giygas API, and Moroccan DB catalog.
 * Computes per-field source attributions and dynamic confidence score.
 */

export function mergeDrugData({ brandName, fdaData, frenchData, moroccanData }) {
  const merged = {
    brand_name: brandName,
    generic_name: null,
    manufacturer: null,
    active_ingredient: null,
    indications: null,
    dosage: null,
    adult_dosage: null,
    pediatric_dosage: null,
    contraindications: null,
    warnings: null,
    side_effects: null,
    side_effects_common: null,
    side_effects_serious: null,
    drug_interactions: null,
    pregnancy: null,
    pediatric_use: null,
    geriatric_use: null,
    clinical_pharmacology: null,
    overdosage: null,
    storage: null,
    forme_pharmaceutique: null,
    date_amm: null,
    statut_autorisation: null,
    etat_commercialisation: null,
    conditions_prescription: null,
    compositions: null,
    presentations: null,
    generiques_info: null,
    route_of_administration: null,
    price_mad: null,
    ph_mad: null,
    statut_morocco: null,
    type_morocco: null,
    raw_fda: fdaData || null,
    raw_french: frenchData || null,
    field_sources: {},
    confidence_score: 0,
    schema_version: 1,
  };

  const fieldSources = {};

  function setField(field, value, source) {
    if (value !== undefined && value !== null && String(value).trim().length > 0) {
      const valueStr = String(value).trim();
      const currentValue = merged[field];
      
      // Dynamic intelligent merging:
      // - If field is empty, use any value
      // - If field exists, use the longer/more detailed value
      // This allows any source to contribute their best data
      if (!currentValue || valueStr.length > String(currentValue).length) {
        merged[field] = value;
        fieldSources[`${field}_source`] = source;
      }
    }
  }

  // 1. Moroccan Database Attributes
  if (moroccanData) {
    setField("brand_name", moroccanData.Nom, "Morocco");
    setField("active_ingredient", moroccanData["Substance Active"], "Morocco");
    setField("dosage", moroccanData.Dosage, "Morocco");
    setField("forme_pharmaceutique", moroccanData.Présentation, "Morocco");
    setField("type_morocco", moroccanData.Type, "Morocco");
    setField("price_mad", moroccanData.PPV, "Morocco");
    setField("ph_mad", moroccanData.PH, "Morocco");
    setField("statut_morocco", moroccanData.Statut, "Morocco");
  }

  // 2. French Giygas API Attributes
  // Actual API fields: elementPharmaceutique, formePharmaceutique, voiesAdministration,
  // statusAutorisation, etatComercialisation, dateAMM, titulaire,
  // composition[], generiques[], presentation[], conditions[]
  if (frenchData) {
    // Drug name from elementPharmaceutique (e.g. "VENTOLINE 0,5 mg/1 ml, solution injectable")
    setField("brand_name", frenchData.elementPharmaceutique?.split(",")[0]?.split(" ")[0] || frenchData.nom, "French");
    setField("manufacturer", frenchData.titulaire, "French");
    setField("forme_pharmaceutique", frenchData.formePharmaceutique, "French");
    setField("date_amm", frenchData.dateAMM, "French");
    setField("statut_autorisation", frenchData.statusAutorisation, "French");
    setField("etat_commercialisation", frenchData.etatComercialisation, "French");
    setField("route_of_administration",
      Array.isArray(frenchData.voiesAdministration)
        ? frenchData.voiesAdministration.join(", ")
        : frenchData.voiesAdministration,
      "French"
    );
    // conditions is an array of strings (e.g. ["liste I"])
    setField("conditions_prescription",
      Array.isArray(frenchData.conditions)
        ? frenchData.conditions.join(", ")
        : frenchData.conditions,
      "French"
    );
    // compositions / presentation / generiques
    setField("compositions", frenchData.composition, "French");   // key: composition (singular)
    setField("presentations", frenchData.presentation, "French"); // key: presentation (singular)
    setField("generiques_info", frenchData.generiques, "French"); // key: generiques

    // Extract active ingredient from composition where natureComposant === "SA"
    if (!merged.active_ingredient && Array.isArray(frenchData.composition) && frenchData.composition.length > 0) {
      const sa = frenchData.composition.find(c => c.natureComposant === "SA") || frenchData.composition[0];
      if (sa?.denominationSubstance) {
        setField("active_ingredient", sa.denominationSubstance, "French");
      }
    }
  }

  // 3. openFDA Label Attributes
  if (fdaData) {
    const fdaObj = fdaData.results ? fdaData.results[0] : fdaData;
    const openfda = fdaObj?.openfda || {};

    setField("brand_name", openfda.brand_name ? openfda.brand_name[0] : null, "FDA");
    setField("generic_name", openfda.generic_name ? openfda.generic_name[0] : null, "FDA");
    setField("manufacturer", openfda.manufacturer_name ? openfda.manufacturer_name[0] : null, "FDA");
    setField("active_ingredient", fdaObj.active_ingredient ? fdaObj.active_ingredient.join("\n") : (openfda.substance_name ? openfda.substance_name[0] : null), "FDA");
    setField("indications", fdaObj.indications_and_usage ? fdaObj.indications_and_usage.join("\n") : null, "FDA");
    setField("dosage", fdaObj.dosage_and_administration ? fdaObj.dosage_and_administration.join("\n") : null, "FDA");
    setField("contraindications", fdaObj.contraindications ? fdaObj.contraindications.join("\n") : null, "FDA");
    setField("warnings", fdaObj.warnings_and_cautions ? fdaObj.warnings_and_cautions.join("\n") : (fdaObj.warnings ? fdaObj.warnings.join("\n") : null), "FDA");
    setField("drug_interactions", fdaObj.drug_interactions ? fdaObj.drug_interactions.join("\n") : null, "FDA");
    setField("pregnancy", fdaObj.pregnancy_or_breast_feeding ? fdaObj.pregnancy_or_breast_feeding.join("\n") : (fdaObj.pregnancy ? fdaObj.pregnancy.join("\n") : null), "FDA");
    setField("pediatric_use", fdaObj.pediatric_use ? fdaObj.pediatric_use.join("\n") : null, "FDA");
    setField("geriatric_use", fdaObj.geriatric_use ? fdaObj.geriatric_use.join("\n") : null, "FDA");
    setField("clinical_pharmacology", fdaObj.clinical_pharmacology ? fdaObj.clinical_pharmacology.join("\n") : null, "FDA");
    setField("storage", fdaObj.storage_and_handling ? fdaObj.storage_and_handling.join("\n") : null, "FDA");
  }

  merged.field_sources = fieldSources;

  // 4. Calculate Dynamic Field-Completeness Confidence Score
  const expectedFields = [
    "brand_name",
    "generic_name",
    "manufacturer",
    "active_ingredient",
    "indications",
    "dosage",
    "adult_dosage",
    "pediatric_dosage",
    "contraindications",
    "warnings",
    "side_effects_common",
    "side_effects_serious",
    "drug_interactions",
    "pregnancy",
    "storage",
    "compositions",
    "presentations",
    "conditions_prescription",
    "route_of_administration",
    "forme_pharmaceutique",
    "price_mad",
    "ph_mad",
    "statut_morocco",
    "type_morocco",
  ];

  let presentCount = 0;
  for (const field of expectedFields) {
    const val = merged[field];
    if (val !== null && val !== undefined) {
      if (Array.isArray(val) && val.length > 0) presentCount++;
      else if (typeof val === "object" && Object.keys(val).length > 0) presentCount++;
      else if (typeof val === "string" && val.trim().length > 0) presentCount++;
      else if (typeof val === "number") presentCount++;
    }
  }

  const baseScore = Math.round((presentCount / expectedFields.length) * 88);
  let bonus = 0;
  if (moroccanData) bonus += 4;
  if (fdaData) bonus += 4;
  if (frenchData) bonus += 4;

  merged.confidence_score = Math.min(100, Math.max(25, baseScore + bonus));

  // Determine if Groq AI Summarization is required
  const rawTextLength = (merged.indications?.length || 0) + (merged.warnings?.length || 0) + (merged.dosage?.length || 0);
  const isRawTextTooLong = rawTextLength > 3000;
  const isClinicalMissing = !merged.indications || !merged.warnings || !merged.contraindications;

  merged.needs_groq = isRawTextTooLong || isClinicalMissing;

  return merged;
}
