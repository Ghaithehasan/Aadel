import type { Tone } from "../utils/format";

interface EqualsBarProps {
  pct: number | null;
  tone: Tone;
  label?: string;
  dark?: boolean;
}

export function EqualsBar({ pct, tone, label = "التغطية الأكاديمية", dark = false }: EqualsBarProps) {
  const clamped = pct == null ? 0 : Math.max(0, Math.min(100, Number(pct)));
  return (
    <div
      className={`eq ${dark ? "on-dark" : ""}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
    >
      <span className="eq-track eq-track-top" />
      <span className="eq-track">
        <span className={`eq-fill fill-${tone}`} style={{ width: `${clamped}%` }} />
      </span>
    </div>
  );
}
