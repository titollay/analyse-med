import * as drugService from "../services/drugService.js";

/**
 * Controller: Search Moroccan Database (drugs + prices + alternatives)
 * GET /api/drugs/search?q=...
 */
export async function searchDrugs(req, res, pool) {
  try {
    const query = String(req.query.q || req.body?.query || "").trim();
    if (!query) {
      return res.status(400).json({ error: "Query parameter 'q' is required" });
    }

    const { primary, alternatives } = await drugService.searchMoroccanDrugs(query, pool);

    if (!primary) {
      return res.status(404).json({ error: "Drug not found in Moroccan catalog" });
    }

    res.json({
      success: true,
      drug: primary,
      alternatives,
    });
  } catch (err) {
    console.error("Error in searchDrugs controller:", err);
    res.status(500).json({ error: String(err?.message || err) });
  }
}

/**
 * Controller: Live Google-style suggestions (< 50ms)
 * GET /api/drugs/suggestions?q=...
 */
export async function getSuggestions(req, res, pool) {
  try {
    const query = String(req.query.q || req.query.query || "").trim();
    if (!query || query.length < 2) {
      return res.json({ success: true, suggestions: [] });
    }

    const suggestions = await drugService.getSearchSuggestions(query, pool);
    res.json({
      success: true,
      suggestions,
    });
  } catch (err) {
    console.error("Error in getSuggestions controller:", err);
    res.status(500).json({ error: String(err?.message || err) });
  }
}

/**
 * Controller: 3-Tier Cascading Clinical Drug Details (SWR + Merged Data)
 * GET /api/drugs/details?name=...
 */
export async function getDrugDetails(req, res, pool, groqChat) {
  try {
    const brandName = String(req.query.name || req.body?.drugName || req.body?.name || "").trim();
    if (!brandName) {
      return res.status(400).json({ error: "Drug name parameter 'name' is required" });
    }

    // Also fetch Moroccan price & alternatives to merge in response
    const moroccoResult = await drugService.searchMoroccanDrugs(brandName, pool);
    const result = await drugService.getDrugDetails({ brandName, pool, groqChat });

    // Merge Moroccan prices & generic alternatives into output data
    if (moroccoResult.primary) {
      result.data.price_mad = result.data.price_mad || moroccoResult.primary.PPV;
      result.data.ph_mad = result.data.ph_mad || moroccoResult.primary.PH;
      result.data.statut_morocco = result.data.statut_morocco || moroccoResult.primary.Statut;
      result.data.type_morocco = result.data.type_morocco || moroccoResult.primary.Type;
      result.data.field_sources["price_mad_source"] = "Morocco";
    }
    result.data.moroccan_alternatives = moroccoResult.alternatives || [];

    res.json({
      success: true,
      data: result.data,
      cached: result.cached,
      stale: result.stale,
    });
  } catch (err) {
    console.error("Error in getDrugDetails controller:", err);
    res.status(500).json({ error: String(err?.message || err) });
  }
}

/**
 * Controller: Force Cache Refresh
 * POST /api/drugs/refresh
 */
export async function forceRefreshDrug(req, res, pool, groqChat) {
  try {
    const brandName = String(req.body?.name || req.body?.drugName || req.query.name || "").trim();
    if (!brandName) {
      return res.status(400).json({ error: "Drug name is required for refresh" });
    }

    const result = await drugService.fetchAndMergeDrugDetails({ brandName, pool, groqChat });

    res.json({
      success: true,
      message: `Refreshed cache for ${brandName}`,
      data: result.data,
    });
  } catch (err) {
    console.error("Error in forceRefreshDrug controller:", err);
    res.status(500).json({ error: String(err?.message || err) });
  }
}
