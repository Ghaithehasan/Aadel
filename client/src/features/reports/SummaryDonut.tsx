import { MatchStatusIcon } from "../../components/StatusBadge";
import type { MatchStatus, StatusCounts } from "../../types/api";
import { MATCH_STATUS_META, MATCH_STATUS_ORDER } from "../../utils/format";

interface SummaryDonutProps {
  total: number;
  assignedCount: number;
  statusCounts: StatusCounts;
  targetUniversity: string;
}

export function SummaryDonut({
  total,
  assignedCount,
  statusCounts,
  targetUniversity,
}: SummaryDonutProps) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const nonZero = MATCH_STATUS_ORDER.filter((k) => statusCounts[k] > 0);
  const gap = nonZero.length > 1 ? 4 : 0;

  let offset = 0;
  const segments = nonZero.map((key) => {
    const length = total > 0 ? (statusCounts[key] / total) * circumference : 0;
    const seg = {
      key,
      color: MATCH_STATUS_META[key].color,
      dashArray: `${Math.max(0, length - gap)} ${circumference}`,
      dashOffset: -offset,
    };
    offset += length;
    return seg;
  });

  const ariaSummary = nonZero.map((k) => `${MATCH_STATUS_META[k].label}: ${statusCounts[k]}`).join("، ");

  return (
    <section
      className="card mt-6 grid items-center gap-8 p-6 sm:p-8 print:mt-3 print:p-4 md:grid-cols-[auto_1fr] animate-card"
      aria-labelledby="summary-title"
    >
      <div className="flex justify-center">
        <svg viewBox="0 0 140 140" className="h-44 w-44" role="img" aria-label={ariaSummary}>
          <g transform="matrix(0 -1 -1 0 140 140)">
            {segments.map((seg) => (
              <circle
                key={seg.key}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="16"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
              />
            ))}
          </g>
          <text x="70" y="74" textAnchor="middle" className="fill-navy font-latin text-[30px] font-bold">
            {total}
          </text>
          <text x="70" y="93" textAnchor="middle" className="fill-ink-mid text-[12px]">
            مقرراً
          </text>
        </svg>
      </div>

      <div>
        <h2 id="summary-title" className="mb-1 text-xl font-semibold text-navy">
          ملخص النتائج
        </h2>
        <p className="mb-4 text-ink-mid">
          وجدنا مقابلاً مقترحاً لـ{" "}
          <strong className="num text-navy" data-assigned>
            {assignedCount}
          </strong>{" "}
          من أصل <span className="num font-medium">{total}</span> مقرراً في {targetUniversity}.
        </p>

        <ul className="grid gap-3 sm:grid-cols-2">
          <li className="flex items-center justify-between rounded-field bg-navy px-4 py-3 text-white">
            <span className="font-medium">إجمالي المقررات</span>
            <strong className="num text-2xl" data-summary="total">
              {total}
            </strong>
          </li>

          {MATCH_STATUS_ORDER.map((status: MatchStatus) => {
            const meta = MATCH_STATUS_META[status];
            return (
              <li
                key={status}
                className={`flex items-center justify-between rounded-field px-4 py-3 tone-${meta.tone}`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <MatchStatusIcon status={status} />
                  <span>{meta.summaryLabel}</span>
                </span>
                <strong className="num text-2xl" data-summary={status}>
                  {statusCounts[status]}
                </strong>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
