-- Clear old VENTOLINE cache to trigger fresh fetch with new merging logic
DELETE FROM drug_details WHERE brand_name = 'VENTOLINE';

-- Verify deletion
SELECT * FROM drug_details WHERE brand_name = 'VENTOLINE';
