import { TARGET_DATASET_ID } from "../catalog.js";

// Years whose curriculum is loaded, for each destination dataset.
const availableYears: Record<string, number[]> = { [TARGET_DATASET_ID]: [1] };
const yearNamesAr: Record<number, string> = { 1: "السنة الأولى" };

/**
 * Preliminary study year for a report. It only reflects which curriculum is available: no promotion rule or percentage
 * is used. Once more years are loaded, the university's real placement rules belong here; until then there is no answer.
 */
export function recommendPlacement(targetDatasetId: string) {
  const years = availableYears[targetDatasetId] ?? [];
  if (years.length !== 1) return null;
  return {
    year: years[0]!,
    nameAr: yearNamesAr[years[0]!]!,
    basis: "ONLY_YEAR_AVAILABLE" as const,
    preliminary: true,
    noteAr: "يعتمد هذا التقدير المبدئي على نطاق المقررات المتاحة للتقييم، ويخضع تحديد السنة الدراسية النهائية لقرار الجامعة المختصة.",
  };
}
