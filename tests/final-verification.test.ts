import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { deflateSync } from "node:zlib";
import type pg from "pg";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { makePdf } from "./helpers/pdf.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const config = loadConfig({ ...process.env, NODE_ENV: "test" });
const pool = createPool(config.DATABASE_URL);
const demoPdf = readFileSync(new URL("./fixtures/student-transcript.pdf", import.meta.url));
const run = randomUUID();
const email = (name: string) => `test-${name}-${run}@example.com`;
const password = `pw-${randomUUID()}`;
const closers: (() => unknown)[] = [];

interface Options {
  method?: string;
  cookie?: string;
  body?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
}

async function serve(usePool: pg.Pool = pool) {
  const { app, sessionStore } = createApp(usePool, config);
  const server: Server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  closers.push(() => server.close(), () => sessionStore.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(path: string, options: Options = {}) {
    const headers: Record<string, string> = { ...options.headers };
    if (options.cookie) headers.cookie = options.cookie;
    if (options.body !== undefined) headers["content-type"] ??= "application/json";
    const response = await fetch(base + path, {
      method: options.method ?? (options.body !== undefined || options.form ? "POST" : "GET"),
      headers,
      body: options.form ?? (options.body === undefined ? undefined : typeof options.body === "string" ? options.body : JSON.stringify(options.body)),
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, json: (text ? JSON.parse(text) : undefined) as any, cookie: (response.headers.get("set-cookie") ?? "").split(";")[0]! };
  }
  const register = async (name: string) => {
    const result = await call("/api/auth/register", { body: { fullName: "Final Check", email: email(name), password } });
    assert.equal(result.status, 201);
    return result.cookie;
  };
  const upload = (content: Uint8Array, cookie: string, name = "transcript.pdf", type = "application/pdf") => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(content)], { type }), name);
    return call("/api/assessments/upload", { form, cookie });
  };
  return { call, register, upload };
}

const removeAccounts = async (from: pg.Pool) => {
  await from.query("DELETE FROM aadel.sessions WHERE sess->>'studentId' IN (SELECT id::text FROM aadel.students WHERE email LIKE $1)", [`test-%-${run}@example.com`]);
  await from.query("DELETE FROM aadel.students WHERE email LIKE $1", [`test-%-${run}@example.com`]);
};

after(async () => {
  await removeAccounts(pool);
  for (const close of closers) await close();
  await pool.end();
});

describe("Final verification: a database built from scratch", () => {
  const name = `aadel_verify_${run.replaceAll("-", "").slice(0, 12)}`;
  const url = new URL(config.DATABASE_URL);
  url.pathname = `/${name}`;
  const env = { ...process.env, DATABASE_URL: url.href, PGDATABASE: name };
  let fresh: pg.Pool;

  before(async () => {
    await pool.query(`CREATE DATABASE ${name}`);
    fresh = createPool(url.href);
  });
  after(async () => {
    await fresh.end();
    await pool.query(`DROP DATABASE ${name} WITH (FORCE)`);
  });

  const migrate = () => execFileSync("npm", ["run", "db:migrate"], { env, stdio: "pipe" });
  const seed = () => execFileSync("npm", ["run", "db:seed"], { env, stdio: "pipe" });

  it("initializes, seeds twice and keeps existing students, sessions and assessments", async () => {
    migrate();
    seed();
    const counts = await fresh.query(`SELECT
      (SELECT count(*)::int FROM aadel.courses WHERE dataset_id = 'METU-571-Y1-20261224-R2') AS metu,
      (SELECT count(*)::int FROM aadel.courses WHERE dataset_id = 'DU-IE-Y1-20261224') AS damascus,
      (SELECT count(*)::int FROM aadel.datasets) AS datasets`);
    assert.deepEqual(counts.rows[0], { metu: 14, damascus: 12, datasets: 4 });

    const { call, register, upload } = await serve(fresh);
    const cookie = await register("fresh");
    const draft = (await upload(demoPdf, cookie)).json.assessment;
    const rows = draft.extractedRows.map((r: any) => ({ rowId: r.rowId, confirmed: true }));
    const completed = await call(`/api/assessments/${draft.id}/analyze`, { body: { rows }, cookie });
    assert.equal(completed.json.assessment.report.assignedCount, 5);
    await upload(demoPdf, cookie);

    const snapshot = async () =>
      Promise.all(["datasets", "students", "sessions", "assessments"].map(async (table) =>
        (await fresh.query(`SELECT md5(t::text) AS hash FROM aadel.${table} t ORDER BY 1`)).rows));
    const before = await snapshot();
    assert.deepEqual(before.map((r) => r.length), [4, 1, 1, 2]);
    seed();
    migrate();
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual((await call(`/api/assessments/${draft.id}`, { cookie })).json, completed.json);
  });

  it("enforces ownership, dataset references and complete reports in the schema", async () => {
    const student = (await fresh.query("SELECT id FROM aadel.students LIMIT 1")).rows[0].id;
    const insert = (studentId: string, source: string) =>
      fresh.query(
        `INSERT INTO aadel.assessments (student_id, source_id, target_id, topics_id, aliases_id, extracted_rows)
         VALUES ($1, $2, 'DU-IE-Y1-20261224', 'AADEL-TOPICS-Y1-20261224-R2', 'AADEL-ALIASES-Y1-20261224-R2', '[]')`,
        [studentId, source],
      );
    await assert.rejects(insert(randomUUID(), "METU-571-Y1-20261224-R2"), { code: "23503" });
    await assert.rejects(insert(student, "NOPE"), { code: "23503" });
    await assert.rejects(fresh.query("UPDATE aadel.assessments SET report = NULL WHERE completed_at IS NOT NULL"), { code: "23514" });
    await assert.rejects(fresh.query("DELETE FROM aadel.datasets"), { code: "23503" });
  });
});

