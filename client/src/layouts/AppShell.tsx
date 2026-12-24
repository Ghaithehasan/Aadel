import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  FilePlus2,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { getInitials } from "../utils/format";

const NAV_ITEMS = [
  { key: "dashboard", to: "/dashboard", label: "الرئيسية", icon: LayoutDashboard },
  { key: "assessment", to: "/new-assessment", label: "تحقق جديد", icon: FilePlus2 },
  { key: "reports", to: "/reports", label: "تقاريري", icon: Files },
  { key: "profile", to: "/profile", label: "الملف الشخصي", icon: UserRound },
] as const;

export type NavKey = (typeof NAV_ITEMS)[number]["key"];

interface AppShellProps {
  activeNav: NavKey;
  children: ReactNode;
}

export function AppShell({ activeNav, children }: AppShellProps) {
  const { student, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);

  const handleSignOut = async () => {
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "تعذّر تسجيل الخروج.");
    }
  };

  return (
    <>
      <a
        href="#main"
        className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:right-4 focus:top-4 focus:z-50"
      >
        انتقل إلى المحتوى
      </a>

      {/* Mobile topbar */}
      <header className="topbar lg:hidden sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-surface px-4 text-navy">
        <Link to="/dashboard" aria-label="عادل، الرئيسية">
          <BrandLogo />
        </Link>
        <button
          type="button"
          className="btn-icon"
          aria-label="فتح القائمة"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(true)}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile scrim */}
      {navOpen && (
        <div
          className="nav-scrim fixed inset-0 z-30 bg-navy/50 lg:hidden"
          onClick={() => setNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="shell">
        <aside className={`sidebar ${navOpen ? "is-open" : ""}`} aria-label="التنقل الجانبي">
          <div className="mb-8 flex items-center justify-between text-navy">
            <Link to="/dashboard" aria-label="عادل، الرئيسية">
              <BrandLogo />
            </Link>
            <button
              type="button"
              className="btn-icon lg:hidden"
              aria-label="إغلاق القائمة"
              onClick={() => setNavOpen(false)}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="القائمة الرئيسية">
            <ul className="space-y-1">
              {NAV_ITEMS.map(({ key, to, label, icon: Icon }) => (
                <li key={key}>
                  <Link
                    to={to}
                    className="nav-link"
                    aria-current={key === activeNav ? "page" : undefined}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {student && (
            <div className="mt-auto border-t border-line pt-4">
              <div className="mb-2 flex items-center gap-3 px-2">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white"
                  aria-hidden="true"
                >
                  {getInitials(student.fullName)}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate font-semibold text-navy">{student.fullName}</strong>
                  <span className="en block truncate text-right text-xs text-ink-soft">{student.email}</span>
                </span>
              </div>
              <button
                type="button"
                className="nav-link w-full text-right"
                onClick={() => void handleSignOut()}
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          )}
        </aside>

        <main id="main" className="page animate-page">
          {children}
        </main>
      </div>
    </>
  );
}
