/* قسم "الإحصائيات" في لوحة الأدمن: أرقام + رسوم بيانية + فلتر تاريخ + تصدير CSV (يفتح في Excel)
   كل الحسابات في السيرفر (admin_stats) والمتصفح بيعرض بس. */
(function () {
  var E = function (s) { return (typeof escapeHtml === 'function' ? escapeHtml : function (x) { return String(x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); })(s == null ? '' : String(s)); };
  var SECS = [['over', '📊 نظرة عامة'], ['stu', '👥 الطلاب'], ['sub', '💰 الاشتراكات'], ['watch', '🎬 المشاهدة'], ['exam', '📝 الامتحانات'], ['comp', '🏆 المنافسة'], ['comm', '💬 التواصل'], ['fu', '🎯 متابعة']];
  var cur = 'over', data = null, from = null, to = null, preset = '30', busy = false;
  var btn = 'px-3 py-2 rounded-xl text-[11px] sm:text-xs font-black active:scale-95 transition-all whitespace-nowrap ';
  var card = 'bg-white border border-gray-100 rounded-2xl p-4 shadow-sm';
  var NAMES = { vodafone: 'فودافون كاش', etisalat: 'اتصالات كاش' };
  var REASONS = { low_score: ['درجات ضعيفة', 'bg-red-50 text-red-600'], inactive: ['منقطع عن المنصة', 'bg-amber-50 text-amber-700'], low_watch: ['مشاهدة ضعيفة', 'bg-blue-50 text-blue-700'] };

  function iso(d) { var m = d.getMonth() + 1, dd = d.getDate(); return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function fmt(n) { n = Number(n) || 0; return n.toLocaleString('en-US'); }
  function money(n) { return fmt(Math.round(Number(n) || 0)) + ' ج.م'; }
  function pct(a, b) { return b > 0 ? Math.round(100 * a / b) : 0; }
  function body() { return document.getElementById('stats-body'); }
  function err(e) { showNotification((e && e.message) || 'حصل خطأ', 'error'); }

  function setPreset(p) {
    preset = p; var t = new Date();
    if (p === 'all') { from = null; to = iso(t); }
    else if (p === 'year') { from = iso(new Date(t.getFullYear(), 0, 1)); to = iso(t); }
    else if (p === 'custom') { return; }
    else { from = iso(addDays(t, -(Number(p) - 1))); to = iso(t); }
  }

  window.loadStatsPanel = async function () {
    var p = document.getElementById('panel-stats'); if (!p) return;
    if (!document.getElementById('stats-body')) {
      p.innerHTML = '<div class="border-b border-gray-100 pb-4"><h2 class="text-lg sm:text-xl font-black text-slate-800 flex items-center gap-2">📊 إحصائيات المنصة</h2>' +
        '<p class="text-xs text-gray-500 font-semibold mt-1">كل بيانات المنصة في مكان واحد. اختار الفترة وشوف الأرقام، وتقدر تصدّر أي قسم أو التقرير كله (CSV يفتح في Excel).</p></div>' +
        '<div id="stats-filters" class="space-y-2"></div><div id="stats-tabs" class="flex gap-1.5 overflow-x-auto pb-1"></div><div id="stats-body" class="space-y-4"></div>';
      if (!to) setPreset('30');
    }
    drawFilters(); drawTabs(); await reload();
  };

  function drawFilters() {
    var chips = [['7', '7 أيام'], ['30', '30 يوم'], ['90', '90 يوم'], ['year', 'هذه السنة'], ['all', 'الكل'], ['custom', 'مخصص']];
    var h = '<div class="flex flex-wrap gap-1.5 items-center">' + chips.map(function (c) {
      return '<button onclick="StatsAdmin.preset(\'' + c[0] + '\')" class="' + btn + (preset === c[0] ? 'bg-slate-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200') + '">' + c[1] + '</button>';
    }).join('') + '<button onclick="StatsAdmin.exportAll()" class="' + btn + 'bg-emerald-600 text-white mr-auto">⬇ تصدير التقرير كامل</button></div>';
    if (preset === 'custom') {
      var inp = 'px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold';
      h += '<div class="flex flex-wrap gap-2 items-center text-xs font-bold text-gray-600">من <input type="date" id="st-from" value="' + (from || '') + '" class="' + inp + '"> إلى <input type="date" id="st-to" value="' + (to || '') + '" class="' + inp + '"> <button onclick="StatsAdmin.applyCustom()" class="' + btn + 'bg-emerald-600 text-white">تطبيق</button></div>';
    }
    document.getElementById('stats-filters').innerHTML = h;
  }
  function drawTabs() {
    document.getElementById('stats-tabs').innerHTML = SECS.map(function (t) {
      return '<button onclick="StatsAdmin.go(\'' + t[0] + '\')" class="' + btn + (t[0] === cur ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200') + '">' + t[1] + '</button>';
    }).join('');
  }
  async function reload() {
    if (busy) return; busy = true;
    body().innerHTML = '<div class="p-10 text-center text-gray-400 font-bold text-xs"><i class="fa-solid fa-spinner animate-spin"></i> جاري حساب الإحصائيات...</div>';
    try {
      var r = await _supabase.rpc('admin_stats', { p_from: from, p_to: to });
      if (r.error) throw r.error;
      data = r.data; if (!from) { /* الكل */ }
      render();
    } catch (e) { body().innerHTML = '<div class="p-6 text-center text-red-500 font-bold text-xs">تعذر التحميل: ' + E(e.message) + '</div>'; }
    busy = false;
  }
  function render() {
    if (!data) return; drawTabs();
    var f = { over: over, stu: stu, sub: sub, watch: watch, exam: exam, comp: comp, comm: comm, fu: fu }[cur];
    body().innerHTML = f();
  }

  // ===== مكونات العرض =====
  function delta(c, p) {
    c = Number(c) || 0; p = Number(p) || 0;
    if (!p && !c) return '<span class="text-[10px] font-bold text-gray-400">بدون تغيير</span>';
    if (!p) return '<span class="text-[10px] font-black text-emerald-600">جديد ▲</span>';
    var d = Math.round(100 * (c - p) / p);
    return '<span class="text-[10px] font-black ' + (d >= 0 ? 'text-emerald-600' : 'text-red-500') + '">' + (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '% عن الفترة السابقة</span>';
  }
  function kpi(label, val, sub, icon) {
    return '<div class="' + card + '"><div class="flex items-center justify-between"><span class="text-[11px] font-bold text-gray-500">' + label + '</span><span class="text-base">' + (icon || '') + '</span></div><div class="text-xl sm:text-2xl font-black text-slate-900 mt-1">' + val + '</div><div class="mt-0.5">' + (sub || '') + '</div></div>';
  }
  function box(title, inner, extra) { return '<div class="' + card + '"><div class="flex items-center justify-between mb-3 gap-2"><h3 class="text-sm font-black text-slate-800">' + title + '</h3>' + (extra || '') + '</div>' + inner + '</div>'; }
  function expBtn(key) { return '<button onclick="StatsAdmin.exp(\'' + key + '\')" class="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600 text-[10px] font-black hover:bg-gray-200">⬇ CSV</button>'; }
  function empty(t) { return '<div class="p-5 text-center text-xs font-bold text-gray-400">' + (t || 'لا توجد بيانات في هذه الفترة') + '</div>'; }
  function hbars(rows, color, suffix) {
    var mx = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([1]));
    if (!rows.length) return empty();
    return '<div class="space-y-2">' + rows.map(function (r) {
      return '<div><div class="flex justify-between gap-2 text-[11px] font-bold text-gray-700 mb-0.5"><span class="truncate">' + E(r.l) + '</span><span class="shrink-0 text-slate-900">' + fmt(r.v) + (suffix || '') + (r.x ? ' <span class="text-gray-400">' + r.x + '</span>' : '') + '</span></div><div class="h-2 bg-gray-100 rounded-full overflow-hidden"><div class="h-2 rounded-full" style="width:' + Math.max(2, Math.round(100 * r.v / mx)) + '%;background:' + (color || '#059669') + '"></div></div></div>';
    }).join('') + '</div>';
  }

  var WA_SIGN = '\nمع تحيات مستر مجدي شافعي\nمنصة العلم والإيمان';
  function waNum(raw) {
    if (window.ParentReport && ParentReport.normalizePhone) return ParentReport.normalizePhone(raw);
    var d = String(raw || '').replace(/[^0-9]/g, '');
    if (/^01[0125]\d{8}$/.test(d)) return '20' + d.slice(1);
    return /^201[0125]\d{8}$/.test(d) ? d : null;
  }
  function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || 'الطالب'; }
  function waMsg(s, who) {
    var full = String(s.full_name || '').trim(), fn = firstName(full), isP = who === 'parent';
    var score = s.n_res && s.avg_score != null ? Math.round(Number(s.avg_score)) : null;
    var watch = s.avg_watch != null && s.avg_watch !== '' ? Math.round(Number(s.avg_watch)) : null;
    var hi = isP ? 'السلام عليكم ورحمة الله وبركاته، أستاذ/ة ولي أمر الطالب ' + full + '.\nمعاكم مستر مجدي شافعي من منصة العلم والإيمان.\n' : 'السلام عليكم يا ' + fn + '، معاك مستر مجدي شافعي من منصة العلم والإيمان.\n';
    var body;
    if (s.reason === 'low_score') {
      body = isP ? 'حبيت أطمنكم على مستوى ' + fn + (score != null ? '، متوسط درجاته في امتحانات المنصة ' + score + '% وده أقل من المطلوب' : ', درجاته في الامتحانات أقل من المطلوب') + '، وبإذن الله بالمتابعة والمراجعة هيتحسن. يا ريت تشجعوه يراجع الدروس ويحل الامتحانات تاني، وأنا تحت أمركم لو محتاجين أي توضيح.'
        : 'لاحظت إن درجاتك في الامتحانات' + (score != null ? ' (متوسطك ' + score + '%)' : '') + ' أقل من مستواك الحقيقي، ومعنديش شك إنك تقدر تتحسن. راجع الدروس اللي صعبة عليك وحل الامتحانات تاني، ولو في أي جزء مش واضح ابعتلي وأنا أساعدك.';
    } else if (s.reason === 'inactive') {
      body = isP ? 'لاحظت إن ' + fn + ' مدخلش المنصة بقاله فترة' + (s.last_active_date ? ' (آخر دخول ' + s.last_active_date + ')' : '') + '، وحبيت أطمن عليه. يا ريت تشجعوه يرجع يتابع المحاضرات علشان ما يتراكمش عليه المنهج، ولو في أي مشكلة بتمنعه من الدخول أو المذاكرة عرّفوني وأنا أساعد.'
        : 'واحشتنا يا ' + fn + '! لاحظت إنك مدخلتش المنصة بقالك فترة' + (s.last_active_date ? ' (آخر دخول ' + s.last_active_date + ')' : '') + '. ارجع كمّل المحاضرات علشان ما يتراكمش عليك المنهج، ولو في أي مشكلة في الدخول أو المذاكرة قولي وأنا أساعدك.';
    } else {
      body = isP ? 'لاحظت إن نسبة مشاهدة ' + fn + ' للمحاضرات' + (watch != null ? ' (حوالي ' + watch + '%)' : '') + ' قليلة، وده بيأثر على مستواه. يا ريت تشجعوه يكمّل المحاضرات للآخر، وأنا تحت أمركم لو محتاجين أي مساعدة.'
        : 'لاحظت إنك بتشوف المحاضرات ومبتكمّلهاش للآخر' + (watch != null ? ' (متوسط مشاهدتك حوالي ' + watch + '%)' : '') + '. كمّل كل محاضرة للآخر لأن الشرح كله مترابط، ولو في جزء مش واضح ابعتلي وأنا أشرحه لك.';
    }
    return hi + body + '\n' + WA_SIGN.trim();
  }
  window.StatsWA = { msg: waMsg, num: waNum };
  function waBtn(s, who) {
    var raw = who === 'parent' ? s.parent_phone : s.student_phone, num = waNum(raw), lbl = who === 'parent' ? 'ولي الأمر' : 'الطالب';
    var base = 'inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black ';
    if (!num) return '<button disabled title="لا يوجد رقم صالح" class="' + base + 'bg-gray-100 text-gray-400 cursor-not-allowed"><i class="fa-brands fa-whatsapp"></i> ' + lbl + '</button>';
    return '<a href="https://wa.me/' + num + '?text=' + encodeURIComponent(waMsg(s, who)) + '" target="_blank" rel="noopener" title="يفتح واتساب برسالة جاهزة، الإرسال بإيدك" class="' + base + 'bg-green-600 text-white hover:bg-green-700"><i class="fa-brands fa-whatsapp"></i> ' + lbl + '</a>';
  }
  function table(head, rows, empt) {
    if (!rows.length) return empty(empt);
    return '<div class="overflow-x-auto -mx-1"><table class="w-full text-right text-[11px] sm:text-xs"><thead><tr class="text-gray-400 font-bold border-b border-gray-100">' + head.map(function (h) { return '<th class="py-2 px-2 whitespace-nowrap">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr class="border-b border-gray-50 hover:bg-gray-50/60">' + r.map(function (c, i) { return '<td class="py-2 px-2 font-semibold text-slate-700 ' + (i === 0 ? '' : 'whitespace-nowrap') + '">' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function bucket(series) {
    var n = series.length, mode = n > 400 ? 'month' : n > 120 ? 'week' : 'day';
    if (mode === 'day') return series.map(function (s) { return Object.assign({ label: s.d.slice(5) }, s); });
    var map = {}, order = [];
    series.forEach(function (s) {
      var d = new Date(s.d + 'T00:00:00'), key;
      if (mode === 'month') key = s.d.slice(0, 7); else { var w = new Date(d); w.setDate(d.getDate() - ((d.getDay() + 1) % 7)); key = iso(w); }
      if (!map[key]) { map[key] = { d: key, label: mode === 'month' ? key : key.slice(5), stu: 0, subs: 0, rev: 0, exams: 0, chat: 0, watch: 0 }; order.push(key); }
      ['stu', 'subs', 'rev', 'exams', 'chat', 'watch'].forEach(function (k) { map[key][k] += Number(s[k]) || 0; });
    });
    return order.map(function (k) { return map[k]; });
  }
  function chart(series, defs, type) {
    var W = 640, H = 190, pl = 34, pr = 8, pt = 10, pb = 22, n = series.length;
    if (!n) return empty();
    var mx = 1; series.forEach(function (s) { defs.forEach(function (d) { mx = Math.max(mx, Number(s[d.k]) || 0); }); });
    var step = Math.pow(10, Math.floor(Math.log10(mx))); mx = Math.ceil(mx / step) * step; if (mx / step < 3) mx = Math.ceil(mx / (step / 2)) * (step / 2);
    var iw = W - pl - pr, ih = H - pt - pb;
    function X(i) { return pl + (n === 1 ? iw / 2 : i * iw / (n - 1)); }
    function Y(v) { return pt + ih - (Number(v) || 0) * ih / mx; }
    var g = '';
    for (var i = 0; i <= 4; i++) { var y = pt + ih * i / 4; g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#e2e8f0" stroke-width="1"/><text x="' + (pl - 5) + '" y="' + (y + 3) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + fmt(Math.round(mx * (4 - i) / 4)) + '</text>'; }
    var body_ = '';
    if (type === 'bars') {
      var bw = Math.max(2, Math.min(22, iw / n * 0.7));
      series.forEach(function (s, i) { var d = defs[0], h = (Number(s[d.k]) || 0) * ih / mx; body_ += '<rect x="' + (X(i) - bw / 2) + '" y="' + (pt + ih - h) + '" width="' + bw + '" height="' + h + '" rx="2" fill="' + d.c + '"/>'; });
    } else {
      defs.forEach(function (d) {
        var pts = series.map(function (s, i) { return X(i) + ',' + Y(s[d.k]); }).join(' ');
        body_ += '<polygon points="' + pl + ',' + (pt + ih) + ' ' + pts + ' ' + X(n - 1) + ',' + (pt + ih) + '" fill="' + d.c + '" opacity=".08"/><polyline points="' + pts + '" fill="none" stroke="' + d.c + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
      });
    }
    var lab = '', every = Math.ceil(n / 7);
    series.forEach(function (s, i) { if (i % every === 0) lab += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="9" fill="#94a3b8">' + E(s.label) + '</text>'; });
    var legend = defs.map(function (d) { return '<span class="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500"><i style="width:9px;height:9px;border-radius:3px;background:' + d.c + ';display:inline-block"></i>' + d.n + '</span>'; }).join(' ');
    return '<div class="flex flex-wrap gap-3 mb-1">' + legend + '</div><svg viewBox="0 0 ' + W + ' ' + H + '" class="w-full" style="direction:ltr">' + g + body_ + lab + '</svg>';
  }
  function donut(parts) {
    var tot = parts.reduce(function (a, p) { return a + p.v; }, 0) || 1, acc = 0, stops = [];
    parts.forEach(function (p) { var a = acc / tot * 100, b = (acc + p.v) / tot * 100; stops.push(p.c + ' ' + a + '% ' + b + '%'); acc += p.v; });
    return '<div class="flex items-center gap-4"><div style="width:110px;height:110px;border-radius:50%;background:conic-gradient(' + stops.join(',') + ');flex-shrink:0;position:relative"><div style="position:absolute;inset:22px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:14px;color:#0f172a">' + fmt(tot) + '</div></div><div class="space-y-1.5 text-[11px] font-bold text-gray-700">' +
      parts.map(function (p) { return '<div class="flex items-center gap-2"><i style="width:10px;height:10px;border-radius:3px;background:' + p.c + ';display:inline-block"></i>' + p.l + ': <span class="text-slate-900">' + fmt(p.v) + '</span> <span class="text-gray-400">(' + pct(p.v, tot) + '%)</span></div>'; }).join('') + '</div></div>';
  }

  // ===== الأقسام =====
  function over() {
    var k = data.kpi, p = data.kpi_prev, s = bucket(data.series);
    var cum = data.students_before, cs = s.map(function (x) { cum += x.stu; return Object.assign({}, x, { cum: cum }); });
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' +
      kpi('إيرادات الفترة', money(k.revenue), delta(k.revenue, p.revenue), '💰') +
      kpi('اشتراكات جديدة', fmt(k.new_subs), delta(k.new_subs, p.new_subs), '🎟️') +
      kpi('طلاب جدد', fmt(k.new_students), delta(k.new_students, p.new_students), '🧑‍🎓') +
      kpi('طلاب نشطين', fmt(k.active_students), delta(k.active_students, p.active_students), '⚡') +
      kpi('محاولات امتحانات', fmt(k.exam_attempts), delta(k.exam_attempts, p.exam_attempts), '📝') +
      kpi('متوسط الدرجات', fmt(k.exam_avg) + '%', delta(k.exam_avg, p.exam_avg), '🎯') +
      kpi('مشاهدات (تحديثات)', fmt(k.watch_events), delta(k.watch_events, p.watch_events), '🎬') +
      kpi('رسائل الشات', fmt(k.chat_msgs), delta(k.chat_msgs, p.chat_msgs), '💬') + '</div>' +
      '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' +
      kpi('إجمالي الطلاب', fmt(data.students_total), '<span class="text-[10px] font-bold text-gray-400">غير شامل حسابات الأدمن</span>', '👥') +
      kpi('اشتراكات فعّالة', fmt(data.subs_total), '', '✅') +
      kpi('طلبات معلقة', fmt(data.payments.pending), '<span class="text-[10px] font-bold text-gray-400">تنتظر المراجعة</span>', '⏳') +
      kpi('إيرادات التحويلات الكلية', money(data.payments.rev_all), '', '🏦') + '</div>' +
      box('الاشتراكات والطلاب الجدد', chart(s, [{ k: 'subs', n: 'اشتراكات', c: '#059669' }, { k: 'stu', n: 'طلاب جدد', c: '#3b82f6' }]), expBtn('series')) +
      box('الإيرادات', chart(s, [{ k: 'rev', n: 'إيراد (ج.م)', c: '#d97706' }], 'bars')) +
      box('نمو عدد الطلاب', chart(cs, [{ k: 'cum', n: 'إجمالي الطلاب', c: '#7c3aed' }])) +
      '<p class="text-[10px] font-semibold text-gray-400 leading-relaxed">الإيراد = مجموع الطلبات المقبولة (تحويل فودافون/اتصالات) بسعر الكورس وقت الحساب، مش المبلغ اللي الطالب كتبه. كروت السنتر مش داخلة في إيراد الفترة لأنها مش مسجّل لها تاريخ استخدام (موضحة في قسم الاشتراكات).</p>';
  }
  function stu() {
    var a = data.activity, rows = data.by_stage;
    var ret = data.retention.map(function (r) { return { l: r.m + ' (' + fmt(r.n) + ' طالب)', v: pct(r.active30, r.n), x: fmt(r.active30) + ' نشط' }; });
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpi('إجمالي الطلاب', fmt(data.students_total), '', '👥') + kpi('طلاب جدد في الفترة', fmt(data.kpi.new_students), delta(data.kpi.new_students, data.kpi_prev.new_students), '🧑‍🎓') +
      kpi('نشطين آخر 7 أيام', fmt(a.d7), '<span class="text-[10px] font-bold text-gray-400">' + pct(a.d7, data.students_total) + '% من الطلاب</span>', '⚡') + kpi('نشطين آخر 30 يوم', fmt(a.d30), '<span class="text-[10px] font-bold text-gray-400">' + pct(a.d30, data.students_total) + '% من الطلاب</span>', '📅') + '</div>' +
      box('النشاط', donut([{ l: 'نشط آخر 30 يوم', v: a.d30, c: '#059669' }, { l: 'منقطع أكتر من 30 يوم', v: a.inactive, c: '#f59e0b' }, { l: 'ما دخلش من وقت التسجيل', v: a.never, c: '#cbd5e1' }])) +
      box('الطلاب حسب الصف', table(['الصف', 'العدد', 'جدد في الفترة', 'نشطين 30 يوم', 'مشتركين'], rows.map(function (r) { return [E(r.stage), fmt(r.n), fmt(r.new_range), fmt(r.active30) + ' (' + pct(r.active30, r.n) + '%)', fmt(r.subscribed) + ' (' + pct(r.subscribed, r.n) + '%)']; })), expBtn('stage')) +
      box('الاستمرارية (Retention): نسبة اللي رجع من كل دفعة تسجيل آخر 30 يوم', hbars(ret, '#7c3aed', '%')) +
      box('المحافظات (أعلى 8)', hbars(data.governorates.map(function (g) { return { l: g.g, v: g.n }; }), '#3b82f6') + '<p class="text-[10px] font-semibold text-gray-400 mt-2">' + fmt(data.gov_unknown) + ' طالب لم يحدد محافظته.</p>');
  }
  function sub() {
    var py = data.payments, m = py.methods, src = py.subs_by_source || {}, k = data.kpi;
    var courses = data.courses.filter(function (c) { return c.subs_total > 0; });
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpi('إيرادات الفترة', money(k.revenue), delta(k.revenue, data.kpi_prev.revenue), '💰') + kpi('اشتراكات في الفترة', fmt(k.new_subs), delta(k.new_subs, data.kpi_prev.new_subs), '🎟️') +
      kpi('طلبات مرفوضة', fmt(py.rejected), '<span class="text-[10px] font-bold text-gray-400">في الفترة</span>', '🚫') + kpi('طلبات معلقة', fmt(py.pending), '', '⏳') + '</div>' +
      box('مصدر الاشتراكات في الفترة', donut([{ l: 'تحويل (فودافون/اتصالات)', v: src.transfer || 0, c: '#059669' }, { l: 'كورس مجاني', v: src.free || 0, c: '#cbd5e1' }, { l: 'كارت سنتر / يدوي', v: src.other || 0, c: '#f59e0b' }]), '') +
      box('طرق الدفع (تحويلات مقبولة في الفترة)', hbars(m.map(function (x) { return { l: NAMES[x.m] || x.m, v: x.amt, x: fmt(x.n) + ' طلب' }; }), '#d97706', ' ج.م')) +
      ((py.coupon_uses || (py.bundles || []).length) ? box('الخصومات والباقات (الفترة)', '<div class="grid grid-cols-2 gap-2 text-center mb-3"><div class="bg-gray-50 rounded-xl p-3"><div class="text-lg font-black">' + fmt(py.coupon_uses || 0) + '</div><div class="text-[10px] font-bold text-gray-500">استخدامات أكواد خصم</div></div><div class="bg-amber-50 rounded-xl p-3"><div class="text-lg font-black text-amber-700">' + money(py.coupon_discount || 0) + '</div><div class="text-[10px] font-bold text-gray-500">إجمالي الخصم الممنوح</div></div></div>' + hbars((py.bundles || []).filter(function (b) { return b.sold > 0; }).map(function (b) { return { l: '📦 ' + b.title, v: b.rev, x: fmt(b.sold) + ' بيعة' }; }), '#059669', ' ج.م')) : '') +
      box('كروت السنتر', '<div class="grid grid-cols-3 gap-2 text-center"><div class="bg-gray-50 rounded-xl p-3"><div class="text-lg font-black">' + fmt(py.cards_total) + '</div><div class="text-[10px] font-bold text-gray-500">إجمالي الكروت</div></div><div class="bg-emerald-50 rounded-xl p-3"><div class="text-lg font-black text-emerald-700">' + fmt(py.cards_used) + '</div><div class="text-[10px] font-bold text-gray-500">مستخدمة</div></div><div class="bg-amber-50 rounded-xl p-3"><div class="text-lg font-black text-amber-700">' + fmt(py.cards_unused) + '</div><div class="text-[10px] font-bold text-gray-500">لسه متاحة</div></div></div><div class="mt-3 overflow-x-auto"><table class="w-full text-[11px] font-bold text-gray-700"><thead><tr class="text-gray-400"><th class="text-right p-1"></th><th class="p-1">بسعر الكارت المسجّل</th><th class="p-1">بسعر الكورس</th></tr></thead><tbody><tr><td class="p-1 text-right">المستخدمة (' + fmt(py.cards_used) + ')</td><td class="p-1 text-center">' + money(py.cards_value_used) + '</td><td class="p-1 text-center">' + money(py.cards_value_used_course) + '</td></tr><tr><td class="p-1 text-right">المتاحة (' + fmt(py.cards_unused) + ')</td><td class="p-1 text-center">' + money(py.cards_value_unused) + '</td><td class="p-1 text-center">' + money(py.cards_value_unused_course) + '</td></tr></tbody></table></div><p class="text-[10px] font-semibold text-gray-400 mt-2">"سعر الكارت" هو الرقم المكتوب على الكارت وقت إنشائه (ومعظم الكروت مسجّل لها 1 ج.م)، و"سعر الكورس" هو سعر الكورس الحالي. الكروت مش مسجّل لها تاريخ استخدام، فمعروضة كإجمالي مش حسب الفترة.</p>') +
      box('أداء الكورسات', table(['الكورس', 'السعر', 'اشتراكات (الفترة)', 'اشتراكات (كلي)', 'إيراد (الفترة)', 'إيراد (كلي)'], courses.map(function (c) { return [E(c.title), c.price > 0 ? money(c.price) : 'مجاني', fmt(c.subs_range), fmt(c.subs_total), money(c.rev_range), money(c.rev_total)]; })), expBtn('courses'));
  }
  function watch() {
    var cs = data.courses.filter(function (c) { return c.watchers > 0; }).sort(function (a, b) { return b.watchers - a.watchers; });
    return '<div class="grid grid-cols-2 gap-3">' + kpi('تحديثات مشاهدة في الفترة', fmt(data.kpi.watch_events), delta(data.kpi.watch_events, data.kpi_prev.watch_events), '🎬') + kpi('كورسات عليها مشاهدة', fmt(cs.length), '', '📚') + '</div>' +
      box('الأكثر مشاهدة (عدد الطلاب)', hbars(cs.slice(0, 8).map(function (c) { return { l: c.title, v: c.watchers, x: 'متوسط ' + c.avg_watch + '%' }; }), '#3b82f6')) +
      box('نسبة الإكمال في كل كورس', table(['الكورس', 'طلاب شاهدوا', 'متوسط التقدم', 'أكملوا 90%+', 'نسبة الإكمال'], cs.map(function (c) { return [E(c.title), fmt(c.watchers), c.avg_watch + '%', fmt(c.completed), pct(c.completed, c.watchers) + '%']; })), expBtn('watch')) +
      box('أكتر المحاضرات مشاهدة', data.lectures.length ? table(['المحاضرة', 'الكورس', 'طلاب', 'متوسط التقدم', 'أكملوا'], data.lectures.map(function (l) { return [E(l.title), E(l.ctitle || ''), fmt(l.watchers), (l.avg_pct || 0) + '%', fmt(l.completed)]; })) : empty('تتبع المشاهدة بالمحاضرة بدأ حديثًا، والبيانات هتظهر هنا مع مشاهدة الطلاب.'));
  }
  function exam() {
    var h = data.score_hist, tot = h.b0 + h.b50 + h.b70 + h.b85, k = data.kpi;
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpi('محاولات الفترة', fmt(k.exam_attempts), delta(k.exam_attempts, data.kpi_prev.exam_attempts), '📝') + kpi('متوسط الدرجات', k.exam_avg + '%', delta(k.exam_avg, data.kpi_prev.exam_avg), '🎯') +
      kpi('نسبة النجاح (50%+)', pct(h.b50 + h.b70 + h.b85, tot) + '%', '<span class="text-[10px] font-bold text-gray-400">من محاولات الفترة</span>', '✅') + kpi('عدد الامتحانات', fmt(data.exams.length), '', '📚') + '</div>' +
      box('توزيع الدرجات', hbars([{ l: 'أقل من 50 (راسب)', v: h.b0 }, { l: '50 إلى 69', v: h.b50 }, { l: '70 إلى 84', v: h.b70 }, { l: '85 فأكثر', v: h.b85 }], '#059669')) +
      box('كل امتحان', table(['الامتحان', 'الكورس', 'عدد الطلاب', 'متوسط', 'نسبة النجاح'], data.exams.map(function (e) { return [E(e.title), E(e.ctitle || ''), fmt(e.attempts), e.attempts ? e.avg_score + '%' : '-', e.attempts ? e.pass_rate + '%' : '-']; })), expBtn('exams')) +
      box('أكتر الأسئلة غلطًا (3 إجابات فأكثر)', data.wrong_questions.length ? table(['السؤال', 'الامتحان', 'إجابات', 'غلط', 'نسبة الغلط'], data.wrong_questions.map(function (q) { return [E(q.q), E(q.etitle), fmt(q.answered), fmt(q.wrong), '<b class="' + (q.wrong_pct >= 50 ? 'text-red-600' : 'text-slate-700') + '">' + q.wrong_pct + '%</b>']; })) : empty('لا توجد أسئلة اتجاوب عليها 3 مرات أو أكتر في هذه الفترة'), expBtn('wrong'));
  }
  function comp() {
    var p = data.points, c = data.certs;
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpi('إجمالي النقاط', fmt(p.total), '', '⭐') + kpi('متوسط نقاط الطالب', fmt(p.avg), '<span class="text-[10px] font-bold text-gray-400">' + fmt(p.with_points) + ' طالب عنده نقاط</span>', '📈') +
      kpi('شهادات تفوق', fmt(c.excellence_total), '<span class="text-[10px] font-bold text-gray-400">' + fmt(c.excellence_range) + ' في الفترة</span>', '🏅') + kpi('شهادات إتمام كورس', fmt(c.course_total), '<span class="text-[10px] font-bold text-gray-400">' + fmt(c.course_range) + ' في الفترة</span>', '🎓') + '</div>' +
      box('أعلى 5 هذا الأسبوع', p.top_weekly.length ? table(['الطالب', 'الصف', 'نقاط الأسبوع', 'إجمالي'], p.top_weekly.map(function (t) { return ['<span class="pii">' + E(t.full_name) + '</span>', E(t.stage), fmt(t.weekly_points), fmt(t.total_points)]; })) : empty('لا نقاط أسبوعية حاليًا')) +
      box('الشهادات حسب الصف', hbars(c.by_stage.map(function (s) { return { l: s.stage, v: s.n }; }), '#d97706')) +
      '<div class="grid grid-cols-2 gap-3">' + kpi('تعديلات نقاط يدوية (الفترة)', fmt(p.adjust_n), '', '✍️') + kpi('أسابيع مؤرشفة', fmt(p.archive_weeks), '', '🗂') + '</div>';
  }
  function comm() {
    var c = data.comm, pr = data.parents, k = data.kpi;
    return '<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">' + kpi('رسائل شات الصفوف (الفترة)', fmt(c.grade_msgs_range), delta(k.chat_msgs, data.kpi_prev.chat_msgs), '💬') + kpi('رسائل البث المباشر', fmt(c.live_msgs_range), '<span class="text-[10px] font-bold text-gray-400">' + fmt(c.live_rooms_range) + ' بث في الفترة</span>', '📡') +
      kpi('إشعارات مرسلة (الفترة)', fmt(c.notifs_range), '<span class="text-[10px] font-bold text-gray-400">' + fmt(c.notifs_total) + ' إجمالي</span>', '🔔') + kpi('أجهزة مفعّلة للإشعارات', fmt(c.push_devices), '<span class="text-[10px] font-bold text-gray-400">' + c.push_pct + '% من الطلاب</span>', '📱') + '</div>' +
      box('شات الصفوف حسب الصف', hbars(c.by_stage.map(function (s) { return { l: s.stage, v: s.n }; }), '#3b82f6')) +
      box('أولياء الأمور', '<div class="grid grid-cols-2 lg:grid-cols-4 gap-2 text-center">' +
        [['أرقام أولياء أمور مسجلة', pr.with_phone], ['فتحات لرابط المتابعة (الفترة)', pr.views_range], ['إجمالي الفتحات', pr.views_total], ['طلاب اتفتح رابطهم', pr.students_viewed]].map(function (x) { return '<div class="bg-gray-50 rounded-xl p-3"><div class="text-lg font-black">' + fmt(x[1]) + '</div><div class="text-[10px] font-bold text-gray-500">' + x[0] + '</div></div>'; }).join('') + '</div>' +
        '<p class="text-[10px] font-semibold text-gray-400 mt-2">' + (pr.since ? 'عدّاد فتح الروابط شغال من ' + E(String(pr.since).slice(0, 10)) + '.' : 'عدّاد فتح روابط أولياء الأمور بدأ مع هذا التحديث، وهيبدأ يحسب من أول فتحة.') + '</p>');
  }
  var fuStage = '';
  function fuList() { var l = data.followup || []; return fuStage ? l.filter(function (s) { return (s.stage || '') === fuStage; }) : l; }
  function fu() {
    var all = data.followup || [], list = fuList(), cnt = data.followup_counts || {};
    if (fuStage) { cnt = {}; list.forEach(function (s) { cnt[s.reason] = (cnt[s.reason] || 0) + 1; }); }
    var stages = []; all.forEach(function (s) { var g = s.stage || ''; if (g && stages.indexOf(g) < 0) stages.push(g); });
    var sel = '<select onchange="StatsAdmin.fuFilter(this.value)" class="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-black text-slate-700"><option value="">كل الصفوف</option>' + stages.map(function (g) { return '<option value="' + E(g) + '"' + (g === fuStage ? ' selected' : '') + '>' + E(g) + '</option>'; }).join('') + '</select>';
    var shown = list.slice(0, 60);
    return '<div class="grid grid-cols-3 gap-3">' + kpi('درجات ضعيفة', fmt(cnt.low_score || 0), '<span class="text-[10px] font-bold text-gray-400">متوسط أقل من 50 (محاولتين+)</span>', '📉') + kpi('منقطعين', fmt(cnt.inactive || 0), '<span class="text-[10px] font-bold text-gray-400">مشتركين مدفوع وغايبين 14 يوم+</span>', '😴') + kpi('مشاهدة ضعيفة', fmt(cnt.low_watch || 0), '<span class="text-[10px] font-bold text-gray-400">مشتركين وتقدمهم أقل من 20%</span>', '🎬') + '</div>' +
      '<div class="flex items-center gap-2 flex-wrap"><span class="text-xs font-black text-gray-500">فلتر المرحلة:</span>' + sel + '<span class="text-[11px] font-bold text-gray-400">' + fmt(list.length) + ' طالب' + (list.length > 60 ? ' (بيظهر أول 60)' : '') + '</span></div>' +
      box('طلاب محتاجين متابعة', table(['الطالب', 'الكود', 'الصف', 'السبب', 'متوسط الدرجات', 'آخر نشاط', 'هاتف الطالب', 'هاتف ولي الأمر', 'واتساب', 'حذف'], shown.map(function (s) {
        var r = REASONS[s.reason] || ['', ''];
        return ['<span class="pii">' + E(s.full_name) + '</span>', '<span class="pii">' + E(s.student_code || '') + '</span>', E(s.stage || ''), '<span class="px-2 py-0.5 rounded-lg text-[10px] font-black ' + r[1] + '">' + r[0] + '</span>', s.n_res ? s.avg_score + '%' : '-', E(s.last_active_date || 'لم يدخل'), '<span class="pii" dir="ltr">' + E(s.student_phone || '-') + '</span>', '<span class="pii" dir="ltr">' + E(s.parent_phone || '-') + '</span>', '<div class="flex flex-col gap-1">' + waBtn(s, 'student') + waBtn(s, 'parent') + '</div>', '<button onclick="StatsAdmin.delStudent(\'' + E(s.id) + '\')" class="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 text-[10px] font-black hover:bg-red-600 hover:text-white active:scale-95 whitespace-nowrap"><i class="fa-solid fa-trash-can"></i> مسح</button>'];
      }), 'ما فيش طلاب محتاجين متابعة حاليًا 👏'), expBtn('followup'));
  }

  // ===== التصدير =====
  function csvCell(v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function csvOf(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); }
  function section(key) {
    var d = data;
    switch (key) {
      case 'series': return ['الاشتراكات والإيراد اليومي', [['التاريخ', 'طلاب جدد', 'اشتراكات', 'إيراد', 'محاولات امتحان', 'رسائل شات', 'تحديثات مشاهدة']].concat(d.series.map(function (s) { return [s.d, s.stu, s.subs, s.rev, s.exams, s.chat, s.watch]; }))];
      case 'stage': return ['الطلاب حسب الصف', [['الصف', 'العدد', 'جدد في الفترة', 'نشطين 30 يوم', 'مشتركين']].concat(d.by_stage.map(function (r) { return [r.stage, r.n, r.new_range, r.active30, r.subscribed]; }))];
      case 'courses': return ['أداء الكورسات', [['الكورس', 'الصف', 'السعر', 'اشتراكات الفترة', 'اشتراكات كلي', 'إيراد الفترة', 'إيراد كلي']].concat(d.courses.map(function (c) { return [c.title, c.stage, c.price, c.subs_range, c.subs_total, c.rev_range, c.rev_total]; }))];
      case 'watch': return ['المشاهدة حسب الكورس', [['الكورس', 'طلاب شاهدوا', 'متوسط التقدم', 'أكملوا 90%+']].concat(d.courses.filter(function (c) { return c.watchers > 0; }).map(function (c) { return [c.title, c.watchers, c.avg_watch, c.completed]; }))];
      case 'exams': return ['الامتحانات', [['الامتحان', 'الكورس', 'عدد الطلاب', 'عدد المحاولات', 'متوسط', 'نسبة النجاح']].concat(d.exams.map(function (e) { return [e.title, e.ctitle, e.attempts, e.tries, e.avg_score, e.pass_rate]; }))];
      case 'wrong': return ['أكتر الأسئلة غلطا', [['السؤال', 'الامتحان', 'إجابات', 'غلط', 'نسبة الغلط']].concat(d.wrong_questions.map(function (q) { return [q.q, q.etitle, q.answered, q.wrong, q.wrong_pct]; }))];
      case 'followup': return ['طلاب محتاجين متابعة', [['الطالب', 'الكود', 'الصف', 'السبب', 'متوسط الدرجات', 'آخر نشاط', 'هاتف الطالب', 'هاتف ولي الأمر']].concat(fuList().map(function (s) { return [s.full_name, s.student_code, s.stage, (REASONS[s.reason] || [''])[0], s.n_res ? s.avg_score : '', s.last_active_date || '', s.student_phone, s.parent_phone]; }))];
    }
  }
  function download(name, text) {
    var blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function stamp() { return (data.range.from || '') + '_' + (data.range.to || ''); }

  window.StatsAdmin = {
    go: function (s) { cur = s; render(); },
    fuFilter: function (v) { fuStage = v || ''; render(); },
    delStudent: async function (id) {
      var st = (data.followup || []).filter(function (x) { return x.id === id; })[0]; if (!st) return;
      var res = await Swal.fire({ title: 'مسح الطالب نهائيًا؟', html: 'هيتمسح <b>' + E(st.full_name || '') + '</b> وحسابه وكل اشتراكاته ونتايج امتحاناته ونقاطه وشهاداته، ومش هيقدر يدخل تاني ومفيش استرجاع.', icon: 'warning', showCancelButton: true, confirmButtonColor: '#dc2626', cancelButtonColor: '#64748b', confirmButtonText: 'نعم، امسحه نهائيًا', cancelButtonText: 'تراجع' });
      if (!res.isConfirmed) return;
      try {
        var r = await _supabase.rpc('admin_delete_student', { p_student: id }); if (r.error) throw r.error;
        showNotification('تم مسح الطالب نهائيًا 🗑️', 'success');
        data.followup = (data.followup || []).filter(function (x) { return x.id !== id; });
        render(); reload();
      } catch (e) { err(e); }
    },
    preset: function (p) { setPreset(p); drawFilters(); if (p !== 'custom') reload(); },
    applyCustom: function () {
      var a = document.getElementById('st-from').value, b = document.getElementById('st-to').value;
      if (!a || !b || a > b) { showNotification('اختار تاريخ بداية ونهاية صحيحين', 'error'); return; }
      from = a; to = b; reload();
    },
    exp: function (key) { var s = section(key); if (!s) return; download('stats-' + key + '-' + stamp() + '.csv', csvOf(s[1])); },
    exportAll: function () {
      if (!data) return; var k = data.kpi, p = data.kpi_prev;
      var out = [['تقرير إحصائيات المنصة'], ['الفترة', data.range.from + ' إلى ' + data.range.to], [], ['المؤشرات الرئيسية', 'الفترة', 'الفترة السابقة'],
        ['إيرادات', k.revenue, p.revenue], ['اشتراكات جديدة', k.new_subs, p.new_subs], ['طلاب جدد', k.new_students, p.new_students], ['طلاب نشطين', k.active_students, p.active_students],
        ['محاولات امتحانات', k.exam_attempts, p.exam_attempts], ['متوسط الدرجات', k.exam_avg, p.exam_avg], ['رسائل شات', k.chat_msgs, p.chat_msgs], ['إشعارات', k.notifs, p.notifs], ['شهادات', k.certs, p.certs], [],
        ['إجمالي الطلاب', data.students_total], ['اشتراكات فعالة', data.subs_total], []];
      ['stage', 'courses', 'watch', 'exams', 'wrong', 'followup', 'series'].forEach(function (key) { var s = section(key); out.push([s[0]]); s[1].forEach(function (r) { out.push(r); }); out.push([]); });
      download('platform-report-' + stamp() + '.csv', csvOf(out));
    }
  };
})();
