import { AppError } from "../errors.js";
import type { AnalyzeInput } from "../schemas/assessment.schemas.js";
import type { CourseResolver } from "../transcript/course-resolver.js";
import { isNotPassed, isUnfinished, passStatusOf } from "../transcript/grades.js";
import { notice, type NoticeCode } from "../transcript/notices.js";
import type { ExtractedRow, ReviewedRow, TranscriptLine } from "../transcript/types.js";

export type DraftSource = "UPLOAD" | "MANUAL";

/** Builds the draft rows shown to the student for confirmation. */
export function buildDraftRows(lines: TranscriptLine[], resolver: CourseResolver, isDemo: boolean): ExtractedRow[] {
  const rows = lines.map((line, index): ExtractedRow => {
    const { resolution, problem } = resolver.resolve(line.code, line.title);
    const passStatus = passStatusOf(line.grade);
    const warnings: NoticeCode[] = [];
    if (line.raw !== null) warnings.push("MALFORMED_ROW");
    else {
      if (problem) warnings.push(problem);
      if (passStatus === "FAILED") warnings.push("FAILED_GRADE");
      if (passStatus === "UNKNOWN") warnings.push("UNKNOWN_GRADE");
    }
    return {
      rowId: `r${index + 1}`,
      ...line,
      ...resolution,
      passStatus,
      passBasis: passStatus === "PASSED" ? (isDemo ? "DEMO_FIXTURE" : "METU_GRADE_RULE") : null,
      warnings: warnings.map(notice),
    };
  });
  for (const row of rows) {
    if (row.courseId && rows.some((other) => other !== row && other.courseId === row.courseId)) {
      row.warnings.push(notice("REPEATED_COURSE"));
    }
  }
  return rows;
}

/**
 * An uploaded transcript is confirmed as a whole. The request may only confirm every extracted row:
 * no edits, no added or left-out rows, no declared passes and no choice of attempt.
 */
export function assertTranscriptUnchanged(extracted: ExtractedRow[], submitted: AnalyzeInput["rows"]) {
  const ids = new Set(submitted.map((row) => row.rowId));
  const onlyConfirms = submitted.every((row) => row.rowId !== undefined && row.confirmed && Object.keys(row).length === 2);
  if (!onlyConfirms || submitted.length !== extracted.length || !extracted.every((row) => ids.has(row.rowId))) {
    throw new AppError(403, "TRANSCRIPT_READ_ONLY", "Courses from an uploaded transcript cannot be changed, added or left out; confirm all of them or upload the correct file");
  }
}

