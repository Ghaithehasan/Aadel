import type { Notice } from "./types.js";

const messages = {
  // Row warnings
  MALFORMED_ROW: ["The line does not have the expected five fields", "السطر لا يحتوي على الحقول الخمسة المتوقعة"],
  UNKNOWN_GRADE: ["The grade does not establish a pass or a fail", "الدرجة لا تثبت النجاح أو الرسوب"],
  TITLE_DIFFERS: ["The title differs from the catalog title", "اسم المقرر يختلف عن الاسم في الدليل"],
  REPEATED_COURSE: ["This course appears in more than one row", "هذا المقرر وارد في أكثر من سطر"],
  // Used both as a warning on a draft and as an exclusion reason
  UNRESOLVED_COURSE: ["The course code is not in the METU first-year catalog", "رمز المقرر غير موجود في دليل السنة الأولى لجامعة الشرق الأوسط التقنية"],
  CODE_TITLE_CONFLICT: ["The course code and title describe different courses", "رمز المقرر واسمه يشيران إلى مقررين مختلفين"],
  FAILED_GRADE: ["The grade is not a passing grade under METU regulations", "الدرجة ليست درجة نجاح وفق أنظمة جامعة الشرق الأوسط التقنية"],
  // Exclusion reasons
  NOT_CONFIRMED: ["The student did not confirm this row", "لم يؤكد الطالب هذا السطر"],
  UNFINISHED_GRADE: ["The course is incomplete or in progress", "المقرر غير مكتمل أو ما زال قيد الدراسة"],
  PASS_NOT_ESTABLISHED: ["Nothing establishes that the course was passed", "لا يوجد ما يثبت النجاح في المقرر"],
  TRANSCRIPT_SHOWS_NOT_PASSED: ["The uploaded transcript records a failed or unfinished attempt, so a grade entered by hand is not accepted", "يسجل كشف العلامات المرفوع رسوباً أو عدم اكتمال في هذا المقرر، لذلك لا تُقبل درجة مدخلة يدوياً"],
  ATTEMPT_ORDER_UNKNOWN: ["The course has both passed and not-passed attempts, and the most recent one is not identified as passed", "للمقرر محاولات ناجحة وأخرى غير ناجحة، ولم تُحدَّد المحاولة الناجحة على أنها الأحدث"],
  DUPLICATE_ATTEMPT: ["Another confirmed row for this course is already counted", "احتُسب سطر مؤكد آخر للمقرر نفسه"],
} as const;

export type NoticeCode = keyof typeof messages;

export function notice(code: NoticeCode): Notice {
  const [messageEn, messageAr] = messages[code];
  return { code, messageEn, messageAr };
}
