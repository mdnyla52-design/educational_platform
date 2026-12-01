/* شهادة إتمام الكورس (للطالب + التحقق) */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function fmtDate(v) { var d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }); }
  var TEACHER = 'مستر مجدي شافعي', PLATFORM = 'منصة العلم والإيمان';
  function corner(pos) {
    var t = { tl: '', tr: 'transform:scaleX(-1);', bl: 'transform:scaleY(-1);', br: 'transform:scale(-1,-1);' }[pos];
    var p = { tl: 'left:22px;top:22px;', tr: 'right:22px;top:22px;', bl: 'left:22px;bottom:22px;', br: 'right:22px;bottom:22px;' }[pos];
    return '<svg class="corner" style="' + p + t + '" viewBox="0 0 120 120" fill="none" stroke="#0b6b4a" stroke-width="2"><path d="M4 4H70M4 4V70" stroke-width="4"/><path d="M14 14H52M14 14V52" stroke-width="1.5"/><circle cx="24" cy="24" r="5" fill="#b88a1e"/><path d="M30 80C44 78 52 70 54 58" stroke-width="1.5"/><path d="M80 30C78 44 70 52 58 54" stroke-width="1.5"/></svg>';
  }
  function seal() {
    return '<svg class="seal" viewBox="0 0 170 190"><defs><radialGradient id="cg" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#7be0b1"/><stop offset=".55" stop-color="#0f8a5c"/><stop offset="1" stop-color="#064e3b"/></radialGradient></defs>' +
      '<path d="M52 118L36 186L62 172L78 188L90 126Z" fill="#a37a12"/><path d="M118 118L134 186L108 172L92 188L80 126Z" fill="#c9a02a"/>' +
      '<circle cx="85" cy="82" r="76" fill="url(#cg)"/><circle cx="85" cy="82" r="76" fill="none" stroke="#d9ac2b" stroke-width="3"/><circle cx="85" cy="82" r="64" fill="none" stroke="#fffbe8" stroke-opacity=".8" stroke-width="2" stroke-dasharray="3 4"/>' +
      '<path d="M55 84l20 20 42-44" fill="none" stroke="#fff8d6" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<text x="85" y="140" text-anchor="middle" font-family="Cairo,sans-serif" font-weight="700" font-size="12" fill="#fff8d6">إتمام الكورس</text></svg>';
  }
  function render(c) {
    var nm = esc(c.student_name || 'طالب'), fs = nm.length > 34 ? 38 : nm.length > 24 ? 46 : 58;
    return '<div class="cert"><div class="f1"></div><div class="f2"></div><div class="f3"></div>' + corner('tl') + corner('tr') + corner('bl') + corner('br') +
      '<div class="inner"><div class="plat"><i></i>' + PLATFORM + '<i></i></div><div class="title" style="font-size:72px">شهادة إتمام كورس</div><div class="div"><b></b><s></s><b></b></div>' +
      '<div class="lead">تشهد إدارة ' + PLATFORM + ' بأن الطالب / الطالبة</div><div class="name" style="font-size:' + fs + 'px">' + nm + '</div>' +
      '<div class="body">قد أتمّ بنجاح جميع محاضرات وامتحانات كورس <strong>«' + esc(c.course_title) + '»</strong>' + (c.stage ? ' لمرحلة <strong>' + esc(window.Cert ? Cert.stageName(c.stage) : c.stage) + '</strong>' : '') + '، بمتوسط درجات <strong>' + (c.avg_score || 0) + '%</strong>. نسأل الله له التوفيق والسداد.</div>' +
      '<div class="foot"><div class="sig"><div class="sn">' + TEACHER + '</div><div class="line"></div><div class="role">إدارة المنصة</div></div>' +
      '<div class="meta">' + (window.CertQR ? CertQR(c.cert_no) : '') + '<div>تاريخ الإصدار: ' + fmtDate(c.issued_at) + '</div><div class="no">' + esc(c.cert_no) + '</div><div class="vf">للتحقق: ' + esc(location.host) + '/verify-certificate.html</div></div></div></div>' + seal() + '</div>';
  }
  function close() { var o = document.getElementById('cert-overlay'); if (o) o.remove(); window.removeEventListener('resize', fit); }
  function fit() {
    var w = document.querySelector('#cert-overlay .wrap'); if (!w) return;
    var sc = Math.min(1, (window.innerWidth - 24) / 1123, (window.innerHeight - 80) / 794);
    w.style.transform = 'scale(' + sc + ')'; w.style.marginBottom = (-(794 * (1 - sc))) + 'px'; w.style.marginLeft = w.style.marginRight = (-(1123 * (1 - sc)) / 2) + 'px';
  }
  function open(c) {
    if (!document.getElementById('cert-css') && window.Cert) { var s = document.createElement('style'); s.id = 'cert-css'; s.textContent = Cert.css; document.head.appendChild(s); }
    close(); var o = document.createElement('div'); o.id = 'cert-overlay';
    o.innerHTML = '<div class="bar"><button class="pr" type="button">🖨️ طباعة / حفظ PDF</button><button class="cl" type="button">إغلاق</button></div><div class="wrap">' + render(c) + '</div>';
    document.body.appendChild(o); o.querySelector('.pr').onclick = function () { window.print(); }; o.querySelector('.cl').onclick = close;
    window.addEventListener('resize', fit); fit();
  }
  window.CourseCert = { render: render, open: open };

  // ===== قسم الطالب =====
  var sbc = function () { return (typeof supabaseClient !== 'undefined') ? supabaseClient : null; };
  window.__ccList = [];
  window.ccOpen = function (i) { var x = window.__ccList[i]; if (x && x.cert) open(x.cert); };
  window.ccClaim = async function (i, btn) {
    var x = window.__ccList[i]; if (!x) return; btn.disabled = true; btn.textContent = '...';
    var r = await sbc().rpc('claim_course_certificate', { p_course: x.course_id });
    if (r.error) { btn.disabled = false; btn.textContent = 'تعذر الإصدار، حاول مرة أخرى'; return; }
    await load(); window.__ccList.forEach(function (y, j) { if (y.course_id === x.course_id && y.cert) open(y.cert); });
  };
  async function load() {
    var box = document.getElementById('course-certs-box'); if (!box || !sbc()) return;
    var r = await sbc().rpc('my_course_progress');
    if (r.error) { box.innerHTML = ''; return; }
    var list = r.data || []; window.__ccList = list;
    if (!list.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="text-xs font-black text-slate-700 mb-2 mt-1">🎓 شهادات إتمام الكورسات</div>' + list.map(function (x, i) {
      var p = x.p || {}, lt = p.lectures_total || 0, ld = p.lectures_done || 0, et = p.exams_total || 0, ep = p.exams_passed || 0;
      var ok = lt > 0 && ld >= lt && ep >= et, pct = lt ? Math.round(ld * 100 / lt) : 0;
      var act = x.cert ? '<button type="button" onclick="ccOpen(' + i + ')" class="shrink-0 bg-emerald-700 text-white text-[11px] font-black rounded-xl px-3 py-2">عرض الشهادة</button>'
        : ok ? '<button type="button" onclick="ccClaim(' + i + ',this)" class="shrink-0 bg-amber-500 text-white text-[11px] font-black rounded-xl px-3 py-2">احصل على شهادتك 🎓</button>'
        : '<span class="shrink-0 text-[10px] font-bold text-gray-400">لسه مكتملتش</span>';
      return '<div class="rounded-2xl border border-emerald-100 bg-white p-3 mb-2"><div class="flex items-center justify-between gap-2"><div class="min-w-0"><div class="font-black text-xs text-slate-800 truncate">' + esc(x.title) + '</div><div class="text-[10px] font-bold text-gray-500 mt-0.5">محاضرات: ' + ld + '/' + lt + ' • امتحانات ناجحة: ' + ep + '/' + et + '</div></div>' + act + '</div><div class="h-1.5 bg-gray-100 rounded-full mt-2 overflow-hidden"><div class="h-full bg-emerald-500" style="width:' + pct + '%"></div></div></div>';
    }).join('');
  }
  document.addEventListener('DOMContentLoaded', function () {
    var anchor = document.getElementById('my-certificates-list'); if (!anchor) return;
    var box = document.createElement('div'); box.id = 'course-certs-box'; box.className = 'mt-3';
    anchor.parentNode.insertBefore(box, anchor.nextSibling);
    setTimeout(load, 1800);
  });
})();
