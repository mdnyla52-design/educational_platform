/* نوع الأدمن: كامل / محدود
   الأدمن المحدود مالوش تاب الإحصائيات ولا الأرشيف، ومفيش أي رقم مالي بيظهر في اللوحة.
   الحجب الحقيقي على السيرفر (RLS + دوال)، والملف ده بيمنع العرض والوصول من الشاشة. */
(function () {
  var MASK = '—';

  window.ADMIN_TYPE = window.ADMIN_TYPE || null;
  window.CURRENT_ADMIN_ID = window.CURRENT_ADMIN_ID || null;
  window.adminMask = MASK;

  window.isLimitedAdmin = function () { return window.ADMIN_TYPE === 'limited'; };

  // رقم مالي: للأدمن المحدود بيظهر شرطة بدل الرقم
  window.mny = function (v) {
    if (window.isLimitedAdmin()) return MASK;
    if (v === null || v === undefined || v === '') return MASK;
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    return (Math.round(n * 100) / 100) + ' ج.م';
  };

  // نص فيه رقم مالي (زي ملاحظة أو رسالة)
  window.mnyText = function (v) {
    if (window.isLimitedAdmin()) return MASK;
    if (v === null || v === undefined || v === '') return MASK;
    return String(v);
  };

  window.applyAdminRoleUI = function () {
    if (!window.isLimitedAdmin()) return;
    document.body.classList.add('limited-admin');
    ['stats', 'archive'].forEach(function (id) {
      var btn = document.getElementById('tab-' + id + '-btn');
      if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
      var panel = document.getElementById('panel-' + id);
      if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    });
    // الأدمن المحدود ميقدرش يعمل أدمن كامل (السيرفر بيمنعها كمان)
    var sel = document.getElementById('newAdminType');
    if (sel) {
      var full = sel.querySelector('option[value="full"]');
      if (full && full.parentNode) full.parentNode.removeChild(full);
      sel.value = 'limited';
    }
  };
})();
