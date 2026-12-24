import type { RequestHandler } from "express";
import type pg from "pg";

export function createHealthController(pool: pg.Pool): RequestHandler {
  return async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok", database: "connected" });
    } catch {
      res.status(503).json({ error: { code: "DATABASE_UNAVAILABLE", message: "Database is unavailable" } });
    }
  };
}
