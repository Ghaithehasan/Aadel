# AADEL API Contract

JSON API for the student frontend. Example values below come from real responses; long ones are shortened with `…`.

## Basics

- Use relative URLs (`/api/...`) from the same origin as the API.
- Sign-in uses the cookie `aadel.sid` (HttpOnly, Secure over HTTPS, 7 days). Browsers send it automatically on same-origin requests; JavaScript cannot read it.
- JSON requests need `Content-Type: application/json`. Limits: 16 KB for `/api/auth`, 256 KB for `/api/assessments`.
- Dates are ISO 8601 UTC. IDs are UUIDs. Object key order is not guaranteed.

### Cross-site protection

`POST` and `PATCH` requests to `/api/auth` and `/api/assessments` from another origin get `403 CROSS_SITE_REQUEST`. The check uses the browser's `Sec-Fetch-Site` header, or `Origin` compared with the request host, so it holds even though the Replit development address rewrites the cookie to `SameSite=None`. The frontend adds no token.

- CORS is not enabled. Serve the frontend from the API's origin, or proxy `/api` through the frontend's server.
- A development proxy should keep the original `Host` header (in Vite, leave `changeOrigin` off).

### Errors

```json
{ "error": { "code": "NO_ELIGIBLE_COURSES", "message": "No confirmed course is eligible for matching", "details": {} } }
```

`details` is optional. Use `code` in the interface; `message` is English text for developers.

| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_ROW_IDS`, `FILE_REQUIRED`, `EMPTY_FILE`, `INVALID_UPLOAD` |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` |
| 403 | `CROSS_SITE_REQUEST`, `PASSWORD_CONFIRMATION_REQUIRED` |
| 404 | `NOT_FOUND`, `ASSESSMENT_NOT_FOUND` (also for another student's assessment) |
| 409 | `EMAIL_TAKEN`, `ASSESSMENT_COMPLETED`, `DATASET_CHANGED` |
| 413 | `PAYLOAD_TOO_LARGE`, `FILE_TOO_LARGE` |
| 415 | `UNSUPPORTED_FILE_TYPE` |
| 422 | `NO_ELIGIBLE_COURSES`, `PDF_UNREADABLE`, `PDF_ENCRYPTED`, `PDF_NO_TEXT`, `PDF_TOO_MANY_PAGES`, `TRANSCRIPT_FORMAT_UNSUPPORTED`, `NO_COURSE_ROWS`, `TOO_MANY_ROWS` |
| 500 / 503 | `INTERNAL_ERROR` / `DATABASE_UNAVAILABLE`, `CATALOG_UNAVAILABLE` |

## Endpoints

| Method and path | Sign-in | Success |
|---|---|---|
| `GET /api/health` | No | 200 `{ status, database }` |
| `POST /api/auth/register` | No | 201 `{ student }`, signs in |
| `POST /api/auth/login` | No | 200 `{ student }` |
| `POST /api/auth/logout` | Yes | 204, no body |
| `GET /api/auth/me` | Yes | 200 `{ student }` |
| `PATCH /api/auth/profile` | Yes | 200 `{ student }` |
| `GET /api/universities` | No | 200 `{ universities }` |
| `GET /api/programs?university=` | No | 200 `{ programs }` |
| `GET /api/courses?university=&program=` | No | 200 `{ courses }` |
| `POST /api/assessments/upload` | Yes | 201 `{ assessment }` |
| `POST /api/assessments/manual` | Yes | 201 `{ assessment }` |
| `POST /api/assessments/:id/analyze` | Yes | 200 `{ assessment }` |
| `GET /api/assessments` | Yes | 200 `{ assessments }`, newest first |
| `GET /api/assessments/:id` | Yes | 200 `{ assessment }` |

### Authentication

| Request | Fields |
|---|---|
| register | `fullName` (1 to 200 characters), `email`, `password` (at least 8 characters, at most 72 bytes) |
| login | `email`, `password` |
| profile | `fullName` and/or `email`; changing the email also needs `currentPassword` |

```json
{ "student": { "id": "2e6a510a-ea88-4735-a610-8e8af9459fc0", "fullName": "Example Student", "email": "student@example.com", "createdAt": "2026-12-24T11:31:54.896Z" } }
```

### Catalog

```json
{ "universities": [{ "id": "METU", "nameEn": "Middle East Technical University", "nameAr": "جامعة الشرق الأوسط التقنية", "countryCode": "TR", "campus": "Ankara" }] }
{ "programs": [{ "id": "571", "universityId": "METU", "nameEn": "Computer Engineering", "nameAr": "هندسة الحاسوب", "facultyEn": "Faculty of Engineering", "facultyAr": "كلية الهندسة", "degree": "BSc", "datasetId": "METU-571-Y1-20261224-R2" }] }
{ "courses": [{ "courseId": "DU-Y1-S1-01", "code": null, "catalogCode": null, "nameEn": "Mathematical Analysis I", "nameAr": "تحليل 1", "year": 1, "semester": 1, "localCredits": null, "ects": null, "universityId": "DU", "programId": "DU-IE", "datasetId": "DU-IE-Y1-20261224", "topicCount": 25 }] }
```

Damascus courses have no `code`; use `courseId`.

## Assessment lifecycle

1. **`DRAFT`**: created by upload or manual entry. `report`, `confirmedRows`, `rulesVersion` and `completedAt` are `null`.
2. **`COMPLETED`**: set once by a successful analysis, then fixed. Another analysis gets `409 ASSESSMENT_COMPLETED`. To try different courses, create a new assessment.

A failed upload stores nothing. A rejected analysis leaves the draft open for another try.

### POST /api/assessments/upload

`multipart/form-data` with one PDF in the field `file`, up to 5 MB and 20 pages.

```js
const form = new FormData();
form.append("file", file);
await fetch("/api/assessments/upload", { method: "POST", body: form }); // do not set Content-Type
```

The PDF needs a text layer with an `IMPORT DATA` section of `code|title|grade|lecture_hours|lab_hours` rows. Other layouts and scans get a `422`; offer manual entry then.

Response (one of 14 rows; full file: [examples/upload-response.json](examples/upload-response.json)):

```json
{ "assessment": {
  "id": "e8241a2b-af85-420c-87bb-9943317c4097", "status": "DRAFT", "source": "UPLOAD", "filename": "student-transcript.pdf",
  "createdAt": "2026-12-24T12:11:23.760Z", "completedAt": null, "rulesVersion": null, "confirmedRows": null, "report": null,
  "datasets": { "source": "METU-571-Y1-20261224-R2", "target": "DU-IE-Y1-20261224", "topics": "AADEL-TOPICS-Y1-20261224-R2", "aliases": "AADEL-ALIASES-Y1-20261224-R2" },
  "extractedRows": [{
    "rowId": "r1", "code": "PHYS105", "title": "General Physics I", "grade": "BA", "lectureHours": 3, "labHours": 2, "raw": null,
    "courseId": "METU-571-PHYS105", "catalogTitleEn": "GENERAL PHYSICS I", "catalogTitleAr": "الفيزياء العامة 1", "semester": 1,
    "passStatus": "PASSED", "passBasis": "DEMO_FIXTURE", "warnings": [] }]
} }
```

| Field | Meaning |
|---|---|
| `courseId`, `catalogTitle*`, `semester` | `null` when the code is not in the METU first-year catalog |
| `code`, `title`, `grade` | `null` on a malformed line; the line itself is then in `raw` |
| `passStatus` | `PASSED`, `FAILED` or `UNKNOWN` |
| `passBasis` | `METU_GRADE_RULE`, `DEMO_FIXTURE` or `null` |
| `warnings[]` | `{ code, messageEn, messageAr }`: `MALFORMED_ROW`, `UNRESOLVED_COURSE`, `CODE_TITLE_CONFLICT`, `TITLE_DIFFERS`, `FAILED_GRADE`, `UNKNOWN_GRADE`, `REPEATED_COURSE` |

### POST /api/assessments/manual

1 to 100 rows. `grade` is required but may be `null`; hours are optional. The response has the same shape, with `source: "MANUAL"` and `filename: null`.

```json
{ "rows": [{ "code": "MATH260", "title": "Basic Linear Algebra", "grade": "AA", "lectureHours": 3, "labHours": 0 }] }
```

### POST /api/assessments/:id/analyze

```json
{ "rows": [
  { "rowId": "r1", "confirmed": true },
  { "rowId": "r2", "confirmed": true, "code": "MATH119", "title": "Calculus With Analytic Geometry" },
  { "rowId": "r3", "confirmed": true, "declaredPassed": true },
  { "code": "MATH260", "title": "Basic Linear Algebra", "grade": "AA", "confirmed": true }
] }
```

| Field | Type | Meaning |
|---|---|---|
| `rowId` | string, optional | A draft row. Leave out for a row the student adds; then `code`, `title` and `grade` are required |
| `code`, `title`, `grade` | string, optional | Corrections. Omitted values keep the draft's |
| `confirmed` | boolean, required | Only `true` rows can count |
| `declaredPassed` | boolean, optional | The student states they passed. Used only when the grade is unrecognized or empty |
| `latestAttempt` | boolean, optional | Marks the most recent attempt of a repeated course |

Draft rows left out are treated as not confirmed. The frontend should show `latestAttempt` when a course has both passed and not-passed rows, and `declaredPassed` when `passStatus` is `UNKNOWN` (it has no effect on `I` or `P`).

If no row is eligible: `422 NO_ELIGIBLE_COURSES`, with every row and its reasons in `details.excludedRows`.

Exclusion codes: `NOT_CONFIRMED`, `UNRESOLVED_COURSE`, `CODE_TITLE_CONFLICT`, `FAILED_GRADE`, `UNFINISHED_GRADE`, `PASS_NOT_ESTABLISHED`, `TRANSCRIPT_SHOWS_NOT_PASSED`, `ATTEMPT_ORDER_UNKNOWN`, `DUPLICATE_ATTEMPT`.

The response is the completed assessment. Full example: [examples/analyze-response.json](examples/analyze-response.json) (about 570 KB, because every topic carries its evidence).

#### `confirmedRows[]` and `report.excludedRows[]`

`rowId` (`null` if added), `code`, `title`, `grade`, `original` (`{ code, title, grade }` or `null`), `courseId`, `catalogTitleEn`, `catalogTitleAr`, `semester`, `rowSource` (`TRANSCRIPT` or `STUDENT_ENTERED`), `confirmed`, `latestAttempt`, `passStatus`, `passBasis` (also `STUDENT_DECLARED`), `eligible`, `exclusionReasons[]`, `warnings[]`. `confirmedRows` includes confirmed rows that were excluded; check `eligible`.

#### `report`

| Field | Meaning |
|---|---|
| `assessmentId`, `createdAt`, `completedAt` | |
| `rulesVersion`, `datasets`, `thresholdsProvisional` | What the result was calculated with |
| `isDemoTranscript` | `true` for the synthetic demo; label it as such |
| `disclaimerEn`, `disclaimerAr` | Show with the report. Percentages are not a chance of acceptance |
| `targetCount`, `assignedCount`, `statusCounts` | `statusCounts` always has all five statuses |
| `confirmedCourses[]` | `courseId`, `code`, `nameEn`, `nameAr`, `semester`, `grade`, `rowId`, `rowSource`, `passBasis`, `warnings`, `conflictNotes`, `excludedEvidence` |
| `excludedRows[]` | Every row that did not count, with reasons |
| `cards[]` | One per Damascus course, always 12 |

#### `report.cards[]`

| Field | Meaning |
|---|---|
| `targetId`, `targetNameEn`, `targetNameAr`, `semester` | Damascus course |
| `status` | `CANDIDATE`, `NEEDS_REVIEW`, `WEAK`, `NO_MATCH`, `MISSING_INFO` |
| `sourceCourseId`, `sourceCode`, `coveragePct`, `assigned` | The proposal. All `null` when none is assigned |
| `bestComparison` | Highest-scoring overlap, or `null`. **Not a proposal** when `assigned` is `null` |
| `alternatives[]` | Up to three other comparisons |
| `conflict`, `sourceHasCloseTargets` | Close or competing options that need a person |
| `reasonCodes[]` | See below |
| `explanationAr` | Short Arabic explanation |
| `missingCoreTopics[]` | `{ topicId, nameEn, nameAr }` |
| `excludedTargetEvidence[]`, `excludedTargetTopicIds[]` | Topics left out of the score |
| `conflictNotes[]` | `{ kind, detailEn, affectsStatus }` |
| `warnings[]` | `{ code: "MISSING_IMPORTANCE", topicIds }` when a topic was weighted by default |

A comparison (`assigned`, `bestComparison`, `alternatives[]`) has `sourceCourseId`, `sourceCode`, `coveragePct`, `matchedWeight`, `totalWeight`, `status`, `matchedTopics[]` and `missingTopics[]`. A topic has `topicId`, `nameEn`, `nameAr`, `importance`, `targetEvidence[]` and, when matched, `sourceEvidence[]`. Evidence has `source_id`, optional `locator`, `pages`, `lecture`, and `source` (`label`, `url`, `term`, …; `url` may be `null`).

| Reason code | Meaning |
|---|---|
| `NO_DOCUMENTED_OVERLAP` | No shared topic in the accepted evidence |
| `LOW_COVERAGE` | Overlap below the proposal threshold |
| `PARTIAL_COVERAGE` / `SUFFICIENT_COVERAGE` | Below / at or above the candidate threshold |
| `MISSING_CORE` | A core topic has no documented match |
| `EXCLUDED_CORE_EVIDENCE` | A core topic was left out of the score |
| `INSUFFICIENT_EVIDENCE` | Too little accepted evidence |
| `MATERIAL_CONFLICT` | The Damascus material contradicts itself |
| `AMBIGUOUS_ASSIGNMENT` | Close or competing options |

### GET /api/assessments

```json
{ "assessments": [{ "id": "e8241a2b-af85-420c-87bb-9943317c4097", "status": "COMPLETED", "source": "UPLOAD", "filename": "student-transcript.pdf", "createdAt": "2026-12-24T12:11:23.760Z", "completedAt": "2026-12-24T12:11:23.798Z", "rulesVersion": "aadel-rules-v1", "rowCount": 14, "confirmedCourseCount": 14, "assignedCount": 5, "statusCounts": { "CANDIDATE": 0, "NEEDS_REVIEW": 5, "WEAK": 3, "NO_MATCH": 4, "MISSING_INFO": 0 } }] }
```

For drafts, `completedAt`, `rulesVersion`, `confirmedCourseCount`, `assignedCount` and `statusCounts` are `null`.

### GET /api/assessments/:id

Returns the stored draft or completed assessment in the shapes above. Reports are never recalculated.
