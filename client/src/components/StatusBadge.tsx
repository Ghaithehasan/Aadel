import {
  CheckCircle2,
  CircleHelp,
  CircleMinus,
  FileX2,
  Info,
  Pencil,
  ScanSearch,
  CircleX,
} from "lucide-react";
import type { AssessmentState, MatchStatus, PassStatus } from "../types/api";
import { MATCH_STATUS_META, type Tone } from "../utils/format";

export function MatchStatusIcon({ status, className = "h-4 w-4 shrink-0" }: { status: MatchStatus; className?: string }) {
  switch (status) {
    case "CANDIDATE":
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case "NEEDS_REVIEW":
      return <ScanSearch className={className} aria-hidden="true" />;
    case "WEAK":
      return <CircleMinus className={className} aria-hidden="true" />;
    case "NO_MATCH":
      return <FileX2 className={className} aria-hidden="true" />;
    case "MISSING_INFO":
    default:
      return <CircleHelp className={className} aria-hidden="true" />;
  }
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const meta = MATCH_STATUS_META[status] || MATCH_STATUS_META.MISSING_INFO;
  return (
    <span className={`badge tone-${meta.tone}`}>
      <MatchStatusIcon status={status} />
      <span>{meta.label}</span>
    </span>
  );
}

export function AssessmentStateBadge({ state }: { state: AssessmentState }) {
  if (state === "COMPLETED") {
    return (
      <span className="badge tone-success">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>مكتمل</span>
      </span>
    );
  }
  return (
    <span className="badge tone-warning">
      <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>بانتظار التأكيد</span>
    </span>
  );
}

export function PassStatusBadge({ status }: { status: PassStatus }) {
  if (status === "PASSED") {
    return (
      <span className="badge tone-success">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>ناجح</span>
      </span>
    );
  }
  if (status === "FAILED") {
    return (
      <span className="badge tone-danger">
        <CircleX className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>راسب</span>
      </span>
    );
  }
  return (
    <span className="badge tone-warning">
      <CircleHelp className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>غير محدد</span>
    </span>
  );
}

export function ToneBadge({
  tone,
  label,
  icon = "info",
}: {
  tone: Tone;
  label: string;
  icon?: "info" | "check" | "minus" | "none";
}) {
  return (
    <span className={`badge tone-${tone}`}>
      {icon === "check" && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {icon === "minus" && <CircleMinus className="h-4 w-4 shrink-0" aria-hidden="true" />}
      {icon === "info" && <Info className="h-4 w-4 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}
