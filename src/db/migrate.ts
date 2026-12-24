import { createPool } from "./pool.js";
import { runMigration } from "./migration.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const pool = createPool(url);
try {
  await runMigration(pool);
  console.log("Migration 001-aadel.sql applied");
} finally {
  await pool.end();
}
