# AADEL: Phase 2 Verification

**Verdict: PARTIAL PASS.** The data, scoring, assignment, catalog API and regression checks passed after two fixes. One checklist item cannot be met yet: nothing stops a caller from supplying a failed or unconfirmed course, because the service receives course IDs only. Phase 3 must enforce that.

Verified on 2026-12-24 against the development database. The application was not published.

## PostgreSQL (direct SQL)

| Check | Result |
|---|---|
| Datasets | `METU-571-Y1-20261224-R2`, `DU-IE-Y1-20261224`, `AADEL-TOPICS-Y1-20261224-R2`, `AADEL-ALIASES-Y1-20261224-R2`; each equals its file in `knowledge-base/` |
| Courses | METU 14, Damascus 12 |
| Topics / aliases | 405 / 3,767 |
| METU topic records / eligible | 338 / 309 |
| Damascus topic records / eligible | 266 / 230 |
| Duplicate course-topic records | 0 |
| Unknown topic references (records, aliases) | 0 |
| Dangling source references (topic 1,110; course 217; description 140; outcome 25) | 0 |
| Eligible records without evidence, or term-specific | 0 |
| Two seed runs | Datasets unchanged; a test student's account and session rows unchanged |
| Catalog reads | No JSON reads in `src/`. A database edit inside a rolled-back transaction showed up in results; emptied catalogs gave `[]` and `503`, with no fallback |

## Commands

| Command | Exit | Result |
|---|---|---|
| `npm test` (before) | 0 | 22/22 |
| `npx tsx --test tests/verification.test.ts` (before fixes) | 1 | 13/15; the 2 failures are the defects below |
| Same (after fixes) | 0 | 15/15 |
| `npm run typecheck` | 0 | |
| `npm run build` | 0 | |
| `node engine/check.mjs` | 0 | Passed |
| `npm test` (after) | 0 | 37/37 (22 existing, 15 new) |
| `node seed.mjs`, twice | 0, 0 | No changes |
| `npm start` (production mode, port 8099) | n/a | Served health, catalog, login, current student and logout; then stopped |

The HTTP, seeding-preservation and production checks used a temporary script, removed afterwards. Its first run exited 1 on the cookie observation under "Remaining limitations"; the corrected run exited 0.

## Scenarios (data from PostgreSQL)

| | Input | Result |
|---|---|---|
| A | All 14 METU courses | 5 assigned (table below) |
| B | Without CENG111 | Programming I takes CENG140 at 58.3%; other assignments unchanged |
| C | Without CENG111 and CENG140 | Programming I and II are `NO_MATCH`, unassigned; 4 assigned |
| D | MATH260 only | Linear Algebra 84.7%; the other 11 are `NO_MATCH` |
| E | Empty, unknown, repeated IDs | Rejected with `400 INVALID_COURSE_IDS` |
| F | Thresholds and assignment | 49.99 is weak and 50 assigns; 79.99 needs review and 80 is a candidate; greedy trap and worked example solved; equal to exhaustive search on 300 synthetic cases |

Engine weights also equalled a separate SQL calculation for all 168 course pairs. Input order, credits and hours did not change results.

## Results with all 14 METU courses

| Target | Status | Assigned | Best comparison |
|---|---|---|---|
| S1-01 Mathematical Analysis I | NEEDS_REVIEW | MATH119 51.6% | MATH119 51.6% |
| S1-02 General Algebra | NO_MATCH | | |
| S1-03 English Language I | NO_MATCH | | |
| S1-04 Programming I | NEEDS_REVIEW | CENG111 64.6% | CENG111 64.6% |
| S1-05 Computer Fundamentals | WEAK | | CENG111 35.5% |
| S1-06 Physics | NEEDS_REVIEW | PHYS105 53.8% | PHYS105 53.8% |
| S2-01 Linear Algebra | NEEDS_REVIEW | MATH260 84.7% | MATH260 84.7% |
| S2-02 Mathematical Analysis II | WEAK | | MATH119 38.0% |
| S2-03 English Language II | NO_MATCH | | |
| S2-04 Arabic Language | NO_MATCH | | |
| S2-05 Programming II | WEAK | | CENG111 15.6% |
| S2-06 Electrical and Electronic Circuits | NEEDS_REVIEW | PHYS106 53.3% | PHYS106 53.3% |

## Defects fixed

1. **Course with two close targets could show as `CANDIDATE`.** In the worked example, `sourceHasCloseTargets` was true but status stayed `CANDIDATE`, although the document says both proposals need human attention. The service now sets such cards to `NEEDS_REVIEW`.
2. **Some exact 5-point gaps were not treated as close.** For example 40/60 and 37/60 compute as 5.000000000000007. Added a `1e-9` tolerance in the service and on one line of `engine/match.mjs`. Thresholds and weights are unchanged.

Also added `thresholdsProvisional: true` to the service output, as the document requires. Results were identical before and after the two fixes across 211 real course sets (statuses, assignments, scores and flags).

## materialConflict

Only DU-Y1-S1-01 has a `MATERIAL_CONFLICT` note; it cannot become `CANDIDATE`. `MATERIAL_ERROR` notes (Damascus) and `CONTENT_CONFLICT` / `OUTCOME_CONFLICT` notes (METU sources) do not cap status. This reads the document's "target has ... a material catalog conflict" narrowly, and should be confirmed by the academic owner. No current result would change, because no real course set produced a `CANDIDATE`.

## Remaining limitations

- Pass status and confirmation are not enforced (see verdict).
- The engine records no warning for missing importance and does not flag conflicting duplicate topics. Current data has neither.
- Output lacks reason codes, Arabic explanations and excluded **source** evidence.
- The app sends `SameSite=Lax`, but the Replit development address rewrites it to `SameSite=None`. The published app was not checked. Add CSRF protection if this matters for logout.
- The published database is not set up or seeded.
- No login rate limiting and no CORS.

## Readiness for Phase 3

Ready. Required: pass only confirmed, passed METU course IDs to `analyze()`, and keep failed, unknown and unresolved transcript rows out.
