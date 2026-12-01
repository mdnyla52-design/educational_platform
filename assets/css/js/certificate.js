/* شهادة تفوق - منصة العلم والإيمان (تصميم فاخر، طباعة A4 أفقي) */
(function () {
  var PLATFORM = 'منصة العلم والإيمان';
  var TEACHER = 'مستر مجدي شافعي';
  var RANKS = {
    1: { name: 'الأول', ord: '١', c: ['#fbeaa0', '#d9ac2b', '#8a6a10'], ink: '#7a5a08' },
    2: { name: 'الثاني', ord: '٢', c: ['#f6f8fa', '#b3bbc4', '#6b747e'], ink: '#4f5861' },
    3: { name: 'الثالث', ord: '٣', c: ['#f4cfa8', '#c47d42', '#7a4620'], ink: '#7a4620' }
  };
  var STAGES = { prep1: 'الصف الأول الإعدادي', prep2: 'الصف الثاني الإعدادي', prep3: 'الصف الثالث الإعدادي',
    sec1: 'الصف الأول الثانوي', sec2: 'الصف الثاني الثانوي', sec3: 'الصف الثالث الثانوي' };

  var BASE = (function () { try { var u = document.currentScript && document.currentScript.src; return u ? u.replace(/[^\/]*$/, '') : 'js/'; } catch (e) { return 'js/'; } })();
  (function () { if (typeof qrcode === 'undefined') { var t = document.createElement('script'); t.src = BASE + 'qrcode.min.js'; document.head.appendChild(t); } })();
  function qr(no) {
    try {
      if (typeof qrcode === 'undefined' || !no) return '';
      var q = qrcode(0, 'M'); q.addData(location.origin + '/verify-certificate.html?no=' + encodeURIComponent(no)); q.make();
      return '<div class="qrbox">' + q.createSvgTag({ scalable: true, margin: 0 }) + '</div>';
    } catch (e) { return ''; }
  }
  window.CertQR = qr;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function stageName(s) { var k = String(s || '').trim(); return STAGES[k.toLowerCase()] || k; }
  function fmtDate(v) { var d = new Date(v); return isNaN(d) ? '' : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }); }
  function num(n) { return Number(n || 0).toLocaleString('ar-EG'); }

  var CSS = '' +
  '@import url("https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=Reem+Kufi:wght@500;700&family=Cairo:wght@400;700;900&display=swap");' +
  '.cert{width:1123px;height:794px;position:relative;overflow:hidden;direction:rtl;font-family:"Amiri","Cairo",serif;color:#1d2b25;' +
  'background:radial-gradient(ellipse at 50% 40%,#fffef9 0%,#fbf5e4 62%,#efe4c4 100%);-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}' +
  '.cert *{box-sizing:border-box}' +
  '.cert .f1{position:absolute;inset:16px;border:5px solid #b88a1e;border-radius:4px}' +
  '.cert .f2{position:absolute;inset:28px;border:1.5px solid #c9a24a;border-radius:2px}' +
  '.cert .f3{position:absolute;inset:36px;border:1px solid rgba(11,61,46,.35)}' +
  '.cert .corner{position:absolute;width:120px;height:120px}' +
  '.cert .wm{position:absolute;left:50%;top:50%;transform:translate(-50%,-52%);width:520px;height:520px;opacity:.055}' +
  '.cert .inner{position:absolute;inset:52px 90px 46px;display:flex;flex-direction:column;align-items:center;text-align:center}' +
  '.cert .plat{font-family:"Reem Kufi","Cairo",sans-serif;font-weight:700;font-size:27px;color:#0b3d2e;letter-spacing:.5px;margin-top:6px;display:flex;align-items:center;gap:14px}' +
  '.cert .plat i{display:block;width:9px;height:9px;background:#b88a1e;transform:rotate(45deg)}' +
  '.cert .title{font-family:"Aref Ruqaa","Amiri",serif;font-weight:700;font-size:80px;line-height:1.15;color:#a37a12;margin-top:2px;text-shadow:0 2px 0 #f3e2a4,0 3px 6px rgba(120,90,10,.25)}' +
  '.cert .div{display:flex;align-items:center;gap:10px;margin:0 auto;width:420px}' +
  '.cert .div b{flex:1;height:2px;background:linear-gradient(90deg,transparent,#b88a1e)}' +
  '.cert .div b:last-child{background:linear-gradient(270deg,transparent,#b88a1e)}' +
  '.cert .div s{width:10px;height:10px;background:#b88a1e;transform:rotate(45deg);display:block}' +
  '.cert .lead{font-size:24px;color:#3b4a43;margin-top:22px}' +
  '.cert .name{font-family:"Aref Ruqaa","Amiri",serif;font-weight:700;color:#0b3d2e;line-height:1.3;margin-top:4px;padding:0 30px 6px;border-bottom:2px solid #c9a24a;max-width:820px}' +
  '.cert .body{font-size:25px;line-height:1.9;color:#2c3b34;max-width:830px;margin-top:20px}' +
  '.cert .body strong{color:' + '#0b3d2e' + ';font-weight:700}' +
  '.cert .foot{position:absolute;left:0;right:0;bottom:0;height:150px;display:flex;align-items:flex-end;justify-content:space-between}' +
  '.cert .sig,.cert .meta{width:290px;font-size:17px;color:#3b4a43}' +
  '.cert .sig .line{border-top:1.5px solid #8a6a10;margin-bottom:6px;width:100%}' +
  '.cert .sig .sn{font-family:"Aref Ruqaa","Amiri",serif;font-weight:700;font-size:28px;color:#0b3d2e;line-height:1.2;margin-bottom:2px}' +
  '.cert .sig .role{font-size:15px;color:#6a6a5a}' +
  '.cert .meta{text-align:center}' +
  '.cert .meta .no{direction:ltr;unicode-bidi:embed;font-family:"Cairo",sans-serif;font-weight:700;font-size:15px;letter-spacing:1px;color:#0b3d2e;margin-top:3px}' +
  '.cert .seal{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);width:170px;height:190px}' +
  '.cert .qrbox{width:62px;height:62px;margin:0 auto 4px;padding:3px;background:#fff;border:1px solid #c9a24a}.cert .qrbox svg{width:100%;height:100%;display:block}' +
  '.cert .vf{direction:ltr;font-family:"Cairo",sans-serif;font-size:9.5px;color:#8a8470;margin-top:4px;white-space:nowrap}' +
  '.cert .verify{position:absolute;left:0;right:0;bottom:-30px;font-family:"Cairo",sans-serif;font-size:10.5px;color:#8a8470;text-align:center;direction:ltr}' +
  '#cert-overlay{position:fixed;inset:0;z-index:99999;background:rgba(8,20,16,.93);display:flex;flex-direction:column;align-items:center;justify-content:flex-start;overflow:auto;padding:12px;font-family:"Cairo",sans-serif}' +
  '#cert-overlay .bar{display:flex;gap:10px;margin:4px 0 12px;flex-wrap:wrap;justify-content:center}' +
  '#cert-overlay .bar button{font-family:"Cairo",sans-serif;font-weight:900;font-size:14px;border:0;border-radius:12px;padding:10px 20px;cursor:pointer}' +
  '#cert-overlay .bar .pr{background:linear-gradient(135deg,#f3d77a,#c9a02a);color:#2a1f00}' +
  '#cert-overlay .bar .cl{background:#1f3a31;color:#e8dfc2;border:1px solid #3b5c50}' +
  '#cert-overlay .wrap{transform-origin:top center;flex:none;box-shadow:0 20px 60px rgba(0,0,0,.6)}' +
  '@media print{@page{size:297mm 210mm;margin:0}html,body{background:#fff!important;margin:0!important;padding:0!important;height:209mm!important;overflow:hidden!important}' +
  'body>*:not(#cert-overlay){display:none!important}' +
  '#cert-overlay{position:static!important;display:block!important;padding:0!important;background:none!important;overflow:hidden!important;height:209mm!important;width:297mm!important}' +
  '#cert-overlay,#cert-overlay *{visibility:visible!important}' +
  '#cert-overlay .bar{display:none!important}#cert-overlay .wrap{transform:none!important;box-shadow:none!important;width:297mm;height:209mm;overflow:hidden;margin:0!important;page-break-after:avoid}}';

  function corner(pos) {
    var t = { tl: '', tr: 'transform:scaleX(-1);', bl: 'transform:scaleY(-1);', br: 'transform:scale(-1,-1);' }[pos];
    var p = { tl: 'left:22px;top:22px;', tr: 'right:22px;top:22px;', bl: 'left:22px;bottom:22px;', br: 'right:22px;bottom:22px;' }[pos];
    return '<svg class="corner" style="' + p + t + '" viewBox="0 0 120 120" fill="none" stroke="#b88a1e" stroke-width="2">' +
      '<path d="M4 4H70M4 4V70" stroke-width="4"/><path d="M14 14H52M14 14V52" stroke-width="1.5"/>' +
      '<path d="M24 24C40 24 58 30 66 46C54 40 40 42 34 52C32 40 28 30 24 24Z" fill="#d9ac2b" fill-opacity=".25"/>' +
      '<circle cx="24" cy="24" r="5" fill="#b88a1e"/><path d="M30 80C44 78 52 70 54 58" stroke-width="1.5"/><path d="M80 30C78 44 70 52 58 54" stroke-width="1.5"/></svg>';
  }

  function seal(r, id) {
    var R = RANKS[r];
    return '<svg class="seal" viewBox="0 0 170 190">' +
      '<defs><radialGradient id="sg' + id + '" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="' + R.c[0] + '"/><stop offset=".55" stop-color="' + R.c[1] + '"/><stop offset="1" stop-color="' + R.c[2] + '"/></radialGradient></defs>' +
      '<path d="M52 118L36 186L62 172L78 188L90 126Z" fill="#0b3d2e"/><path d="M118 118L134 186L108 172L92 188L80 126Z" fill="#0f5240"/>' +
      '<path d="M52 118L36 186L62 172L70 181L82 124Z" fill="#000" opacity=".12"/>' +
      '<circle cx="85" cy="82" r="76" fill="url(#sg' + id + ')"/>' +
      '<circle cx="85" cy="82" r="76" fill="none" stroke="' + R.c[2] + '" stroke-width="2"/>' +
      '<circle cx="85" cy="82" r="66" fill="none" stroke="#fffbe8" stroke-opacity=".8" stroke-width="2" stroke-dasharray="3 4"/>' +
      '<circle cx="85" cy="82" r="56" fill="none" stroke="' + R.c[2] + '" stroke-opacity=".7" stroke-width="1.5"/>' +
      '<text x="85" y="62" text-anchor="middle" font-family="Cairo,sans-serif" font-weight="700" font-size="14" fill="' + R.ink + '">المركز</text>' +
      '<text x="85" y="108" text-anchor="middle" font-family="Aref Ruqaa,Amiri,serif" font-weight="700" font-size="58" fill="' + R.ink + '">' + R.ord + '</text>' +
      '<text x="85" y="126" text-anchor="middle" font-family="Cairo,sans-serif" font-weight="700" font-size="9.5" fill="' + R.ink + '">لوحة الشرف</text>' +
      '</svg>';
  }

  var uid = 0;
  function render(c) {
    var r = RANKS[c.rank] || RANKS[1];
    var nm = esc(c.student_name || 'طالب متفوق');
    var fs = nm.length > 34 ? 38 : nm.length > 24 ? 46 : 58;
    uid++;
    return '<div class="cert">' +
      '<div class="f1"></div><div class="f2"></div><div class="f3"></div>' +
      corner('tl') + corner('tr') + corner('bl') + corner('br') +
      '<svg class="wm" viewBox="0 0 100 100" fill="none" stroke="#0b3d2e" stroke-width="1.2"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="38"/><path d="M50 8L56 44L92 50L56 56L50 92L44 56L8 50L44 44Z" fill="#0b3d2e" fill-opacity=".5"/></svg>' +
      '<div class="inner">' +
        '<div class="plat"><i></i>' + PLATFORM + '<i></i></div>' +
        '<div class="title">شهادة تفوق وتقدير</div>' +
        '<div class="div"><b></b><s></s><b></b></div>' +
        '<div class="lead">تتشرف إدارة ' + PLATFORM + ' بمنح هذه الشهادة إلى</div>' +
        '<div class="name" style="font-size:' + fs + 'px">' + nm + '</div>' +
        '<div class="body">تقديرًا للتفوق والاجتهاد، وعن احتلال <strong>المركز ' + r.name + '</strong> في لوحة شرف الأبطال لمرحلة <strong>' + esc(stageName(c.stage)) + '</strong> عن الأسبوع <strong>' + num(c.week_number) + '</strong> لعام <strong>' + String(c.year).replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }) + '</strong> بمجموع <strong>' + num(c.weekly_points) + '</strong> نقطة.<br>نتمنى لكم دوام التوفيق والنجاح.</div>' +
        '<div class="foot">' +
          '<div class="sig"><div class="sn">' + TEACHER + '</div><div class="line"></div><div class="role">إدارة المنصة</div></div>' +
          '<div class="meta">' + qr(c.cert_no) + '<div>تاريخ الإصدار: ' + fmtDate(c.issued_at) + '</div><div class="no">' + esc(c.cert_no) + '</div><div class="vf">للتحقق من الشهادة: ' + esc(location.host || 'educational-platform-eta-one.vercel.app') + '/verify-certificate.html</div></div>' +
        '</div>' +
      '</div>' +
      seal(c.rank, uid) +
    '</div>';
  }

  function ensureCss() {
    if (document.getElementById('cert-css')) return;
    var s = document.createElement('style'); s.id = 'cert-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function close() { var o = document.getElementById('cert-overlay'); if (o) o.remove(); window.removeEventListener('resize', fit); }
  function fit() {
    var w = document.querySelector('#cert-overlay .wrap'); if (!w) return;
    var sc = Math.min(1, (window.innerWidth - 24) / 1123, (window.innerHeight - 80) / 794);
    w.style.transform = 'scale(' + sc + ')';
    w.style.marginBottom = (-(794 * (1 - sc))) + 'px';
    w.style.marginLeft = w.style.marginRight = (-(1123 * (1 - sc)) / 2) + 'px';
  }
  function open(c) {
    ensureCss(); close();
    var o = document.createElement('div'); o.id = 'cert-overlay';
    o.innerHTML = '<div class="bar"><button class="pr" type="button">🖨️ طباعة / حفظ PDF</button><button class="cl" type="button">إغلاق</button></div><div class="wrap">' + render(c) + '</div>';
    document.body.appendChild(o);
    o.querySelector('.pr').onclick = function () { window.print(); };
    o.querySelector('.cl').onclick = close;
    window.addEventListener('resize', fit); fit();
  }
  window.Cert = { render: render, open: open, close: close, stageName: stageName, rankName: function (r) { return (RANKS[r] || RANKS[1]).name; }, css: CSS };
})();
