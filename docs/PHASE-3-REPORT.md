# AADEL Backend: Phase 3 Report

> Later results: [FINAL-BACKEND-VERIFICATION.md](FINAL-BACKEND-VERIFICATION.md) adds rate limits, stricter PDF limits and tests for the PDF cases listed here as untested.

The student backend workflow is complete on the development database: upload or manual entry, confirmation, matching, a saved report and history. No frontend was added and the app was not published.

## Endpoints added

`POST /api/assessments/upload`, `POST /api/assessments/manual`, `POST /api/assessments/:id/analyze`, `GET /api/assessments`, `GET /api/assessments/:id`. Details: [API-Contract.md](API-Contract.md).

One change to existing endpoints: writes to `/api/auth` from another website now get `403 CROSS_SITE_REQUEST`. Same-origin use is unchanged.

## PDF extraction (supplied demo transcript)

14 rows, 14 unique courses, no warnings, all matched to the METU R2 catalog.

- Semester 1: PHYS105 BA, MATH119 BB, BIOL109 CB, CENG100 S, CENG111 BA, ENG101 AA, OHS101 S, IS100 S
- Semester 2: PHYS106 BB, MATH120 BA, MATH260 AA, BA100 S, CENG140 AA, ENG102 BA

Only the `IMPORT DATA` section is read. Parsing runs in a separate thread with a 10-second and memory limit. The PDF is held in memory only and never stored.

## Eligibility

A row counts only if it is confirmed, its code is in the catalog, its title fits, a pass is established, and it is the one counted attempt for that course.

- **Grades** follow METU's undergraduate regulations, Articles 26 and 28 ([source](https://oidb.metu.edu.tr/en/middle-east-technical-university-rules-and-regulations-governing-undergraduate-studies), read 24 December 2026). Pass: AA, BA, BB, CB, CC, DC, DD, S. Not passed: FD, FF, NA, U, W. Unfinished: I, P.
- **Other grades** (including EX) are unknown. They count only if the student declares a pass, and are labelled `STUDENT_DECLARED`.
- **Failed or unfinished grades on an uploaded transcript** stay excluded, even if the student edits the row or adds a new one for the same course.
- **Repeated courses** count once. If a course was both passed and not passed, the student must mark the passed attempt as the latest, because only the latest grade is valid at METU and rows have no dates.
- **Demo pass flag** applies only when the extracted rows are identical to the supplied transcript's (SHA-256), never by filename.
- **Titles**: a title that belongs to another course or shares no subject word with the catalog title blocks the row. A smaller difference is only a warning.

Every excluded row is in the report with codes and English and Arabic reasons.

## Report result (all 14 courses, through HTTP)

| Target | Status | Assigned | Best comparison | Reason codes |
|---|---|---|---|---|
| S1-01 Mathematical Analysis I | NEEDS_REVIEW | MATH119 51.6% | MATH119 51.6% | PARTIAL_COVERAGE, MISSING_CORE, MATERIAL_CONFLICT |
| S1-02 General Algebra | NO_MATCH | | | NO_DOCUMENTED_OVERLAP |
| S1-03 English Language I | NO_MATCH | | | NO_DOCUMENTED_OVERLAP |
| S1-04 Programming I | NEEDS_REVIEW | CENG111 64.6% | CENG111 64.6% | PARTIAL_COVERAGE, MISSING_CORE |
| S1-05 Computer Fundamentals | WEAK | | CENG111 35.5% | LOW_COVERAGE, MISSING_CORE |
| S1-06 Physics | NEEDS_REVIEW | PHYS105 53.8% | PHYS105 53.8% | PARTIAL_COVERAGE, MISSING_CORE |
| S2-01 Linear Algebra | NEEDS_REVIEW | MATH260 84.7% | MATH260 84.7% | SUFFICIENT_COVERAGE, MISSING_CORE |
| S2-02 Mathematical Analysis II | WEAK | | MATH119 38.0% | LOW_COVERAGE, MISSING_CORE |
| S2-03 English Language II | NO_MATCH | | | NO_DOCUMENTED_OVERLAP |
| S2-04 Arabic Language | NO_MATCH | | | NO_DOCUMENTED_OVERLAP |
| S2-05 Programming II | WEAK | | CENG111 15.6% | LOW_COVERAGE, MISSING_CORE |
| S2-06 Electrical and Electronic Circuits | NEEDS_REVIEW | PHYS106 53.3% | PHYS106 53.3% | PARTIAL_COVERAGE, MISSING_CORE |

5 assigned; 5 need review, 3 weak, 4 no match. These equal the Phase 2 verified results. Without CENG111, Programming I takes CENG140 at 58.3%.

Actual responses (synthetic data only): [upload](examples/upload-response.json), [complete analysis](examples/analyze-response.json).

## Persistence

- Uses the existing `aadel.assessments` table; the schema is unchanged.
- Original rows, confirmed rows, report, dataset revisions and rules version are stored. Completion is one conditional update: of 8 simultaneous requests, 1 succeeded and 7 got `409`.
- A saved report was identical after a server restart, after logout and login, and from the production build. It also did not change when a new assessment was created.
- Another student's assessment returns the same `404` as a missing one, for reading and analyzing.

## Tests

| Command | Exit | Result |
|---|---|---|
| `npm test` | 0 | 58 passed, 0 failed (37 existing, 21 new) |
| `npm run typecheck` | 0 | |
| `npm run build` | 0 | |
| `node engine/check.mjs` | 0 | Passed |
| Live check through the development address, a restart, and `npm start` | 0 | Passed (temporary scripts, since removed) |

The 17 required scenarios are covered by `tests/assessments.test.ts`, plus the Phase 1 and 2 suites. Test accounts were deleted.

## Files

- **New**: `src/transcript/` (PDF text, parser, grades, course resolver, demo check, messages), `src/services/` (`assessment`, `eligibility`, `report`), assessment controller, routes, repository and schemas, `src/middleware/upload.ts` and `same-origin.ts`, `tests/assessments.test.ts` with helper and PDF fixture, `docs/API-Contract.md`, `docs/examples/`.
- **Changed**: `src/app.ts` (routes, cross-site check), `src/catalog.ts` (alias dataset ID), `matching.service.ts` (one helper exported), `engine/match.d.mts` (types), `tsconfig.json`, `package.json`.
- **Unchanged**: `engine/match.mjs`, `seed.mjs`, `001-aadel.sql` and all academic data.
- **Dependencies added**: `unpdf`, `multer`, `@types/multer`.

## Remaining limitations

- Only PDFs with the `IMPORT DATA` section are read. Real METU transcripts and scans need manual entry.
- Not tested: password-protected PDFs, PDFs over 20 pages, the 10-second and memory limits, and real browsers.
- Manually entered grades cannot be verified. They are labelled `STUDENT_ENTERED` for a reviewer.
- A full report is about 570 KB of JSON.
- Conflict notes are in English only, as in the source data.
- No rate limit on login, registration or uploads.
- No password reset or email verification.
- The published database is not set up or seeded, and published cookie behavior was not checked.

## Readiness

Ready for a same-origin frontend, or one that proxies `/api`. A frontend on a different origin will not be able to sign in.
