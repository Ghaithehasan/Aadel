import type { InsightContext } from "./insight-context.js";

/** Part of the cache key. Change it whenever the prompt, the context or the validation changes. */
export const PROMPT_VERSION = "insights-v1";

export const insightPrompt = (context: InsightContext) => `You write short academic guidance in formal Arabic for a student moving from METU (Türkiye) to Damascus University.
A deterministic system has already compared the courses. Its results below are final. Explain them; never change, recalculate, or question them.

Rules:
- Use only facts from DATA. Never add topics, courses, books, links, or numbers that are not there.
- Copy percentages and course codes exactly. In the text for one course, mention only that course's own code and percentage.
- "proposalsThatNeedReview" is part of "withProposal", not an extra group.
- A missing topic means "not documented in the accepted evidence", not that the student never studied it.
- These are preliminary proposals. Never say or imply that a course is accepted, equivalent, or guaranteed. The faculty (الكلية) decides; name no other office.
- Plain Arabic text, no Markdown. Address the student directly and politely. Keep every sentence under 30 words.

Return only a JSON object in this form. "courses" has exactly one entry for each course of DATA, in the same order:
{"summary":"2-3 sentences on the overall result","steps":["3 practical next steps, one sentence each"],"courses":[{"id":1,"why":"one sentence: the percentage, two shared topics, and why it needs review","advice":"one sentence: advise the student to study the most important missing essential topics, or to submit an official syllabus that shows them"}]}

DATA:
${JSON.stringify(context)}`;
