import { z } from "zod";
import { FIELD_LIMITS, MAX_ROWS } from "../transcript/transcript-parser.js";

// PostgreSQL cannot store NUL or unpaired surrogates in jsonb.
const isStorable = (value: string) => value.isWellFormed() && !/\p{Cc}/u.test(value);
const text = (max: number) => z.string().trim().max(max).refine(isStorable, "Invalid characters");

const code = text(FIELD_LIMITS.code).min(1);
const title = text(FIELD_LIMITS.title).min(1);
const grade = text(FIELD_LIMITS.grade).nullable();
const hours = z.number().min(0).max(999).nullable().optional();

export const manualSchema = z.strictObject({
  rows: z.array(z.strictObject({ code, title, grade, lectureHours: hours, labHours: hours })).min(1).max(MAX_ROWS),
});

export const analyzeSchema = z.strictObject({
  rows: z
    .array(
      z
        .strictObject({
          rowId: z.string().max(10).optional(),
          code: code.optional(),
          title: title.optional(),
          grade: grade.optional(),
          confirmed: z.boolean(),
          declaredPassed: z.boolean().optional(),
          latestAttempt: z.boolean().optional(),
        })
        .refine(
          (row) => row.rowId !== undefined || (row.code !== undefined && row.title !== undefined && row.grade !== undefined),
          "A row without rowId needs code, title and grade",
        ),
    )
    .min(1)
    .max(2 * MAX_ROWS)
    .refine((rows) => {
      const ids = rows.flatMap((row) => row.rowId ?? []);
      return new Set(ids).size === ids.length;
    }, "Each rowId may appear once"),
});

export const assessmentId = z.uuid();

export type ManualInput = z.infer<typeof manualSchema>;
export type AnalyzeInput = z.infer<typeof analyzeSchema>;
