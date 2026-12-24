import type { NoticeCode } from "./notices.js";
import type { CourseResolution } from "./types.js";

export interface CatalogCourse {
  courseId: string;
  code: string | null;
  catalogCode: string | null;
  nameEn: string;
  nameAr: string;
  semester: number;
}

const normalizeCode = (value: string) => value.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
const words = (title: string) => title.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
// Abbreviations count as the same word: "eng" and "engineering".
const sameWord = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 3 && (a.startsWith(b) || b.startsWith(a)));

const sameTitle = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  return x.length === y.length && x.every((word, i) => sameWord(word, y[i]!));
};

// Words too general to show that two titles describe the same course.
const generic = new Set(["introduction", "intro", "general", "basic", "with", "مدخل", "إلى", "العامة", "أساسيات"]);
const sharesSubject = (a: string, b: string) => {
  const subject = (title: string) => words(title).filter((word) => word.length >= 4 && !generic.has(word));
  const other = subject(b);
  return subject(a).some((word) => other.some((item) => sameWord(word, item)));
};

const unresolved: CourseResolution = { courseId: null, catalogTitleEn: null, catalogTitleAr: null, semester: null };

export function createCourseResolver(catalog: CatalogCourse[]) {
  const byCode = new Map<string, CatalogCourse>();
  for (const course of catalog) {
    for (const code of [course.code, course.catalogCode]) if (code) byCode.set(normalizeCode(code), course);
  }
  const hasTitle = (course: CatalogCourse, title: string) => sameTitle(title, course.nameEn) || sameTitle(title, course.nameAr);

  return {
    normalizeCode,

    /** Matches by exact code only. The title can raise a problem but never selects a course. */
    resolve(code: string | null, title: string | null): { resolution: CourseResolution; problem: NoticeCode | null } {
      const course = code ? byCode.get(normalizeCode(code)) : undefined;
      if (!course) return { resolution: unresolved, problem: "UNRESOLVED_COURSE" };
      const resolution = {
        courseId: course.courseId,
        catalogTitleEn: course.nameEn,
        catalogTitleAr: course.nameAr,
        semester: course.semester,
      };
      const text = title ?? "";
      if (hasTitle(course, text)) return { resolution, problem: null };
      const isOther = catalog.some((other) => other !== course && hasTitle(other, text));
      const related = sharesSubject(text, course.nameEn) || sharesSubject(text, course.nameAr);
      return { resolution, problem: isOther || !related ? "CODE_TITLE_CONFLICT" : "TITLE_DIFFERS" };
    },
  };
}

export type CourseResolver = ReturnType<typeof createCourseResolver>;
