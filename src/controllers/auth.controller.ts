import type { Request, RequestHandler } from "express";
import type { Config } from "../config.js";
import { cookieOptions, SESSION_COOKIE } from "../middleware/session.js";
import { loginSchema, profileSchema, registerSchema } from "../schemas/auth.schemas.js";
import type { AuthService } from "../services/auth.service.js";

// A new session ID on sign-in prevents session fixation.
function startSession(req: Request, studentId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((regenerateError) => {
      if (regenerateError) return reject(regenerateError);
      req.session.studentId = studentId;
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

export function createAuthController(auth: AuthService, config: Config) {
  const register: RequestHandler = async (req, res) => {
    const student = await auth.register(registerSchema.parse(req.body));
    await startSession(req, student.id);
    res.status(201).json({ student });
  };

  const login: RequestHandler = async (req, res) => {
    const student = await auth.login(loginSchema.parse(req.body));
    await startSession(req, student.id);
    res.json({ student });
  };

  const logout: RequestHandler = async (req, res) => {
    await new Promise<void>((resolve, reject) => {
      req.session.destroy((error) => (error ? reject(error) : resolve()));
    });
    res.clearCookie(SESSION_COOKIE, { ...cookieOptions(config), secure: req.secure });
    res.status(204).end();
  };

  const me: RequestHandler = async (req, res) => {
    res.json({ student: await auth.getProfile(req.session.studentId!) });
  };

  const updateProfile: RequestHandler = async (req, res) => {
    const input = profileSchema.parse(req.body);
    res.json({ student: await auth.updateProfile(req.session.studentId!, input) });
  };

  return { register, login, logout, me, updateProfile };
}

export type AuthController = ReturnType<typeof createAuthController>;
