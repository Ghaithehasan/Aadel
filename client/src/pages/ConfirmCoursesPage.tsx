import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  analyzeManualAssessment,
  clearDraftManualRows,
  confirmUploadedTranscript,
  getAssessment,
  loadDraftManualRows,
  saveDraftManualRows,
} from "../api/assessments";
import { ApiError } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { TableSkeleton } from "../components/Skeleton";
import { Stepper } from "../components/Stepper";
import { AnalysisOverlay } from "../features/assessments/AnalysisOverlay";
import { ManualCourseEditor } from "../features/assessments/ManualCourseEditor";
import { TranscriptReview } from "../features/assessments/TranscriptReview";
import { useToast } from "../hooks/useToast";
import { AppShell } from "../layouts/AppShell";
import type { AssessmentDetail, ExtractedRow, ManualRowInput } from "../types/api";

function toManualRow(r: ExtractedRow): ManualRowInput {
  return {
    id: r.rowId,
    original: { code: r.code || "", title: r.title || "", grade: r.grade || "" },
    code: r.code || "",
    title: r.title || "",
    grade: r.grade || "",
    semester: r.semester,
    passStatus: r.passStatus,
    notes: r.warnings
      .filter((w) => !["UNKNOWN_GRADE", "FAILED_GRADE"].includes(w.code))
      .map((w) => w.messageAr),
  };
}

export function ConfirmCoursesPage() {
  const [params] = useSearchParams();
  const id = params.get("id");
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadedDraft, setUploadedDraft] = useState<AssessmentDetail | null>(null);
  const [manualRows, setManualRows] = useState<ManualRowInput[]>(() =>
    id ? [] : loadDraftManualRows(null) ?? [],
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    document.title = "تأكيد المقررات | عادل";
  }, []);

  useEffect(() => {
    setSubmitError("");
    if (!id) {
      setUploadedDraft(null);
      setManualRows(loadDraftManualRows(null) ?? []);
      setLoading(false);
      setNotFound(false);
      setLoadError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);

    getAssessment(id)
      .then((assessment) => {
        if (!active) return;
        if (assessment.status === "COMPLETED") {
          navigate(`/reports/${encodeURIComponent(id)}`, { replace: true });
          return;
        }
        if (assessment.source === "UPLOAD") {
          setUploadedDraft(assessment);
        } else {
          setUploadedDraft(null);
          const saved = loadDraftManualRows(id);
          setManualRows(saved ?? assessment.extractedRows.map(toManualRow));
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(err instanceof Error ? err.message : "تعذّر تحميل بيانات التحقق.");
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, navigate]);

  const handleManualChange = (next: ManualRowInput[]) => {
    setManualRows(next);
    saveDraftManualRows(id, next);
  };

  const handleConfirmUpload = async () => {
    if (!uploadedDraft) return;
    setSubmitting(true);
    setSubmitError("");
    try {
      const result = await confirmUploadedTranscript(
        uploadedDraft.id,
        uploadedDraft.extractedRows.map((r) => r.rowId),
      );
      navigate(`/reports/${encodeURIComponent(result.id)}`);
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError && err.code === "ASSESSMENT_COMPLETED") {
        navigate(`/reports/${encodeURIComponent(uploadedDraft.id)}`);
        return;
      }
      const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع.";
      setSubmitError(msg);
      showToast(msg);
    }
  };

  const handleStartManual = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const result = await analyzeManualAssessment(id, manualRows);
      clearDraftManualRows(id);
      navigate(`/reports/${encodeURIComponent(result.id)}`);
    } catch (err) {
      setSubmitting(false);
      if (id && err instanceof ApiError && err.code === "ASSESSMENT_COMPLETED") {
        navigate(`/reports/${encodeURIComponent(id)}`);
        return;
      }
      const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع.";
      setSubmitError(msg);
      showToast(msg);
    }
  };

  return (
    <AppShell activeNav="assessment">
      <h1 className="mb-6 text-[26px] leading-[1.5] sm:text-[30px]">تأكيد المقررات</h1>
      <Stepper current={2} />

      {loading ? (
        <div className="card">
          <TableSkeleton rows={6} />
        </div>
      ) : notFound ? (
        <div className="card">
          <EmptyState
            title="لم نجد هذا التحقق"
            description="قد يكون الرابط غير صحيح أو منتهي الصلاحية."
            action={
              <Link className="btn btn-primary" to="/new-assessment">
                تحقق جديد
              </Link>
            }
          />
        </div>
      ) : loadError ? (
        <div className="card">
          <EmptyState
            title="تعذّر تحميل المقررات"
            description={loadError}
            action={
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                إعادة المحاولة
              </button>
            }
          />
        </div>
      ) : uploadedDraft ? (
        <TranscriptReview
          filename={uploadedDraft.filename}
          rows={uploadedDraft.extractedRows}
          eligibilityPreview={uploadedDraft.eligibilityPreview ?? []}
          submitting={submitting}
          errorMessage={submitError}
          onConfirm={() => void handleConfirmUpload()}
        />
      ) : (
        <ManualCourseEditor
          rows={manualRows}
          onChange={handleManualChange}
          submitting={submitting}
          errorMessage={submitError}
          onStartMatching={() => void handleStartManual()}
        />
      )}

      <AnalysisOverlay open={submitting} />
    </AppShell>
  );
}
