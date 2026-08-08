import dotenv from "dotenv";
import mysql from "mysql2/promise";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function main() {
  console.log("📦 Running French fields migration...");
  
  const sqlPath = path.join(__dirname, "alter-drug-details-french.sql");
  const sqlContent = fs.readFileSync(sqlPath, "utf8");
  
  // Split multiple SQL statements by semicolon
  const statements = sqlContent
    .split(";")
    .map(stmt => stmt.trim())
    .filter(stmt => stmt.length > 0);

  for (const stmt of statements) {
    if (stmt.toLowerCase().includes("alter table")) {
      console.log(`Executing statement: ${stmt.substring(0, 60)}...`);
      try {
        await pool.query(stmt);
        console.log("✅ Success");
      } catch (err) {
        console.warn(`⚠️ Warning/Error running statement: ${err.message}`);
      }
    }
  }

  await pool.end();
  console.log("✅ Migration script completed.");
}

main().catch((err) => {
  console.error("❌ Migration error:", err.message || err);
  process.exit(1);
});
