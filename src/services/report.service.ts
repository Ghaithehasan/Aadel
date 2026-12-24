import type { Course, Status } from "../../engine/match.mjs";
import { ALIASES_DATASET_ID, SOURCE_DATASET_ID, TARGET_DATASET_ID } from "../catalog.js";
import type { CatalogRepository } from "../repositories/catalog.repository.js";
import type { ReviewedRow } from "../transcript/types.js";
import { isEligible, type MatchingService } from "./matching.service.js";

type Card = Awaited<ReturnType<MatchingService["analyze"]>>["cards"][number];

const conflictKinds = new Set(["MATERIAL_CONFLICT", "MATERIAL_ERROR", "CONTENT_CONFLICT", "OUTCOME_CONFLICT"]);
const MIN_TARGET_CONCEPTS = 3; // The engine's minimum for a candidate.

const list = (names: string[], limit = 3) =>
  names.slice(0, limit).join("، ") + (names.length > limit ? `، وغيرها (${names.length - limit})` : "");

export function createReportService(catalog: CatalogRepository, matching: MatchingService) {
  return {
    async generate(input: { assessmentId: string; createdAt: Date; completedAt: Date; rows: ReviewedRow[] }) {
      const eligible = input.rows.filter((row) => row.eligible);
      const result = await matching.analyze(eligible.map((row) => row.courseId!));
      const [sourceCourses, targetCourses, labels, sourceRefs, targetRefs] = await Promise.all([
        catalog.courseDetails(SOURCE_DATASET_ID),
        catalog.courseDetails(TARGET_DATASET_ID),
        catalog.topicLabels(),
        catalog.sources(SOURCE_DATASET_ID),
        catalog.sources(TARGET_DATASET_ID),
      ]);
      const byId = new Map([...sourceCourses, ...targetCourses].map((course) => [course.course_id, course]));

      const excludedEvidence = (course: Course, refs: Map<string, Record<string, unknown>>) =>
        course.topics
          .filter((topic) => !isEligible(topic))
          .map((topic) => ({
            topicId: topic.topic_id,
            nameEn: labels.get(topic.topic_id)?.nameEn ?? null,
            nameAr: labels.get(topic.topic_id)?.nameAr ?? null,
            importance: topic.importance,
            matchingPolicy: topic.matching_policy,
            evidence: topic.evidence.map((item) => ({ ...item, source: refs.get(item.source_id) ?? null })),
          }));

      // Only a MATERIAL_CONFLICT on the target limits a status; the other notes are for the reader.
      const conflictNotes = (course: Course, isTarget: boolean) =>
        course.notes
          .filter((note) => conflictKinds.has(note.kind))
          .map((note) => ({ kind: note.kind, detailEn: note.detail, affectsStatus: isTarget && note.kind === "MATERIAL_CONFLICT" }));

      const cards = result.cards.map((card) => {
        const target = byId.get(card.targetId)!;
        const basis = card.assigned ?? card.bestComparison;
        const missingCoreTopics = (basis?.missingTopics ?? [])
          .filter((topic) => topic.importance === "CORE")
          .map(({ topicId, nameEn, nameAr }) => ({ topicId, nameEn, nameAr }));
        const unweighted = target.topics.filter((topic) => isEligible(topic) && topic.importance === null).map((t) => t.topic_id);
        return {
          ...card,
          semester: target.semester,
          reasonCodes: reasonCodes(card, target, missingCoreTopics.length > 0),
          explanationAr: explain(card, byId, missingCoreTopics.map((topic) => topic.nameAr ?? topic.topicId)),
          missingCoreTopics,
          excludedTargetEvidence: excludedEvidence(target, targetRefs),
          conflictNotes: conflictNotes(target, true),
          warnings: unweighted.length ? [{ code: "MISSING_IMPORTANCE", topicIds: unweighted }] : [],
        };
      });

      const statusCounts: Record<Status, number> = { CANDIDATE: 0, NEEDS_REVIEW: 0, WEAK: 0, NO_MATCH: 0, MISSING_INFO: 0 };
      for (const card of cards) statusCounts[card.status]++;

      return {
        assessmentId: input.assessmentId,
        createdAt: input.createdAt.toISOString(),
        completedAt: input.completedAt.toISOString(),
        rulesVersion: result.rulesVersion,
        thresholdsProvisional: result.thresholdsProvisional,
        datasets: { ...result.catalogs, aliases: ALIASES_DATASET_ID },
        isDemoTranscript: input.rows.some((row) => row.passBasis === "DEMO_FIXTURE"),
        disclaimerEn:
          "Preliminary and unofficial. Percentages measure documented topic coverage. They are not a probability of acceptance; the faculty makes the decision.",
        disclaimerAr:
          "تقرير مبدئي غير رسمي. تقيس النسب مدى تغطية الموضوعات الموثقة، ولا تمثل احتمال القبول، ويبقى القرار للكلية.",
        targetCount: cards.length,
        assignedCount: result.assignedCount,
        statusCounts,
        confirmedCourses: eligible.map((row) => {
          const course = byId.get(row.courseId!)!;
          return {
            courseId: row.courseId!,
            code: course.code,
            nameEn: course.name_en,
            nameAr: course.name_ar,
            semester: course.semester,
            grade: row.grade,
            rowId: row.rowId,
            rowSource: row.rowSource,
            passBasis: row.passBasis,
            warnings: row.warnings,
            conflictNotes: conflictNotes(course, false),
            excludedEvidence: excludedEvidence(course, sourceRefs),
          };
        }),
        excludedRows: input.rows.filter((row) => !row.eligible),
        cards,
      };
    },
  };
}

