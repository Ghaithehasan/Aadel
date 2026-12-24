import type { PassStatus } from "./grades.js";

export interface Notice {
  code: string;
  messageEn: string;
  messageAr: string;
}

/** DEMO_FIXTURE: the supplied synthetic transcript. STUDENT_DECLARED: the student's own statement. */
export type PassBasis = "METU_GRADE_RULE" | "DEMO_FIXTURE" | "STUDENT_DECLARED";

export interface TranscriptLine {
  code: string | null;
  title: string | null;
  grade: string | null;
  lectureHours: number | null;
  labHours: number | null;
  /** The unparsed line, kept only when it did not have the expected five fields. */
  raw: string | null;
}

export interface CourseResolution {
  courseId: string | null;
  catalogTitleEn: string | null;
  catalogTitleAr: string | null;
  semester: number | null;
}

export interface ExtractedRow extends TranscriptLine, CourseResolution {
  rowId: string;
  passStatus: PassStatus;
  passBasis: PassBasis | null;
  warnings: Notice[];
}

export interface ReviewedRow extends CourseResolution {
  /** null for a row the student added. */
  rowId: string | null;
  code: string | null;
  title: string | null;
  grade: string | null;
  /** The values as extracted or first entered; null for a row the student added. */
  original: Pick<TranscriptLine, "code" | "title" | "grade"> | null;
  /** TRANSCRIPT only when code and grade are exactly what the uploaded PDF says. */
  rowSource: "TRANSCRIPT" | "STUDENT_ENTERED";
  confirmed: boolean;
  latestAttempt: boolean;
  passStatus: PassStatus;
  passBasis: PassBasis | null;
  eligible: boolean;
  exclusionReasons: Notice[];
  warnings: Notice[];
}
