/* رابط ولي الأمر: يتضاف تلقائيًا في رسالة واتساب + نسخ + تجديد */
(function () {
  var PR = window.ParentReport; if (!PR) return;
  var current = '';
  function linkFor(token) { return location.origin + '/parent.html?t=' + token; }
  function addLink(text) {
    if (!current) return text;
    var line = '\n\n🔗 رابط متابعة مستوى ابنك لحظة بلحظة:\n' + current;
    return text.indexOf(current) >= 0 ? text : text + line;
  }
  ['buildFit', 'buildCourseFit'].forEach(function (k) {
    var o = PR[k];
    PR[k] = function () { var f = o.apply(this, arguments); f.text = addLink(f.text); f.encoded = encodeURIComponent(f.text).length; return f; };
  });
  var orig = window.openParentReport;
  window.openParentReport = async function (studentId, courseId) {
    current = '';
    try {
      var q = await _supabase.from('profiles').select('parent_token').eq('id', studentId).single();
      if (q.data && q.data.parent_token) current = linkFor(q.data.parent_token);
    } catch (e) {}
    await orig(studentId, courseId);
    var m = document.getElementById('parent-report-modal'); if (!m) return;
    var bar = m.querySelector('#pr-copy'); if (!bar || !current) return;
    var b1 = document.createElement('button');
    b1.className = 'bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black';
    b1.textContent = 'نسخ رابط ولي الأمر';
    b1.onclick = async function () { try { await navigator.clipboard.writeText(current); showNotification('تم نسخ الرابط', 'success'); } catch (e) { prompt('انسخ الرابط', current); } };
    var b2 = document.createElement('button');
    b2.className = 'bg-red-50 text-red-700 border border-red-200 px-4 py-2.5 rounded-xl text-xs font-black';
    b2.textContent = 'تجديد الرابط (يلغي القديم)';
    b2.onclick = async function () {
      if (!confirm('الرابط القديم هيبطل يشتغل. متأكد؟')) return;
      var nt = Array.from(crypto.getRandomValues(new Uint8Array(20))).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
      var u = await _supabase.from('profiles').update({ parent_token: nt }).eq('id', studentId);
      if (u.error) { showNotification('تعذر التجديد: ' + u.error.message, 'error'); return; }
      m.remove(); showNotification('تم تجديد الرابط', 'success'); window.openParentReport(studentId, courseId);
    };
    bar.parentNode.appendChild(b1); bar.parentNode.appendChild(b2);
  };
})();
