import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const [rows] = await pool.query(`
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = DATABASE()
    AND (
      table_name LIKE '%arab%'
      OR table_name LIKE '%arJO%'
      OR table_name LIKE '%Linguistic%'
      OR table_name LIKE '%variant%'
      OR table_name LIKE '%lang%'
    )
  ORDER BY table_name
`);

console.log("Matching tables:");
for (const r of rows) {
  console.log("-", r.TABLE_NAME || r.table_name);
}

if (rows.length === 0) {
  const [all] = await pool.query(`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = DATABASE()
    ORDER BY table_name
  `);
  console.log("\nAll tables in database:");
  for (const r of all) console.log("-", r.TABLE_NAME || r.table_name);
}

await pool.end();
