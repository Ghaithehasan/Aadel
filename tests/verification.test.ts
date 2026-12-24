import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { compare, match, type Card, type Course, type CourseTopic } from "../engine/match.mjs";
import { SOURCE_DATASET_ID, TARGET_DATASET_ID } from "../src/catalog.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { createCatalogRepository, type CatalogRepository } from "../src/repositories/catalog.repository.js";
import { createMatchingService } from "../src/services/matching.service.js";

if (process.env.NODE_ENV === "production") throw new Error("Do not run tests against production");

const pool = createPool(loadConfig({ ...process.env, NODE_ENV: "test" }).DATABASE_URL);
const catalog = createCatalogRepository(pool);
const matching = createMatchingService(catalog);

// --- synthetic inputs for rules the real catalogs cannot exercise ---
const ids = (prefix: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);
const topic = (topic_id: string, extra: Partial<CourseTopic> = {}): CourseTopic =>
  ({ topic_id, importance: "INTRODUCTORY", matching_policy: "candidate_evidence", evidence: [{ source_id: "s" }], ...extra });
const course = (code: string, topicIds: (string | CourseTopic)[], notes: { kind: string }[] = []): Course =>
  ({ course_id: code, code, name_en: code, name_ar: code, notes, topics: topicIds.map((t) => (typeof t === "string" ? topic(t) : t)) });
const serviceFor = (sources: Course[], targets: Course[]) =>
  createMatchingService({
    courseDetails: async (id: string) => (id === SOURCE_DATASET_ID ? sources : targets),
    topicLabels: async () => new Map(),
    sources: async () => new Map(),
  } as unknown as CatalogRepository);
const pairs = (cards: { targetId: string; sourceCode: string | null; coveragePct: number | null }[]) =>
  cards.flatMap((c) => (c.sourceCode ? [`${c.targetId}:${c.sourceCode}:${c.coveragePct}`] : []));

// Exhaustive optimum: every target takes an unused source scoring at least 50, or nothing.
function bruteForce(sources: Course[], targets: Course[], index = 0, used = new Set<string>()): number {
  if (index === targets.length) return 0;
  let best = bruteForce(sources, targets, index + 1, used);
  for (const source of sources) {
    const raw = compare(source, targets[index]!).raw ?? 0;
    if (raw < 50 || used.has(source.code!)) continue;
    used.add(source.code!);
    best = Math.max(best, raw + bruteForce(sources, targets, index + 1, used));
    used.delete(source.code!);
  }
  return best;
}
function assertOptimal(sources: Course[], targets: Course[], cards: Card[]) {
  const assigned = cards.flatMap((c) => (c.assigned ? [c.assigned] : []));
  assert.equal(new Set(assigned.map((a) => a.sourceCode)).size, assigned.length);
  assert.ok(assigned.every((a) => a.raw! >= 50));
  assert.ok(Math.abs(assigned.reduce((n, a) => n + a.raw!, 0) - bruteForce(sources, targets)) < 1e-9);
}

