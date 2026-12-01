/* قائمة شهادات إتمام الكورسات في لوحة الأدمن (تُضاف تحت شهادات التفوق) */
(function () {
  var orig = window.fetchCertificatesAdmin; if (!orig) return;
  window.__adminCourseCerts = [];
  window.adminCcToggle = async function (id, revoked) {
    var r = await _supabase.from('course_certificates').update({ revoked: revoked }).eq('id', id);
    if (r.error) { showNotification('تعذر التحديث: ' + r.error.message, 'error'); return; }
    showNotification(revoked ? 'تم إلغاء الشهادة' : 'تم تفعيل الشهادة', 'success'); fetchCertificatesAdmin();
  };
  window.fetchCertificatesAdmin = async function () {
    await orig();
    var tbody = document.getElementById('certificates-admin-table'); if (!tbody) return;
    var q = await _supabase.from('course_certificates').select('*').order('issued_at', { ascending: false }).limit(300);
    var list = (q.data || []); window.__adminCourseCerts = list;
    if (!list.length) return;
    if (tbody.querySelector('td[colspan]')) tbody.innerHTML = '';
    tbody.insertAdjacentHTML('beforeend', list.map(function (c, i) {
      return '<tr class="hover:bg-slate-900 transition-colors"><td class="p-3.5 px-4 font-black text-emerald-400" dir="ltr">' + escapeHtml(c.cert_no) + '</td><td class="p-3.5 font-bold text-white">' + escapeHtml(c.student_name) + '</td>' +
        '<td class="p-3.5 font-black">🎓 إتمام كورس</td><td class="p-3.5 text-slate-400">' + escapeHtml(c.course_title || '') + '</td><td class="p-3.5 font-bold text-slate-400">متوسط ' + (c.avg_score || 0) + '%</td>' +
        '<td class="p-3.5 font-black ' + (c.revoked ? 'text-red-400' : 'text-emerald-400') + '">' + (c.revoked ? 'ملغاة' : 'سارية') + '</td>' +
        '<td class="p-3.5 text-center whitespace-nowrap"><button onclick="CourseCert.open(window.__adminCourseCerts[' + i + '])" class="bg-amber-500 text-slate-950 font-black px-3 py-1.5 rounded-lg text-[11px] ml-1">عرض</button>' +
        '<button onclick="adminCcToggle(\'' + c.id + '\',' + (c.revoked ? 'false' : 'true') + ')" class="bg-slate-700 text-white font-black px-3 py-1.5 rounded-lg text-[11px]">' + (c.revoked ? 'تفعيل' : 'إلغاء') + '</button></td></tr>';
    }).join(''));
  };
})();
