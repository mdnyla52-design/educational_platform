/* قسم "الركن" في لوحة الأدمن: صفحات HTML وملفات PDF وروابط بتفتح جوه المنصة */
(function () {
  var E = function (s) { return escapeHtml(s == null ? '' : String(s)); };
  var items = [], editId = null, pickedFile = null, fStage = '', fTerm = '';
  var inp = 'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';
  var btn = 'px-3.5 py-2.5 rounded-xl text-xs font-black active:scale-95 transition-all ';
  var STAGES = ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي', 'الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'];
  var KINDS = [['html', '📄 صفحة HTML مرفوعة'], ['pdf', '📕 ملف PDF'], ['link', '🔗 رابط خارجي']];
  var kname = { html: 'صفحة', pdf: 'PDF', link: 'رابط' };

  function body() { return document.getElementById('corner-body'); }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }

  window.loadCornerPanel = async function () {
    var p = document.getElementById('panel-corner'); if (!p) return;
    if (!document.getElementById('corner-body')) {
      p.innerHTML = '<div class="border-b border-gray-100 pb-4"><h2 class="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2">🎯 ركن التحديات والصفحات</h2>' +
        '<p class="text-xs text-gray-500 font-semibold mt-1">صفحات HTML وملفات PDF وروابط بتظهر للطالب في لوحته وبتفتح جوه المنصة.</p></div>' +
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
  function kindOpts(v) {
    return KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (v === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('');
  }

  function draw() {
    var b = items.find(function (x) { return x.id === editId; }) || null;
    var form =
      '<div class="bg-gray-50/70 border border-gray-100 rounded-2xl p-4"><h3 class="text-sm font-black text-slate-800 mb-3">' + (b ? '✏️ تعديل: ' + E(b.title) : '➕ صفحة جديدة في الركن') + '</h3>' +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">العنوان</label><input id="cn-title" class="' + inp + '" value="' + E(b ? b.title : '') + '" placeholder="مثال: تحدي الـ 50 في النحو"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">أيقونة (إيموجي)</label><input id="cn-emoji" class="' + inp + '" value="' + E(b ? (b.emoji || '') : '🎯') + '"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">النوع</label><select id="cn-kind" class="' + inp + '" onchange="CornerAdmin.kindUI()">' + kindOpts(b ? b.kind : 'html') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الصف (اختياري)</label><select id="cn-stage" class="' + inp + '">' + stageOpts(b ? b.stage : '') + '</select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">الترم (اختياري - تالته ثانوي بدون ترم)</label><select id="cn-term" class="' + inp + '">' + termOpts(b ? b.term : '') + '</select></div></div>' +
      '<div class="mt-3" id="cn-file-box"><label class="text-[11px] font-bold text-gray-500">الملف (HTML أو PDF)</label><input id="cn-file" type="file" accept=".html,.htm,.pdf" class="' + inp + '" onchange="CornerAdmin.pickFile(this)">' +
      (b && b.kind !== 'link' ? '<p class="text-[10px] font-bold text-gray-400 mt-1">الملف الحالي محفوظ - ارفع ملف جديد فقط لو عاوز تغيره.</p>' : '') + '</div>' +
      '<div class="mt-3" id="cn-url-box" style="display:none"><label class="text-[11px] font-bold text-gray-500">الرابط</label><input id="cn-url" dir="ltr" class="' + inp + '" value="' + E(b && b.kind === 'link' ? b.url : '') + '" placeholder="https://..."></div>' +
      '<div class="grid grid-cols-2 gap-3 mt-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">الترتيب (رقم صغير يظهر الأول)</label><input id="cn-order" type="number" class="' + inp + '" value="' + (b ? b.sort_order : items.length + 1) + '"></div>' +
      '<label class="inline-flex items-center gap-2 cursor-pointer text-xs font-bold mt-6"><input id="cn-active" type="checkbox" class="w-4 h-4 text-emerald-600" ' + (!b || b.is_active ? 'checked' : '') + '> ظاهر للطلاب</label></div>' +
      '<div class="flex gap-2 mt-3 flex-wrap">' +
      '<button onclick="CornerAdmin.save()" class="' + btn + 'bg-emerald-600 text-white">' + (b ? 'حفظ التعديلات' : 'إضافة للركن') + '</button>' +
      (b ? '<button onclick="CornerAdmin.cancel()" class="' + btn + 'bg-gray-200 text-gray-700">إلغاء التعديل</button>' : '') +
      '</div></div>';

    var filtered = items.filter(function (x) {
      if (fStage && x.stage !== fStage) return false;
      if (fTerm && !isNoTermStage(x.stage) && x.term !== fTerm) return false;
      return true;
    });
    var filters = '<div class="flex gap-2 flex-wrap items-center">' +
      '<select id="cn-fstage" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + stageOpts(fStage) + '</select>' +
      '<select id="cn-fterm" onchange="CornerAdmin.refilter()" class="' + inp + ' !w-auto !py-2">' + termOpts(fTerm, true) + '</select>' +
      '<span class="text-[10px] font-bold text-gray-400">' + filtered.length + ' من ' + items.length + '</span></div>';

    var list = filtered.length ? filtered.map(function (x) {
      return '<div class="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-3.5 flex-wrap">' +
        '<span class="text-2xl">' + E(x.emoji || '🎯') + '</span>' +
        '<div class="flex-1 min-w-0"><div class="font-black text-slate-900 text-xs truncate">' + E(x.title) + '</div>' +
        '<div class="text-[10px] text-gray-400 font-bold flex flex-wrap gap-x-2 mt-0.5"><span>' + (kname[x.kind] || x.kind) + '</span>' + (x.stage ? '<span>' + E(x.stage) + '</span>' : '<span>كل الصفوف</span>') + (x.term ? '<span>' + E(x.term) + '</span>' : '') + '<span>ترتيب: ' + x.sort_order + '</span></div></div>' +
        '<a href="page.html?id=' + x.id + '" target="_blank" class="' + btn + 'bg-blue-50 text-blue-600 border border-blue-200">معاينة</a>' +
        '<button onclick="CornerAdmin.results(' + x.id + ')" class="' + btn + 'bg-violet-50 text-violet-700 border border-violet-200">🏆 النتائج</button>' +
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

  window.CornerAdmin = {
    refilter: function () {
      fStage = document.getElementById('cn-fstage').value;
      fTerm = document.getElementById('cn-fterm').value;
      draw();
    },
    kindUI: function () {
      var k = document.getElementById('cn-kind').value;
      document.getElementById('cn-file-box').style.display = k === 'link' ? 'none' : '';
      document.getElementById('cn-url-box').style.display = k === 'link' ? '' : 'none';
    },
    pickFile: function (el) { pickedFile = el.files && el.files[0] ? el.files[0] : null; },
    edit: function (id) { editId = id; pickedFile = null; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    cancel: function () { editId = null; pickedFile = null; draw(); },
    save: async function () {
      try {
        var kind = document.getElementById('cn-kind').value;
        var title = document.getElementById('cn-title').value.trim(); if (!title) throw new Error('اكتب العنوان');
        var url = kind === 'link' ? document.getElementById('cn-url').value.trim() : null;
        if (kind === 'link' && !/^https?:\/\//i.test(url)) throw new Error('اكتب رابط صحيح يبدأ بـ https');
        var b = items.find(function (x) { return x.id === editId; });
        if (kind !== 'link') {
          url = await uploadIfNeeded(b ? b.url : null);
          if (!url) throw new Error('اختار الملف الأول');
        }
        var stageVal = document.getElementById('cn-stage').value || null;
        var row = {
          title: title,
          emoji: document.getElementById('cn-emoji').value.trim() || '🎯',
          kind: kind,
          url: url,
          stage: stageVal,
          term: (stageVal && !isNoTermStage(stageVal)) ? (document.getElementById('cn-term').value || null) : null,
          sort_order: Number(document.getElementById('cn-order').value) || 0,
          is_active: document.getElementById('cn-active').checked
        };
        var r = editId ? await _supabase.from('corner_pages').update(row).eq('id', editId) : await _supabase.from('corner_pages').insert(row);
        if (r.error) throw r.error;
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
        showNotification('اتحذفت', 'success');
        if (editId === id) { editId = null; pickedFile = null; }
        await reload();
      } catch (e) { err(e); }
    }
  };
})();
