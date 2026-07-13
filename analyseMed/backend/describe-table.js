import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const table = process.argv[2] || "arabic_table_name";

const [cols] = await pool.query(
  `
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = ?
    ORDER BY ordinal_position
  `,
  [table]
);

console.log(`Columns in ${table}:`);
for (const c of cols) {
  console.log(`- ${c.COLUMN_NAME || c.column_name} (${c.DATA_TYPE || c.data_type})`);
}

const [sample] = await pool.query(`SELECT * FROM \`${table}\` LIMIT 3`);
console.log("\nSample rows:");
console.log(JSON.stringify(sample, null, 2));

await pool.end();
