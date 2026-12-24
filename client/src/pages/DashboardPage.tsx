import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Building2, CheckCircle2 } from "lucide-react";
import { getAssessment, listAssessments } from "../api/assessments";
import { EmptyState } from "../components/EmptyState";
import { EqualsBar } from "../components/EqualsBar";
import { ReportsTable } from "../components/ReportsTable";
import { TableSkeleton } from "../components/Skeleton";
import { useAuth } from "../hooks/useAuth";
import { AppShell } from "../layouts/AppShell";
import type { ReportRecordView } from "../types/api";
import { ILLUSTRATIVE_EXAMPLES, MATCH_STATUS_META, type Tone } from "../utils/format";

interface HeroSample {
  sourceCode: string;
  coveragePct: number;
  targetNameAr: string;
  tone?: Tone;
}

export function DashboardPage() {
  const { student } = useAuth();
  const [recent, setRecent] = useState<ReportRecordView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [heroItems, setHeroItems] = useState<HeroSample[]>(ILLUSTRATIVE_EXAMPLES);
  const [heroNote, setHeroNote] = useState("مثال توضيحي");

  const firstName = student?.fullName.trim().split(/\s+/)[0] || "";

  useEffect(() => {
    document.title = "الرئيسية | عادل";
  }, []);

  useEffect(() => {
    let active = true;
    listAssessments()
      .then((rows) => {
        if (!active) return;
        setRecent(rows.slice(0, 5));
        const latest = rows.find((r) => r.state === "COMPLETED" && (r.assignedCount ?? 0) > 0);
        if (latest) {
          getAssessment(latest.id)
            .then((detail) => {
              if (!active || !detail.report) return;
              const top = detail.report.cards
                .filter((c) => c.sourceCode && c.coveragePct != null)
                .sort((a, b) => (b.coveragePct ?? 0) - (a.coveragePct ?? 0))
                .slice(0, 3)
                .map((c) => ({
                  sourceCode: c.sourceCode!,
                  coveragePct: c.coveragePct ?? 0,
                  targetNameAr: c.targetNameAr,
                  tone: MATCH_STATUS_META[c.status].tone,
                }));
              if (top.length > 0) {
                setHeroItems(top);
                setHeroNote("من أحدث تقاريرك");
              }
            })
            .catch(() => {
              // Keep illustrative fallback silently
            });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "تعذّر تحميل التقارير.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell activeNav="dashboard">
      <h1 className="page-title mb-6">
        أَهلاً {firstName}، جاهز لخطوتك الأكاديمية القادمة؟
      </h1>

      {/* Hero banner */}
      <section
        className="hero grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr]"
        aria-labelledby="hero-title"
      >
        <div>
          <p className="eyebrow">ابدأ خطوتك الأكاديمية</p>
          <h2 id="hero-title" className="text-2xl leading-[1.5]">
            اعرف ما الذي تغطيه دراستك قبل أن تنتقل
          </h2>
          <p className="mb-6 mt-3 max-w-lg leading-8 text-white/85">
            ارفع كشف علاماتك وأكّد مقرراتك، ثم نقارن مفاهيم كل مقرر درسته بما تتطلبه جامعة دمشق،
            ونوضح لك الأدلة والسبب وراء كل نتيجة.
          </p>
          <Link className="btn btn-light" to="/new-assessment">
            <span>ابدأ التحقق الآن</span>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div
          className="space-y-4 rounded-card border border-white/10 bg-white/[0.05] p-5"
          role="img"
          aria-label="أمثلة على مقارنة مقررات مع مقررات جامعة دمشق"
        >
          <p className="text-xs font-medium text-white/75">{heroNote}</p>
          {heroItems.map((item) => (
            <div
              key={`${item.sourceCode}-${item.targetNameAr}`}
              className="grid grid-cols-[76px_1fr_76px] items-center gap-4"
            >
              <span className="en text-right text-sm font-semibold text-white">{item.sourceCode}</span>
              <EqualsBar pct={item.coveragePct} tone={item.tone ?? "success"} label={item.targetNameAr} dark />
              <span className="text-sm font-semibold text-white">{item.targetNameAr}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Transfer types */}
      <section className="mt-8 grid gap-6 md:grid-cols-2" aria-label="أنواع النقل">
        <article className="card-interactive flex flex-col p-5 animate-card">
          <svg
            className="h-36 w-full rounded-field bg-emerald-mist"
            viewBox="0 0 440 144"
            fill="none"
            aria-hidden="true"
          >
            <g stroke="#047857" strokeWidth="1.5" opacity=".45">
              <circle cx="330" cy="72" r="52" />
              <ellipse cx="330" cy="72" rx="22" ry="52" />
              <path d="M278 72h104M285 46h90M285 98h90" />
            </g>
            <circle cx="318" cy="46" r="7" fill="#14283F" />
            <path d="M318 46C270 6 170 14 122 66" stroke="#14283F" strokeWidth="2.5" strokeDasharray="5 6" />
            <path
              d="m133 58-12 9 1-15"
              stroke="#14283F"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g fill="#14283F">
              <path d="m100 70 38 18H62z" />
              <path d="M68 92h8v24h-8zM86 92h8v24h-8zM106 92h8v24h-8zM124 92h8v24h-8zM60 119h80v6H60z" />
            </g>
          </svg>
          <div className="mb-1 mt-5 flex items-center justify-between gap-3">
            <h2 className="text-xl">النقل الخارجي</h2>
            <span className="badge tone-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>متاح الآن</span>
            </span>
          </div>
          <p className="mb-5 text-ink-mid">
            تحقق من إمكانية معادلة مقرراتك عند الانتقال من جامعة خارج سوريا إلى جامعة دمشق.
          </p>
          <Link className="btn btn-primary mt-auto w-full" to="/new-assessment">
            ابدأ التحقق
          </Link>
        </article>

        <article className="card flex flex-col p-5 opacity-90 animate-card" aria-disabled="true">
          <svg
            className="h-36 w-full rounded-field bg-muted-mist"
            viewBox="0 0 440 144"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M300 112 250 66l-10-38M250 66l-90 8M300 112 160 74"
              stroke="#94A3B8"
              strokeWidth="2"
              strokeDasharray="5 6"
            />
            <g fill="#fff" stroke="#64748B" strokeWidth="2.5">
              <circle cx="300" cy="112" r="11" />
              <circle cx="250" cy="66" r="11" />
              <circle cx="240" cy="28" r="11" />
              <circle cx="160" cy="74" r="11" />
            </g>
          </svg>
          <div className="mb-1 mt-5 flex items-center justify-between gap-3">
            <h2 className="text-xl">النقل الداخلي</h2>
            <span className="badge tone-muted">قريباً</span>
          </div>
          <p className="mb-5 text-ink-mid">استكشف إمكانية الانتقال بين الجامعات السورية قريباً.</p>
          <ul className="mt-auto grid grid-cols-2 gap-2 text-sm text-ink-mid">
            {["جامعة دمشق", "جامعة حلب", "جامعة حمص", "جامعة اللاذقية"].map((name) => (
              <li key={name} className="flex items-center gap-2 rounded-field bg-canvas px-3 py-2">
                <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      {/* Recent reports */}
      <section className="mt-10" aria-labelledby="recent-title">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="recent-title" className="section-title">
            أحدث التقارير
          </h2>
          <Link className="btn btn-quiet !px-3 text-emerald-dark" to="/reports">
            كل التقارير
          </Link>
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
          ) : recent === null ? (
            <TableSkeleton rows={3} />
          ) : recent.length > 0 ? (
            <div className="animate-fade">
              <ReportsTable rows={recent} />
            </div>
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
      </section>
    </AppShell>
  );
}