describe("Phase 2 verification: PostgreSQL academic data", () => {
  after(async () => {
    await pool.end();
  });
  const load = async () => ({
    sources: await catalog.courseDetails(SOURCE_DATASET_ID),
    targets: await catalog.courseDetails(TARGET_DATASET_ID),
  });
  const without = (sources: Course[], ...codes: string[]) => sources.filter((c) => !codes.includes(c.code!)).map((c) => c.course_id);

  it("engine weights equal an independent SQL calculation for all 168 pairs", async () => {
    const { rows } = await pool.query(
      `WITH s AS (SELECT course_id, topic_id FROM aadel.course_topics
                  WHERE dataset_id = $1 AND policy = 'candidate_evidence' AND jsonb_array_length(evidence) > 0),
            d AS (SELECT course_id, topic_id,
                         CASE importance WHEN 'CORE' THEN 3 WHEN 'SUPPORTING' THEN 2 ELSE 1 END AS weight
                  FROM aadel.course_topics
                  WHERE dataset_id = $2 AND policy = 'candidate_evidence' AND jsonb_array_length(evidence) > 0),
            c AS (SELECT course_id FROM aadel.courses WHERE dataset_id = $1)
       SELECT c.course_id AS source, d.course_id AS target, sum(d.weight)::int AS total,
              coalesce(sum(d.weight) FILTER (WHERE s.topic_id IS NOT NULL), 0)::int AS matched
       FROM c CROSS JOIN d LEFT JOIN s ON s.course_id = c.course_id AND s.topic_id = d.topic_id
       GROUP BY c.course_id, d.course_id`,
      [SOURCE_DATASET_ID, TARGET_DATASET_ID],
    );
    assert.equal(rows.length, 168);
    const { sources, targets } = await load();
    for (const row of rows) {
      const result = compare(sources.find((c) => c.course_id === row.source)!, targets.find((c) => c.course_id === row.target)!);
      assert.deepEqual([result.matchedWeight, result.totalWeight], [row.matched, row.total], `${row.source} ${row.target}`);
    }
  });

  it("scenarios A, B and C: full catalog, without CENG111, without both programming courses", async () => {
    const { sources, targets } = await load();
    const rest = ["DU-Y1-S1-01:MATH119:51.6", "DU-Y1-S1-06:PHYS105:53.8", "DU-Y1-S2-01:MATH260:84.7", "DU-Y1-S2-06:PHYS106:53.3"];
    const scenarios: [string[], string | null][] = [[[], "CENG111:64.6"], [["CENG111"], "CENG140:58.3"], [["CENG111", "CENG140"], null]];
    for (const [removed, programming] of scenarios) {
      const result = await matching.analyze(without(sources, ...removed));
      const expected = programming ? [...rest, `DU-Y1-S1-04:${programming}`].sort() : rest;
      assert.deepEqual(pairs(result.cards), expected);
      for (const id of ["DU-Y1-S1-04", "DU-Y1-S2-05"]) {
        const card = result.cards.find((c) => c.targetId === id)!;
        if (!programming || id === "DU-Y1-S2-05") {
          assert.equal(card.sourceCode, null);
          assert.ok((card.bestComparison?.coveragePct ?? 0) < 50);
        }
      }
      const kept = sources.filter((c) => !removed.includes(c.code!));
      assertOptimal(kept, targets, match(kept, targets));
    }
  });

  it("scenario D: MATH260 alone yields only documented comparisons", async () => {
    const { sources, targets } = await load();
    const result = await matching.analyze(["METU-571-MATH260"]);
    assert.deepEqual(pairs(result.cards), ["DU-Y1-S2-01:MATH260:84.7"]);
    const source = sources.find((c) => c.code === "MATH260")!;
    const documented = new Set(source.topics.filter((t) => t.matching_policy === "candidate_evidence").map((t) => t.topic_id));
    for (const [index, card] of result.cards.entries()) {
      const overlap = targets[index]!.topics.some((t) => t.matching_policy === "candidate_evidence" && documented.has(t.topic_id));
      assert.equal(card.bestComparison !== null, overlap, card.targetId);
      if (!overlap) assert.equal(card.status, "NO_MATCH");
      assert.ok(card.bestComparison?.matchedTopics.every((t) => documented.has(t.topicId)) ?? true);
    }
  });

  it("is unaffected by input order, credits and hours", async () => {
    const { sources, targets } = await load();
    const baseline = match(sources, targets);
    assert.deepEqual(match([...sources].reverse(), targets), baseline);
    const inflate = (c: Course) => ({ ...c, local_credits: 99, ects: 99, lecture_hours_per_week: 99, lab_hours_per_week: 99 });
    assert.deepEqual(match(sources.map(inflate), targets.map(inflate)), baseline);
  });
});

