// Type declarations for the supplied match.mjs (which is unchanged).
export interface Evidence {
  source_id: string;
  locator?: string;
  pages?: number[];
  lecture?: number;
}

export interface CourseTopic {
  topic_id: string;
  importance: "CORE" | "SUPPORTING" | "INTRODUCTORY" | null;
  matching_policy: string;
  evidence: Evidence[];
}

export interface Course {
  course_id: string;
  code: string | null;
  name_en: string;
  name_ar: string;
  topics: CourseTopic[];
  semester?: number;
  notes: { kind: string; detail?: string }[];
  materialConflict?: boolean;
}

export type Status = "CANDIDATE" | "NEEDS_REVIEW" | "WEAK" | "NO_MATCH" | "MISSING_INFO";

export interface Comparison {
  sourceCode: string;
  targetId: string;
  matchedWeight: number;
  totalWeight: number;
  cores: number;
  raw: number | null;
  coveragePct: number | null;
  status: Status;
  matchedTopicIds: string[];
  missingTopicIds: string[];
}

export interface Card {
  targetId: string;
  sourceCode: string | null;
  coveragePct: number | null;
  status: Status;
  conflict: boolean;
  assigned: Comparison | null;
  bestPositivePair: Comparison | null;
  alternatives: Comparison[];
}

export function compare(source: Course, target: Course): Comparison;
export function match(sources: Course[], targets: Course[]): Card[];
