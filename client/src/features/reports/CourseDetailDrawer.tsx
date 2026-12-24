import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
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
  MATCH_STATUS_META,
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
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const open = card !== null;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Modal behaviour, applied once per opening: lock the page, make the app behind
  // inert, focus the scroll area (so arrows/Page keys/Space scroll it), then undo
  // everything and return focus to the button that opened the panel.
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const html = document.documentElement;
    const app = document.getElementById("root");
    if (window.innerWidth > html.clientWidth) html.style.scrollbarGutter = "stable";
    html.classList.add("scroll-locked");
    app?.setAttribute("inert", "");
    scrollRef.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      app?.removeAttribute("inert");
      html.classList.remove("scroll-locked");
      html.style.scrollbarGutter = "";
      trigger?.focus({ preventScroll: true });
    };
  }, [open]);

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

  const meta = MATCH_STATUS_META[card.status] || MATCH_STATUS_META.MISSING_INFO;

  const renderTopicSection = (
    title: string,
    items: NormalizedTopic[],
    defaultOpen: boolean,
    emptyText: string,
  ) => (
    <details className="disclosure card px-4 py-1" open={defaultOpen}>
      <summary className="flex min-h-[52px] items-center gap-3 font-semibold text-navy">
        <span className="flex-1">{title}</span>
        <span className="num rounded-full bg-navy-mist px-2.5 text-sm leading-6">{items.length}</span>
        <ChevronDown className="chevron h-4 w-4" aria-hidden="true" />
      </summary>
      {items.length ? (
        <ul className="border-t border-line">
          {items.map((t) => (
            <li key={t.topicId} className="border-b border-line last:border-b-0">
              <details className="disclosure">
                <summary className="flex min-h-[48px] items-center gap-3 py-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                      t.covered ? "bg-success-mist text-success-ink" : "bg-warning-mist text-warning-ink"
                    }`}
                  >
                    {t.covered ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="flex-1 font-medium">{t.nameAr}</span>
                  <span className="text-xs text-ink-soft">{TOPIC_IMPORTANCE_LABELS[t.importance] || ""}</span>
                  <ChevronDown className="chevron h-4 w-4" aria-hidden="true" />
                </summary>
                <div className="pb-4 pr-9">
                  {t.evidence.length ? (
                    <ul className="space-y-2">
                      {t.evidence.map((ev, idx) => (
                        <li key={`${ev.side}-${idx}`} className="rounded-field border border-line bg-canvas p-3 text-sm">
                          <span className="mb-1.5 inline-block rounded-full bg-navy-mist px-2.5 text-xs font-medium leading-6 text-navy">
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
        <p className="border-t border-line py-3 text-sm text-ink-mid">{emptyText}</p>
      )}
    </details>
  );

  return createPortal(
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-navy/50 backdrop-blur-[1px] animate-fade"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="flex max-h-dvh w-full flex-col bg-canvas shadow-lift sm:w-[600px] animate-drawer"
      >
        {/* Fixed header: title, course name and close button never scroll away */}
        <header className="on-navy flex shrink-0 items-center justify-between gap-3 bg-navy px-4 py-3 text-white sm:px-6">
          <h2 id="drawer-title" className="min-w-0 text-white">
            <span className="block text-xs font-medium leading-5 text-white/70">تفاصيل المقارنة</span>
            <span className="block truncate text-lg leading-7">{card.targetNameAr}</span>
          </h2>
          <button
            type="button"
            className="btn-icon shrink-0 !text-white hover:!bg-white/10"
            aria-label="إغلاق التفاصيل"
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* The only scroll container in the panel */}
        <div
          ref={scrollRef}
          tabIndex={0}
          role="region"
          aria-label="محتوى تفاصيل المقارنة"
          data-drawer-scroll
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:!-outline-offset-2"
        >
          {/* Pairing summary */}
          <div className="on-navy bg-navy px-4 pb-5 pt-1 text-white sm:px-6">
            <div className="grid grid-cols-[1fr_72px_1fr] items-center gap-3 rounded-card border border-white/10 bg-white/[0.06] p-4 sm:grid-cols-[1fr_96px_1fr] sm:gap-4">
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

              <EqualsBar pct={coverage} tone={meta.tone} label="التغطية الأكاديمية" dark />

              <div className="min-w-0 text-left">
                <p className="text-xs text-white/75">جامعة دمشق</p>
                <p className="text-lg font-bold leading-7 text-white">{card.targetNameAr}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 px-3 pb-10 pt-4 sm:space-y-4 sm:px-6">
            {/* Coverage */}
            <section className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="block text-sm text-ink-mid">التغطية الأكاديمية الموثّقة</span>
                  <strong className="num text-4xl font-bold leading-tight text-navy">{formatPct(coverage)}</strong>
                </div>
                <MatchStatusBadge status={card.status} />
              </div>

              {topics.length > 0 && (
                <>
                  <div
                    className="mt-4 flex gap-1"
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
                  <div className="mt-3 flex gap-4 text-xs text-ink-mid" aria-hidden="true">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-[3px] bg-emerald" />
                      موثّق
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-[3px] border-2 border-warning bg-warning-mist" />
                      غير موثّق
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink-mid">
                    كل خانة تمثّل مفهوماً مطلوباً، وعرضها بحسب أهميته. الموثّق{" "}
                    {arabicCount(shared.length, "مفهوم", "مفهومان", "مفاهيم", "مفهوماً")} من أصل{" "}
                    <span className="num font-medium">{topics.length}</span>.
                  </p>
                </>
              )}
            </section>

            {/* Explanation */}
            <section className="card p-4 sm:p-5">
              <h3 className="mb-2 text-base">شرح النتيجة</h3>
              <p className="leading-8 text-ink">{card.explanationAr || "لا يتوفر شرح لهذه المقارنة."}</p>
            </section>

            {knownReasons.length > 0 && (
              <section className="card p-4 sm:p-5">
                <h3 className="mb-3 flex items-center gap-2 text-base">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>أسباب هذه النتيجة</span>
                </h3>
                <ul className="space-y-2 text-ink-mid">
                  {knownReasons.map((codeKey) => (
                    <li key={codeKey} className="flex gap-3">
                      <span className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-muted" aria-hidden="true" />
                      <span>{REASON_LABELS[codeKey]}</span>
                    </li>
                  ))}
                </ul>
                {alternatives.length > 0 && (
                  <p className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm text-ink-mid">
                    <span>مقارنات أخرى:</span>
                    {alternatives.map((alt) => (
                      <span key={alt.sourceCourseId} className="rounded-full border border-line px-3 leading-7">
                        <span className="en font-semibold text-navy">{alt.sourceCode}</span>{" "}
                        <span className="num">{formatPct(alt.coveragePct)}</span>
                      </span>
                    ))}
                  </p>
                )}
              </section>
            )}

            {topics.length > 0 && (
              <section className="card p-4 sm:p-5">
                <h3 className="mb-3 flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                  <span>الفجوات الأساسية</span>
                </h3>
                {coreGaps.length > 0 ? (
                  <ul className="flex flex-wrap gap-2" data-core-gaps>
                    {coreGaps.map((t) => (
                      <li key={t.topicId} className="badge tone-warning !whitespace-normal !text-sm">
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
    </div>,
    document.body,
  );
}
