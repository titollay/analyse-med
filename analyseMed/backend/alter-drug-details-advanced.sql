-- Migration: Add advanced metadata fields to drug_details
-- Run once on existing database

ALTER TABLE drug_details
  ADD COLUMN IF NOT EXISTS raw_fda          JSON         DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS raw_french       JSON         DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS field_sources    JSON         DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS confidence_score INT          DEFAULT 0,
  ADD COLUMN IF NOT EXISTS schema_version   INT          DEFAULT 1;
