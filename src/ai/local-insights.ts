import type { Report } from "../services/report.service.js";
import { reasonsAr, reviewedCards, topicNames } from "./insight-context.js";
import type { AiInsights } from "./insight-validation.js";

const list = (names: string[]) => names.join("، ");

/** The same texts without AI, from the report's own Arabic explanations and reason codes. */
export function localInsights(report: Report): AiInsights {
  const { statusCounts, assignedCount, targetCount, excludedRows } = report;
  const cards = reviewedCards(report);
  const names = (status: string) => report.cards.filter((card) => card.status === status).map((card) => card.targetNameAr);
  const [weak, none] = [names("WEAK"), names("NO_MATCH")];
  const sources = [...new Set(cards.flatMap((card) => card.sourceCode ?? []))];
  const steps: string[] = [];

  if (sources.length) steps.push(`جهّز التوصيف الرسمي لمقرراتك المقترحة (${list(sources)}) ليتمكن المراجع من التحقق من الموضوعات غير الموثقة.`);
  if (cards.some((card) => card.missingCoreTopics.length)) steps.push("راجع الموضوعات الأساسية المذكورة مع كل مقرر قبل عرض التقرير على الكلية.");
  if (weak.length) steps.push(`المقارنات التالية دون حد الاقتراح: ${list(weak)}. إن كان محتوى دراستك أوسع مما هو موثق، فأرفق توصيفًا رسميًا.`);
  if (none.length) steps.push(`لم يظهر تداخل موثق مع: ${list(none)}. ضع في خطتك احتمال دراسة هذه المقررات.`);
  if (excludedRows.length) steps.push("توجد مقررات لم تدخل في المقارنة. راجع أسباب استبعادها في التقرير.");
  steps.push("اعرض التقرير على الكلية، فالقرار النهائي لها.");

  return {
    summary:
      `قورنت مقرراتك المؤكدة مع ${targetCount} مقررًا في جامعة دمشق. عدد المقررات التي لها مقابل مقترح: ${assignedCount}، ` +
      `وما يحتاج إلى مراجعة بشرية: ${statusCounts.NEEDS_REVIEW}، والمقارنات الضعيفة: ${statusCounts.WEAK}، وما لم يظهر له تداخل موثق: ${statusCounts.NO_MATCH}. هذه نتيجة مبدئية غير رسمية.`,
    steps,
    courses: cards.map((card, index) => ({
      id: index + 1,
      why: card.explanationAr + (reasonsAr(card).length ? ` أسباب المراجعة: ${list(reasonsAr(card))}.` : ""),
      advice: card.missingCoreTopics.length
        ? `راجع هذه الموضوعات الأساسية، أو قدّم ما يثبت دراستها: ${list(topicNames(card.missingCoreTopics))}.`
        : "لا توجد موضوعات أساسية ناقصة في الأدلة المعتمدة لهذا المقرر.",
    })),
  };
}
