import type pg from "pg";
import { COURSE_DATASET_IDS, TOPICS_DATASET_ID } from "../catalog.js";
import type { Course } from "../../engine/match.mjs";

export interface CatalogFilters {
  university?: string;
  program?: string;
}

export interface TopicLabel {
  nameEn: string;
  nameAr: string;
}

export function createCatalogRepository(pool: pg.Pool) {
  return {
    async universities() {
      const { rows } = await pool.query(
        `SELECT DISTINCT payload->'institution'->>'id' AS id,
                payload->'institution'->>'name_en' AS "nameEn",
                payload->'institution'->>'name_ar' AS "nameAr",
                payload->'institution'->>'country_code' AS "countryCode",
                payload->'institution'->>'campus' AS campus
         FROM aadel.datasets WHERE id = ANY($1) ORDER BY id`,
        [COURSE_DATASET_IDS],
      );
      return rows;
    },

    async programs({ university }: CatalogFilters) {
      const { rows } = await pool.query(
        `SELECT payload->'program'->>'id' AS id,
                payload->'institution'->>'id' AS "universityId",
                payload->'program'->>'name_en' AS "nameEn",
                payload->'program'->>'name_ar' AS "nameAr",
                payload->'program'->>'faculty_en' AS "facultyEn",
                payload->'program'->>'faculty_ar' AS "facultyAr",
                payload->'program'->>'degree' AS degree,
                id AS "datasetId"
         FROM aadel.datasets
         WHERE id = ANY($1) AND ($2::text IS NULL OR payload->'institution'->>'id' = $2)
         ORDER BY "universityId", id`,
        [COURSE_DATASET_IDS, university ?? null],
      );
      return rows;
    },

    async courses({ university, program }: CatalogFilters) {
      const { rows } = await pool.query(
        `SELECT course_id AS "courseId", code, detail->>'catalog_code' AS "catalogCode",
                detail->>'name_en' AS "nameEn", detail->>'name_ar' AS "nameAr",
                (detail->>'year')::int AS year, semester,
                (detail->>'local_credits')::float AS "localCredits", (detail->>'ects')::float AS ects,
                institution_id AS "universityId", program_id AS "programId", dataset_id AS "datasetId",
                jsonb_array_length(detail->'topics') AS "topicCount"
         FROM aadel.courses
         WHERE dataset_id = ANY($1)
           AND ($2::text IS NULL OR institution_id = $2)
           AND ($3::text IS NULL OR program_id = $3)
         ORDER BY institution_id, semester, course_id`,
        [COURSE_DATASET_IDS, university ?? null, program ?? null],
      );
      return rows;
    },

    async courseDetails(datasetId: string): Promise<Course[]> {
      const { rows } = await pool.query<{ detail: Course }>(
        `SELECT detail FROM aadel.courses WHERE dataset_id = $1 ORDER BY course_id COLLATE "C"`,
        [datasetId],
      );
      return rows.map((row) => row.detail);
    },

    async topicLabels(): Promise<Map<string, TopicLabel>> {
      const { rows } = await pool.query<TopicLabel & { topicId: string }>(
        `SELECT t->>'topic_id' AS "topicId", t->>'name_en' AS "nameEn", t->>'name_ar' AS "nameAr"
         FROM aadel.datasets CROSS JOIN LATERAL jsonb_array_elements(payload->'topics') AS f(t)
         WHERE id = $1`,
        [TOPICS_DATASET_ID],
      );
      return new Map(rows.map(({ topicId, ...label }) => [topicId, label]));
    },

    async sources(datasetId: string): Promise<Map<string, Record<string, unknown>>> {
      const { rows } = await pool.query<{ source_id: string; detail: Record<string, unknown> }>(
        "SELECT source_id, detail FROM aadel.sources WHERE dataset_id = $1",
        [datasetId],
      );
      return new Map(rows.map((row) => [row.source_id, row.detail]));
    },
  };
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;
