import { extractionError } from "./pdf-text.js";
import type { TranscriptLine } from "./types.js";

export const MAX_ROWS = 100;
export const FIELD_LIMITS = { code: 30, title: 300, grade: 20 };

const HEADER = "code|title|grade|lecture_hours|lab_hours";
// PostgreSQL cannot store NUL or unpaired surrogates in jsonb.
const clean = (text: string) => text.toWellFormed().replace(/[\p{Cc}\p{Zs}]+/gu, " ").trim();

function hours(value: string): number | null {
  return /^\d{1,3}(\.\d{1,2})?$/.test(value) ? Number(value) : null;
}

function parseLine(line: string): TranscriptLine {
  const fields = line.split("|").map((field) => field.trim());
  const [code = "", title = "", grade = "", lecture = "", lab = ""] = fields;
  const valid =
    fields.length === 5 &&
    code !== "" &&
    title !== "" &&
    code.length <= FIELD_LIMITS.code &&
    title.length <= FIELD_LIMITS.title &&
    grade.length <= FIELD_LIMITS.grade;
  if (!valid) return { code: null, title: null, grade: null, lectureHours: null, labHours: null, raw: line.slice(0, 500) };
  return { code, title, grade: grade || null, lectureHours: hours(lecture), labHours: hours(lab), raw: null };
}

/** Reads only the pipe-separated IMPORT DATA section, never the visual table above it. */
export function parseTranscript(text: string): TranscriptLine[] {
  const lines = text.split(/\r?\n/).map(clean);
  const isHeader = (line: string) => line.replace(/\s/g, "").toLowerCase() === HEADER;
  const start = lines.findIndex(isHeader);
  if (start < 0) {
    throw extractionError("TRANSCRIPT_FORMAT_UNSUPPORTED", "The PDF does not contain the supported IMPORT DATA section");
  }
  const rows = lines.slice(start + 1).filter((line) => line.includes("|") && !isHeader(line));
  if (rows.length === 0) throw extractionError("NO_COURSE_ROWS", "The IMPORT DATA section has no course rows");
  if (rows.length > MAX_ROWS) throw extractionError("TOO_MANY_ROWS", `The transcript has more than ${MAX_ROWS} course rows`);
  return rows.map(parseLine);
}
