# AADEL

Academic course equivalency platform (university Buildthon). Express + TypeScript + PostgreSQL (`pg`), schema `aadel`.

## Run
- Workflow "Start application" runs `npm run dev` on port 8000.
- `npm run db:migrate`, `npm run db:seed`, `npm test`, `npm run build && npm start`.
- Details: `docs/PHASE-1-REPORT.md`, `docs/PHASE-2-REPORT.md`, `docs/PHASE-3-REPORT.md`. Final audit: `docs/FINAL-BACKEND-VERIFICATION.md`. Frontend contract: `docs/API-Contract.md` (a test keeps it in step with the code).
- AI insights (optional, NVIDIA): `docs/AI-INTEGRATION-REPORT.md`. Needs the secret `NVIDIA_API_KEY`; without it the backend answers with local Arabic texts. The model takes 80 to 140 seconds, so requests are answered within 8 seconds and the AI text is cached for the next one. Bump `PROMPT_VERSION` when the prompt, context or validation changes.
- `npm run verify:journey` runs the full student journey against the production build.

## Constraints from the user
- Student UI: React + TypeScript + Tailwind in `client/src/` (it replaced the earlier `frontend/` HTML pages, which are only a fallback). Express serves the built `dist/client` from the same address as the API, so run `npm run build:client` to see UI changes in the preview. All data goes through `client/src/api/`; no mock results.
- `001-aadel.sql` (root, read by `seed.mjs`) is the schema authority; do not redesign the database. `002-ai-insights.sql` only adds the AI cache table.
- Do not generate or modify academic data in `knowledge-base/`; only METU and Damascus are operational.
- Reuse `seed.mjs` and `engine/match.mjs` without rewriting them; `docs/Matching-Engine.md` is the matching contract.