function reasonCodes(card: Card, target: Course, missingCore: boolean): string[] {
  const basis = card.assigned ?? card.bestComparison;
  if (card.status === "MISSING_INFO") return ["INSUFFICIENT_EVIDENCE"];
  if (!basis) return ["NO_DOCUMENTED_OVERLAP"];
  const codes: string[] = [];
  if (!card.assigned && !card.conflict) codes.push("LOW_COVERAGE");
  else codes.push(5 * basis.matchedWeight < 4 * basis.totalWeight ? "PARTIAL_COVERAGE" : "SUFFICIENT_COVERAGE");
  if (missingCore) codes.push("MISSING_CORE");
  if (target.topics.some((topic) => topic.importance === "CORE" && !isEligible(topic))) codes.push("EXCLUDED_CORE_EVIDENCE");
  if (target.topics.filter(isEligible).length < MIN_TARGET_CONCEPTS) codes.push("INSUFFICIENT_EVIDENCE");
  if (target.notes.some((note) => note.kind === "MATERIAL_CONFLICT")) codes.push("MATERIAL_CONFLICT");
  if (card.conflict || card.sourceHasCloseTargets) codes.push("AMBIGUOUS_ASSIGNMENT");
  return codes;
}

function explain(card: Card, byId: Map<string, Course>, missingCore: string[]): string {
  const basis = card.assigned ?? card.bestComparison;
  if (card.status === "MISSING_INFO") return "لا تتوفر أدلة معتمدة كافية لإجراء المقارنة. يمكن للطالب تقديم توصيف رسمي للمقرر.";
  if (!basis) {
    return "لم يظهر في الأدلة المعتمدة أي موضوع مشترك بين المقررات المؤكدة وهذا المقرر. لا يعني ذلك أن الطالب لم يدرس هذه الموضوعات.";
  }
  const source = `${basis.sourceCode} (${byId.get(basis.sourceCourseId)!.name_ar})`;
  const shared = list(basis.matchedTopics.map((topic) => topic.nameAr ?? topic.topicId));
  const parts: string[] = [];
  if (card.assigned) {
    parts.push(`يغطي ${source} نسبة ${basis.coveragePct}% من الموضوعات الموثقة لهذا المقرر، ومنها: ${shared}.`);
  } else if (card.conflict) {
    parts.push(`أفضل مقارنة هي مع ${source} بنسبة ${basis.coveragePct}%، لكنه مقترح لمقرر آخر، ويلزم اختيار يدوي.`);
  } else {
    parts.push(`أفضل مقارنة هي مع ${source} بنسبة ${basis.coveragePct}%، وهي دون حد الاقتراح، لذلك لم يُقترح مقرر مقابل. الموضوعات المشتركة: ${shared}.`);
  }
  if (missingCore.length) parts.push(`موضوعات أساسية لم يوثَّق ما يقابلها: ${list(missingCore)}.`);
  if (card.assigned && (card.conflict || card.sourceHasCloseTargets)) parts.push("توجد خيارات متقاربة تحتاج إلى مراجعة بشرية.");
  return parts.join(" ");
}

export type ReportService = ReturnType<typeof createReportService>;
export type Report = Awaited<ReturnType<ReportService["generate"]>>;
