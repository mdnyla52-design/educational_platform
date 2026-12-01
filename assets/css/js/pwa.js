/* تثبيت المنصة كتطبيق (PWA): تسجيل الـservice worker + زرار التثبيت + شرح الآيفون */
(function () {
  if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () { }); });
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (standalone) return;
  var path = location.pathname;
  if (/admain-dashboard|exam\.html|review-exam|live\.html|reset_password|verify-certificate|checkout/.test(path)) return;
  try { if (localStorage.getItem('pwaDismissed') && Date.now() - +localStorage.getItem('pwaDismissed') < 7 * 864e5) return; } catch (e) { }
  var ua = navigator.userAgent || '', isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /android/i.test(ua);
  if (!isIOS && !isAndroid) { /* على الكمبيوتر نظهر الزرار فقط لو المتصفح يدعم التثبيت */ }
  var deferred = null, bar = null;
  function build(onInstall) {
    if (bar) return; bar = document.createElement('div'); bar.id = 'pwa-bar';
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;background:#0f172a;color:#fff;border-radius:18px;padding:12px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,.35);font-family:Cairo,Tahoma,sans-serif;direction:rtl';
    bar.innerHTML = '<img src="/assets/icons/icon-192.png" alt="" style="width:40px;height:40px;border-radius:10px;background:#fff;flex:none"><div style="flex:1;min-width:0;font-size:13px;font-weight:800;line-height:1.5">ثبّت تطبيق المنصة<div style="font-size:11px;font-weight:600;opacity:.7">يفتح من الشاشة الرئيسية زي أي تطبيق</div></div><a href="/app.html" style="color:#7dd3fc;font-size:11px;font-weight:700;flex:none;text-decoration:underline;display:'+(isAndroid?'inline':'none')+'">ملف APK</a><button id="pwa-go" style="background:#10b981;color:#fff;border:0;border-radius:12px;padding:9px 14px;font-weight:800;font-size:13px;flex:none">تثبيت</button><button id="pwa-x" aria-label="إغلاق" style="background:none;border:0;color:#94a3b8;font-size:18px;padding:4px 6px;flex:none">✕</button>';
    document.body.appendChild(bar);
    bar.querySelector('#pwa-go').onclick = onInstall;
    bar.querySelector('#pwa-x').onclick = function () { try { localStorage.setItem('pwaDismissed', String(Date.now())); } catch (e) { } bar.remove(); };
  }
  function iosGuide() {
    var m = document.createElement('div'); m.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.7);display:flex;align-items:flex-end;justify-content:center;font-family:Cairo,Tahoma,sans-serif;direction:rtl';
    m.innerHTML = '<div style="background:#fff;border-radius:22px 22px 0 0;padding:20px 18px 26px;width:100%;max-width:420px;color:#0f172a"><div style="font-weight:900;font-size:16px;margin-bottom:10px">تثبيت التطبيق على الآيفون</div><ol style="padding:0 18px 0 0;line-height:2.1;font-size:14px;font-weight:700;margin:0"><li>افتح الموقع من متصفح <b>Safari</b> (مش كروم).</li><li>اضغط زرار المشاركة <b>(المربع اللي فيه سهم لفوق)</b> أسفل الشاشة.</li><li>انزل واختار <b>"إضافة إلى الشاشة الرئيسية"</b>.</li><li>اضغط <b>"إضافة"</b>، وهتلاقي الأيقونة على شاشتك.</li></ol><button id="pwa-ok" style="margin-top:14px;width:100%;background:#0f172a;color:#fff;border:0;border-radius:14px;padding:12px;font-weight:800;font-size:15px">تمام</button></div>';
    document.body.appendChild(m); m.querySelector('#pwa-ok').onclick = function () { m.remove(); };
    m.onclick = function (e) { if (e.target === m) m.remove(); };
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); deferred = e;
    build(function () { if (!deferred) return; deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; if (bar) bar.remove(); }); });
  });
  window.addEventListener('appinstalled', function () { if (bar) bar.remove(); });
  if (isIOS) window.addEventListener('load', function () { setTimeout(function () { build(iosGuide); }, 2500); });
  window.__pwaDebug = function () { return { deferred: !!deferred, bar: !!bar, isIOS: isIOS }; };
})();
