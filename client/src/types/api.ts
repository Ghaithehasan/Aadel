/* Typed contracts aligned with docs/API-Contract.md */

export type MatchStatus = "CANDIDATE" | "NEEDS_REVIEW" | "WEAK" | "NO_MATCH" | "MISSING_INFO";
export type AssessmentState = "DRAFT" | "COMPLETED";
export type AssessmentSource = "UPLOAD" | "MANUAL";
export type PassStatus = "PASSED" | "FAILED" | "UNKNOWN";
export type RowSource = "TRANSCRIPT" | "STUDENT_ENTERED";
export type TopicImportance = "CORE" | "SUPPORTING" | "INTRODUCTORY";

export interface Student {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface University {
  id: string;
  nameEn: string;
  nameAr: string;
  countryCode: string;
  campus: string | null;
}

export interface Program {
  id: string;
  universityId: string;
  nameEn: string;
  nameAr: string;
  facultyEn: string;
  facultyAr: string;
  degree: string | null;
  datasetId: string;
}

export interface SelectOption {
  id: string;
  name: string;
  country?: string;
  countryCode?: string;
  available: boolean;
}

export interface AssessmentOptions {
  sourceUniversities: SelectOption[];
  targetUniversities: SelectOption[];
  sourcePrograms: SelectOption[];
  targetPrograms: SelectOption[];
}

export interface NoteMessage {
  code: string;
  messageEn: string;
  messageAr: string;
}

export interface ExtractedRow {
  rowId: string;
  code: string | null;
  title: string | null;
  grade: string | null;
  lectureHours: number | null;
  labHours: number | null;
  raw: string | null;
  courseId: string | null;
  catalogTitleEn: string | null;
  catalogTitleAr: string | null;
  semester: number | null;
  passStatus: PassStatus;
  passBasis: string | null;
  warnings: NoteMessage[];
}

export interface EligibilityPreviewItem {
  rowId: string;
  eligible: boolean;
  exclusionReasons: NoteMessage[];
}

export interface PlacementRecommendation {
  year: number;
  nameAr: string;
  basis: string;
  preliminary: boolean;
  noteAr: string;
}

export interface EvidenceSource {
  label?: string;
  url?: string | null;
  term?: string | null;
}

export interface TopicEvidence {
  source_id: string;
  locator?: string;
  pages?: number[];
  lecture?: string;
  source?: EvidenceSource;
}

export interface ComparisonTopic {
  topicId: string;
  nameEn: string;
  nameAr: string;
  importance: TopicImportance | null;
  targetEvidence?: TopicEvidence[];
  sourceEvidence?: TopicEvidence[];
}

export interface CourseComparison {
  sourceCourseId: string;
  sourceCode: string;
  coveragePct: number;
  matchedWeight: number;
  totalWeight: number;
  status: MatchStatus;
  matchedTopics: ComparisonTopic[];
  missingTopics: ComparisonTopic[];
}

export interface MissingCoreTopic {
  topicId: string;
  nameEn: string;
  nameAr: string;
}

export interface ReportCard {
  targetId: string;
  targetNameEn: string;
  targetNameAr: string;
  semester: number;
  status: MatchStatus;
  sourceCourseId: string | null;
  sourceCode: string | null;
  coveragePct: number | null;
  assigned: CourseComparison | null;
  bestComparison: CourseComparison | null;
  alternatives: CourseComparison[];
  conflict: boolean;
  sourceHasCloseTargets: boolean;
  reasonCodes: string[];
  explanationAr: string;
  missingCoreTopics: MissingCoreTopic[];
  excludedTargetEvidence: Array<{
    topicId: string;
    nameEn: string;
    nameAr: string;
    importance: TopicImportance | null;
    matchingPolicy: string;
  }>;
  excludedTargetTopicIds: string[];
  conflictNotes: Array<{ kind: string; detailEn: string; affectsStatus: boolean }>;
  warnings: Array<{ code: string; topicIds: string[] }>;
}

export interface ConfirmedCourse {
  courseId: string;
  code: string;
  nameEn: string;
  nameAr: string;
  semester: number | null;
  grade: string | null;
  rowId: string | null;
  rowSource: RowSource;
  passBasis: string | null;
}

export interface ExcludedRow {
  rowId: string | null;
  code: string | null;
  title: string | null;
  grade: string | null;
  exclusionReasons: NoteMessage[];
}

export type StatusCounts = Record<MatchStatus, number>;

export interface AssessmentReport {
  assessmentId: string;
  createdAt: string;
  completedAt: string;
  rulesVersion: string;
  thresholdsProvisional: boolean;
  isDemoTranscript: boolean;
  disclaimerEn: string;
  disclaimerAr: string;
  targetCount: number;
  assignedCount: number;
  statusCounts: StatusCounts;
  confirmedCourses: ConfirmedCourse[];
  excludedRows: ExcludedRow[];
  cards: ReportCard[];
}

export interface AssessmentDetail {
  id: string;
  status: AssessmentState;
  source: AssessmentSource;
  filename: string | null;
  createdAt: string;
  completedAt: string | null;
  rulesVersion: string | null;
  extractedRows: ExtractedRow[];
  confirmedRows: unknown[] | null;
  report: AssessmentReport | null;
  placement: PlacementRecommendation | null;
  eligibilityPreview: EligibilityPreviewItem[] | null;
}

export interface AssessmentListItem {
  id: string;
  status: AssessmentState;
  source: AssessmentSource;
  filename: string | null;
  createdAt: string;
  completedAt: string | null;
  rulesVersion: string | null;
  rowCount: number;
  confirmedCourseCount: number | null;
  assignedCount: number | null;
  statusCounts: StatusCounts | null;
}

export interface AiCourseInsight {
  targetId: string;
  targetNameAr: string;
  status: MatchStatus;
  sourceCode: string | null;
  coveragePct: number | null;
  missingCoreTopics: MissingCoreTopic[];
  explanationAr: string;
  topicAdviceAr: string;
}

export interface AiInsights {
  source: "NVIDIA_AI" | "LOCAL_FALLBACK";
  aiPending: boolean;
  model: string | null;
  promptVersion: string | null;
  generatedAt: string | null;
  assessmentId: string;
  disclaimerAr: string;
  summaryAr: string;
  nextStepsAr: string[];
  courses: AiCourseInsight[];
}

/* View models used across pages */
export interface ReportRecordView {
  id: string;
  reference: string;
  createdAt: string;
  sourceUniversity: string;
  sourceShort: string;
  sourceProgram: string;
  targetUniversity: string;
  targetProgram: string;
  state: AssessmentState;
  assignedCount: number | null;
}

export interface ManualRowInput {
  id: string;
  original?: { code: string; title: string; grade: string };
  code: string;
  title: string;
  grade: string;
  semester: number | null;
  passStatus: PassStatus;
  notes: string[];
}
