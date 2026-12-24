import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, Loader2 } from "lucide-react";
import { ApiError } from "../api/client";
import { PasswordInput } from "../features/auth/PasswordInput";
import { useAuth } from "../hooks/useAuth";
import { AuthLayout } from "../layouts/AuthLayout";
import { validateEmailField } from "../utils/format";

function validatePassword(value: string): string {
  if (value.length < 8) return "استخدم 8 أحرف على الأقل.";
  if (new TextEncoder().encode(value).length > 72) return "كلمة المرور طويلة جداً.";
  return "";
}

export function RegisterPage() {
  const { student, register } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "إنشاء حساب | عادل";
  }, []);

  useEffect(() => {
    if (student) navigate("/dashboard", { replace: true });
  }, [student, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 3) nextErrors.fullName = "أدخل اسمك الكامل.";
    const emailErr = validateEmailField(email);
    if (emailErr) nextErrors.email = emailErr;
    const passErr = validatePassword(password);
    if (passErr) nextErrors.password = passErr;
    if (!confirmPassword) nextErrors.confirmPassword = "أعد كتابة كلمة المرور.";
    else if (confirmPassword !== password) nextErrors.confirmPassword = "كلمتا المرور غير متطابقتين.";

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setBusy(true);
    try {
      await register({ fullName: fullName.trim(), email: email.trim(), password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "حدث خطأ غير متوقع.";
      const field = err instanceof ApiError && err.code === "EMAIL_TAKEN" ? "email" : "password";
      setErrors({ [field]: msg });
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <p className="mb-1 text-sm font-medium text-emerald-dark">ابدأ خطوتك الأكاديمية</p>
      <h1 className="text-[28px] leading-[1.45]">أنشئ حسابك في عادل</h1>
      <p className="mb-8 mt-2 text-ink-mid">خطوة واحدة قبل أن تبدأ مقارنة مقرراتك.</p>

      <form id="register-form" className="space-y-5" noValidate onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label className="field-label" htmlFor="fullName">
            الاسم الكامل
          </label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            className="input"
            autoComplete="name"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              if (errors.fullName) {
                setErrors((prev) => ({
                  ...prev,
                  fullName: e.target.value.trim().length < 3 ? "أدخل اسمك الكامل." : "",
                }));
              }
            }}
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? "fullName-error" : undefined}
          />
          {errors.fullName && (
            <p className="field-error" id="fullName-error">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errors.fullName}</span>
            </p>
          )}
        </div>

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
            if (errors.password) setErrors((prev) => ({ ...prev, password: validatePassword(v) }));
          }}
          error={errors.password}
          autoComplete="new-password"
        />

        <PasswordInput
          id="confirmPassword"
          label="تأكيد كلمة المرور"
          value={confirmPassword}
          onChange={(v) => {
            setConfirmPassword(v);
            if (errors.confirmPassword) {
              setErrors((prev) => ({
                ...prev,
                confirmPassword: !v ? "أعد كتابة كلمة المرور." : v === password ? "" : "كلمتا المرور غير متطابقتين.",
              }));
            }
          }}
          error={errors.confirmPassword}
          autoComplete="new-password"
        />

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>جارٍ إنشاء الحساب</span>
            </>
          ) : (
            <span>إنشاء الحساب</span>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-ink-mid">
        لديك حساب؟{" "}
        <Link className="font-semibold text-emerald-dark underline underline-offset-4" to="/login">
          سجّل دخولك
        </Link>
      </p>
    </AuthLayout>
  );
}