describe("Final verification: PDF limits", () => {
  let app: Awaited<ReturnType<typeof serve>>;
  let cookie: string;
  before(async () => {
    app = await serve();
    cookie = await app.register("pdf");
  });

  it("refuses protected, long, renamed and unsupported files, then accepts manual entry", async () => {
    const encrypted = readFileSync(new URL("./fixtures/encrypted.pdf", import.meta.url));
    const cases: [Uint8Array, number, string][] = [
      [encrypted, 422, "PDF_ENCRYPTED"],
      [makePdf(["one page"], { pages: 21 }), 422, "PDF_TOO_MANY_PAGES"],
      [Buffer.from("PK\u0003\u0004 a zip renamed to .pdf"), 415, "UNSUPPORTED_FILE_TYPE"],
      [demoPdf.subarray(0, 20_000), 422, "PDF_UNREADABLE"],
    ];
    for (const [content, status, code] of cases) {
      const result = await app.upload(content, cookie);
      assert.deepEqual([result.status, result.json.error.code], [status, code]);
    }
    assert.equal((await app.upload(makeTranscriptPages(20), cookie)).status, 201);
    const manual = await app.call("/api/assessments/manual", { cookie, body: { rows: [{ code: "MATH260", title: "Basic Linear Algebra", grade: "AA" }] } });
    assert.equal(manual.status, 201);
  });

  const makeTranscriptPages = (pages: number) => makePdf(["code|title|grade|lecture_hours|lab_hours", "MATH260|Basic Linear Algebra|AA|3|0"], { pages });

  it("stops a small PDF that expands enormously, without exhausting memory or blocking other requests", async () => {
    const bomb = makePdf([], { rawContent: deflateSync(Buffer.alloc(600e6, " "), { level: 9 }), filter: "/Filter /FlateDecode" });
    assert.ok(bomb.length < 1e6);
    const start = process.memoryUsage.rss();
    let peak = start;
    const timer = setInterval(() => (peak = Math.max(peak, process.memoryUsage.rss())), 20);
    const pending = app.upload(bomb, cookie);
    let slowest = 0;
    for (let i = 0; i < 10; i++) {
      const sent = performance.now();
      assert.equal((await app.call("/api/health")).status, 200);
      slowest = Math.max(slowest, performance.now() - sent);
    }
    const result = await pending;
    clearInterval(timer);
    assert.deepEqual([result.status, result.json.error.code], [422, "PDF_UNREADABLE"]);
    assert.ok(peak - start < 700e6, `memory grew by ${Math.round((peak - start) / 1e6)} MB`);
    assert.ok(slowest < 1000, `health took ${Math.round(slowest)} ms`);
  });

  it("stops a PDF that takes too long and keeps working", async () => {
    // Little memory per page, so only the 10-second limit can stop it.
    const slow = makePdf([], { pages: 20, rawContent: deflateSync(Buffer.from("q Q ".repeat(6e6)), { level: 9 }), filter: "/Filter /FlateDecode" });
    const start = Date.now();
    const result = await app.upload(slow, cookie);
    assert.deepEqual([result.status, result.json.error.code], [422, "PDF_UNREADABLE"]);
    const elapsed = Date.now() - start;
    assert.ok(elapsed > 9_000 && elapsed < 15_000, `stopped after ${elapsed} ms`);
    assert.equal((await app.upload(demoPdf, cookie)).status, 201);
  });

  it("handles many uploads at once", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => app.upload(demoPdf, cookie)));
    assert.ok(results.every((r) => r.status === 201 && r.json.assessment.extractedRows.length === 14));
    assert.equal(new Set(results.map((r) => r.json.assessment.id)).size, 20);
  });
});

