/*
 * Data access layer. Every page reads and writes through AADEL.api, which calls the backend (docs/API-Contract.md).
 * Uses relative /api addresses and the session cookie. Course edits are kept in this tab until the analysis is sent.
 */
window.AADEL = window.AADEL || {};
(function (A) {
  'use strict';
  const MESSAGES = {
    NETWORK: 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم حاول مجدداً.',
    INVALID_CREDENTIALS: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
    EMAIL_TAKEN: 'هذا البريد مسجّل من قبل. سجّل دخولك أو استخدم بريداً آخر.',
    PASSWORD_CONFIRMATION_REQUIRED: 'كلمة المرور الحالية غير صحيحة.',
    VALIDATION_ERROR: 'بعض البيانات غير صالحة. راجعها ثم حاول مجدداً.',
    FILE_REQUIRED: 'اختر ملف كشف العلامات أولاً.', EMPTY_FILE: 'الملف فارغ. تحقق منه ثم اختره من جديد.',
    FILE_TOO_LARGE: 'حجم الملف أكبر من 5 ميغابايت. اختر نسخة أصغر.', UNSUPPORTED_FILE_TYPE: 'هذا الملف ليس بصيغة PDF.',
    PDF_UNREADABLE: 'تعذّرت قراءة الملف. جرّب نسخة أخرى أو أدخل المقررات يدوياً.', PDF_ENCRYPTED: 'الملف محمي بكلمة مرور. ارفع نسخة غير محمية.',
    PDF_NO_TEXT: 'الملف صورة ممسوحة ولا يحتوي نصاً. أدخل المقررات يدوياً.', PDF_TOO_MANY_PAGES: 'عدد صفحات الملف أكبر من 20 صفحة.',
    TRANSCRIPT_FORMAT_UNSUPPORTED: 'تنسيق هذا الكشف غير مدعوم بعد. أدخل المقررات يدوياً.', NO_COURSE_ROWS: 'لم نجد مقررات في الملف. أدخلها يدوياً.', TOO_MANY_ROWS: 'عدد المقررات في الملف أكبر من المسموح.',
    NO_ELIGIBLE_COURSES: 'لا يوجد مقرر يمكن إدخاله في المقارنة. تحقق من الرموز والعلامات، فالمقررات الناجحة من السنة الأولى في METU فقط تدخل في المقارنة.',
    TRANSCRIPT_READ_ONLY: 'لا يمكن تعديل بيانات الكشف المرفوع. أعد رفع الكشف الصحيح إذا وجدت خطأ.',
    DATASET_CHANGED: 'تغيّرت البيانات الأكاديمية. ابدأ تحققاً جديداً.', CATALOG_UNAVAILABLE: 'البيانات الأكاديمية غير متاحة الآن. حاول بعد قليل.'
  };
  class ApiError extends Error { constructor(status, code, details) { super(MESSAGES[code] || (code === 'RATE_LIMITED' ? `محاولات كثيرة. حاول مجدداً بعد ${Math.ceil(((details || {}).retryAfterSeconds || 60) / 60)} دقيقة.` : 'حدث خطأ غير متوقع. حاول مجدداً.')); this.status = status; this.code = code; this.details = details; } }

  async function request(path, { method, body, form } = {}) {
    let res;
    try {
      res = await fetch('/api' + path, { method: method || (body || form ? 'POST' : 'GET'), headers: body ? { 'Content-Type': 'application/json' } : {}, body: form || (body && JSON.stringify(body)), credentials: 'same-origin' });
    } catch (e) { throw new ApiError(0, 'NETWORK'); }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.ok) return data;
    const error = (data && data.error) || {};
    if (error.code === 'UNAUTHORIZED' && document.body.dataset.page !== 'auth') { location.replace('login.html'); return new Promise(() => {}); }
    throw new ApiError(res.status, error.code, error.details);
  }

  // Unsent course edits, for this browser tab only.
  const session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
    drop(k) { try { sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  const draftKey = (id) => 'aadel.rows.' + (id || 'manual');
  const once = (fn) => { let p; return () => (p = p || fn()); };
  const localDate = (iso) => { const d = new Date(iso); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  const student = once(async () => (await request('/auth/me')).student);

  // Universities that are planned but have no academic data yet. They cannot be selected.
  const SOON = {
    source: [['itu', 'Istanbul Technical University', 'Türkiye', 'TR'], ['boun', 'Boğaziçi University', 'Türkiye', 'TR'], ['cu', 'Cairo University', 'Egypt', 'EG'], ['ju', 'University of Jordan', 'Jordan', 'JO'], ['tum', 'Technical University of Munich', 'Germany', 'DE'], ['uob', 'University of Baghdad', 'Iraq', 'IQ']],
    target: [['au', 'جامعة حلب', 'سوريا', 'SY'], ['hu', 'جامعة حمص', 'سوريا', 'SY'], ['lu', 'جامعة اللاذقية', 'سوريا', 'SY']]
  };
  const soon = (list) => list.map(([id, name, country, countryCode]) => ({ id, name, country, countryCode, available: false }));

  const catalog = once(async () => {
    const [{ universities }, { programs }] = await Promise.all([request('/universities'), request('/programs')]);
    const source = universities.find((u) => u.id === 'METU'), target = universities.find((u) => u.id === 'DU');
    if (!source || !target) throw new ApiError(503, 'CATALOG_UNAVAILABLE');
    return { source, target, sourceProgram: programs.find((p) => p.universityId === source.id), targetProgram: programs.find((p) => p.universityId === target.id) };
  });

  const record = (a, c) => ({
    id: a.id, reference: `AAD-${a.createdAt.slice(0, 4)}-${a.id.slice(0, 6).toUpperCase()}`, createdAt: localDate(a.completedAt || a.createdAt),
    sourceUniversity: c.source.nameEn, sourceShort: c.source.id, sourceProgram: c.sourceProgram.nameEn, targetUniversity: c.target.nameAr, targetProgram: c.targetProgram.nameAr,
    state: a.status, assignedCount: a.assignedCount
  });

  // An uploaded row, read-only: whether it counts and why comes from the backend.
  const toRecord = (r, check) => ({ id: r.rowId, code: r.code, title: r.title || r.raw, grade: r.grade, semester: r.semester, eligible: check.eligible, notes: [...new Map(check.exclusionReasons.concat(r.warnings).map((n) => [n.code, n.messageAr])).values()] });
  // A typed row, still editable.
  const toRow = (r) => ({ id: r.rowId, original: { code: r.code || '', title: r.title || '', grade: r.grade || '' }, code: r.code || '', title: r.title || '', grade: r.grade || '', semester: r.semester, passStatus: r.passStatus, notes: r.warnings.filter((n) => !['UNKNOWN_GRADE', 'FAILED_GRADE'].includes(n.code)).map((n) => n.messageAr) });

  const evidence = (side, list) => (list || []).map((e) => { const s = e.source || {}; return { side, label: s.label || e.source_id, locator: e.locator || '', pages: e.pages, term: s.term, url: /^https?:/.test(s.url || '') ? s.url : null }; });
  const WEIGHT = { CORE: 0, SUPPORTING: 1, INTRODUCTORY: 2 };
  function courseResult(card, names) {
    const basis = card.assigned || card.bestComparison;
    const topic = (covered) => (t) => ({ topicId: t.topicId, nameAr: t.nameAr || t.nameEn || t.topicId, importance: t.importance, covered, evidence: evidence('source', t.sourceEvidence).slice(0, 3).concat(evidence('target', t.targetEvidence).slice(0, 2)) });
    return {
      targetCourseId: card.targetId, targetNameAr: card.targetNameAr, semester: card.semester, status: card.status,
      sourceCode: card.sourceCode, bestComparisonSourceCode: basis ? basis.sourceCode : null, sourceTitle: basis ? names[basis.sourceCourseId] || '' : '',
      coveragePct: basis ? basis.coveragePct : card.status === 'MISSING_INFO' ? null : 0, explanationAr: card.explanationAr, reasonCodes: card.reasonCodes,
      alternatives: card.alternatives.filter((a) => !basis || a.sourceCourseId !== basis.sourceCourseId).map((a) => ({ code: a.sourceCode, coveragePct: a.coveragePct })),
      topics: basis ? basis.matchedTopics.map(topic(true)).concat(basis.missingTopics.map(topic(false))).sort((a, b) => (WEIGHT[a.importance] ?? 1) - (WEIGHT[b.importance] ?? 1)) : []
    };
  }

  A.api = {
    register: (fields) => request('/auth/register', { body: fields }),
    login: (fields) => request('/auth/login', { body: fields }),
    getStudent: student,
    saveStudent: async (changes) => (await request('/auth/profile', { method: 'PATCH', body: changes })).student,
    async getAssessmentOptions() {
      const { source, target, sourceProgram, targetProgram } = await catalog();
      return {
        sourceUniversities: [{ id: source.id, name: source.nameEn, country: 'Türkiye', countryCode: source.countryCode, available: true }].concat(soon(SOON.source)),
        targetUniversities: [{ id: target.id, name: target.nameAr, country: 'سوريا', countryCode: target.countryCode, available: true }].concat(soon(SOON.target)),
        sourcePrograms: [{ id: sourceProgram.id, name: sourceProgram.nameEn, available: true }],
        targetPrograms: [{ id: targetProgram.id, name: targetProgram.nameAr, country: targetProgram.facultyAr, available: true }]
      };
    },
    async extractCourses(file) { const form = new FormData(); form.append('file', file); return (await request('/assessments/upload', { form })).assessment.id; },
    /** { uploaded, rows } of a draft. Typed rows include this tab's edits. No id: new manual entry. A completed assessment opens its report. */
    async getCourses(id) {
      const saved = session.get(draftKey(id));
      if (!id) return { uploaded: false, rows: saved || [] };
      const { assessment } = await request('/assessments/' + encodeURIComponent(id));
      if (assessment.status === 'COMPLETED') { location.replace('assessment-report.html?id=' + encodeURIComponent(id)); return new Promise(() => {}); }
      if (assessment.source === 'UPLOAD') {
        const checks = new Map(assessment.eligibilityPreview.map((c) => [c.rowId, c]));
        return { uploaded: true, filename: assessment.filename, rows: assessment.extractedRows.map((r) => toRecord(r, checks.get(r.rowId))) };
      }
      return { uploaded: false, rows: saved || assessment.extractedRows.map(toRow) };
    },
    saveCourses(id, rows) { session.set(draftKey(id), rows); },
    /** Confirms an uploaded transcript as a whole. The backend uses its own stored rows. */
    async confirmTranscript(id, rows) {
      await request(`/assessments/${encodeURIComponent(id)}/analyze`, { body: { rows: rows.map((r) => ({ rowId: r.id, confirmed: true })) } });
      return { reportId: id };
    },
    /** Sends typed rows. The backend decides eligibility and calculates the report. */
    async startAssessment(id, rows) {
      const pass = (r) => (r.passStatus === 'PASSED' && !A.gradeStatus(r.grade) ? { declaredPassed: true } : {});
      let target = id, confirmed;
      if (id) {
        confirmed = rows.map((r) => {
          if (!r.original) return Object.assign({ code: r.code, title: r.title, grade: r.grade, confirmed: true }, pass(r));
          const changed = Object.fromEntries(['code', 'title', 'grade'].filter((k) => r[k] !== r.original[k]).map((k) => [k, r[k]]));
          return Object.assign({ rowId: r.id, confirmed: true }, changed, pass(r));
        });
      } else {
        const { assessment } = await request('/assessments/manual', { body: { rows: rows.map((r) => ({ code: r.code, title: r.title, grade: r.grade })) } });
        target = assessment.id;
        confirmed = assessment.extractedRows.map((r, i) => Object.assign({ rowId: r.rowId, confirmed: true }, pass(rows[i])));
      }
      await request(`/assessments/${encodeURIComponent(target)}/analyze`, { body: { rows: confirmed } });
      session.drop(draftKey(id));
      return { reportId: target };
    },
    async getReports() { const [{ assessments }, c] = await Promise.all([request('/assessments'), catalog()]); return assessments.map((a) => record(a, c)); },
    async getReport(id) {
      let data;
      try { data = await Promise.all([request('/assessments/' + encodeURIComponent(id || 'none')), catalog(), student()]); } catch (e) { if (e.status === 404) return null; throw e; }
      const [{ assessment }, c, me] = data, r = assessment.report;
      if (!r) { location.replace('confirm-courses.html?id=' + encodeURIComponent(id)); return new Promise(() => {}); }
      const names = Object.fromEntries(r.confirmedCourses.map((x) => [x.courseId, x.nameEn]));
      return Object.assign(record(assessment, c), { student: me, isDemo: r.isDemoTranscript, typed: r.confirmedCourses.some((x) => x.rowSource === 'STUDENT_ENTERED'), placement: assessment.placement, results: {
        disclaimerAr: r.disclaimerAr, provisional: r.thresholdsProvisional, confirmedCount: r.confirmedCourses.length, assignedCount: r.assignedCount,
        summary: Object.assign({ total: r.targetCount }, r.statusCounts), courses: r.cards.map((card) => courseResult(card, names)),
        excluded: r.excludedRows.map((x) => ({ code: x.code, title: x.title, reasons: x.exclusionReasons.map((n) => n.messageAr) }))
      } });
    },
    getInsights: async (id) => (await request(`/assessments/${encodeURIComponent(id)}/ai-insights`)).insights,
    async signOut() { try { sessionStorage.clear(); } catch (e) { /* ignore */ } await request('/auth/logout', { method: 'POST' }); }
  };
})(window.AADEL);
