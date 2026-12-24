import type pg from "pg";
import type { AiInsights } from "../ai/insight-validation.js";

export interface InsightsKey {
  assessmentId: string;
  model: string;
  promptVersion: string;
}

export function createInsightsRepository(pool: pg.Pool) {
  return {
    async find(key: InsightsKey) {
      const { rows } = await pool.query<{ insights: AiInsights; createdAt: Date }>(
        `SELECT insights, created_at AS "createdAt" FROM aadel.ai_insights
         WHERE assessment_id = $1 AND model = $2 AND prompt_version = $3`,
        [key.assessmentId, key.model, key.promptVersion],
      );
      return rows[0];
    },

    async save(key: InsightsKey, insights: AiInsights, createdAt: Date): Promise<void> {
      await pool.query(
        `INSERT INTO aadel.ai_insights (assessment_id, model, prompt_version, insights, created_at)
         VALUES ($1, $2, $3, $4::jsonb, $5) ON CONFLICT DO NOTHING`,
        [key.assessmentId, key.model, key.promptVersion, JSON.stringify(insights), createdAt],
      );
    },
  };
}

export type InsightsRepository = ReturnType<typeof createInsightsRepository>;
