import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { createCatalogRepository } from "../src/repositories/catalog.repository.js";
import { createMatchingService } from "../src/services/matching.service.js";
import { recommendPlacement } from "../src/services/placement.service.js";
import { HEADER, makePdf, makeTranscript } from "./helpers/pdf.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const config = loadConfig({ ...process.env, NODE_ENV: "test" });
const pool = createPool(config.DATABASE_URL);
const demoPdf = readFileSync(new URL("./fixtures/student-transcript.pdf", import.meta.url));
const run = randomUUID();
const emails = { a: `test-a-${run}@example.com`, b: `test-b-${run}@example.com` };
const password = `pw-${randomUUID()}`;
const MISSING_ID = randomUUID();

const demo: [string, string, number][] = [
  ["PHYS105", "BA", 1], ["MATH119", "BB", 1], ["BIOL109", "CB", 1], ["CENG100", "S", 1], ["CENG111", "BA", 1],
  ["ENG101", "AA", 1], ["OHS101", "S", 1], ["IS100", "S", 1], ["PHYS106", "BB", 2], ["MATH120", "BA", 2],
  ["MATH260", "AA", 2], ["BA100", "S", 2], ["CENG140", "AA", 2], ["ENG102", "BA", 2],
];

const servers: { server: Server; store: { close(): unknown } }[] = [];
let base: string;
let a: string;
let b: string;

