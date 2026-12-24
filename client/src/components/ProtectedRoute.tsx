import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { EmptyState } from "./EmptyState";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { student, loading, error, refresh } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4" role="status">
        <div className="flex items-center gap-3 text-ink-mid">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-dark" aria-hidden="true" />
          <span>جارٍ التحقق من الجلسة...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="card max-w-md w-full">
          <EmptyState
            title="تعذّر تحميل الحساب"
            description={error}
            action={
              <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
                إعادة المحاولة
              </button>
            }
          />
        </div>
      </div>
    );
  }

  if (!student) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}
