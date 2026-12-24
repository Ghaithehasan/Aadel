import type { RequestHandler } from "express";
import type { z } from "zod";
import { AppError } from "../errors.js";
import type { CatalogRepository } from "../repositories/catalog.repository.js";
import { courseFilters, noFilters, programFilters } from "../schemas/catalog.schemas.js";

function parseQuery<T extends z.ZodType>(schema: T, query: unknown): z.infer<T> {
  const result = schema.safeParse(query);
  if (result.success) return result.data;
  const details = result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));
  throw new AppError(400, "VALIDATION_ERROR", "Invalid query parameters", details);
}

export function createCatalogController(catalog: CatalogRepository) {
  const universities: RequestHandler = async (req, res) => {
    parseQuery(noFilters, req.query);
    res.json({ universities: await catalog.universities() });
  };

  const programs: RequestHandler = async (req, res) => {
    res.json({ programs: await catalog.programs(parseQuery(programFilters, req.query)) });
  };

  const courses: RequestHandler = async (req, res) => {
    res.json({ courses: await catalog.courses(parseQuery(courseFilters, req.query)) });
  };

  return { universities, programs, courses };
}

export type CatalogController = ReturnType<typeof createCatalogController>;
