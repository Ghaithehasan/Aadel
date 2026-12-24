# AADEL: Final Backend Verification

## 1. Verdict: PASS (development)

The student backend is ready for frontend work. This audit found four defects; all are fixed and covered by tests. No blocking defect remains. The app has not been published, so nothing here covers a published environment.

Verified on 24 December 2026 against the running code, the development database and a separate database built from scratch.

## 2. Architecture review

| Layer | Finding |
|---|---|
| Routes, controllers | HTTP only; sign-in and ownership use the session's student ID, never a value from the request |
| Services | No Express objects; eligibility is recomputed on the server from the stored draft |
| Repositories | All application SQL is here and parameterized (plus the health check and migration runner) |
| Validation | Strict Zod schemas; unknown fields are refused |
| Matching engine | Pure functions; `src` and the engine contain no expected results |
| PDF parsing | Separate thread; limits corrected (section 9) |
| Database connections | One pool of up to 10; 11 connections in total after the load test |

No restructuring was needed.

## 3. PostgreSQL

| Check (direct SQL) | Result |
|---|---|
| METU / Damascus courses | 14 / 12 |
| Topics / aliases | 405 / 3,767 |
| Datasets | 4, R2 revisions, each identical to its source file |
| Course-topic records | METU 338 (309 eligible), Damascus 266 (230 eligible), 0 duplicates |
| Unknown topic, alias or source references | 0 |
| Foreign keys | 5, all validated; a bad owner, bad dataset or incomplete report is refused by the database |
| Stored assessment | Original rows, confirmed rows, report, dataset versions, rules version and owner equal the HTTP response; no PDF stored |

**From scratch**: a new empty database was set up with `npm run db:migrate` and `npm run db:seed`, then used for a full assessment. Seeding and migrating again left every student, session, assessment and dataset row unchanged. The temporary database was removed. Development data was never reset.

## 4. Endpoint matrix

All verified over HTTP.

| Endpoint | Success | Failure cases verified |
|---|---|---|
| `GET /api/health` | 200 | 503 without a database |
| `POST /api/auth/register` | 201 | 400, 409, 429 |
| `POST /api/auth/login` | 200 | 400, 401, 429 |
| `POST /api/auth/logout` | 204 | 401, 403 |
| `GET /api/auth/me` | 200 | 401 |
| `PATCH /api/auth/profile` | 200 | 400, 401, 403, 409 |
| `GET /api/universities`, `/programs`, `/courses` | 200 | 400 |
| `POST /api/assessments/upload` | 201 | 400, 401, 413, 415, 422, 429 |
| `POST /api/assessments/manual` | 201 | 400, 401, 403, 413 |
| `POST /api/assessments/:id/analyze` | 200 | 400, 401, 404, 409, 422 |
| `GET /api/assessments`, `/:id` | 200 | 401, 404 |

## 5. End-to-end journey

| Environment | Result |
|---|---|
| Production build (`npm run verify:journey`) | Passed, including a server restart midway |
| Development address | Passed; restart step skipped there |
| Chromium browser, development address | Register, upload, analyze, update profile, log out: passed |

The reports from upload and from manual entry were identical after logout, login and restart. Of 6 simultaneous analyses of one draft, 1 succeeded and 5 got `409`.

## 6. Security

- **Ownership**: a second student got `404` reading and analyzing each of 6 assessments, and an empty history.
- **Passwords**: bcrypt, cost 12. No response in the tests contained a hash.
- **Sessions**: a new ID at sign-in; a planted ID is not adopted; logout ends the session.
- **Cross-site requests**: the development address changes the cookie to `SameSite=None`. In Chromium, a form on another site did send the session cookie, and the backend refused it with `403`. The student stayed signed in.
- **Hostile input**: SQL and script text is stored as plain text; malformed IDs, URLs, JSON and filenames give controlled errors.
- **PDF errors**: missing, empty, renamed, damaged, oversized, password-protected, over 20 pages, no text, no `IMPORT DATA`, too slow and too much memory. Each gives a specific error, and manual entry works.

| Rate limit | Value |
|---|---|
| Failed sign-ins | 10 per visitor and email, 100 per visitor, in 15 minutes |
| Registrations | 100 per visitor per hour |
| Uploads | 60 per student in 15 minutes |

Over the limit gives `429` with `Retry-After`. The values leave room for many people on one event network.

## 7. Matching regression

| Input | Result |
|---|---|
| All 14 courses | 12 cards, 5 assigned: 5 need review, 3 weak, 4 no match, 0 candidates |
| Assignments | Analysis I: MATH119 51.6%. Programming I: CENG111 64.6%. Physics: PHYS105 53.8%. Linear Algebra: MATH260 84.7%. Circuits: PHYS106 53.3% |
| Linear Algebra | Needs review, with missing core topics listed |
| Without CENG111 | Programming I: CENG140 58.3% |
| Without CENG111 and CENG140 | 4 assigned |
| MATH260 only | 1 assigned |
| No eligible course | `422` |
| Reversed order, different hours | Identical cards |

