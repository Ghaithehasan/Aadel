# AADEL Backend: Phase 1 Report

Node.js 24, Express 5, TypeScript, PostgreSQL 16. Backend only; no frontend.

## Project structure

```
001-aadel.sql              Supplied SQL, unchanged
src/
  server.ts, app.ts, config.ts, errors.ts
  routes/  controllers/  services/  repositories/  middleware/  schemas/
  db/      pool, migration runner
tests/auth.test.ts
```

## Commands

| Command | Purpose |
|---|---|
| `npm run db:migrate` | Apply the SQL migration (safe to repeat) |
| `npm run dev` | Development server with reload |
| `npm run build` then `npm start` | Production server (`NODE_ENV=production`) |
| `npm run typecheck`, `npm test` | Type check and tests |

Environment: `DATABASE_URL`, `SESSION_SECRET` (32+ characters), `PORT` (default 8000).

## Dependencies

- Runtime: express 5.3.0, pg 8.23.1, zod 4.6.7, bcrypt 6.0.0, express-session 1.19.0, connect-pg-simple 10.0.0
- Development: typescript 7.1.2, tsx 4.23.16, and type packages for Node and the runtime libraries

## Database (schema `aadel`)

- Tables: `datasets`, `students`, `sessions`, `assessments`
- Views: `courses`, `course_topics`, `sources`

No academic data is loaded; `datasets` is empty until Phase 2.

## Endpoints

| Method | Path | Auth | Success |
|---|---|---|---|
| GET | `/api/health` | No | 200 (503 if the database is down) |
| POST | `/api/auth/register` | No | 201, signs the student in |
| POST | `/api/auth/login` | No | 200 |
| POST | `/api/auth/logout` | Yes | 204 |
| GET | `/api/auth/me` | Yes | 200 |
| PATCH | `/api/auth/profile` | Yes | 200 |

Rules:

- Passwords: at least 8 characters, at most 72 bytes; hashed with bcrypt (cost 12).
- Emails are trimmed and lowercased, and must be unique.
- Profile accepts `fullName` and/or `email`. Changing the email also requires `currentPassword`.
- Unknown body fields are rejected.
- Session cookie `aadel.sid`: HttpOnly, SameSite=Lax, Secure over HTTPS (always in production), 7 days.

## Examples

Register: `POST /api/auth/register`

```json
{ "fullName": "Example Student", "email": "student@example.com", "password": "example-password-123" }
```

`201` (login, me and profile return the same shape with `200`):

```json
{ "student": { "id": "2e6a510a-ea88-4735-a610-8e8af9459fc0", "fullName": "Example Student", "email": "student@example.com", "createdAt": "2026-12-24T11:31:54.896Z" } }
```

Login: `POST /api/auth/login`

```json
{ "email": "student@example.com", "password": "example-password-123" }
```

Profile: `PATCH /api/auth/profile`

```json
{ "fullName": "Example Student Updated" }
```

```json
{ "email": "new@example.com", "currentPassword": "example-password-123" }
```

Errors share one shape; `details` appears on validation errors:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request body", "details": [{ "field": "email", "message": "Invalid email address" }] } }
```

Codes: `VALIDATION_ERROR`, `INVALID_JSON` (400); `UNAUTHORIZED`, `INVALID_CREDENTIALS` (401); `PASSWORD_CONFIRMATION_REQUIRED` (403); `NOT_FOUND` (404); `EMAIL_TAKEN` (409); `PAYLOAD_TOO_LARGE` (413); `INTERNAL_ERROR` (500); `DATABASE_UNAVAILABLE` (503).

## Test results

Run on 2026-12-24 against the development database: `npm test`, **13 passed, 0 failed**. Type check and build passed; `npm audit` found 0 vulnerabilities.

| Test | Result |
|---|---|
| PostgreSQL connectivity and health | Pass |
| Migration repeatable; all tables and views present | Pass |
| Registration, normalization, password hashing, stored session | Pass |
| Duplicate email rejected | Pass |
| Invalid input and malformed JSON rejected | Pass |
| Correct login with new session ID | Pass |
| Incorrect password and unknown email rejected | Pass |
| Authenticated profile retrieval | Pass |
| Profile update and password check for email change | Pass |
| Change to another student's email rejected | Pass |
| Logout invalidates session | Pass |
| Unauthorized access rejected | Pass |
| Secure cookie in production mode | Pass |

The production start script was also run locally and answered health and login requests. Test accounts were deleted afterwards.

## Remaining issues

- No rate limiting on login or registration.
- No CORS. A frontend on a different origin needs a same-origin proxy, or CORS plus a `SameSite=None` cookie and CSRF protection.
- No password reset, password change or email verification.
- The app has not been published. A published database gets its schema through Replit's Publish step; that has not been tried, so check the views and tables after the first publish.
