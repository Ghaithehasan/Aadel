import { z } from "zod";
import type { InsightContext } from "./insight-context.js";
import { AiError, parseJson } from "./nvidia-client.js";

const text = z.string().trim().min(15).max(900);
const schema = z.object({
  summary: text,
  steps: z.array(text).min(1).max(6),
  courses: z.array(z.object({ id: z.number().int(), why: text, advice: text })),
});
export type AiInsights = z.infer<typeof schema>;

const westernDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/(\d)[٫,](\d)/g, "$1.$2").replaceAll("٪", "%");
const courseCodes = /[A-Za-z]{2,5}[ -]?\d{3}/g;
const normalCode = (code: string) => code.replace(/[ -]/, "").toUpperCase();
const numbers = (value: string) => value.match(/\d+(?:\.\d+)?/g) ?? [];

/** Refuses text that is not Arabic, or that names a course code or a number the matching engine did not give. */
function assertGrounded(value: string, facts: { data: unknown; codes: string[]; percentages: (number | null)[] }) {
  const plain = westernDigits(value);
  const letters = plain.match(/\p{L}/gu) ?? [];
  if (letters.filter((letter) => /\p{Script=Arabic}/u.test(letter)).length < 0.6 * letters.length) throw new AiError("invalid response: not Arabic");
  for (const code of plain.match(courseCodes) ?? []) {
    if (!facts.codes.includes(normalCode(code))) throw new AiError("invalid response: unknown course code");
  }
  for (const [, percent] of plain.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|بالم|في الم)/g)) {
    if (!facts.percentages.includes(Number(percent))) throw new AiError("invalid response: changed percentage");
  }
  const known = new Set(numbers(JSON.stringify(facts.data)).map(Number));
  for (const number of numbers(plain.replace(courseCodes, ""))) {
    if (!known.has(Number(number))) throw new AiError("invalid response: unknown number");
  }
}

export function validateInsights(content: string, context: InsightContext): AiInsights {
  // Reasoning models may wrap the object in their thoughts or in a code fence.
  const answer = content.replace(/<think>[\s\S]*?<\/think>/g, "");
  const result = schema.safeParse(parseJson(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)));
  if (!result.success) throw new AiError("invalid response: wrong structure");
  const insights = result.data;

  const ids = insights.courses.map((course) => course.id).sort((a, b) => a - b);
  if (ids.length !== context.courses.length || ids.some((id, index) => id !== index + 1)) throw new AiError("invalid response: wrong courses");

  const codeOf = (course: InsightContext["courses"][number]) => course.metuCourse.split(" ")[0]!;
  const all = { data: context, codes: context.courses.map(codeOf), percentages: context.courses.map((course) => course.coveragePercent) };
  for (const value of [insights.summary, ...insights.steps]) assertGrounded(value, all);
  for (const { id, why, advice } of insights.courses) {
    const course = context.courses[id - 1]!;
    const own = { data: [course, context.totals], codes: [codeOf(course)], percentages: [course.coveragePercent] };
    assertGrounded(why, own);
    assertGrounded(advice, own);
  }
  return insights;
}
