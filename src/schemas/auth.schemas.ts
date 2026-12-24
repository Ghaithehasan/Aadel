import { z } from "zod";

// bcrypt silently ignores everything after 72 bytes, so longer passwords are rejected.
const fitsBcrypt = (value: string) => Buffer.byteLength(value, "utf8") <= 72;

const fullName = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => !value.includes("\0"), "Invalid characters");

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

const password = z.string().min(8).refine(fitsBcrypt, "Password must be at most 72 bytes");

const existingPassword = z.string().min(1).refine(fitsBcrypt, "Password must be at most 72 bytes");

export const registerSchema = z.strictObject({ fullName, email, password });

export const loginSchema = z.strictObject({ email, password: existingPassword });

export const profileSchema = z
  .strictObject({
    fullName: fullName.optional(),
    email: email.optional(),
    currentPassword: existingPassword.optional(),
  })
  .refine((body) => body.fullName !== undefined || body.email !== undefined, "Provide fullName or email");

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