/** Decides which rows may be matched. Everything is recomputed here from the stored draft and the student's edits. */
export function reviewRows(
  extracted: ExtractedRow[],
  submitted: AnalyzeInput["rows"],
  source: DraftSource,
  resolver: CourseResolver,
): ReviewedRow[] {
  const originals = new Map(extracted.map((row) => [row.rowId, row]));
  const unknown = submitted.flatMap((row) => (row.rowId !== undefined && !originals.has(row.rowId) ? [row.rowId] : []));
  if (unknown.length) throw new AppError(400, "INVALID_ROW_IDS", "Some row IDs do not belong to this assessment", { unknown });

  // A row the student left out is an unconfirmed row, not a missing one.
  const sent = new Set(submitted.map((row) => row.rowId));
  const omitted = extracted.filter((row) => !sent.has(row.rowId)).map((row) => ({ rowId: row.rowId, confirmed: false }));

  const rows = [...submitted, ...omitted].map((input: AnalyzeInput["rows"][number]): ReviewedRow => {
    const original = input.rowId === undefined ? null : originals.get(input.rowId)!;
    const code = input.code ?? original?.code ?? null;
    const title = input.title ?? original?.title ?? null;
    const grade = input.grade === undefined ? (original?.grade ?? null) : input.grade;
    const unchanged =
      original !== null &&
      original.code !== null &&
      code !== null &&
      resolver.normalizeCode(code) === resolver.normalizeCode(original.code) &&
      (grade ?? "").trim().toUpperCase() === (original.grade ?? "").trim().toUpperCase();
    const rowSource = source === "UPLOAD" && unchanged ? "TRANSCRIPT" : "STUDENT_ENTERED";

    const { resolution, problem } = resolver.resolve(code, title);
    // A failed or unfinished grade printed on the uploaded transcript still counts after the student edits it.
    const decidingGrade = source === "UPLOAD" && original && isNotPassed(original.grade) ? original.grade : grade;
    let passStatus = passStatusOf(decidingGrade);
    let passBasis: ReviewedRow["passBasis"] =
      passStatus !== "PASSED" ? null : rowSource === "TRANSCRIPT" ? original!.passBasis : "METU_GRADE_RULE";

    const reasons: NoticeCode[] = [];
    if (!input.confirmed) reasons.push("NOT_CONFIRMED");
    if (problem === "UNRESOLVED_COURSE" || problem === "CODE_TITLE_CONFLICT") reasons.push(problem);
    if (passStatus === "FAILED") reasons.push("FAILED_GRADE");
    if (passStatus === "UNKNOWN") {
      if (isUnfinished(decidingGrade)) reasons.push("UNFINISHED_GRADE");
      else if (input.declaredPassed) {
        passStatus = "PASSED";
        passBasis = "STUDENT_DECLARED";
      } else reasons.push("PASS_NOT_ESTABLISHED");
    }

    return {
      rowId: original?.rowId ?? null,
      code,
      title,
      grade,
      original: original && { code: original.code, title: original.title, grade: original.grade },
      ...resolution,
      rowSource,
      confirmed: input.confirmed,
      latestAttempt: input.latestAttempt ?? false,
      passStatus,
      passBasis,
      eligible: reasons.length === 0,
      exclusionReasons: reasons.map(notice),
      warnings: problem === "TITLE_DIFFERS" ? [notice("TITLE_DIFFERS")] : [],
    };
  });

  resolveAttempts(rows, extracted, source);
  return rows;
}

function exclude(row: ReviewedRow, reason: NoticeCode) {
  row.eligible = false;
  row.exclusionReasons.push(notice(reason));
}

/** Leaves at most one eligible row per course. */
function resolveAttempts(rows: ReviewedRow[], extracted: ExtractedRow[], source: DraftSource) {
  const courseIds = new Set(rows.flatMap((row) => (row.eligible && row.courseId ? [row.courseId] : [])));
  for (const courseId of courseIds) {
    const attempts = rows.filter((row) => row.courseId === courseId);
    const eligible = () => attempts.filter((row) => row.eligible);

    const transcriptNotPassed =
      source === "UPLOAD" && extracted.some((row) => row.courseId === courseId && isNotPassed(row.grade));
    if (transcriptNotPassed) {
      for (const row of eligible()) if (row.rowSource !== "TRANSCRIPT") exclude(row, "TRANSCRIPT_SHOWS_NOT_PASSED");
    }

    // METU Art. 28(4): only the most recent grade is valid, and transcript rows carry no dates.
    // An unrecognized grade may be the most recent one too, so it also needs the order.
    if (transcriptNotPassed || attempts.some((row) => row.passStatus !== "PASSED")) {
      const marked = attempts.filter((row) => row.latestAttempt);
      for (const row of eligible()) if (marked.length !== 1 || marked[0] !== row) exclude(row, "ATTEMPT_ORDER_UNKNOWN");
    }

    const rank = (row: ReviewedRow) =>
      (row.latestAttempt ? 4 : 0) + (row.rowSource === "TRANSCRIPT" ? 2 : 0) + (row.passBasis === "STUDENT_DECLARED" ? 0 : 1);
    const [, ...others] = eligible().reverse().sort((a, b) => rank(b) - rank(a));
    for (const row of others) exclude(row, "DUPLICATE_ATTEMPT");

    if (attempts.length > 1) for (const row of attempts) row.warnings.push(notice("REPEATED_COURSE"));
  }
}
