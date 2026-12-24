import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, LockKeyhole, RefreshCw } from "lucide-react";
import { ToneBadge } from "../../components/StatusBadge";
import type { EligibilityPreviewItem, ExtractedRow } from "../../types/api";

interface TranscriptReviewProps {
  filename: string | null;
  rows: ExtractedRow[];
  eligibilityPreview: EligibilityPreviewItem[];
  submitting: boolean;
  errorMessage: string;
  onConfirm: () => void;
}

export function TranscriptReview({
  filename,
  rows,
  eligibilityPreview,
  submitting,
  errorMessage,
  onConfirm,
}: TranscriptReviewProps) {
  const [agreed, setAgreed] = useState(false);

  const records = useMemo(() => {
    const map = new Map(eligibilityPreview.map((item) => [item.rowId, item]));
    return rows.map((row) => {
      const check = map.get(row.rowId);
      const eligible = check?.eligible ?? false;
      const reasonPairs = [...(check?.exclusionReasons ?? []), ...row.warnings];
      const uniqueNotes = [...new Map(reasonPairs.map((n) => [n.code, n.messageAr])).values()];
      return {
        id: row.rowId,
        code: row.code,
        title: row.title || row.raw || "—",
        semester: row.semester,
        grade: row.grade,
        eligible,
        notes: uniqueNotes,
      };
    });
  }, [rows, eligibilityPreview]);

  const eligibleCount = useMemo(() => records.filter((r) => r.eligible).length, [records]);
  const excludedCount = records.length - eligibleCount;

  return (
    <div id="transcript" className="space-y-6 animate-card">
      {/* Subtle read-only lock notice */}
      <div className="flex gap-4 rounded-card border border-line bg-surface p-5 shadow-card">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field bg-navy-mist text-navy">
          <LockKeyhole className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-navy">تم استخراج المقررات من كشف العلامات المرفق.</p>
          <p className="mt-1 leading-7 text-ink-mid">
            حرصاً على سلامة التقييم، لا يمكن تعديل بيانات الكشف. في حال وجود خطأ، يرجى إعادة رفع الكشف الصحيح.
          </p>
          {filename && (
            <p className="mt-2 flex items-center gap-2 text-sm text-ink-mid">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="en min-w-0 truncate">{filename}</span>
            </p>
          )}
        </div>
      </div>

      {/* Counters */}
      <dl className="card grid grid-cols-3 divide-x divide-x-reverse divide-line">
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">مستخرجة</dt>
          <dd className="num text-right text-3xl font-bold text-navy">{records.length}</dd>
        </div>
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">مؤهلة للمقارنة</dt>
          <dd className="num text-right text-3xl font-bold text-emerald-dark">{eligibleCount}</dd>
        </div>
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">لا تدخل في المقارنة</dt>
          <dd className="num text-right text-3xl font-bold text-warning-ink">{excludedCount}</dd>
        </div>
      </dl>

      {/* Strictly read-only table */}
      <div className="card overflow-hidden" id="transcript-rows">
        <table className="records">
          <thead>
            <tr>
              <th scope="col">رمز المقرر</th>
              <th scope="col">اسم المقرر</th>
              <th scope="col">الفصل</th>
              <th scope="col">العلامة</th>
              <th scope="col">الأهلية للمقارنة</th>
              <th scope="col">ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id} data-row-id={r.id}>
                <td data-label="رمز المقرر">
                  {r.code ? (
                    <span className="en font-semibold text-navy">{r.code}</span>
                  ) : (
                    <span className="text-ink-soft">—</span>
                  )}
                </td>
                <td className="wide" data-label="اسم المقرر">
                  <span className="en">{r.title}</span>
                </td>
                <td data-label="الفصل">
                  {r.semester === 1 ? "الأول" : r.semester === 2 ? "الثاني" : <span className="text-ink-soft">—</span>}
                </td>
                <td data-label="العلامة">
                  {r.grade ? (
                    <span className="en font-semibold">{r.grade}</span>
                  ) : (
                    <span className="text-ink-soft">—</span>
                  )}
                </td>
                <td data-label="الأهلية للمقارنة">
                  {r.eligible ? (
                    <ToneBadge tone="success" label="مؤهل" icon="check" />
                  ) : (
                    <ToneBadge tone="warning" label="لا يدخل في المقارنة" icon="minus" />
                  )}
                </td>
                <td className="wide" data-label="ملاحظات">
                  {r.notes.length ? (
                    <div className="space-y-1">
                      {r.notes.map((note) => (
                        <span key={note} className="block text-sm text-warning-ink">
                          {note}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-ink-soft">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Single global confirmation checkbox */}
      <label className="card flex cursor-pointer items-center gap-3 p-5 font-medium transition-colors hover:border-muted">
        <input
          id="transcript-agree"
          type="checkbox"
          className="h-5 w-5 shrink-0 accent-emerald-dark"
          checked={agreed}
          disabled={!eligibleCount || submitting}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        <span>أؤكد أن البيانات المستخرجة مطابقة لكشف العلامات المرفق.</span>
      </label>

      {/* Only two permitted actions: re-upload or confirm & continue */}
      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link className="btn btn-secondary" to="/new-assessment#upload">
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>إعادة رفع كشف العلامات</span>
        </Link>

        <p className="text-sm text-warning-ink sm:mr-auto" role="status">
          {errorMessage ||
            (!eligibleCount
              ? "لا يوجد في هذا الكشف مقرر يمكن إدخاله في المقارنة. ارفع الكشف الصحيح."
              : "")}
        </p>

        <button
          id="confirm-transcript"
          type="button"
          className="btn btn-primary"
          disabled={!agreed || !eligibleCount || submitting}
          onClick={onConfirm}
        >
          تأكيد صحة البيانات والمتابعة
        </button>
      </div>
    </div>
  );
}
