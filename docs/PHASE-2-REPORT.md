# AADEL Backend: Phase 2 Report

Academic data is seeded, the catalog APIs are live on the development server, and the supplied matching engine runs on PostgreSQL data. No frontend, PDF processing or assessment storage was added.

## Seeded records

`node seed.mjs` (or `npm run db:seed`) was run twice; dataset contents and timestamps were identical afterwards.

| Item | Count |
|---|---|
| Datasets (two catalogs, topics, aliases) | 4 |
| METU / Damascus courses | 14 / 12 |
| Canonical topics / aliases | 405 / 3,767 |
| METU course-topic records (eligible) | 338 (309) |
| Damascus course-topic records (eligible) | 266 (230) |
| METU / Damascus sources | 66 / 125 |

## Catalog APIs (public)

| Request | Filters |
|---|---|
| `GET /api/universities` | none |
| `GET /api/programs` | `university` |
| `GET /api/courses` | `university`, `program` |

IDs are `METU` (program `571`) and `DU` (program `DU-IE`). An unknown value returns an empty list; an unknown or repeated parameter returns `400`.

`GET /api/programs?university=METU`

```json
{ "programs": [{ "id": "571", "universityId": "METU", "nameEn": "Computer Engineering", "nameAr": "هندسة الحاسوب", "facultyEn": "Faculty of Engineering", "facultyAr": "كلية الهندسة", "degree": "BSc", "datasetId": "METU-571-Y1-20261224-R2" }] }
```

`GET /api/courses?university=DU` (first of 12)

```json
{ "courses": [{ "courseId": "DU-Y1-S1-01", "code": null, "catalogCode": null, "nameEn": "Mathematical Analysis I", "nameAr": "تحليل 1", "year": 1, "semester": 1, "localCredits": null, "ects": null, "universityId": "DU", "programId": "DU-IE", "datasetId": "DU-IE-Y1-20261224", "topicCount": 25 }] }
```

## Matching service

Internal only (no HTTP endpoint until Phase 3): `src/services/matching.service.ts`.

```ts
const matching = createMatchingService(createCatalogRepository(pool));
const result = await matching.analyze(["METU-571-CENG111", "METU-571-MATH119"]);
```

- Input: METU `courseId` values already confirmed as passed. Empty, repeated or unknown IDs are rejected (`400 INVALID_COURSE_IDS`).
- Output: `rulesVersion`, `thresholdsProvisional`, `catalogs`, `confirmedCourses`, `assignedCount` and 12 `cards`.
- Each card: `status`, `conflict`, `sourceHasCloseTargets`, the assigned course and score, `assigned`, `bestComparison`, `alternatives` and `excludedTargetTopicIds`.
- Each comparison: weights, coverage, and matched and missing topics with English and Arabic labels and resolved evidence.

## Results with all 14 METU courses

5 courses assigned. All assigned cards need review; none is an automatic candidate.

| Target | Course | Status | Assigned | Score % | Best comparison % |
|---|---|---|---|---|---|
| S1-01 | Mathematical Analysis I | NEEDS_REVIEW | MATH119 | 51.6 | MATH119 51.6 |
| S1-02 | General Algebra | NO_MATCH | none | | |
| S1-03 | English Language I | NO_MATCH | none | | |
| S1-04 | Programming I | NEEDS_REVIEW | CENG111 | 64.6 | CENG111 64.6 |
| S1-05 | Computer Fundamentals | WEAK | none | | CENG111 35.5 |
| S1-06 | Physics | NEEDS_REVIEW | PHYS105 | 53.8 | PHYS105 53.8 |
| S2-01 | Linear Algebra | NEEDS_REVIEW | MATH260 | 84.7 | MATH260 84.7 |
| S2-02 | Mathematical Analysis II | WEAK | none | | MATH119 38.0 |
| S2-03 | English Language II | NO_MATCH | none | | |
| S2-04 | Arabic Language | NO_MATCH | none | | |
| S2-05 | Programming II | WEAK | none | | CENG111 15.6 |
| S2-06 | Electrical and Electronic Circuits | NEEDS_REVIEW | PHYS106 | 53.3 | PHYS106 53.3 |

Without CENG111, Programming I goes to CENG140 at 58.3%; the other four assignments do not change.

## Test results

`npm test` on the development database: **37 passed, 0 failed** (13 Phase 1, 9 Phase 2, 15 verification; see `PHASE-2-VERIFICATION.md`). Type check, build and `node engine/check.mjs` passed.

Phase 2 tests cover seeding counts, repeat seeding, catalog responses and filters, the engine check, PostgreSQL results equal to file results across six course sets, unique assignment across 15 sets, label and evidence resolution, and invalid IDs.

## Changes to supplied files

Files were copied to the paths the scripts expect; only `engine/match.mjs` was later edited (a `1e-9` tolerance on the five-point rule) (`seed.mjs`, `knowledge-base/`, `engine/`, `docs/Matching-Engine.md`).

- The SQL file moved from `migrations/` to the project root, where `seed.mjs` reads it, so there is one schema file.
- Added `engine/match.d.mts` (TypeScript types only).
- Added dependencies `ajv` and `ajv-formats`.
- The service sets `materialConflict` from the catalog's `MATERIAL_CONFLICT` note (DU-Y1-S1-01), because the engine reads a field the data does not have.

## Remaining issues

- `Matching-Engine.md` asks for a flag when a selected source has two close targets. The engine does not do this, so the service adds `sourceHasCloseTargets` and holds such cards at `NEEDS_REVIEW`. It does not trigger on the current data.
- Not yet built from that document: reason codes, Arabic explanations and transcript-row handling (pass status, exclusions).
- The published database has not been set up or checked. Publishing copies the schema; the academic data must also be seeded there.
- Phase 1 items remain: no login rate limiting and no CORS for a separately hosted frontend.
