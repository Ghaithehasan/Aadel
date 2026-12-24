import { apiRequest } from "./client";
import { getCatalogSummary, type CatalogSummary } from "./catalog";
import type {
  AiInsights,
  AssessmentDetail,
  AssessmentListItem,
  ManualRowInput,
  PassStatus,
  ReportRecordView,
} from "../types/api";

export const gradeStatus = (grade: string): PassStatus | null => {
  if (["AA", "BA", "BB", "CB", "CC", "DC", "DD", "S"].includes(grade)) return "PASSED";
  if (["FD", "FF", "NA", "U", "W"].includes(grade)) return "FAILED";
  return null;
};

const toLocalDate = (iso: string): string => {
  const d = new Date(iso);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};

export function toReportRecordView(
  item: Pick<AssessmentListItem, "id" | "createdAt" | "completedAt" | "status" | "assignedCount">,
  catalog: CatalogSummary,
): ReportRecordView {
  return {
    id: item.id,
    reference: `AAD-${item.createdAt.slice(0, 4)}-${item.id.slice(0, 6).toUpperCase()}`,
    createdAt: toLocalDate(item.completedAt || item.createdAt),
    sourceUniversity: catalog.source.nameEn,
    sourceShort: catalog.source.id,
    sourceProgram: catalog.sourceProgram.nameEn,
    targetUniversity: catalog.target.nameAr,
    targetProgram: catalog.targetProgram.nameAr,
    state: item.status,
    assignedCount: item.assignedCount,
  };
}

export async function uploadTranscript(file: File): Promise<AssessmentDetail> {
  const form = new FormData();
  form.append("file", file);
  const data = await apiRequest<{ assessment: AssessmentDetail }>("/assessments/upload", { form });
  return data.assessment;
}

export async function getAssessment(id: string): Promise<AssessmentDetail> {
  const data = await apiRequest<{ assessment: AssessmentDetail }>(`/assessments/${encodeURIComponent(id)}`);
  return data.assessment;
}

export async function listAssessments(): Promise<ReportRecordView[]> {
  const [{ assessments }, catalog] = await Promise.all([
    apiRequest<{ assessments: AssessmentListItem[] }>("/assessments"),
    getCatalogSummary(),
  ]);
  return assessments.map((a) => toReportRecordView(a, catalog));
}

/** Confirms an uploaded transcript as a whole. Backend enforces stored rows are untouched. */
export async function confirmUploadedTranscript(
  id: string,
  rowIds: string[],
): Promise<AssessmentDetail> {
  const data = await apiRequest<{ assessment: AssessmentDetail }>(
    `/assessments/${encodeURIComponent(id)}/analyze`,
    {
      body: { rows: rowIds.map((rowId) => ({ rowId, confirmed: true })) },
    },
  );
  return data.assessment;
}

/** Creates (if needed) and analyzes a manual student-entered assessment. */
export async function analyzeManualAssessment(
  id: string | null,
  rows: ManualRowInput[],
): Promise<AssessmentDetail> {
  const passFlag = (r: ManualRowInput) =>
    r.passStatus === "PASSED" && !gradeStatus(r.grade) ? { declaredPassed: true } : {};

  let targetId = id;
  let payloadRows: Array<Record<string, unknown>>;

  if (targetId) {
    payloadRows = rows.map((r) => {
      if (!r.original) {
        return { code: r.code, title: r.title, grade: r.grade, confirmed: true, ...passFlag(r) };
      }
      const changes: Record<string, string> = {};
      if (r.code !== r.original.code) changes.code = r.code;
      if (r.title !== r.original.title) changes.title = r.title;
      if (r.grade !== r.original.grade) changes.grade = r.grade;
      return { rowId: r.id, confirmed: true, ...changes, ...passFlag(r) };
    });
  } else {
    const created = await apiRequest<{ assessment: AssessmentDetail }>("/assessments/manual", {
      body: { rows: rows.map((r) => ({ code: r.code, title: r.title, grade: r.grade })) },
    });
    targetId = created.assessment.id;
    payloadRows = created.assessment.extractedRows.map((row, idx) => ({
      rowId: row.rowId,
      confirmed: true,
      ...passFlag(rows[idx]!),
    }));
  }

  const analyzed = await apiRequest<{ assessment: AssessmentDetail }>(
    `/assessments/${encodeURIComponent(targetId)}/analyze`,
    { body: { rows: payloadRows } },
  );
  return analyzed.assessment;
}

export async function getAssessmentInsights(id: string): Promise<AiInsights> {
  const data = await apiRequest<{ insights: AiInsights }>(
    `/assessments/${encodeURIComponent(id)}/ai-insights`,
  );
  return data.insights;
}

/* Session storage helpers for unsent manual rows only */
const manualKey = (id: string | null) => `aadel.manual.${id || "new"}`;

export function loadDraftManualRows(id: string | null): ManualRowInput[] | null {
  try {
    const raw = sessionStorage.getItem(manualKey(id));
    return raw ? (JSON.parse(raw) as ManualRowInput[]) : null;
  } catch {
    return null;
  }
}

export function saveDraftManualRows(id: string | null, rows: ManualRowInput[]): void {
  try {
    sessionStorage.setItem(manualKey(id), JSON.stringify(rows));
  } catch {
    // ignore storage errors
  }
}

export function clearDraftManualRows(id: string | null): void {
  try {
    sessionStorage.removeItem(manualKey(id));
  } catch {
    // ignore
  }
}
