/* New assessment wizard and transcript confirmation. */
window.AADEL = window.AADEL || {};
(function (A) {
  'use strict';
  A.pages = A.pages || {};
  const MAX_MB = 5;
  const size = (b) => b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;

  A.pages['new-assessment'] = async function () {
    const { $, icon, esc } = A, o = await A.api.getAssessmentOptions();
    const first = (list) => (list.find((x) => x.available) || {}).id;
    [['source-university', 'الجامعة المصدر', o.sourceUniversities], ['source-program', 'البرنامج الدراسي', o.sourcePrograms], ['target-university', 'الجامعة المستهدفة', o.targetUniversities], ['target-program', 'البرنامج الدراسي', o.targetPrograms]]
      .forEach(([id, label, options]) => A.combobox(document.getElementById(id), { label, options, value: first(options) }));

    const info = $('#step-info'), upload = $('#step-upload'), zone = $('#dropzone'), input = $('#transcript-file'), extract = $('#extract');
    let file = null, busy = false;
    const go = (n, focus) => { info.hidden = n !== 0; upload.hidden = n !== 1; A.stepper($('#stepper'), n); if (focus) { const h = $('h2', n ? upload : info); h.focus(); scrollTo({ top: 0 }); } };
    $('#to-upload').onclick = () => { location.hash = 'upload'; };
    $('#to-info').onclick = () => { location.hash = ''; };
    addEventListener('hashchange', () => go(location.hash === '#upload' ? 1 : 0, true));

    const pick = `<label for="transcript-file" class="btn btn-secondary cursor-pointer">${icon('upload')}اختيار ملف</label>`;
    const views = {
      empty: () => `<span class="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-emerald-dark shadow-card">${icon('file-text', '!h-8 !w-8')}</span><h3 class="text-xl">ارفع كشف علاماتك الجامعي</h3><p class="mb-6 mt-1 text-ink-mid">اسحب ملف كشف العلامات هنا أو اختره من جهازك.</p>${pick}<p class="mt-4 text-sm text-ink-mid">ملف PDF واحد، حتى ${MAX_MB} ميغابايت.</p>`,
      failed: (m) => `<span class="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-danger-ink shadow-card">${icon('file-x-2', '!h-8 !w-8')}</span><h3 class="text-xl">تعذّر استخراج المقررات</h3><p class="mb-6 mt-1 text-danger-ink" role="alert">${esc(m)}</p><div class="flex flex-wrap justify-center gap-2">${pick}<a class="btn btn-primary" href="confirm-courses.html">إدخال المقررات يدوياً</a></div>`,
      invalid: (m) => `<span class="mb-5 flex h-16 w-16 items-center justify-center rounded-card bg-surface text-danger-ink shadow-card">${icon('file-x-2', '!h-8 !w-8')}</span><h3 class="text-xl">تعذّر قبول الملف</h3><p class="mb-6 mt-1 text-danger-ink" role="alert">${esc(m)}</p>${pick}`,
      loading: () => `<span class="mb-5 text-emerald-dark">${icon('loader-circle', '!h-10 !w-10 animate-spin')}</span><h3 class="text-xl">جارٍ قراءة كشف العلامات</h3><p class="en mt-1 max-w-full truncate text-ink-mid">${esc(file.name)}</p>`,
      ready: () => `<div class="card flex w-full max-w-xl flex-wrap items-center gap-4 p-4 text-right"><span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-field bg-danger-mist text-danger-ink">${icon('file-text', '!h-6 !w-6')}</span><span class="min-w-0 flex-1"><strong class="en block truncate text-right font-semibold text-navy" data-file-name>${esc(file.name)}</strong><span class="flex items-center gap-2 text-sm text-ink-mid"><span class="num" data-file-size>${size(file.size)}</span><span class="flex items-center gap-1 text-success-ink">${icon('circle-check', '!h-4 !w-4')}جاهز</span></span></span><span class="flex gap-1"><label for="transcript-file" class="btn btn-quiet cursor-pointer !px-3">${icon('refresh-cw')}استبدال</label><button type="button" class="btn btn-quiet !px-3 hover:!bg-danger-mist hover:!text-danger-ink" data-remove-file>${icon('trash-2')}إزالة</button></span></div>`
    };
    const show = (v, arg) => { zone.className = 'dropzone' + (v === 'invalid' || v === 'failed' ? ' is-invalid' : ''); $('#dropzone-body').innerHTML = views[v](arg); $('#dropzone-body').dataset.state = v; extract.disabled = v !== 'ready'; };
    const clear = () => { file = null; input.value = ''; };
    const accept = (f) => {
      if (!f || busy) return; file = null;
      if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) return show('invalid', 'هذا الملف ليس بصيغة PDF. اختر كشف العلامات بصيغة PDF.');
      if (f.size > MAX_MB * 1048576) return show('invalid', `حجم الملف أكبر من ${MAX_MB} ميغابايت. اختر نسخة أصغر.`);
      if (!f.size) return show('invalid', 'الملف فارغ. تحقق منه ثم اختره من جديد.');
      file = f; show('ready');
    };
    input.onchange = () => { accept(input.files[0]); input.value = ''; };
    zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('is-over'); };
    zone.ondragleave = () => zone.classList.remove('is-over');
    zone.ondrop = (e) => { e.preventDefault(); zone.classList.remove('is-over'); accept(e.dataTransfer.files[0]); };
    // A file dropped beside the zone must not replace the page.
    ['dragover', 'drop'].forEach((t) => addEventListener(t, (e) => e.preventDefault()));
    zone.addEventListener('click', (e) => { if (e.target.closest('[data-remove-file]') && !busy) { clear(); show('empty'); } });
    extract.onclick = async () => {
      const lock = (on) => { busy = on; $('#to-info').disabled = on; input.disabled = on; }, label = extract.innerHTML;
      lock(true); show('loading'); extract.innerHTML = icon('loader-circle', 'animate-spin') + 'جارٍ استخراج المقررات';
      try { location.href = 'confirm-courses.html?id=' + encodeURIComponent(await A.api.extractCourses(file)); }
      catch (e) { lock(false); clear(); show('failed', e.message); extract.innerHTML = label; }
    };
    show('empty'); go(location.hash === '#upload' ? 1 : 0);
  };

  const PASS = { PASSED: { label: 'ناجح', tone: 'success', icon: 'circle-check' }, FAILED: { label: 'راسب', tone: 'danger', icon: 'circle-x' }, UNKNOWN: { label: 'غير محدد', tone: 'warning', icon: 'circle-help' } };
  const needsFix = (r) => !r.code || !r.title || !r.grade || r.passStatus === 'UNKNOWN';

  A.pages['confirm-courses'] = async function () {
    const { $, icon, esc, badge } = A, id = new URLSearchParams(location.search).get('id');
    let rows, uploaded, filename, editing = null;
    try { ({ rows, uploaded, filename } = await A.api.getCourses(id)); } catch (e) {
      if (e.status !== 404) throw e;
      $('#main').innerHTML = `<div class="card">${A.emptyState('لم نجد هذا التحقق', 'قد يكون الرابط غير صحيح.', '<a class="btn btn-primary" href="new-assessment.html">تحقق جديد</a>')}</div>`; return;
    }
    A.stepper($('#stepper'), 2);
    if (uploaded) { $('#manual').remove(); $('#course-dialog').remove(); return reviewTranscript(id, rows, filename); }
    $('#manual').hidden = false;
    const dialog = $('#course-dialog'), form = $('#course-form'), start = $('#start-matching');
    const gap = '<span class="font-medium text-warning-ink">غير مكتمل</span>';
    const row = (r) => `<tr data-row-id="${esc(r.id)}" class="${needsFix(r) ? 'bg-warning-mist' : ''}">
      <td data-label="رمز المقرر">${r.code ? `<span class="en font-semibold text-navy">${esc(r.code)}</span>` : gap}</td>
      <td class="wide" data-label="اسم المقرر">${r.title ? `<span class="en">${esc(r.title)}</span>` : gap}${(r.notes || []).map((n) => `<span class="block text-sm text-warning-ink">${esc(n)}</span>`).join('')}</td>
      <td data-label="العلامة">${r.grade ? `<span class="en font-semibold">${esc(r.grade)}</span>` : gap}</td>
      <td data-label="الفصل">${r.semester === 1 ? 'الأول' : r.semester === 2 ? 'الثاني' : '—'}</td>
      <td data-label="النتيجة">${badge(PASS[r.passStatus])}</td>
      <td class="wide md:text-left"><span class="inline-flex"><button type="button" class="btn-icon" data-edit aria-label="تعديل ${esc(r.code || 'المقرر')}">${icon('pencil')}</button><button type="button" class="btn-icon is-danger" data-remove aria-label="حذف ${esc(r.code || 'المقرر')}">${icon('trash-2')}</button></span></td></tr>`;
    const render = () => {
      const bad = rows.filter(needsFix).length;
      $('#count-extracted').textContent = rows.length; $('#count-confirmed').textContent = rows.length - bad; $('#count-fix').textContent = bad;
      $('#courses').innerHTML = rows.length ? `<table class="records"><thead><tr><th scope="col">رمز المقرر</th><th scope="col">اسم المقرر</th><th scope="col">العلامة</th><th scope="col">الفصل</th><th scope="col">النتيجة</th><th scope="col"><span class="sr-only">الإجراءات</span></th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table>`
        : A.emptyState('لا توجد مقررات', 'أضف المقررات التي نجحت فيها، أو ارفع كشف العلامات لنقرأها منه.', '<a class="btn btn-secondary" href="new-assessment.html#upload">رفع كشف العلامات</a>');
      start.disabled = !rows.length || bad > 0;
      $('#blocked').textContent = bad ? 'صحّح المقررات غير المكتملة لتتمكن من المتابعة.' : '';
    };
    const save = () => { A.api.saveCourses(id, rows); render(); };
    // A known grade fixes the result; for any other grade the student states it.
    const paintPass = () => { const known = A.gradeStatus(form.elements.grade.value), f = form.elements.passStatus; f.disabled = Boolean(known); if (known) f.value = known; };
    form.elements.grade.onchange = paintPass;
    const open = (r) => {
      editing = r; $('#course-dialog-title').textContent = r ? 'تعديل المقرر' : 'إضافة مقرر';
      const v = r || { code: '', title: '', grade: '', passStatus: 'UNKNOWN' }, grades = form.elements.grade;
      if (v.grade && ![...grades.options].some((o) => o.value === v.grade)) grades.add(new Option(v.grade, v.grade));
      ['code', 'title', 'grade', 'passStatus'].forEach((k) => { form.elements[k].value = v[k]; }); A.setError(form.elements.code, ''); paintPass();
      dialog.showModal(); form.elements.code.focus();
    };
    $('#courses').onclick = (e) => {
      const tr = e.target.closest('[data-row-id]'); if (!tr) return; const i = rows.findIndex((r) => r.id === tr.dataset.rowId), r = rows[i];
      if (e.target.closest('[data-edit]')) open(r);
      if (e.target.closest('[data-remove]')) { rows.splice(i, 1); save(); A.toast(`تم حذف ${r.code || 'المقرر'}`, { label: 'تراجع', run() { rows.splice(i, 0, r); save(); } }); }
    };
    $('#add-course').onclick = () => open(null); $('#course-cancel').onclick = () => dialog.close();
    form.noValidate = true;
    form.onsubmit = (e) => {
      e.preventDefault(); const f = form.elements, code = f.code.value.trim().toUpperCase().replace(/\s+/g, '');
      const dup = code && rows.some((r) => r !== editing && r.code === code);
      if (!A.setError(f.code, dup ? 'هذا الرمز موجود في القائمة. عدّل السطر الموجود بدلاً من تكراره.' : '')) return f.code.focus();
      const v = { code, title: f.title.value.trim(), grade: f.grade.value, passStatus: f.passStatus.value };
      if (editing) Object.assign(editing, v, editing.code !== code ? { semester: null, notes: [] } : editing.title !== v.title ? { notes: [] } : {}); else rows.push(Object.assign({ id: 'row-new-' + Date.now(), semester: null }, v));
      dialog.close(); save(); A.toast(editing ? 'تم حفظ المقرر' : 'تمت إضافة المقرر');
    };
    start.onclick = () => runMatching(id, () => A.api.startAssessment(id, rows), $('#blocked'));
    render();
  };

  /** An uploaded transcript is shown as it was read. The student confirms all of it or uploads another file. */
  function reviewTranscript(id, rows, filename) {
    const { $, icon, esc, badge } = A, start = $('#confirm-transcript'), agree = $('#transcript-agree'), eligible = rows.filter((r) => r.eligible).length;
    $('#transcript').hidden = false; $('#transcript-file-name').textContent = filename;
    $('#t-extracted').textContent = rows.length; $('#t-eligible').textContent = eligible; $('#t-excluded').textContent = rows.length - eligible;
    const dash = '<span class="text-ink-soft">—</span>';
    $('#transcript-rows').innerHTML = `<table class="records"><thead><tr><th scope="col">رمز المقرر</th><th scope="col">اسم المقرر</th><th scope="col">الفصل</th><th scope="col">العلامة</th><th scope="col">الأهلية للمقارنة</th><th scope="col">ملاحظات</th></tr></thead><tbody>${rows.map((r) => `<tr data-row-id="${esc(r.id)}">
      <td data-label="رمز المقرر">${r.code ? `<span class="en font-semibold text-navy">${esc(r.code)}</span>` : dash}</td>
      <td class="wide" data-label="اسم المقرر"><span class="en">${esc(r.title || '—')}</span></td>
      <td data-label="الفصل">${r.semester === 1 ? 'الأول' : r.semester === 2 ? 'الثاني' : dash}</td>
      <td data-label="العلامة">${r.grade ? `<span class="en font-semibold">${esc(r.grade)}</span>` : dash}</td>
      <td data-label="الأهلية للمقارنة">${badge(r.eligible ? { label: 'مؤهل', tone: 'success', icon: 'circle-check' } : { label: 'لا يدخل في المقارنة', tone: 'warning', icon: 'circle-minus' })}</td>
      <td class="wide" data-label="ملاحظات">${r.notes.length ? r.notes.map((n) => `<span class="block text-sm text-warning-ink">${esc(n)}</span>`).join('') : dash}</td></tr>`).join('')}</tbody></table>`;
    const paint = () => { start.disabled = !agree.checked || !eligible; };
    if (!eligible) $('#transcript-blocked').textContent = 'لا يوجد في هذا الكشف مقرر يمكن إدخاله في المقارنة. ارفع الكشف الصحيح.';
    agree.checked = false; agree.disabled = !eligible; agree.onchange = paint; paint();
    start.onclick = () => runMatching(id, () => A.api.confirmTranscript(id, rows), $('#transcript-blocked'));
  }

  async function runMatching(id, send, message) {
      const { $, icon } = A, steps = ['التحقق من المقررات', 'مقارنة المحتوى العلمي', 'تحليل المفاهيم المشتركة', 'إعداد التقرير الأكاديمي'], box = $('#matching'), list = $('#matching-steps');
      let n = 0; box.showModal(); box.oncancel = (e) => e.preventDefault();
      const paint = () => { $('#matching-bar').value = n * 25; list.innerHTML = steps.map((s, i) => `<li class="flex items-center gap-3 ${i > n ? 'text-ink-soft' : i === n ? 'font-semibold text-navy' : 'text-emerald-dark'}">${i < n ? icon('circle-check') : i === n ? icon('loader-circle', 'animate-spin') : '<span class="mx-1.5 h-2 w-2 rounded-full bg-line"></span>'}${s}</li>`).join(''); };
      // The backend is usually faster than the eye, so each step stays visible briefly. The last one waits for the real report.
      paint(); const shown = new Promise((done) => { const t = setInterval(() => { n++; paint(); if (n >= 3) { clearInterval(t); done(); } }, 400); });
      try {
        const [{ reportId }] = await Promise.all([send(), shown]);
        n = 4; paint(); location.href = 'assessment-report.html?id=' + encodeURIComponent(reportId);
      } catch (e) {
        await shown; box.close();
        if (e.code === 'ASSESSMENT_COMPLETED') { location.href = 'assessment-report.html?id=' + encodeURIComponent(id); return; }
        message.textContent = e.message; A.toast(e.message);
      }
  }
})(window.AADEL);
