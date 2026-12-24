import { apiRequest } from "./client";
import type { Student } from "../types/api";

export async function getCurrentStudent(): Promise<Student> {
  const data = await apiRequest<{ student: Student }>("/auth/me");
  return data.student;
}

export async function loginStudent(fields: { email: string; password: string }): Promise<Student> {
  const data = await apiRequest<{ student: Student }>("/auth/login", { body: fields });
  return data.student;
}

export async function registerStudent(fields: {
  fullName: string;
  email: string;
  password: string;
}): Promise<Student> {
  const data = await apiRequest<{ student: Student }>("/auth/register", { body: fields });
  return data.student;
}

export async function updateStudentProfile(changes: {
  fullName?: string;
  email?: string;
  currentPassword?: string;
}): Promise<Student> {
  const data = await apiRequest<{ student: Student }>("/auth/profile", { method: "PATCH", body: changes });
  return data.student;
}

export async function logoutStudent(): Promise<void> {
  try {
    sessionStorage.clear();
  } catch {
    // ignore storage errors
  }
  await apiRequest<void>("/auth/logout", { method: "POST" });
}
