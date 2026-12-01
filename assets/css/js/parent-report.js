/* رسالة تقرير ولي الأمر (واتساب) - منصة العلم والإيمان */
(function () {
  var TEACHER = 'مستر مجدي شافعي', PLATFORM = 'منصة العلم والإيمان';
  var WATCH_START = '١ ديسمبر ٢٠٢٦';   // تاريخ بداية تسجيل المشاهدة الحقيقية
  var MAX_ENCODED = 6500;               // حد آمن لطول النص بعد الترميز في رابط واتساب

  function toLatinDigits(s) { return String(s == null ? '' : s).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }); }
  // رقم مصري صالح => 20XXXXXXXXXX ، غير كده null
  function normalizePhone(raw) {
    var d = toLatinDigits(raw).replace(/[\s\-\+\(\)\.]/g, '');
    if (/^01[0125]\d{8}$/.test(d)) return '20' + d.slice(1);
    if (/^201[0125]\d{8}$/.test(d)) return d;
    if (/^00201[0125]\d{8}$/.test(d)) return d.slice(2);
    return null;
  }
  function cut(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; }
  function ar(n) { return String(n); }
  function dateAr(v) { var d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }); }
  function avg(a) { return a.length ? Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length) : 0; }

  function build(r, note, level) {
    var L = [];
    var exams = r.exams || [], courses = r.courses || [];
    var scores = exams.map(function (e) { return Number(e.score) || 0; });
    var done = 0, total = 0, mins = 0;
    courses.forEach(function (c) { done += c.lectures_done; total += c.lectures_total; mins += c.minutes; });
    L.push('السلام عليكم ورحمة الله وبركاته');
    L.push('ولي أمر الطالب/ة: *' + r.name + '*');
    L.push('تقرير ' + PLATFORM + ' بتاريخ ' + dateAr(new Date()));
    L.push('――――――――');
    L.push('👤 الكود: ' + (r.code || '---') + ' | ' + (r.stage || '---') + (r.governorate ? ' | ' + r.governorate : ''));
    L.push('📅 مشترك من: ' + dateAr(r.joined) + (r.last_active ? ' | آخر دخول: ' + dateAr(r.last_active) : ''));
    L.push('');
    var rankTxt = r.rank ? ('المركز *' + r.rank + '* من ' + r.rank_of + ' في مرحلته هذا الأسبوع') : 'لم يدخل ترتيب هذا الأسبوع بعد';
    L.push('🏆 لوحة الشرف: ' + rankTxt);
    L.push('⭐ النقاط: ' + r.weekly_points + ' هذا الأسبوع | ' + r.total_points + ' إجمالي | 🔥 ' + r.streak + ' يوم متتالي');
    if (r.certificates > 0 || r.honor_streak >= 3) {
      L.push('🎖️ شهادات التفوق: 🥇' + r.gold + ' 🥈' + r.silver + ' 🥉' + r.bronze + (r.honor_streak >= 3 ? ' | 🦅 صقر الصدارة' : ''));
    }
    L.push('');
    // الامتحانات
    var tl = level >= 1 ? 16 : 40;
    if (!exams.length) {
      L.push('📝 الامتحانات: لم يؤدِّ أي امتحان بعد');
    } else {
      L.push('📝 الامتحانات (' + exams.length + ') - المتوسط ' + avg(scores) + '%:');
      var shown = exams, rest = [];
      if (level >= 2 && exams.length > 5) { shown = exams.slice(-5); rest = exams.slice(0, -5); }
      shown.forEach(function (e) { L.push('• ' + cut(e.title, tl) + ': ' + e.score); });
      if (rest.length) L.push('• و' + rest.length + ' امتحان سابق (متوسطها ' + avg(rest.map(function (e) { return Number(e.score) || 0; })) + '%) - ملخّصة لضيق المساحة');
    }
    L.push('');
    // الكورسات والمشاهدة
    if (!courses.length) {
      L.push('📚 الكورسات: غير مشترك في كورسات حاليًا');
    } else {
      L.push('📚 الكورسات المشترك فيها (' + courses.length + '):');
      if (level >= 3) {
        L.push('• ' + courses.length + ' كورس، إجمالي ' + total + ' محاضرة');
      } else {
        var cl = level >= 2 ? 18 : (level >= 1 ? 24 : 34);
        courses.forEach(function (c) { L.push('• ' + cut(c.title, cl) + ' (' + c.lectures_done + '/' + c.lectures_total + ')'); });
      }
    }
    L.push('🎬 المشاهدة: أكمل ' + done + ' من ' + total + ' محاضرة' + (total ? ' (' + Math.round(done * 100 / total) + '%)' : '') + ' | ' + mins + ' دقيقة فعلية');
    L.push('(تسجيل المشاهدة الفعلية بدأ من ' + WATCH_START + ')');
    if (note && note.trim()) { L.push(''); L.push('📌 ملاحظات: ' + note.trim()); }
    L.push('');
    L.push('مع تحيات ' + TEACHER);
    L.push(PLATFORM);
    return L.join('\n');
  }

  // أطول مستوى تفصيل يدخل في حد الرابط
  function buildFit(r, note) {
    var lvl = 0, txt = build(r, note, 0);
    while (encodeURIComponent(txt).length > MAX_ENCODED && lvl < 3) { lvl++; txt = build(r, note, lvl); }
    return { text: txt, level: lvl, encoded: encodeURIComponent(txt).length };
  }
  function link(phone, text) { return 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text); }

  window.ParentReport = { normalizePhone: normalizePhone, build: build, buildFit: buildFit, link: link, MAX_ENCODED: MAX_ENCODED };
})();
