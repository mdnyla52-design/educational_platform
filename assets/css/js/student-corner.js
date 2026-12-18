/* ركن التحديات وركن الامتحانات في لوحة الطالب */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  async function run() {
    try {
      if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
      var list = document.getElementById('courses-list');
      if (!list) return;
      var column = list.closest('.lg\\:col-span-8') || list.parentElement;

      // زرارين ثابتين دايماً في أول الصفحة: ركن الامتحانات + ركن المذكرات
      // (مش مربوطين بوجود محتوى - الطالب لازم يلاقي الركن مهما كان فاضي)
      var quick = document.createElement('div');
      quick.className = 'grid grid-cols-1 sm:grid-cols-2 gap-3';
      quick.innerHTML =
        '<a href="exams-room.html" class="flex items-center gap-3 bg-gradient-to-l from-emerald-600 to-teal-600 rounded-3xl p-4 shadow-sm hover:shadow-md active:scale-[0.99] transition-all">' +
        '<div class="w-11 h-11 rounded-2xl bg-white/15 text-white flex items-center justify-center text-xl flex-shrink-0"><i class="fa-solid fa-clipboard-list"></i></div>' +
        '<div class="flex-1 min-w-0"><div class="font-black text-white text-sm">📝 ركن الامتحانات</div>' +
        '<div class="text-[11px] font-bold text-emerald-100/90">كل امتحانات كورساتك في مكان واحد</div></div>' +
        '<i class="fa-solid fa-chevron-left text-white/70 text-xs"></i></a>' +
        '<a href="notes.html" class="flex items-center gap-3 bg-gradient-to-l from-violet-600 to-indigo-600 rounded-3xl p-4 shadow-sm hover:shadow-md active:scale-[0.99] transition-all">' +
        '<div class="w-11 h-11 rounded-2xl bg-white/15 text-white flex items-center justify-center text-xl flex-shrink-0"><i class="fa-solid fa-book-open"></i></div>' +
        '<div class="flex-1 min-w-0"><div class="font-black text-white text-sm">📚 ركن المذكرات</div>' +
        '<div class="text-[11px] font-bold text-violet-100/90">مذكرات وملفات المنهج - حمّلها أو افتحها</div></div>' +
        '<i class="fa-solid fa-chevron-left text-white/70 text-xs"></i></a>';
      column.insertBefore(quick, column.firstChild);

      // ركن التحديات والمسابقات: صفحات بينشرها المستر وبتفتح جوه المنصة
      var u = await supabaseClient.auth.getUser(); var user = u && u.data && u.data.user;
      if (!user) return;
      var pr = await supabaseClient.from('profiles').select('stage').eq('id', user.id).maybeSingle();
      var myStage = pr.data && pr.data.stage ? pr.data.stage : null;
      var q = await supabaseClient.from('corner_pages').select('*').eq('is_active', true).order('sort_order').order('created_at', { ascending: false });
      var items = (q.data || []).filter(function (x) { return !x.stage || !myStage || x.stage === myStage; });
      function card(x) {
        return '<a href="page.html?id=' + x.id + '" class="min-w-[150px] flex-1 bg-gradient-to-b from-white to-violet-50/60 border border-violet-200/70 rounded-3xl p-4 text-center space-y-2 hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all">' +
          '<div class="text-3xl">' + esc(x.emoji || '🎯') + '</div>' +
          '<div class="font-black text-gray-950 text-xs leading-snug">' + esc(x.title) + '</div>' +
          '<div class="text-[10px] font-bold text-violet-600">' + (x.kind === 'pdf' ? 'ملف PDF' : x.kind === 'link' ? 'رابط' : x.kind === 'exam' ? 'امتحان مسابقة' : 'صفحة تفاعلية') + '</div>' +
          '</a>';
      }
      function section(title, icon, sub, list, linkHref, emptyMsg) {
        var sec = document.createElement('div');
        sec.className = 'space-y-3';
        var more = linkHref ? '<a href="' + linkHref + '" class="text-[11px] font-black text-violet-600 bg-violet-50 border border-violet-200/70 px-3 py-1.5 rounded-full whitespace-nowrap active:scale-95 transition-all">عرض الكل ←</a>' : '';
        var body = list.length
          ? '<div class="flex gap-3 overflow-x-auto pb-2">' + list.map(card).join('') + '</div>'
          : '<div class="bg-white border border-dashed border-gray-200 rounded-3xl py-6 text-center text-[11px] font-bold text-gray-400">' + esc(emptyMsg || 'مفيش محتوى منشور حاليًا.') + '</div>';
        sec.innerHTML = '<div class="space-y-1"><div class="flex items-center justify-between gap-2"><h2 class="text-lg md:text-xl font-black text-gray-950 flex items-center gap-2"><i class="fa-solid ' + icon + ' text-violet-600 text-base"></i> ' + title + '</h2>' + more + '</div>' +
          '<p class="text-xs text-gray-400 font-medium">' + sub + '</p></div>' + body;
        return sec;
      }
      var challenges = items.filter(function (x) { return (x.category || 'challenge') === 'challenge'; });
      var notes = items.filter(function (x) { return x.category === 'notes'; });
      if (challenges.length) column.insertBefore(section('ركن التحديات والمسابقات', 'fa-bullseye', 'تحديات ومسابقات بينشرها مستر مجدي - بتفتح جوه المنصة', challenges), column.firstChild);
      // قسم المذكرات بيظهر دايماً - ولو فاضي برسالة واضحة
      column.insertBefore(section('ركن المذكرات', 'fa-book-open', 'مذكرات وملفات المنهج من مستر مجدي - حمّلها أو افتحها جوه المنصة', notes, 'notes.html', 'مفيش مذكرات حاليًا - هتلاقيها هنا أول ما المستر ينزلها.'), column.firstChild);
    } catch (e) { /* الركن إضافة اختيارية - أي خطأ ما يأثرش على اللوحة */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
