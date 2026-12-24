/* Shared components, application shell, and the login, register, dashboard and profile pages. */
window.AADEL = window.AADEL || {};
(function (A) {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, c) => `<svg class="icon ${c || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.AADEL_ICONS[n] || ''}</svg>`;
  const fmtDate = (iso) => new Intl.DateTimeFormat('ar-SY-u-nu-latn-ca-gregory', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
  // Arabic counted noun: count(3, 'مقرر', 'مقرران', 'مقررات', 'مقرراً')
  const count = (n, one, two, few, many) => n === 0 ? `لا ${few}` : n === 1 ? `${one} واحد` : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : n % 100 >= 11 ? `${n} ${many}` : `${n} ${one}`;

  // The single mapping for assessment statuses. The status always comes from the data.
  const STATUS = {
    CANDIDATE: { label: 'مرشح للمعادلة', tone: 'success', icon: 'circle-check', color: '#16A34A' },
    NEEDS_REVIEW: { label: 'يحتاج إلى مراجعة', tone: 'warning', icon: 'scan-search', color: '#D97706' },
    WEAK: { label: 'تطابق ضعيف', tone: 'danger', icon: 'circle-minus', color: '#DC2626' },
    NO_MATCH: { label: 'لا يوجد تطابق موثق', tone: 'muted', icon: 'file-x-2', color: '#94A3B8' },
    MISSING_INFO: { label: 'معلومات غير كافية', tone: 'info', icon: 'circle-help', color: '#2563EB' }
  };
  const REPORT_STATE = { COMPLETED: { label: 'مكتمل', tone: 'success', icon: 'circle-check' }, DRAFT: { label: 'بانتظار التأكيد', tone: 'warning', icon: 'pencil' } };
  // The backend decides whether a course counts; this only shows what a METU grade means. null: the student states the result.
  const gradeStatus = (g) => ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'S'].includes(g) ? 'PASSED' : ['FD', 'FF', 'NA', 'U', 'W'].includes(g) ? 'FAILED' : null;
  // Illustration for new visitors, labelled as an example.
  const EXAMPLES = [{ sourceCode: 'MATH260', coveragePct: 84.7, targetNameAr: 'جبر خطي' }, { sourceCode: 'CENG111', coveragePct: 64.6, targetNameAr: 'البرمجة 1' }, { sourceCode: 'PHYS105', coveragePct: 53.8, targetNameAr: 'الفيزياء' }];
  const badge = (s) => `<span class="badge tone-${s.tone}">${icon(s.icon)}${s.label}</span>`;
  const statusOf = (k) => STATUS[k] || STATUS.MISSING_INFO;

  const equals = (pct, tone, label, dark) => `<div class="eq ${dark ? 'on-dark' : ''}"><span></span><span class="fill-${tone}"><progress max="100" value="${Number(pct)}" aria-label="${esc(label || 'التغطية الأكاديمية')}">${pct}%</progress></span></div>`;
  const logo = (dark) => `<span class="flex items-center gap-3"><svg class="h-10 w-10 shrink-0" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="${dark ? '#fff' : '#14283F'}"/><rect x="10" y="13" width="20" height="5" rx="2.5" fill="${dark ? '#14283F' : '#fff'}"/><rect x="10" y="22" width="20" height="5" rx="2.5" fill="#059669"/></svg><span class="leading-tight"><strong class="block text-xl font-bold">عادل</strong><span class="en block text-xs font-medium opacity-70">AADEL</span></span></span>`;

  function toast(message, action) {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'fixed inset-x-4 bottom-6 z-50 flex flex-col items-center gap-2'; box.setAttribute('role', 'status'); document.body.append(box); }
    const el = document.createElement('div'); el.className = 'toast';
    el.innerHTML = `${icon('check')}<span>${esc(message)}</span>`;
    if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'mr-2 min-h-[32px] font-semibold underline underline-offset-4'; b.textContent = action.label; b.onclick = () => { action.run(); el.remove(); }; el.append(b); }
    box.replaceChildren(el); setTimeout(() => el.remove(), action ? 7000 : 3500);
  }

  function setError(input, message) {
    const box = document.getElementById(input.id + '-error');
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (box) { box.innerHTML = message ? icon('circle-alert', '!h-4 !w-4') + `<span>${esc(message)}</span>` : ''; box.hidden = !message; }
    return !message;
  }
  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  /** Searchable single select. options: [{id,name,country,countryCode,available}] */
  function combobox(root, { label, options, value, onChange }) {
    const id = root.id; let active = -1, shown = options;
    const opt = (o) => `${o.countryCode ? `<span class="country">${o.countryCode}</span>` : ''}<span class="min-w-0 flex-1"><span class="block truncate font-medium" dir="auto">${esc(o.name)}</span>${o.country ? `<span class="block text-xs leading-5 opacity-80" dir="auto">${esc(o.country)}</span>` : ''}</span>`;
    root.className = 'combo';
    root.innerHTML = `<span class="field-label" id="${id}-label">${label}</span><button type="button" class="combo-trigger" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${id}-label ${id}-value"><span id="${id}-value" class="flex min-w-0 flex-1 items-center gap-3"></span>${icon('chevron-down', 'text-ink-soft')}</button>
      <div class="combo-panel" hidden><div class="flex items-center gap-2 border-b border-line px-4 text-ink-soft">${icon('search')}<input class="h-12 w-full bg-transparent text-ink outline-none placeholder:text-ink-soft" type="text" role="combobox" aria-expanded="true" aria-controls="${id}-list" aria-label="ابحث في ${label}" placeholder="ابحث بالاسم" autocomplete="off"></div><ul id="${id}-list" role="listbox" aria-labelledby="${id}-label" class="max-h-72 overflow-auto py-1"></ul></div>`;
    const trigger = $('.combo-trigger', root), panel = $('.combo-panel', root), input = $('input', root), list = $('ul', root);
    const paintValue = () => { const o = options.find((x) => x.id === value); $(`#${id}-value`).innerHTML = o ? opt(o) : '<span class="text-ink-soft">اختر من القائمة</span>'; };
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      shown = options.filter((o) => (o.name + ' ' + (o.country || '')).toLowerCase().includes(q));
      list.innerHTML = shown.map((o, i) => `<li id="${id}-opt-${i}" class="combo-option ${i === active ? 'is-active' : ''}" role="option" data-id="${o.id}" aria-selected="${o.id === value}" aria-disabled="${!o.available}">${opt(o)}${o.available ? (o.id === value ? icon('check') : '') : '<span class="badge tone-muted">قريباً</span>'}</li>`).join('') || '<li class="px-4 py-4 text-ink-soft">لا توجد نتيجة بهذا الاسم.</li>';
      active >= 0 && shown[active] ? input.setAttribute('aria-activedescendant', `${id}-opt-${active}`) : input.removeAttribute('aria-activedescendant');
    };
    const close = (focus) => { panel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); if (focus) trigger.focus(); };
    const choose = (o) => { if (!o || !o.available) return; value = o.id; paintValue(); close(true); onChange && onChange(value); };
    const open = () => { panel.hidden = false; trigger.setAttribute('aria-expanded', 'true'); input.value = ''; active = options.findIndex((o) => o.id === value); paint(); input.focus(); };
    trigger.onclick = () => (panel.hidden ? open() : close());
    input.oninput = () => { active = -1; paint(); };
    root.onkeydown = (e) => {
      if (panel.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(shown[active]); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); const d = e.key === 'ArrowDown' ? 1 : -1; let i = active;
        for (let n = 0; n < shown.length; n++) { i = (i + d + shown.length) % shown.length; if (shown[i].available) break; }
        active = i; paint();
      }
    };
    list.onclick = (e) => { const li = e.target.closest('[data-id]'); if (li) choose(options.find((o) => o.id === li.dataset.id)); };
    document.addEventListener('click', (e) => { if (!root.contains(e.target)) close(); });
    paintValue();
    return { get value() { return value; } };
  }

  const STEPS = ['المعلومات الأكاديمية', 'رفع كشف العلامات', 'تأكيد المقررات', 'التقرير الأكاديمي'];
  function stepper(el, current) {
    el.innerHTML = `<ol class="stepper" aria-label="خطوات التحقق">${STEPS.map((s, i) => `<li class="step ${i < current ? 'is-done' : i === current ? 'is-current' : ''}" ${i === current ? 'aria-current="step"' : ''}><span class="flex items-center gap-2"><span class="num">${i < current ? icon('check', '!h-4 !w-4') : i + 1}</span><span class="${i === current ? '' : 'hidden sm:inline'}">${s}</span></span></li>`).join('')}</ol>`;
  }

  /** Report rows shared by the dashboard and the history page. */
  function reportsTable(rows) {
    return `<table class="records"><thead><tr><th scope="col">الرقم المرجعي</th><th scope="col">الجامعة المصدر</th><th scope="col">الجامعة المستهدفة</th><th scope="col">تاريخ الإنشاء</th><th scope="col">الحالة</th><th scope="col"><span class="sr-only">الإجراء</span></th></tr></thead><tbody>${rows.map((r) => `<tr data-report-id="${esc(r.id)}">
      <td data-label="الرقم المرجعي"><span class="en num font-semibold text-navy">${esc(r.reference)}</span></td>
      <td data-label="الجامعة المصدر"><span class="en" title="${esc(r.sourceUniversity)}">${esc(r.sourceShort)}</span></td>
      <td data-label="الجامعة المستهدفة">${esc(r.targetUniversity)}</td>
      <td data-label="تاريخ الإنشاء">${fmtDate(r.createdAt)}</td>
      <td data-label="الحالة">${badge(REPORT_STATE[r.state])}</td>
      <td class="wide md:text-left"><a class="btn btn-secondary w-full md:w-auto" href="${r.state === 'DRAFT' ? 'confirm-courses' : 'assessment-report'}.html?id=${encodeURIComponent(r.id)}">${r.state === 'DRAFT' ? 'متابعة التأكيد' : 'عرض التقرير'}</a></td></tr>`).join('')}</tbody></table>`;
  }
  const emptyState = (title, text, action) => `<div class="flex flex-col items-center px-6 py-14 text-center"><span class="mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-navy-mist text-navy">${icon('file-search', '!h-7 !w-7')}</span><h3 class="text-lg">${title}</h3><p class="mb-5 mt-1 max-w-md text-ink-mid">${text}</p>${action || ''}</div>`;
  const failure = (e) => emptyState('تعذّر تحميل البيانات', esc(e.message), '<button type="button" class="btn btn-primary" onclick="location.reload()">إعادة المحاولة</button>');

  Object.assign(A, { $, $$, esc, icon, fmtDate, count, STATUS, statusOf, badge, equals, logo, toast, setError, isEmail, combobox, stepper, reportsTable, emptyState, failure, gradeStatus });

  /* ---------- Shell ---------- */
  const NAV = [['dashboard', 'dashboard.html', 'layout-dashboard', 'الرئيسية'], ['assessment', 'new-assessment.html', 'file-plus-2', 'تحقق جديد'], ['reports', 'reports.html', 'files', 'تقاريري'], ['profile', 'profile.html', 'user-round', 'الملف الشخصي']];
  const initials = (n) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('\u200c ');
  async function shell() {
    const aside = $('[data-shell="sidebar"]'); if (!aside) return;
    const s = await A.api.getStudent(), now = document.body.dataset.nav;
    aside.innerHTML = `<div class="mb-8 flex items-center justify-between text-navy"><a href="dashboard.html" aria-label="عادل، الرئيسية">${logo()}</a><button type="button" class="btn-icon lg:hidden" data-nav-close aria-label="إغلاق القائمة">${icon('x')}</button></div>
      <nav aria-label="القائمة الرئيسية"><ul class="space-y-1">${NAV.map(([k, h, i, l]) => `<li><a class="nav-link" href="${h}" ${k === now ? 'aria-current="page"' : ''}>${icon(i)}${l}</a></li>`).join('')}</ul></nav>
      <div class="mt-auto border-t border-line pt-4"><div class="mb-2 flex items-center gap-3 px-2"><span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white" aria-hidden="true" data-student-initials>${esc(initials(s.fullName))}</span><span class="min-w-0"><strong class="block truncate font-semibold text-navy" data-student-name>${esc(s.fullName)}</strong><span class="en block truncate text-right text-xs text-ink-soft" data-student-email>${esc(s.email)}</span></span></div>
      <button type="button" class="nav-link w-full" data-sign-out>${icon('log-out')}تسجيل الخروج</button></div>`;
    $('[data-shell="topbar"]').innerHTML = `<div class="flex h-16 items-center justify-between border-b border-line bg-surface px-4 text-navy"><a href="dashboard.html" aria-label="عادل، الرئيسية">${logo()}</a><button type="button" class="btn-icon" data-nav-open aria-label="فتح القائمة" aria-expanded="false">${icon('menu')}</button></div>`;
    const scrim = document.createElement('div'); scrim.className = 'nav-scrim'; document.body.append(scrim);
    const opener = $('[data-nav-open]');
    const toggle = (on) => { document.body.classList.toggle('nav-open', on); opener.setAttribute('aria-expanded', String(on)); if (on) $('[data-nav-close]').focus(); else opener.focus(); };
    opener.onclick = () => toggle(true); $('[data-nav-close]').onclick = scrim.onclick = () => toggle(false);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) toggle(false); });
    $('[data-sign-out]').onclick = async () => { try { await A.api.signOut(); location.href = 'login.html'; } catch (e) { toast(e.message); } };
  }

  /* ---------- Login and registration ---------- */
  function authVisual() {
    const el = $('[data-auth-visual]'); if (!el) return;
    const pick = EXAMPLES;
    el.innerHTML = `<div>${logo(true)}</div><div class="my-auto w-full max-w-lg py-12"><p class="mb-10 text-[34px] font-semibold leading-[1.5]">مستقبلك الأكاديمي، بوضوح وعدالة.</p>
      <div class="space-y-6" role="img" aria-label="أمثلة على مقارنة مقررات جامعية مع مقررات جامعة دمشق">${pick.map((c) => `<div class="grid grid-cols-[88px_1fr_88px] items-center gap-5"><span class="en text-right font-semibold">${esc(c.sourceCode)}</span>${equals(c.coveragePct, 'success', c.targetNameAr, true)}<span class="font-semibold">${esc(c.targetNameAr)}</span></div>`).join('')}</div>
      <p class="mt-10 max-w-md text-white/75">مثال توضيحي: الشريط العلوي هو ما يتطلبه المقرر، والسفلي هو ما توثّقه دراستك السابقة.</p></div>`;
  }
  function passwordToggles() {
    $$('[data-toggle-password]').forEach((b) => {
      const input = document.getElementById(b.dataset.togglePassword);
      const paint = () => { const on = input.type === 'text'; b.innerHTML = icon(on ? 'eye-off' : 'eye'); b.setAttribute('aria-label', on ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'); };
      b.onclick = () => { input.type = input.type === 'password' ? 'text' : 'password'; paint(); }; paint();
    });
  }
  function authForm(form, rules, send) {
    form.noValidate = true;
    const check = (id) => setError(form.elements[id], rules[id](form.elements[id].value, form));
    Object.keys(rules).forEach((id) => { form.elements[id].addEventListener('input', () => { if (form.elements[id].getAttribute('aria-invalid') === 'true') check(id); }); });
    form.onsubmit = async (e) => {
      e.preventDefault();
      const bad = Object.keys(rules).filter((id) => !check(id));
      if (bad.length) return form.elements[bad[0]].focus();
      const b = $('[type="submit"]', form), label = b.innerHTML; b.disabled = true; b.innerHTML = icon('loader-circle', 'animate-spin') + b.dataset.busy;
      try { await send(form.elements); location.href = 'dashboard.html'; } catch (error) {
        b.disabled = false; b.innerHTML = label;
        const field = form.elements[error.code === 'EMAIL_TAKEN' ? 'email' : 'password'];
        setError(field, error.message); field.focus();
      }
    };
  }
  const emailRule = (v) => !v.trim() ? 'أدخل بريدك الإلكتروني.' : isEmail(v.trim()) ? '' : 'اكتب البريد بصيغة صحيحة، مثل name@example.com.';

  /* ---------- Dashboard ---------- */
  async function dashboard() {
    $('[data-first-name]').textContent = (await A.api.getStudent()).fullName.split(' ')[0];
    const hero = (pick, note) => { $('[data-hero-visual]').innerHTML = `<p class="text-sm text-white/75">${note}</p>` + pick.map((c) => `<div class="grid grid-cols-[76px_1fr_76px] items-center gap-4"><span class="en text-right text-sm font-semibold">${esc(c.sourceCode)}</span>${equals(c.coveragePct, 'success', c.targetNameAr, true)}<span class="text-sm font-semibold">${esc(c.targetNameAr)}</span></div>`).join(''); };
    hero(EXAMPLES, 'مثال توضيحي');
    let rows; try { rows = await A.api.getReports(); } catch (e) { $('[data-recent]').innerHTML = failure(e); return; }
    const latest = rows.find((r) => r.state === 'COMPLETED' && r.assignedCount > 0);
    if (latest) A.api.getReport(latest.id).then((rep) => hero(rep.results.courses.filter((c) => c.sourceCode).sort((a, b) => b.coveragePct - a.coveragePct).slice(0, 3), 'من أحدث تقاريرك')).catch(() => {});
    rows = rows.slice(0, 5);
    $('[data-recent]').innerHTML = rows.length ? reportsTable(rows) : emptyState('لم تنشئ أي تقرير بعد', 'ابدأ تحققاً جديداً وارفع كشف علاماتك ليظهر تقريرك الأول هنا.', '<a class="btn btn-primary" href="new-assessment.html">ابدأ التحقق الآن</a>');
  }

  /* ---------- Profile ---------- */
  async function profile() {
    const form = $('#profile-form'), edit = $('#profile-edit'), actions = $('#profile-actions'); let saved = await A.api.getStudent();
    const fields = ['fullName', 'email'], pass = form.elements.currentPassword, passBox = $('#password-box');
    const fill = () => { fields.forEach((f) => { form.elements[f].value = saved[f] || ''; setError(form.elements[f], ''); }); pass.value = ''; setError(pass, ''); passBox.hidden = true; $('[data-profile-initials]').textContent = initials(saved.fullName); $('[data-profile-name]').textContent = saved.fullName; };
    const mode = (on) => { fields.forEach((f) => { form.elements[f].disabled = !on; }); edit.hidden = on; actions.hidden = !on; if (on) form.elements.fullName.focus(); };
    const rules = { fullName: (v) => v.trim().length < 3 ? 'أدخل اسمك الكامل.' : '', email: emailRule };
    const newEmail = () => form.elements.email.value.trim().toLowerCase() !== saved.email;
    form.elements.email.oninput = () => { passBox.hidden = !newEmail(); }; // Changing the email needs the current password.
    form.noValidate = true; edit.onclick = () => mode(true); $('#profile-cancel').onclick = () => { fill(); mode(false); edit.focus(); };
    form.onsubmit = async (e) => {
      e.preventDefault(); const bad = fields.filter((f) => !setError(form.elements[f], rules[f](form.elements[f].value))); if (bad.length) return form.elements[bad[0]].focus();
      if (newEmail() && !setError(pass, pass.value ? '' : 'أدخل كلمة المرور الحالية لتغيير البريد.')) return pass.focus();
      const changes = { fullName: form.elements.fullName.value.trim() };
      if (newEmail()) Object.assign(changes, { email: form.elements.email.value.trim(), currentPassword: pass.value });
      try { saved = await A.api.saveStudent(changes); } catch (error) {
        const field = error.code === 'PASSWORD_CONFIRMATION_REQUIRED' ? pass : error.code === 'EMAIL_TAKEN' ? form.elements.email : null;
        return field ? (setError(field, error.message), field.focus()) : toast(error.message);
      }
      fill(); mode(false); edit.focus();
      $('[data-student-name]').textContent = saved.fullName; $('[data-student-email]').textContent = saved.email; $('[data-student-initials]').textContent = initials(saved.fullName);
      toast('تم حفظ التعديلات');
    };
    fill(); mode(false);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    $$('[data-icon]').forEach((el) => { el.outerHTML = icon(el.dataset.icon, el.className); });
    $$('[data-logo]').forEach((el) => { el.innerHTML = logo(); });
    authVisual(); passwordToggles();
    try { await shell(); } catch (e) { const main = $('#main'); if (main) main.innerHTML = `<div class="card">${failure(e)}</div>`; return; }
    const login = $('#login-form'), reg = $('#register-form');
    if (login) authForm(login, { email: emailRule, password: (v) => v ? '' : 'أدخل كلمة المرور.' }, (f) => A.api.login({ email: f.email.value.trim(), password: f.password.value }));
    if (reg) authForm(reg, {
      fullName: (v) => v.trim().length < 3 ? 'أدخل اسمك الكامل.' : '', email: emailRule,
      password: (v) => v.length < 8 ? 'استخدم 8 أحرف على الأقل.' : new TextEncoder().encode(v).length > 72 ? 'كلمة المرور طويلة جداً.' : '',
      confirmPassword: (v, f) => !v ? 'أعد كتابة كلمة المرور.' : v === f.elements.password.value ? '' : 'كلمتا المرور غير متطابقتين.'
    }, (f) => A.api.register({ fullName: f.fullName.value.trim(), email: f.email.value.trim(), password: f.password.value }));
    const page = document.body.dataset.page;
    try {
      if (page === 'dashboard') await dashboard();
      if (page === 'profile') await profile();
      if (A.pages && A.pages[page]) await A.pages[page]();
    } catch (e) { console.error(e); $('#main').innerHTML = `<div class="card">${failure(e.code ? e : { message: 'حدث خطأ غير متوقع.' })}</div>`; }
    document.body.dataset.ready = 'true';
  });
})(window.AADEL);