describe("Final verification: rate limits", () => {
  const from = (ip: string) => ({ "x-forwarded-for": `${ip}, 10.0.0.1` });
  const assertLimited = (result: { status: number; json: any; headers: Headers }) => {
    assert.deepEqual([result.status, result.json.error.code], [429, "RATE_LIMITED"]);
    assert.ok(Number(result.headers.get("retry-after")) > 0);
    assert.equal(result.json.error.details.retryAfterSeconds, Number(result.headers.get("retry-after")));
  };

  it("limits failed sign-ins per visitor and account, without blocking others", async () => {
    const { call, register } = await serve();
    await register("limited");
    await register("neighbour");
    const login = (name: string, secret: string, ip: string) => call("/api/auth/login", { body: { email: email(name), password: secret }, headers: from(ip) });
    for (let i = 0; i < 15; i++) assert.equal((await login("limited", password, "203.0.113.1")).status, 200, "successful sign-ins do not count");
    for (let i = 0; i < 10; i++) assert.equal((await login("limited", "wrong-password", "203.0.113.1")).status, 401);
    assertLimited(await login("limited", "wrong-password", "203.0.113.1"));
    assertLimited(await login("limited", password, "203.0.113.1"));
    assert.equal((await login("neighbour", password, "203.0.113.1")).status, 200, "another account on the same network");
    assert.equal((await login("limited", password, "203.0.113.2")).status, 200, "the owner on another network");
  });

  it("cannot be avoided with a forged address, letter case or IPv6 rotation", async () => {
    const { call, register } = await serve();
    await register("forged");
    const attempt = (address: string, i: number) =>
      call("/api/auth/login", { body: { email: i % 2 ? email("forged").toUpperCase() : email("forged"), password: "wrong-password" }, headers: { "x-forwarded-for": address } });
    for (let i = 0; i < 10; i++) await attempt(`198.51.100.${i}, 203.0.113.9, 10.0.0.1`, i);
    assertLimited(await attempt("198.51.100.99, 203.0.113.9, 10.0.0.1", 0));
    for (let i = 0; i < 10; i++) await attempt(`2001:db8:1:2::${i + 1}, 10.0.0.1`, i);
    assertLimited(await attempt("2001:db8:1:2::ffff, 10.0.0.1", 0));
  });

  it("limits registrations per visitor", async () => {
    const { call } = await serve();
    // Invalid bodies are cheap and count too.
    const attempt = (ip: string) => call("/api/auth/register", { body: {}, headers: from(ip) });
    for (let i = 0; i < 100; i++) assert.equal((await attempt("203.0.113.3")).status, 400);
    assertLimited(await attempt("203.0.113.3"));
    assert.equal((await attempt("203.0.113.4")).status, 400);
  });

  it("limits uploads per student", async () => {
    const { register, upload, call } = await serve();
    const [first, second] = [await register("uploads-1"), await register("uploads-2")];
    const junk = Buffer.from("not a pdf");
    for (let i = 0; i < 60; i++) assert.equal((await upload(junk, first)).status, 415);
    assertLimited(await upload(junk, first));
    assert.equal((await upload(junk, second)).status, 415);
    assert.equal((await call("/api/assessments", { cookie: first })).status, 200);
  });
});

