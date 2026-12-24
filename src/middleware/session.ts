import connectPgSimple from "connect-pg-simple";
import session from "express-session";
import type pg from "pg";
import type { Config } from "../config.js";

declare module "express-session" {
  interface SessionData {
    studentId?: string;
  }
}

export const SESSION_COOKIE = "aadel.sid";

export function cookieOptions(config: Config) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: config.NODE_ENV === "production" ? true : ("auto" as const),
    path: "/",
  };
}

export function createSession(pool: pg.Pool, config: Config) {
  const PgStore = connectPgSimple(session);
  const store = new PgStore({ pool, schemaName: "aadel", tableName: "sessions", createTableIfMissing: false });
  const middleware = session({
    name: SESSION_COOKIE,
    secret: config.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookieOptions(config), maxAge: 7 * 24 * 60 * 60 * 1000 },
  });
  return { middleware, store };
}
