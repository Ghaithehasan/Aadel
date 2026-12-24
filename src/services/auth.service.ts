import bcrypt from "bcrypt";
import { AppError, unauthorized } from "../errors.js";
import type { Student, StudentRepository, StudentWithHash } from "../repositories/student.repository.js";
import type { LoginInput, ProfileInput, RegisterInput } from "../schemas/auth.schemas.js";

const BCRYPT_COST = 12;

// Compared against when an email is unknown, so response time does not reveal which emails exist.
const dummyHash = bcrypt.hashSync("unused-placeholder", BCRYPT_COST);

function toPublic({ id, fullName, email, createdAt }: StudentWithHash): Student {
  return { id, fullName, email, createdAt };
}

function translateDuplicate(error: unknown): never {
  if ((error as { code?: string }).code === "23505") {
    throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists");
  }
  throw error;
}

export function createAuthService(students: StudentRepository) {
  async function requireStudent(id: string): Promise<StudentWithHash> {
    const student = await students.findById(id);
    if (!student) throw unauthorized();
    return student;
  }

  return {
    async register({ fullName, email, password }: RegisterInput): Promise<Student> {
      const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
      return students.create(fullName, email, passwordHash).catch(translateDuplicate);
    },

    async login({ email, password }: LoginInput): Promise<Student> {
      const student = await students.findByEmail(email);
      const matches = await bcrypt.compare(password, student?.passwordHash ?? dummyHash);
      if (!student || !matches) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }
      return toPublic(student);
    },

    async getProfile(id: string): Promise<Student> {
      return toPublic(await requireStudent(id));
    },

    async updateProfile(id: string, { fullName, email, currentPassword }: ProfileInput): Promise<Student> {
      const student = await requireStudent(id);
      // Changing the sign-in email requires proof of the password, not just a live session.
      if (email !== undefined && email !== student.email) {
        if (!currentPassword || !(await bcrypt.compare(currentPassword, student.passwordHash))) {
          throw new AppError(403, "PASSWORD_CONFIRMATION_REQUIRED", "A correct currentPassword is required to change email");
        }
      }
      const updated = await students.update(id, { fullName, email }).catch(translateDuplicate);
      if (!updated) throw unauthorized();
      return updated;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