describe("Final verification: input handling and eligibility", () => {
  let app: Awaited<ReturnType<typeof serve>>;
  let cookie: string;
  before(async () => {
    app = await serve();
    cookie = await app.register("input");
  });
  // Only manual entry lets the student choose the latest attempt.
  const draft = async (lines: string[]) => {
    const rows = lines.map((line) => line.split("|")).map(([code, title, grade]) => ({ code, title, grade }));
    return (await app.call("/api/assessments/manual", { body: { rows }, cookie })).json.assessment.id as string;
  };
  const analyze = (id: string, rows: unknown[]) => app.call(`/api/assessments/${id}/analyze`, { body: { rows }, cookie });
  const eligible = (result: any) => result.json.assessment.report.confirmedCourses.map((c: any) => c.code);
  const excluded = (result: any) => result.json.assessment.report.excludedRows.map((r: any) => [r.rowId, r.exclusionReasons.map((x: any) => x.code)]);
  const MATH = "MATH260|Basic Linear Algebra";
  const OTHER = "PHYS105|General Physics I|AA|3|2";

  it("does not use an older pass when the latest attempt is unknown", async () => {
    const lines = [`${MATH}|BB|3|0`, `${MATH}|??|3|0`, OTHER];
    const rows = [{ rowId: "r1", confirmed: true }, { rowId: "r2", confirmed: true, latestAttempt: true }, { rowId: "r3", confirmed: true }];
    const marked = await analyze(await draft(lines), rows);
    assert.deepEqual(eligible(marked), ["PHYS105"]);
    assert.deepEqual(excluded(marked), [["r1", ["ATTEMPT_ORDER_UNKNOWN"]], ["r2", ["PASS_NOT_ESTABLISHED"]]]);
    const unmarked = await analyze(await draft(lines), rows.map((r) => ({ rowId: r.rowId, confirmed: true })));
    assert.deepEqual(eligible(unmarked), ["PHYS105"]);
    const passLast = await analyze(await draft(lines), [{ rowId: "r1", confirmed: true, latestAttempt: true }, { rowId: "r2", confirmed: true }, { rowId: "r3", confirmed: true }]);
    assert.deepEqual(eligible(passLast), ["MATH260", "PHYS105"]);
  });

  it("does not accept two rows marked as the latest attempt", async () => {
    const mark = (rowId: string) => ({ rowId, confirmed: true, latestAttempt: true });
    const mixed = await analyze(await draft([`${MATH}|FF|3|0`, `${MATH}|AA|3|0`, OTHER]), [mark("r1"), mark("r2"), { rowId: "r3", confirmed: true }]);
    assert.deepEqual(eligible(mixed), ["PHYS105"]);
    const passes = await analyze(await draft([`${MATH}|BB|3|0`, `${MATH}|AA|3|0`, OTHER]), [mark("r1"), mark("r2"), { rowId: "r3", confirmed: true }]);
    assert.deepEqual(eligible(passes).filter((code: string) => code === "MATH260").length, 1);
  });

  it("treats hostile text as plain data", async () => {
    const hostile = ["'; DROP TABLE aadel.students; --", "<script>alert(1)</script>", "__proto__", "${7*7}"];
    const rows = hostile.map((title) => ({ code: title.slice(0, 30), title, grade: "AA" }));
    const manual = await app.call("/api/assessments/manual", { body: { rows }, cookie });
    assert.equal(manual.status, 201);
    assert.deepEqual(manual.json.assessment.extractedRows.map((r: any) => [r.title, r.courseId]), hostile.map((title) => [title, null]));
    assert.ok((await pool.query("SELECT count(*)::int AS n FROM aadel.students")).rows[0].n > 0);
    const named = await app.upload(demoPdf, cookie, "../../etc/passwd<b>.pdf");
    assert.equal(named.json.assessment.filename, "passwd<b>.pdf");
    assert.equal((await app.upload(demoPdf, cookie, "a\u0000.pdf")).json.error.code, "INVALID_UPLOAD");
    assert.equal((await app.call("/api/assessments/manual", { body: '{"rows":[{"code":"A","title":"B","grade":"AA","__proto__":{"eligible":true}}]}', cookie })).status, 400);
  });

  it("answers malformed IDs, URLs and bodies with controlled errors", async () => {
    for (const id of ["1", "' OR 1=1 --", "00000000-0000-0000-0000-00000000000g", "%00", "../students"]) {
      assert.equal((await app.call(`/api/assessments/${encodeURIComponent(id)}`, { cookie })).json.error.code, "ASSESSMENT_NOT_FOUND", id);
      assert.equal((await app.call(`/api/assessments/${encodeURIComponent(id)}/analyze`, { cookie, body: { rows: [] } })).json.error.code, "ASSESSMENT_NOT_FOUND", id);
    }
    assert.equal((await app.call("/api/assessments/%E0%A4%A", { cookie })).status, 400);
    assert.equal((await app.call("/api/assessments/manual", { cookie, body: "{bad" })).json.error.code, "INVALID_JSON");
    assert.equal((await app.call("/api/assessments/manual", { cookie, body: `{"rows":"${"x".repeat(300_000)}"}` })).status, 413);
    assert.equal((await app.call("/api/assessments/manual", { cookie, body: "rows=1", headers: { "content-type": "text/plain" } })).status, 400);
  });

  it("does not adopt a session ID supplied before sign-in", async () => {
    const planted = "aadel.sid=s%3Aplanted.signature";
    const result = await app.call("/api/auth/login", { cookie: planted, body: { email: email("input"), password } });
    assert.equal(result.status, 200);
    assert.ok(result.cookie && !result.cookie.includes("planted"));
    assert.equal((await app.call("/api/auth/me", { cookie: planted })).status, 401);
  });

  it("fails in a controlled way when PostgreSQL is unreachable", async () => {
    const broken = createPool("postgresql://nobody:nothing@127.0.0.1:1/none");
    closers.push(() => broken.end());
    const { call } = await serve(broken);
    assert.deepEqual([(await call("/api/health")).status], [503]);
    for (const result of [await call("/api/courses"), await call("/api/auth/login", { body: { email: email("input"), password } })]) {
      assert.deepEqual([result.status, result.json.error], [500, { code: "INTERNAL_ERROR", message: "Something went wrong" }]);
    }
  });
});

