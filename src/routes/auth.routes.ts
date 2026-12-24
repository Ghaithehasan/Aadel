import { Router } from "express";
import type { AuthController } from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/require-auth.js";

export function authRoutes(controller: AuthController): Router {
  const router = Router();
  router.post("/register", controller.register);
  router.post("/login", controller.login);
  router.post("/logout", requireAuth, controller.logout);
  router.get("/me", requireAuth, controller.me);
  router.patch("/profile", requireAuth, controller.updateProfile);
  return router;
}
