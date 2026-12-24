// METU Rules and Regulations Governing Undergraduate Studies, Articles 26 and 28 (read 24 December 2026):
// https://oidb.metu.edu.tr/en/middle-east-technical-university-rules-and-regulations-governing-undergraduate-studies
const PASSING = new Set(["AA", "BA", "BB", "CB", "CC", "DC", "DD", "S"]);
// Art. 28(1): courses with these grades must be repeated.
const NOT_PASSING = new Set(["FD", "FF", "NA", "U", "W"]);
// Incomplete and in progress: there is no final result yet, so a student cannot declare a pass.
const UNFINISHED = new Set(["I", "P"]);

export type PassStatus = "PASSED" | "FAILED" | "UNKNOWN";

const normalize = (grade: string | null) => (grade ?? "").trim().toUpperCase();

export function passStatusOf(grade: string | null): PassStatus {
  const value = normalize(grade);
  return PASSING.has(value) ? "PASSED" : NOT_PASSING.has(value) ? "FAILED" : "UNKNOWN";
}

/** A known result other than a pass. An unrecognized grade is not one. */
export const isNotPassed = (grade: string | null) => passStatusOf(grade) === "FAILED" || isUnfinished(grade);

export const isUnfinished = (grade: string | null) => UNFINISHED.has(normalize(grade));
