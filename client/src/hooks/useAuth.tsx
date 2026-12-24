import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getCurrentStudent, loginStudent, logoutStudent, registerStudent } from "../api/auth";
import { ApiError } from "../api/client";
import type { Student } from "../types/api";

interface AuthContextValue {
  student: Student | null;
  loading: boolean;
  error: string | null;
  login: (fields: { email: string; password: string }) => Promise<Student>;
  register: (fields: { fullName: string; email: string; password: string }) => Promise<Student>;
  logout: () => Promise<void>;
  setStudent: (student: Student | null) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [student, setStudent] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await getCurrentStudent();
      setStudent(me);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStudent(null);
      } else {
        setStudent(null);
        setError(err instanceof Error ? err.message : "حدث خطأ غير متوقع.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (fields: { email: string; password: string }) => {
    const me = await loginStudent(fields);
    setStudent(me);
    setError(null);
    return me;
  }, []);

  const register = useCallback(async (fields: { fullName: string; email: string; password: string }) => {
    const me = await registerStudent(fields);
    setStudent(me);
    setError(null);
    return me;
  }, []);

  const logout = useCallback(async () => {
    await logoutStudent();
    setStudent(null);
  }, []);

  return (
    <AuthContext.Provider value={{ student, loading, error, login, register, logout, setStudent, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
