import { readFile } from "node:fs/promises";
import type pg from "pg";

const migrationFile = new URL("../../migrations/001-aadel.sql", import.meta.url);

export async function runMigration(pool: pg.Pool): Promise<void> {
  const sql = await readFile(migrationFile, "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
