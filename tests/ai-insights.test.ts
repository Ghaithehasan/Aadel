import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, describe, it } from "node:test";
import type pg from "pg";
import { insightContext } from "../src/ai/insight-context.js";
import { validateInsights } from "../src/ai/insight-validation.js";
import { createNvidiaClient, NVIDIA_MODEL } from "../src/ai/nvidia-client.js";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const config = loadConfig({ ...process.env, NODE_ENV: "test" });
const pool = createPool(config.DATABASE_URL);
const demoPdf = readFileSync(new URL("./fixtures/student-transcript.pdf", import.meta.url));
const run = randomUUID();
const KEY = `test-key-${run}`;
const password = `pw-${randomUUID()}`;
const closers: (() => unknown)[] = [];

// A local stand-in for NVIDIA. Each test sets how it behaves.
type Handler = (req: IncomingMessage, res: ServerResponse, body: any) => void;
let provider: Handler;
let calls: { headers: IncomingMessage["headers"]; body: any }[] = [];
let providerUrl: string;
const providerServer = createServer((req, res) => {
  let text = "";
  req.on("data", (chunk) => (text += chunk));
  req.on("end", () => {
    const body = JSON.parse(text);
    calls.push({ headers: req.headers, body });
    provider(req, res, body);
  });
});

interface Answer {
  summary: string;
  steps: string[];
  courses: { id: number; why: string; advice: string }[];
}
const dataOf = (body: any) => JSON.parse(body.messages[0].content.split("\nDATA:\n")[1]);
function goodAnswer(data: any): Answer {
  return {
    summary: `لديك ${data.totals.withProposal} مقررات مقترحة من أصل ${data.totals.damascusCourses}، وهي نتيجة مبدئية.`,
    steps: ["جهّز التوصيف الرسمي لكل مقرر مقترح.", "اعرض التقرير على الكلية لاتخاذ القرار."],
    courses: data.courses.map((c: any) => ({
      id: c.id,
      why: `اقتُرح ${c.metuCourse.split(" ")[0]} لأن التغطية ${c.coveragePercent}%، ويحتاج إلى مراجعة بشرية.`,
      advice: `راجع الموضوعات الأساسية: ${c.missingEssentialTopics.join("، ")}.`,
    })),
  };
}
const send = (res: ServerResponse, content: unknown, finish = "stop") =>
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ finish_reason: finish, message: { role: "assistant", content } }] }));
const works: Handler = (_req, res, body) => send(res, JSON.stringify(goodAnswer(dataOf(body))));
const answers = (change: (answer: Answer) => unknown): Handler => (_req, res, body) => {
  const answer = goodAnswer(dataOf(body));
  send(res, JSON.stringify(change(answer) ?? answer));
};

async function serve(options: { key?: string; url?: string; timeoutMs?: number; usePool?: pg.Pool } = {}) {
  const ai = createNvidiaClient("key" in options ? options.key : KEY, { url: options.url ?? providerUrl, ...(options.timeoutMs && { timeoutMs: options.timeoutMs }) });
  const { app, sessionStore } = createApp(options.usePool ?? pool, config, ai);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  closers.push(() => server.close(), () => sessionStore.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (path: string, init: { cookie?: string; body?: unknown; form?: FormData } = {}) => {
    const headers: Record<string, string> = {};
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body) headers["content-type"] = "application/json";
    const response = await fetch(base + path, { method: init.body || init.form ? "POST" : "GET", headers, body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined) });
    return { status: response.status, json: (await response.json()) as any, cookie: (response.headers.get("set-cookie") ?? "").split(";")[0]! };
  };
  return { call, insights: (id: string, as: string | undefined = owner) => call(`/api/assessments/${id}/ai-insights`, { cookie: as }) };
}

let app: Awaited<ReturnType<typeof serve>>;
let owner: string;
let other: string;

async function draft() {
  const form = new FormData();
  form.append("file", new Blob([demoPdf], { type: "application/pdf" }), "private-file-name.pdf");
  const { status, json } = await app.call("/api/assessments/upload", { form, cookie: owner });
  assert.equal(status, 201);
  return json.assessment;
}
async function completed(from = draft) {
  const { id, extractedRows } = await from();
  const rows = extractedRows.map((row: any) => ({ rowId: row.rowId, confirmed: true }));
  const { status, json } = await app.call(`/api/assessments/${id}/analyze`, { body: { rows }, cookie: owner });
  assert.equal(status, 200);
  return json.assessment;
}
const cachedRows = async (id: string) => (await pool.query("SELECT * FROM aadel.ai_insights WHERE assessment_id = $1", [id])).rows;
const stored = async (id: string) => (await pool.query("SELECT md5(a::text) AS hash FROM aadel.assessments a WHERE id = $1", [id])).rows[0].hash;

