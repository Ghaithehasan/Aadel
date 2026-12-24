import { ALIASES_DATASET_ID, SOURCE_DATASET_ID, TARGET_DATASET_ID, TOPICS_DATASET_ID } from "../catalog.js";
import { AppError, unauthorized } from "../errors.js";
import type { Assessment, AssessmentRepository } from "../repositories/assessment.repository.js";
import type { CatalogRepository } from "../repositories/catalog.repository.js";
import type { AnalyzeInput, ManualInput } from "../schemas/assessment.schemas.js";
import { createCourseResolver, type CourseResolver } from "../transcript/course-resolver.js";
import { isDemoTranscript } from "../transcript/demo-fixture.js";
import { readPdfText } from "../transcript/pdf-text.js";
import { parseTranscript } from "../transcript/transcript-parser.js";
import type { TranscriptLine } from "../transcript/types.js";
import { assertTranscriptUnchanged, buildDraftRows, reviewRows, type DraftSource } from "./eligibility.service.js";
import { recommendPlacement } from "./placement.service.js";
import type { ReportService } from "./report.service.js";

const datasets = {
  sourceId: SOURCE_DATASET_ID,
  targetId: TARGET_DATASET_ID,
  topicsId: TOPICS_DATASET_ID,
  aliasesId: ALIASES_DATASET_ID,
};

const notFound = () => new AppError(404, "ASSESSMENT_NOT_FOUND", "Assessment not found");
const alreadyCompleted = () => new AppError(409, "ASSESSMENT_COMPLETED", "This assessment is already completed and cannot be changed");

// A filename is stored for every upload and never for manual entry.
const sourceOf = (assessment: Assessment): DraftSource => (assessment.filename === null ? "MANUAL" : "UPLOAD");

const isUploadedDraft = (assessment: Assessment) => !assessment.completedAt && sourceOf(assessment) === "UPLOAD";

/** What confirming an uploaded transcript will do with each row, by the same rules as the analysis. */
function previewEligibility({ extractedRows }: Assessment, resolver: CourseResolver) {
  const confirmed = extractedRows.map((row) => ({ rowId: row.rowId, confirmed: true }));
  return reviewRows(extractedRows, confirmed, "UPLOAD", resolver).map(({ rowId, eligible, exclusionReasons }) => ({ rowId, eligible, exclusionReasons }));
}

function present(assessment: Assessment, resolver?: CourseResolver) {
  const { sourceId, targetId, topicsId, aliasesId, ...rest } = assessment;
  return {
    ...rest,
    status: assessment.completedAt ? ("COMPLETED" as const) : ("DRAFT" as const),
    source: sourceOf(assessment),
    datasets: { source: sourceId, target: targetId, topics: topicsId, aliases: aliasesId },
    // Added on reading, so reports saved earlier have it too and stay unchanged in the database.
    placement: assessment.completedAt ? recommendPlacement(targetId) : null,
    eligibilityPreview: resolver && isUploadedDraft(assessment) ? previewEligibility(assessment, resolver) : null,
  };
}

export function createAssessmentService(assessments: AssessmentRepository, catalog: CatalogRepository, reports: ReportService) {
  async function loadResolver() {
    const courses = (await catalog.courses({})).filter((course) => course.datasetId === SOURCE_DATASET_ID);
    if (courses.length === 0) throw new AppError(503, "CATALOG_UNAVAILABLE", "Academic catalogs are not loaded");
    return createCourseResolver(courses);
  }

  async function createDraft(studentId: string, filename: string | null, lines: TranscriptLine[], isDemo: boolean) {
    const resolver = await loadResolver();
    const extractedRows = buildDraftRows(lines, resolver, isDemo);
    try {
      return present(await assessments.createDraft({ studentId, filename, extractedRows, ...datasets }), resolver);
    } catch (error) {
      // The account was deleted while its session was still open.
      if ((error as { constraint?: string }).constraint === "assessments_student_id_fkey") throw unauthorized();
      throw error;
    }
  }

  return {
    async createFromPdf(studentId: string, filename: string, data: Uint8Array) {
      const lines = parseTranscript(await readPdfText(data));
      return createDraft(studentId, filename, lines, isDemoTranscript(lines));
    },

    async createFromRows(studentId: string, input: ManualInput) {
      const lines = input.rows.map((row) => ({
        code: row.code,
        title: row.title,
        grade: row.grade || null,
        lectureHours: row.lectureHours ?? null,
        labHours: row.labHours ?? null,
        raw: null,
      }));
      return createDraft(studentId, null, lines, false);
    },

    async analyze(studentId: string, id: string, input: AnalyzeInput) {
      const draft = await assessments.find(id, studentId);
      if (!draft) throw notFound();
      if (draft.completedAt) throw alreadyCompleted();
      const isCurrent = Object.entries(datasets).every(([key, value]) => draft[key as keyof typeof datasets] === value);
      if (!isCurrent) throw new AppError(409, "DATASET_CHANGED", "The academic data has changed; start a new assessment");

      if (sourceOf(draft) === "UPLOAD") assertTranscriptUnchanged(draft.extractedRows, input.rows);
      const rows = reviewRows(draft.extractedRows, input.rows, sourceOf(draft), await loadResolver());
      if (!rows.some((row) => row.eligible)) {
        throw new AppError(422, "NO_ELIGIBLE_COURSES", "No confirmed course is eligible for matching", { excludedRows: rows });
      }

      const completedAt = new Date();
      const report = await reports.generate({ assessmentId: id, createdAt: draft.createdAt, completedAt, rows });
      const completed = await assessments.complete(id, studentId, {
        confirmedRows: rows.filter((row) => row.confirmed),
        report,
        rulesVersion: report.rulesVersion,
        completedAt,
      });
      if (!completed) throw alreadyCompleted();
      return present(completed);
    },

    list: (studentId: string) => assessments.list(studentId),

    async get(studentId: string, id: string) {
      const assessment = await assessments.find(id, studentId);
      if (!assessment) throw notFound();
      return present(assessment, isUploadedDraft(assessment) ? await loadResolver() : undefined);
    },
  };
}

export type AssessmentService = ReturnType<typeof createAssessmentService>;
