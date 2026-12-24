import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import { gradeStatus } from "../../api/assessments";
import { EmptyState } from "../../components/EmptyState";
import { PassStatusBadge } from "../../components/StatusBadge";
import { useToast } from "../../hooks/useToast";
import type { ManualRowInput, PassStatus } from "../../types/api";

const GRADES = ["AA", "BA", "BB", "CB", "CC", "DC", "DD", "FD", "FF", "S", "U"];

const needsFix = (r: ManualRowInput) => !r.code || !r.title || !r.grade || r.passStatus === "UNKNOWN";

interface ManualCourseEditorProps {
  rows: ManualRowInput[];
  onChange: (rows: ManualRowInput[]) => void;
  submitting: boolean;
  errorMessage: string;
  onStartMatching: () => void;
}

export function ManualCourseEditor({
  rows,
  onChange,
  submitting,
  errorMessage,
  onStartMatching,
}: ManualCourseEditorProps) {
  const { showToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [grade, setGrade] = useState("");
  const [passStatus, setPassStatus] = useState<PassStatus>("UNKNOWN");
  const [codeError, setCodeError] = useState("");
  const codeInputRef = useRef<HTMLInputElement>(null);

  const badCount = rows.filter(needsFix).length;
  const completeCount = rows.length - badCount;

  useEffect(() => {
    if (modalOpen) {
      window.setTimeout(() => codeInputRef.current?.focus(), 0);
    }
  }, [modalOpen]);

  const openModal = (row: ManualRowInput | null) => {
    setEditingId(row ? row.id : null);
    setCode(row?.code ?? "");
    setTitle(row?.title ?? "");
    setGrade(row?.grade ?? "");
    setPassStatus(row?.passStatus ?? "UNKNOWN");
    setCodeError("");
    setModalOpen(true);
  };

  const handleGradeChange = (nextGrade: string) => {
    setGrade(nextGrade);
    const known = gradeStatus(nextGrade);
    if (known) setPassStatus(known);
  };

  const handleSaveRow = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, "");
    const duplicate = cleanCode && rows.some((r) => r.id !== editingId && r.code === cleanCode);
    if (duplicate) {
      setCodeError("هذا الرمز موجود في القائمة. عدّل السطر الموجود بدلاً من تكراره.");
      codeInputRef.current?.focus();
      return;
    }

    const cleanTitle = title.trim();
    const nextRows = [...rows];
    if (editingId) {
      const idx = nextRows.findIndex((r) => r.id === editingId);
      if (idx >= 0) {
        const prev = nextRows[idx]!;
        nextRows[idx] = {
          ...prev,
          code: cleanCode,
          title: cleanTitle,
          grade,
          passStatus,
          semester: prev.code !== cleanCode ? null : prev.semester,
          notes: prev.code !== cleanCode || prev.title !== cleanTitle ? [] : prev.notes,
        };
      }
      showToast("تم حفظ المقرر");
    } else {
      nextRows.push({
        id: `row-new-${Date.now()}`,
        code: cleanCode,
        title: cleanTitle,
        grade,
        passStatus,
        semester: null,
        notes: [],
      });
      showToast("تمت إضافة المقرر");
    }
    onChange(nextRows);
    setModalOpen(false);
  };

  const handleRemoveRow = (idx: number) => {
    const removed = rows[idx];
    if (!removed) return;
    const next = rows.filter((_, i) => i !== idx);
    onChange(next);
    showToast(`تم حذف ${removed.code || "المقرر"}`, {
      label: "تراجع",
      run: () => {
        const restored = [...next];
        restored.splice(idx, 0, removed);
        onChange(restored);
      },
    });
  };

  const knownPass = gradeStatus(grade);
  const gradeOptions = grade && !GRADES.includes(grade) ? [grade, ...GRADES] : GRADES;

  return (
    <div id="manual" className="space-y-6 animate-card">
      {/* Clear unverified student-entered banner */}
      <div className="flex gap-4 rounded-card border border-line bg-warning-mist p-5 text-warning-ink">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">إدخال يدوي غير موثق (بيانات أدخلها الطالب)</p>
          <p className="mt-1 leading-7">
            أضف مقررات السنة الأولى التي نجحت فيها في METU. تظهر في التقرير بوضوح على أنها بيانات أدخلها
            الطالب ولم توثَّق بكشف علامات مرفق.
          </p>
        </div>
      </div>

      {/* Summary counters */}
      <dl className="card grid grid-cols-3 divide-x divide-x-reverse divide-line">
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">مدخلة</dt>
          <dd className="num text-right text-3xl font-bold text-navy">{rows.length}</dd>
        </div>
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">مكتملة</dt>
          <dd className="num text-right text-3xl font-bold text-emerald-dark">{completeCount}</dd>
        </div>
        <div className="p-4 sm:px-6">
          <dt className="text-sm text-ink-mid">تحتاج إلى تصحيح</dt>
          <dd className="num text-right text-3xl font-bold text-warning-ink">{badCount}</dd>
        </div>
      </dl>

      {/* Editable manual table */}
      <div className="card overflow-hidden">
        {rows.length ? (
          <table className="records">
            <thead>
              <tr>
                <th scope="col">رمز المقرر</th>
                <th scope="col">اسم المقرر</th>
                <th scope="col">العلامة</th>
                <th scope="col">الفصل</th>
                <th scope="col">النتيجة</th>
                <th scope="col">
                  <span className="sr-only">الإجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={r.id} data-row-id={r.id} className={needsFix(r) ? "bg-warning-mist/60" : ""}>
                  <td data-label="رمز المقرر">
                    {r.code ? (
                      <span className="en font-semibold text-navy">{r.code}</span>
                    ) : (
                      <span className="font-medium text-warning-ink">غير مكتمل</span>
                    )}
                  </td>
                  <td className="wide" data-label="اسم المقرر">
                    {r.title ? (
                      <span className="en">{r.title}</span>
                    ) : (
                      <span className="font-medium text-warning-ink">غير مكتمل</span>
                    )}
                    {r.notes.map((n) => (
                      <span key={n} className="block text-sm text-warning-ink">
                        {n}
                      </span>
                    ))}
                  </td>
                  <td data-label="العلامة">
                    {r.grade ? (
                      <span className="en font-semibold">{r.grade}</span>
                    ) : (
                      <span className="font-medium text-warning-ink">غير مكتمل</span>
                    )}
                  </td>
                  <td data-label="الفصل">
                    {r.semester === 1 ? "الأول" : r.semester === 2 ? "الثاني" : "—"}
                  </td>
                  <td data-label="النتيجة">
                    <PassStatusBadge status={r.passStatus} />
                  </td>
                  <td className="wide md:text-left">
                    <span className="inline-flex">
                      <button
                        type="button"
                        className="btn-icon"
                        data-edit
                        aria-label={`تعديل ${r.code || "المقرر"}`}
                        onClick={() => openModal(r)}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn-icon is-danger"
                        data-remove
                        aria-label={`حذف ${r.code || "المقرر"}`}
                        onClick={() => handleRemoveRow(idx)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState
            title="لا توجد مقررات مدخلة بعد"
            description="أضف المقررات التي نجحت فيها يدوياً، أو ارفع كشف العلامات لنقرأها مباشرة منه."
            action={
              <Link className="btn btn-secondary" to="/new-assessment#upload">
                رفع كشف العلامات
              </Link>
            }
          />
        )}

        <div className="border-t border-line p-3">
          <button type="button" id="add-course" className="btn btn-quiet" onClick={() => openModal(null)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>إضافة مقرر</span>
          </button>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link className="btn btn-secondary" to="/new-assessment#upload">
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
          <span>رجوع</span>
        </Link>

        <p className="text-sm text-warning-ink sm:mr-auto" role="status">
          {errorMessage || (badCount > 0 ? "صحّح المقررات غير المكتملة لتتمكن من المتابعة." : "")}
        </p>

        <button
          id="start-matching"
          type="button"
          className="btn btn-primary"
          disabled={!rows.length || badCount > 0 || submitting}
          onClick={onStartMatching}
        >
          تأكيد المقررات وبدء المطابقة
        </button>
      </div>

      {/* Course Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-navy/50 p-4 animate-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="course-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <form
            id="course-form"
            className="max-h-full w-full max-w-[540px] space-y-5 overflow-y-auto overscroll-contain rounded-panel bg-surface p-6 shadow-lift sm:p-8 animate-modal"
            noValidate
            onSubmit={handleSaveRow}
          >
            <h2 id="course-dialog-title" className="text-xl font-semibold text-navy">
              {editingId ? "تعديل المقرر" : "إضافة مقرر"}
            </h2>

            <div>
              <label className="field-label" htmlFor="manual-code">
                رمز المقرر
              </label>
              <input
                ref={codeInputRef}
                id="manual-code"
                className="input en text-right"
                type="text"
                autoComplete="off"
                placeholder="MATH260"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (codeError) setCodeError("");
                }}
                aria-invalid={Boolean(codeError)}
              />
              {codeError && (
                <p className="field-error">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{codeError}</span>
                </p>
              )}
            </div>

            <div>
              <label className="field-label" htmlFor="manual-title">
                اسم المقرر بالإنكليزية
              </label>
              <input
                id="manual-title"
                className="input en text-right"
                type="text"
                autoComplete="off"
                placeholder="Basic Linear Algebra"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label className="field-label" htmlFor="manual-grade">
                  العلامة
                </label>
                <select
                  id="manual-grade"
                  className="input"
                  value={grade}
                  onChange={(e) => handleGradeChange(e.target.value)}
                >
                  <option value="">اختر</option>
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="field-label" htmlFor="manual-pass">
                  النتيجة
                </label>
                <select
                  id="manual-pass"
                  className="input"
                  value={passStatus}
                  disabled={Boolean(knownPass)}
                  onChange={(e) => setPassStatus(e.target.value as PassStatus)}
                >
                  <option value="PASSED">ناجح</option>
                  <option value="FAILED">راسب</option>
                  <option value="UNKNOWN">غير محدد</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                إلغاء
              </button>
              <button type="submit" className="btn btn-primary">
                حفظ المقرر
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
