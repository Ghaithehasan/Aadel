import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { runMigration } from "../src/db/migration.js";
import { createPool } from "../src/db/pool.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const config = loadConfig({ ...process.env, NODE_ENV: "test" });
const pool = createPool(config.DATABASE_URL);
const run = randomUUID();
const email = `test-${run}@example.com`;
const newEmail = `test-new-${run}@example.com`;
const otherEmail = `test-other-${run}@example.com`;
const password = `pw-${randomUUID()}`;
const servers: Server[] = [];
const stores: { close(): unknown }[] = [];

async function serve(overrides: Partial<typeof config> = {}) {
  const { app, sessionStore } = createApp(pool, { ...config, ...overrides });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  servers.push(server);
  stores.push(sessionStore);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

let base: string;
let cookie = "";

async function call(method: string, path: string, options: { body?: unknown; cookie?: string; raw?: string; url?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.cookie) headers.cookie = options.cookie;
  const body = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch((options.url ?? base) + path, { method, headers, body });
  const text = await response.text();
  assert.ok(!/passwordHash|password_hash|\$2[aby]\$/.test(text), "response exposed a password hash");
  const setCookie = response.headers.get("set-cookie") ?? "";
  return { status: response.status, json: text ? JSON.parse(text) : undefined, setCookie, cookie: setCookie.split(";")[0]! };
}

describe("AADEL Phase 1", () => {
  before(async () => {
    base = await serve();
  });

  after(async () => {
    // Removes only the rows created by this run.
    const emails = [email, newEmail, otherEmail];
    await pool.query(
      "DELETE FROM aadel.sessions WHERE sess->>'studentId' IN (SELECT id::text FROM aadel.students WHERE email = ANY($1))",
      [emails],
    );
    await pool.query("DELETE FROM aadel.students WHERE email = ANY($1)", [emails]);
    for (const server of servers) server.close();
    for (const store of stores) await store.close();
    await pool.end();
  });

  it("connects to PostgreSQL and reports health", async () => {
    assert.equal((await pool.query("SELECT 1 AS ok")).rows[0].ok, 1);
    const health = await call("GET", "/api/health");
    assert.equal(health.status, 200);
    assert.deepEqual(health.json, { status: "ok", database: "connected" });
  });

  it("applies the migration repeatably and creates all tables and views", async () => {
    await runMigration(pool);
    const { rows } = await pool.query(
      "SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = 'aadel' ORDER BY table_name",
    );
    assert.deepEqual(
      rows.map((row) => `${row.table_name}:${row.table_type}`),
      ["ai_insights:BASE TABLE", "assessments:BASE TABLE", "course_topics:VIEW", "courses:VIEW", "datasets:BASE TABLE",
        "sessions:BASE TABLE", "sources:VIEW", "students:BASE TABLE"],
    );
  });

  it("registers a student, normalizing the email and hashing the password", async () => {
    const result = await call("POST", "/api/auth/register", {
      body: { fullName: "  Test Student  ", email: `  ${email.toUpperCase()} `, password },
    });
    assert.equal(result.status, 201);
    assert.equal(result.json.student.email, email);
    assert.equal(result.json.student.fullName, "Test Student");
    assert.match(result.setCookie, /HttpOnly/);
    assert.match(result.setCookie, /SameSite=Lax/);
    const { rows } = await pool.query("SELECT password_hash FROM aadel.students WHERE email = $1", [email]);
    assert.match(rows[0].password_hash, /^\$2b\$12\$/);
    const sessions = await pool.query("SELECT 1 FROM aadel.sessions WHERE sess->>'studentId' = $1", [result.json.student.id]);
    assert.equal(sessions.rowCount, 1);
  });

  it("rejects a duplicate email regardless of case", async () => {
    const result = await call("POST", "/api/auth/register", {
      body: { fullName: "Other", email: email.toUpperCase(), password },
    });
    assert.equal(result.status, 409);
    assert.equal(result.json.error.code, "EMAIL_TAKEN");
  });

  it("rejects invalid input and malformed JSON", async () => {
    const invalid = await call("POST", "/api/auth/register", { body: { fullName: " ", email: "nope", password: "short" } });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.code, "VALIDATION_ERROR");
    const tooLong = await call("POST", "/api/auth/register", {
      body: { fullName: "A", email: otherEmail, password: "x".repeat(73) },
    });
    assert.equal(tooLong.status, 400);
    const malformed = await call("POST", "/api/auth/login", { raw: "{bad" });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.json.error.code, "INVALID_JSON");
  });

  it("logs in with correct credentials and issues a new session ID", async () => {
    const first = await call("POST", "/api/auth/login", { body: { email, password } });
    assert.equal(first.status, 200);
    const second = await call("POST", "/api/auth/login", { body: { email, password }, cookie: first.cookie });
    assert.equal(second.status, 200);
    assert.notEqual(second.cookie, first.cookie);
    assert.equal((await call("GET", "/api/auth/me", { cookie: first.cookie })).status, 401);
    cookie = second.cookie;
  });

  it("rejects an incorrect password and an unknown email identically", async () => {
    const wrong = await call("POST", "/api/auth/login", { body: { email, password: "wrong-password" } });
    const unknown = await call("POST", "/api/auth/login", { body: { email: otherEmail, password } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.json, unknown.json);
    assert.equal(wrong.setCookie, "");
  });

  it("returns the authenticated profile", async () => {
    const result = await call("GET", "/api/auth/me", { cookie });
    assert.equal(result.status, 200);
    assert.equal(result.json.student.email, email);
  });

  it("updates the profile and requires the password to change email", async () => {
    const renamed = await call("PATCH", "/api/auth/profile", { cookie, body: { fullName: "Updated Student" } });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.json.student.fullName, "Updated Student");

    const refused = await call("PATCH", "/api/auth/profile", { cookie, body: { email: newEmail } });
    assert.equal(refused.status, 403);

    const changed = await call("PATCH", "/api/auth/profile", { cookie, body: { email: newEmail, currentPassword: password } });
    assert.equal(changed.status, 200);
    assert.equal(changed.json.student.email, newEmail);

    const forbiddenField = await call("PATCH", "/api/auth/profile", { cookie, body: { fullName: "A", id: randomUUID() } });
    assert.equal(forbiddenField.status, 400);
  });

  it("rejects changing to another student's email", async () => {
    await call("POST", "/api/auth/register", { body: { fullName: "Second", email: otherEmail, password } });
    const result = await call("PATCH", "/api/auth/profile", { cookie, body: { email: otherEmail, currentPassword: password } });
    assert.equal(result.status, 409);
  });

  it("logs out and invalidates the session", async () => {
    const result = await call("POST", "/api/auth/logout", { cookie });
    assert.equal(result.status, 204);
    assert.match(result.setCookie, /aadel\.sid=;/);
    assert.equal((await call("GET", "/api/auth/me", { cookie })).status, 401);
  });

  it("rejects unauthorized access", async () => {
    for (const [method, path] of [["GET", "/api/auth/me"], ["PATCH", "/api/auth/profile"], ["POST", "/api/auth/logout"]] as const) {
      const result = await call(method, path);
      assert.equal(result.status, 401);
      assert.equal(result.json.error.code, "UNAUTHORIZED");
    }
    assert.equal((await call("GET", "/api/auth/me", { cookie: "aadel.sid=forged" })).status, 401);
    assert.equal((await call("GET", "/api/nothing")).status, 404);
  });

  it("sends a Secure cookie in production behind HTTPS", async () => {
    const url = await serve({ NODE_ENV: "production" });
    const result = await call("POST", "/api/auth/login", {
      url, headers: { "x-forwarded-proto": "https" }, body: { email: newEmail, password },
    });
    assert.equal(result.status, 200);
    assert.match(result.setCookie, /Secure/);
  });
});