Weights for all 168 course pairs equal a separate SQL calculation. The engine, academic data, weights and thresholds were not changed.

**Eligibility** was tested for every case in the request. Each excluded row has a reason, and transcript rows are labelled apart from student-entered rows.

## 8. Measured performance

Production build, on the development machine, one request at a time.

| Request | Runs | Median ms | p95 ms | Size |
|---|---|---|---|---|
| Health | 30 | 1 | 2 | 38 B |
| Login | 10 | 231 | 238 | 194 B |
| Current student | 30 | 5 | 6 | 194 B |
| Universities / programs / courses | 30 each | 4 / 4 / 13 | 5 / 7 / 15 | up to 7.6 KB |
| Upload and extraction | 10 | 161 | 177 | 5.3 KB |
| Full assessment | 10 | 75 | 88 | 592 KB |
| Saved report | 20 | 22 | 26 | 592 KB |
| History (17 to 18 assessments) | 30 | 30 | 39 | 8.7 KB |

40 full reports requested at once took 427 ms in total. History never includes full reports. Login is slow on purpose (password hashing). No optimization was needed.

## 9. Defects fixed

1. **A small PDF could exhaust memory.** A 0.6 MB crafted file used about 1.3 GB, because the thread's limit does not cover PDF buffers. Parsing now stops at 256 MB, and at most 4 files are parsed at once.
2. **Visitors shared one address.** The server saw Replit's internal proxy as the client, so any per-visitor limit would have applied to everyone together. It now finds the visitor's address and ignores forged ones.
3. **An outdated pass could count.** If a student marked an attempt with an unrecognized grade as the latest, an older pass still counted. Such courses now need the passed attempt marked as latest.
4. **No rate limits.** Added for sign-in, registration and uploads.

Documentation: the contract did not describe `matchingPolicy`. It does now, and a test compares the contract with the source codes and the saved real responses.

## 10. Commands

| Command | Exit | Result |
|---|---|---|
| New tests before the fixes | 1 | 9 of 16 passed. 6 failures came from the defects above (4 of them missing rate limits); 1 was a wrong expectation in the new test, which was corrected |
| `npm test` | 0 | 76 passed |
| `npm run typecheck` | 0 | |
| `npm run build` | 0 | |
| `node engine/check.mjs` | 0 | Passed |
| `node seed.mjs`, twice | 0, 0 | |
| `npm run verify:journey` | 0 | 12 checks passed |
| `npm run verify:journey -- --url <development address>` | 0 | 11 checks passed, restart skipped |
| `npm audit` | 0 | 0 vulnerabilities |

The browser check was a temporary script and is not in the repository.

## 11. Test count

**76 passed, 0 failed, 0 skipped**: 58 existing and 18 new (`tests/final-verification.test.ts`). No existing test was changed, apart from the shared PDF helper, which gained options.

## 12. Limitations

**Accepted for the MVP**

- Only PDFs with the `IMPORT DATA` section are read. Real METU transcripts and scans need manual entry.
- Typed grades cannot be verified; they are labelled `STUDENT_ENTERED`.
- If a failed row's course code is unreadable, the backend cannot link it to a course the student adds by hand. That course counts, labelled `STUDENT_ENTERED`.
- Rate-limit counters reset on restart and are not shared between several server instances.
- A full report is about 590 KB, uncompressed.
- No password reset, email verification or password change.
- Conflict notes are in English only.

**Not tested**

- Any published environment: address, cookies, visitor addresses, database.
- Visitor addresses from outside Replit. Limits were tested with simulated addresses.
- Browsers other than Chromium, and sustained heavy load.

**Blocking defects**: none known.

## 13. Frontend integration

1. Follow [API-Contract.md](API-Contract.md) and the files in `docs/examples/`.
2. Serve the frontend from the API's address, or proxy `/api` to port 8000 and keep the original `Host` header. A frontend on another address cannot sign in.
3. Use relative `/api/...` URLs. The browser handles the cookie; no token is needed.
4. Decide on the error `code`, and handle `401`, `409`, `422` and `429`.
5. Load history from `GET /api/assessments`, and a full report only when it is opened.
6. Show `disclaimerAr`, and never present `bestComparison` as a proposal when `assigned` is `null`.
7. Afterwards, run `npm test` and `npm run verify:journey` again.

## 14. Before publishing

- Set `SESSION_SECRET` (32 characters or more) and `DATABASE_URL` for the published app.
- Use `npm run build` and `npm start`.
- Check that the `aadel` tables and views reached the published database, then load the academic data there. Until then the catalog is empty and assessments return `503`.
- Check sign-in, the cookie and rate limits on the published address.

## 15. Recommendation

**Ready for frontend development.** Critical workflows, ownership, persistence and matching all passed. Publishing needs the steps in section 14 first.
