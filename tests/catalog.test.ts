import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { match, type Course } from "../engine/match.mjs";
import { createApp } from "../src/app.js";
import { SOURCE_DATASET_ID, TARGET_DATASET_ID } from "../src/catalog.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { createCatalogRepository } from "../src/repositories/catalog.repository.js";
import { createMatchingService } from "../src/services/matching.service.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const config = loadConfig({ ...process.env, NODE_ENV: "test" });
const pool = createPool(config.DATABASE_URL);
const catalog = createCatalogRepository(pool);
const matching = createMatchingService(catalog);
const fileCourses = (name: string): Course[] =>
  JSON.parse(readFileSync(new URL(`../knowledge-base/${name}-year-1.json`, import.meta.url), "utf8")).courses;
const metu = fileCourses("metu");
const damascus = fileCourses("damascus");
const allIds = metu.map((c) => c.course_id);
const idOf = (code: string) => `METU-571-${code}`;
const seed = () => execFileSync(process.execPath, ["seed.mjs"], { stdio: "pipe" });
const snapshot = async () =>
  (await pool.query("SELECT id, md5(payload::text) AS hash, created_at::text FROM aadel.datasets ORDER BY id")).rows;

let server: Server;
let base: string;
let store: { close(): unknown };

async function get(path: string) {
  const response = await fetch(base + path);
  return { status: response.status, json: (await response.json()) as any };
}

describe("AADEL Phase 2", () => {
  before(async () => {
    seed();
    const { app, sessionStore } = createApp(pool, config);
    store = sessionStore;
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  after(async () => {
    server.close();
    await store.close();
    await pool.end();
  });

  it("seeds the expected records", async () => {
    const counts = await pool.query(
      `SELECT dataset_id, count(*)::int AS topics, count(DISTINCT course_id)::int AS courses
       FROM aadel.course_topics GROUP BY dataset_id`,
    );
    const by = Object.fromEntries(counts.rows.map((r) => [r.dataset_id, [r.courses, r.topics]]));
    assert.deepEqual(by[SOURCE_DATASET_ID], [14, 338]);
    assert.deepEqual(by[TARGET_DATASET_ID], [12, 266]);
    const dictionary = await pool.query(
      `SELECT sum(jsonb_array_length(payload->'topics'))::int AS topics FROM aadel.datasets WHERE id LIKE 'AADEL-TOPICS-%'`,
    );
    assert.equal(dictionary.rows[0].topics, 405);
    const aliases = await pool.query(
      `SELECT sum(jsonb_array_length(a->'aliases_en') + jsonb_array_length(a->'aliases_ar'))::int AS total
       FROM aadel.datasets CROSS JOIN LATERAL jsonb_array_elements(payload->'aliases') AS f(a)`,
    );
    assert.equal(aliases.rows[0].total, 3767);
  });

  it("seeds again without duplicates or changes", async () => {
    const first = await snapshot();
    seed();
    assert.deepEqual(await snapshot(), first);
    assert.equal(first.length, 4);
  });

  it("serves universities and programs", async () => {
    const universities = await get("/api/universities");
    assert.equal(universities.status, 200);
    assert.deepEqual(universities.json.universities.map((u: any) => u.id), ["DU", "METU"]);
    assert.equal((await get("/api/programs")).json.programs.length, 2);
    const filtered = await get("/api/programs?university=METU");
    assert.deepEqual(filtered.json.programs.map((p: any) => p.id), ["571"]);
  });

  it("serves courses with filters", async () => {
    assert.equal((await get("/api/courses")).json.courses.length, 26);
    assert.equal((await get("/api/courses?university=METU")).json.courses.length, 14);
    assert.equal((await get("/api/courses?program=DU-IE")).json.courses.length, 12);
    assert.equal((await get("/api/courses?university=DU&program=571")).json.courses.length, 0);
    assert.equal((await get("/api/courses?university=NOPE")).json.courses.length, 0);
    assert.equal((await get("/api/courses?semester=1")).status, 400);
    assert.equal((await get("/api/courses?university=DU&university=METU")).status, 400);
    assert.equal((await get("/api/courses?university=%00")).status, 400);
  });

  it("passes the supplied engine check", () => {
    execFileSync(process.execPath, ["engine/check.mjs"], { stdio: "pipe" });
  });

  it("matches PostgreSQL data the same way as the catalog files", async () => {
    const subsets = [
      allIds,
      allIds.filter((id) => id !== idOf("CENG111")),
      [idOf("MATH260")],
      [idOf("ENG101"), idOf("ENG102"), idOf("OHS101")],
      allIds.filter((_, i) => i % 2 === 0),
      [...allIds].reverse(),
    ];
    const targets = damascus.map((c) => ({ ...c, materialConflict: c.notes.some((n) => n.kind === "MATERIAL_CONFLICT") }));
    for (const ids of subsets) {
      const expected = match(ids.map((id) => metu.find((c) => c.course_id === id)!), targets);
      const actual = await matching.analyze(ids);
      assert.equal(actual.cards.length, 12);
      assert.deepEqual(
        actual.cards.map((c) => [c.targetId, c.sourceCode, c.coveragePct, c.status, c.conflict, c.bestComparison?.coveragePct ?? null]),
        expected.map((c) => [c.targetId, c.sourceCode, c.coveragePct, c.status, c.conflict, c.bestPositivePair?.coveragePct ?? null]),
      );
    }
  });

  it("assigns each source course at most once", async () => {
    for (let drop = 0; drop < allIds.length; drop++) {
      const ids = allIds.filter((_, i) => i !== drop);
      const { cards, assignedCount } = await matching.analyze(ids);
      const assigned = cards.flatMap((c) => (c.sourceCourseId ? [c.sourceCourseId] : []));
      assert.equal(new Set(assigned).size, assigned.length);
      assert.equal(assigned.length, assignedCount);
      assert.ok(assigned.every((id) => ids.includes(id)));
    }
  });

  it("resolves every topic label and evidence reference", async () => {
    const { cards } = await matching.analyze(allIds);
    const comparisons = cards.flatMap((c) => [c.assigned, c.bestComparison, ...c.alternatives]).filter((c) => c !== null);
    assert.ok(comparisons.length > 0);
    for (const comparison of comparisons) {
      for (const topic of [...comparison.matchedTopics, ...comparison.missingTopics]) {
        assert.ok(topic.nameEn && topic.nameAr, topic.topicId);
        assert.ok(topic.targetEvidence.length && topic.targetEvidence.every((e) => e.source), topic.topicId);
      }
      for (const topic of comparison.matchedTopics) {
        assert.ok(topic.sourceEvidence.length && topic.sourceEvidence.every((e) => e.source), topic.topicId);
      }
    }
  });

  it("rejects invalid course identifiers", async () => {
    for (const ids of [[], ["nope"], ["CENG111"], ["DU-Y1-S1-01"], [idOf("CENG111"), idOf("CENG111")]]) {
      await assert.rejects(matching.analyze(ids), { code: "INVALID_COURSE_IDS", status: 400 });
    }
  });
});
