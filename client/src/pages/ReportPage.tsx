import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  FilePlus2,
  Globe,
  Info,
  Pencil,
  Printer,
} from "lucide-react";
import { getAssessment, toReportRecordView } from "../api/assessments";
import { getCatalogSummary, type CatalogSummary } from "../api/catalog";
import { ApiError } from "../api/client";
import { EmptyState } from "../components/EmptyState";
import { EqualsBar } from "../components/EqualsBar";
import { ReportSkeleton } from "../components/Skeleton";
import { AiInsightsSection } from "../features/reports/AiInsightsSection";
import { CourseCard } from "../features/reports/CourseCard";
import { CourseDetailDrawer } from "../features/reports/CourseDetailDrawer";
import { PlacementCard } from "../features/reports/PlacementCard";
import { SummaryDonut } from "../features/reports/SummaryDonut";
import { useAuth } from "../hooks/useAuth";
import { AppShell } from "../layouts/AppShell";
import type { AssessmentDetail, MatchStatus, ReportCard } from "../types/api";
import {
  formatDateAr,
  MATCH_STATUS_META,
  MATCH_STATUS_ORDER,
  OFFICIAL_DISCLAIMER_AR,
} from "../utils/format";

export function ReportPage() {
  const { id: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const id = paramId || searchParams.get("id") || "";
  const navigate = useNavigate();
  const { student } = useAuth();

  const [assessment, setAssessment] = useState<AssessmentDetail | null>(null);
  const [catalog, setCatalog] = useState<CatalogSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filter, setFilter] = useState<"ALL" | MatchStatus>("ALL");
  const [selectedCard, setSelectedCard] = useState<ReportCard | null>(null);

  useEffect(() => {
    document.title = "تقرير المعادلة الأكاديمية | عادل";
  }, []);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);
    setLoadError(null);
    setFilter("ALL");
    setSelectedCard(null);

    Promise.all([getAssessment(id), getCatalogSummary()])
      .then(([data, cat]) => {
        if (!active) return;
        if (!data.report) {
          navigate(`/confirm-courses?id=${encodeURIComponent(id)}`, { replace: true });
          return;
        }
        setAssessment(data);
        setCatalog(cat);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(err instanceof Error ? err.message : "تعذّر تحميل التقرير.");
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, navigate]);

  const sourceNames = useMemo(() => {
    if (!assessment?.report) return {};
    return Object.fromEntries(assessment.report.confirmedCourses.map((c) => [c.courseId, c.nameEn]));
  }, [assessment]);

  const record = useMemo(() => {
    if (!assessment || !catalog || !assessment.report) return null;
    return toReportRecordView(
      {
        id: assessment.id,
        createdAt: assessment.createdAt,
        completedAt: assessment.completedAt,
        status: assessment.status,
        assignedCount: assessment.report.assignedCount,
      },
      catalog,
    );
  }, [assessment, catalog]);

  const isManual = useMemo(
    () => Boolean(assessment?.report?.confirmedCourses.some((c) => c.rowSource === "STUDENT_ENTERED")),
    [assessment],
  );

  if (loading) {
    return (
      <AppShell activeNav="reports">
        <ReportSkeleton />
      </AppShell>
    );
  }

  if (notFound || !assessment || !assessment.report || !record) {
    return (
      <AppShell activeNav="reports">
        <h1 className="sr-only">تقرير المعادلة الأكاديمية</h1>
        <div className="card">
          <EmptyState
            title="لم نجد هذا التقرير"
            description="قد يكون الرابط غير صحيح. افتح التقرير من صفحة تقاريري."
            action={
              <Link className="btn btn-primary" to="/reports">
                تقاريري
              </Link>
            }
          />
        </div>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell activeNav="reports">
        <div className="card">
          <EmptyState
            title="تعذّر تحميل التقرير"
            description={loadError}
            action={
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                إعادة المحاولة
              </button>
            }
          />
        </div>
      </AppShell>
    );
  }

  const report = assessment.report;
  const visibleCards =
    filter === "ALL" ? report.cards : report.cards.filter((c) => c.status === filter);

  return (
    <AppShell activeNav="reports">
      <div id="report" className="animate-fade">
        {/* Report Hero */}
        <section className="hero p-6 sm:p-8 print:p-5">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="eyebrow">تقريرك الأكاديمي صار جاهزاً</p>
              <h1 className="text-[28px] leading-[1.4] sm:text-[34px]">تقرير المعادلة الأكاديمية</h1>

              <div className="mt-3 flex flex-wrap gap-2">
                <p className="inline-flex items-center gap-2 rounded-full bg-warning-mist px-4 py-1.5 text-sm font-semibold text-warning-ink">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    تقرير مبدئي غير رسمي{report.isDemoTranscript ? "، من كشف تجريبي" : ""}
                  </span>
                </p>

                {isManual && (
                  <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold text-white">
                    <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>بيانات أدخلها الطالب، غير موثقة بكشف</span>
                  </p>
                )}
              </div>
            </div>

            <div className="no-print flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-on-navy"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>طباعة التقرير</span>
              </button>
              <Link className="btn btn-light" to="/new-assessment">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>تحقق جديد</span>
              </Link>
            </div>
          </div>

          {/* Journey */}
          <div className="my-8 print:my-4 grid items-center gap-6 md:grid-cols-[1fr_minmax(160px,280px)_1fr]">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-card bg-white/10">
                <Globe className="h-7 w-7" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-white/75">من</p>
                <p className="en text-right text-xl font-bold">{record.sourceShort}</p>
                <p className="en text-right text-white/80">{record.sourceProgram}</p>
              </div>
            </div>

            <div className="flex items-center gap-3" aria-hidden="true">
              <span className="h-3 w-3 shrink-0 rounded-full border-2 border-white" />
              <span className="flex-1 border-t-2 border-dashed border-white/60" />
              <ArrowLeft className="h-6 w-6 shrink-0" />
            </div>

            <div className="flex items-center gap-4 md:flex-row-reverse">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-card bg-emerald-dark">
                <Building2 className="h-7 w-7" aria-hidden="true" />
              </span>
              <div className="min-w-0 md:text-left">
                <p className="text-sm text-white/75">إلى</p>
                <p className="text-xl font-bold">{record.targetUniversity}</p>
                <p className="text-white/80">{record.targetProgram}</p>
              </div>
            </div>
          </div>

          {/* Facts */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/15 pt-6 lg:grid-cols-4">
            <div>
              <dt className="text-sm text-white/75">الطالب</dt>
              <dd className="font-semibold">{student?.fullName || "—"}</dd>
            </div>
            <div>
              <dt className="text-sm text-white/75">الرقم المرجعي</dt>
              <dd className="en num font-semibold">{record.reference}</dd>
            </div>
            <div>
              <dt className="text-sm text-white/75">تاريخ التقرير</dt>
              <dd className="font-semibold">{formatDateAr(record.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-white/75">المقررات المؤكدة</dt>
              <dd className="num font-semibold">{report.confirmedCourses.length}</dd>
            </div>
          </dl>
        </section>

        {/* Automatic Preliminary Year Recommendation */}
        <PlacementCard placement={assessment.placement} />

        {/* Summary Donut & Status Counts */}
        <SummaryDonut
          total={report.targetCount}
          assignedCount={report.assignedCount}
          statusCounts={report.statusCounts}
          targetUniversity={record.targetUniversity}
        />

        {/* Course Cards grouped by semester */}
        <section className="mt-10 print:mt-0 print:break-before-page" aria-labelledby="results-title">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="results-title" className="section-title !text-2xl">
                نتائج المقررات
              </h2>
              <p className="mt-1 text-sm text-ink-mid">
                الشريط الجانبي الملوّن يعني وجود مقرر مقابل مقترح، ولونه يعبّر عن حالته. البطاقة المتقطّعة تعرض أقرب مقارنة ضعيفة فقط.
              </p>
            </div>
            <div className="flex items-center gap-3 text-sm text-ink-mid">
              <div className="w-12" aria-hidden="true">
                <EqualsBar pct={65} tone="warning" />
              </div>
              <span>الأعلى هو المطلوب، والأسفل هو الموثّق من دراستك</span>
            </div>
          </div>

          {/* Filter chips */}
          <div className="no-print mb-6 flex flex-wrap gap-2" role="group" aria-label="تصفية حسب الحالة">
            <button
              type="button"
              className="chip"
              aria-pressed={filter === "ALL"}
              onClick={() => setFilter("ALL")}
            >
              <span>الكل</span>
              <span className="num">{report.targetCount}</span>
            </button>
            {MATCH_STATUS_ORDER.filter((k) => report.statusCounts[k] > 0).map((status) => (
              <button
                key={status}
                type="button"
                className="chip"
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
              >
                <span>{MATCH_STATUS_META[status].label}</span>
                <span className="num">{report.statusCounts[status]}</span>
              </button>
            ))}
          </div>

          {[1, 2].map((semester) => {
            const semesterCards = visibleCards.filter((c) => c.semester === semester);
            if (!semesterCards.length) return null;
            return (
              <section key={semester} className="mb-8" data-semester={semester}>
                <h3 className="mb-4 flex items-center gap-3 text-lg font-semibold text-navy">
                  <span>الفصل {semester === 1 ? "الأول" : "الثاني"}</span>
                  <span className="h-px flex-1 bg-line" aria-hidden="true" />
                </h3>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {semesterCards.map((card) => (
                    <CourseCard
                      key={card.targetId}
                      card={card}
                      onOpenDetails={(c) => setSelectedCard(c)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </section>

        {/* Excluded rows */}
        {report.excludedRows.length > 0 && (
          <section className="card mb-8 p-6" aria-labelledby="excluded-title">
            <h2 id="excluded-title" className="section-title mb-3">
              مقررات لم تدخل في المقارنة
            </h2>
            <ul className="space-y-3">
              {report.excludedRows.map((row, idx) => (
                <li key={`${row.rowId || row.code || idx}`} className="border-b border-line pb-3 last:border-b-0 last:pb-0">
                  <strong className="en font-semibold text-navy">{row.code || "—"}</strong>{" "}
                  <span className="en text-ink">{row.title || ""}</span>
                  <span className="mt-0.5 block text-sm text-ink-mid">
                    {row.exclusionReasons.map((r) => r.messageAr).join(" ")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Async AI Insights */}
        <AiInsightsSection assessmentId={assessment.id} />

        {/* Academic Disclaimer */}
        <aside
          className="flex gap-4 rounded-card border border-line bg-surface p-5 shadow-card"
          aria-label="تنبيه أكاديمي"
        >
          <Info className="mt-1 h-5 w-5 shrink-0 text-navy" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold leading-8 text-navy">{OFFICIAL_DISCLAIMER_AR}</p>
            <p className="text-sm leading-7 text-ink-mid">{report.disclaimerAr}</p>
            {report.thresholdsProvisional && (
              <p className="text-sm text-ink-soft">
                حدود تصنيف النتائج مبدئية، وقد تتغير بعد مراجعة الكلية المختصة.
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* Course Detail Slide-Over Drawer */}
      <CourseDetailDrawer
        card={selectedCard}
        sourceNames={sourceNames}
        onClose={() => setSelectedCard(null)}
      />
    </AppShell>
  );
}
