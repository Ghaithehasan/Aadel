import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { AppError } from "../errors.js";

const MINUTE = 60_000;
const visitor = (req: Request) => ipKeyGenerator(req.ip ?? "unknown"); // Groups an IPv6 network into one visitor.
const account = (req: Request) => {
  const email: unknown = req.body?.email;
  return typeof email === "string" ? email.trim().toLowerCase().slice(0, 254) : "";
};

function limiter(options: { windowMs: number; limit: number; key: (req: Request) => string; onlyFailedLogins?: boolean }) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    keyGenerator: options.key,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: options.onlyFailedLogins ?? false,
    requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    handler: (_req, res, next) => {
      const retryAfterSeconds = Number(res.getHeader("Retry-After"));
      next(new AppError(429, "RATE_LIMITED", "Too many requests; try again later", { retryAfterSeconds }));
    },
  });
}

/** Counters live in this process's memory: they reset on restart and are not shared between instances. */
export function createRateLimits() {
  return {
    // The wide per-network limit leaves room for a shared university or event network.
    login: [
      limiter({ windowMs: 15 * MINUTE, limit: 100, key: visitor, onlyFailedLogins: true }),
      limiter({ windowMs: 15 * MINUTE, limit: 10, key: (req) => `${visitor(req)} ${account(req)}`, onlyFailedLogins: true }),
    ],
    register: limiter({ windowMs: 60 * MINUTE, limit: 100, key: visitor }),
    upload: limiter({ windowMs: 15 * MINUTE, limit: 60, key: (req) => req.session.studentId! }),
    insights: limiter({ windowMs: 15 * MINUTE, limit: 60, key: (req) => req.session.studentId! }),
  };
}

export type RateLimits = ReturnType<typeof createRateLimits>;
