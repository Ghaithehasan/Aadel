import { createHash } from "node:crypto";
import type { TranscriptLine } from "./types.js";

// SHA-256 of the 14 course rows in the supplied synthetic transcript, which states that every row has a PASSED flag.
// The check uses extracted content only. File names and client flags play no part.
const DEMO_ROWS_SHA256 = "af1eda9932d31607ad1d5f724bcf3c63ec23308c4d9386f6cf9dd29015a1863d";

export const rowsDigest = (rows: TranscriptLine[]) =>
  createHash("sha256")
    .update(rows.map((r) => [r.code, r.title, r.grade, r.lectureHours, r.labHours].join("|")).join("\n"))
    .digest("hex");

export const isDemoTranscript = (rows: TranscriptLine[]) => rowsDigest(rows) === DEMO_ROWS_SHA256;