// The reason for each fallback is only logged, so tests read it there.
const originals = { warn: console.warn, error: console.error };
let logs: string[] = [];
console.warn = console.error = (...args: unknown[]) => void logs.push(args.map(String).join(" "));

function assertFallback(result: { status: number; json: any }, report: any, aiPending = false) {
  assert.equal(result.status, 200);
  const { insights } = result.json;
  assert.deepEqual([insights.source, insights.model, insights.promptVersion, insights.generatedAt], ["LOCAL_FALLBACK", null, null, null]);
  assert.equal(insights.aiPending, aiPending);
  assert.ok(insights.summaryAr.includes("12") && insights.nextStepsAr.length > 0);
  for (const course of insights.courses) {
    const card = report.cards.find((c: any) => c.targetId === course.targetId);
    assert.ok(course.explanationAr.startsWith(card.explanationAr), "uses the report's own explanation");
    for (const topic of card.missingCoreTopics) assert.ok(course.topicAdviceAr.includes(topic.nameAr));
  }
}

before(async () => {
  await new Promise<void>((resolve) => providerServer.listen(0, "127.0.0.1", resolve));
  providerUrl = `http://127.0.0.1:${(providerServer.address() as AddressInfo).port}/v1/chat/completions`;
  app = await serve();
  const register = async (name: string) =>
    (await app.call("/api/auth/register", { body: { fullName: "Private Person", email: `test-${name}-${run}@example.com`, password } })).cookie;
  owner = await register("ai-owner");
  other = await register("ai-other");
});
beforeEach(() => {
  calls = [];
  logs = [];
  provider = works;
});
after(async () => {
  Object.assign(console, originals);
  await pool.query("DELETE FROM aadel.sessions WHERE sess->>'studentId' IN (SELECT id::text FROM aadel.students WHERE email LIKE $1)", [`test-%-${run}@example.com`]);
  await pool.query("DELETE FROM aadel.students WHERE email LIKE $1", [`test-%-${run}@example.com`]);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM aadel.ai_insights i LEFT JOIN aadel.assessments a ON a.id = i.assessment_id WHERE a.id IS NULL")).rows[0].n, 0);
  for (const close of closers) await close();
  providerServer.closeAllConnections();
  providerServer.close();
  await pool.end();
});

describe("AI insights: successful response", () => {
  it("returns AI texts with the report's own facts, and leaves the assessment unchanged", async () => {
    const { id, report } = await completed();
    assert.deepEqual([report.cards.length, report.assignedCount, report.statusCounts], [12, 5, { CANDIDATE: 0, NEEDS_REVIEW: 5, WEAK: 3, NO_MATCH: 4, MISSING_INFO: 0 }]);
    const before = await stored(id);
    const { status, json } = await app.insights(id);
    assert.equal(status, 200);
    assert.deepEqual([json.insights.source, json.insights.model, json.insights.assessmentId], ["NVIDIA_AI", NVIDIA_MODEL, id]);
    assert.equal(json.insights.courses.length, 5);
    for (const course of json.insights.courses) {
      const card = report.cards.find((c: any) => c.targetId === course.targetId);
      for (const field of ["targetNameAr", "status", "sourceCode", "coveragePct", "missingCoreTopics"]) assert.deepEqual(course[field], card[field]);
      assert.ok(course.explanationAr.includes(`${card.sourceCode} لأن التغطية ${card.coveragePct}%`));
    }
    assert.equal(await stored(id), before);
    assert.deepEqual((await app.call(`/api/assessments/${id}`, { cookie: owner })).json.assessment.report, report);
  });

  it("sends the agreed request and no personal data", async () => {
    const assessment = await completed();
    await app.insights(assessment.id);
    assert.equal(calls.length, 1);
    const { headers, body } = calls[0]!;
    assert.equal(headers.authorization, `Bearer ${KEY}`);
    const { messages, ...settings } = body;
    assert.deepEqual(settings, { model: NVIDIA_MODEL, temperature: 0.3, top_p: 1, max_tokens: 6144, stream: false, reasoning_effort: "high" });
    const sent = JSON.stringify(body);
    for (const secret of ["Private Person", "@example.com", password, "private-file-name", assessment.id, owner.split("=")[1]!, "IMPORT DATA", "grade"]) assert.ok(!sent.includes(secret), secret);
    assert.deepEqual(Object.keys(dataOf(body)), ["totals", "courses", "weakCourses", "noOverlapCourses"]);
    assert.equal(messages.length, 1);
  });

  it("handles an assessment with no proposal", async () => {
    const { id, report } = await completed(async () =>
      (await app.call("/api/assessments/manual", { body: { rows: [{ code: "BA100", title: "Career Planning", grade: "S" }] }, cookie: owner })).json.assessment);
    assert.equal(report.assignedCount, 0);
    provider = (_req, res) => res.writeHead(503).end();
    assertFallback(await app.insights(id), report);
    provider = works;
    const { insights } = (await app.insights(id)).json;
    assert.deepEqual([insights.source, insights.courses], ["NVIDIA_AI", []]);
  });
});

