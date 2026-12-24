import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { type RequestHandler } from "express";
import type pg from "pg";
import { createNvidiaClient } from "./ai/nvidia-client.js";
import type { Config } from "./config.js";
import { createAssessmentController } from "./controllers/assessment.controller.js";
import { createAuthController } from "./controllers/auth.controller.js";
import { createCatalogController } from "./controllers/catalog.controller.js";
import { createHealthController } from "./controllers/health.controller.js";
import { trustProxy } from "./middleware/client-address.js";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { createRateLimits } from "./middleware/rate-limits.js";
import { requireSameOrigin } from "./middleware/same-origin.js";
import { createSession } from "./middleware/session.js";
import { createAssessmentRepository } from "./repositories/assessment.repository.js";
import { createCatalogRepository } from "./repositories/catalog.repository.js";
import { createInsightsRepository } from "./repositories/insights.repository.js";
import { createStudentRepository } from "./repositories/student.repository.js";
import { assessmentRoutes } from "./routes/assessment.routes.js";
import { authRoutes } from "./routes/auth.routes.js";
import { catalogRoutes } from "./routes/catalog.routes.js";
import { createAssessmentService } from "./services/assessment.service.js";
import { createAuthService } from "./services/auth.service.js";
import { createInsightsService } from "./services/insights.service.js";
import { createMatchingService } from "./services/matching.service.js";
import { createReportService } from "./services/report.service.js";

const noStore: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

export function createApp(pool: pg.Pool, config: Config, ai = createNvidiaClient(config.NVIDIA_API_KEY)) {
  const app = express();
  const session = createSession(pool, config);
  const limits = createRateLimits();
  const catalog = createCatalogRepository(pool);
  const auth = createAuthController(createAuthService(createStudentRepository(pool)), config);
  const assessmentRepository = createAssessmentRepository(pool);
  const assessments = createAssessmentController(
    createAssessmentService(assessmentRepository, catalog, createReportService(catalog, createMatchingService(catalog))),
    createInsightsService(assessmentRepository, createInsightsRepository(pool), ai),
  );

  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);

  app.get("/api/health", createHealthController(pool));
  app.use(
    "/api/auth",
    noStore,
    requireSameOrigin,
    express.json({ limit: "16kb" }),
    session.middleware,
    authRoutes(auth, limits),
  );
  app.use("/api/assessments", noStore, requireSameOrigin, session.middleware, assessmentRoutes(assessments, limits));
  app.use("/api", catalogRoutes(createCatalogController(catalog)));
  app.use("/api", notFound);

  const clientDir = [
    fileURLToPath(new URL("./client", import.meta.url)),
    fileURLToPath(new URL("../dist/client", import.meta.url)),
  ].find((dir) => existsSync(path.join(dir, "index.html")));

  if (clientDir) {
    app.use(express.static(clientDir));
    app.get("/{*path}", (_req, res) => {
      res.set("Cache-Control", "no-cache");
      res.sendFile(path.join(clientDir, "index.html"));
    });
  } else {
    app.use(express.static(fileURLToPath(new URL("../frontend", import.meta.url)), { index: "dashboard.html" }));
  }

  app.use(notFound);
  app.use(errorHandler);

  return { app, sessionStore: session.store };
}
