import { Router } from "express";
import type { AuthController } from "../controllers/auth.controller.js";
import type { RateLimits } from "../middleware/rate-limits.js";
import { requireAuth } from "../middleware/require-auth.js";

export function authRoutes(controller: AuthController, limits: RateLimits): Router {
  const router = Router();
  router.post("/register", limits.register, controller.register);
  router.post("/login", limits.login, controller.login);
  router.post("/logout", requireAuth, controller.logout);
  router.get("/me", requireAuth, controller.me);
  router.patch("/profile", requireAuth, controller.updateProfile);
  return router;
}
