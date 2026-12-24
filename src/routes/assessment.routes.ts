import { json, Router } from "express";
import type { AssessmentController } from "../controllers/assessment.controller.js";
import type { RateLimits } from "../middleware/rate-limits.js";
import { requireAuth } from "../middleware/require-auth.js";
import { uploadPdf } from "../middleware/upload.js";

export function assessmentRoutes(controller: AssessmentController, limits: RateLimits): Router {
  const router = Router();
  router.use(requireAuth);
  router.post("/upload", limits.upload, uploadPdf, controller.upload);
  router.post("/manual", json({ limit: "256kb" }), controller.manual);
  router.post("/:id/analyze", json({ limit: "256kb" }), controller.analyze);
  router.get("/", controller.list);
  router.get("/:id", controller.get);
  router.get("/:id/ai-insights", limits.insights, controller.aiInsights);
  return router;
}
