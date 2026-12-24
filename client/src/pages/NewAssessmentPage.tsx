import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  FileX2,
  Globe,
  Info,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { uploadTranscript } from "../api/assessments";
import { getAssessmentOptions } from "../api/catalog";
import { EmptyState } from "../components/EmptyState";
import { SearchableSelect } from "../components/SearchableSelect";
import { SkeletonBlock } from "../components/Skeleton";
import { Stepper } from "../components/Stepper";
import { AppShell } from "../layouts/AppShell";
import type { AssessmentOptions } from "../types/api";
import { formatFileSize } from "../utils/format";

const MAX_MB = 5;

type DropState =
  | { kind: "empty" }
  | { kind: "ready"; file: File }
  | { kind: "loading"; file: File }
  | { kind: "invalid"; message: string }
  | { kind: "failed"; message: string };

export function NewAssessmentPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const step: 0 | 1 = location.hash === "#upload" ? 1 : 0;

  const [options, setOptions] = useState<AssessmentOptions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sourceUni, setSourceUni] = useState("");
  const [sourceProg, setSourceProg] = useState("");
  const [targetUni, setTargetUni] = useState("");
  const [targetProg, setTargetProg] = useState("");

  const [dropState, setDropState] = useState<DropState>({ kind: "empty" });
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "تحقق جديد | عادل";
  }, []);

  useEffect(() => {
    let active = true;
    getAssessmentOptions()
      .then((opts) => {
        if (!active) return;
        setOptions(opts);
        setSourceUni(opts.sourceUniversities.find((x) => x.available)?.id ?? "");
        setSourceProg(opts.sourcePrograms.find((x) => x.available)?.id ?? "");
        setTargetUni(opts.targetUniversities.find((x) => x.available)?.id ?? "");
        setTargetProg(opts.targetPrograms.find((x) => x.available)?.id ?? "");
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : "تعذّر تحميل بيانات الجامعات.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  const acceptFile = (file: File | undefined) => {
    if (!file || dropState.kind === "loading") return;
    if (!(file.type === "application/pdf" || /\.pdf$/i.test(file.name))) {
      setDropState({ kind: "invalid", message: "هذا الملف ليس بصيغة PDF. اختر كشف العلامات بصيغة PDF." });
      return;
    }
    if (file.size > MAX_MB * 1048576) {
      setDropState({ kind: "invalid", message: `حجم الملف أكبر من ${MAX_MB} ميغابايت. اختر نسخة أصغر.` });
      return;
    }
    if (!file.size) {
      setDropState({ kind: "invalid", message: "الملف فارغ. تحقق منه ثم اختره من جديد." });
      return;
    }
    setDropState({ kind: "ready", file });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    acceptFile(e.dataTransfer.files[0]);
  };

  const handleExtract = async () => {
    if (dropState.kind !== "ready") return;
    const file = dropState.file;
    setDropState({ kind: "loading", file });
    try {
      const assessment = await uploadTranscript(file);
      navigate(`/confirm-courses?id=${encodeURIComponent(assessment.id)}`);
    } catch (err) {
      if (inputRef.current) inputRef.current.value = "";
      setDropState({
        kind: "failed",
        message: err instanceof Error ? err.message : "تعذّر استخراج المقررات من الملف.",
      });
    }
  };

  const goStep = (next: 0 | 1) => {
    navigate(next === 1 ? "/new-assessment#upload" : "/new-assessment");
    window.scrollTo({ top: 0 });
  };

  const busy = dropState.kind === "loading";

  return (
    <AppShell activeNav="assessment">
      <h1 className="mb-6 text-[26px] leading-[1.5] sm:text-[30px]">تحقق أكاديمي جديد</h1>
      <Stepper current={step} />

      {loadError ? (
        <div className="card">
          <EmptyState
            title="تعذّر تحميل بيانات الجامعات"
            description={loadError}
            action={
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                إعادة المحاولة
              </button>
            }
          />
        </div>
      ) : step === 0 ? (
        <section id="step-info" className="animate-card">
          <h2 className="mb-5 text-xl">من أين وإلى أين تنتقل؟</h2>

          {!options ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card space-y-5 p-6">
                <SkeletonBlock className="h-6 w-36" />
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
              </div>
              <div className="card space-y-5 p-6">
                <SkeletonBlock className="h-6 w-36" />
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <div role="group" aria-labelledby="src-title" className="card min-w-0 space-y-5 p-6">
                <h3 id="src-title" className="flex items-center gap-2 text-lg">
                  <Globe className="h-5 w-5 text-emerald-dark" aria-hidden="true" />
                  <span>دراستك الحالية</span>
                </h3>
                <SearchableSelect
                  id="source-university"
                  label="الجامعة المصدر"
                  options={options.sourceUniversities}
                  value={sourceUni}
                  onChange={setSourceUni}
                />
                <SearchableSelect
                  id="source-program"
                  label="البرنامج الدراسي"
                  options={options.sourcePrograms}
                  value={sourceProg}
                  onChange={setSourceProg}
                />
              </div>

              <div role="group" aria-labelledby="dst-title" className="card min-w-0 space-y-5 p-6">
                <h3 id="dst-title" className="flex items-center gap-2 text-lg">
                  <Building2 className="h-5 w-5 text-emerald-dark" aria-hidden="true" />
                  <span>وجهتك</span>
                </h3>
                <SearchableSelect
                  id="target-university"
                  label="الجامعة المستهدفة"
                  options={options.targetUniversities}
                  value={targetUni}
                  onChange={setTargetUni}
                />
                <SearchableSelect
                  id="target-program"
                  label="البرنامج الدراسي"
                  options={options.targetPrograms}
                  value={targetProg}
                  onChange={setTargetProg}
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              id="to-upload"
              className="btn btn-primary w-full sm:w-auto"
              disabled={!options}
              onClick={() => goStep(1)}
            >
              <span>متابعة إلى رفع الكشف</span>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : (
        <section id="step-upload" className="animate-card">
          <h2 className="mb-5 text-xl">كشف العلامات</h2>

          <div className="card p-4 sm:p-6">
            <div
              id="dropzone"
              className={`dropzone ${dragOver ? "is-over" : ""} ${
                dropState.kind === "invalid" || dropState.kind === "failed" ? "is-invalid" : ""
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            >
              <input
                ref={inputRef}
                id="transcript-file"
                className="sr-only"
                type="file"
                accept="application/pdf,.pdf"
                aria-label="اختيار ملف كشف العلامات"
                disabled={busy}
                onChange={(e) => {
                  acceptFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              <div className="flex w-full flex-col items-center" aria-live="polite">
                {dropState.kind === "empty" && (
                  <>
                    <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-emerald-dark shadow-card">
                      <FileText className="h-8 w-8" aria-hidden="true" />
                    </span>
                    <h3 className="text-xl">ارفع كشف علاماتك الجامعي</h3>
                    <p className="mb-6 mt-1 text-ink-mid">
                      اسحب ملف كشف العلامات هنا أو اختره من جهازك.
                    </p>
                    <label htmlFor="transcript-file" className="btn btn-secondary cursor-pointer">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>اختيار ملف</span>
                    </label>
                    <p className="mt-4 text-sm text-ink-mid">ملف PDF واحد، حتى {MAX_MB} ميغابايت.</p>
                  </>
                )}

                {dropState.kind === "ready" && (
                  <div className="card flex w-full max-w-xl flex-wrap items-center gap-4 p-4 text-right">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-field bg-danger-mist text-danger-ink">
                      <FileText className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="en block truncate text-right font-semibold text-navy">
                        {dropState.file.name}
                      </strong>
                      <span className="flex items-center gap-2 text-sm text-ink-mid">
                        <span className="num">{formatFileSize(dropState.file.size)}</span>
                        <span className="flex items-center gap-1 text-success-ink">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>جاهز</span>
                        </span>
                      </span>
                    </span>
                    <span className="flex gap-1">
                      <label htmlFor="transcript-file" className="btn btn-quiet cursor-pointer !px-3">
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>استبدال</span>
                      </label>
                      <button
                        type="button"
                        className="btn btn-quiet !px-3 hover:!bg-danger-mist hover:!text-danger-ink"
                        onClick={() => setDropState({ kind: "empty" })}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>إزالة</span>
                      </button>
                    </span>
                  </div>
                )}

                {dropState.kind === "loading" && (
                  <>
                    <Loader2 className="mb-5 h-10 w-10 animate-spin text-emerald-dark" aria-hidden="true" />
                    <h3 className="text-xl">جارٍ قراءة كشف العلامات</h3>
                    <p className="en mt-1 max-w-full truncate text-ink-mid">{dropState.file.name}</p>
                  </>
                )}

                {dropState.kind === "invalid" && (
                  <>
                    <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-danger-ink shadow-card">
                      <FileX2 className="h-8 w-8" aria-hidden="true" />
                    </span>
                    <h3 className="text-xl">تعذّر قبول الملف</h3>
                    <p className="mb-6 mt-1 text-danger-ink" role="alert">
                      {dropState.message}
                    </p>
                    <label htmlFor="transcript-file" className="btn btn-secondary cursor-pointer">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>اختيار ملف آخر</span>
                    </label>
                  </>
                )}

                {dropState.kind === "failed" && (
                  <>
                    <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-danger-ink shadow-card">
                      <FileX2 className="h-8 w-8" aria-hidden="true" />
                    </span>
                    <h3 className="text-xl">تعذّر استخراج المقررات</h3>
                    <p className="mb-6 mt-1 text-danger-ink" role="alert">
                      {dropState.message}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <label htmlFor="transcript-file" className="btn btn-secondary cursor-pointer">
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        <span>اختيار ملف آخر</span>
                      </label>
                      <Link className="btn btn-primary" to="/confirm-courses">
                        إدخال المقررات يدوياً
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>

            <p className="mt-4 flex items-start gap-2 text-sm text-ink-mid">
              <Info className="mt-1 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                نقرأ المقررات من الملف ولا نحفظ الملف نفسه. يمكنك{" "}
                <a
                  className="font-medium text-emerald-dark underline underline-offset-4"
                  href="/assets/demo/student-transcript.pdf"
                  download
                >
                  تنزيل كشف تجريبي
                </a>
                ، أو{" "}
                <Link
                  className="font-medium text-emerald-dark underline underline-offset-4"
                  to="/confirm-courses"
                >
                  إدخال المقررات يدوياً
                </Link>{" "}
                كبيانات غير موثقة بكشف.
              </span>
            </p>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <button
              type="button"
              id="to-info"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => goStep(0)}
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
              <span>رجوع</span>
            </button>
            <button
              type="button"
              id="extract"
              className="btn btn-primary"
              disabled={dropState.kind !== "ready"}
              onClick={() => void handleExtract()}
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>جارٍ استخراج المقررات</span>
                </>
              ) : (
                <span>استخراج المقررات</span>
              )}
            </button>
          </div>
        </section>
      )}
    </AppShell>
  );
}
