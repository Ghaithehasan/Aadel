# AADEL: NVIDIA AI Integration Report

## Status

The integration is built and works with a simulated provider. **The real NVIDIA test has not been run: `NVIDIA_API_KEY` is not in the project's Secrets yet.** Until then, every new answer is `LOCAL_FALLBACK`.

## What was added

`GET /api/assessments/:id/ai-insights` returns an Arabic summary, next steps, and an explanation and topic advice for each course that needs review. Contract and frontend section: [API-Contract.md](API-Contract.md). The project has no frontend, so the section was documented, not built.

| Part | Behavior |
|---|---|
| NVIDIA service (`src/ai/`) | Sends the agreed payload from Node.js. One attempt, 8 seconds in total |
| Data sent | Course names and codes, percentages, topics and review reasons, all from the academic catalog and the matching result. No name, email, ID, grade, filename, or text typed by the student |
| Validation | The answer must be the expected JSON, in Arabic, with every course exactly once. A course code, percentage or number that is not in the data refuses the whole answer |
| Facts | Percentages, statuses, course codes and the missing-topic lists in the response are copied from the saved report, never from the AI |
| Cache | New table `aadel.ai_insights` (`002-ai-insights.sql`), keyed by assessment, model and prompt version. Only valid AI answers are stored |
| Simultaneous requests | Share one provider call |
| Limit | 60 requests per student in 15 minutes |

The matching engine, academic data, `001-aadel.sql`, `seed.mjs` and saved reports were not changed.

## NVIDIA connectivity

| Check | Result |
|---|---|
| Model in NVIDIA's public list | Yes, `thinkingmachines/inkling-2-mini` |
| Request without a key, or with a made-up key | `401` |
| Real request, supported parameters, response time, Arabic example | **Not tested**, needs the key |

## Fallback and cache (simulated provider)

| Case | Result |
|---|---|
| No key, refused key (401, 403), outage (404, 500, 503), provider limit (429) | Local texts |
| Unreachable address, unknown host, connection cut midway | Local texts |
| Provider that never finishes | Local texts after 8 seconds; the report itself still loaded at once |
| 15 invalid answers | Local texts |
| After any failure | Nothing stored; AI is used again once the provider recovers |
| Second request, after a restart, without a key | Same stored answer, no provider call |
| 12 simultaneous requests | 1 provider call, 12 identical answers |
| Cache table unavailable | AI answer still returned |
| Malformed key, or a provider that repeats the key | Key absent from logs and response |

## Tests

| Command | Exit | Result |
|---|---|---|
| `npm test` | 0 | 92 passed, 0 failed (76 existing, 16 new) |
| `npm run typecheck`, `npm run build`, `node engine/check.mjs` | 0 | |
| `npm run verify:journey` | 0 | All passed, with `LOCAL_FALLBACK` |

One existing test lists every table in the schema; `ai_insights` was added to its list. The full demo still gives 12 courses: 5 need review, 3 weak, 4 no match, 0 candidates.

## Limitations

- Validation catches wrong numbers, codes and courses. It cannot detect every wrong statement in words, so the disclaimer and the source must be shown.
- Requests are shared within one server process; two instances could each call NVIDIA once.
- Failures are not remembered, so during an outage each request may wait up to 8 seconds.
- Before publishing, the published app also needs `NVIDIA_API_KEY` and the `aadel.ai_insights` table.