describe("AI insights: cache and simultaneous requests", () => {
  it("reuses the stored texts, also after a restart and without a key", async () => {
    const { id } = await completed();
    const first = await app.insights(id);
    const [row] = await cachedRows(id);
    assert.deepEqual([row.model, row.prompt_version, row.created_at.toISOString()], [NVIDIA_MODEL, first.json.insights.promptVersion, first.json.insights.generatedAt]);
    assert.deepEqual((await app.insights(id)).json, first.json);
    const restarted = await serve({ key: undefined });
    assert.deepEqual((await restarted.insights(id)).json, first.json);
    assert.equal(calls.length, 1);
    await pool.query("UPDATE aadel.ai_insights SET prompt_version = 'older' WHERE assessment_id = $1", [id]);
    await app.insights(id);
    assert.equal(calls.length, 2, "another prompt version is not reused");
    assert.equal((await cachedRows(id)).length, 2);
    await pool.query("DELETE FROM aadel.assessments WHERE id = $1", [id]);
    assert.equal((await cachedRows(id)).length, 0);
  });

  it("makes one provider call for simultaneous requests", async () => {
    const { id } = await completed();
    provider = (req, res, body) => setTimeout(() => works(req, res, body), 200);
    const results = await Promise.all(Array.from({ length: 12 }, () => app.insights(id)));
    assert.equal(calls.length, 1);
    for (const result of results) assert.deepEqual(result, results[0]);
    assert.equal(results[0]!.json.insights.source, "NVIDIA_AI");
    assert.equal((await cachedRows(id)).length, 1);
  });

  it("still answers when the cache table cannot be used", async () => {
    const { id } = await completed();
    const usePool = new Proxy(pool, {
      get(target, name) {
        if (name === "query") return (sql: any, ...rest: any[]) => (String(sql).includes("ai_insights") ? Promise.reject(new Error("no such table")) : (target.query as any)(sql, ...rest));
        const value = Reflect.get(target, name);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const { insights } = await serve({ usePool });
    assert.equal((await insights(id)).json.insights.source, "NVIDIA_AI");
  });
});

describe("AI insights: automatic local fallback", () => {
  let id: string;
  let report: any;
  before(async () => {
    ({ id, report } = await completed());
  });
  const expectFallback = async (from: Awaited<ReturnType<typeof serve>>, reason: string) => {
    logs = [];
    assertFallback(await from.insights(id), report);
    assert.deepEqual(logs, [`AI insights: local fallback: ${reason}`]);
    assert.equal((await cachedRows(id)).length, 0, "a failure is not cached");
  };

  it("missing API key", async () => {
    for (const key of [undefined, ""]) await expectFallback(await serve({ key }), "no API key");
    assert.equal(calls.length, 0);
  });

  it("invalid API key, outage and provider rate limit", async () => {
    const reasons = { 401: "API key refused", 403: "API key refused", 429: "provider rate limit", 404: "provider status 404", 500: "provider status 500", 503: "provider status 503" };
    for (const [status, reason] of Object.entries(reasons)) {
      provider = (_req, res) => res.writeHead(Number(status), { "content-type": "application/json" }).end('{"detail":"no"}');
      await expectFallback(app, reason);
    }
    assert.equal(calls.length, 6, "one attempt each");
  });

  it("network failure", async () => {
    await expectFallback(await serve({ url: "http://127.0.0.1:1/" }), "network failure");
    await expectFallback(await serve({ url: "http://nvidia.invalid/" }), "network failure");
    provider = (_req, res) => void res.writeHead(200, { "content-length": "1000" }).write("{", () => res.destroy());
    await expectFallback(app, "network failure");
  });

  it("never shows or logs the key", async () => {
    const malformed = await (await serve({ key: `${KEY}\nbroken` })).insights(id);
    provider = (req, res) => res.writeHead(401).end(req.headers.authorization);
    const refused = await app.insights(id);
    assert.equal(logs.length, 2);
    assert.ok(![...logs, JSON.stringify([malformed, refused])].some((text) => text.includes(KEY)));
  });

  it("stops a provider that never answers", async () => {
    provider = () => {};
    await expectFallback(await serve({ timeoutMs: 200 }), "timeout");
  });

  it("answers within 8 seconds without delaying the report, and stores a slower AI answer", async () => {
    const { id, report } = await completed();
    provider = (req, res, body) => setTimeout(() => works(req, res, body), 9_000);
    const start = Date.now();
    const pending = app.insights(id);
    const read = await app.call(`/api/assessments/${id}`, { cookie: owner });
    assert.deepEqual(read.json.assessment.report, report);
    assert.ok(Date.now() - start < 2_000);
    assertFallback(await pending, report, true);
    const elapsed = Date.now() - start;
    assert.ok(elapsed > 7_500 && elapsed < 9_000, `${elapsed} ms`);
    const later = await app.insights(id);
    assert.deepEqual([later.json.insights.source, later.json.insights.aiPending], ["NVIDIA_AI", false]);
    assert.equal(calls.length, 1, "the second request joins the running one");
    assert.equal((await cachedRows(id)).length, 1);
  });

  it("invalid AI responses", async () => {
    const cases: [string, Handler][] = [
      ["no text", (_req, res) => res.writeHead(200).end("<html>")],
      ["no text", (_req, res) => res.writeHead(200).end('{"choices":[]}')],
      ["no text", (_req, res) => send(res, null)],
      ["wrong structure", (_req, res) => send(res, "هذه نصيحة بلا بنية.")],
      ["cut off", (_req, res, body) => send(res, JSON.stringify(goodAnswer(dataOf(body))), "length")],
      ["wrong structure", answers(({ steps, courses }) => ({ steps, courses }))],
      ["wrong courses", answers((a) => void a.courses.pop())],
      ["wrong courses", answers((a) => void (a.courses[1]!.id = 1))],
      ["wrong courses", answers((a) => void (a.courses[4]!.id = 99))],
      ["changed percentage", answers((a) => void (a.courses[0]!.why = "اقتُرح هذا المقرر لأن التغطية 95%، وهو يحتاج إلى مراجعة."))],
      ["changed percentage", answers((a) => void (a.courses[0]!.why = "اقتُرح هذا المقرر لأن التغطية 84.7%، وهو يحتاج إلى مراجعة."))], // Another course's percentage.
      ["changed percentage", answers((a) => void (a.summary = "متوسط التغطية في مقرراتك المقترحة هو ٩٩٪ تقريبًا."))],
      ["unknown course code", answers((a) => void (a.steps[0] = "ننصحك بدراسة المقرر CS 999 قبل بدء الدراسة."))],
      ["unknown number", answers((a) => void (a.summary = "لديك 37 مقررًا مقترحًا، وهي نتيجة مبدئية."))],
      ["not Arabic", answers((a) => void (a.summary = "Your courses were compared and need a review."))],
    ];
    for (const [reason, handler] of cases) {
      provider = handler;
      await expectFallback(app, `invalid response: ${reason}`);
    }
    assert.equal(calls.length, cases.length);
  });

  it("uses AI again as soon as the provider recovers", async () => {
    assert.equal((await app.insights(id)).json.insights.source, "NVIDIA_AI");
    assert.equal((await cachedRows(id)).length, 1);
  });

  it("accepts Arabic digits, reasoning text and code fences", () => {
    const context = insightContext(report);
    const answer = goodAnswer(context);
    answer.courses[0]!.why = "اقتُرح هذا المقرر لأن التغطية ٥١٫٦٪، وهو يحتاج إلى مراجعة.";
    const wrapped = `<think>{"draft": 77%}</think>\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\``;
    assert.deepEqual(validateInsights(wrapped, context), answer);
  });
});

describe("AI insights: access and limits", () => {
  it("requires sign-in, ownership and a completed assessment, before any provider call", async () => {
    const { id } = await completed();
    const open = await draft();
    assert.deepEqual((await app.insights(id, "")).json.error.code, "UNAUTHORIZED");
    for (const [target, as, status, code] of [[id, other, 404, "ASSESSMENT_NOT_FOUND"], [randomUUID(), owner, 404, "ASSESSMENT_NOT_FOUND"], ["nope", owner, 404, "ASSESSMENT_NOT_FOUND"], [open.id, owner, 409, "ASSESSMENT_NOT_COMPLETED"]] as const) {
      const result = await app.insights(target, as);
      assert.deepEqual([result.status, result.json.error.code], [status, code]);
    }
    assert.equal(calls.length, 0);
    // Another student cannot join a running or cached request either.
    provider = (req, res, body) => setTimeout(() => works(req, res, body), 200);
    const running = app.insights(id);
    assert.equal((await app.insights(id, other)).status, 404);
    assert.equal((await running).status, 200);
    assert.equal((await app.insights(id, other)).status, 404);
  });

  it("limits requests per student", async () => {
    const limited = await serve();
    for (let i = 0; i < 60; i++) assert.equal((await limited.insights(randomUUID())).status, 404);
    const result = await limited.insights(randomUUID());
    assert.deepEqual([result.status, result.json.error.code], [429, "RATE_LIMITED"]);
    assert.equal((await limited.insights(randomUUID(), other)).status, 404);
  });
});
