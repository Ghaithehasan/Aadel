# AADEL: NVIDIA AI Integration Report

## Status

**NVIDIA works with the supplied key and model, and produces valid Arabic insights.** The model needed 80 to 140 seconds, so the endpoint first answers with local Arabic texts, within about 8 seconds. The AI answer is stored in the background and served to later requests.

The project has no frontend, so the report section is documented in [API-Contract.md](API-Contract.md), not built.

## Real NVIDIA results (24 December 2026)

| Check | Result |
|---|---|
| Direct requests with the real prompt and enough tokens | 5 valid answers, in 81 to 100 seconds |
| Same prompt with the exact payload supplied (`max_tokens: 1024`) | `200`, but cut off before any answer, after 49 seconds |
| Full run through the endpoint: saved report opened while the AI worked | 58 ms |
| First answer | `LOCAL_FALLBACK`, `aiPending: true`, after 8.0 seconds |
| AI answer | `NVIDIA_AI`, passed validation, after 138 seconds |
| Next request, from PostgreSQL | Identical, 16 ms |
| Stored assessment row | Unchanged; 12 courses, 5 need review, 3 weak, 4 no match, 0 candidates |

### Settings compared with the request

| Setting | Finding |
|---|---|
| Endpoint, headers, `model`, `temperature`, `top_p`, `stream`, `reasoning_effort` | Accepted, unchanged |
| `max_tokens: 1024` | Too small: the model spent all of it on reasoning and returned no answer. Changed to 6144 |
| 8-second limit | Kept for every answer to the student. The NVIDIA request may continue for up to 180 seconds in the background |

Lower reasoning effort did not make it fast enough: a valid answer still took 96 seconds. Even a one-word message waited about 45 seconds, and some requests failed after 33 to 44 seconds with `503 content safety screening is temporarily unavailable`. That wait is on NVIDIA's side and may change.

### Arabic example (real answer)

> **الملخص:** النتيجة الأولية: من 12 مقررًا في جامعة دمشق، توجد 5 مقترحات كلها تحتاج مراجعة، ولا توجد مقترحات بلا مراجعة. ثلاثة مقررات ضعيفة بلا مقترح هي مبادئ عمل الحاسوب وتحليل 2 والبرمجة 2، وأربعة مقررات بلا تداخل موثق هي جبر عام واللغة الإنجليزية 1 واللغة الإنجليزية 2 واللغة العربية. هذه مقترحات أولية، والكلية هي من يقرر.
>
> **خطوة تالية:** راجع كل مقترح مع مقررات دمشق واطلب من الكلية تأكيد الاعتماد أو الرفض.
>
> **جبر خطي:** MATH260 يغطي 84.7% ويتقاسم المحددات والتقطير مع المقرر لكن موضوعات أساسية لم يوثَّق ما يقابلها. ادرس المعادلة المميزة ومبرهنة كايلي هاملتون ونواة التحويل الخطي وصورته وأنواع المصفوفات الخاصة، أو قدّم منهجًا رسميًا يثبتها.

Full response: [examples/ai-insights-response.json](examples/ai-insights-response.json).

## How it works

| Part | Behavior |
|---|---|
| Endpoint | `GET /api/assessments/:id/ai-insights`, for the signed-in owner of a completed assessment |
| Data sent | Course names and codes, percentages, topics and review reasons from the catalog and the matching result. No name, email, ID, grade, filename, or text typed by the student |
| Validation | Expected JSON, in Arabic, with every course exactly once. A course code, percentage or number that is not in the data refuses the whole answer |
| Facts | Percentages, statuses, course codes and missing-topic lists in the response are copied from the saved report, never from the AI |
| Cache | Table `aadel.ai_insights` (`002-ai-insights.sql`), keyed by assessment, model and prompt version. Only valid AI answers are stored |
| Simultaneous requests | Share one NVIDIA request |
| Limit | 60 requests per student in 15 minutes |

The matching engine, academic data, `001-aadel.sql`, `seed.mjs` and saved reports were not changed.

## Fallback and cache (simulated provider)

| Case | Result |
|---|---|
| No key, refused key (401, 403), outage (404, 500, 503), provider limit (429) | Local texts |
| Unreachable address, unknown host, connection cut midway | Local texts |
| Provider that never answers | Local texts |
| Provider slower than 8 seconds | Local texts in about 8 seconds, then the stored AI answer; the report itself loaded at once |
| 15 invalid answers | Local texts |
| After any failure | Nothing stored; the next request tries the AI again |
| Second request, after a restart, without a key | Same stored answer, no provider call |
| 12 simultaneous requests | 1 provider call, 12 identical answers |
| Cache table unavailable | AI answer still returned |
| Malformed key, or a provider that repeats the key | Key absent from logs and response |

## Tests

| Command | Exit | Result |
|---|---|---|
| `npm test` | 0 | 93 passed, 0 failed (76 existing, 17 new) |
| `npm run typecheck`, `npm run build`, `node engine/check.mjs` | 0 | |
| Student journey on the production build, without the key | 0 | All passed, with `LOCAL_FALLBACK` |

One existing test lists every table in the schema; `ai_insights` was added to its list. The full demo still gives 12 courses: 5 need review, 3 weak, 4 no match, 0 candidates.

## Limitations

- **First view shows local texts.** For a demo, open the insights once about three minutes beforehand; the AI version is then stored for that assessment.
- NVIDIA is sometimes unavailable. The next request simply tries again.
- A restart stops a running NVIDIA request; the next request starts a new one.
- Validation catches wrong numbers, codes and courses. It cannot detect every wrong statement in words, so the disclaimer and the source must be shown.
- Requests are shared within one server process; two instances could each call NVIDIA once.
- Before publishing, the published app also needs `NVIDIA_API_KEY` and the `aadel.ai_insights` table. If it can pause when idle, a background answer may be lost and is then requested again.
