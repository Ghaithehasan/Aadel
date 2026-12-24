import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, FilePlus2, Search, X } from "lucide-react";
import { listAssessments } from "../api/assessments";
import { EmptyState } from "../components/EmptyState";
import { ReportsTable } from "../components/ReportsTable";
import { TableSkeleton } from "../components/Skeleton";
import { AppShell } from "../layouts/AppShell";
import type { ReportRecordView } from "../types/api";
import { arabicCount } from "../utils/format";

export function HistoryPage() {
  const [all, setAll] = useState<ReportRecordView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    document.title = "تقاريري | عادل";
  }, []);

  useEffect(() => {
    let active = true;
    listAssessments()
      .then((rows) => {
        if (active) setAll(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "تعذّر تحميل التقارير.");
      });
    return () => {
      active = false;
    };
  }, []);

  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const filtered = useMemo(() => {
    if (!all) return [];
    const q = query.trim().toLowerCase();
    return all.filter((r) => {
      const hay = [r.reference, r.sourceUniversity, r.sourceShort, r.targetUniversity]
        .join(" ")
        .toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (dateFrom && r.createdAt < dateFrom) return false;
      if (dateTo && r.createdAt > dateTo) return false;
      return true;
    });
  }, [all, query, dateFrom, dateTo]);

  const hasFilters = Boolean(query.trim() || dateFrom || dateTo);

  const resetFilters = () => {
    setQuery("");
    setDateFrom("");
    setDateTo("");
  };

  return (
    <AppShell activeNav="reports">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="page-title">تقاريري</h1>
        <Link className="btn btn-primary" to="/new-assessment">
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>تحقق جديد</span>
        </Link>
      </div>

      {/* Search & Date filters */}
      <section
        className="card mb-6 grid items-start gap-4 p-5 md:grid-cols-[1fr_180px_180px]"
        aria-label="البحث والتصفية"
      >
        <div>
          <label className="field-label" htmlFor="report-search">
            بحث
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute right-4 top-3.5 h-5 w-5 text-ink-soft"
              aria-hidden="true"
            />
            <input
              id="report-search"
              type="search"
              className="input pr-12"
              placeholder="الرقم المرجعي أو اسم الجامعة"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="date-from">
            من تاريخ
          </label>
          <input
            id="date-from"
            type="date"
            className="input"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="date-to">
            إلى تاريخ
          </label>
          <input
            id="date-to"
            type="date"
            className="input"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-invalid={invalidDateRange}
            aria-describedby={invalidDateRange ? "date-to-error" : undefined}
          />
          {invalidDateRange && (
            <p className="field-error" id="date-to-error">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>اختر تاريخ نهاية بعد تاريخ البداية.</span>
            </p>
          )}
        </div>
      </section>

      <div className="mb-3 flex min-h-[44px] items-center justify-between">
        <p className="text-ink-mid" role="status">
          {all && all.length > 0
            ? arabicCount(filtered.length, "تقرير", "تقريران", "تقارير", "تقريراً")
            : ""}
        </p>
        {hasFilters && (
          <button type="button" className="btn btn-quiet !px-3" onClick={resetFilters}>
            <X className="h-4 w-4" aria-hidden="true" />
            <span>مسح التصفية</span>
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {error ? (
          <EmptyState
            title="تعذّر تحميل التقارير"
            description={error}
            action={
              <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                إعادة المحاولة
              </button>
            }
          />
        ) : all === null ? (
          <TableSkeleton rows={5} />
        ) : filtered.length > 0 ? (
          <div className="animate-fade">
            <ReportsTable rows={filtered} />
          </div>
        ) : all.length > 0 ? (
          <EmptyState
            title="لا توجد نتائج مطابقة"
            description="جرّب رقماً مرجعياً آخر أو وسّع الفترة الزمنية."
            action={
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                مسح التصفية
              </button>
            }
          />
        ) : (
          <EmptyState
            title="لم تنشئ أي تقرير بعد"
            description="ابدأ تحققاً جديداً وارفع كشف علاماتك ليظهر تقريرك الأول هنا."
            action={
              <Link className="btn btn-primary" to="/new-assessment">
                ابدأ التحقق الآن
              </Link>
            }
          />
        )}
      </div>
    </AppShell>
  );
}
