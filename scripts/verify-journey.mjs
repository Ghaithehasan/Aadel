// Runs the whole student journey over HTTP and measures response times.
//
//   npm run verify:journey                        builds and starts the production server, and restarts it midway
//   npm run verify:journey -- --url https://...   uses a server that is already running (no restart)
//   npm run verify:journey -- --examples DIR      also writes sanitized responses for docs/API-Contract.md
//
// Uses its own accounts and deletes them afterwards. Needs DATABASE_URL and SESSION_SECRET.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { parseArgs } from "node:util";
import pg from "pg";

const { values: args } = parseArgs({ options: { url: { type: "string" }, examples: { type: "string" } } });
const pdf = readFileSync(new URL("../tests/fixtures/student-transcript.pdf", import.meta.url));
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const run = randomUUID();
const accounts = ["a", "b"].map((name) => ({ email: `journey-${name}-${run}@example.com`, password: `pw-${randomUUID()}` }));
const [studentA, studentB] = accounts;

let base = args.url?.replace(/\/$/, "");
let port;
let server;
const passed = (label) => console.log("PASS", label);

async function startServer() {
  server = spawn(process.execPath, ["dist/server.js"], { env: { ...process.env, NODE_ENV: "production", PORT: String(port) }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (chunk) => String(chunk).includes("listening") && resolve());
    server.once("exit", () => reject(new Error("The server did not start")));
  });
}
async function stopServer() {
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGTERM");
  assert.equal(await exited, 0, "the server shuts down cleanly");
}

async function call(path, { method, body, form, cookie } = {}) {
  const headers = {};
  if (!args.url) headers["x-forwarded-proto"] = "https"; // What Replit's proxy sends.
  if (cookie) headers.cookie = cookie;
  if (body) headers["content-type"] = "application/json";
  const response = await fetch(base + path, { method: method ?? (body || form ? "POST" : "GET"), headers, body: form ?? (body && JSON.stringify(body)) });
  const text = await response.text();
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.ok(!/passwordHash|password_hash|\$2[aby]\$/.test(text), "no password hash in a response");
  return { status: response.status, json: text ? JSON.parse(text) : null, bytes: Buffer.byteLength(text), setCookie, cookie: setCookie.split(";")[0] };
}
const ok = (result, status = 200) => {
  assert.equal(result.status, status, JSON.stringify(result.json)?.slice(0, 300));
  return result.json;
};
const login = (account) => call("/api/auth/login", { body: account });
const upload = (cookie) => {
  const form = new FormData();
  form.append("file", new Blob([pdf], { type: "application/pdf" }), "student-transcript.pdf");
  return call("/api/assessments/upload", { form, cookie });
};
const analyze = (cookie, id, rows) => call(`/api/assessments/${id}/analyze`, { cookie, body: { rows } });
const confirm = (assessment, keep = () => true) => assessment.extractedRows.map((row) => ({ rowId: row.rowId, confirmed: keep(row) }));
const assignments = (report) => Object.fromEntries(report.cards.filter((card) => card.assigned).map((card) => [card.targetId.slice(6), `${card.sourceCode} ${card.coveragePct}`]));

const EXPECTED = { "S1-01": "MATH119 51.6", "S1-04": "CENG111 64.6", "S1-06": "PHYS105 53.8", "S2-01": "MATH260 84.7", "S2-06": "PHYS106 53.3" };
const { "S1-04": _programming, ...OTHERS } = EXPECTED;

