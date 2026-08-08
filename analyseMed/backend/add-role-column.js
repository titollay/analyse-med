/**
 * Script: add-role-column.js
 * Adds the missing 'role' column to the users table
 */

import dotenv from "dotenv";
import mysql from "mysql2/promise";

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function main() {
  console.log("📦 Checking users table structure...");

  // Check if role column exists
  const [cols] = await pool.query(
    `SELECT column_name FROM information_schema.columns 
     WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'role'`
  );

  if (cols.length > 0) {
    console.log("✅ Column 'role' already exists in users table");
  } else {
    console.log("🔄 Adding 'role' column to users table...");
    await pool.query(
      `ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'user' AFTER nom`
    );
    console.log("✅ Column 'role' added successfully");
  }

  // Update existing admin user to have admin role
  await pool.query(
    `UPDATE users SET role = 'admin' WHERE email = 'admin@gmail.com'`
  );
  console.log("✅ Admin user role set to 'admin'");

  await pool.end();
  console.log("✅ Done!");
}

main().catch((err) => {
  console.error("❌ Error:", err.message || err);
  process.exit(1);
});
