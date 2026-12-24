import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { getAssessmentInsights } from "../../api/assessments";
import { SkeletonBlock } from "../../components/Skeleton";
import { ToneBadge } from "../../components/StatusBadge";
import type { AiInsights } from "../../types/api";

const MAX_POLL_ATTEMPTS = 6;
const POLL_INTERVAL_MS = 30_000;

export function AiInsightsSection({ assessmentId }: { assessmentId: string }) {
  const [insights, setInsights] = useState<AiInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [polling, setPolling] = useState(false);
  const attemptRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const load = useCallback(
    async (isInitial: boolean) => {
      if (isInitial) {
        setLoading(true);
        setFailed(false);
      }
      try {
        const data = await getAssessmentInsights(assessmentId);
        if (!mountedRef.current) return;
        setInsights(data);
        setLoading(false);
        setFailed(false);

        if (data.aiPending && attemptRef.current < MAX_POLL_ATTEMPTS) {
          setPolling(true);
          attemptRef.current += 1;
          timerRef.current = window.setTimeout(() => {
            if (mountedRef.current) void load(false);
          }, POLL_INTERVAL_MS);
        } else {
          setPolling(false);
        }
      } catch {
        if (!mountedRef.current) return;
        setLoading(false);
        setPolling(false);
        if (isInitial) setFailed(true);
      }
    },
    [assessmentId],
  );

  useEffect(() => {
    mountedRef.current = true;
    attemptRef.current = 0;
    void load(true);
    return () => {
      mountedRef.current = false;
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [load]);

  return (
    <section
      className="card mb-8 p-6 sm:p-8"
      id="insights"
      aria-labelledby="insights-title"
      aria-live="polite"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="insights-title" className="flex items-center gap-2 text-xl font-semibold text-navy">
          <Sparkles className="h-5 w-5 text-emerald-dark" aria-hidden="true" />
          <span>التحليل الذكي والتوصيات الأكاديمية</span>
        </h2>

        {insights && (
          <ToneBadge
            tone={insights.source === "NVIDIA_AI" ? "info" : "muted"}
            label={
              insights.source === "NVIDIA_AI"
                ? "أُنشئ بالذكاء الاصطناعي"
                : "تحليل محلي من نتائج المطابقة"
            }
            icon={insights.source === "NVIDIA_AI" ? "check" : "info"}
          />
        )}
      </div>

      {loading ? (
        <div className="space-y-3" role="status">
          <p className="flex items-center gap-2 text-sm text-ink-mid">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-dark" aria-hidden="true" />
            <span>نحضّر التوصيات الأكاديمية...</span>
          </p>
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-5/6" />
          <SkeletonBlock className="h-4 w-2/3" />
        </div>
      ) : failed ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink-mid">تعذّر تحميل التوصيات الآن. نتائج التقرير كاملة أعلاه.</p>
          <button
            type="button"
            className="btn btn-secondary no-print"
            onClick={() => {
              attemptRef.current = 0;
              void load(true);
            }}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      ) : insights ? (
        <div>
          <p className="leading-8 text-ink">{insights.summaryAr}</p>

          {insights.nextStepsAr.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-lg font-semibold text-navy">الخطوات المقترحة</h3>
              <ul className="space-y-2">
                {insights.nextStepsAr.map((step, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <Check className="mt-1.5 h-4 w-4 shrink-0 text-emerald-dark" aria-hidden="true" />
                    <span className="flex-1 leading-8">{step}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {insights.courses.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-lg font-semibold text-navy">توصيات لكل مقرر</h3>
              <div className="border-t border-line">
                {insights.courses.map((course) => (
                  <details key={course.targetId} className="group border-b border-line">
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                      <span className="flex-1 font-medium text-navy">{course.targetNameAr}</span>
                      {course.sourceCode && (
                        <span className="en text-sm text-ink-mid">{course.sourceCode}</span>
                      )}
                      <ChevronDown
                        className="h-4 w-4 shrink-0 text-ink-soft transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <div className="space-y-3 pb-4 leading-8">
                      <p>{course.explanationAr}</p>
                      <p className="rounded-card bg-canvas p-4 text-ink-mid">{course.topicAdviceAr}</p>
                    </div>
                  </details>
                ))}
              </div>
            </>
          )}

          {polling && (
            <p className="mt-5 flex items-center gap-2 text-sm text-ink-mid" role="status">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-dark" aria-hidden="true" />
              <span>يعمل الذكاء الاصطناعي على نسخة أوسع، وستظهر هنا تلقائياً.</span>
            </p>
          )}
        </div>
      ) : null}
    </section>
  );
}
