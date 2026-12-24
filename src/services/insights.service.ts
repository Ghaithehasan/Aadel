import { insightContext, reviewedCards } from "../ai/insight-context.js";
import { insightPrompt, PROMPT_VERSION } from "../ai/insight-prompt.js";
import { type AiInsights, validateInsights } from "../ai/insight-validation.js";
import { localInsights } from "../ai/local-insights.js";
import { type AiClient, AiError, NVIDIA_MODEL } from "../ai/nvidia-client.js";
import { AppError } from "../errors.js";
import type { AssessmentRepository } from "../repositories/assessment.repository.js";
import type { InsightsRepository } from "../repositories/insights.repository.js";
import type { Report } from "./report.service.js";

/** Every request is answered within this time. A slower AI answer is stored for the next request. */
export const RESPONSE_LIMIT_MS = 8_000;

/** Adds the facts from the saved report, so percentages and statuses never come from the AI or the cache. */
function present(report: Report, texts: AiInsights, generatedAt: Date | null, aiPending = false) {
  return {
    assessmentId: report.assessmentId,
    source: generatedAt ? ("NVIDIA_AI" as const) : ("LOCAL_FALLBACK" as const),
    aiPending,
    model: generatedAt ? NVIDIA_MODEL : null,
    promptVersion: generatedAt ? PROMPT_VERSION : null,
    generatedAt,
    summaryAr: texts.summary,
    nextStepsAr: texts.steps,
    courses: reviewedCards(report).map((card, index) => {
      const text = texts.courses.find((course) => course.id === index + 1)!;
      return {
        targetId: card.targetId,
        targetNameAr: card.targetNameAr,
        status: card.status,
        sourceCode: card.sourceCode,
        coveragePct: card.coveragePct,
        explanationAr: text.why,
        missingCoreTopics: card.missingCoreTopics,
        topicAdviceAr: text.advice,
      };
    }),
    disclaimerAr: report.disclaimerAr,
  };
}

export function createInsightsService(assessments: AssessmentRepository, cache: InsightsRepository, ai: AiClient) {
  const running = new Map<string, Promise<ReturnType<typeof present>>>();

  async function generate(report: Report) {
    const key = { assessmentId: report.assessmentId, model: NVIDIA_MODEL, promptVersion: PROMPT_VERSION };
    // A cache problem must not take the insights down.
    const ignore = (error: unknown) => void console.error("AI insights cache:", (error as Error).message);
    const cached = await cache.find(key).catch(ignore);
    if (cached) return present(report, cached.insights, cached.createdAt);
    try {
      const context = insightContext(report);
      const insights = validateInsights(await ai.complete(insightPrompt(context)), context);
      const generatedAt = new Date();
      await cache.save(key, insights, generatedAt).catch(ignore);
      return present(report, insights, generatedAt);
    } catch (error) {
      console.warn("AI insights: local fallback:", error instanceof AiError ? error.message : error);
      return present(report, localInsights(report), null);
    }
  }

  return {
    async get(studentId: string, id: string) {
      const assessment = await assessments.find(id, studentId);
      if (!assessment) throw new AppError(404, "ASSESSMENT_NOT_FOUND", "Assessment not found");
      if (!assessment.report) throw new AppError(409, "ASSESSMENT_NOT_COMPLETED", "Insights need a completed assessment");
      // Simultaneous requests for one assessment share one provider call.
      let result = running.get(id);
      if (!result) {
        result = generate(assessment.report).finally(() => running.delete(id));
        running.set(id, result);
      }
      let timer: NodeJS.Timeout;
      const limit = new Promise<Awaited<typeof result>>((resolve) => {
        timer = setTimeout(() => resolve(present(assessment.report!, localInsights(assessment.report!), null, true)), RESPONSE_LIMIT_MS);
      });
      return Promise.race([result, limit]).finally(() => clearTimeout(timer));
    },
  };
}

export type InsightsService = ReturnType<typeof createInsightsService>;
