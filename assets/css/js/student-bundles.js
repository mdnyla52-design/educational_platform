/* باقات الكورسات في لوحة الطالب: كذا كورس بسعر أقل، واشتراك واحد بيفعّلهم كلهم */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return (Math.round(Number(n) * 100) / 100) + ' ج.م'; }
  async function run() {
    try {
      if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
      var list = document.getElementById('courses-list'); if (!list) return;
      var u = await supabaseClient.auth.getUser(); var user = u && u.data && u.data.user; if (!user) return;
      var bq = await supabaseClient.from('bundles').select('*').eq('is_active', true).or('expires_at.is.null,expires_at.gt.' + new Date().toISOString()).order('created_at', { ascending: false });
      var bundles = bq.data || []; if (!bundles.length) return;
      var ids = {}; bundles.forEach(function (b) { b.course_ids.forEach(function (c) { ids[c] = 1; }); });
      var cq = await supabaseClient.from('courses').select('id,title,price,stage,is_visible').in('id', Object.keys(ids).map(Number));
      var courses = {}; (cq.data || []).forEach(function (c) { courses[c.id] = c; });
      var pr = await supabaseClient.from('profiles').select('stage').eq('id', user.id).maybeSingle();
      var myStage = pr.data && pr.data.stage ? formatStage(pr.data.stage) : null;
      var sq = await supabaseClient.from('course_subscriptions').select('course_id,status').eq('student_id', user.id);
      var mine = {}; (sq.data || []).forEach(function (s) { if (s.status === 'active') mine[s.course_id] = 1; });
      var rq = await supabaseClient.from('subscription_requests').select('bundle_id,status').eq('student_id', user.id).eq('status', 'pending').not('bundle_id', 'is', null);
      var pend = {}; (rq.data || []).forEach(function (r) { pend[r.bundle_id] = 1; });

      var cards = bundles.filter(function (b) {
        var cs = b.course_ids.map(function (id) { return courses[id]; }).filter(Boolean);
        if (cs.length < 2) return false;
        if (cs.every(function (c) { return mine[c.id]; })) return false;
        if (myStage && !cs.some(function (c) { return !c.stage || formatStage(c.stage) === myStage; })) return false;
        if (myStage && b.stage && formatStage(b.stage) !== myStage) return false;
        return true;
      }).map(function (b) {
        var cs = b.course_ids.map(function (id) { return courses[id]; }).filter(Boolean);
        var sum = cs.reduce(function (a, c) { return a + (Number(c.price) || 0); }, 0);
        var ownedSum = cs.reduce(function (a, c) { return a + (mine[c.id] ? (Number(c.price) || 0) : 0); }, 0);
        var credit = sum > 0 ? Math.min(Math.round(ownedSum * Number(b.price) / sum), Number(b.price)) : 0;
        var myPrice = Number(b.price) - credit;
        var save = sum - myPrice;
        var btn = pend[b.id]
          ? '<button disabled class="w-full bg-amber-500 text-white font-bold py-3 rounded-xl text-xs opacity-90 cursor-not-allowed">قيد المراجعة</button>'
          : '<a href="checkout.html?bundle_id=' + b.id + '" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5"><span>اشترك في الباقة</span><i class="fa-solid fa-cart-plus text-[10px]"></i></a>';
        return '<div class="bg-gradient-to-b from-white to-emerald-50/40 rounded-3xl border border-emerald-200/70 shadow-sm p-5 space-y-3 relative">' +
          '<div class="flex justify-between items-start"><span class="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2.5 py-1 rounded-md">📦 باقة</span>' + (save > 0 ? '<span class="bg-amber-50 text-amber-700 text-[10px] font-black px-2.5 py-1 rounded-md">وفّر ' + money(save) + '</span>' : '') + '</div>' +
          '<h3 class="font-black text-gray-950 text-base leading-tight">' + esc(b.title) + '</h3>' +
          (b.description ? '<p class="text-xs text-gray-500 font-medium">' + esc(b.description) + '</p>' : '') +
          '<ul class="text-[11px] font-semibold text-gray-600 space-y-1">' + cs.map(function (c) { return '<li>' + (mine[c.id] ? '✅ ' : '• ') + esc(c.title) + '</li>'; }).join('') + '</ul>' +
          '<div class="flex justify-between items-center text-xs font-bold"><span class="text-gray-400">سعر الباقة:</span><span><span class="line-through text-gray-400 ml-2">' + money(sum) + '</span><span class="text-slate-900 bg-gray-100 px-2.5 py-1 rounded-lg font-black">' + money(myPrice) + '</span></span></div>' + (credit > 0 ? '<div class="text-[10px] font-bold text-emerald-700">اتخصم ' + money(credit) + ' لأنك مشترك في جزء من الباقة</div>' : '') +
          '<div class="pt-1">' + btn + '</div></div>';
      });
      if (!cards.length) return;
      var sec = document.getElementById('bundles-section');
      if (!sec) { sec = document.createElement('div'); sec.id = 'bundles-section'; sec.className = 'space-y-3'; list.insertAdjacentElement('afterend', sec); }
      sec.innerHTML = '<div class="space-y-1 pt-2"><h2 class="text-lg md:text-xl font-black text-gray-950 flex items-center gap-2"><i class="fa-solid fa-box-open text-emerald-600 text-base"></i> باقات بسعر أقل</h2><p class="text-xs text-gray-400 font-medium">اشترك في أكتر من كورس مرة واحدة ووفّر</p></div><div class="grid grid-cols-1 md:grid-cols-2 gap-6">' + cards.join('') + '</div>';
    } catch (e) { console.error('bundles', e); }
  }
  document.addEventListener('DOMContentLoaded', function () { setTimeout(run, 1200); });
})();
