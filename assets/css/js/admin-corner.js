/* قسم "الركن" في لوحة الأدمن: صفحات HTML وملفات PDF وروابط بتفتح جوه المنصة */
(function () {
  var E = function (s) { return escapeHtml(s == null ? '' : String(s)); };
  var items = [], editId = null, pickedFile = null, fStage = '', fTerm = '';
  var inp = 'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';
  var btn = 'px-3.5 py-2.5 rounded-xl text-xs font-black active:scale-95 transition-all ';
  var STAGES = ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي', 'الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'];
  var KINDS = [['html', '📄 صفحة HTML مرفوعة'], ['pdf', '📕 ملف PDF'], ['link', '🔗 رابط خارجي'], ['exam', '📝 امتحان مسابقة (تصحيح آلي)']];
  var NOTE_KINDS = [['pdf', '📕 ملف PDF'], ['link', '🔗 رابط خارجي'], ['html', '📄 صفحة HTML مرفوعة']];
  var CATS = [['challenge', '🎯 ركن التحديات والمسابقات'], ['notes', '📚 ركن المذكرات']];
  var kname = { html: 'صفحة', pdf: 'PDF', link: 'رابط', exam: 'امتحان' };
  var cname = { challenge: 'تحديات', notes: 'مذكرات' };
  var fCat = '';

  function body() { return document.getElementById('corner-body'); }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }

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

  function draw() {
    var b = items.find(function (x) { return x.id === editId; }) || null;
    var form =
      '<div class="bg-gray-50/70 border border-gray-100 rounded-2xl p-4"><h3 class="text-sm font-black text-slate-800 mb-3">' + (b ? '✏️ تعديل: ' + E(b.title) : '➕ صفحة جديدة في الركن') + '</h3>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">الركن</label><select id="cn-cat" class="' + inp + '" onchange="CornerAdmin.catUI()">' + catOpts(b ? (b.category || 'challenge') : 'challenge') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">العنوان</label><input id="cn-title" class="' + inp + '" value="' + E(b ? b.title : '') + '" placeholder="مثال: تحدي الـ 50 في النحو أو مذكرة الجمع"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">أيقونة (إيموجي)</label><input id="cn-emoji" class="' + inp + '" value="' + E(b ? (b.emoji || '') : '🎯') + '"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">النوع</label><select id="cn-kind" class="' + inp + '" onchange="CornerAdmin.kindUI()">' + kindOpts(b ? b.kind : 'html', b ? (b.category || 'challenge') : 'challenge') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الصف (اختياري)</label><select id="cn-stage" class="' + inp + '">' + stageOpts(b ? b.stage : '') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الترم (اختياري - تالته ثانوي بدون ترم)</label><select id="cn-term" class="' + inp + '">' + termOpts(b ? b.term : '') + '</select></div></div>' +
      '<div class="mt-3" id="cn-file-box"><label class="text-[11px] font-bold text-gray-500">الملف (HTML أو PDF)</label><input id="cn-file" type="file" accept=".html,.htm,.pdf" class="' + inp + '" onchange="CornerAdmin.pickFile(this)">' +
      (b && b.kind !== 'link' ? '<p class="text-[10px] font-bold text-gray-400 mt-1">الملف الحالي محفوظ - ارفع ملف جديد فقط لو عاوز تغيره.</p>' : '') + '</div>' +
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

    var filtered = items.filter(function (x) {
      if (fCat && (x.category || 'challenge') !== fCat) return false;
      if (fStage && x.stage !== fStage) return false;
      if (fTerm && !isNoTermStage(x.stage) && x.term !== fTerm) return false;
      return true;
    });
    var filters = '<div class="flex gap-2 flex-wrap items-center">' +
      '<select id="cn-fcat" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2"><option value="">كل الأركان</option>' + catOpts(fCat) + '</select>' +
      '<select id="cn-fstage" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + stageOpts(fStage) + '</select>' +
      '<select id="cn-fterm" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + termOpts(fTerm, true) + '</select>' +
      '<span class="text-[10px] font-bold text-gray-400">' + filtered.length + ' من ' + items.length + '</span></div>';

    var list = filtered.length ? filtered.map(function (x) {
      return '<div class="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-3.5 flex-wrap">' +
        '<span class="text-2xl">' + E(x.emoji || '🎯') + '</span>' +
        '<div class="flex-1 min-w-0"><div class="font-black text-slate-900 text-xs truncate">' + E(x.title) + '</div>' +
        '<div class="text-[10px] text-gray-400 font-bold flex flex-wrap gap-x-2 mt-0.5"><span class="text-violet-500">' + (cname[x.category || 'challenge'] || '') + '</span><span>' + (kname[x.kind] || x.kind) + '</span>' + (x.stage ? '<span>' + E(x.stage) + '</span>' : '<span>كل الصفوف</span>') + (x.term ? '<span>' + E(x.term) + '</span>' : '') + '<span>ترتيب: ' + x.sort_order + '</span></div></div>' +
        '<a href="page.html?id=' + x.id + '" target="_blank" class="' + btn + 'bg-blue-50 text-blue-600 border border-blue-200">معاينة</a>' +
        ((x.category || 'challenge') === 'challenge' ? '<button onclick="CornerAdmin.results(' + x.id + ')" class="' + btn + 'bg-violet-50 text-violet-700 border border-violet-200">🏆 النتائج</button>' : '') +
        '<button onclick="CornerAdmin.edit(' + x.id + ')" class="' + btn + 'bg-amber-50 text-amber-700 border border-amber-200">تعديل</button>' +
        '<button onclick="CornerAdmin.toggle(' + x.id + ',' + (!x.is_active) + ')" class="' + btn + (x.is_active ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200') + '">' + (x.is_active ? 'إخفاء' : 'إظهار') + '</button>' +
        '<button onclick="CornerAdmin.del(' + x.id + ')" class="' + btn + 'bg-red-50 text-red-600 border border-red-200">حذف</button>' +
        '<div id="cn-res-' + x.id + '" class="w-full"></div>' +
        '</div>';
    }).join('') : '<div class="p-6 text-center text-gray-400 font-bold text-xs">مفيش صفحات مطابقة للفلتر.</div>';

    body().innerHTML = form + filters + '<div class="space-y-2">' + list + '</div>';
    CornerAdmin.kindUI();
    syncTermSelectWithStage(document.getElementById('cn-stage'), document.getElementById('cn-term'));
  }

  async function uploadIfNeeded(existingUrl) {
    if (!pickedFile) return existingUrl;
    var ext = (pickedFile.name.split('.').pop() || 'bin').toLowerCase();
    var path = Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    var up = await _supabase.storage.from('pages').upload(path, pickedFile, { contentType: pickedFile.type || (ext === 'pdf' ? 'application/pdf' : 'text/html'), upsert: false });
    if (up.error) throw up.error;
    var pu = _supabase.storage.from('pages').getPublicUrl(path);
    return pu.data.publicUrl;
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
      fCat = document.getElementById('cn-fcat').value;
      fStage = document.getElementById('cn-fstage').value;
      fTerm = document.getElementById('cn-fterm').value;
      draw();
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
    kindUI: function () {
      var k = document.getElementById('cn-kind').value;
      document.getElementById('cn-file-box').style.display = (k === 'html' || k === 'pdf') ? '' : 'none';
      document.getElementById('cn-url-box').style.display = k === 'link' ? '' : 'none';
      document.getElementById('cn-exam-box').style.display = k === 'exam' ? '' : 'none';
    },
    pickFile: function (el) { pickedFile = el.files && el.files[0] ? el.files[0] : null; },
    edit: function (id) { editId = id; pickedFile = null; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    cancel: function () { editId = null; pickedFile = null; draw(); },
    save: async function () {
      try {
        var kind = document.getElementById('cn-kind').value;
        var cat = document.getElementById('cn-cat').value || 'challenge';
        if (cat === 'notes' && kind === 'exam') throw new Error('ركن المذكرات مفيهوش امتحانات - اختار PDF أو رابط');
        var title = document.getElementById('cn-title').value.trim(); if (!title) throw new Error('اكتب العنوان');
        var url = kind === 'link' ? document.getElementById('cn-url').value.trim() : null;
        if (kind === 'link' && !/^https?:\/\//i.test(url)) throw new Error('اكتب رابط صحيح يبدأ بـ https');
        var b = items.find(function (x) { return x.id === editId; });
        var stageVal = document.getElementById('cn-stage').value || null;
        var examQs = null, examDur = 10;
        if (kind === 'exam' && !b) {
          examDur = parseInt(document.getElementById('cn-duration').value) || 10;
          examQs = parseQuestions(document.getElementById('cn-qs').value);
          if (!examQs.length) throw new Error('الصق سؤال واحد على الأقل');
          var noCorrect = examQs.filter(function (q) { return q.opts.length && !q.opts.some(function (o) { return o.ok; }); });
          if (noCorrect.length) throw new Error('في ' + noCorrect.length + ' سؤال اختيارات من غير إجابة صحيحة متعلّم عليها - حط * قبل الاختيار الصحيح');
        }
        if (kind === 'link') {
          url = document.getElementById('cn-url').value.trim();
          if (!/^https?:\/\//i.test(url)) throw new Error('اكتب رابط صحيح يبدأ بـ https');
        } else if (kind !== 'exam') {
          url = await uploadIfNeeded(b ? b.url : null);
          if (!url) throw new Error('اختار الملف الأول');
        } else {
          url = b ? b.url : 'exam:pending';
        }
        var row = {
          title: title,
          emoji: document.getElementById('cn-emoji').value.trim() || (cat === 'notes' ? '📚' : '🎯'),
          kind: kind,
          category: cat,
          url: url,
          stage: stageVal,
          term: (stageVal && !isNoTermStage(stageVal)) ? (document.getElementById('cn-term').value || null) : null,
          sort_order: Number(document.getElementById('cn-order').value) || 0,
          is_active: document.getElementById('cn-active').checked
        };
        var r = editId ? await _supabase.from('corner_pages').update(row).eq('id', editId) : await _supabase.from('corner_pages').insert(row);
        if (r.error) throw r.error;
        if (kind === 'exam' && !b) {
          var pageId = editId || (r.data && r.data[0] && r.data[0].id);
          if (!pageId) {
            var pr = await _supabase.from('corner_pages').select('id').eq('title', title).order('id', { ascending: false }).limit(1);
            pageId = pr.data && pr.data[0] && pr.data[0].id;
          }
          try {
            var eid = await createExam(title, examDur, examQs);
            var ur = await _supabase.from('corner_pages').update({ url: 'exam.html?exam_id=' + eid + '&corner=' + pageId }).eq('id', pageId);
            if (ur.error) throw ur.error;
          } catch (e2) {
            await _supabase.from('corner_pages').delete().eq('id', pageId);
            throw e2;
          }
        }
        showNotification(editId ? 'تم حفظ التعديلات' : 'اتضافت للركن 🎯', 'success');
        editId = null; pickedFile = null;
        await reload();
      } catch (e) { err(e); }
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
        if (b && b.url && b.url.indexOf('/object/public/pages/') > -1) {
          var path = b.url.split('/object/public/pages/')[1];
          await _supabase.storage.from('pages').remove([decodeURIComponent(path)]);
        }
        if (b && b.kind === 'exam' && b.url) {
          var em = b.url.match(/exam_id=([0-9a-fA-F-]{36})/);
          if (em) { var ed = await _supabase.from('exams').delete().eq('id', em[1]); if (ed.error) return err(ed.error); }
        }
        showNotification('اتحذفت', 'success');
        if (editId === id) { editId = null; pickedFile = null; }
        await reload();
      } catch (e) { err(e); }
    }
  };
})();