describe("Phase 2 verification: matching rules on synthetic inputs", () => {
  const status = (matched: number, total: number) =>
    compare(course("S", ids("t", 1, matched || 1).map((t) => (matched ? t : "other"))), course("T", ids("t", 1, total)));

  it("applies thresholds before rounding", () => {
    assert.equal(status(0, 10000).status, "NO_MATCH");
    assert.deepEqual([status(4999, 10000).status, status(4999, 10000).coveragePct], ["WEAK", 50]);
    assert.equal(status(5000, 10000).status, "NEEDS_REVIEW");
    assert.deepEqual([status(7999, 10000).status, status(7999, 10000).coveragePct], ["NEEDS_REVIEW", 80]);
    assert.equal(status(8000, 10000).status, "CANDIDATE");
  });

  it("assigns at 50 but not at 49.99", () => {
    const target = course("T", ids("t", 1, 10000));
    assert.equal(match([course("S", ids("t", 1, 4999))], [target])[0]!.sourceCode, null);
    assert.equal(match([course("S", ids("t", 1, 5000))], [target])[0]!.sourceCode, "S");
  });

  it("weights by destination importance and ignores source importance", () => {
    const target = course("T", [topic("a", { importance: "CORE" }), topic("b", { importance: "SUPPORTING" }), "c", topic("d", { importance: null })]);
    const result = compare(course("S", [topic("a", { importance: null }), topic("b", { importance: "CORE" })]), target);
    assert.deepEqual([result.matchedWeight, result.totalWeight], [5, 7]);
  });

  it("scores only eligible evidence and counts each topic once", () => {
    const target = course("T", ["a", "a", "b", "c", topic("d", { matching_policy: "review_only" })]);
    const source = course("S", ["a", "a", topic("b", { matching_policy: "planned_overview_only" }), topic("c", { evidence: [] }), "d"]);
    const result = compare(source, target);
    assert.deepEqual([result.matchedWeight, result.totalWeight], [1, 3]);
  });

  it("returns MISSING_INFO when either side has no eligible evidence", () => {
    const empty = course("E", [topic("a", { matching_policy: "review_only" })]);
    const full = course("F", ["a", "b", "c"]);
    for (const [s, t] of [[empty, full], [full, empty]] as const) {
      assert.deepEqual([compare(s, t).status, compare(s, t).coveragePct], ["MISSING_INFO", null]);
      assert.equal(match([s], [t])[0]!.status, "MISSING_INFO");
    }
  });

  it("never marks CANDIDATE with a missing or excluded CORE topic, or under three concepts", () => {
    const core = topic("core", { importance: "CORE" });
    const missing = compare(course("S", ids("t", 1, 27)), course("T", [core, ...ids("t", 1, 27)]));
    assert.deepEqual([missing.coveragePct, missing.status], [90, "NEEDS_REVIEW"]);
    const excluded = course("T", [...ids("t", 1, 3), topic("x", { importance: "CORE", matching_policy: "review_only" })]);
    assert.equal(compare(course("S", ids("t", 1, 3)), excluded).status, "NEEDS_REVIEW");
    assert.equal(compare(course("S", ids("t", 1, 2)), course("T", ids("t", 1, 2))).status, "NEEDS_REVIEW");
  });

  it("caps a target with a MATERIAL_CONFLICT note, but not one with other notes", async () => {
    const run = async (kind: string) =>
      (await serviceFor([course("S", ids("t", 1, 4))], [course("T", ids("t", 1, 4), [{ kind }])]).analyze(["S"])).cards[0]!.status;
    assert.equal(await run("MATERIAL_CONFLICT"), "NEEDS_REVIEW");
    assert.equal(await run("MATERIAL_ERROR"), "CANDIDATE");
  });

  it("finds the best total where greedy choice would not", () => {
    const targets = [course("A", ids("a", 1, 20)), course("B", ids("b", 1, 20))];
    // X scores 90 on A and 85 on B; Y scores 80 on A only.
    const sources = [course("X", [...ids("a", 1, 18), ...ids("b", 1, 17)]), course("Y", ids("a", 1, 16))];
    const cards = match(sources, targets);
    assert.deepEqual(pairs(cards), ["A:Y:80", "B:X:85"]);
    assert.deepEqual(cards.map((c) => c.status), ["NEEDS_REVIEW", "CANDIDATE"]);
    assertOptimal(sources, targets, cards);
  });

  it("equals exhaustive search on 300 random cases", () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let run = 0; run < 300; run++) {
      const targets = ids("T", 0, 4).map((code) => course(code, ids(code + "-", 1, 10)));
      const sources = ids("S", 0, 4).map((code) =>
        course(code, targets.flatMap((t) => t.topics.slice(0, Math.floor(random() * 11)).map((x) => x.topic_id))));
      assertOptimal(sources, targets, match(sources, targets));
    }
  });

  it("worked example: both proposals need human attention", async () => {
    // Source X: 95 on A, 92 on B. Source Y: 90 on A, 10 on B.
    const targets = [course("A", ids("a", 1, 100)), course("B", ids("b", 1, 100))];
    const sources = [course("X", [...ids("a", 1, 95), ...ids("b", 1, 92)]), course("Y", [...ids("a", 1, 90), ...ids("b", 1, 10)])];
    const { cards, thresholdsProvisional } = await serviceFor(sources, targets).analyze(["X", "Y"]);
    assert.equal(thresholdsProvisional, true);
    assert.deepEqual(pairs(cards), ["A:Y:90", "B:X:92"]);
    assert.deepEqual(cards.map((c) => c.status), ["NEEDS_REVIEW", "NEEDS_REVIEW"]);
    assert.equal(cards[1]!.sourceHasCloseTargets, true);
    assert.equal(cards[1]!.assigned!.status, "CANDIDATE");
  });

  it("treats gaps of exactly five points as close on both sides", async () => {
    // Coverage 90 vs 85 is exact in floating point; 40/60 vs 37/60 computes as 5.000000000000007.
    for (const [high, low, total] of [[18, 17, 20], [40, 37, 60]] as const) {
      const target = course("T", ids("t", 1, total));
      const sources = [course("X", ids("t", 1, high)), course("Y", ids("t", 1, low))];
      assert.equal(match(sources, [target])[0]!.conflict, true, `target side ${high}/${low}/${total}`);
      const targets = [course("A", ids("a", 1, total)), course("B", ids("b", 1, total))];
      const one = course("X", [...ids("a", 1, high), ...ids("b", 1, low)]);
      const { cards } = await serviceFor([one], targets).analyze(["X"]);
      assert.equal(cards[0]!.sourceHasCloseTargets, true, `source side ${high}/${low}/${total}`);
    }
  });
});
