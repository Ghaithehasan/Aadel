import { Router } from "express";
import type { CatalogController } from "../controllers/catalog.controller.js";

export function catalogRoutes(controller: CatalogController): Router {
  const router = Router();
  router.get("/universities", controller.universities);
  router.get("/programs", controller.programs);
  router.get("/courses", controller.courses);
  return router;
}
