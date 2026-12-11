/* قسم الباقات - قائمة المشتركين في باقة: كل بياناتهم من الداتابيز + تصدير CSV + رسالة واتساب لولي الأمر.
   القراءة كلها بصلاحية الأدمن (RLS على السيرفر: الطالب مش بيشوف غير صفوفه، وغير الأدمن بيرجع فاضي). */
(function () {
  var TEACHER = 'مستر مجدي شافعي', PLATFORM = 'منصة العلم والإيمان';
  var state = { bundle: null, rows: [], q: '', showPending: false, loading: false };

  function E(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { n = Number(n || 0); return (Math.round(n * 100) / 100).toString(); }
  function dateAr(v) {
    if (!v) return '—';
    var d = new Date(v);
    if (isNaN(d)) return '—';
    try { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }); }
    catch (e) { return String(v).slice(0, 10); }
  }
  function stageAr(s) {
    var map = { prep1: 'الصف الأول الإعدادي', prep2: 'الصف الثاني الإعدادي', prep3: 'الصف الثالث الإعدادي', sec1: 'الصف الأول الثانوي', sec2: 'الصف الثاني الثانوي', sec3: 'الصف الثالث الثانوي' };
    return map[String(s || '').trim().toLowerCase()] || s || '—';
  }
  function payAr(m) {
    var map = { vodafone: 'فودافون كاش', instapay: 'إنستاباي', cash: 'كاش', center: 'السنتر', card: 'كارت', bank: 'تحويل بنكي' };
    return map[String(m || '').toLowerCase()] || m || '—';
  }
  function statusAr(s) { return s === 'approved' ? 'مقبول' : s === 'pending' ? 'معلق' : s === 'rejected' ? 'مرفوض' : (s || '—'); }
  function money(n) { if (window.isLimitedAdmin && window.isLimitedAdmin()) return '—'; return num(n) + ' ج.م'; }
  function limited() { return !!(window.isLimitedAdmin && window.isLimitedAdmin()); }
  function reqTable() { return limited() ? 'admin_subscription_requests' : 'subscription_requests'; }

  /* ---------- المودال ---------- */
  function ensureModal() {
    var m = document.getElementById('bsubs-modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'bsubs-modal';
    m.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.82);align-items:flex-start;justify-content:center;padding:10px;overflow:auto';
    m.innerHTML = '<div dir="rtl" style="background:#fff;border-radius:22px;width:100%;max-width:1400px;margin:20px auto;padding:14px 14px 18px">' +
      '<div id="bsubs-body"><div style="padding:40px;text-align:center;font-weight:800;color:#64748b">جاري التحميل...</div></div></div>';
    m.addEventListener('click', function (e) { if (e.target === m) close(); });
    document.body.appendChild(m);
    return m;
  }
  function close() { var m = document.getElementById('bsubs-modal'); if (m) m.style.display = 'none'; }

  /* ---------- تحميل البيانات ---------- */
  async function fetchAll(bundleId) {
    var bq = await _supabase.from('bundles').select('*').eq('id', bundleId).single();
    if (bq.error) throw bq.error;
    var bundle = bq.data;
    var courseIds = (bundle.course_ids || []).map(Number);

    var rq = await _supabase.from(reqTable()).select('*').eq('bundle_id', bundleId).order('created_at', { ascending: true });
    if (rq.error) throw rq.error;
    var reqs = rq.data || [];
    var ids = [];
    reqs.forEach(function (r) { if (ids.indexOf(r.student_id) < 0) ids.push(r.student_id); });
    if (!ids.length) return { bundle: bundle, courseIds: courseIds, reqs: reqs, students: [], subs: [], watch: [], legacy: [], results: [], exams: [], lectures: [], courses: [] };

    var pr = await Promise.all([
      _supabase.from('profiles').select('*').in('id', ids),
      _supabase.from('course_subscriptions').select('student_id,course_id,status,created_at').in('student_id', ids).in('course_id', courseIds),
      _supabase.from('lecture_watch').select('student_id,course_id,percent,watched_seconds').in('student_id', ids).in('course_id', courseIds),
      _supabase.from('video_progress').select('student_id,course_id,progress_percent').in('student_id', ids).in('course_id', courseIds),
      _supabase.from('student_results').select('student_id,exam_id,score,status,submission_date').in('student_id', ids),
      _supabase.from('exams').select('id,title,course_id').in('course_id', courseIds),
      _supabase.from('lectures').select('id,course_id,is_visible').in('course_id', courseIds),
      _supabase.from('courses').select('id,title,access_duration_days,video_url,price').in('id', courseIds)
    ]);
    pr.forEach(function (x) { if (x.error) throw x.error; });
    return {
      bundle: bundle, courseIds: courseIds, reqs: reqs,
      students: pr[0].data || [], subs: pr[1].data || [], watch: pr[2].data || [],
      legacy: pr[3].data || [], results: pr[4].data || [], exams: pr[5].data || [],
      lectures: pr[6].data || [], courses: pr[7].data || []
    };
  }

  /* ---------- تجميع صف لكل طالب ---------- */
  function buildRows(d) {
    var lectTotal = {}, durDays = {}, courseTitle = {};
    d.courses.forEach(function (c) {
      courseTitle[c.id] = c.title;
      var n = d.lectures.filter(function (l) { return l.course_id === c.id && l.is_visible !== false; }).length;
      lectTotal[c.id] = n > 0 ? n : (c.video_url ? 1 : 0);
      durDays[c.id] = Number(c.access_duration_days) || 0;
    });
    var examsInBundle = {};
    d.exams.forEach(function (e) { examsInBundle[e.id] = e; });
    var maxDur = 0;
    d.courseIds.forEach(function (id) { if (durDays[id] > maxDur) maxDur = durDays[id]; });
    var bundleLectures = d.courseIds.reduce(function (a, id) { return a + (lectTotal[id] || 0); }, 0);

    return d.reqs.map(function (req) {
      var sid = req.student_id;
      var p = d.students.filter(function (x) { return x.id === sid; })[0] || {};
      var subs = d.subs.filter(function (x) { return x.student_id === sid; });
      var since = null;
      subs.forEach(function (s) { if (!since || new Date(s.created_at) < new Date(since)) since = s.created_at; });
      if (!since) since = req.created_at;
      var subStatus = subs.length ? (subs.every(function (s) { return s.status === 'active'; }) ? 'نشط' : 'موقوف') : '—';
      var until = null;
      if (maxDur > 0 && since) { var u = new Date(since); u.setDate(u.getDate() + maxDur); until = u.toISOString(); }

      var watch = d.watch.filter(function (w) { return w.student_id === sid; });
      var legacy = d.legacy.filter(function (w) { return w.student_id === sid; });
      var done = watch.filter(function (w) { return Number(w.percent) >= 90; }).length;
      var secs = watch.reduce(function (a, w) { return a + Number(w.watched_seconds || 0); }, 0);
      var vPoints = 0;
      d.courseIds.forEach(function (cid) {
        var legacyPct = 0;
        legacy.forEach(function (w) { if (w.course_id === cid) legacyPct = Math.max(legacyPct, Number(w.progress_percent) || 0); });
        var legacyPts = legacyPct === 100 ? 20 : (legacyPct >= 50 ? 10 : 0);
        var watchPts = 0;
        watch.forEach(function (w) {
          if (w.course_id !== cid) return;
          var pct = Number(w.percent) || 0;
          watchPts += pct >= 90 ? 10 : (pct >= 50 ? 5 : 0);
        });
        vPoints += Math.max(legacyPts, watchPts);
      });

      var res = d.results.filter(function (r) { return r.student_id === sid && examsInBundle[r.exam_id] && r.score != null; });
      var scores = res.map(function (r) { return Number(r.score) || 0; });
      var avgScore = scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length) : null;
      var examList = res.map(function (r) {
        var t = examsInBundle[r.exam_id] ? examsInBundle[r.exam_id].title : 'امتحان';
        return { title: t, score: Number(r.score) || 0, date: r.submission_date };
      }).sort(function (a, b) { return new Date(a.date) - new Date(b.date); });

      return {
        id: sid, reqId: req.id, name: p.full_name || '—', code: p.student_code || '—',
        phone: p.student_phone || '—', parent: p.parent_phone || '—',
        stage: stageAr(p.stage), governorate: p.governorate || '—', email: p.email || '—',
        registered: p.created_at || null, since: since, until: until, subStatus: subStatus,
        price: d.bundle.price, paid: req.amount_paid, expected: req.expected_price, original: req.original_price,
        coupon: req.coupon_code || '', centerCode: req.center_code || '', pay: payAr(req.payment_method),
        reqStatus: req.status,
        done: done, total: bundleLectures, pct: bundleLectures ? Math.round(done * 100 / bundleLectures) : 0,
        minutes: Math.round(secs / 60), vPoints: vPoints,
        examsN: res.length, avgScore: avgScore, examList: examList,
        weekly: p.weekly_points || 0, totalPoints: p.total_points || 0,
        streak: p.current_streak || 0, lastActive: p.last_active_date || null
      };
    });
  }

  /* ---------- رسالة واتساب لولي الأمر ---------- */
  function waText(r, bundle) {
    var L = [];
    L.push('السلام عليكم ورحمة الله وبركاته');
    L.push('ولي أمر الطالب/ة: *' + r.name + '*');
    L.push('تقرير ' + PLATFORM + ' — ' + bundle.title);
    L.push('――――――――');
    L.push('📦 الباقة: ' + bundle.title + ' (' + (bundle.course_ids || []).length + ' كورسات)');
    L.push('👤 الكود: ' + r.code + ' | ' + r.stage);
    L.push('📅 مشترك من: ' + dateAr(r.since) + (r.until ? ' | الوصول متاح حتى: ' + dateAr(r.until) : ''));
    L.push('🎬 المشاهدة: أكمل ' + r.done + ' من ' + r.total + ' محاضرة' + (r.total ? ' (' + r.pct + '%)' : '') + ' | ' + r.minutes + ' دقيقة فعلية');
    if (r.examsN) L.push('📝 الامتحانات: متوسط درجاته ' + r.avgScore + '% في ' + r.examsN + ' ' + (r.examsN >= 3 && r.examsN <= 10 ? 'امتحانات' : 'امتحان'));
    else L.push('📝 الامتحانات: لسه ما أدّاش أي امتحان في الباقة');
    L.push('⭐ النقاط: ' + r.totalPoints + ' إجمالي | ' + r.weekly + ' هذا الأسبوع');
    L.push('');
    L.push('لو حضرتك محتاج تفاصيل أكتر عن أي محاضرة أو امتحان، ابعتلنا وهنوضحها.');
    L.push('مع تحيات ' + TEACHER);
    L.push(PLATFORM);
    return L.join('\n');
  }
  function waHref(r, bundle) {
    var phone = (window.ParentReport && ParentReport.normalizePhone) ? ParentReport.normalizePhone(r.parent) : null;
    if (!phone) return null;
    return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(waText(r, bundle));
  }

  /* ---------- الأعمدة ---------- */
  function cols() {
    return [
      { h: 'اسم الطالب', g: function (r) { return r.name; } },
      { h: 'كود الطالب', g: function (r) { return r.code; } },
      { h: 'موبايل الطالب', g: function (r) { return r.phone; } },
      { h: 'موبايل ولي الأمر', g: function (r) { return r.parent; } },
      { h: 'الصف', g: function (r) { return r.stage; } },
      { h: 'المحافظة', g: function (r) { return r.governorate; } },
      { h: 'الإيميل', g: function (r) { return r.email; } },
      { h: 'تاريخ التسجيل في المنصة', g: function (r) { return r.registered ? dateAr(r.registered) : '—'; } },
      { h: 'تاريخ الاشتراك في الباقة', g: function (r) { return dateAr(r.since); } },
      { h: 'انتهاء الوصول (محسوب)', g: function (r) { return r.until ? dateAr(r.until) : '—'; } },
      { h: 'حالة الاشتراك', g: function (r) { return r.subStatus; } },
      { h: 'سعر الباقة', g: function (r) { return money(r.price); } },
      { h: 'المدفوع', g: function (r) { return money(r.paid); } },
      { h: 'السعر المطلوب', g: function (r) { return r.expected != null ? money(r.expected) : '—'; } },
      { h: 'السعر الأصلي', g: function (r) { return r.original != null ? money(r.original) : '—'; } },
      { h: 'الكوبون', g: function (r) { return r.coupon || '—'; } },
      { h: 'كود السنتر', g: function (r) { return r.centerCode || '—'; } },
      { h: 'طريقة الدفع', g: function (r) { return r.pay; } },
      { h: 'حالة الطلب', g: function (r) { return statusAr(r.reqStatus); } },
      { h: 'نسبة المشاهدة %', g: function (r) { return String(r.pct); } },
      { h: 'محاضرات مكتملة', g: function (r) { return String(r.done); } },
      { h: 'إجمالي محاضرات الباقة', g: function (r) { return String(r.total); } },
      { h: 'دقائق المشاهدة', g: function (r) { return String(r.minutes); } },
      { h: 'نقاط الفيديو (من المشاهدة)', g: function (r) { return String(r.vPoints); } },
      { h: 'عدد الامتحانات', g: function (r) { return String(r.examsN); } },
      { h: 'متوسط الدرجات %', g: function (r) { return r.avgScore == null ? '—' : String(r.avgScore); } },
      { h: 'درجات الامتحانات', g: function (r) { return r.examList.map(function (e) { return e.title + ': ' + e.score; }).join(' | ') || '—'; } },
      { h: 'النقاط الأسبوعية', g: function (r) { return String(r.weekly); } },
      { h: 'إجمالي النقاط', g: function (r) { return String(r.totalPoints); } },
      { h: 'أيام متتالية', g: function (r) { return String(r.streak); } },
      { h: 'آخر دخول', g: function (r) { return r.lastActive ? dateAr(r.lastActive) : '—'; } }
    ];
  }

  /* ---------- الرسم ---------- */
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return state.rows.filter(function (r) {
      if (!state.showPending && r.reqStatus !== 'approved') return false;
      if (!q) return true;
      return [r.name, r.code, r.phone, r.parent].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }

  function render() {
    var b = state.bundle, rows = filtered(), C = cols();
    var approved = state.rows.filter(function (r) { return r.reqStatus === 'approved'; });
    var pending = state.rows.filter(function (r) { return r.reqStatus === 'pending'; });
    var paid = approved.reduce(function (a, r) { return a + Number(r.paid || 0); }, 0);
    var withExam = approved.filter(function (r) { return r.avgScore != null; });
    var avgExam = withExam.length ? Math.round(withExam.reduce(function (a, r) { return a + r.avgScore; }, 0) / withExam.length) : null;
    var avgWatch = approved.length ? Math.round(approved.reduce(function (a, r) { return a + r.pct; }, 0) / approved.length) : 0;

    function chip(label, val, cls) {
      return '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;padding:8px 12px;min-width:110px">' +
        '<div style="font-size:10px;font-weight:800;color:#94a3b8">' + E(label) + '</div>' +
        '<div style="font-size:15px;font-weight:900;color:' + (cls || '#0f172a') + '">' + val + '</div></div>';
    }
    var stickyTh = 'position:sticky;right:0;top:0;z-index:3;background:#0f172a;box-shadow:-6px 0 8px -6px rgba(15,23,42,.35)';
    var thead = '<tr><th style="padding:8px 10px;font-size:11px;background:#0f172a;color:#fcd34d;white-space:nowrap;' + stickyTh + '">واتساب ولي الأمر</th>' + C.map(function (c) {
      return '<th style="padding:8px 10px;text-align:right;font-size:11px;white-space:nowrap;background:#0f172a;color:#fcd34d">' + E(c.h) + '</th>';
    }).join('') + '</tr>';

    var tbody = rows.length ? rows.map(function (r) {
      var href = waHref(r, b);
      var wa = href
        ? '<a href="' + E(href) + '" target="_blank" rel="noopener" style="display:inline-block;background:#16a34a;color:#fff;border-radius:10px;padding:6px 10px;font-size:11px;font-weight:900;text-decoration:none;white-space:nowrap">واتساب</a>'
        : '<span title="رقم ولي الأمر غير صالح أو غير مسجل" style="display:inline-block;background:#f1f5f9;color:#94a3b8;border-radius:10px;padding:6px 10px;font-size:11px;font-weight:900;white-space:nowrap">لا يوجد رقم</span>';
      var pend = r.reqStatus !== 'approved';
      var stickyTd = 'position:sticky;right:0;z-index:1;background:' + (pend ? '#fffbeb' : '#fff') + ';box-shadow:-6px 0 8px -6px rgba(15,23,42,.18)';
      return '<tr style="' + (pend ? 'background:#fffbeb;' : '') + '"><td style="padding:7px 10px;border-bottom:1px solid #f1f5f9;' + stickyTd + '">' + wa + '</td>' + C.map(function (c, i) {
        var v = c.g(r);
        var cell = E(v);
        if (i === 19 && !pend) {
          var color = r.pct >= 50 ? '#047857' : (r.pct > 0 ? '#b45309' : '#94a3b8');
          cell = '<b style="color:' + color + '">' + E(v) + '%</b>';
        }
        if (i === 25 && r.avgScore != null) {
          cell = '<b style="color:' + (r.avgScore >= 50 ? '#047857' : '#b91c1c') + '">' + E(v) + '%</b>';
        }
        if (i === 0 && pend) cell = E(v) + ' <span style="background:#fef3c7;color:#92400e;border-radius:8px;padding:1px 6px;font-size:10px;font-weight:900">معلق</span>';
        var title = (i === 26 && v && v !== '—') ? ' title="' + E(v) + '"' : '';
        return '<td' + title + ' style="padding:7px 10px;font-size:11px;border-bottom:1px solid #f1f5f9;white-space:nowrap;' + (i === 26 ? 'max-width:320px;overflow:hidden;text-overflow:ellipsis;' : '') + '">' + cell + '</td>';
      }).join('') + '</tr>';
    }).join('') : '<tr><td colspan="' + (C.length + 1) + '" style="padding:26px;text-align:center;color:#94a3b8;font-weight:800;font-size:12px">لا يوجد مشتركين مطابقين.</td></tr>';

    document.getElementById('bsubs-body').innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">' +
        '<div><div style="font-size:16px;font-weight:900;color:#0f172a">👥 مشتركين الباقة: ' + E(b.title) + '</div>' +
        '<div style="font-size:11px;font-weight:700;color:#64748b;margin-top:3px">' + E(b.stage || '') + (b.term ? ' | ' + E(b.term) : '') + ' | ' + (b.course_ids || []).length + ' كورسات | سعر الباقة ' + money(b.price) + (b.is_active ? '' : ' | ⏸ الباقة موقوفة') + '</div></div>' +
        '<button onclick="BundleSubs.close()" style="background:#f1f5f9;border:0;border-radius:12px;padding:8px 14px;font-weight:900;font-size:12px;cursor:pointer">إغلاق</button></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">' +
        chip('عدد المشتركين', approved.length) +
        chip('طلبات معلقة', pending.length, pending.length ? '#b45309' : null) +
        chip('إجمالي المدفوع', money(paid), '#047857') +
        chip('متوسط المشاهدة', avgWatch + '%') +
        chip('متوسط درجات الامتحانات', avgExam == null ? '—' : avgExam + '%') +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' +
        '<input id="bsubs-q" oninput="BundleSubs.search(this.value)" value="' + E(state.q) + '" placeholder="بحث بالاسم أو الكود أو الموبايل" style="flex:1;min-width:200px;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px;font-size:12px;font-weight:700">' +
        '<label style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;color:#475569"><input type="checkbox" id="bsubs-pend" ' + (state.showPending ? 'checked' : '') + ' onchange="BundleSubs.togglePending(this.checked)"> إظهار الطلبات المعلقة</label>' +
        '<button onclick="BundleSubs.exportCsv()" style="background:#f59e0b;color:#0f172a;border:0;border-radius:12px;padding:9px 14px;font-weight:900;font-size:12px;cursor:pointer">⬇ تصدير Excel / CSV</button>' +
      '</div>' +
      '<div style="overflow:auto;max-height:64vh;border:1px solid #e2e8f0;border-radius:14px">' +
        '<table style="width:100%;border-collapse:collapse;min-width:2200px"><thead style="position:sticky;top:0;z-index:2">' + thead + '</thead><tbody>' + tbody + '</tbody></table></div>' +
      '<div style="font-size:10px;font-weight:700;color:#94a3b8;margin-top:8px;line-height:1.7">' +
        '• الأرقام دي كلها من قاعدة البيانات مباشرة. "انتهاء الوصول" محسوب من تاريخ الاشتراك + مدة الوصول المسجلة على كورسات الباقة (' + (b.course_ids || []).length + ' كورسات) — المنصة دلوقتي مش بتقفل الوصول تلقائيًا بعد التاريخ ده.' +
        '<br>• نقاط الفيديو محسوبة بقواعد النقاط الحالية (محاضرة 90%+ = 10 نقاط، 50-89% = 5) على كورسات الباقة بس. النقاط الأسبوعية والإجمالي هي اللي في بروفايل الطالب.' +
        '<br>• زر واتساب بيفتح رسالة جاهزة لولي الأمر فيها بيانات ابنه بس — إحنا مش بنبعت حاجة لوحدنا.</div>';
  }

  /* ---------- تصدير CSV (يفتح في إكسل) ---------- */
  function csvCell(v) {
    var s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function exportCsv() {
    var rows = filtered(), C = cols(), b = state.bundle;
    var lines = [C.map(function (c) { return csvCell(c.h); }).join(',')];
    rows.forEach(function (r, i) { lines.push([csvCell(i + 1)].concat(C.map(function (c) { return csvCell(c.g(r)); })).join(',')); });
    var csv = '\uFEFF' + lines.join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bundle-' + b.id + '-subscribers-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- الدخول ---------- */
  async function open(bundleId) {
    var m = ensureModal();
    m.style.display = 'flex';
    document.getElementById('bsubs-body').innerHTML = '<div style="padding:40px;text-align:center;font-weight:800;color:#64748b">جاري تحميل مشتركين الباقة...</div>';
    try {
      var d = await fetchAll(bundleId);
      state.bundle = d.bundle; state.rows = buildRows(d); state.q = ''; state.showPending = false;
      render();
    } catch (e) {
      document.getElementById('bsubs-body').innerHTML =
        '<div style="padding:26px;text-align:center;font-weight:800;color:#b91c1c">تعذر تحميل البيانات: ' + E((e && e.message) || 'خطأ غير معروف') + '</div>' +
        '<div style="text-align:center;margin-top:10px"><button onclick="BundleSubs.close()" style="background:#f1f5f9;border:0;border-radius:12px;padding:8px 16px;font-weight:900;cursor:pointer">إغلاق</button></div>';
    }
  }

  window.BundleSubs = {
    open: open,
    close: close,
    search: function (v) { state.q = v || ''; render(); },
    togglePending: function (on) { state.showPending = !!on; render(); },
    exportCsv: exportCsv
  };
})();
