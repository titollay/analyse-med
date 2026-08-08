// Cleanup script: delete duplicate/stale VENTOLINE records from drug_details
// Run: node cleanup-drug-cache.js

import mysql from 'mysql2/promise';

const pool = await mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'loinic',
});

try {
  // Delete all VENTOLINE variants (both id=1 and id=6)
  const [result] = await pool.query(
    `DELETE FROM drug_details WHERE brand_name LIKE ? OR brand_name = ?`,
    ['VENTOLINE%', 'VENTOLINE']
  );
  console.log(`✅ Deleted ${result.affectedRows} VENTOLINE record(s) from drug_details cache.`);

  // Also delete DIPRIVAN if it has NULL clinical data
  const [dipResult] = await pool.query(
    `DELETE FROM drug_details WHERE brand_name LIKE 'Diprivan%' AND indications IS NULL`
  );
  console.log(`✅ Deleted ${dipResult.affectedRows} stale Diprivan record(s).`);

  // Show what's left
  const [remaining] = await pool.query(`SELECT id, brand_name, confidence_score, source FROM drug_details ORDER BY id`);
  console.log('\n📋 Remaining drug_details records:');
  remaining.forEach(r => console.log(`  id=${r.id} | ${r.brand_name} | score=${r.confidence_score} | source=${r.source}`));

} catch (err) {
  console.error('Error:', err.message);
} finally {
  await pool.end();
}
