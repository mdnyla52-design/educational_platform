/* قسم "المنافسة" في لوحة الأدمن: الصدارة + الأرشفة + الشهادات + الإعدادات */
(function () {
  var E = function (s) { return escapeHtml(s == null ? '' : String(s)); };
  var cur = 'board', students = [], medals = {}, certsAll = [], settings = { archive_top_n: 10, cert_top: 3, min_points: 1 }, previewed = false;
  var stageFilter = '', nameQ = '';
  var TABS = [['board', '🏅 الصدارة'], ['archive', '🗂 الأرشفة'], ['certs', '🎓 الشهادات'], ['settings', '⚙️ الإعدادات']];
  var inp = 'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';
  var btn = 'px-3.5 py-2.5 rounded-xl text-xs font-black active:scale-95 transition-all ';
  function sn(s) { return window.Cert ? Cert.stageName(s) : s; }
  function body() { return document.getElementById('compete-body'); }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }

  window.loadCompetePanel = async function () {
    var p = document.getElementById('panel-compete'); if (!p) return;
    if (!document.getElementById('compete-body')) {
      p.innerHTML = '<div class="border-b border-gray-100 pb-4"><h2 class="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2">🏆 إدارة المنافسة</h2>' +
        '<p class="text-xs text-gray-500 font-semibold mt-1">النقاط، لوحة الصدارة، أرشفة الأسبوع، الشهادات والإعدادات في مكان واحد.</p></div>' +
        '<div id="compete-tabs" class="flex flex-wrap gap-1.5"></div><div id="compete-body" class="space-y-4"></div>';
    }
    drawTabs(); await show(cur);
  };
  function drawTabs() {
    document.getElementById('compete-tabs').innerHTML = TABS.map(function (t) {
      return '<button onclick="CompeteAdmin.go(\'' + t[0] + '\')" class="' + btn + (t[0] === cur ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200') + '">' + t[1] + '</button>';
    }).join('');
  }
  async function show(t) {
    cur = t; drawTabs(); body().innerHTML = '<div class="p-6 text-center text-gray-400 font-bold text-xs">جاري التحميل...</div>';
    try {
      var s = await _supabase.from('competition_settings').select('*').eq('id', 1).maybeSingle();
      if (s.data) settings = s.data;
      if (t === 'board') await board(); else if (t === 'archive') await archive(); else if (t === 'certs') await certs(); else settings_();
    } catch (e) { body().innerHTML = '<div class="p-6 text-center text-red-500 font-bold text-xs">تعذر التحميل: ' + E(e.message) + '</div>'; }
  }

  // ===== الصدارة =====
  async function loadStudents() {
    var a = await _supabase.from('admins').select('id'); var ad = {}; (a.data || []).forEach(function (x) { ad[x.id] = 1; });
    var r = await _supabase.from('profiles').select('id,full_name,stage,weekly_points,total_points,student_code').limit(2000);
    if (r.error) throw r.error;
    students = (r.data || []).filter(function (x) { return !ad[x.id] && x.stage; });
    var c = await _supabase.from('student_certificates').select('student_id,rank').eq('revoked', false); medals = {};
    (c.data || []).forEach(function (x) { var m = medals[x.student_id] = medals[x.student_id] || [0, 0, 0, 0]; m[x.rank] = (m[x.rank] || 0) + 1; });
  }
  async function board() {
    await loadStudents(); drawBoard(true);
  }
  function drawBoard(full) {
    var stages = Array.from(new Set(students.map(function (s) { return String(s.stage).trim(); }))).sort();
    if (!stageFilter && stages.length) stageFilter = stages[0];
    if (full) {
      body().innerHTML = '<div class="grid grid-cols-1 sm:grid-cols-3 gap-2"><select id="cp-stage" onchange="CompeteAdmin.setStage(this.value)" class="' + inp + '">' +
        stages.map(function (s) { return '<option value="' + E(s) + '"' + (s === stageFilter ? ' selected' : '') + '>' + E(sn(s)) + '</option>'; }).join('') + '</select>' +
        '<input id="cp-q" oninput="CompeteAdmin.setQ(this.value)" placeholder="بحث باسم الطالب أو كوده" class="' + inp + '">' +
        '<button onclick="CompeteAdmin.resetAll()" class="' + btn + 'bg-red-50 text-red-600 border border-red-200">تصفير نقاط الأسبوع للجميع</button></div>' +
        '<div class="overflow-x-auto rounded-2xl border border-gray-100"><table class="w-full text-right text-xs font-semibold whitespace-nowrap min-w-[560px]"><thead class="bg-slate-800 text-amber-300"><tr><th class="p-3">#</th><th class="p-3">الطالب</th><th class="p-3">الأسبوع</th><th class="p-3">الإجمالي</th><th class="p-3">أوسمة</th><th class="p-3 text-center">إجراءات</th></tr></thead><tbody id="cp-rows"></tbody></table></div>' +
        '<p class="text-[11px] text-gray-500 font-bold">التعديل بيغيّر نقاط الأسبوع فقط (بيظهر في سجل التعديلات تحت). النقاط الإجمالية بتتحسب أوتوماتيك من الامتحانات والمشاهدة.</p>' +
        '<div><div class="text-xs font-black text-slate-700 mb-2">آخر تعديلات النقاط</div><div id="cp-log" class="text-[11px] font-bold text-gray-600 space-y-1"></div></div>';
    }
    var q = nameQ.trim().toLowerCase();
    var list = students.filter(function (s) { return String(s.stage).trim() === stageFilter && (!q || (s.full_name || '').toLowerCase().indexOf(q) > -1 || String(s.student_code || '').toLowerCase().indexOf(q) > -1); })
      .sort(function (a, b) { return b.weekly_points - a.weekly_points || b.total_points - a.total_points; }).slice(0, 100);
    document.getElementById('cp-rows').innerHTML = list.length ? list.map(function (s, i) {
      var m = medals[s.id] || [0, 0, 0, 0], md = (m[1] ? '🥇' + m[1] + ' ' : '') + (m[2] ? '🥈' + m[2] + ' ' : '') + (m[3] ? '🥉' + m[3] : '');
      return '<tr class="border-t border-gray-100"><td class="p-3 text-gray-400">' + (i + 1) + '</td><td class="p-3 font-black text-slate-800">' + E(s.full_name) + '</td><td class="p-3 font-black text-emerald-600">' + s.weekly_points + '</td><td class="p-3">' + s.total_points + '</td><td class="p-3">' + (md || '-') + '</td>' +
        '<td class="p-3 text-center"><button onclick="CompeteAdmin.adjust(\'' + s.id + '\')" class="' + btn + 'bg-amber-100 text-amber-800 ml-1">تعديل</button><button onclick="CompeteAdmin.zero(\'' + s.id + '\')" class="' + btn + 'bg-gray-100 text-gray-700">تصفير</button></td></tr>';
    }).join('') : '<tr><td colspan="6" class="p-6 text-center text-gray-400">لا يوجد طلاب</td></tr>';
    if (full) loadLog();
  }
  async function loadLog() {
    var r = await _supabase.from('points_adjustments').select('delta,reason,created_at,student_id').order('created_at', { ascending: false }).limit(8);
    var nm = {}; students.forEach(function (s) { nm[s.id] = s.full_name; });
    var el = document.getElementById('cp-log'); if (!el) return;
    el.innerHTML = (r.data || []).length ? r.data.map(function (x) { return '<div>' + new Date(x.created_at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' }) + ' • ' + E(nm[x.student_id] || '') + ' • <span class="' + (x.delta > 0 ? 'text-emerald-600' : 'text-red-500') + '" dir="ltr">' + (x.delta > 0 ? '+' : '') + x.delta + '</span>' + (x.reason ? ' • ' + E(x.reason) : '') + '</div>'; }).join('') : '<div class="text-gray-400">لا توجد تعديلات</div>';
  }
  async function doAdjust(id, delta, reason) {
    var r = await _supabase.rpc('admin_adjust_weekly', { p_student: id, p_delta: delta, p_reason: reason || null });
    if (r.error) return err(r.error);
    showNotification('تم تعديل النقاط', 'success'); await loadStudents(); drawBoard(true);
  }

  // ===== الأرشفة =====
  async function archive() {
    previewed = false;
    body().innerHTML = '<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-[11px] font-bold text-amber-800 leading-relaxed">الأرشفة بتاخد أعلى ' + settings.archive_top_n + ' في كل مرحلة (بحد أدنى ' + settings.min_points + ' نقطة)، وتطلّع شهادات لأول ' + settings.cert_top + '، وتبعت إشعار للفائزين، وبعدها نقاط الأسبوع للجميع بتتصفّر. اضغط معاينة الأول.</div>' +
      '<div class="flex flex-wrap gap-2"><button onclick="CompeteAdmin.preview()" class="' + btn + 'bg-slate-800 text-white">👁 معاينة الأرشفة</button><button id="cp-do" disabled onclick="CompeteAdmin.doArchive()" class="' + btn + 'bg-amber-500 text-slate-950 opacity-40">🗂 أرشفة وإصدار الشهادات</button></div>' +
      '<div id="cp-prev"></div><div><div class="text-xs font-black text-slate-700 mb-2">سجل الأرشفة السابقة</div><div id="cp-hist" class="text-[11px] font-bold text-gray-600 space-y-1"></div></div>';
    var h = await _supabase.from((window.isLimitedAdmin && window.isLimitedAdmin()) ? 'admin_honor_roll_archives' : 'honor_roll_archives').select('archived_at,week_number,year,rank,student_name,stage').order('archived_at', { ascending: false }).limit(400);
    var g = {}; (h.data || []).forEach(function (x) { var k = x.archived_at; (g[k] = g[k] || { w: x.week_number, y: x.year, n: 0 }).n++; });
    var ks = Object.keys(g).slice(0, 10);
    document.getElementById('cp-hist').innerHTML = ks.length ? ks.map(function (k) { return '<div>' + new Date(k).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' }) + ' • أسبوع ' + g[k].w + '/' + g[k].y + ' • ' + g[k].n + ' طالب</div>'; }).join('') : '<div class="text-gray-400">لا توجد أرشفة سابقة</div>';
  }

  // ===== الشهادات =====
  var pick = {};
  function picker(id, label) {
    return '<div><label class="text-[11px] font-black text-gray-500">' + label + '</label><input id="' + id + '-q" oninput="CompeteAdmin.find(\'' + id + '\',this.value)" placeholder="اكتب اسم الطالب أو كوده" class="' + inp + '"><div id="' + id + '-r" class="mt-1 space-y-1"></div><div id="' + id + '-s" class="text-[11px] font-black text-emerald-700 mt-1"></div></div>';
  }
  async function certs() {
    var a = await _supabase.from('student_certificates').select('*').order('issued_at', { ascending: false }).limit(1000);
    var b = await _supabase.from('course_certificates').select('*').order('issued_at', { ascending: false }).limit(1000);
    var cs = await _supabase.from('courses').select('id,title').order('title');
    certsAll = (a.data || []).map(function (x) { x._k = 'e'; return x; }).concat((b.data || []).map(function (x) { x._k = 'c'; return x; }))
      .sort(function (x, y) { return new Date(y.issued_at) - new Date(x.issued_at); });
    pick = {};
    body().innerHTML = '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2"><input id="cf-q" oninput="CompeteAdmin.drawCerts()" placeholder="بحث: اسم / رقم شهادة" class="' + inp + ' col-span-2 sm:col-span-1">' +
      '<select id="cf-t" onchange="CompeteAdmin.drawCerts()" class="' + inp + '"><option value="">كل الأنواع</option><option value="e">شهادة تفوق</option><option value="c">إتمام كورس</option></select>' +
      '<select id="cf-s" onchange="CompeteAdmin.drawCerts()" class="' + inp + '"><option value="">كل الحالات</option><option value="ok">سارية</option><option value="rev">ملغاة</option></select>' +
      '<select id="cf-g" onchange="CompeteAdmin.drawCerts()" class="' + inp + '"><option value="">كل المراحل</option>' + Array.from(new Set(certsAll.map(function (x) { return String(x.stage || '').trim(); }).filter(Boolean))).map(function (s) { return '<option value="' + E(s) + '">' + E(sn(s)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="overflow-x-auto rounded-2xl border border-gray-100"><table class="w-full text-right text-xs font-semibold whitespace-nowrap min-w-[640px]"><thead class="bg-slate-800 text-amber-300"><tr><th class="p-3">الرقم</th><th class="p-3">الطالب</th><th class="p-3">النوع</th><th class="p-3">التفاصيل</th><th class="p-3">الحالة</th><th class="p-3 text-center">إجراءات</th></tr></thead><tbody id="cf-rows"></tbody></table></div><div id="cf-count" class="text-[11px] text-gray-400 font-bold"></div>' +
      '<div class="grid grid-cols-1 lg:grid-cols-2 gap-3 mt-2">' +
      '<div class="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 space-y-2"><div class="text-xs font-black text-emerald-800">➕ إصدار شهادة إتمام كورس يدويًا</div>' + picker('mc', 'الطالب') +
      '<div><label class="text-[11px] font-black text-gray-500">الكورس</label><select id="mc-course" class="' + inp + '">' + (cs.data || []).map(function (c) { return '<option value="' + c.id + '">' + E(c.title) + '</option>'; }).join('') + '</select></div>' +
      '<button onclick="CompeteAdmin.issueCourse()" class="' + btn + 'bg-emerald-600 text-white w-full">إصدار الشهادة</button></div>' +
      '<div class="bg-amber-50/60 border border-amber-100 rounded-2xl p-4 space-y-2"><div class="text-xs font-black text-amber-800">➕ إصدار شهادة تفوق يدويًا (الأسبوع الحالي)</div>' + picker('me', 'الطالب') +
      '<div><label class="text-[11px] font-black text-gray-500">المركز</label><select id="me-rank" class="' + inp + '"><option value="1">الأول</option><option value="2">الثاني</option><option value="3">الثالث</option></select></div>' +
      '<button onclick="CompeteAdmin.issueExc()" class="' + btn + 'bg-amber-500 text-slate-950 w-full">إصدار الشهادة</button></div></div>';
    drawCerts();
  }
  function drawCerts() {
    var q = (document.getElementById('cf-q').value || '').trim().toLowerCase(), t = document.getElementById('cf-t').value, s = document.getElementById('cf-s').value, g = document.getElementById('cf-g').value;
    var list = certsAll.filter(function (x) {
      return (!t || x._k === t) && (!s || (s === 'rev') === !!x.revoked) && (!g || String(x.stage || '').trim() === g) &&
        (!q || (x.student_name || '').toLowerCase().indexOf(q) > -1 || String(x.cert_no).toLowerCase().indexOf(q) > -1);
    });
    document.getElementById('cf-count').textContent = list.length + ' شهادة';
    document.getElementById('cf-rows').innerHTML = list.slice(0, 200).map(function (x) {
      var i = certsAll.indexOf(x), det = x._k === 'e' ? ('المركز ' + Cert.rankName(x.rank) + ' • أسبوع ' + x.week_number + '/' + x.year) : (E(x.course_title) + ' • متوسط ' + (x.avg_score || 0) + '%');
      return '<tr class="border-t border-gray-100"><td class="p-3 font-black ' + (x._k === 'e' ? 'text-amber-600' : 'text-emerald-600') + '" dir="ltr">' + E(x.cert_no) + '</td><td class="p-3 font-black text-slate-800">' + E(x.student_name) + '</td><td class="p-3">' + (x._k === 'e' ? '🏆 تفوق' : '🎓 إتمام كورس') + '</td><td class="p-3 text-gray-600">' + det + '</td>' +
        '<td class="p-3 font-black ' + (x.revoked ? 'text-red-500' : 'text-emerald-600') + '">' + (x.revoked ? 'ملغاة' : 'سارية') + '</td><td class="p-3 text-center"><button onclick="CompeteAdmin.view(' + i + ')" class="' + btn + 'bg-amber-100 text-amber-800 ml-1">عرض / طباعة</button><button onclick="CompeteAdmin.toggle(' + i + ')" class="' + btn + 'bg-gray-100 text-gray-700">' + (x.revoked ? 'تفعيل' : 'إلغاء') + '</button></td></tr>';
    }).join('') || '<tr><td colspan="6" class="p-6 text-center text-gray-400">لا توجد شهادات مطابقة</td></tr>';
  }

  // ===== الإعدادات =====
  function settings_() {
    var f = function (id, label, v, min, max, hint) { return '<div><label class="text-xs font-black text-slate-700">' + label + '</label><input id="' + id + '" type="number" min="' + min + '" max="' + max + '" value="' + v + '" class="' + inp + '"><div class="text-[10px] text-gray-400 font-bold mt-0.5">' + hint + '</div></div>'; };
    body().innerHTML = '<div class="grid grid-cols-1 sm:grid-cols-3 gap-3">' + f('st-top', 'عدد المؤرشفين في كل مرحلة', settings.archive_top_n, 3, 50, 'من 3 إلى 50 (الحالي الافتراضي 10)') +
      f('st-cert', 'عدد الفائزين بالشهادات', settings.cert_top, 1, 3, 'من 1 إلى 3 (الافتراضي 3)') + f('st-min', 'أقل نقاط أسبوعية للدخول', settings.min_points, 1, 100000, 'الافتراضي 1 (أي نقطة)') + '</div>' +
      '<button onclick="CompeteAdmin.saveSettings()" class="' + btn + 'bg-emerald-600 text-white">حفظ الإعدادات</button>' +
      '<p class="text-[11px] text-gray-500 font-bold">الإعدادات بتطبق عند الأرشفة القادمة والمعاينة. نظام نقاط الطالب نفسه (امتحانات/مشاهدة) ثابت.</p>';
  }

  window.CompeteAdmin = {
    go: show, drawCerts: drawCerts,
    setStage: function (v) { stageFilter = v; drawBoard(false); }, setQ: function (v) { nameQ = v; drawBoard(false); },
    adjust: async function (id) {
      var v = prompt('اكتب عدد النقاط للإضافة (مثال 10) أو للخصم (مثال -5) من نقاط الأسبوع:'); if (v == null) return;
      var d = parseInt(String(v).replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); }), 10); if (!d) return showNotification('رقم غير صحيح', 'error');
      var why = prompt('السبب (اختياري):') || ''; doAdjust(id, d, why);
    },
    zero: async function (id) { var s = students.filter(function (x) { return x.id === id; })[0]; if (!s || !s.weekly_points) return showNotification('نقاط الأسبوع صفر بالفعل', 'amber'); if (!confirm('تصفير نقاط الأسبوع للطالب ' + s.full_name + '؟')) return; doAdjust(id, -s.weekly_points, 'تصفير'); },
    resetAll: async function () { if (!confirm('تصفير نقاط الأسبوع لكل الطلاب من غير أرشفة ولا شهادات؟ لو عايز أرشفة استخدم تبويب الأرشفة.')) return; var r = await _supabase.rpc('admin_reset_weekly_all'); if (r.error) return err(r.error); showNotification('تم التصفير (' + r.data + ' طالب)', 'success'); await loadStudents(); drawBoard(true); },
    preview: async function () {
      var r = await _supabase.rpc('admin_preview_week'); if (r.error) return err(r.error);
      var rows = r.data || [], el = document.getElementById('cp-prev'), n = rows.filter(function (x) { return x.gets_cert; }).length;
      previewed = rows.length > 0; var b = document.getElementById('cp-do'); b.disabled = !previewed; b.style.opacity = previewed ? 1 : .4;
      if (!rows.length) { el.innerHTML = '<div class="p-4 text-center text-gray-400 text-xs font-bold">لا يوجد طلاب بنقاط أسبوعية كافية للأرشفة</div>'; return; }
      el.innerHTML = '<div class="text-xs font-black text-slate-700 my-2">هيتم أرشفة ' + rows.length + ' طالب وإصدار ' + n + ' شهادة:</div><div class="overflow-x-auto rounded-2xl border border-gray-100"><table class="w-full text-right text-xs font-semibold whitespace-nowrap"><thead class="bg-slate-800 text-amber-300"><tr><th class="p-3">المرحلة</th><th class="p-3">المركز</th><th class="p-3">الطالب</th><th class="p-3">النقاط</th><th class="p-3">شهادة</th></tr></thead><tbody>' +
        rows.map(function (x) { return '<tr class="border-t border-gray-100"><td class="p-3">' + E(sn(x.stage)) + '</td><td class="p-3 font-black">' + x.rank + '</td><td class="p-3 font-black text-slate-800">' + E(x.full_name) + '</td><td class="p-3 text-emerald-600 font-black">' + x.weekly_points + '</td><td class="p-3">' + (x.gets_cert ? '🏆' : '-') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    },
    doArchive: async function () {
      if (!previewed) return showNotification('اعمل معاينة الأول', 'amber');
      if (!confirm('تأكيد الأرشفة؟ هتصدر الشهادات وتبعت الإشعارات وتصفّر نقاط الأسبوع للجميع. مفيش رجوع.')) return;
      var r = await _supabase.rpc('admin_archive_week'); if (r.error) return err(r.error);
      showNotification('تمت الأرشفة: ' + (r.data.archived || 0) + ' طالب، ' + (r.data.certificates || 0) + ' شهادة', 'success'); show('archive');
    },
    find: async function (id, q) {
      q = (q || '').trim(); var el = document.getElementById(id + '-r'); if (q.length < 2) { el.innerHTML = ''; return; }
      var safe = q.replace(/[%,()*]/g, ' ');
      var r = await _supabase.from('profiles').select('id,full_name,student_code,stage').or('full_name.ilike.%' + safe + '%,student_code.ilike.%' + safe + '%').limit(6);
      window.__cpFound = window.__cpFound || {}; (r.data || []).forEach(function (s) { window.__cpFound[s.id] = s; });
      el.innerHTML = (r.data || []).map(function (s) { return '<button type="button" onclick="CompeteAdmin.choose(\'' + id + '\',\'' + s.id + '\')" class="block w-full text-right bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs font-bold hover:bg-emerald-50">' + E(s.full_name) + ' <span class="text-gray-400">' + E(sn(s.stage) || '') + '</span></button>'; }).join('');
    },
    choose: function (id, sid) { pick[id] = sid; var s = window.__cpFound[sid]; document.getElementById(id + '-r').innerHTML = ''; document.getElementById(id + '-s').textContent = '✔ ' + s.full_name; },
    issueCourse: async function () {
      if (!pick.mc) return showNotification('اختار الطالب الأول', 'amber');
      var cid = document.getElementById('mc-course').value; if (!confirm('إصدار شهادة إتمام الكورس للطالب المختار بدون التحقق من تقدمه؟')) return;
      var r = await _supabase.rpc('admin_issue_course_cert', { p_student: pick.mc, p_course: Number(cid) });
      if (r.error) return err({ message: /exists/.test(r.error.message) ? 'الطالب معاه شهادة لنفس الكورس بالفعل' : r.error.message });
      showNotification('تم إصدار الشهادة وإرسال إشعار للطالب', 'success'); show('certs');
    },
    issueExc: async function () {
      if (!pick.me) return showNotification('اختار الطالب الأول', 'amber');
      if (!confirm('إصدار شهادة تفوق للطالب المختار؟')) return;
      var r = await _supabase.rpc('admin_issue_excellence_cert', { p_student: pick.me, p_rank: Number(document.getElementById('me-rank').value) });
      if (r.error) return err({ message: /exists/.test(r.error.message) ? 'الطالب معاه شهادة تفوق في الأسبوع ده بالفعل' : r.error.message });
      showNotification('تم إصدار الشهادة وإرسال إشعار للطالب', 'success'); show('certs');
    },
    view: function (i) { var x = certsAll[i]; if (x._k === 'e') Cert.open(x); else CourseCert.open(x); },
    toggle: async function (i) {
      var x = certsAll[i], rev = !x.revoked; if (rev && !confirm('إلغاء الشهادة؟ الطالب مش هيشوفها وصفحة التحقق هتبين إنها ملغاة.')) return;
      var r = await _supabase.from(x._k === 'e' ? 'student_certificates' : 'course_certificates').update({ revoked: rev }).eq('id', x.id); if (r.error) return err(r.error);
      x.revoked = rev; drawCerts(); showNotification(rev ? 'تم الإلغاء' : 'تم التفعيل', 'success');
    },
    saveSettings: async function () {
      var v = { archive_top_n: +document.getElementById('st-top').value, cert_top: +document.getElementById('st-cert').value, min_points: +document.getElementById('st-min').value };
      var r = await _supabase.from('competition_settings').update(v).eq('id', 1); if (r.error) return err({ message: 'قيم غير مسموحة، راجع الحدود' });
      showNotification('تم حفظ الإعدادات', 'success');
    }
  };
})();
