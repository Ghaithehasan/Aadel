import type { RequestHandler } from "express";
import { unauthorized } from "../errors.js";

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.session.studentId) return next(unauthorized());
  next();
};
