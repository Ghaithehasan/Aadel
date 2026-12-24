import { readFile } from "node:fs/promises";
import type pg from "pg";

export const migrationFiles = ["001-aadel.sql", "002-ai-insights.sql"];

export async function runMigration(pool: pg.Pool): Promise<void> {
  const scripts = await Promise.all(migrationFiles.map((name) => readFile(new URL(`../../${name}`, import.meta.url), "utf8")));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const sql of scripts) await client.query(sql);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
