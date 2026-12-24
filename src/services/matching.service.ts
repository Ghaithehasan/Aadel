import { compare, match, type Comparison, type Course, type CourseTopic } from "../../engine/match.mjs";
import { SOURCE_DATASET_ID, TARGET_DATASET_ID, TOPICS_DATASET_ID } from "../catalog.js";
import { AppError } from "../errors.js";
import type { CatalogRepository } from "../repositories/catalog.repository.js";

// Label for the thresholds and weights in engine/match.mjs; change it when they change.
export const RULES_VERSION = "aadel-rules-v1";

const invalid = (message: string, details?: unknown) => new AppError(400, "INVALID_COURSE_IDS", message, details);

// Same eligibility rule as the engine, used only to report which topics were left out of the score.
export const isEligible = (topic: CourseTopic) => topic.matching_policy === "candidate_evidence" && topic.evidence?.length > 0;

export function createMatchingService(catalog: CatalogRepository) {
  return {
    /** @param confirmedCourseIds METU course_id values the student is confirmed to have passed. */
    async analyze(confirmedCourseIds: string[]) {
      if (!Array.isArray(confirmedCourseIds) || confirmedCourseIds.length === 0) {
        throw invalid("At least one confirmed METU course ID is required");
      }
      if (new Set(confirmedCourseIds).size !== confirmedCourseIds.length) {
        throw invalid("Course IDs must not repeat");
      }

      const [sourceCatalog, targetCatalog, labels, sourceRefs, targetRefs] = await Promise.all([
        catalog.courseDetails(SOURCE_DATASET_ID),
        catalog.courseDetails(TARGET_DATASET_ID),
        catalog.topicLabels(),
        catalog.sources(SOURCE_DATASET_ID),
        catalog.sources(TARGET_DATASET_ID),
      ]);
      if (sourceCatalog.length === 0 || targetCatalog.length === 0) {
        throw new AppError(503, "CATALOG_UNAVAILABLE", "Academic catalogs are not loaded");
      }

      const sourceById = new Map(sourceCatalog.map((course) => [course.course_id, course]));
      const unknown = confirmedCourseIds.filter((id) => !sourceById.has(id));
      if (unknown.length) throw invalid("Unknown METU course IDs", { unknown });

      const sources = confirmedCourseIds.map((id) => sourceById.get(id)!);
      // The engine reads materialConflict; the catalog records it as a course note.
      const targets = targetCatalog.map((course) => ({
        ...course,
        materialConflict: course.notes.some((note) => note.kind === "MATERIAL_CONFLICT"),
      }));
      const sourceByCode = new Map(sources.map((course) => [course.code!, course]));

      function evidence(course: Course, topicId: string, refs: Map<string, Record<string, unknown>>) {
        const topic = course.topics.find((item) => item.topic_id === topicId)!;
        return topic.evidence.map((item) => ({ ...item, source: refs.get(item.source_id) ?? null }));
      }

      function describe(comparison: Comparison, target: Course) {
        const source = sourceByCode.get(comparison.sourceCode)!;
        const topic = (topicId: string) => ({
          topicId,
          nameEn: labels.get(topicId)?.nameEn ?? null,
          nameAr: labels.get(topicId)?.nameAr ?? null,
          importance: target.topics.find((item) => item.topic_id === topicId)!.importance,
          targetEvidence: evidence(target, topicId, targetRefs),
        });
        return {
          sourceCourseId: source.course_id,
          sourceCode: comparison.sourceCode,
          coveragePct: comparison.coveragePct,
          matchedWeight: comparison.matchedWeight,
          totalWeight: comparison.totalWeight,
          status: comparison.status,
          matchedTopics: comparison.matchedTopicIds.map((id) => ({
            ...topic(id),
            sourceEvidence: evidence(source, id, sourceRefs),
          })),
          missingTopics: comparison.missingTopicIds.map(topic),
        };
      }

      // A selected source whose two best eligible (>= 50%) targets are within five points.
      function hasCloseTargets(sourceCode: string): boolean {
        const scores = targets
          .map((target) => compare(sourceByCode.get(sourceCode)!, target).raw ?? 0)
          .filter((raw) => raw >= 50)
          .sort((a, b) => b - a);
        return scores.length > 1 && scores[0]! - scores[1]! <= 5 + 1e-9; // tolerance for floating-point error
      }

      const cards = match(sources, targets).map((card, index) => {
        const target = targets[index]!;
        const described = (comparison: Comparison | null) => comparison && describe(comparison, target);
        const closeTargets = card.sourceCode !== null && hasCloseTargets(card.sourceCode);
        return {
          targetId: card.targetId,
          targetNameEn: target.name_en,
          targetNameAr: target.name_ar,
          // The engine only looks at each target's side, so the source-side rule is applied here.
          status: closeTargets ? ("NEEDS_REVIEW" as const) : card.status,
          conflict: card.conflict,
          sourceHasCloseTargets: closeTargets,
          sourceCourseId: card.sourceCode === null ? null : sourceByCode.get(card.sourceCode)!.course_id,
          sourceCode: card.sourceCode,
          coveragePct: card.coveragePct,
          assigned: described(card.assigned),
          bestComparison: described(card.bestPositivePair),
          alternatives: card.alternatives.map((comparison) => describe(comparison, target)),
          excludedTargetTopicIds: target.topics.filter((t) => !isEligible(t)).map((t) => t.topic_id),
        };
      });

      return {
        rulesVersion: RULES_VERSION,
        thresholdsProvisional: true,
        catalogs: { source: SOURCE_DATASET_ID, target: TARGET_DATASET_ID, topics: TOPICS_DATASET_ID },
        confirmedCourses: sources.map((c) => ({ courseId: c.course_id, code: c.code, nameEn: c.name_en })),
        assignedCount: cards.filter((card) => card.sourceCode !== null).length,
        cards,
      };
    },
  };
}

export type MatchingService = ReturnType<typeof createMatchingService>;
