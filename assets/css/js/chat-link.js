(function(){if(document.getElementById('fab-css'))return;var s=document.createElement('style');s.id='fab-css';s.textContent='@media(max-width:640px){#chat-fab,#push-fab,#ap-fab{padding:0!important;width:46px;height:46px;display:flex!important;align-items:center;justify-content:center;font-size:21px!important;border-radius:50%!important;opacity:.93}.fab-lbl{display:none}}';document.head.appendChild(s);})();
/* زر عائم "شات صفي" للمسجلين */
(function () {
  if (location.pathname.indexOf('chat.html') >= 0 || location.pathname.indexOf('login') >= 0 || location.pathname.indexOf('signup') >= 0) return;
  function go() {
    var c = (typeof supabaseClient !== 'undefined' && supabaseClient) || (typeof _supabase !== 'undefined' && _supabase) || (window.supabase && window.__sbChat);
    if (!c || !c.auth) return setTimeout(go, 1500);
    c.auth.getUser().then(function (r) {
      if (!r.data || !r.data.user) return;
      if (document.getElementById('chat-fab')) return;
      var a = document.createElement('a'); a.id = 'chat-fab'; a.href = 'chat.html';
      a.style.cssText = 'position:fixed;left:14px;bottom:76px;z-index:9990;background:linear-gradient(135deg,#059669,#047857);color:#fff;text-decoration:none;font:800 13px Cairo,Tahoma,sans-serif;padding:11px 16px;border-radius:99px;box-shadow:0 8px 22px rgba(4,120,87,.35)';
      a.innerHTML = '<span>💬</span><span class="fab-lbl"> شات صفي</span>';a.setAttribute('aria-label','شات صفي');
      document.body.appendChild(a);
    });
  }
  window.addEventListener('load', function () { setTimeout(go, 1200); });
})();
