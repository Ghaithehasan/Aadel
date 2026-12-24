import { z } from "zod";

const id = z.string().min(1).max(50).refine((value) => !value.includes("\0"), "Invalid characters");

export const noFilters = z.strictObject({});
export const programFilters = z.strictObject({ university: id.optional() });
export const courseFilters = z.strictObject({ university: id.optional(), program: id.optional() });
