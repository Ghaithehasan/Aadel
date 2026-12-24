import { Loader2 } from "lucide-react";

interface AnalysisOverlayProps {
  open: boolean;
}

export function AnalysisOverlay({ open }: AnalysisOverlayProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analyzing-title"
    >
      <div className="w-full max-w-md rounded-panel bg-surface p-6 text-center shadow-lift sm:p-8 animate-modal">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-card bg-emerald-mist text-emerald-dark">
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
        </div>
        <h2 id="analyzing-title" className="text-xl font-semibold text-navy">
          جارٍ إعداد تقريرك الأكاديمي
        </h2>
        <p className="mt-2 leading-7 text-ink-mid">
          نقارن مقرراتك المؤهلة مع مفاهيم المقررات المستهدفة في جامعة دمشق وفق الأدلة الموثّقة.
        </p>
      </div>
    </div>
  );
}
