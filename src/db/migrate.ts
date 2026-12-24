import { createPool } from "./pool.js";
import { migrationFiles, runMigration } from "./migration.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const pool = createPool(url);
try {
  await runMigration(pool);
  console.log(`Applied ${migrationFiles.join(", ")}`);
} finally {
  await pool.end();
}
