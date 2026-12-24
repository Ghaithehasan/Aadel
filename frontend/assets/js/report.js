/* Assessment report, comparison drawer and reports history. */
window.AADEL = window.AADEL || {};
(function (A) {
  'use strict';
  A.pages = A.pages || {};
  const ORDER = ['CANDIDATE', 'NEEDS_REVIEW', 'WEAK', 'NO_MATCH', 'MISSING_INFO'];
  const IMPORTANCE = { CORE: 'أساسي', SUPPORTING: 'داعم', INTRODUCTORY: 'تمهيدي' };
  const concepts = (n) => A.count(n, 'مفهوم', 'مفهومان', 'مفاهيم', 'مفهوماً');
  const REASONS = {
    PARTIAL_COVERAGE: 'التغطية الموثقة جزئية ولا تبلغ حد الترشيح.', SUFFICIENT_COVERAGE: 'نسبة التغطية الموثقة كافية.', LOW_COVERAGE: 'التغطية الموثقة دون حد الاقتراح، لذلك لم يُقترح مقرر مقابل.',
    MISSING_CORE: 'توجد مفاهيم أساسية لم يوثَّق ما يقابلها.', EXCLUDED_CORE_EVIDENCE: 'مفهوم أساسي لم يدخل في الحساب لأن دليله يحتاج إلى تدقيق.', INSUFFICIENT_EVIDENCE: 'الأدلة المعتمدة لهذا المقرر قليلة.',
    MATERIAL_CONFLICT: 'في محتوى المقرر المستهدف تعارض يحتاج إلى تدقيق.', AMBIGUOUS_ASSIGNMENT: 'توجد خيارات متقاربة تحتاج إلى اختيار بشري.', NO_DOCUMENTED_OVERLAP: 'لا يوجد مفهوم مشترك في الأدلة المعتمدة.'
  };
  const pct = (v) => v == null ? '<span class="num">—</span>' : `<span class="num">${Number(v) === 0 ? '0' : Number(v).toFixed(1)}%</span>`;

  function donut(summary) {
    const r = 54, c = 2 * Math.PI * r, parts = ORDER.filter((k) => summary[k] > 0); let at = 0;
    const arcs = parts.map((k) => { const len = summary[k] / summary.total * c, gap = parts.length > 1 ? 4 : 0; const s = `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${A.STATUS[k].color}" stroke-width="16" stroke-dasharray="${Math.max(0, len - gap)} ${c}" stroke-dashoffset="${-at}"/>`; at += len; return s; }).join('');
    return `<svg viewBox="0 0 140 140" class="h-44 w-44" role="img" aria-label="${parts.map((k) => `${A.STATUS[k].label}: ${summary[k]}`).join('، ')}"><g transform="matrix(0 -1 -1 0 140 140)">${arcs}</g><text x="70" y="74" text-anchor="middle" class="fill-navy font-latin text-[30px] font-bold">${summary.total}</text><text x="70" y="93" text-anchor="middle" class="fill-ink-mid text-[12px]">مقرراً</text></svg>`;
  }

  /** The suggested year comes from the backend. Nothing is shown when it has no suggestion. */
  const placementCard = (p) => !p ? '' : `<section class="card mt-6 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:p-8 print:mt-3 print:p-4" aria-labelledby="placement-title" data-placement="${Number(p.year)}">
    <span class="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-emerald-mist text-emerald-dark">${A.icon('graduation-cap', '!h-8 !w-8')}</span>
    <div class="shrink-0"><h2 id="placement-title" class="text-sm font-medium text-ink-mid">السنة الدراسية المقترحة</h2><p class="text-[28px] font-bold leading-[1.4] text-navy">${A.esc(p.nameAr)}</p><span class="badge tone-warning mt-1">${A.icon('info')}تقدير مبدئي</span></div>
    <p class="leading-8 text-ink-mid sm:border-r sm:border-line sm:pr-6">${A.esc(p.noteAr)}</p></section>`;

  const sourceLine = (c) => c.sourceCode ? `المقرر المقابل <span class="en font-semibold text-navy">${A.esc(c.sourceCode)}</span>`
    : c.bestComparisonSourceCode ? `أقرب مقارنة <span class="en font-semibold text-navy">${A.esc(c.bestComparisonSourceCode)}</span>` : 'لا يوجد مقرر مقابل';

  function courseCard(c) {
    const s = A.statusOf(c.status);
    return `<article class="card flex flex-col p-5" data-course-id="${A.esc(c.targetCourseId)}" data-status="${c.status}">
      <div class="mb-4 flex items-start justify-between gap-3"><div><h4 class="text-lg font-semibold leading-7 text-navy">${A.esc(c.targetNameAr)}</h4><p class="text-sm text-ink-mid">${sourceLine(c)}</p></div><strong class="text-2xl font-bold text-navy">${pct(c.coveragePct)}</strong></div>
      ${A.equals(c.coveragePct, s.tone, `التغطية الأكاديمية لمقرر ${c.targetNameAr}`)}
      <div class="mt-5 flex flex-wrap items-center justify-between gap-2">${A.badge(s)}<button type="button" class="btn btn-quiet no-print !px-3 text-emerald-dark" data-open-details aria-label="عرض تفاصيل ${A.esc(c.targetNameAr)}">عرض التفاصيل${A.icon('arrow-left', '!h-4 !w-4')}</button></div></article>`;
  }

  function evidence(list) {
    const { esc } = A; if (!list || !list.length) return '<p class="text-sm text-ink-mid">لا يوجد مرجع متاح لهذا المفهوم.</p>';
    return `<ul class="space-y-3">${list.map((e) => `<li class="text-sm"><span class="mb-0.5 block text-ink-mid">${e.side === 'source' ? 'الجامعة المصدر' : 'جامعة دمشق'}</span><span class="block text-right font-medium" dir="auto">${esc(e.label)}</span><span class="block text-right text-ink-mid" dir="auto">${esc(e.locator)}</span>${e.pages ? `<span class="block text-ink-mid">الصفحات <span class="num">${e.pages.join(', ')}</span></span>` : ''}${e.url ? `<a class="mt-1 inline-flex min-h-[32px] items-center gap-1 font-medium text-emerald-dark underline underline-offset-4" href="${esc(e.url)}" target="_blank" rel="noopener">فتح المصدر${A.icon('external-link', '!h-4 !w-4')}</a>` : e.side === 'target' ? '<span class="block text-ink-mid">لا يوجد رابط عام لهذا الملف.</span>' : ''}</li>`).join('')}</ul>`;
  }
  const topicItem = (t) => `<li><details class="group border-b border-line"><summary class="flex min-h-[48px] cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden"><span class="${t.covered ? 'text-emerald-dark' : 'text-warning-ink'}">${A.icon(t.covered ? 'check' : 'minus')}</span><span class="flex-1 font-medium">${A.esc(t.nameAr)}</span><span class="text-sm text-ink-mid">${IMPORTANCE[t.importance] || ''}</span>${A.icon('chevron-down', '!h-4 !w-4 text-ink-soft transition-transform group-open:rotate-180')}</summary><div class="pb-4 pr-8">${evidence(t.evidence)}</div></details></li>`;

  function drawerBody(c) {
    const { esc, icon } = A, s = A.statusOf(c.status), code = c.sourceCode || c.bestComparisonSourceCode;
    const shared = c.topics.filter((t) => t.covered), gaps = c.topics.filter((t) => !t.covered && t.importance === 'CORE'), other = c.topics.filter((t) => !t.covered && t.importance !== 'CORE');
    const section = (title, n, items, open, empty) => `<details class="mt-6" ${open ? 'open' : ''}><summary class="flex min-h-[44px] cursor-pointer items-center justify-between font-semibold text-navy"><span>${title}</span><span class="num font-medium text-ink-mid">${n}</span></summary>${n ? `<ul class="border-t border-line">${items.map(topicItem).join('')}</ul>` : `<p class="text-ink-mid">${empty}</p>`}</details>`;
    return `<div class="hero !rounded-none px-6 pb-7 pt-5"><div class="mb-5 flex items-center justify-between"><h2 id="drawer-title" class="text-lg">تفاصيل المقارنة</h2><button type="button" class="btn-icon !text-white hover:!bg-white/10" data-close-drawer aria-label="إغلاق التفاصيل">${icon('x')}</button></div>
      <div class="grid grid-cols-[1fr_88px_1fr] items-center gap-4"><div>${code ? `<p class="text-sm text-white/75">${c.sourceCode ? 'المقرر المقابل' : 'أقرب مقارنة فقط'}</p><p class="en text-right text-xl font-bold">${esc(code)}</p><p class="en text-right text-sm leading-5 text-white/80">${esc(c.sourceTitle || '')}</p>` : '<p class="text-white/80">لا يوجد مقرر مقابل موثق</p>'}</div>${A.equals(c.coveragePct, 'success', 'التغطية الأكاديمية', true)}<div class="text-left"><p class="text-sm text-white/75">جامعة دمشق</p><p class="text-xl font-bold leading-7">${esc(c.targetNameAr)}</p></div></div></div>
      <div class="px-6 pb-10 pt-6"><div class="flex flex-wrap items-center justify-between gap-3"><div><span class="block text-sm text-ink-mid">التغطية الأكاديمية</span><strong class="text-4xl font-bold text-navy">${pct(c.coveragePct)}</strong></div>${A.badge(s)}</div>
      ${c.topics.length ? `<div class="mt-5 flex gap-1" role="img" aria-label="${shared.length} من أصل ${c.topics.length} من مفاهيم المقرر موثقة">${c.topics.map((t) => `<span class="concept min-w-0 ${t.importance === 'CORE' ? 'flex-[3]' : t.importance === 'SUPPORTING' ? 'flex-[2]' : 'flex-1'} ${t.covered ? 'bg-emerald' : 'border-2 border-warning bg-warning-mist'}"></span>`).join('')}</div>
      <p class="mt-2 text-sm text-ink-mid">كل خانة مفهوم مطلوب، وعرضها حسب أهميته. الموثّق ${concepts(shared.length)} من أصل <span class="num">${c.topics.length}</span>.</p>` : ''}
      <p class="mt-5 rounded-card bg-canvas p-4 leading-8">${esc(c.explanationAr || 'لا يتوفر شرح لهذه المقارنة.')}</p>
      <section class="mt-6"><h3 class="mb-3 flex items-center gap-2">${icon('info', 'text-navy')}أسباب هذه النتيجة</h3><ul class="space-y-1 text-ink-mid">${c.reasonCodes.filter((k) => REASONS[k]).map((k) => `<li>${REASONS[k]}</li>`).join('')}</ul>${c.alternatives.length ? `<p class="mt-3 text-sm text-ink-mid">مقارنات أخرى: ${c.alternatives.map((a) => `<span class="en font-semibold text-navy">${esc(a.code)}</span> ${pct(a.coveragePct)}`).join('، ')}</p>` : ''}</section>
      ${c.topics.length ? `<section class="mt-6"><h3 class="mb-3 flex items-center gap-2">${icon('triangle-alert', 'text-warning')}الفجوات الأساسية</h3>${gaps.length ? `<ul class="flex flex-wrap gap-2" data-core-gaps>${gaps.map((t) => `<li class="rounded-field bg-warning-mist px-3 py-1.5 font-medium text-warning-ink">${esc(t.nameAr)}</li>`).join('')}</ul>` : '<p class="text-ink-mid">لا توجد فجوات أساسية موثقة.</p>'}</section>` : ''}
      ${section('المفاهيم المشتركة', shared.length, shared, shared.length > 0, 'لا توجد مفاهيم مشتركة موثقة.')}
      ${section('مفاهيم أساسية غير موثقة', gaps.length, gaps, false, 'لا يوجد.')}
      ${section('مفاهيم أخرى غير موثقة', other.length, other, false, 'لا يوجد.')}</div>`;
  }

  A.pages.report = async function () {
    const { $, $$, icon, esc } = A, id = new URLSearchParams(location.search).get('id'), rep = await A.api.getReport(id), root = $('#report');
    if (!rep) { root.innerHTML = `<h1 class="sr-only">تقرير المعادلة الأكاديمية</h1><div class="card">${A.emptyState('لم نجد هذا التقرير', 'قد يكون الرابط غير صحيح. افتح التقرير من صفحة تقاريري.', '<a class="btn btn-primary" href="reports.html">تقاريري</a>')}</div>`; return; }
    const { summary, courses, excluded } = rep.results;
    const facts = [['الطالب', esc(rep.student.fullName)], ['الرقم المرجعي', `<span class="en num">${esc(rep.reference)}</span>`], ['تاريخ التقرير', A.fmtDate(rep.createdAt)], ['المقررات المؤكدة', `<span class="num">${rep.results.confirmedCount}</span>`]];
    root.innerHTML = `
      <section class="hero p-6 sm:p-8 print:p-5"><div class="flex flex-wrap items-start justify-between gap-5"><div><h1 class="text-[28px] leading-[1.4] sm:text-[34px]">تقرير المعادلة الأكاديمية</h1><p class="mt-3 inline-flex items-center gap-2 rounded-full bg-warning-mist px-4 py-1.5 text-sm font-semibold text-warning-ink">${icon('info', '!h-4 !w-4')}تقرير مبدئي غير رسمي${rep.isDemo ? '، من كشف تجريبي' : ''}</p>${rep.typed ? `<p class="mt-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold sm:mr-2">${icon('pencil', '!h-4 !w-4')}بيانات أدخلها الطالب، غير موثقة بكشف</p>` : ''}</div>
        <div class="no-print flex flex-wrap gap-2"><button type="button" class="btn border border-white/30 text-white hover:bg-white/10" data-print>${icon('printer')}طباعة التقرير</button><a class="btn btn-light" href="new-assessment.html">${icon('file-plus-2')}تحقق جديد</a></div></div>
        <div class="my-8 print:my-4 grid items-center gap-6 md:grid-cols-[1fr_minmax(160px,280px)_1fr]" data-journey><div class="flex items-center gap-4"><span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-card bg-white/10">${icon('globe', '!h-7 !w-7')}</span><div><p class="text-sm text-white/75">من</p><p class="en text-right text-xl font-bold">${esc(rep.sourceShort)}</p><p class="en text-right text-white/80">${esc(rep.sourceProgram)}</p></div></div>
          <div class="flex items-center gap-3" aria-hidden="true"><span class="h-3 w-3 shrink-0 rounded-full border-2 border-white"></span><span class="flex-1 border-t-2 border-dashed border-white/60"></span>${icon('arrow-left', '!h-7 !w-7')}</div>
          <div class="flex items-center gap-4 md:flex-row-reverse"><span class="flex h-14 w-14 shrink-0 items-center justify-center rounded-card bg-emerald-dark">${icon('building-2', '!h-7 !w-7')}</span><div class="md:text-left"><p class="text-sm text-white/75">إلى</p><p class="text-xl font-bold">${esc(rep.targetUniversity)}</p><p class="text-white/80">${esc(rep.targetProgram)}</p></div></div></div>
        <dl class="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/15 pt-6 lg:grid-cols-4">${facts.map(([k, v]) => `<div><dt class="text-sm text-white/75">${k}</dt><dd class="font-semibold">${v}</dd></div>`).join('')}</dl></section>
      ${placementCard(rep.placement)}
      <section class="card mt-6 grid items-center gap-8 p-6 sm:p-8 print:mt-3 print:p-4 md:grid-cols-[auto_1fr]" aria-labelledby="summary-title"><div class="flex justify-center">${donut(summary)}</div><div><h2 id="summary-title" class="mb-1 text-xl">ملخص النتائج</h2><p class="mb-4 text-ink-mid">وجدنا مقابلاً مقترحاً لـ <strong class="num text-navy" data-assigned>${rep.results.assignedCount}</strong> من أصل <span class="num">${summary.total}</span> مقرراً في ${esc(rep.targetUniversity)}.</p><ul class="grid gap-3 sm:grid-cols-2">
        <li class="flex items-center justify-between rounded-field bg-navy px-4 py-3 text-white"><span class="font-medium">إجمالي المقررات</span><strong class="num text-2xl" data-summary="total">${summary.total}</strong></li>
        ${ORDER.map((k) => { const s = A.STATUS[k], label = k === 'CANDIDATE' ? 'مرشحة للمعادلة' : k === 'NEEDS_REVIEW' ? 'تحتاج إلى مراجعة' : s.label; return `<li class="flex items-center justify-between rounded-field px-4 py-3 tone-${s.tone}"><span class="flex items-center gap-2 font-medium">${icon(s.icon)}${label}</span><strong class="num text-2xl" data-summary="${k}">${summary[k]}</strong></li>`; }).join('')}</ul></div></section>
      <section class="mt-10 print:mt-0 print:break-before-page" aria-labelledby="results-title"><div class="mb-5 flex flex-wrap items-end justify-between gap-4"><h2 id="results-title" class="text-2xl">نتائج المقررات</h2><div class="flex items-center gap-3 text-sm text-ink-mid"><div class="w-12" aria-hidden="true">${A.equals(65, 'warning')}</div>الأعلى هو المطلوب، والأسفل هو الموثّق من دراستك</div></div>
        <div class="no-print mb-6 flex flex-wrap gap-2" role="group" aria-label="تصفية حسب الحالة"><button type="button" class="chip" data-filter="ALL" aria-pressed="true">الكل <span class="num">${summary.total}</span></button>${ORDER.filter((k) => summary[k]).map((k) => `<button type="button" class="chip" data-filter="${k}" aria-pressed="false">${A.STATUS[k].label} <span class="num">${summary[k]}</span></button>`).join('')}</div>
        ${[1, 2].map((n) => `<section class="mb-8" data-semester="${n}"><h3 class="mb-4 text-lg">الفصل ${n === 1 ? 'الأول' : 'الثاني'}</h3><div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">${courses.filter((c) => c.semester === n).map(courseCard).join('')}</div></section>`).join('')}</section>
      ${excluded.length ? `<section class="card mb-8 p-6" aria-labelledby="excluded-title"><h2 id="excluded-title" class="mb-3 text-xl">مقررات لم تدخل في المقارنة</h2><ul class="space-y-3">${excluded.map((x) => `<li><strong class="en font-semibold text-navy">${esc(x.code || '—')}</strong> <span class="en">${esc(x.title || '')}</span><span class="block text-sm text-ink-mid">${x.reasons.map(esc).join(' ')}</span></li>`).join('')}</ul></section>` : ''}
      <section class="card mb-8 p-6 sm:p-8" id="insights" aria-labelledby="insights-title" aria-live="polite"></section>
      <aside class="flex gap-4 rounded-card border border-line bg-surface p-5" aria-label="تنبيه أكاديمي"><span class="text-navy">${icon('info')}</span><div><p class="font-medium leading-8">${esc(rep.results.disclaimerAr)}</p>${rep.results.provisional ? '<p class="text-sm text-ink-mid">حدود تصنيف النتائج مبدئية، وقد تتغير بعد مراجعة الكلية.</p>' : ''}</div></aside>`;

    const drawer = $('#comparison-drawer');
    $('[data-print]').onclick = () => window.print();
    root.addEventListener('click', (e) => {
      const card = e.target.closest('[data-open-details]') && e.target.closest('[data-course-id]');
      if (card) { $('#drawer-body').innerHTML = drawerBody(courses.find((c) => c.targetCourseId === card.dataset.courseId)); drawer.showModal(); $('#drawer-body').scrollTop = 0; document.documentElement.classList.add('overflow-hidden'); }
      const f = e.target.closest('[data-filter]');
      if (f) {
        $$('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === f)));
        $$('[data-status]', root).forEach((el) => { el.hidden = f.dataset.filter !== 'ALL' && el.dataset.status !== f.dataset.filter; });
        $$('[data-semester]', root).forEach((sec) => { sec.hidden = !$$('[data-status]', sec).some((el) => !el.hidden); });
      }
    });
    drawer.addEventListener('click', (e) => { if (e.target === drawer || e.target.closest('[data-close-drawer]')) drawer.close(); });
    drawer.addEventListener('close', () => document.documentElement.classList.remove('overflow-hidden'));
    insights($('#insights'), id); // Not awaited: the report never waits for the AI.
  };

  /** Optional texts. They load on their own, and are asked for again while the AI is still working. */
  async function insights(box, id) {
    const { esc, icon } = A, head = (extra) => `<div class="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="insights-title" class="text-xl">التحليل الذكي والتوصيات الأكاديمية</h2>${extra || ''}</div>`;
    const wait = (text) => `<p class="flex items-center gap-3 text-ink-mid" role="status">${icon('loader-circle', 'animate-spin')}${text}</p>`;
    box.innerHTML = head() + wait('نحضّر التوصيات');
    for (let attempt = 0; attempt < 7; attempt++) {
      let data; try { data = await A.api.getInsights(id); } catch (e) { if (!attempt) box.innerHTML = head() + '<p class="text-ink-mid">تعذّر تحميل التوصيات الآن. نتائج التقرير كاملة أعلاه.</p>'; return; }
      const ai = data.source === 'NVIDIA_AI', more = data.aiPending && attempt < 6;
      box.innerHTML = head(A.badge(ai ? { label: 'أُنشئ بالذكاء الاصطناعي', tone: 'info', icon: 'circle-check' } : { label: 'تحليل محلي من نتائج المطابقة', tone: 'muted', icon: 'info' }))
        + `<p class="leading-8">${esc(data.summaryAr)}</p><h3 class="mb-2 mt-6 text-lg">الخطوات المقترحة</h3><ul class="space-y-2">${data.nextStepsAr.map((s) => `<li class="flex items-start gap-3"><span class="mt-1 text-emerald-dark">${icon('check')}</span><span class="flex-1 leading-8">${esc(s)}</span></li>`).join('')}</ul>`
        + (data.courses.length ? `<h3 class="mb-2 mt-6 text-lg">توصيات لكل مقرر</h3><div class="border-t border-line">${data.courses.map((c) => `<details class="group border-b border-line"><summary class="flex min-h-[48px] cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden"><span class="flex-1 font-medium">${esc(c.targetNameAr)}</span><span class="en text-sm text-ink-mid">${esc(c.sourceCode || '')}</span>${icon('chevron-down', '!h-4 !w-4 text-ink-soft transition-transform group-open:rotate-180')}</summary><div class="space-y-3 pb-4 leading-8"><p>${esc(c.explanationAr)}</p><p class="rounded-card bg-canvas p-4">${esc(c.topicAdviceAr)}</p></div></details>`).join('')}</div>` : '')
        + (more ? `<div class="mt-5">${wait('يعمل الذكاء الاصطناعي على نسخة أوسع، وستظهر هنا تلقائياً.')}</div>` : '');
      if (!more) return;
      await new Promise((r) => setTimeout(r, 30000));
    }
  }

  A.pages.reports = async function () {
    const { $ } = A, all = await A.api.getReports(), q = $('#report-search'), from = $('#date-from'), to = $('#date-to'), out = $('#reports');
    const reset = () => { q.value = from.value = to.value = ''; render(); };
    const render = () => {
      const text = q.value.trim().toLowerCase(), wrong = from.value && to.value && from.value > to.value;
      A.setError(to, wrong ? 'اختر تاريخ نهاية بعد تاريخ البداية.' : '');
      const rows = all.filter((r) => [r.reference, r.sourceUniversity, r.sourceShort, r.targetUniversity].join(' ').toLowerCase().includes(text) && (!from.value || r.createdAt >= from.value) && (!to.value || r.createdAt <= to.value));
      $('#clear-filters').hidden = !(text || from.value || to.value);
      $('#report-count').textContent = all.length ? A.count(rows.length, 'تقرير', 'تقريران', 'تقارير', 'تقريراً') : '';
      out.innerHTML = rows.length ? A.reportsTable(rows) : all.length ? A.emptyState('لا توجد نتائج مطابقة', 'جرّب رقماً مرجعياً آخر أو وسّع الفترة الزمنية.', '<button type="button" class="btn btn-secondary" data-reset>مسح التصفية</button>')
        : A.emptyState('لم تنشئ أي تقرير بعد', 'ابدأ تحققاً جديداً وارفع كشف علاماتك ليظهر تقريرك الأول هنا.', '<a class="btn btn-primary" href="new-assessment.html">ابدأ التحقق الآن</a>');
    };
    q.oninput = from.onchange = to.onchange = render; $('#clear-filters').onclick = reset; out.onclick = (e) => { if (e.target.closest('[data-reset]')) reset(); }; render();
  };
})(window.AADEL);
