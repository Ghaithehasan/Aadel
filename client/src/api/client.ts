const MESSAGES: Record<string, string> = {
  NETWORK: "تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم حاول مجدداً.",
  INVALID_CREDENTIALS: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  EMAIL_TAKEN: "هذا البريد مسجّل من قبل. سجّل دخولك أو استخدم بريداً آخر.",
  PASSWORD_CONFIRMATION_REQUIRED: "كلمة المرور الحالية غير صحيحة.",
  VALIDATION_ERROR: "بعض البيانات غير صالحة. راجعها ثم حاول مجدداً.",
  FILE_REQUIRED: "اختر ملف كشف العلامات أولاً.",
  EMPTY_FILE: "الملف فارغ. تحقق منه ثم اختره من جديد.",
  FILE_TOO_LARGE: "حجم الملف أكبر من 5 ميغابايت. اختر نسخة أصغر.",
  UNSUPPORTED_FILE_TYPE: "هذا الملف ليس بصيغة PDF.",
  PDF_UNREADABLE: "تعذّرت قراءة الملف. جرّب نسخة أخرى أو أدخل المقررات يدوياً.",
  PDF_ENCRYPTED: "الملف محمي بكلمة مرور. ارفع نسخة غير محمية.",
  PDF_NO_TEXT: "الملف صورة ممسوحة ولا يحتوي نصاً. أدخل المقررات يدوياً.",
  PDF_TOO_MANY_PAGES: "عدد صفحات الملف أكبر من 20 صفحة.",
  TRANSCRIPT_FORMAT_UNSUPPORTED: "تنسيق هذا الكشف غير مدعوم بعد. أدخل المقررات يدوياً.",
  NO_COURSE_ROWS: "لم نجد مقررات في الملف. أدخلها يدوياً.",
  TOO_MANY_ROWS: "عدد المقررات في الملف أكبر من المسموح.",
  NO_ELIGIBLE_COURSES:
    "لا يوجد مقرر يمكن إدخاله في المقارنة. تحقق من الرموز والعلامات، فالمقررات الناجحة من السنة الأولى في METU فقط تدخل في المقارنة.",
  TRANSCRIPT_READ_ONLY: "لا يمكن تعديل بيانات الكشف المرفوع. أعد رفع الكشف الصحيح إذا وجدت خطأ.",
  ASSESSMENT_COMPLETED: "تم إكمال هذا التقييم مسبقاً.",
  DATASET_CHANGED: "تغيّرت البيانات الأكاديمية. ابدأ تحققاً جديداً.",
  CATALOG_UNAVAILABLE: "البيانات الأكاديمية غير متاحة الآن. حاول بعد قليل.",
};

export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, details?: Record<string, unknown>) {
    const retrySec = Number(details?.retryAfterSeconds ?? 60);
    const msg =
      MESSAGES[code] ||
      (code === "RATE_LIMITED"
        ? `محاولات كثيرة. حاول مجدداً بعد ${Math.ceil(retrySec / 60)} دقيقة.`
        : "حدث خطأ غير متوقع. حاول مجدداً.");
    super(msg);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method, body, form } = options;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: method ?? (body || form ? "POST" : "GET"),
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: form ?? (body ? JSON.stringify(body) : undefined),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(0, "NETWORK");
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data as T;

  const err = (data && typeof data === "object" && "error" in data ? data.error : {}) as {
    code?: string;
    details?: Record<string, unknown>;
  };
  throw new ApiError(res.status, err?.code || "UNKNOWN", err?.details);
}
