import { ApiError, apiRequest } from "./client";
import type { AssessmentOptions, Program, SelectOption, University } from "../types/api";

export interface CatalogSummary {
  source: University;
  target: University;
  sourceProgram: Program;
  targetProgram: Program;
}

const SOON_SOURCE: Array<[string, string, string, string]> = [
  ["itu", "Istanbul Technical University", "Türkiye", "TR"],
  ["boun", "Boğaziçi University", "Türkiye", "TR"],
  ["cu", "Cairo University", "Egypt", "EG"],
  ["ju", "University of Jordan", "Jordan", "JO"],
  ["tum", "Technical University of Munich", "Germany", "DE"],
  ["uob", "University of Baghdad", "Iraq", "IQ"],
];

const SOON_TARGET: Array<[string, string, string, string]> = [
  ["au", "جامعة حلب", "سوريا", "SY"],
  ["hu", "جامعة حمص", "سوريا", "SY"],
  ["lu", "جامعة اللاذقية", "سوريا", "SY"],
];

const toSoonOptions = (list: Array<[string, string, string, string]>): SelectOption[] =>
  list.map(([id, name, country, countryCode]) => ({
    id,
    name,
    country,
    countryCode,
    available: false,
  }));

let cachedCatalog: Promise<CatalogSummary> | null = null;

export function getCatalogSummary(): Promise<CatalogSummary> {
  if (!cachedCatalog) {
    cachedCatalog = Promise.all([
      apiRequest<{ universities: University[] }>("/universities"),
      apiRequest<{ programs: Program[] }>("/programs"),
    ])
      .then(([{ universities }, { programs }]) => {
        const source = universities.find((u) => u.id === "METU");
        const target = universities.find((u) => u.id === "DU");
        const sourceProgram = source ? programs.find((p) => p.universityId === source.id) : undefined;
        const targetProgram = target ? programs.find((p) => p.universityId === target.id) : undefined;
        if (!source || !target || !sourceProgram || !targetProgram) {
          throw new ApiError(503, "CATALOG_UNAVAILABLE");
        }
        return { source, target, sourceProgram, targetProgram };
      })
      .catch((error) => {
        cachedCatalog = null;
        throw error;
      });
  }
  return cachedCatalog;
}

export async function getAssessmentOptions(): Promise<AssessmentOptions> {
  const { source, target, sourceProgram, targetProgram } = await getCatalogSummary();
  return {
    sourceUniversities: [
      { id: source.id, name: source.nameEn, country: "Türkiye", countryCode: source.countryCode, available: true },
      ...toSoonOptions(SOON_SOURCE),
    ],
    targetUniversities: [
      { id: target.id, name: target.nameAr, country: "سوريا", countryCode: target.countryCode, available: true },
      ...toSoonOptions(SOON_TARGET),
    ],
    sourcePrograms: [{ id: sourceProgram.id, name: sourceProgram.nameEn, available: true }],
    targetPrograms: [
      { id: targetProgram.id, name: targetProgram.nameAr, country: targetProgram.facultyAr, available: true },
    ],
  };
}
