import type { Report } from "../services/report.service.js";

type Card = Report["cards"][number];

/** The courses that insights are written about. The report itself explains every card. */
export const reviewedCards = (report: Report) => report.cards.filter((card) => card.status === "NEEDS_REVIEW" || card.status === "CANDIDATE");

const reasons: Record<string, string> = {
  PARTIAL_COVERAGE: "تغطية الموضوعات الموثقة جزئية",
  MISSING_CORE: "موضوعات أساسية لم يوثَّق ما يقابلها",
  EXCLUDED_CORE_EVIDENCE: "موضوع أساسي لم يدخل في الحساب لأن دليله يحتاج إلى تدقيق",
  INSUFFICIENT_EVIDENCE: "الأدلة المعتمدة لهذا المقرر قليلة",
  MATERIAL_CONFLICT: "في محتوى المقرر المستهدف تعارض يحتاج إلى تدقيق",
  AMBIGUOUS_ASSIGNMENT: "توجد خيارات متقاربة تحتاج إلى اختيار بشري",
};
export const reasonsAr = (card: Card) => card.reasonCodes.flatMap((code) => reasons[code] ?? []);

export const topicNames = (topics: { topicId: string; nameAr: string | null }[]) => topics.map((topic) => topic.nameAr ?? topic.topicId);

/**
 * What the AI provider receives. Built only from the academic catalog and the matching result:
 * no student data, no grades, no IDs and no text typed by the student.
 */
export function insightContext(report: Report) {
  const names = (status: Card["status"]) => report.cards.filter((card) => card.status === status).map((card) => card.targetNameAr);
  return {
    totals: { damascusCourses: report.targetCount, proposed: report.assignedCount, needReview: report.statusCounts.NEEDS_REVIEW, weak: report.statusCounts.WEAK, noOverlap: report.statusCounts.NO_MATCH },
    courses: reviewedCards(report).map((card, index) => {
      const basis = (card.assigned ?? card.bestComparison)!;
      return {
        id: index + 1,
        damascusCourse: card.targetNameAr,
        metuCourse: `${basis.sourceCode} ${report.confirmedCourses.find((course) => course.courseId === basis.sourceCourseId)!.nameAr}`,
        proposed: card.assigned !== null,
        coveragePercent: basis.coveragePct,
        reasonsForReview: reasonsAr(card),
        sharedTopics: topicNames(basis.matchedTopics).slice(0, 5),
        missingEssentialTopics: topicNames(card.missingCoreTopics),
      };
    }),
    weakCourses: names("WEAK"),
    noOverlapCourses: names("NO_MATCH"),
  };
}
export type InsightContext = ReturnType<typeof insightContext>;
