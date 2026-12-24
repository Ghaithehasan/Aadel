import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Info,
  Minus,
  X,
} from "lucide-react";
import { EqualsBar } from "../../components/EqualsBar";
import { MatchStatusBadge } from "../../components/StatusBadge";
import type { ComparisonTopic, ReportCard, TopicEvidence } from "../../types/api";
import {
  arabicCount,
  formatPct,
  REASON_LABELS,
  TOPIC_IMPORTANCE_LABELS,
} from "../../utils/format";

const IMPORTANCE_ORDER: Record<string, number> = {
  CORE: 0,
  SUPPORTING: 1,
  INTRODUCTORY: 2,
};

interface NormalizedTopic {
  topicId: string;
  nameAr: string;
  importance: string;
  covered: boolean;
  evidence: Array<{
    side: "source" | "target";
    label: string;
    locator: string;
    pages?: number[];
    url: string | null;
  }>;
}

function mapEvidence(side: "source" | "target", list?: TopicEvidence[]) {
  return (list ?? []).map((e) => {
    const src = e.source ?? {};
    const url = src.url && /^https?:/.test(src.url) ? src.url : null;
    return {
      side,
      label: src.label || e.source_id,
      locator: e.locator || "",
      pages: e.pages,
      url,
    };
  });
}

function normalizeTopics(card: ReportCard): NormalizedTopic[] {
  const basis = card.assigned || card.bestComparison;
  if (!basis) return [];

  const convert =
    (covered: boolean) =>
    (t: ComparisonTopic): NormalizedTopic => ({
      topicId: t.topicId,
      nameAr: t.nameAr || t.nameEn || t.topicId,
      importance: t.importance || "SUPPORTING",
      covered,
      evidence: [
        ...mapEvidence("source", t.sourceEvidence).slice(0, 3),
        ...mapEvidence("target", t.targetEvidence).slice(0, 2),
      ],
    });

  return [
    ...basis.matchedTopics.map(convert(true)),
    ...basis.missingTopics.map(convert(false)),
  ].sort((a, b) => (IMPORTANCE_ORDER[a.importance] ?? 1) - (IMPORTANCE_ORDER[b.importance] ?? 1));
}

interface CourseDetailDrawerProps {
  card: ReportCard | null;
  sourceNames: Record<string, string>;
  onClose: () => void;
}

