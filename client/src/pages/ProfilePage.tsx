import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, Pencil } from "lucide-react";
import { updateStudentProfile } from "../api/auth";
import { ApiError } from "../api/client";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { AppShell } from "../layouts/AppShell";
import { getInitials, validateEmailField } from "../utils/format";

export function ProfilePage() {
  const { student, setStudent } = useAuth();
  const { showToast } = useToast();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(student?.fullName ?? "");
  const [email, setEmail] = useState(student?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = "الملف الشخصي | عادل";
  }, []);

  useEffect(() => {
    if (student && !editing) {
      setFullName(student.fullName);
      setEmail(student.email);
      setCurrentPassword("");
      setErrors({});
    }
  }, [student, editing]);

  if (!student) return null;

  const emailChanged = email.trim().toLowerCase() !== student.email.toLowerCase();

  const handleCancel = () => {
    setFullName(student.fullName);
    setEmail(student.email);
    setCurrentPassword("");
    setErrors({});
    setEditing(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 3) nextErrors.fullName = "أدخل اسمك الكامل.";
    const emailErr = validateEmailField(email);
    if (emailErr) nextErrors.email = emailErr;
    if (emailChanged && !currentPassword) {
      nextErrors.currentPassword = "أدخل كلمة المرور الحالية لتغيير البريد.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const payload: { fullName: string; email?: string; currentPassword?: string } = {
        fullName: fullName.trim(),
      };
      if (emailChanged) {
        payload.email = email.trim();
        payload.currentPassword = currentPassword;
      }
      const updated = await updateStudentProfile(payload);
      setStudent(updated);
      setEditing(false);
      setCurrentPassword("");
      showToast("تم حفظ التعديلات");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "PASSWORD_CONFIRMATION_REQUIRED") {
          setErrors({ currentPassword: err.message });
        } else if (err.code === "EMAIL_TAKEN") {
          setErrors({ email: err.message });
        } else {
          showToast(err.message);
        }
      } else {
        showToast("حدث خطأ غير متوقع.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell activeNav="profile">
      <h1 className="mb-6 text-[26px] leading-[1.5] sm:text-[30px]">الملف الشخصي</h1>

      <section className="card max-w-2xl p-6 sm:p-8" aria-label="بيانات الحساب">
        <div className="mb-8 flex items-center gap-4">
          <span
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-navy text-xl font-semibold text-white"
            aria-hidden="true"
          >
            {getInitials(student.fullName)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold text-navy">{student.fullName}</h2>
            <p className="en truncate text-right text-sm text-ink-soft">{student.email}</p>
          </div>
          {!editing && (
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
              <span>تعديل</span>
            </button>
          )}
        </div>

        <form className="space-y-5" noValidate onSubmit={(e) => void handleSubmit(e)}>
          <div>
            <label className="field-label" htmlFor="profile-fullName">
              الاسم الكامل
            </label>
            <input
              id="profile-fullName"
              type="text"
              className="input"
              autoComplete="name"
              disabled={!editing}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              aria-invalid={Boolean(errors.fullName)}
            />
            {errors.fullName && (
              <p className="field-error">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.fullName}</span>
              </p>
            )}
          </div>

          <div>
            <label className="field-label" htmlFor="profile-email">
              البريد الإلكتروني
            </label>
            <input
              id="profile-email"
              type="email"
              className="input en text-right"
              autoComplete="email"
              disabled={!editing}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && (
              <p className="field-error">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errors.email}</span>
              </p>
            )}
          </div>

          {editing && emailChanged && (
            <div>
              <label className="field-label" htmlFor="profile-currentPassword">
                كلمة المرور الحالية (لتغيير البريد)
              </label>
              <input
                id="profile-currentPassword"
                type="password"
                className="input en text-right"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                aria-invalid={Boolean(errors.currentPassword)}
              />
              {errors.currentPassword && (
                <p className="field-error">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errors.currentPassword}</span>
                </p>
              )}
            </div>
          )}

          {editing && (
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={saving}>
                إلغاء
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>جارٍ الحفظ</span>
                  </>
                ) : (
                  <span>حفظ التعديلات</span>
                )}
              </button>
            </div>
          )}
        </form>
      </section>
    </AppShell>
  );
}
