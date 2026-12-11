/* طلبات الاشتراك: عرض صورة التحويل (خاصة بالأدمن) + سبب الرفض يوصل للطالب */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function receiptPath(url) {
    if (!url) return null;
    var m = String(url).match(/\/receipts\/(.+?)(\?|$)/);
    if (!m) return null;
    var p = decodeURIComponent(m[1]);
    return p;
  }
  async function signed(url) {
    var path = receiptPath(url);
    if (!path) return null;
    // الروابط القديمة على مشروع تاني مش هتتحمّل
    if (String(url).indexOf(SUPABASE_URL) !== 0) return null;
    var r = await _supabase.storage.from('receipts').createSignedUrl(path, 600);
    return r && r.data ? r.data.signedUrl : null;
  }
  function ensureModal() {
    if (document.getElementById('rq-modal')) return;
    var d = document.createElement('div');
    d.id = 'rq-modal';
    d.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.8);align-items:center;justify-content:center;padding:14px';
    d.innerHTML = '<div style="background:#fff;border-radius:22px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:16px" dir="rtl"><div id="rq-body"></div></div>';
    d.addEventListener('click', function (e) { if (e.target === d) d.style.display = 'none'; });
    document.body.appendChild(d);
  }
  function openModal(html) { ensureModal(); document.getElementById('rq-body').innerHTML = html; document.getElementById('rq-modal').style.display = 'flex'; }
  window.rqClose = function () { document.getElementById('rq-modal').style.display = 'none'; };

  window.rqView = async function (id) {
    if (window.isLimitedAdmin && window.isLimitedAdmin()) { showNotification('صور التحويل والمبالغ مش متاحة للأدمن المحدود.', 'amber'); return; }
    openModal('<div style="text-align:center;padding:30px;font-weight:700">جاري التحميل...</div>');
    var q = await _supabase.from('subscription_requests').select('*, profiles(full_name, student_code, student_phone), courses(title)').eq('id', id).single();
    var req = q.data; if (!req) { openModal('<div style="padding:20px">الطلب مش موجود</div><button onclick="rqClose()">إغلاق</button>'); return; }
    var url = await signed(req.receipt_url);
    var img = url ? '<a href="' + esc(url) + '" target="_blank"><img src="' + esc(url) + '" style="width:100%;border-radius:14px;border:1px solid #e2e8f0"></a>' : '<div style="padding:26px;text-align:center;background:#f1f5f9;border-radius:14px;font-weight:700;color:#64748b">الصورة غير متاحة (إيصال قديم أو لم يُرفع)</div>';
    var pend = req.status === 'pending';
    openModal(
      '<div style="font-weight:900;font-size:16px;margin-bottom:8px">' + esc(req.profiles && req.profiles.full_name) + ' <span style="font-size:11px;color:#059669">' + esc(req.profiles && req.profiles.student_code) + '</span></div>' +
      '<div style="font-size:13px;font-weight:700;line-height:1.9;margin-bottom:10px">الكورس: ' + esc(req.courses && req.courses.title) + '<br>المبلغ: ' + esc(req.amount_paid || 0) + ' ج.م | ' + esc(req.payment_method || '') + '<br>رقم المحوِّل: <span dir="ltr">' + esc(req.sender_phone || '---') + '</span><br>هاتف الطالب: <span dir="ltr">' + esc(req.profiles && req.profiles.student_phone || '---') + '</span></div>' + img +
      (pend ? '<div style="display:flex;gap:8px;margin-top:12px"><button onclick="rqClose();approveSubscription(\'' + req.id + '\',\'' + req.student_id + '\',\'' + req.course_id + '\')" style="flex:1;background:#059669;color:#fff;border:0;border-radius:14px;padding:12px;font-weight:800">قبول وتفعيل</button><button onclick="rejectSubscription(\'' + req.id + '\')" style="flex:1;background:#fee2e2;color:#b91c1c;border:0;border-radius:14px;padding:12px;font-weight:800">رفض</button></div>' : '') +
      '<button onclick="rqClose()" style="width:100%;margin-top:8px;background:#f1f5f9;border:0;border-radius:14px;padding:10px;font-weight:700">إغلاق</button>');
  };

  var origLoad = window.loadPendingSubscriptions;
  window.loadPendingSubscriptions = async function () {
    var tbody = document.getElementById('pending-subscriptions-table');
    await origLoad();
    // الأدمن المحدود: مفيش صور إيصالات ولا مبالغ ولا سعر مطلوب
    if (window.isLimitedAdmin && window.isLimitedAdmin()) return;
    try {
      var q = await _supabase.from('subscription_requests').select('id, receipt_url, amount_paid, expected_price, original_price, coupon_code, bundle_id').eq('status', 'pending');
      var map = {}, info = {}; (q.data || []).forEach(function (r) { map[r.id] = r.receipt_url; info[r.id] = r; });
      var bids = (q.data || []).map(function (r) { return r.bundle_id; }).filter(Boolean);
      var btitle = {};
      if (bids.length) { var bq = await _supabase.from('bundles').select('id,title,course_ids').in('id', bids); (bq.data || []).forEach(function (b) { btitle[b.id] = b; }); }
      tbody.querySelectorAll('tr').forEach(function (tr) {
        var b = tr.querySelector('button[onclick^="approveSubscription"]'); if (!b) return;
        var id = (b.getAttribute('onclick').match(/'([^']+)'/) || [])[1];
        var cell = tr.children[3]; if (!cell || cell.querySelector('.rq-view')) return;
        var inf = info[id];
        if (inf) {
          var courseCell = tr.children[2];
          if (inf.bundle_id && btitle[inf.bundle_id] && courseCell && !courseCell.querySelector('.rq-bundle')) {
            var bd = document.createElement('div'); bd.className = 'rq-bundle'; bd.style.cssText = 'font-size:11px;color:#059669;font-weight:800;margin-top:3px';
            bd.textContent = '📦 باقة: ' + btitle[inf.bundle_id].title + ' (' + btitle[inf.bundle_id].course_ids.length + ' كورسات)'; courseCell.appendChild(bd);
          }
          if (inf.expected_price != null) {
            var ex = document.createElement('div'); ex.className = 'rq-exp';
            var low = Number(inf.amount_paid || 0) < Number(inf.expected_price);
            ex.style.cssText = 'font-size:11px;font-weight:800;margin-top:3px;color:' + (low ? '#dc2626' : '#475569');
            ex.textContent = 'المطلوب: ' + inf.expected_price + ' ج.م' + (inf.coupon_code ? ' (كوبون ' + inf.coupon_code + '، السعر الأصلي ' + inf.original_price + ')' : '') + (low ? ' ⚠ المبلغ المحوّل أقل من المطلوب' : '');
            cell.appendChild(ex);
          }
        }
        var btn = document.createElement('button');
        btn.className = 'rq-view';
        btn.setAttribute('onclick', "rqView('" + id + "')");
        btn.style.cssText = 'margin-top:6px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:10px;padding:4px 10px;font-size:11px;font-weight:800';
        btn.innerHTML = '🧾 ' + (map[id] ? 'عرض صورة التحويل' : 'لا توجد صورة');
        cell.appendChild(btn);
      });
    } catch (e) { console.error(e); }
  };

  window.rejectSubscription = function (requestId, studentId, courseTitle) {
    openModal('<div style="font-weight:900;margin-bottom:8px">سبب الرفض (يوصل للطالب)</div>' +
      '<textarea id="rq-reason" rows="3" placeholder="مثال: الصورة غير واضحة، أو المبلغ غير مطابق" style="width:100%;border:1px solid #cbd5e1;border-radius:12px;padding:10px;font-weight:600"></textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button id="rq-do" style="flex:1;background:#dc2626;color:#fff;border:0;border-radius:14px;padding:12px;font-weight:800">تأكيد الرفض</button><button onclick="rqClose()" style="flex:1;background:#f1f5f9;border:0;border-radius:14px;padding:12px;font-weight:700">رجوع</button></div>');
    document.getElementById('rq-do').onclick = async function () {
      var reason = (document.getElementById('rq-reason').value || '').trim();
      try {
        var title = courseTitle || 'الكورس';
        if (!studentId) {
          var q = await _supabase.from('subscription_requests').select('student_id, courses(title)').eq('id', requestId).single();
          if (q.data) { studentId = q.data.student_id; title = (q.data.courses && q.data.courses.title) || title; }
        }
        var up = await _supabase.from('subscription_requests').update({ status: 'rejected', reject_reason: reason || null }).eq('id', requestId);
        if (up.error) throw up.error;
        if (studentId) await _supabase.from('notifications').insert({ student_id: studentId, message: 'تم رفض طلب اشتراكك في "' + title + '"' + (reason ? '. السبب: ' + reason : '') + '. تقدر تعيد المحاولة وترفع إيصال واضح.' });
        rqClose(); showNotification('تم رفض الطلب وإبلاغ الطالب', 'info');
        loadPendingSubscriptions(); loadDashboardStats();
      } catch (e) { showNotification('حدث خطأ: ' + e.message, 'error'); }
    };
  };

  var origApprove = window.approveSubscription;
  window.approveSubscription = async function (requestId, studentId, courseId) {
    await origApprove(requestId, studentId, courseId);
    try { await _supabase.from('notifications').insert({ student_id: studentId, message: 'تم قبول طلب اشتراكك وتفعيل الكورس. بالتوفيق!' }); } catch (e) {}
  };
})();
