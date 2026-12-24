import { GraduationCap } from "lucide-react";
import { ToneBadge } from "../../components/StatusBadge";
import type { PlacementRecommendation } from "../../types/api";

export function PlacementCard({ placement }: { placement: PlacementRecommendation | null }) {
  if (!placement) return null;

  return (
    <section
      className="card mt-6 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8 print:mt-3 print:p-4 animate-card"
      aria-labelledby="placement-title"
      data-placement={placement.year}
    >
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-emerald-mist text-emerald-dark">
        <GraduationCap className="h-8 w-8" aria-hidden="true" />
      </span>

      <div className="shrink-0">
        <h2 id="placement-title" className="text-sm font-medium text-ink-mid">
          السنة الدراسية المقترحة
        </h2>
        <p className="text-[28px] font-bold leading-[1.4] text-navy">{placement.nameAr}</p>
        <div className="mt-1">
          <ToneBadge tone="warning" label="تقدير مبدئي" icon="info" />
        </div>
      </div>

      <p className="leading-8 text-ink-mid sm:border-r sm:border-line sm:pr-6">
        {placement.noteAr}
      </p>
    </section>
  );
}
