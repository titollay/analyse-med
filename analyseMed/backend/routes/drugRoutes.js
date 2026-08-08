import { Router } from "express";
import * as drugController from "../controllers/drugController.js";

export function createDrugRouter({ pool, groqChat }) {
  const router = Router();

  // GET /api/drugs/suggestions?q=... (Live autocomplete < 50ms)
  router.get("/suggestions", (req, res) => drugController.getSuggestions(req, res, pool));

  // GET /api/drugs/search?q=... (Moroccan DB search)
  router.get("/search", (req, res) => drugController.searchDrugs(req, res, pool));
  router.post("/search", (req, res) => drugController.searchDrugs(req, res, pool));

  // GET /api/drugs/details?name=... or POST /api/drugs/details
  router.get("/details", (req, res) => drugController.getDrugDetails(req, res, pool, groqChat));
  router.post("/details", (req, res) => drugController.getDrugDetails(req, res, pool, groqChat));

  // POST /api/drugs/refresh
  router.post("/refresh", (req, res) => drugController.forceRefreshDrug(req, res, pool, groqChat));

  return router;
}
