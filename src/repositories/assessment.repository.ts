import type pg from "pg";
import type { Report } from "../services/report.service.js";
import type { ExtractedRow, ReviewedRow } from "../transcript/types.js";

export interface Assessment {
  id: string;
  filename: string | null;
  sourceId: string;
  targetId: string;
  topicsId: string;
  aliasesId: string;
  extractedRows: ExtractedRow[];
  confirmedRows: ReviewedRow[] | null;
  report: Report | null;
  rulesVersion: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

export interface NewDraft extends Pick<Assessment, "filename" | "sourceId" | "targetId" | "topicsId" | "aliasesId" | "extractedRows"> {
  studentId: string;
}

const columns = `id, filename, source_id AS "sourceId", target_id AS "targetId", topics_id AS "topicsId",
  aliases_id AS "aliasesId", extracted_rows AS "extractedRows", confirmed_rows AS "confirmedRows", report,
  rules_version AS "rulesVersion", created_at AS "createdAt", completed_at AS "completedAt"`;

export function createAssessmentRepository(pool: pg.Pool) {
  return {
    async createDraft(draft: NewDraft): Promise<Assessment> {
      const { rows } = await pool.query<Assessment>(
        `INSERT INTO aadel.assessments (student_id, source_id, target_id, topics_id, aliases_id, filename, extracted_rows)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) RETURNING ${columns}`,
        [draft.studentId, draft.sourceId, draft.targetId, draft.topicsId, draft.aliasesId, draft.filename, JSON.stringify(draft.extractedRows)],
      );
      return rows[0]!;
    },

    async find(id: string, studentId: string): Promise<Assessment | undefined> {
      const { rows } = await pool.query<Assessment>(
        `SELECT ${columns} FROM aadel.assessments WHERE id = $1 AND student_id = $2`,
        [id, studentId],
      );
      return rows[0];
    },

    async list(studentId: string) {
      const { rows } = await pool.query(
        `SELECT id, CASE WHEN completed_at IS NULL THEN 'DRAFT' ELSE 'COMPLETED' END AS status,
                CASE WHEN filename IS NULL THEN 'MANUAL' ELSE 'UPLOAD' END AS source,
                filename, created_at AS "createdAt", completed_at AS "completedAt", rules_version AS "rulesVersion",
                jsonb_array_length(extracted_rows) AS "rowCount",
                jsonb_array_length(report->'confirmedCourses') AS "confirmedCourseCount",
                (report->>'assignedCount')::int AS "assignedCount", report->'statusCounts' AS "statusCounts"
         FROM aadel.assessments WHERE student_id = $1 ORDER BY created_at DESC, id`,
        [studentId],
      );
      return rows;
    },

    /** One statement, so of several simultaneous requests only one can complete the draft. */
    async complete(
      id: string,
      studentId: string,
      result: { confirmedRows: ReviewedRow[]; report: Report; rulesVersion: string; completedAt: Date },
    ): Promise<Assessment | undefined> {
      const { rows } = await pool.query<Assessment>(
        `UPDATE aadel.assessments
         SET confirmed_rows = $3::jsonb, report = $4::jsonb, rules_version = $5, completed_at = $6
         WHERE id = $1 AND student_id = $2 AND completed_at IS NULL RETURNING ${columns}`,
        [id, studentId, JSON.stringify(result.confirmedRows), JSON.stringify(result.report), result.rulesVersion, result.completedAt],
      );
      return rows[0];
    },
  };
}

export type AssessmentRepository = ReturnType<typeof createAssessmentRepository>;