describe("Final verification: API contract", () => {
  const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const contract = file("docs/API-Contract.md");
  const documented = (word: string) => new RegExp(`(?<![A-Za-z_])${word}(?![A-Za-z_])`).test(contract) || (/(En|Ar)$/.test(word) && contract.includes(`${word.slice(0, -2)}*`));

  it("documents every error, notice and reason code in the source", () => {
    const source = (readdirSync(new URL("../src", import.meta.url), { recursive: true }) as string[]).filter((name) => name.endsWith(".ts")).map((name) => file(`src/${name}`)).join("\n");
    const codes = new Set([...source.matchAll(/["\s]([A-Z]{3,}(?:_[A-Z]+)+)(?=["]|: \[)/g)].map((m) => m[1]!));
    // Never sent to a client: worker and multer codes, and a matching-service guard the HTTP layer cannot reach.
    const internal = new Set(["INVALID_COURSE_IDS", "TOO_MANY_PAGES", "LIMIT_FILE_SIZE", "LIMIT_UNEXPECTED_FILE", "LIMIT_FILE_COUNT"]);
    assert.ok(codes.size > 40);
    assert.deepEqual([...codes].filter((code) => !internal.has(code) && !documented(code)), []);
  });

  it("documents every field in the real response examples", () => {
    const missing = new Set<string>();
    const visit = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") {
        for (const [key, inner] of Object.entries(value)) {
          if (!documented(key)) missing.add(key);
          visit(inner);
        }
      }
    };
    for (const name of ["upload-response", "analyze-response"]) visit(JSON.parse(file(`docs/examples/${name}.json`)));
    Object.values(JSON.parse(file("docs/examples/other-responses.json"))).forEach(visit);
    assert.deepEqual([...missing], []);
  });
});
