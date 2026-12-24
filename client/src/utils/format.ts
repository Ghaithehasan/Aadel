import type { MatchStatus } from "../types/api";

export type Tone = "success" | "warning" | "danger" | "info" | "muted";

export interface StatusMeta {
  label: string;
  summaryLabel: string;
  tone: Tone;
  color: string;
}

export const MATCH_STATUS_ORDER: MatchStatus[] = [
  "CANDIDATE",
  "NEEDS_REVIEW",
  "WEAK",
  "NO_MATCH",
  "MISSING_INFO",
];

export const MATCH_STATUS_META: Record<MatchStatus, StatusMeta> = {
  CANDIDATE: {
    label: "مرشح للمعادلة",
    summaryLabel: "مرشحة للمعادلة",
    tone: "success",
    color: "#16A34A",
  },
  NEEDS_REVIEW: {
    label: "يحتاج إلى مراجعة",
    summaryLabel: "تحتاج إلى مراجعة",
    tone: "warning",
    color: "#D97706",
  },
  WEAK: {
    label: "تطابق ضعيف",
    summaryLabel: "تطابق ضعيف",
    tone: "danger",
    color: "#DC2626",
  },
  NO_MATCH: {
    label: "لا يوجد تطابق موثق",
    summaryLabel: "لا يوجد تطابق موثق",
    tone: "muted",
    color: "#94A3B8",
  },
  MISSING_INFO: {
    label: "معلومات غير كافية",
    summaryLabel: "معلومات غير كافية",
    tone: "info",
    color: "#2563EB",
  },
};

export const REASON_LABELS: Record<string, string> = {
  PARTIAL_COVERAGE: "التغطية الموثقة جزئية ولا تبلغ حد الترشيح.",
  SUFFICIENT_COVERAGE: "نسبة التغطية الموثقة كافية.",
  LOW_COVERAGE: "التغطية الموثقة دون حد الاقتراح، لذلك لم يُقترح مقرر مقابل.",
  MISSING_CORE: "توجد مفاهيم أساسية لم يوثَّق ما يقابلها.",
  EXCLUDED_CORE_EVIDENCE: "مفهوم أساسي لم يدخل في الحساب لأن دليله يحتاج إلى تدقيق.",
  INSUFFICIENT_EVIDENCE: "الأدلة المعتمدة لهذا المقرر قليلة.",
  MATERIAL_CONFLICT: "في محتوى المقرر المستهدف تعارض يحتاج إلى تدقيق.",
  AMBIGUOUS_ASSIGNMENT: "توجد خيارات متقاربة تحتاج إلى اختيار بشري.",
  NO_DOCUMENTED_OVERLAP: "لا يوجد مفهوم مشترك في الأدلة المعتمدة.",
};

export const TOPIC_IMPORTANCE_LABELS: Record<string, string> = {
  CORE: "أساسي",
  SUPPORTING: "داعم",
  INTRODUCTORY: "تمهيدي",
};

export const ILLUSTRATIVE_EXAMPLES = [
  { sourceCode: "MATH260", coveragePct: 84.7, targetNameAr: "جبر خطي" },
  { sourceCode: "CENG111", coveragePct: 64.6, targetNameAr: "البرمجة 1" },
  { sourceCode: "PHYS105", coveragePct: 53.8, targetNameAr: "الفيزياء" },
];

export const OFFICIAL_DISCLAIMER_AR =
  "هذا التقييم استرشادي مبني على مقارنة المحتوى العلمي للمقررات، ولا يُعد قراراً رسمياً بالمعادلة.";

export function formatDateAr(isoDate: string): string {
  const datePart = isoDate.slice(0, 10);
  return new Intl.DateTimeFormat("ar-SY-u-nu-latn-ca-gregory", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${datePart}T00:00:00Z`));
}

export function arabicCount(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 0) return `لا ${few}`;
  if (n === 1) return `${one} واحد`;
  if (n === 2) return two;
  const mod = n % 100;
  if (mod >= 3 && mod <= 10) return `${n} ${few}`;
  if (mod >= 11) return `${n} ${many}`;
  return `${n} ${one}`;
}

export function getInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || "")
    .join("\u200c ");
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function formatPct(value: number | null): string {
  if (value == null) return "—";
  const num = Number(value);
  return num === 0 ? "0%" : `${num.toFixed(1)}%`;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validateEmailField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "أدخل بريدك الإلكتروني.";
  if (!isValidEmail(trimmed)) return "اكتب البريد بصيغة صحيحة، مثل name@example.com.";
  return "";
}