try {
  if (!base) {
    port = await new Promise((resolve) => {
      const probe = createServer().listen(0, () => {
        const { port: free } = probe.address();
        probe.close(() => resolve(free));
      });
    });
    base = `http://127.0.0.1:${port}`;
    await startServer();
  }
  console.log(`Backend: ${args.url ? "running server" : "production build"}`);

  // Account and catalog
  const registered = await call("/api/auth/register", { body: { fullName: "Journey Student", ...studentA } });
  ok(registered, 201);
  assert.match(registered.setCookie, /HttpOnly/);
  assert.match(registered.setCookie, /Secure/);
  let a = registered.cookie;
  const b = (await call("/api/auth/register", { body: { fullName: "Other Student", ...studentB } })).cookie;
  const me = ok(await call("/api/auth/me", { cookie: a }));
  assert.equal(me.student.email, studentA.email);
  const stored = (await db.query("SELECT password_hash FROM aadel.students WHERE email = $1", [studentA.email])).rows[0];
  assert.match(stored.password_hash, /^\$2b\$12\$/);
  passed("register, session, profile, hashed password");

  const universities = ok(await call("/api/universities"));
  const source = universities.universities.find((u) => u.id === "METU");
  const target = universities.universities.find((u) => u.id === "DU");
  const sourcePrograms = ok(await call(`/api/programs?university=${source.id}`));
  const targetPrograms = ok(await call(`/api/programs?university=${target.id}`));
  assert.equal(ok(await call(`/api/courses?program=${sourcePrograms.programs[0].id}`)).courses.length, 14);
  const targetCourses = ok(await call(`/api/courses?program=${targetPrograms.programs[0].id}`)).courses;
  assert.equal(targetCourses.length, 12);
  passed("universities, programs and courses");

  // Uploaded transcript
  const uploaded = ok(await upload(a), 201);
  const draft = uploaded.assessment;
  assert.equal(draft.extractedRows.length, 14);
  assert.deepEqual(ok(await call(`/api/assessments/${draft.id}`, { cookie: a })), uploaded);
  ok(await analyze(a, draft.id, confirm(draft).slice(1)), 403);
  ok(await analyze(a, draft.id, confirm(draft).map((r) => ({ ...r, grade: "AA" }))), 403);
  passed("changes to the uploaded transcript are refused");
  const race = await Promise.all(Array.from({ length: 6 }, () => analyze(a, draft.id, confirm(draft))));
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409, 409, 409, 409, 409]);
  const analyzed = race.find((r) => r.status === 200);
  const report = analyzed.json.assessment.report;
  assert.equal(report.cards.length, 12);
  assert.deepEqual(report.cards.map((c) => c.targetId).sort(), targetCourses.map((c) => c.courseId).sort());
  assert.deepEqual(assignments(report), EXPECTED);
  assert.deepEqual(report.statusCounts, { CANDIDATE: 0, NEEDS_REVIEW: 5, WEAK: 3, NO_MATCH: 4, MISSING_INFO: 0 });
  const algebra = report.cards.find((c) => c.targetId === "DU-Y1-S2-01");
  assert.equal(analyzed.json.assessment.placement.year, 1);
  assert.ok(algebra.status === "NEEDS_REVIEW" && algebra.missingCoreTopics.length > 0 && report.thresholdsProvisional);
  passed("upload, 6 simultaneous analyses (1 succeeded), verified report");

  const row = (await db.query("SELECT a.*, s.email FROM aadel.assessments a JOIN aadel.students s ON s.id = a.student_id WHERE a.id = $1", [draft.id])).rows[0];
  assert.equal(row.email, studentA.email);
  assert.deepEqual(row.extracted_rows, draft.extractedRows);
  assert.deepEqual(row.confirmed_rows, analyzed.json.assessment.confirmedRows);
  assert.deepEqual(row.report, report);
  assert.equal(row.rules_version, report.rulesVersion);
  assert.deepEqual([row.source_id, row.target_id, row.topics_id, row.aliases_id], ["source", "target", "topics", "aliases"].map((key) => report.datasets[key]));
  assert.ok(!JSON.stringify(row).includes("%PDF"));
  passed("PostgreSQL holds the original rows, confirmed rows, report, versions and owner, and no PDF");

  // AI insights: optional, so either source is fine, but the report must not change
  const askInsights = async () => {
    const start = performance.now();
    const result = ok(await call(`/api/assessments/${draft.id}/ai-insights`, { cookie: a }));
    return { result, ms: Math.round(performance.now() - start) };
  };
  const insights = await askInsights();
  const { source: insightsSource, courses: insightCourses } = insights.result.insights;
  assert.ok(["NVIDIA_AI", "LOCAL_FALLBACK"].includes(insightsSource));
  assert.deepEqual(Object.fromEntries(insightCourses.map((c) => [c.targetId.slice(6), `${c.sourceCode} ${c.coveragePct}`])), EXPECTED);
  const again = await askInsights();
  if (insightsSource === "NVIDIA_AI") assert.deepEqual(again.result, insights.result);
  ok(await call(`/api/assessments/${draft.id}/ai-insights`, { cookie: b }), 404);
  assert.deepEqual(ok(await call(`/api/assessments/${draft.id}`, { cookie: a })), analyzed.json);
  passed(`AI insights: ${insightsSource}${insights.result.insights.aiPending ? " (AI still working)" : ""} in ${insights.ms} ms, again in ${again.ms} ms, report unchanged`);

  // Manual entry, with different hours and row order
  const typed = [...draft.extractedRows].reverse().map((r) => ({ code: r.code, title: r.title, grade: r.grade, lectureHours: 99, labHours: 99 }));
  const manual = ok(await call("/api/assessments/manual", { cookie: a, body: { rows: typed } }), 201);
  const manualDone = ok(await analyze(a, manual.assessment.id, confirm(manual.assessment)));
  assert.deepEqual(manualDone.assessment.report.cards, report.cards);
  assert.ok(manualDone.assessment.report.confirmedCourses.every((c) => c.rowSource === "STUDENT_ENTERED"));
  assert.ok(report.confirmedCourses.every((c) => c.rowSource === "TRANSCRIPT"));
  passed("manual entry in reverse order with other hours gives the same cards, labelled as student-entered");

  // Other course sets, by manual entry: an uploaded transcript is confirmed as a whole
  const enter = () => call("/api/assessments/manual", { cookie: a, body: { rows: typed } });
  for (const [label, keep, expected] of [
    ["without CENG111", (r) => r.code !== "CENG111", { ...OTHERS, "S1-04": "CENG140 58.3" }],
    ["without CENG111 and CENG140", (r) => !["CENG111", "CENG140"].includes(r.code), OTHERS],
    ["MATH260 only", (r) => r.code === "MATH260", { "S2-01": "MATH260 84.7" }],
  ]) {
    const { assessment } = ok(await enter(), 201);
    const result = ok(await analyze(a, assessment.id, confirm(assessment, keep)));
    assert.deepEqual(assignments(result.assessment.report), expected, label);
    passed(`${label}: ${Object.keys(expected).length} assigned`);
  }
  const open = ok(await enter(), 201).assessment;
  const rejected = await analyze(a, open.id, confirm(open, () => false));
  assert.deepEqual([rejected.status, rejected.json.error.code], [422, "NO_ELIGIBLE_COURSES"]);
  passed("no eligible course: rejected");

  // History and ownership
  const history = await call("/api/assessments", { cookie: a });
  assert.equal(ok(history).assessments.length, 6);
  assert.ok(history.bytes < 6 * 1024 && !history.json.assessments.some((item) => "report" in item || "extractedRows" in item));
  for (const { id } of history.json.assessments) {
    ok(await call(`/api/assessments/${id}`, { cookie: b }), 404);
    ok(await analyze(b, id, [{ rowId: "r1", confirmed: true }]), 404);
    ok(await call(`/api/assessments/${id}`), 401);
  }
  assert.deepEqual(ok(await call("/api/assessments", { cookie: b })), { assessments: [] });
  passed(`history is ${history.bytes} bytes for 6 assessments; another student can open none of them`);

  // Sign out, sign in, restart
  ok(await call("/api/auth/logout", { method: "POST", cookie: a }), 204);
  ok(await call(`/api/assessments/${draft.id}`, { cookie: a }), 401);
  a = (await login(studentA)).cookie;
  assert.deepEqual(ok(await call(`/api/assessments/${draft.id}`, { cookie: a })), analyzed.json);
  passed("report identical after logout and login");
  if (server) {
    await stopServer();
    await startServer();
    assert.deepEqual(ok(await call(`/api/assessments/${draft.id}`, { cookie: a })), analyzed.json);
    assert.deepEqual(ok(await call(`/api/assessments/${manual.assessment.id}`, { cookie: a })), manualDone);
    passed("both reports identical after a server restart, with the same session");
  } else console.log("SKIP server restart: not possible with --url");

  // Response times
  const time = async (label, count, action) => {
    const times = [];
    let bytes = 0;
    for (let i = 0; i < count; i++) {
      const prepared = await action.prepare?.();
      const start = performance.now();
      const result = await action.run(prepared);
      times.push(performance.now() - start);
      assert.ok(result.status < 300, label);
      bytes = result.bytes;
    }
    times.sort((x, y) => x - y);
    const at = (q) => Math.round(times[Math.min(count - 1, Math.floor(q * count))]);
    return { request: label, runs: count, "median ms": at(0.5), "p95 ms": at(0.95), "max ms": at(1), bytes };
  };
  const table = [];
  table.push(await time("GET /api/health", 30, { run: () => call("/api/health") }));
  table.push(await time("POST /api/auth/login", 10, { run: () => login(studentA) }));
  table.push(await time("GET /api/auth/me", 30, { run: () => call("/api/auth/me", { cookie: a }) }));
  table.push(await time("GET /api/universities", 30, { run: () => call("/api/universities") }));
  table.push(await time("GET /api/programs", 30, { run: () => call("/api/programs") }));
  table.push(await time("GET /api/courses", 30, { run: () => call("/api/courses") }));
  table.push(await time("POST /api/assessments/upload", 10, { run: () => upload(a) }));
  table.push(await time("POST /api/assessments/:id/analyze", 10, {
    prepare: async () => ok(await upload(a), 201).assessment,
    run: (assessment) => analyze(a, assessment.id, confirm(assessment)),
  }));
  table.push(await time("GET /api/assessments/:id", 20, { run: () => call(`/api/assessments/${draft.id}`, { cookie: a }) }));
  table.push(await time("GET /api/assessments", 30, { run: () => call("/api/assessments", { cookie: a }) }));
  console.table(table);
  const start = performance.now();
  const parallel = await Promise.all(Array.from({ length: 40 }, () => call(`/api/assessments/${draft.id}`, { cookie: a })));
  assert.ok(parallel.every((r) => r.status === 200));
  console.log(`40 full reports requested at once: ${Math.round(performance.now() - start)} ms in total`);
  const { rows: connections } = await db.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND backend_type = 'client backend'");
  console.log(`PostgreSQL connections afterwards, all clients: ${connections[0].n}`);

  if (args.examples) {
    const sanitize = (value) => JSON.parse(JSON.stringify(value).replaceAll(studentA.email, "student@example.com").replaceAll("Journey Student", "Example Student"));
    const save = (name, value, indent) => writeFileSync(`${args.examples}/${name}`, JSON.stringify(sanitize(value), null, indent) + "\n");
    mkdirSync(args.examples, { recursive: true });
    save("upload-response.json", uploaded, 2);
    save("analyze-response.json", analyzed.json);
    save("other-responses.json", {
      "GET /api/health": ok(await call("/api/health")),
      "POST /api/auth/register": registered.json,
      "POST /api/auth/login": ok(await login(studentA)),
      "GET /api/auth/me": me,
      "PATCH /api/auth/profile": ok(await call("/api/auth/profile", { method: "PATCH", cookie: a, body: { fullName: "Journey Student" } })),
      "GET /api/universities": universities,
      "GET /api/programs": ok(await call("/api/programs")),
      "GET /api/courses?university=DU (first 2 of 12)": { courses: targetCourses.slice(0, 2) },
      "GET /api/assessments": history.json,
      "GET /api/assessments/:id/ai-insights": insights.result,
      "POST /api/assessments/manual (first row only)": { assessment: { ...manual.assessment, extractedRows: manual.assessment.extractedRows.slice(0, 1) } },
      "POST /api/assessments/:id/analyze, 422 (first row only)": { error: { ...rejected.json.error, details: { excludedRows: rejected.json.error.details.excludedRows.slice(0, 1) } } },
      "POST /api/auth/login, 401": (await call("/api/auth/login", { body: { ...studentA, password: "wrong-password" } })).json,
      "POST /api/auth/register, 400": (await call("/api/auth/register", { body: { fullName: "", email: "x", password: "short" } })).json,
    }, 2);
    console.log(`Examples written to ${args.examples}`);
  }
  console.log("ALL CHECKS PASSED");
} finally {
  server?.kill("SIGTERM");
  const emails = accounts.map((account) => account.email);
  await db.query("DELETE FROM aadel.sessions WHERE sess->>'studentId' IN (SELECT id::text FROM aadel.students WHERE email = ANY($1))", [emails]);
  await db.query("DELETE FROM aadel.students WHERE email = ANY($1)", [emails]);
  await db.end();
}
