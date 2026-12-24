import { ArrowLeft } from "lucide-react";
import { EqualsBar } from "../../components/EqualsBar";
import { MatchStatusBadge } from "../../components/StatusBadge";
import type { ReportCard } from "../../types/api";
import { formatPct, MATCH_STATUS_META, type Tone } from "../../utils/format";

// "!" keeps the accent when the card hover changes the border colour.
const ACCENT: Record<Tone, string> = {
  success: "!border-s-success",
  warning: "!border-s-warning",
  danger: "!border-s-danger",
  info: "!border-s-info",
  muted: "!border-s-muted",
};

interface CourseCardProps {
  card: ReportCard;
  onOpenDetails: (card: ReportCard) => void;
}

export function CourseCard({ card, onOpenDetails }: CourseCardProps) {
  const meta = MATCH_STATUS_META[card.status] || MATCH_STATUS_META.MISSING_INFO;
  const basis = card.assigned || card.bestComparison;
  const coverage = basis ? basis.coveragePct : card.status === "MISSING_INFO" ? null : 0;
  const isAssigned = Boolean(card.assigned && card.sourceCode);
  const isWeakBest = !isAssigned && Boolean(card.bestComparison);

  return (
    <article
      className={`card-interactive flex flex-col p-5 animate-card ${
        isAssigned ? `border-s-4 ${ACCENT[meta.tone]}` : isWeakBest ? "border-dashed" : ""
      }`}
      data-course-id={card.targetId}
      data-status={card.status}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-lg font-semibold leading-7 text-navy">{card.targetNameAr}</h4>
          <p className="mt-0.5 text-sm text-ink-mid">
            {isAssigned ? (
              <>
                <span className="font-medium">مقرر مقابل مقترح: </span>
                <span className="en font-semibold text-navy">{card.sourceCode}</span>
              </>
            ) : isWeakBest && card.bestComparison ? (
              <>
                <span>أقرب مقارنة (غير مقترح): </span>
                <span className="en font-semibold text-ink-mid">{card.bestComparison.sourceCode}</span>
              </>
            ) : (
              <span>لا يوجد مقرر مقابل</span>
            )}
          </p>
        </div>

        <span className="shrink-0 text-left">
          <strong className="num block text-2xl font-bold leading-7 text-navy">{formatPct(coverage)}</strong>
          <span className="block text-xs text-ink-soft">تغطية</span>
        </span>
      </div>

      <EqualsBar
        pct={coverage}
        tone={meta.tone}
        label={`التغطية الأكاديمية لمقرر ${card.targetNameAr}`}
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <MatchStatusBadge status={card.status} />
        <button
          type="button"
          className="btn btn-quiet no-print !px-3 text-emerald-dark"
          data-open-details
          aria-label={`عرض تفاصيل ${card.targetNameAr}`}
          onClick={() => onOpenDetails(card)}
        >
          <span>عرض التفاصيل</span>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