async function serve() {
  const { app, sessionStore } = createApp(pool, config);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  servers.push({ server, store: sessionStore });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function call(path: string, options: { method?: string; cookie?: string; body?: unknown; form?: FormData; url?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.cookie) headers.cookie = options.cookie;
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch((options.url ?? base) + path, {
    method: options.method ?? (options.body !== undefined || options.form ? "POST" : "GET"),
    headers,
    body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  const text = await response.text();
  return { status: response.status, json: (text ? JSON.parse(text) : undefined) as any, cookie: (response.headers.get("set-cookie") ?? "").split(";")[0]! };
}

function upload(content: Uint8Array, options: { cookie?: string; name?: string; type?: string; field?: string } = {}) {
  const form = new FormData();
  form.append(options.field ?? "file", new Blob([new Uint8Array(content)], { type: options.type ?? "application/pdf" }), options.name ?? "transcript.pdf");
  return call("/api/assessments/upload", { form, cookie: options.cookie ?? a });
}

const draftFrom = async (rows: string[]) => {
  const { status, json } = await upload(makeTranscript(rows));
  assert.equal(status, 201);
  return json.assessment;
};
// Manual entry: the student may choose, correct and add rows here, unlike in an uploaded transcript.
const manualFrom = async (rows: { code: string; title: string; grade: string | null }[]) => {
  const { status, json } = await call("/api/assessments/manual", { body: { rows: rows.map(({ code, title, grade }) => ({ code, title, grade })) }, cookie: a });
  assert.equal(status, 201);
  return json.assessment;
};
const manualLines = (lines: string[]) => manualFrom(lines.map((line) => line.split("|")).map(([code, title, grade]) => ({ code: code!, title: title!, grade: grade! })));
const manualDemo = async () => manualFrom((await upload(demoPdf)).json.assessment.extractedRows);
const analyze = (id: string, rows: unknown[], cookie = a) => call(`/api/assessments/${id}/analyze`, { body: { rows }, cookie });
const confirmAll = (assessment: any) => assessment.extractedRows.map((row: any) => ({ rowId: row.rowId, confirmed: true }));
const countRows = async () =>
  (await pool.query("SELECT count(*)::int AS n FROM aadel.assessments a JOIN aadel.students s ON s.id = a.student_id WHERE s.email = ANY($1)", [Object.values(emails)])).rows[0].n;
const card = (assessment: any, id: string) => assessment.report.cards.find((c: any) => c.targetId === id);
const codes = (row: any) => row.exclusionReasons.map((r: any) => r.code);
const eligibleCodes = (assessment: any) => assessment.report.confirmedCourses.map((c: any) => c.code);

describe("AADEL Phase 3", () => {
  before(async () => {
    base = await serve();
    for (const email of Object.values(emails)) {
      assert.equal((await call("/api/auth/register", { body: { fullName: "Phase Three", email, password } })).status, 201);
    }
    [a, b] = (await Promise.all(Object.values(emails).map((email) => call("/api/auth/login", { body: { email, password } })))).map((r) => r.cookie) as [string, string];
  });

  after(async () => {
    // Removes only this run's accounts; their assessments are deleted with them.
    await pool.query("DELETE FROM aadel.sessions WHERE sess->>'studentId' IN (SELECT id::text FROM aadel.students WHERE email = ANY($1))", [Object.values(emails)]);
    await pool.query("DELETE FROM aadel.students WHERE email = ANY($1)", [Object.values(emails)]);
    for (const { server, store } of servers) {
      server.close();
      await store.close();
    }
    await pool.end();
  });

  it("extracts exactly 14 unique courses from the supplied PDF", async () => {
    const { status, json } = await upload(demoPdf, { name: "student-transcript.pdf" });
    assert.equal(status, 201);
    const { extractedRows, ...assessment } = json.assessment;
    assert.deepEqual([assessment.status, assessment.source, assessment.report, assessment.confirmedRows], ["DRAFT", "UPLOAD", null, null]);
    assert.deepEqual(extractedRows.map((r: any) => [r.code, r.grade, r.semester]), demo);
    assert.equal(new Set(extractedRows.map((r: any) => r.courseId)).size, 14);
    for (const row of extractedRows) {
      assert.equal(row.courseId, `METU-571-${row.code}`);
      assert.deepEqual([row.passStatus, row.passBasis, row.warnings], ["PASSED", "DEMO_FIXTURE", []]);
    }
    assert.equal(extractedRows[4].title, "Introduction to Computer Engineering Concepts");
  });

  it("stores the draft without the PDF", async () => {
    const { json } = await upload(demoPdf);
    const { rows } = await pool.query("SELECT a::text AS whole, completed_at FROM aadel.assessments a WHERE id = $1", [json.assessment.id]);
    assert.equal(rows[0].completed_at, null);
    assert.ok(!rows[0].whole.includes("%PDF"));
    assert.ok(rows[0].whole.length < 20_000);
  });

  it("applies the demo pass flag by content, not by filename", async () => {
    const renamed = await upload(demoPdf, { name: "anything.pdf" });
    assert.equal(renamed.json.assessment.extractedRows[0].passBasis, "DEMO_FIXTURE");
    const imitation = await upload(makeTranscript(["PHYS105|General Physics I|BA|3|2", "CENG100|Computer Engineering Orientation|OK|2|0"]), { name: "student-transcript.pdf" });
    const rows = imitation.json.assessment.extractedRows;
    assert.deepEqual(rows.map((r: any) => [r.passStatus, r.passBasis]), [["PASSED", "METU_GRADE_RULE"], ["UNKNOWN", null]]);
  });

  it("produces the verified R2 report for all 14 courses", async () => {
    const draft = (await upload(demoPdf)).json.assessment;
    const { status, json } = await analyze(draft.id, confirmAll(draft));
    assert.equal(status, 200);
    const { report } = json.assessment;
    assert.equal(report.cards.length, 12);
    assert.deepEqual(
      report.cards.filter((c: any) => c.assigned).map((c: any) => [c.targetId, c.sourceCode, c.coveragePct, c.status]),
      [["DU-Y1-S1-01", "MATH119", 51.6], ["DU-Y1-S1-04", "CENG111", 64.6], ["DU-Y1-S1-06", "PHYS105", 53.8], ["DU-Y1-S2-01", "MATH260", 84.7], ["DU-Y1-S2-06", "PHYS106", 53.3]].map((x) => [...x, "NEEDS_REVIEW"]),
    );
    assert.deepEqual(report.statusCounts, { CANDIDATE: 0, NEEDS_REVIEW: 5, WEAK: 3, NO_MATCH: 4, MISSING_INFO: 0 });
    assert.equal(report.assignedCount, 5);
    assert.deepEqual([report.isDemoTranscript, report.thresholdsProvisional, report.excludedRows], [true, true, []]);

    // Scores and assignments are exactly what the verified matching service returns.
    const direct = await createMatchingService(createCatalogRepository(pool)).analyze(draft.extractedRows.map((r: any) => r.courseId));
    const added = new Set(["semester", "reasonCodes", "explanationAr", "missingCoreTopics", "excludedTargetEvidence", "conflictNotes", "warnings"]);
    const kept = report.cards.map((c: any) => Object.fromEntries(Object.entries(c).filter(([key]) => !added.has(key))));
    assert.deepEqual(kept, JSON.parse(JSON.stringify(direct.cards)));
  });

  it("explains every card from its own evidence", async () => {
    const draft = (await upload(demoPdf)).json.assessment;
    const { assessment } = (await analyze(draft.id, confirmAll(draft))).json;
    assert.deepEqual(card(assessment, "DU-Y1-S1-01").reasonCodes, ["PARTIAL_COVERAGE", "MISSING_CORE", "MATERIAL_CONFLICT"]);
    assert.deepEqual(card(assessment, "DU-Y1-S1-02").reasonCodes, ["NO_DOCUMENTED_OVERLAP"]);
    assert.equal(card(assessment, "DU-Y1-S1-05").reasonCodes[0], "LOW_COVERAGE");
    assert.equal(card(assessment, "DU-Y1-S2-01").reasonCodes[0], "SUFFICIENT_COVERAGE");
    assert.equal(card(assessment, "DU-Y1-S1-01").conflictNotes[0].affectsStatus, true);
    for (const c of assessment.report.cards) {
      const basis = c.assigned ?? c.bestComparison;
      assert.match(c.explanationAr, /[\u0600-\u06FF]/);
      assert.ok(!/undefined|null|NaN/.test(c.explanationAr), c.explanationAr);
      if (basis) {
        assert.ok(c.explanationAr.includes(basis.sourceCode) && c.explanationAr.includes(`${basis.coveragePct}%`));
        assert.deepEqual(c.missingCoreTopics.map((t: any) => t.topicId), basis.missingTopics.filter((t: any) => t.importance === "CORE").map((t: any) => t.topicId));
        assert.equal(c.reasonCodes.includes("MISSING_CORE"), c.missingCoreTopics.length > 0);
      }
      assert.deepEqual(c.excludedTargetEvidence.map((t: any) => t.topicId), c.excludedTargetTopicIds);
      if (c.status === "WEAK") assert.ok(c.sourceCode === null && c.assigned === null && c.bestComparison.coveragePct < 50);
    }
    const physics = assessment.report.confirmedCourses.find((c: any) => c.code === "PHYS105");
    assert.equal(physics.conflictNotes[0].kind, "CONTENT_CONFLICT");
    assert.ok(physics.excludedEvidence.length > 0 && physics.excludedEvidence.every((t: any) => t.nameAr && t.matchingPolicy !== "candidate_evidence"));
  });

  it("moves Programming I to CENG140 at 58.3% when CENG111 is unconfirmed", async () => {
    const draft = await manualDemo();
    const rows = draft.extractedRows.map((r: any) => ({ rowId: r.rowId, confirmed: r.code !== "CENG111" }));
    const { assessment } = (await analyze(draft.id, rows)).json;
    assert.deepEqual([card(assessment, "DU-Y1-S1-04").sourceCode, card(assessment, "DU-Y1-S1-04").coveragePct], ["CENG140", 58.3]);
    assert.deepEqual(assessment.report.excludedRows.map((r: any) => [r.code, codes(r)]), [["CENG111", ["NOT_CONFIRMED"]]]);
    assert.equal(assessment.confirmedRows.length, 13);
    assert.equal(assessment.extractedRows.length, 14);
  });

  it("confirms an uploaded transcript as a whole, without approving failed, unknown, unfinished, unresolved or conflicting rows", async () => {
    const draft = await draftFrom([
      "MATH260|Basic Linear Algebra|AA|3|0",
      "PHYS105|General Physics I|FF|3|2",
      "PHYS106|General Physics II|??|3|2",
      "MATH119|Calculus With Analytic Geometry|I|4|2",
      "CHEM107|General Chemistry|AA|3|2",
      "MATH120|Basic Linear Algebra|AA|4|2",
      "CENG111|Introduction to Computer Engineering Concepts|BA|3|2",
      "IS100|broken line",
      "OHS101|Occupational Health and Safety I||0|0",
    ]);
    const { status, json } = await analyze(draft.id, confirmAll(draft));
    assert.equal(status, 200);
    assert.deepEqual(eligibleCodes(json.assessment), ["MATH260", "CENG111"]);
    // The preview shown before confirming says the same.
    assert.deepEqual(draft.eligibilityPreview.filter((r: any) => r.eligible).map((r: any) => r.rowId), ["r1", "r7"]);
    assert.deepEqual(draft.eligibilityPreview.filter((r: any) => !r.eligible).map((r: any) => [r.rowId, codes(r)]), json.assessment.report.excludedRows.map((r: any) => [r.rowId, codes(r)]));
    assert.deepEqual(Object.fromEntries(json.assessment.report.excludedRows.map((r: any) => [r.rowId, codes(r)])), {
      r2: ["FAILED_GRADE"],
      r3: ["PASS_NOT_ESTABLISHED"],
      r4: ["UNFINISHED_GRADE"],
      r5: ["UNRESOLVED_COURSE"],
      r6: ["CODE_TITLE_CONFLICT"],
      r8: ["UNRESOLVED_COURSE", "PASS_NOT_ESTABLISHED"],
      r9: ["PASS_NOT_ESTABLISHED"],
    });
    assert.ok(json.assessment.report.excludedRows.every((r: any) => r.exclusionReasons.every((x: any) => x.messageEn && x.messageAr)));
  });

  it("accepts a declared pass only where the grade is unknown, and labels it", async () => {
    const draft = await manualLines(["PHYS106|General Physics II|??", "PHYS105|General Physics I|FF", "MATH119|Calculus With Analytic Geometry|I"]);
    const { json } = await analyze(draft.id, confirmAll(draft).map((r: any) => ({ ...r, declaredPassed: true })));
    assert.deepEqual(json.assessment.report.confirmedCourses.map((c: any) => [c.code, c.passBasis, c.grade]), [["PHYS106", "STUDENT_DECLARED", "??"]]);
  });

  it("refuses every change to an uploaded transcript and keeps its failed and unfinished grades", async () => {
    const draft = await draftFrom(["PHYS105|General Physics I|FF|3|2", "MATH119|Calculus With Analytic Geometry|I|4|2", "MATH260|Basic Linear Algebra|AA|3|0"]);
    const all = confirmAll(draft);
    const edit = (change: object) => [{ ...all[0], ...change }, ...all.slice(1)];
    const manipulated: Record<string, unknown[]> = {
      grade: edit({ grade: "AA" }),
      code: edit({ code: "PHYS106" }),
      title: edit({ title: "General Physics II" }),
      "the same grade sent again": edit({ grade: "FF" }),
      "declared pass": edit({ declaredPassed: true }),
      "chosen attempt": edit({ latestAttempt: true }),
      "excluded row": edit({ confirmed: false }),
      "left-out row": all.slice(1),
      "added row": [...all, { code: "PHYS105", title: "General Physics I", grade: "AA", confirmed: true }],
      "replaced row": [{ code: "PHYS105", title: "General Physics I", grade: "AA", confirmed: true }, ...all.slice(1)],
      "unknown row": edit({ rowId: "r9" }),
    };
    for (const [name, rows] of Object.entries(manipulated)) {
      const result = await analyze(draft.id, rows);
      assert.deepEqual([result.status, result.json.error.code], [403, "TRANSCRIPT_READ_ONLY"], name);
    }
    for (const change of [{ semester: 2 }, { passStatus: "PASSED" }, { eligible: true }]) assert.equal((await analyze(draft.id, edit(change))).status, 400);
    assert.deepEqual((await call(`/api/assessments/${draft.id}`, { cookie: a })).json.assessment, draft);

    const { json } = await analyze(draft.id, all);
    assert.deepEqual(eligibleCodes(json.assessment), ["MATH260"]);
    assert.deepEqual(json.assessment.report.excludedRows.map(codes), [["FAILED_GRADE"], ["UNFINISHED_GRADE"]]);
    assert.deepEqual(json.assessment.extractedRows, draft.extractedRows);
  });

  it("recommends the first year without changing stored reports", async () => {
    const draft = (await upload(demoPdf)).json.assessment;
    assert.equal(draft.placement, null);
    const { assessment } = (await analyze(draft.id, confirmAll(draft))).json;
    assert.deepEqual([assessment.placement.year, assessment.placement.nameAr, assessment.placement.basis, assessment.placement.preliminary], [1, "السنة الأولى", "ONLY_YEAR_AVAILABLE", true]);
    assert.ok(assessment.placement.noteAr.includes("لقرار الجامعة المختصة"));
    assert.ok(!("placement" in assessment.report));
    const { rows } = await pool.query("SELECT DISTINCT (detail->>'year')::int AS year FROM aadel.courses WHERE dataset_id = $1", [assessment.datasets.target]);
    assert.ok(rows.every((row) => row.year === null || row.year === 1));
    assert.equal(recommendPlacement("DU-IE-Y2-FUTURE"), null);
  });

  it("counts repeated attempts once", async () => {
    const draft = await draftFrom(["MATH260|Basic Linear Algebra|DD|3|0", "math 260|Basic Linear Algebra|AA|3|0", "2360260|Basic Linear Algebra|BB|3|0"]);
    assert.ok(draft.extractedRows.every((r: any) => r.warnings.some((w: any) => w.code === "REPEATED_COURSE")));
    const { json } = await analyze(draft.id, confirmAll(draft));
    assert.deepEqual(eligibleCodes(json.assessment), ["MATH260"]);
    assert.equal(card(json.assessment, "DU-Y1-S2-01").coveragePct, 84.7);
    assert.deepEqual(json.assessment.report.excludedRows.map(codes), [["DUPLICATE_ATTEMPT"], ["DUPLICATE_ATTEMPT"]]);
  });

  it("needs the latest attempt when a course was both failed and passed", async () => {
    const lines = ["MATH260|Basic Linear Algebra|FF|3|0", "MATH260|Basic Linear Algebra|BB|3|0", "PHYS105|General Physics I|AA|3|2"];
    // An uploaded transcript has no dates, so the order stays unknown.
    const unclear = await draftFrom(lines);
    const first = await analyze(unclear.id, confirmAll(unclear));
    assert.deepEqual(eligibleCodes(first.json.assessment), ["PHYS105"]);
    assert.deepEqual(codes(first.json.assessment.report.excludedRows.find((r: any) => r.rowId === "r2")), ["ATTEMPT_ORDER_UNKNOWN"]);

    const clear = await manualLines(lines);
    const second = await analyze(clear.id, confirmAll(clear).map((r: any) => ({ ...r, latestAttempt: r.rowId === "r2" })));
    assert.deepEqual(eligibleCodes(second.json.assessment), ["MATH260", "PHYS105"]);

    const failedLast = await manualLines(lines);
    const third = await analyze(failedLast.id, confirmAll(failedLast).map((r: any) => ({ ...r, latestAttempt: r.rowId === "r1" })));
    assert.deepEqual(eligibleCodes(third.json.assessment), ["PHYS105"]);
  });

  it("revalidates corrected codes and titles and keeps the originals", async () => {
    const draft = await manualLines(["MATH26O|Basic Linear Algebra|AA", "PHYS105|General Physics II|AA"]);
    assert.deepEqual(draft.extractedRows.map((r: any) => r.warnings[0].code), ["UNRESOLVED_COURSE", "CODE_TITLE_CONFLICT"]);
    const { json } = await analyze(draft.id, [{ rowId: "r1", code: "MATH260", confirmed: true }, { rowId: "r2", title: "General Physics I", confirmed: true }]);
    assert.deepEqual(json.assessment.report.confirmedCourses.map((c: any) => [c.code, c.rowSource]), [["MATH260", "STUDENT_ENTERED"], ["PHYS105", "STUDENT_ENTERED"]]);
    assert.equal(json.assessment.confirmedRows[0].original.code, "MATH26O");
    assert.equal(json.assessment.extractedRows[0].code, "MATH26O");
  });

  it("rejects unusable files with a specific error and stores nothing", async () => {
    const before = await countRows();
    const cases: [string, Uint8Array, object, number, string][] = [
      ["not a PDF", Buffer.from("hello"), {}, 415, "UNSUPPORTED_FILE_TYPE"],
      ["PDF content sent as an image", demoPdf, { type: "image/png" }, 415, "UNSUPPORTED_FILE_TYPE"],
      ["empty file", Buffer.alloc(0), {}, 400, "EMPTY_FILE"],
      ["wrong field", demoPdf, { field: "document" }, 400, "INVALID_UPLOAD"],
      ["too large", Buffer.concat([demoPdf, Buffer.alloc(5 * 1024 * 1024)]), {}, 413, "FILE_TOO_LARGE"],
      ["damaged", Buffer.from("%PDF-1.4\nnot really a pdf"), {}, 422, "PDF_UNREADABLE"],
      ["no text layer", makePdf([]), {}, 422, "PDF_NO_TEXT"],
      ["no import section", makePdf(["PHYS105 General Physics I BA"]), {}, 422, "TRANSCRIPT_FORMAT_UNSUPPORTED"],
      ["no rows", makePdf([HEADER]), {}, 422, "NO_COURSE_ROWS"],
      ["too many rows", makeTranscript(Array(101).fill("PHYS105|General Physics I|BA|3|2")), {}, 422, "TOO_MANY_ROWS"],
    ];
    for (const [name, content, options, status, code] of cases) {
      const result = await upload(content, options);
      assert.deepEqual([result.status, result.json.error.code], [status, code], name);
      if (status === 422) assert.equal(result.json.error.details.manualEntry, "POST /api/assessments/manual");
    }
    const none = await call("/api/assessments/upload", { body: {}, cookie: a });
    assert.deepEqual([none.status, none.json.error.code], [400, "FILE_REQUIRED"]);
    assert.equal(await countRows(), before);
  });

  it("supports manual entry as the fallback", async () => {
    const rows = [
      { code: "math260", title: "Basic Linear Algebra", grade: "AA" },
      { code: "CENG111", title: "مدخل إلى مفاهيم هندسة الحاسوب", grade: null, lectureHours: 3 },
    ];
    const { status, json } = await call("/api/assessments/manual", { body: { rows }, cookie: a });
    assert.equal(status, 201);
    assert.deepEqual([json.assessment.source, json.assessment.filename, json.assessment.status], ["MANUAL", null, "DRAFT"]);
    assert.deepEqual(json.assessment.extractedRows.map((r: any) => [r.courseId, r.passStatus]), [["METU-571-MATH260", "PASSED"], ["METU-571-CENG111", "UNKNOWN"]]);
    const result = await analyze(json.assessment.id, [{ rowId: "r1", confirmed: true }, { rowId: "r2", confirmed: true, declaredPassed: true }]);
    assert.deepEqual(result.json.assessment.report.confirmedCourses.map((c: any) => [c.code, c.rowSource, c.passBasis]), [["MATH260", "STUDENT_ENTERED", "METU_GRADE_RULE"], ["CENG111", "STUDENT_ENTERED", "STUDENT_DECLARED"]]);
    for (const bad of [{ rows: [] }, {}, { rows: [{ code: "", title: "x", grade: "AA" }] }, { rows: [{ code: "A\u0000", title: "x", grade: "AA" }] }, { rows: [{ code: "A", title: "\ud800", grade: "AA" }] }, { rows, isDemo: true }]) {
      assert.equal((await call("/api/assessments/manual", { body: bad, cookie: a })).status, 400);
    }
  });

  it("rejects analysis with no eligible course and leaves the draft open", async () => {
    const failed = await draftFrom(["PHYS105|General Physics I|FF|3|2"]);
    assert.equal((await analyze(failed.id, confirmAll(failed))).json.error.code, "NO_ELIGIBLE_COURSES");
    assert.equal((await call(`/api/assessments/${failed.id}`, { cookie: a })).json.assessment.status, "DRAFT");
    const draft = await manualLines(["PHYS105|General Physics I|FF", "MATH260|Basic Linear Algebra|AA"]);
    const rejected = await analyze(draft.id, [{ rowId: "r1", confirmed: true }]);
    assert.deepEqual([rejected.status, rejected.json.error.code], [422, "NO_ELIGIBLE_COURSES"]);
    assert.deepEqual(rejected.json.error.details.excludedRows.map(codes), [["FAILED_GRADE"], ["NOT_CONFIRMED"]]);
    assert.equal((await call(`/api/assessments/${draft.id}`, { cookie: a })).json.assessment.status, "DRAFT");
    assert.equal((await analyze(draft.id, confirmAll(draft))).status, 200);
  });

  it("rejects malformed analysis requests", async () => {
    const draft = await manualLines(["MATH260|Basic Linear Algebra|AA"]);
    for (const rows of [[], [{ rowId: "r1" }], [{ confirmed: true }], [{ rowId: "r1", confirmed: true }, { rowId: "r1", confirmed: true }], [{ rowId: "r1", confirmed: true, passBasis: "DEMO_FIXTURE" }]]) {
      assert.equal((await analyze(draft.id, rows)).json.error.code, "VALIDATION_ERROR");
    }
    assert.equal((await analyze(draft.id, [{ rowId: "r9", confirmed: true }])).json.error.code, "INVALID_ROW_IDS");
    assert.equal((await analyze("not-an-id", [{ rowId: "r1", confirmed: true }])).status, 404);
  });

  it("completes only once under simultaneous requests", async () => {
    const draft = await manualDemo();
    // Each request confirms a different single course, so an overwrite would be visible.
    const results = await Promise.all(draft.extractedRows.slice(0, 8).map((r: any) => analyze(draft.id, [{ rowId: r.rowId, confirmed: true }])));
    const winners = results.filter((r) => r.status === 200);
    assert.equal(winners.length, 1);
    assert.ok(results.filter((r) => r.status !== 200).every((r) => r.status === 409 && r.json.error.code === "ASSESSMENT_COMPLETED"));
    const saved = await call(`/api/assessments/${draft.id}`, { cookie: a });
    assert.deepEqual(saved.json, winners[0]!.json);
    assert.equal((await analyze(draft.id, confirmAll(draft))).status, 409);
    assert.deepEqual((await call(`/api/assessments/${draft.id}`, { cookie: a })).json, saved.json);
  });

  it("returns the same saved report after logout, login, a new server and a new assessment", async () => {
    const draft = (await upload(demoPdf)).json.assessment;
    const completed = (await analyze(draft.id, confirmAll(draft))).json;
    const session = (await call("/api/auth/login", { body: { email: emails.a, password } })).cookie;
    assert.equal((await call("/api/auth/logout", { method: "POST", cookie: session })).status, 204);
    assert.equal((await call(`/api/assessments/${draft.id}`, { cookie: session })).status, 401);

    const url = await serve();
    const again = (await call("/api/auth/login", { body: { email: emails.a, password }, url })).cookie;
    assert.deepEqual((await call(`/api/assessments/${draft.id}`, { cookie: again, url })).json, completed);

    const other = await draftFrom(["MATH260|Basic Linear Algebra|AA|3|0"]);
    await analyze(other.id, confirmAll(other));
    assert.deepEqual((await call(`/api/assessments/${draft.id}`, { cookie: a })).json, completed);
    const { rows } = await pool.query("SELECT report, rules_version, source_id, target_id, topics_id, aliases_id FROM aadel.assessments WHERE id = $1", [draft.id]);
    assert.deepEqual(rows[0].report, completed.assessment.report);
    assert.deepEqual({ source: rows[0].source_id, target: rows[0].target_id, topics: rows[0].topics_id, aliases: rows[0].aliases_id }, completed.assessment.report.datasets);
    assert.equal(rows[0].rules_version, completed.assessment.report.rulesVersion);
  });

  it("keeps each student's assessments private", async () => {
    const draft = await draftFrom(["MATH260|Basic Linear Algebra|AA|3|0"]);
    const missing = await call(`/api/assessments/${MISSING_ID}`, { cookie: b });
    const read = await call(`/api/assessments/${draft.id}`, { cookie: b });
    assert.equal(read.status, 404);
    assert.deepEqual(read.json, missing.json);
    assert.equal((await analyze(draft.id, confirmAll(draft), b)).status, 404);
    assert.deepEqual((await call("/api/assessments", { cookie: b })).json, { assessments: [] });
    assert.equal((await call(`/api/assessments/${draft.id}`, { cookie: a })).json.assessment.status, "DRAFT");

    const history = (await call("/api/assessments", { cookie: a })).json.assessments;
    assert.equal(history[0].id, draft.id);
    assert.deepEqual([history[0].status, history[0].assignedCount, history[0].rowCount], ["DRAFT", null, 1]);
    const done = history.find((h: any) => h.status === "COMPLETED" && h.rowCount === 14 && h.confirmedCourseCount === 14);
    assert.deepEqual([done.assignedCount, done.statusCounts.NEEDS_REVIEW], [5, 5]);
  });

  it("requires sign-in on every assessment endpoint", async () => {
    const requests = [
      call("/api/assessments"),
      call(`/api/assessments/${MISSING_ID}`),
      call("/api/assessments/manual", { body: { rows: [] } }),
      call(`/api/assessments/${MISSING_ID}/analyze`, { body: { rows: [] } }),
      upload(demoPdf, { cookie: "aadel.sid=forged" }),
    ];
    for (const result of await Promise.all(requests)) assert.deepEqual([result.status, result.json.error.code], [401, "UNAUTHORIZED"]);
  });

  it("blocks cross-site writes and allows same-origin ones", async () => {
    const host = new URL(base).host;
    const body = { rows: [{ code: "MATH260", title: "Basic Linear Algebra", grade: "AA" }] };
    const send = (headers: Record<string, string>) => call("/api/assessments/manual", { body, cookie: a, headers });
    const blocked: Record<string, string>[] = [{ "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { origin: "https://evil.example" }, { origin: "null" }];
    for (const headers of blocked) {
      const result = await send(headers);
      assert.deepEqual([result.status, result.json.error.code], [403, "CROSS_SITE_REQUEST"], JSON.stringify(headers));
    }
    const allowed: Record<string, string>[] = [{ "sec-fetch-site": "same-origin" }, { origin: `http://${host}` }];
    for (const headers of allowed) assert.equal((await send(headers)).status, 201);
    assert.equal((await call("/api/auth/logout", { method: "POST", cookie: a, headers: { origin: "https://evil.example" } })).status, 403);
    assert.equal((await call("/api/auth/me", { cookie: a, headers: { "sec-fetch-site": "cross-site" } })).status, 200);
  });
});
