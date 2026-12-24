import type { RequestHandler } from "express";
import { AppError } from "../errors.js";

/**
 * CSRF protection that does not depend on SameSite, which the Replit development address rewrites to None.
 * Browsers always send Sec-Fetch-Site or Origin on cross-site writes, and page scripts cannot change them.
 * Clients that send neither are not browsers and hold no ambient cookies.
 */
export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const site = req.get("sec-fetch-site");
  const origin = req.get("origin");
  const allowed = site
    ? site === "same-origin" || site === "none"
    : origin === undefined || (URL.canParse(origin) && new URL(origin).host === req.host);
  next(allowed ? undefined : new AppError(403, "CROSS_SITE_REQUEST", "Cross-site requests are not allowed"));
};
