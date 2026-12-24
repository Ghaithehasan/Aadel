import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ToastContainer } from "./components/ToastContainer";
import { AuthProvider } from "./hooks/useAuth";
import { ToastProvider } from "./hooks/useToast";
import { ConfirmCoursesPage } from "./pages/ConfirmCoursesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { HistoryPage } from "./pages/HistoryPage";
import { LoginPage } from "./pages/LoginPage";
import { NewAssessmentPage } from "./pages/NewAssessmentPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RegisterPage } from "./pages/RegisterPage";
import { ReportPage } from "./pages/ReportPage";

/** Preserves query parameters and hash when redirecting legacy *.html links. */
function LegacyRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  if (to === "/reports" && search) {
    const id = new URLSearchParams(search).get("id");
    if (id) return <Navigate to={`/reports/${encodeURIComponent(id)}`} replace />;
  }
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            {/* Public auth routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Protected student routes */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/new-assessment"
              element={
                <ProtectedRoute>
                  <NewAssessmentPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/confirm-courses"
              element={
                <ProtectedRoute>
                  <ConfirmCoursesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute>
                  <HistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports/:id"
              element={
                <ProtectedRoute>
                  <ReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* Legacy static HTML redirects so existing bookmarks/preview paths continue working */}
            <Route path="/login.html" element={<LegacyRedirect to="/login" />} />
            <Route path="/register.html" element={<LegacyRedirect to="/register" />} />
            <Route path="/dashboard.html" element={<LegacyRedirect to="/dashboard" />} />
            <Route path="/new-assessment.html" element={<LegacyRedirect to="/new-assessment" />} />
            <Route path="/confirm-courses.html" element={<LegacyRedirect to="/confirm-courses" />} />
            <Route path="/reports.html" element={<LegacyRedirect to="/reports" />} />
            <Route path="/assessment-report.html" element={<LegacyRedirect to="/reports" />} />
            <Route path="/profile.html" element={<LegacyRedirect to="/profile" />} />

            {/* Root & fallback */}
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <ToastContainer />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
