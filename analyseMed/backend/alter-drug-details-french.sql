-- Migration: add French API fields to drug_details
-- Run once on existing database

ALTER TABLE drug_details
  ADD COLUMN IF NOT EXISTS forme_pharmaceutique   VARCHAR(255) DEFAULT NULL AFTER storage,
  ADD COLUMN IF NOT EXISTS date_amm               VARCHAR(20)  DEFAULT NULL AFTER forme_pharmaceutique,
  ADD COLUMN IF NOT EXISTS statut_autorisation    VARCHAR(100) DEFAULT NULL AFTER date_amm,
  ADD COLUMN IF NOT EXISTS etat_commercialisation VARCHAR(100) DEFAULT NULL AFTER statut_autorisation,
  ADD COLUMN IF NOT EXISTS conditions_prescription JSON         DEFAULT NULL AFTER etat_commercialisation,
  ADD COLUMN IF NOT EXISTS compositions           JSON         DEFAULT NULL AFTER conditions_prescription,
  ADD COLUMN IF NOT EXISTS presentations          JSON         DEFAULT NULL AFTER compositions,
  ADD COLUMN IF NOT EXISTS generiques_info        JSON         DEFAULT NULL AFTER presentations,
  ADD COLUMN IF NOT EXISTS adult_dosage           TEXT         DEFAULT NULL AFTER active_ingredient,
  ADD COLUMN IF NOT EXISTS pediatric_dosage       TEXT         DEFAULT NULL AFTER adult_dosage,
  ADD COLUMN IF NOT EXISTS route_of_administration VARCHAR(255) DEFAULT NULL AFTER pediatric_dosage,
  ADD COLUMN IF NOT EXISTS side_effects_common    JSON         DEFAULT NULL AFTER warnings,
  ADD COLUMN IF NOT EXISTS side_effects_serious   JSON         DEFAULT NULL AFTER side_effects_common;
