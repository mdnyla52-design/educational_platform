/* قسم "الركن" في لوحة الأدمن: صفحات HTML وملفات PDF وروابط بتفتح جوه المنصة */
(function () {
  var E = function (s) { return escapeHtml(s == null ? '' : String(s)); };
  var items = [], editId = null, pickedFiles = [], fCat = '', fStage = '', fTerm = '', fSearch = '';
  var COURSES = [], HAS_DOWNLOADS = false, HAS_COURSE = false, HAS_PRICE = false, HAS_TOKEN = false, HAS_DESC = false, HAS_PURCHASES = false, colsChecked = false;
  var inp = 'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';
  var btn = 'px-3.5 py-2.5 rounded-xl text-xs font-black active:scale-95 transition-all ';
  var STAGES = ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي', 'الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'];
  var KINDS = [['html', '📄 صفحة HTML مرفوعة'], ['pdf', '📕 ملف PDF'], ['link', '🔗 رابط خارجي'], ['exam', '📝 امتحان مسابقة (تصحيح آلي)']];
  var NOTE_KINDS = [['pdf', '📕 ملف PDF'], ['link', '🔗 رابط خارجي'], ['html', '📄 صفحة HTML مرفوعة']];
  var CATS = [['challenge', '🎯 ركن التحديات والمسابقات'], ['notes', '📚 ركن المذكرات']];
  var kname = { html: 'صفحة', pdf: 'PDF', link: 'رابط', exam: 'امتحان' };
  var cname = { challenge: 'تحديات', notes: 'مذكرات' };

  function body() { return document.getElementById('corner-body'); }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }

  /* بحث عربي بسيط: توحيد الألف والياء والتاء المربوطة وشيل التشكيل */
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').trim();
  }

  /* رابط أي ملف مرفوع على التخزين → اسم البكت + المسار (بيشتغل مع أي بكت) */
  function storagePath(u) {
    if (!u) return null;
    var m = String(u).match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^\/]+)\/(.+?)(?:\?.*)?$/);
    if (!m) return null;
    try { return { bucket: decodeURIComponent(m[1]), path: decodeURIComponent(m[2]) }; } catch (e) { return null; }
  }
  async function removeStorage(u) {
    var sp = storagePath(u);
    if (!sp) return;
    try { await _supabase.storage.from(sp.bucket).remove([sp.path]); } catch (e) { /* الملف مش موجود أو مرفوض - مش مشكلة */ }
  }

  function fileTitle(name) {
    var t = String(name || '').replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
    return t || 'مذكرة';
  }
  function kindForFile(name) {
    var ext = (String(name || '').split('.').pop() || '').toLowerCase();
    return (ext === 'html' || ext === 'htm') ? 'html' : 'pdf';
  }
  async function uploadFile(file) {
    var ext = (file.name.split('.').pop() || 'bin').toLowerCase();
    var path = Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    var up = await _supabase.storage.from('pages').upload(path, file, { contentType: file.type || (ext === 'pdf' ? 'application/pdf' : 'text/html'), upsert: false });
    if (up.error) throw up.error;
    return _supabase.storage.from('pages').getPublicUrl(path).data.publicUrl;
  }

  async function detectColumns() {
    if (colsChecked) return;
    colsChecked = true;
    try {
      var r = await _supabase.from('corner_pages').select('downloads,course_id,price,public_token,description').limit(1);
      if (!r.error) { HAS_DOWNLOADS = true; HAS_COURSE = true; HAS_PRICE = true; HAS_TOKEN = true; HAS_DESC = true; }
      var t = await _supabase.from('note_purchases').select('id').limit(1);
      HAS_PURCHASES = !t.error;
    } catch (e) { }
  }
  async function loadCourses() {
    try {
      var r = await _supabase.from('courses').select('id,title,stage,term').order('sort_order', { ascending: true });
      COURSES = r.error ? [] : (r.data || []);
    } catch (e) { COURSES = []; }
  }
  function genToken() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20); } catch (e) { }
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }
  function courseName(id) {
    var c = COURSES.find(function (x) { return String(x.id) === String(id); });
    return c ? c.title : '';
  }

  window.loadCornerPanel = async function () {
    var p = document.getElementById('panel-corner'); if (!p) return;
    if (!document.getElementById('corner-body')) {
      p.innerHTML = '<div class="border-b border-gray-100 pb-4"><h2 class="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2">🎯📚 ركن التحديات والمذكرات</h2>' +
        '<p class="text-xs text-gray-500 font-semibold mt-1">مذكرات (PDF أو روابط) وتحديات ومسابقات بتظهر للطالب في لوحته وللزائر في صفحة الركن العامة.</p></div>' +
        '<div id="corner-body" class="space-y-4"></div>';
    }
    await reload();
  };

  async function reload() {
    body().innerHTML = '<div class="p-6 text-center text-gray-400 font-bold text-xs">جاري التحميل...</div>';
    try {
      var r = await _supabase.from('corner_pages').select('*').order('sort_order').order('created_at', { ascending: false });
      if (r.error) throw r.error;
      items = r.data || [];
      await detectColumns();
      await loadCourses();
      draw();
    } catch (e) { body().innerHTML = '<div class="p-6 text-center text-red-500 font-bold text-xs">تعذر التحميل: ' + E(e.message) + '</div>'; }
  }

  function stageOpts(v) {
    return '<option value="">كل الصفوف</option>' + STAGES.map(function (s) { return '<option value="' + E(s) + '"' + (v === s ? ' selected' : '') + '>' + E(s) + '</option>'; }).join('');
  }
  function termOpts(v, withAll) {
    return (withAll ? '<option value="">كل الترمات</option>' : '<option value="">بدون تحديد</option>') + ACADEMIC_TERMS.map(function (t) { return '<option value="' + E(t) + '"' + (v === t ? ' selected' : '') + '>' + E(t) + '</option>'; }).join('');
  }
  function kindOpts(v, cat) {
    var ks = cat === 'notes' ? NOTE_KINDS : KINDS;
    return ks.map(function (k) { return '<option value="' + k[0] + '"' + (v === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('');
  }
  function catOpts(v) {
    return CATS.map(function (c) { return '<option value="' + c[0] + '"' + (v === c[0] ? ' selected' : '') + '>' + c[1] + '</option>'; }).join('');
  }
  /* كورسات الصف المختار بس - عشان الربط يبقى مظبوط مع فلتر الصف */
  function courseOpts(v, stageVal) {
    var list = COURSES.filter(function (c) { return !stageVal || c.stage === stageVal; });
    return '<option value="">بدون ربط بكورس</option>' + list.map(function (c) {
      var label = c.title + (stageVal ? '' : (c.stage ? ' — ' + c.stage : ''));
      return '<option value="' + E(c.id) + '"' + (String(v || '') === String(c.id) ? ' selected' : '') + '>' + E(label) + '</option>';
    }).join('');
  }

  function draw() {
    var b = items.find(function (x) { return x.id === editId; }) || null;
    var form =
      '<div class="bg-gray-50/70 border border-gray-100 rounded-2xl p-4"><h3 class="text-sm font-black text-slate-800 mb-3">' + (b ? '✏️ تعديل: ' + E(b.title) : '➕ صفحة جديدة في الركن') + '</h3>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">الركن</label><select id="cn-cat" class="' + inp + '" onchange="CornerAdmin.catUI()">' + catOpts(b ? (b.category || 'challenge') : 'challenge') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">العنوان</label><input id="cn-title" class="' + inp + '" value="' + E(b ? b.title : '') + '" placeholder="مثال: تحدي الـ 50 في النحو أو مذكرة الجمع"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">أيقونة (إيموجي)</label><input id="cn-emoji" class="' + inp + '" value="' + E(b ? (b.emoji || '') : '🎯') + '"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">النوع</label><select id="cn-kind" class="' + inp + '" onchange="CornerAdmin.kindUI()">' + kindOpts(b ? b.kind : 'html', b ? (b.category || 'challenge') : 'challenge') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الصف (اختياري)</label><select id="cn-stage" class="' + inp + '" onchange="CornerAdmin.stageUI()">' + stageOpts(b ? b.stage : '') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الترم (اختياري - تالته ثانوي بدون ترم)</label><select id="cn-term" class="' + inp + '">' + termOpts(b ? b.term : '') + '</select></div></div>' +
      (HAS_COURSE ? '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">الكورس المرتبط (اختياري)</label><select id="cn-course" class="' + inp + '">' + courseOpts(b ? b.course_id : '', b ? b.stage : '') + '</select>' +
        '<p class="text-[10px] font-bold text-gray-400 mt-1">لو ربطت المذكرة بكورس، هتظهر للطالب مربوطة بالكورس ده.</p></div>' : '') +
      '<div class="mt-3" id="cn-file-box"><label class="text-[11px] font-bold text-gray-500">الملف (HTML أو PDF)</label><input id="cn-file" type="file" accept=".html,.htm,.pdf" multiple class="' + inp + '" onchange="CornerAdmin.pickFile(this)">' +
      '<p id="cn-file-hint" class="text-[10px] font-bold text-gray-400 mt-1">تقدر تختار أكتر من ملف مرة واحدة - كل ملف هيتضاف كمذكرة لوحده باسمه.</p>' +
      (b && b.kind !== 'link' ? '<p class="text-[10px] font-bold text-gray-400 mt-1">الملف الحالي محفوظ - ارفع ملف جديد فقط لو عاوز تغيره.</p>' : '') + '</div>' +
      (HAS_DESC ? '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">وصف قصير (يظهر في صفحة المذكرة)</label><textarea id="cn-desc" rows="2" class="' + inp + '" placeholder="مثال: مذكرة شاملة على الوحدة الأولى">' + E(b ? (b.description || '') : '') + '</textarea></div>' : '') +
      (HAS_PRICE ? '<div class="grid grid-cols-2 gap-3 mt-3"><div><label class="text-[11px] font-bold text-gray-500">السعر</label><select id="cn-paid" class="' + inp + '" onchange="CornerAdmin.priceUI()"><option value="0"' + (!b || !Number(b.price) ? ' selected' : '') + '>مجانية</option><option value="1"' + (b && Number(b.price) ? ' selected' : '') + '>مدفوعة</option></select></div>' +
        '<div id="cn-price-box"' + (b && Number(b.price) ? '' : ' style="display:none"') + '><label class="text-[11px] font-bold text-gray-500">السعر (جنيه)</label><input id="cn-price" type="number" min="0" step="1" class="' + inp + '" value="' + (b && Number(b.price) ? Number(b.price) : '') + '"></div></div>' : '') +
      '<div class="mt-3" id="cn-url-box" style="display:none"><label class="text-[11px] font-bold text-gray-500">الرابط</label><input id="cn-url" dir="ltr" class="' + inp + '" value="' + E(b && b.kind === 'link' ? b.url : '') + '" placeholder="https://..."></div>' +
      '<div class="mt-3" id="cn-exam-box" style="display:none">' +
      (b && b.kind === 'exam' ? '<p class="text-[10px] font-bold text-gray-400">أسئلة الامتحان محفوظة ومش بتتعدل من هنا - تقدر تعدل العنوان والمدة والصف والترم بس. لو عاوز أسئلة مختلفة امسح الامتحان ده واعمل واحد جديد.</p>' :
      '<div class="mb-3"><label class="text-[11px] font-bold text-gray-500">مدة الامتحان (بالدقائق)</label><input id="cn-duration" type="number" min="1" class="' + inp + '" value="10"></div>' +
      '<label class="text-[11px] font-bold text-gray-500">الأسئلة (لصق مرة واحدة)</label>' +
      '<p class="text-[10px] font-semibold text-gray-400 leading-5 mb-1">السؤال في سطر يبدأ بـ "س:" أو رقم، وكل اختيار في سطر يبدأ بـ أ) ب) ج) د)، وحط * قبل الاختيار الصحيح أو اكتب سطر "الإجابة: ب". سؤال من غير اختيارات بيبقى مقالي. التصحيح بيتم على السيرفر والدرجة بتدخل ترتيب الركن لوحدها.</p>' +
      '<textarea id="cn-qs" rows="8" class="' + inp + '" placeholder="س: ما هو الفاعل؟&#10;أ) جاء&#10;ب) *الطالب&#10;ج) الجملة"></textarea>') + '</div>' +
      '<div class="grid grid-cols-2 gap-3 mt-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">الترتيب (رقم صغير يظهر الأول)</label><input id="cn-order" type="number" class="' + inp + '" value="' + (b ? b.sort_order : items.length + 1) + '"></div>' +
      '<label class="inline-flex items-center gap-2 cursor-pointer text-xs font-bold mt-6"><input id="cn-active" type="checkbox" class="w-4 h-4 text-emerald-600" ' + (!b || b.is_active ? 'checked' : '') + '> ظاهر للطلاب</label></div>' +
      '<div class="flex gap-2 mt-3 flex-wrap">' +
      '<button onclick="CornerAdmin.save()" class="' + btn + 'bg-emerald-600 text-white">' + (b ? 'حفظ التعديلات' : 'إضافة للركن') + '</button>' +
      (b ? '<button onclick="CornerAdmin.cancel()" class="' + btn + 'bg-gray-200 text-gray-700">إلغاء التعديل</button>' : '') +
      '</div></div>';

    var filters = '<div class="flex gap-2 flex-wrap items-center">' +
      '<input id="cn-search" value="' + E(fSearch) + '" oninput="CornerAdmin.refilter()" placeholder="🔎 ابحث بالعنوان..." class="' + inp + ' !w-40 !py-2">' +
      '<select id="cn-fcat" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2"><option value="">كل الأركان</option>' + catOpts(fCat) + '</select>' +
      '<select id="cn-fstage" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + stageOpts(fStage) + '</select>' +
      '<select id="cn-fterm" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + termOpts(fTerm, true) + '</select>' +
      '<span id="cn-count" class="text-[10px] font-bold text-gray-400"></span></div>';

    body().innerHTML = form + filters + '<div id="cn-list" class="space-y-2"></div>';
    CornerAdmin.kindUI();
    syncTermSelectWithStage(document.getElementById('cn-stage'), document.getElementById('cn-term'));
    renderList();
  }

  function renderList() {
    var box = document.getElementById('cn-list'); if (!box) return;
    var q = norm(fSearch);
    var filtered = items.filter(function (x) {
      if (fCat && (x.category || 'challenge') !== fCat) return false;
      if (fStage && x.stage !== fStage) return false;
      if (fTerm && !isNoTermStage(x.stage) && x.term !== fTerm) return false;
      if (q && norm(x.title).indexOf(q) < 0) return false;
      return true;
    });
    var cnt = document.getElementById('cn-count');
    if (cnt) cnt.textContent = filtered.length + ' من ' + items.length;
    box.innerHTML = filtered.length ? filtered.map(function (x) {
      return '<div class="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-3.5 flex-wrap">' +
        '<span class="text-2xl">' + E(x.emoji || '🎯') + '</span>' +
        '<div class="flex-1 min-w-0"><div class="font-black text-slate-900 text-xs truncate">' + E(x.title) + '</div>' +
        '<div class="text-[10px] text-gray-400 font-bold flex flex-wrap gap-x-2 mt-0.5"><span class="text-violet-500">' + (cname[x.category || 'challenge'] || '') + '</span><span>' + (kname[x.kind] || x.kind) + '</span>' + (x.stage ? '<span>' + E(x.stage) + '</span>' : '<span>كل الصفوف</span>') + (x.term ? '<span>' + E(x.term) + '</span>' : '') + '<span>ترتيب: ' + x.sort_order + '</span>' +
        (HAS_DOWNLOADS ? '<span class="text-emerald-600">⬇️ ' + (Number(x.downloads) || 0) + ' تحميل</span>' : '') +
        (HAS_COURSE && x.course_id ? '<span class="text-blue-600">📘 ' + E(courseName(x.course_id) || 'كورس') + '</span>' : '') +
        '</div></div>' +
        '<a href="page.html?id=' + x.id + '" target="_blank" class="' + btn + 'bg-blue-50 text-blue-600 border border-blue-200">معاينة</a>' +
        ((x.category || 'challenge') === 'challenge' ? '<button onclick="CornerAdmin.results(' + x.id + ')" class="' + btn + 'bg-violet-50 text-violet-700 border border-violet-200">🏆 النتائج</button>' : '') +
        '<button onclick="CornerAdmin.edit(' + x.id + ')" class="' + btn + 'bg-amber-50 text-amber-700 border border-amber-200">تعديل</button>' +
        '<button onclick="CornerAdmin.toggle(' + x.id + ',' + (!x.is_active) + ')" class="' + btn + (x.is_active ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200') + '">' + (x.is_active ? 'إخفاء' : 'إظهار') + '</button>' +
        '<button onclick="CornerAdmin.copyLink(' + x.id + ')" class="' + btn + 'bg-emerald-50 text-emerald-700 border border-emerald-200">🔗 نسخ اللينك</button>' +
        (HAS_PURCHASES && Number(x.price) > 0 ? '<button onclick="CornerAdmin.purchases(' + x.id + ')" class="' + btn + 'bg-amber-50 text-amber-700 border border-amber-200">🛒 طلبات الشراء</button>' : '') +
        '<button onclick="CornerAdmin.del(' + x.id + ')" class="' + btn + 'bg-red-50 text-red-600 border border-red-200">حذف</button>' +
        '<div id="cn-buy-' + x.id + '" class="w-full"></div>' +
        '<div id="cn-res-' + x.id + '" class="w-full"></div>' +
        '</div>';
    }).join('') : '<div class="p-6 text-center text-gray-400 font-bold text-xs">مفيش صفحات مطابقة للفلتر.</div>';
  }

  function parseQuestions(text) {
    var lines = String(text || '').split(/\r?\n/), qs = [], cur = null, lastOpt = null;
    var LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح'];
    function optLetter(s) {
      var m = s.match(/^\s*[*]?\s*([أ-يA-Ea-e])\s*[\)\.\-\:]/);
      if (!m) return null;
      var ch = m[1], i = LETTERS.indexOf(ch);
      if (i < 0) { i = 'abcde'.indexOf(ch.toLowerCase()); }
      return i >= 0 && i < 8 ? i : null;
    }
    function push() { if (cur && cur.text) qs.push(cur); cur = null; lastOpt = null; }
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+/g, ' ').trim();
      if (!line) return;
      var am = line.match(/^(الإجابة|الاجابة|الجواب)\s*[:\-]\s*[*]?\s*([أ-يA-Ea-e])/);
      if (am && cur) {
        var ai = LETTERS.indexOf(am[2]); if (ai < 0) ai = 'abcde'.indexOf(am[2].toLowerCase());
        cur.opts.forEach(function (o, i) { o.ok = (i === ai); });
        return;
      }
      var oi = optLetter(line);
      if (cur && (oi !== null || /^\s*\*/.test(line))) {
        var txt = line;
        if (oi !== null) txt = txt.replace(/^\s*[*]?\s*[أ-يA-Ea-e]\s*[\)\.\-\:]\s*/, '');
        var star = /^\s*\*/.test(txt) || /^\s*\*/.test(line);
        txt = txt.replace(/^\s*\*+\s*/, '').replace(/\*+\s*$/, '').trim();
        cur.opts.push({ text: txt, ok: star });
        lastOpt = cur.opts[cur.opts.length - 1];
        return;
      }
      var qm = line.match(/^(س\s*[:\-]|سؤال\s*[:\-]?|\d+\s*[\)\.\-\:])\s*(.*)$/);
      push();
      cur = { text: (qm ? qm[2] : line).trim(), opts: [] };
    });
    push();
    return qs;
  }

  async function createExam(title, duration, qs) {
    var er = await _supabase.from('exams').insert({ title: title, duration_minutes: duration || 10, course_id: null, lecture_id: null, is_active: true, exam_type: 'competition', created_at: new Date().toISOString() }).select().single();
    if (er.error) throw er.error;
    var eid = er.data.id;
    try {
      for (var i = 0; i < qs.length; i++) {
        var q = qs[i];
        var qr = await _supabase.from('questions').insert({ exam_id: eid, question_text: q.text, points: 1, question_type: q.opts.length ? 'mcq' : 'essay', created_at: new Date().toISOString() }).select().single();
        if (qr.error) throw qr.error;
        for (var j = 0; j < q.opts.length; j++) {
          var or = await _supabase.from('options').insert({ question_id: qr.data.id, option_text: q.opts[j].text, is_correct: !!q.opts[j].ok });
          if (or.error) throw or.error;
        }
      }
    } catch (e) { await _supabase.from('exams').delete().eq('id', eid); throw e; }
    return eid;
  }

  window.CornerAdmin = {
    refilter: function () {
      var s = document.getElementById('cn-search'); if (s) fSearch = s.value || '';
      var c = document.getElementById('cn-fcat'); if (c) fCat = c.value;
      var st = document.getElementById('cn-fstage'); if (st) fStage = st.value;
      var t = document.getElementById('cn-fterm'); if (t) fTerm = t.value;
      renderList();
    },
    catUI: function () {
      var cat = document.getElementById('cn-cat').value;
      var ks = document.getElementById('cn-kind');
      var cur = ks.value;
      ks.innerHTML = kindOpts(cur, cat);
      if (ks.value !== cur) ks.value = ks.options[0].value;
      document.getElementById('cn-emoji').value = cat === 'notes' ? '📚' : '🎯';
      CornerAdmin.kindUI();
    },
    /* تغيير الصف بيحدّث كورسات الربط عشان تبقى من نفس الصف */
    stageUI: function () {
      var st = document.getElementById('cn-stage');
      var sel = document.getElementById('cn-course');
      if (!st || !sel) return;
      var cur = sel.value;
      sel.innerHTML = courseOpts(cur, st.value || '');
      sel.value = cur;
      if (!sel.value) sel.value = '';
    },
    kindUI: function () {
      var k = document.getElementById('cn-kind').value;
      document.getElementById('cn-file-box').style.display = (k === 'html' || k === 'pdf') ? '' : 'none';
      document.getElementById('cn-url-box').style.display = k === 'link' ? '' : 'none';
      document.getElementById('cn-exam-box').style.display = k === 'exam' ? '' : 'none';
    },
    pickFile: function (el) {
      pickedFiles = el.files ? Array.prototype.slice.call(el.files) : [];
      var hint = document.getElementById('cn-file-hint');
      if (hint) {
        hint.textContent = pickedFiles.length > 1
          ? 'اتاختار ' + pickedFiles.length + ' ملفات - كل ملف هيتضاف كمذكرة لوحده باسمه (العنوان اللي فوق هيتجاهل).'
          : (pickedFiles.length === 1 ? 'الملف: ' + pickedFiles[0].name : 'تقدر تختار أكتر من ملف مرة واحدة - كل ملف هيتضاف كمذكرة لوحده باسمه.');
      }
    },
    edit: function (id) { editId = id; pickedFiles = []; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    cancel: function () { editId = null; pickedFiles = []; draw(); },
    save: async function () {
      try {
        var kind = document.getElementById('cn-kind').value;
        var cat = document.getElementById('cn-cat').value || 'challenge';
        if (cat === 'notes' && kind === 'exam') throw new Error('ركن المذكرات مفيهوش امتحانات - اختار PDF أو رابط');
        var b = items.find(function (x) { return x.id === editId; });
        var files = pickedFiles.slice();
        if (editId && files.length > 1) files = files.slice(0, 1); // التعديل بيستبدل بملف واحد
        var multi = !editId && files.length > 1;
        var title = document.getElementById('cn-title').value.trim();
        if (!multi && !title) throw new Error('اكتب العنوان');
        var stageVal = document.getElementById('cn-stage').value || null;
        var termVal = (stageVal && !isNoTermStage(stageVal)) ? (document.getElementById('cn-term').value || null) : null;
        var emoji = document.getElementById('cn-emoji').value.trim() || (cat === 'notes' ? '📚' : '🎯');
        var order = Number(document.getElementById('cn-order').value) || 0;
        var active = document.getElementById('cn-active').checked;
        var courseSel = document.getElementById('cn-course');
        var courseVal = (HAS_COURSE && courseSel) ? (courseSel.value || null) : null;

        var descEl = document.getElementById('cn-desc');
        var descVal = descEl ? descEl.value.trim() : null;
        var paidEl = document.getElementById('cn-paid');
        var priceEl = document.getElementById('cn-price');
        var priceVal = (HAS_PRICE && paidEl && paidEl.value === '1') ? (Number(priceEl && priceEl.value) || 0) : 0;
        if (HAS_PRICE && paidEl && paidEl.value === '1' && priceVal <= 0) throw new Error('اكتب سعر المذكرة المدفوعة');
        function rowFor(t, k, url, ord) {
          var row = { title: t, emoji: emoji, kind: k, category: cat, url: url, stage: stageVal, term: termVal, sort_order: ord, is_active: active };
          if (HAS_COURSE) row.course_id = courseVal;
          if (HAS_DESC) row.description = descVal || null;
          if (HAS_PRICE) row.price = priceVal;
          if (HAS_TOKEN) row.public_token = (b && b.public_token) || genToken();
          return row;
        }

        /* ===== إضافة أكتر من ملف مرة واحدة ===== */
        if (multi) {
          var done = 0, failed = [];
          for (var i = 0; i < files.length; i++) {
            var f = files[i], upUrl = null;
            try {
              upUrl = await uploadFile(f);
              var ir = await _supabase.from('corner_pages').insert(rowFor(fileTitle(f.name), kindForFile(f.name), upUrl, order + i));
              if (ir.error) throw ir.error;
              done++;
            } catch (e) {
              if (upUrl) await removeStorage(upUrl);
              failed.push(f.name);
            }
          }
          if (!done) throw new Error('مقدرتش أرفع أي ملف - جرّب تاني');
          if (failed.length) showNotification('اتضاف ' + done + ' من ' + files.length + ' - فشل: ' + failed.join(', '), 'error');
          else showNotification('اتضافت ' + done + ' مذكرة للركن 📚', 'success');
          editId = null; pickedFiles = [];
          await reload();
          return;
        }

        /* ===== ملف واحد / رابط / امتحان ===== */
        var url = null, newUpload = null;
        if (kind === 'link') {
          url = document.getElementById('cn-url').value.trim();
          if (!/^https?:\/\//i.test(url)) throw new Error('اكتب رابط صحيح يبدأ بـ https');
        } else if (kind !== 'exam') {
          if (files.length) {
            newUpload = await uploadFile(files[0]);
            url = newUpload;
          } else {
            url = b ? b.url : null;
          }
          if (!url) throw new Error('اختار الملف الأول');
        } else {
          url = b ? b.url : 'exam:pending';
        }

        var row = rowFor(title, kind, url, order);
        var r = editId ? await _supabase.from('corner_pages').update(row).eq('id', editId) : await _supabase.from('corner_pages').insert(row);
        if (r.error) {
          if (newUpload) await removeStorage(newUpload);
          throw r.error;
        }
        /* استبدال الملف: نمسح الملف القديم من التخزين بعد ما الحفظ نجح */
        if (newUpload && b && b.url && b.url !== newUpload) await removeStorage(b.url);

        if (kind === 'exam' && !b) {
          var pageId = editId || (r.data && r.data[0] && r.data[0].id);
          if (!pageId) {
            var pr = await _supabase.from('corner_pages').select('id').eq('title', title).order('id', { ascending: false }).limit(1);
            pageId = pr.data && pr.data[0] && pr.data[0].id;
          }
          try {
            var durEl = document.getElementById('cn-duration');
            var qsEl = document.getElementById('cn-qs');
            var dur = Number(durEl && durEl.value) || 10;
            var qs = parseQuestions(qsEl ? qsEl.value : '');
            if (!qs.length) throw new Error('الصق أسئلة الامتحان الأول (س: للسؤال و أ) ب) للاختيارات)');
            var eid = await createExam(title, dur, qs);
            var ur = await _supabase.from('corner_pages').update({ url: 'exam.html?exam_id=' + eid + '&corner=' + pageId }).eq('id', pageId);
            if (ur.error) throw ur.error;
          } catch (e2) {
            await _supabase.from('corner_pages').delete().eq('id', pageId);
            throw e2;
          }
        }
        showNotification(editId ? 'تم حفظ التعديلات' : 'اتضافت للركن 🎯', 'success');
        editId = null; pickedFiles = [];
        await reload();
      } catch (e) { err(e); }
    },
    priceUI: function () {
      var sel = document.getElementById('cn-paid'), box = document.getElementById('cn-price-box');
      if (sel && box) box.style.display = sel.value === '1' ? '' : 'none';
    },
    copyLink: async function (id) {
      var x = items.find(function (i) { return i.id === id; }); if (!x) return;
      var link = location.origin + '/note.html?' + (x.public_token ? 't=' + encodeURIComponent(x.public_token) : 'id=' + x.id);
      try { await navigator.clipboard.writeText(link); showNotification('اتنسخ لينك المذكرة 🔗', 'success'); }
      catch (e) { prompt('انسخ اللينك:', link); }
    },
    purchases: async function (id) {
      var box = document.getElementById('cn-buy-' + id); if (!box) return;
      if (box.dataset.open === '1') { box.dataset.open = ''; box.innerHTML = ''; return; }
      box.dataset.open = '1';
      box.innerHTML = '<div class="p-3 text-center text-gray-400 font-bold text-[11px]">جاري تحميل الطلبات...</div>';
      try {
        var r = await _supabase.from('note_purchases').select('id, amount, status, payment_method, sender_phone, receipt_url, created_at, profiles(full_name, student_code)').eq('page_id', id).order('created_at', { ascending: false });
        if (r.error) throw r.error;
        var rows = r.data || [];
        if (!rows.length) { box.innerHTML = '<div class="p-3 text-center text-gray-400 font-bold text-[11px]">مفيش طلبات شراء للمذكرة دي.</div>'; return; }
        box.innerHTML = '<div class="bg-amber-50/50 border border-amber-100 rounded-2xl p-3 space-y-2"><div class="text-[11px] font-black text-amber-800">🛒 ' + rows.length + ' طلب</div>' + rows.map(function (w) {
          var p = w.profiles || {};
          var st = w.status === 'approved' ? 'مقبول ✅' : (w.status === 'rejected' ? 'مرفوض ❌' : 'منتظر');
          return '<div class="flex items-center gap-2 bg-white border border-amber-100 rounded-xl px-3 py-2 flex-wrap">' +
            '<div class="flex-1 min-w-0"><div class="font-black text-slate-900 text-[11px] truncate">' + E(p.full_name || 'طالب') + ' <span class="text-gray-400">' + E(p.student_code || '') + '</span></div>' +
            '<div class="text-[9px] font-bold text-gray-400">' + (Number(w.amount) || 0) + ' جنيه · ' + E(w.payment_method || '') + (w.sender_phone ? ' · ' + E(w.sender_phone) : '') + ' · ' + st + '</div></div>' +
            (w.receipt_url ? '<a href="' + E(w.receipt_url) + '" target="_blank" class="' + btn + 'bg-blue-50 text-blue-600 border border-blue-200 !px-2 !py-1">التحويل</a>' : '') +
            (w.status === 'pending' ? '<button onclick="CornerAdmin.setPurchase(' + w.id + ',\'approved\',' + id + ')" class="' + btn + 'bg-emerald-600 text-white !px-2 !py-1">قبول</button>' +
              '<button onclick="CornerAdmin.setPurchase(' + w.id + ',\'rejected\',' + id + ')" class="' + btn + 'bg-red-50 text-red-600 border border-red-200 !px-2 !py-1">رفض</button>' : '') +
            '</div>';
        }).join('') + '</div>';
      } catch (e) { box.innerHTML = '<div class="p-3 text-center text-red-500 font-bold text-[11px]">تعذر التحميل: ' + E(e.message) + '</div>'; }
    },
    setPurchase: async function (pid, st, pageId) {
      var r = await _supabase.from('note_purchases').update({ status: st }).eq('id', pid);
      if (r.error) return err(r.error);
      showNotification(st === 'approved' ? 'اتفعّل التنزيل للطالب ✅' : 'اترفض الطلب', 'success');
      var box = document.getElementById('cn-buy-' + pageId); if (box) box.dataset.open = '';
      CornerAdmin.purchases(pageId);
    },
    toggle: async function (id, on) { var r = await _supabase.from('corner_pages').update({ is_active: on }).eq('id', id); if (r.error) return err(r.error); await reload(); },
    results: async function (id) {
      var box = document.getElementById('cn-res-' + id);
      if (!box) return;
      if (box.dataset.open === '1') { box.dataset.open = ''; box.innerHTML = ''; return; }
      box.dataset.open = '1';
      box.innerHTML = '<div class="p-3 text-center text-gray-400 font-bold text-[11px]">جاري تحميل النتايج...</div>';
      try {
        var r = await _supabase.from('corner_results').select('id, score, correct, attempted, created_at, profiles(full_name, stage)').eq('page_id', id).order('score', { ascending: false }).order('created_at', { ascending: true });
        if (r.error) throw r.error;
        var rows = r.data || [];
        if (!rows.length) { box.innerHTML = '<div class="p-3 text-center text-gray-400 font-bold text-[11px]">لسه مفيش نتايج متسجلة.</div>'; return; }
        box.innerHTML = '<div class="bg-violet-50/50 border border-violet-100 rounded-2xl p-3 space-y-2"><div class="text-[11px] font-black text-violet-800">🏆 ' + rows.length + ' نتيجة متسجلة</div>' + rows.map(function (w, i) {
          var p = w.profiles || {};
          return '<div class="flex items-center gap-2 bg-white border border-violet-100 rounded-xl px-3 py-2">' +
            '<span class="font-black text-violet-600 text-xs w-6">' + (i + 1) + '</span>' +
            '<div class="flex-1 min-w-0"><div class="font-black text-slate-900 text-[11px] truncate">' + E(p.full_name || 'طالب') + '</div>' +
            '<div class="text-[9px] font-bold text-gray-400">' + E(p.stage || '') + ' · ' + new Date(w.created_at).toLocaleString('ar-EG') + '</div></div>' +
            '<div class="text-left flex-shrink-0"><b class="text-red-600 text-sm">' + w.score + '</b> <span class="text-[9px] font-bold text-gray-400">نقطة (' + w.correct + '/' + w.attempted + ')</span></div>' +
            '<button onclick="CornerAdmin.delResult(' + w.id + ',' + id + ')" class="' + btn + 'bg-red-50 text-red-600 border border-red-200 !px-2 !py-1">مسح</button>' +
            '</div>';
        }).join('') + '</div>';
      } catch (e) { box.innerHTML = '<div class="p-3 text-center text-red-500 font-bold text-[11px]">تعذر التحميل: ' + E(e.message) + '</div>'; }
    },
    delResult: async function (rid, pageId) {
      if (!confirm('مسح النتيجة دي؟ الطالب هيقدر يعيد التحدي من الأول.')) return;
      var r = await _supabase.from('corner_results').delete().eq('id', rid);
      if (r.error) return err(r.error);
      showNotification('اتمسحت النتيجة', 'success');
      var box = document.getElementById('cn-res-' + pageId);
      if (box) { box.dataset.open = ''; }
      CornerAdmin.results(pageId);
    },
    del: async function (id) {
      if (!confirm('حذف الصفحة دي من الركن نهائيًا؟')) return;
      try {
        var b = items.find(function (x) { return x.id === id; });
        var r = await _supabase.from('corner_pages').delete().eq('id', id);
        if (r.error) throw r.error;
        /* الملف بيتشال من أي بكت (pages أو platform_files أو غيره) */
        if (b && (b.kind === 'pdf' || b.kind === 'html')) await removeStorage(b.url);
        if (b && b.kind === 'exam' && b.url) {
          var em = b.url.match(/exam_id=([0-9a-fA-F-]{36})/);
          if (em) { var ed = await _supabase.from('exams').delete().eq('id', em[1]); if (ed.error) return err(ed.error); }
        }
        showNotification('اتحذفت', 'success');
        if (editId === id) { editId = null; pickedFiles = []; }
        await reload();
      } catch (e) { err(e); }
    }
  };
})();
