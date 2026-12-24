# AADEL backend

Academic course equivalency platform (university Buildthon). Express + TypeScript + PostgreSQL (`pg`), schema `aadel`.

## Run
- Workflow "Start application" runs `npm run dev` on port 8000.
- `npm run db:migrate`, `npm test`, `npm run build && npm start`.
- Details: `docs/PHASE-1-REPORT.md`.

## Constraints from the user
- Backend only: no frontend, HTML, CSS or UI. The frontend is developed separately.
- `migrations/001-aadel.sql` is the schema authority; do not redesign the database.
- Do not generate fictional academic data; datasets arrive in Phase 2.