export function CourseDetailDrawer({ card, sourceNames, onClose }: CourseDetailDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!card) return;
    document.documentElement.classList.add("overflow-hidden");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    window.setTimeout(() => closeBtnRef.current?.focus(), 0);
    return () => {
      document.documentElement.classList.remove("overflow-hidden");
      document.removeEventListener("keydown", onKey);
    };
  }, [card, onClose]);

  if (!card) return null;

  const basis = card.assigned || card.bestComparison;
  const code = card.sourceCode || card.bestComparison?.sourceCode || null;
  const sourceTitle = basis ? sourceNames[basis.sourceCourseId] || "" : "";
  const coverage = basis ? basis.coveragePct : card.status === "MISSING_INFO" ? null : 0;

  const topics = normalizeTopics(card);
  const shared = topics.filter((t) => t.covered);
  const coreGaps = topics.filter((t) => !t.covered && t.importance === "CORE");
  const otherGaps = topics.filter((t) => !t.covered && t.importance !== "CORE");

  const alternatives = card.alternatives.filter(
    (alt) => !basis || alt.sourceCourseId !== basis.sourceCourseId,
  );
  const knownReasons = card.reasonCodes.filter((k) => REASON_LABELS[k]);

  const renderTopicSection = (
    title: string,
    items: NormalizedTopic[],
    defaultOpen: boolean,
    emptyText: string,
  ) => (
    <details className="mt-6" open={defaultOpen}>
      <summary className="flex min-h-[44px] cursor-pointer items-center justify-between font-semibold text-navy">
        <span>{title}</span>
        <span className="num font-medium text-ink-mid">{items.length}</span>
      </summary>
      {items.length ? (
        <ul className="border-t border-line">
          {items.map((t) => (
            <li key={t.topicId}>
              <details className="group border-b border-line">
                <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
                  <span className={t.covered ? "text-emerald-dark" : "text-warning-ink"}>
                    {t.covered ? (
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Minus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                  <span className="flex-1 font-medium">{t.nameAr}</span>
                  <span className="text-sm text-ink-mid">
                    {TOPIC_IMPORTANCE_LABELS[t.importance] || ""}
                  </span>
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-ink-soft transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="pb-4 pr-7">
                  {t.evidence.length ? (
                    <ul className="space-y-3">
                      {t.evidence.map((ev, idx) => (
                        <li key={`${ev.side}-${idx}`} className="rounded-field bg-canvas/80 p-3 text-sm">
                          <span className="mb-0.5 block text-xs font-medium text-ink-soft">
                            {ev.side === "source" ? "الجامعة المصدر" : "جامعة دمشق"}
                          </span>
                          <span className="block text-right font-medium text-navy" dir="auto">
                            {ev.label}
                          </span>
                          {ev.locator && (
                            <span className="block text-right text-ink-mid" dir="auto">
                              {ev.locator}
                            </span>
                          )}
                          {ev.pages && ev.pages.length > 0 && (
                            <span className="block text-ink-mid">
                              الصفحات <span className="num">{ev.pages.join(", ")}</span>
                            </span>
                          )}
                          {ev.url ? (
                            <a
                              className="mt-1 inline-flex min-h-[32px] items-center gap-1 font-medium text-emerald-dark underline underline-offset-4"
                              href={ev.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <span>فتح المصدر</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : ev.side === "target" ? (
                            <span className="block text-xs text-ink-soft">
                              لا يوجد رابط عام لهذا الملف.
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink-mid">لا يوجد مرجع متاح لهذا المفهوم.</p>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-mid">{emptyText}</p>
      )}
    </details>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-navy/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="h-full w-full overflow-y-auto overscroll-contain bg-surface shadow-lift sm:w-[600px] animate-drawer">
        {/* Drawer Hero */}
        <div className="hero !rounded-none px-6 pb-7 pt-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 id="drawer-title" className="text-lg font-semibold text-white">
              تفاصيل المقارنة
            </h2>
            <button
              ref={closeBtnRef}
              type="button"
              className="btn-icon !text-white hover:!bg-white/10"
              aria-label="إغلاق التفاصيل"
              onClick={onClose}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-[1fr_84px_1fr] items-center gap-4">
            <div className="min-w-0">
              {code ? (
                <>
                  <p className="text-xs text-white/75">
                    {card.sourceCode ? "المقرر المقابل المقترح" : "أقرب مقارنة فقط (غير مقترح)"}
                  </p>
                  <p className="en text-right text-xl font-bold text-white">{code}</p>
                  {sourceTitle && (
                    <p className="en text-right text-xs leading-5 text-white/80">{sourceTitle}</p>
                  )}
                </>
              ) : (
                <p className="text-sm text-white/80">لا يوجد مقرر مقابل موثق</p>
              )}
            </div>

            <EqualsBar pct={coverage} tone="success" label="التغطية الأكاديمية" dark />

            <div className="min-w-0 text-left">
              <p className="text-xs text-white/75">جامعة دمشق</p>
              <p className="text-xl font-bold leading-7 text-white">{card.targetNameAr}</p>
            </div>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="px-6 pb-12 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-sm text-ink-mid">التغطية الأكاديمية الموثّقة</span>
              <strong className="num text-4xl font-bold text-navy">{formatPct(coverage)}</strong>
            </div>
            <MatchStatusBadge status={card.status} />
          </div>

          {topics.length > 0 && (
            <>
              <div
                className="mt-5 flex gap-1"
                role="img"
                aria-label={`${shared.length} من أصل ${topics.length} من مفاهيم المقرر موثقة`}
              >
                {topics.map((t) => (
                  <span
                    key={t.topicId}
                    className={`concept min-w-0 ${
                      t.importance === "CORE"
                        ? "flex-[3]"
                        : t.importance === "SUPPORTING"
                          ? "flex-[2]"
                          : "flex-1"
                    } ${t.covered ? "bg-emerald" : "border-2 border-warning bg-warning-mist"}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-sm text-ink-mid">
                كل خانة تمثّل مفهوماً مطلوباً، وعرضها بحسب أهميته. الموثّق{" "}
                {arabicCount(shared.length, "مفهوم", "مفهومان", "مفاهيم", "مفهوماً")} من أصل{" "}
                <span className="num font-medium">{topics.length}</span>.
              </p>
            </>
          )}

          <p className="mt-5 rounded-card bg-canvas p-4 leading-8 text-ink">
            {card.explanationAr || "لا يتوفر شرح لهذه المقارنة."}
          </p>

          {knownReasons.length > 0 && (
            <section className="mt-6">
              <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-navy">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>أسباب هذه النتيجة</span>
              </h3>
              <ul className="space-y-1.5 text-ink-mid">
                {knownReasons.map((codeKey) => (
                  <li key={codeKey}>{REASON_LABELS[codeKey]}</li>
                ))}
              </ul>
              {alternatives.length > 0 && (
                <p className="mt-3 text-sm text-ink-mid">
                  مقارنات أخرى:{" "}
                  {alternatives.map((alt, i) => (
                    <span key={alt.sourceCourseId}>
                      {i > 0 ? "، " : ""}
                      <span className="en font-semibold text-navy">{alt.sourceCode}</span>{" "}
                      <span className="num">{formatPct(alt.coveragePct)}</span>
                    </span>
                  ))}
                </p>
              )}
            </section>
          )}

          {topics.length > 0 && (
            <section className="mt-6">
              <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-navy">
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <span>الفجوات الأساسية</span>
              </h3>
              {coreGaps.length > 0 ? (
                <ul className="flex flex-wrap gap-2" data-core-gaps>
                  {coreGaps.map((t) => (
                    <li
                      key={t.topicId}
                      className="rounded-field bg-warning-mist px-3 py-1.5 text-sm font-medium text-warning-ink"
                    >
                      {t.nameAr}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-mid">لا توجد فجوات أساسية موثقة.</p>
              )}
            </section>
          )}

          {renderTopicSection(
            "المفاهيم المشتركة",
            shared,
            shared.length > 0,
            "لا توجد مفاهيم مشتركة موثقة.",
          )}
          {renderTopicSection("مفاهيم أساسية غير موثقة", coreGaps, false, "لا يوجد.")}
          {renderTopicSection("مفاهيم أخرى غير موثقة", otherGaps, false, "لا يوجد.")}
        </div>
      </div>
    </div>
  );
}
