/* قسم "الخصومات والباقات" في لوحة الأدمن: كوبونات خصم + باقات كورسات
   صلاحية الكود والسعر بيتحسبوا في السيرفر؛ المتصفح هنا للإدارة فقط. */
(function () {
  var E = function (s) { return (typeof escapeHtml === 'function' ? escapeHtml : function (x) { return String(x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); })(s == null ? '' : String(s)); };
  var cur = 'coupons', courses = [], coupons = [], bundles = [], editB = null, bfStage = '', bfTerm = '';
  var inp = 'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';
  var btn = 'px-3.5 py-2.5 rounded-xl text-xs font-black active:scale-95 transition-all ';
  var card = 'bg-white border border-gray-100 rounded-2xl p-4 shadow-sm';
  function limited() { return !!(window.isLimitedAdmin && window.isLimitedAdmin()); }
  function money(n) { if (limited()) return '—'; return (Math.round(Number(n) * 100) / 100) + ' ج.م'; }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }
  function body() { return document.getElementById('offers-body'); }
  function dateAr(x) { try { return new Date(x).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }

  window.loadOffersPanel = async function () {
    var p = document.getElementById('panel-offers'); if (!p) return;
    if (!document.getElementById('offers-body')) {
      p.innerHTML = '<div class="border-b border-gray-100 pb-4"><h2 class="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2">🏷️ الخصومات والباقات</h2>' +
        '<p class="text-xs text-gray-500 font-semibold mt-1">أكواد خصم (نسبة أو مبلغ) وباقات كورسات بسعر أقل. الطالب بيشوف السعر بعد الخصم قبل ما يأكد، والسيرفر هو اللي بيتحقق من الكود والسعر.</p></div>' +
        '<div id="offers-tabs" class="flex gap-1.5"></div><div id="offers-body" class="space-y-4"></div>';
    }
    drawTabs(); await show(cur);
  };
  function drawTabs() {
    var T = [['coupons', '🎟️ أكواد الخصم'], ['bundles', '📦 الباقات']];
    document.getElementById('offers-tabs').innerHTML = T.map(function (t) {
      return '<button onclick="OffersAdmin.go(\'' + t[0] + '\')" class="' + btn + (t[0] === cur ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200') + '">' + t[1] + '</button>';
    }).join('');
  }
  async function loadCourses() {
    var r = await _supabase.from('courses').select('id,title,price,stage').order('stage').order('title');
    if (r.error) throw r.error; courses = (r.data || []).filter(function (c) { return Number(c.price) > 0; });
  }
  async function show(t) {
    cur = t; drawTabs(); body().innerHTML = '<div class="p-6 text-center text-gray-400 font-bold text-xs">جاري التحميل...</div>';
    try {
      await loadCourses();
      if (t === 'coupons') { var r = await _supabase.rpc('admin_coupons_list'); if (r.error) throw r.error; coupons = r.data || []; drawCoupons(); }
      else { var b = await _supabase.rpc('admin_bundles_list'); if (b.error) throw b.error; bundles = b.data || []; drawBundles(); }
    } catch (e) { body().innerHTML = '<div class="p-6 text-center text-red-500 font-bold text-xs">تعذر التحميل: ' + E(e.message) + '</div>'; }
  }
  function courseChecks(name, onlyStage) {
    var by = {}; courses.filter(function (c) { return !onlyStage || c.stage === onlyStage; }).forEach(function (c) { (by[c.stage || 'بدون صف'] = by[c.stage || 'بدون صف'] || []).push(c); });
    return Object.keys(by).map(function (st) {
      return '<div class="mb-2"><div class="text-[10px] font-black text-gray-400 mb-1">' + E(st) + '</div>' + by[st].map(function (c) {
        return '<label class="flex items-center gap-2 py-1 text-[11px] font-bold text-gray-700"><input type="checkbox" class="' + name + '" value="' + c.id + '"' + (limited() ? '' : ' data-price="' + c.price + '"') + ' onchange="OffersAdmin.recalc()"> <span class="flex-1">' + E(c.title) + '</span><span class="text-gray-400">' + money(c.price) + '</span></label>';
      }).join('') + '</div>';
    }).join('') || '<div class="text-xs font-bold text-gray-400 p-3">لا توجد كورسات مدفوعة</div>';
  }
  function stages() { var o = {}; courses.forEach(function (c) { if (c.stage) o[c.stage] = 1; }); return Object.keys(o); }
  function status(c) {
    if (!c.active) return ['موقوف', 'bg-gray-100 text-gray-600'];
    if (c.expires_at && new Date(c.expires_at) < new Date()) return ['منتهي', 'bg-red-50 text-red-600'];
    if (c.max_uses && (Number(c.used_approved) + Number(c.used_pending)) >= c.max_uses) return ['مستنفد', 'bg-amber-50 text-amber-700'];
    return ['نشط', 'bg-emerald-50 text-emerald-700'];
  }
  function drawCoupons() {
    var form = '<div class="' + card + '"><h3 class="text-sm font-black text-slate-800 mb-3">➕ كود خصم جديد</h3><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">الكود</label><div class="flex gap-2"><input id="cp-code" class="' + inp + ' uppercase tracking-wider" placeholder="مثال: ELM20" maxlength="24"><button type="button" onclick="OffersAdmin.gen()" class="' + btn + 'bg-gray-100 text-gray-600">🎲</button></div></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">نوع الخصم</label><select id="cp-kind" class="' + inp + '" onchange="OffersAdmin.recalc()"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت (ج.م)</option></select></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">قيمة الخصم</label><input id="cp-value" type="number" min="1" class="' + inp + '" placeholder="20" oninput="OffersAdmin.recalc()"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">تاريخ الانتهاء (اختياري)</label><input id="cp-exp" type="date" class="' + inp + '"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">أقصى عدد استخدامات (اختياري)</label><input id="cp-max" type="number" min="1" class="' + inp + '" placeholder="بدون حد"></div>' +
      '<div><label class="text-[11px] font-bold text-gray-500">ملاحظة داخلية (اختياري)</label><input id="cp-note" class="' + inp + '" placeholder="مثال: عرض أوائل الشهر"></div></div>' +
      '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">ينفع على</label><div class="flex gap-4 text-xs font-bold text-gray-700 my-1"><label><input type="radio" name="cp-scope" value="all" checked onchange="OffersAdmin.scope()"> كل الكورسات والباقات</label><label><input type="radio" name="cp-scope" value="some" onchange="OffersAdmin.scope()"> كورسات محددة</label></div>' +
      '<div id="cp-courses" class="hidden max-h-48 overflow-y-auto border border-gray-100 rounded-xl p-3 bg-gray-50/60">' + courseChecks('cp-c') + '</div></div>' +
      '<div id="cp-preview" class="mt-3 text-[11px] font-bold text-emerald-700"></div>' +
      '<button onclick="OffersAdmin.createCoupon()" class="' + btn + 'bg-emerald-600 text-white mt-3 w-full sm:w-auto">إنشاء الكود</button></div>';
    var list = coupons.length ? coupons.map(function (c) {
      var st = status(c), scope = c.course_ids ? c.course_ids.length + ' كورس محدد' : 'كل الكورسات والباقات';
      var used = Number(c.used_approved) + Number(c.used_pending);
      var canDel = used === 0;
      return '<div class="' + card + '"><div class="flex flex-wrap items-center gap-2 justify-between"><div class="flex items-center gap-2"><span class="font-mono font-black text-base tracking-wider text-slate-900">' + E(c.code) + '</span><span class="px-2 py-0.5 rounded-lg text-[10px] font-black ' + st[1] + '">' + st[0] + '</span></div>' +
        '<div class="text-sm font-black text-emerald-700">' + (c.kind === 'percent' ? (limited() ? '—' : Number(c.value) + '%') : money(c.value)) + ' خصم</div></div>' +
        '<div class="text-[11px] font-semibold text-gray-500 mt-2 leading-relaxed">' + scope + ' | ' + (c.expires_at ? 'ينتهي ' + dateAr(c.expires_at) : 'بدون تاريخ انتهاء') + ' | استخدام: <b class="text-slate-800">' + used + (c.max_uses ? ' من ' + c.max_uses : '') + '</b>' + (Number(c.used_pending) ? ' (منهم ' + c.used_pending + ' معلق)' : '') + ' | إجمالي التوفير للطلاب: <b class="text-slate-800">' + money(c.discount_total) + '</b>' + (c.note ? '<br>📝 ' + E(c.note) : '') + '</div>' +
        '<div class="flex flex-wrap gap-2 mt-3"><button onclick="OffersAdmin.toggleCoupon(' + c.id + ',' + (c.active ? 'false' : 'true') + ')" class="' + btn + (c.active ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700') + '">' + (c.active ? '⏸ إيقاف' : '▶ تفعيل') + '</button>' +
        '<button onclick="OffersAdmin.usage(' + c.id + ')" class="' + btn + 'bg-blue-50 text-blue-700">📊 تفاصيل الاستخدام</button>' +
        (canDel ? '<button onclick="OffersAdmin.delCoupon(' + c.id + ')" class="' + btn + 'bg-red-50 text-red-600">🗑 حذف</button>' : '') + '</div></div>';
    }).join('') : '<div class="p-8 text-center text-xs font-bold text-gray-400">لا توجد أكواد بعد. أنشئ أول كود من الأعلى.</div>';
    body().innerHTML = form + '<div class="space-y-3">' + list + '</div>';
    if (editB) {
      document.getElementById('bd-stage').value = editB.stage || '';
      document.getElementById('bd-courses').innerHTML = editB.stage ? courseChecks('bd-c', editB.stage) : '';
      document.getElementById('bd-title').value = editB.title || '';
      document.getElementById('bd-price').value = limited() ? '' : editB.price;
      var pwA = document.getElementById('bd-price-wrap'); if (pwA) pwA.style.display = limited() ? 'none' : '';
      document.getElementById('bd-desc').value = editB.description || '';
      document.getElementById('bd-exp').value = editB.expires_at ? String(editB.expires_at).slice(0, 10) : '';
      (editB.course_ids || []).forEach(function (id) { var cb = document.querySelector('input.bd-c[value="' + id + '"]'); if (cb) cb.checked = true; });
    }
    recalc();
  }
  function drawBundles() {
    var form = '<div class="' + card + '"><h3 class="text-sm font-black text-slate-800 mb-3">' + (editB ? '✏️ تعديل الباقة: ' + E(editB.title) : '➕ باقة جديدة') + '</h3><div class="mb-3"><label class="text-[11px] font-bold text-gray-500">الصف الدراسي (الباقة لصف واحد)</label><select id="bd-stage" class="' + inp + '" onchange="OffersAdmin.pickStage()"><option value="">اختار الصف...</option>' + stages().map(function (st) { return '<option value="' + E(st) + '">' + E(st) + '</option>'; }).join('') + '</select></div><div class="mb-3"><label class="text-[11px] font-bold text-gray-500">الترم (تالته ثانوي بدون ترم)</label><select id="bd-term" class="' + inp + '"><option value="">بدون تحديد</option>' + ACADEMIC_TERMS.map(function (t) { return '<option value="' + E(t) + '">' + E(t) + '</option>'; }).join('') + '</select></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
      '<div><label class="text-[11px] font-bold text-gray-500">اسم الباقة</label><input id="bd-title" class="' + inp + '" placeholder="مثال: باقة النحو الكاملة"></div>' +
      '<div id="bd-price-wrap"><label class="text-[11px] font-bold text-gray-500">سعر الباقة (ج.م)</label><input id="bd-price" type="number" min="0" class="' + inp + '" placeholder="100" oninput="OffersAdmin.recalc()"></div></div>' +
      '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">تاريخ انتهاء العرض (اختياري)</label><input id="bd-exp" type="date" class="' + inp + '"></div>' +
      '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">وصف قصير (اختياري)</label><input id="bd-desc" class="' + inp + '"></div>' +
      '<div class="mt-3"><label class="text-[11px] font-bold text-gray-500">الكورسات في الباقة (اختار كورسين على الأقل)</label><div id="bd-courses" class="max-h-56 overflow-y-auto border border-gray-100 rounded-xl p-3 bg-gray-50/60"><div class="text-xs font-bold text-gray-400 p-3">اختار الصف الأول عشان تظهر كورساته</div></div></div>' +
      '<div id="bd-preview" class="mt-3 text-[11px] font-bold text-emerald-700"></div>' +
      '<button onclick="OffersAdmin.saveBundle()" class="' + btn + 'bg-emerald-600 text-white mt-3 w-full sm:w-auto">' + (editB ? 'حفظ تعديلات الباقة' : 'إنشاء الباقة') + '</button>' + (editB ? '<button onclick="OffersAdmin.cancelEditBundle()" class="' + btn + 'bg-gray-200 text-gray-700 mt-3">إلغاء التعديل</button>' : '') + '</div>';
    var filteredB = bundles.filter(function (b) {
      if (bfStage && b.stage !== bfStage) return false;
      if (bfTerm && !isNoTermStage(b.stage) && b.term !== bfTerm) return false;
      return true;
    });
    var bfilters = '<div class="flex gap-2 flex-wrap items-center">' +
      '<select id="bd-fstage" onchange="OffersAdmin.refilterBundles()" class="' + inp + ' !w-auto !py-2"><option value="">كل الصفوف</option>' + ACADEMIC_STAGES.map(function (st) { return '<option value="' + E(st) + '"' + (st === bfStage ? ' selected' : '') + '>' + E(st) + '</option>'; }).join('') + '</select>' +
      '<select id="bd-fterm" onchange="OffersAdmin.refilterBundles()" class="' + inp + ' !w-auto !py-2"><option value="">كل الترمات</option>' + ACADEMIC_TERMS.map(function (t) { return '<option value="' + E(t) + '"' + (t === bfTerm ? ' selected' : '') + '>' + E(t) + '</option>'; }).join('') + '</select>' +
      '<span class="text-[10px] font-bold text-gray-400">' + filteredB.length + ' من ' + bundles.length + '</span></div>';
    var list = filteredB.length ? filteredB.map(function (b) {
      var sum = (b.courses || []).reduce(function (a, c) { return a + Number(c.price); }, 0);
      var canDel = Number(b.sold) + Number(b.pending) === 0;
      return '<div class="' + card + '"><div class="flex flex-wrap items-center gap-2 justify-between"><div class="flex items-center gap-2"><span class="font-black text-sm text-slate-900">📦 ' + E(b.title) + '</span><span class="px-2 py-0.5 rounded-lg text-[10px] font-black bg-indigo-50 text-indigo-700">' + E(b.stage || 'بدون صف') + '</span><span class="px-2 py-0.5 rounded-lg text-[10px] font-black ' + (b.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600') + '">' + (b.is_active ? 'نشطة' : 'موقوفة') + '</span></div>' +
        '<div class="text-sm font-black text-emerald-700">' + money(b.price) + ' <span class="text-[11px] text-gray-400 line-through font-bold">' + money(sum) + '</span></div></div>' +
        (b.expires_at ? '<div class="text-[11px] text-amber-700 font-bold mt-1">⏳ ينتهي العرض ' + dateAr(b.expires_at) + '</div>' : '') + (b.description ? '<div class="text-[11px] text-gray-500 font-semibold mt-1">' + E(b.description) + '</div>' : '') +
        '<ul class="text-[11px] font-semibold text-gray-600 mt-2 space-y-0.5">' + (b.courses || []).map(function (c) { return '<li>• ' + E(c.title) + ' <span class="text-gray-400">(' + money(c.price) + ')</span></li>'; }).join('') + '</ul>' +
        '<div class="text-[11px] font-semibold text-gray-500 mt-2">اتباعت: <b class="text-slate-800">' + b.sold + '</b>' + (Number(b.pending) ? ' (+' + b.pending + ' معلق)' : '') + ' | إيراد: <b class="text-slate-800">' + money(b.revenue) + '</b></div>' +
        '<div class="flex flex-wrap gap-2 mt-3"><button onclick="BundleSubs.open(' + b.id + ')" class="' + btn + 'bg-emerald-50 text-emerald-700">👥 المشتركين' + (Number(b.sold) ? ' (' + b.sold + ')' : '') + '</button><button onclick="OffersAdmin.editBundle(' + b.id + ')" class="' + btn + 'bg-blue-50 text-blue-600">✏️ تعديل</button><button onclick="OffersAdmin.toggleBundle(' + b.id + ',' + (b.is_active ? 'false' : 'true') + ')" class="' + btn + (b.is_active ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700') + '">' + (b.is_active ? '⏸ إيقاف' : '▶ تفعيل') + '</button>' +
        (canDel ? '<button onclick="OffersAdmin.delBundle(' + b.id + ')" class="' + btn + 'bg-red-50 text-red-600">🗑 حذف</button>' : '') + '</div></div>';
    }).join('') : '<div class="p-8 text-center text-xs font-bold text-gray-400">لا توجد باقات مطابقة للفلتر.</div>';
    body().innerHTML = form + bfilters + '<div class="space-y-3">' + list + '</div>';
    syncTermSelectWithStage(document.getElementById('bd-stage'), document.getElementById('bd-term'));
    if (editB) {
      document.getElementById('bd-stage').value = editB.stage || '';
      var bdt = document.getElementById('bd-term'); if (bdt) bdt.value = editB.term || '';
      syncTermSelectWithStage(document.getElementById('bd-stage'), document.getElementById('bd-term'));
      document.getElementById('bd-courses').innerHTML = editB.stage ? courseChecks('bd-c', editB.stage) : '';
      document.getElementById('bd-title').value = editB.title || '';
      document.getElementById('bd-price').value = limited() ? '' : editB.price;
      var pwB = document.getElementById('bd-price-wrap'); if (pwB) pwB.style.display = limited() ? 'none' : '';
      document.getElementById('bd-desc').value = editB.description || '';
      document.getElementById('bd-exp').value = editB.expires_at ? String(editB.expires_at).slice(0, 10) : '';
      (editB.course_ids || []).forEach(function (id) { var cb = document.querySelector('input.bd-c[value="' + id + '"]'); if (cb) cb.checked = true; });
    }
    recalc();
  }
  function checked(name) { return Array.prototype.map.call(document.querySelectorAll('input.' + name + ':checked'), function (x) { return Number(x.value); }); }
  function recalc() {
    var pv = document.getElementById('cp-preview');
    if (pv) {
      var k = document.getElementById('cp-kind').value, v = Number(document.getElementById('cp-value').value) || 0;
      if (v > 0) { var ex = 100, d = k === 'percent' ? Math.round(ex * v / 100) : Math.min(v, ex); pv.textContent = limited() ? '' : ('مثال: كورس بـ 100 ج.م يبقى ' + money(Math.max(ex - d, 0)) + ' بعد الخصم.'); } else pv.textContent = '';
    }
    var bp = document.getElementById('bd-preview');
    if (bp) {
      var ids = checked('bd-c'), sum = 0; document.querySelectorAll('input.bd-c:checked').forEach(function (x) { sum += Number(x.dataset.price); });
      var price = Number(document.getElementById('bd-price').value);
      bp.textContent = ids.length ? ('مجموع أسعار ' + ids.length + ' كورسات منفصلة: ' + money(sum) + (price > 0 ? ' | الطالب بيوفّر ' + money(sum - price) : '')) : '';
    }
  }
  function randCode() { var a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = ''; for (var i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return 'ELM' + s; }

  window.OffersAdmin = {
    go: function (t) { show(t); },
    recalc: recalc,
    pickStage: function () { var st = document.getElementById('bd-stage').value; document.getElementById('bd-courses').innerHTML = st ? courseChecks('bd-c', st) : '<div class="text-xs font-bold text-gray-400 p-3">اختار الصف الأول عشان تظهر كورساته</div>'; recalc(); },
    gen: function () { document.getElementById('cp-code').value = randCode(); },
    scope: function () { document.getElementById('cp-courses').classList.toggle('hidden', document.querySelector('input[name=cp-scope]:checked').value !== 'some'); },
    createCoupon: async function () {
      try {
        var code = document.getElementById('cp-code').value.trim().toUpperCase().replace(/\s+/g, '');
        var kind = document.getElementById('cp-kind').value, value = Number(document.getElementById('cp-value').value);
        if (!/^[A-Z0-9_-]{3,24}$/.test(code)) throw new Error('الكود لازم يكون حروف إنجليزي وأرقام (3 إلى 24 حرف)');
        if (!(value > 0)) throw new Error('اكتب قيمة الخصم');
        if (kind === 'percent' && value > 100) throw new Error('النسبة لا تزيد عن 100');
        var some = document.querySelector('input[name=cp-scope]:checked').value === 'some', ids = checked('cp-c');
        if (some && !ids.length) throw new Error('اختار كورس واحد على الأقل أو خلّيه على كل الكورسات');
        var exp = document.getElementById('cp-exp').value, max = document.getElementById('cp-max').value;
        var row = { code: code, kind: kind, value: value, course_ids: some ? ids : null, expires_at: exp ? exp + 'T23:59:59+02:00' : null, max_uses: max ? Number(max) : null, note: document.getElementById('cp-note').value.trim() || null };
        var r = await _supabase.from('coupons').insert(row);
        if (r.error) throw new Error(r.error.code === '23505' ? 'الكود ده موجود قبل كده' : r.error.message);
        showNotification('تم إنشاء كود الخصم ' + code, 'success'); show('coupons');
      } catch (e) { err(e); }
    },
    toggleCoupon: async function (id, on) { var r = await _supabase.from('coupons').update({ active: on }).eq('id', id); if (r.error) return err(r.error); show('coupons'); },
    delCoupon: async function (id) { if (!confirm('حذف الكود نهائيًا؟ (متاح فقط لو ما اتستخدمش)')) return; var r = await _supabase.from('coupons').delete().eq('id', id); if (r.error) return err(r.error); show('coupons'); },
    usage: async function (id) {
      if (limited()) { showNotification('تفاصيل الاستخدام فيها مبالغ، مش متاحة للأدمن المحدود.', 'amber'); return; }
      var r = await _supabase.from('subscription_requests').select('created_at,status,original_price,expected_price,courses(title),profiles(full_name,student_code)').eq('coupon_id', id).order('created_at', { ascending: false });
      if (r.error) return err(r.error);
      var rows = r.data || [], ST = { pending: 'معلق', approved: 'مقبول', rejected: 'مرفوض' };
      var m = document.getElementById('offers-modal');
      if (!m) { m = document.createElement('div'); m.id = 'offers-modal'; m.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.75);align-items:center;justify-content:center;padding:14px'; m.addEventListener('click', function (e) { if (e.target === m) m.style.display = 'none'; }); document.body.appendChild(m); }
      m.innerHTML = '<div dir="rtl" style="background:#fff;border-radius:22px;max-width:560px;width:100%;max-height:88vh;overflow:auto;padding:16px"><div style="font-weight:900;font-size:15px;margin-bottom:10px">📊 استخدامات الكود (' + rows.length + ')</div>' +
        (rows.length ? '<div style="overflow-x:auto"><table style="width:100%;font-size:12px;text-align:right"><thead><tr style="color:#94a3b8"><th>الطالب</th><th>الكورس</th><th>الحالة</th><th>قبل</th><th>بعد</th><th>التاريخ</th></tr></thead><tbody>' + rows.map(function (x) {
          return '<tr style="border-top:1px solid #f1f5f9"><td class="pii" style="padding:6px 4px;font-weight:700">' + E(x.profiles && x.profiles.full_name) + '</td><td>' + E(x.courses && x.courses.title) + '</td><td>' + (ST[x.status] || x.status) + '</td><td>' + money(x.original_price) + '</td><td>' + money(x.expected_price) + '</td><td>' + dateAr(x.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div style="padding:20px;text-align:center;color:#94a3b8;font-weight:700">لم يُستخدم بعد</div>') +
        '<button onclick="document.getElementById(\'offers-modal\').style.display=\'none\'" style="width:100%;margin-top:12px;background:#f1f5f9;border:0;border-radius:14px;padding:10px;font-weight:700">إغلاق</button></div>';
      m.style.display = 'flex';
    },
    saveBundle: async function () {
      try {
        var title = document.getElementById('bd-title').value.trim(), price = document.getElementById('bd-price').value, ids = checked('bd-c');
        var stg = document.getElementById('bd-stage').value; if (!stg) throw new Error('اختار الصف الدراسي'); if (!title) throw new Error('اكتب اسم الباقة');
        if (price === '' || Number(price) < 0) { if (!(limited() && editB)) throw new Error('اكتب سعر الباقة'); }
        if (ids.length < 2) throw new Error('اختار كورسين على الأقل');
        var row = { title: title, description: document.getElementById('bd-desc').value.trim() || null, stage: stg, term: isNoTermStage(stg) ? null : (document.getElementById('bd-term').value || null), course_ids: ids, expires_at: document.getElementById('bd-exp').value ? new Date(document.getElementById('bd-exp').value + 'T23:59:59').toISOString() : null };
        if (!(limited() && editB)) row.price = Number(price);
        var r = editB ? await _supabase.from('bundles').update(row).eq('id', editB.id) : await _supabase.from('bundles').insert(row);
        if (r.error) throw r.error;
        showNotification(editB ? 'تم حفظ تعديلات الباقة' : 'تم إنشاء الباقة', 'success');
        editB = null; show('bundles');
      } catch (e) { err(e); }
    },
    refilterBundles: function () { bfStage = document.getElementById('bd-fstage').value; bfTerm = document.getElementById('bd-fterm').value; drawBundles(); },
    editBundle: function (id) { editB = bundles.find(function (b) { return b.id === id; }) || null; drawBundles(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    cancelEditBundle: function () { editB = null; drawBundles(); },
    toggleBundle: async function (id, on) { var r = await _supabase.from('bundles').update({ is_active: on }).eq('id', id); if (r.error) return err(r.error); show('bundles'); },
    delBundle: async function (id) { if (!confirm('حذف الباقة نهائيًا؟ (متاح فقط لو ما اتباعتش)')) return; var r = await _supabase.from('bundles').delete().eq('id', id); if (r.error) return err(r.error); if (editB && editB.id === id) editB = null; show('bundles'); }
  };
})();
