import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { ApiError } from "../api/client";
import { PasswordInput } from "../features/auth/PasswordInput";
import { useAuth } from "../hooks/useAuth";
import { AuthLayout } from "../layouts/AuthLayout";
import { validateEmailField } from "../utils/format";

export function LoginPage() {
  const { student, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "تسجيل الدخول | عادل";
  }, []);

  useEffect(() => {
    if (student) navigate(from, { replace: true });
  }, [student, navigate, from]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const emailErr = validateEmailField(email);
    const passErr = password ? "" : "أدخل كلمة المرور.";
    if (emailErr || passErr) {
      setErrors({ email: emailErr, password: passErr });
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await login({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع.";
      const field = err instanceof ApiError && err.code === "EMAIL_TAKEN" ? "email" : "password";
      setErrors({ [field]: msg });
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <p className="mb-1 text-sm font-medium text-emerald-dark">أَهلاً بك في عادل</p>
      <h1 className="text-[28px] leading-[1.45]">مرحباً بعودتك</h1>
      <p className="mb-8 mt-2 text-ink-mid">سجّل دخولك لمتابعة تقاريرك ومقارنة مقرراتك.</p>

      <form id="login-form" className="space-y-5" noValidate onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label className="field-label" htmlFor="email">
            البريد الإلكتروني
          </label>
          <input
            id="email"
            name="email"
            type="email"
            className="input en text-right"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: validateEmailField(e.target.value) }));
            }}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
          />
          {errors.email && (
            <p className="field-error" id="email-error">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errors.email}</span>
            </p>
          )}
        </div>

        <PasswordInput
          id="password"
          label="كلمة المرور"
          value={password}
          onChange={(v) => {
            setPassword(v);
            if (errors.password) setErrors((prev) => ({ ...prev, password: v ? "" : "أدخل كلمة المرور." }));
          }}
          error={errors.password}
          autoComplete="current-password"
        />

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>جارٍ الدخول</span>
            </>
          ) : (
            <span>تسجيل الدخول</span>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-ink-mid">
        ليس لديك حساب؟{" "}
        <Link className="font-semibold text-emerald-dark underline underline-offset-4" to="/register">
          أنشئ حساباً
        </Link>
      </p>
    </AuthLayout>
  );
}
