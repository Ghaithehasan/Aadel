import express from "express";
import type pg from "pg";
import type { Config } from "./config.js";
import { createAuthController } from "./controllers/auth.controller.js";
import { createCatalogController } from "./controllers/catalog.controller.js";
import { createHealthController } from "./controllers/health.controller.js";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { createSession } from "./middleware/session.js";
import { createCatalogRepository } from "./repositories/catalog.repository.js";
import { createStudentRepository } from "./repositories/student.repository.js";
import { authRoutes } from "./routes/auth.routes.js";
import { catalogRoutes } from "./routes/catalog.routes.js";
import { createAuthService } from "./services/auth.service.js";

export function createApp(pool: pg.Pool, config: Config) {
  const app = express();
  const session = createSession(pool, config);
  const controller = createAuthController(createAuthService(createStudentRepository(pool)), config);

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // Replit terminates HTTPS at its proxy.

  app.get("/api/health", createHealthController(pool));
  app.use(
    "/api/auth",
    (_req, res, next) => {
      res.set("Cache-Control", "no-store");
      next();
    },
    express.json({ limit: "16kb" }),
    session.middleware,
    authRoutes(controller),
  );
  app.use("/api", catalogRoutes(createCatalogController(createCatalogRepository(pool))));
  app.use(notFound);
  app.use(errorHandler);

  return { app, sessionStore: session.store };
}
