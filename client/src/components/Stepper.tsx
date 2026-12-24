import { Check } from "lucide-react";

const STEPS = [
  "المعلومات الأكاديمية",
  "رفع كشف العلامات",
  "تأكيد المقررات",
  "التقرير الأكاديمي",
];

export function Stepper({ current }: { current: 0 | 1 | 2 | 3 }) {
  return (
    <ol className="stepper mb-8" aria-label="خطوات التحقق">
      {STEPS.map((label, idx) => {
        const done = idx < current;
        const active = idx === current;
        return (
          <li
            key={label}
            className={`step ${done ? "is-done" : active ? "is-current" : ""}`}
            aria-current={active ? "step" : undefined}
          >
            <span className="flex items-center gap-2">
              <span className="num flex h-5 w-5 shrink-0 items-center justify-center">
                {done ? <Check className="h-4 w-4" aria-hidden="true" /> : idx + 1}
              </span>
              <span className={active ? "" : "hidden sm:inline"}>{label}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
