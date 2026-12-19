// تنظيف رسائل الفويس القديمة (أقدم من 14 يوم) — Vercel Cron
// - بيشتغل مرة كل يوم من غير أي تدخل.
// - بيقرا الرسائل الصوتية من جدول grade_messages (من غير أي listing للـ bucket، عشان كده مش محتاج صلاحيات زيادة).
// - بيحذف ملف الصوت من bucket platform_files وبس. الرسالة نفسها بتفضل في الشات وواجهة الشات
//   بتعرضها كـ«انتهت مدة حفظ التسجيل».
// - محتاج env واحد في Vercel: SUPABASE_SERVICE_ROLE_KEY (Supabase → Project Settings → API → service_role).
//   من غيره بيرجع 503 ومش بيحذف حاجة، والتنظيف الاحتياطي بيحصل لما الأدمن يفتح شات الصف.
const LIVE_URL = 'https://qevjftfnxcelrlsunagq.supabase.co';
const BUCKET = 'platform_files';
const DAYS = 14;

export default async function handler(req, res) {
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!KEY) {
    res.status(503).json({ ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY غير مضاف في Vercel' });
    return;
  }
  const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };
  const cutoff = new Date(Date.now() - DAYS * 864e5).toISOString();
  const q = LIVE_URL + '/rest/v1/grade_messages?select=id,message,created_at'
    + '&message=like.' + encodeURIComponent('VOICE::%')
    + '&created_at=lt.' + encodeURIComponent(cutoff)
    + '&limit=500';

  let rows = [];
  try {
    const r = await fetch(q, { headers: H });
    if (!r.ok) {
      res.status(502).json({ ok: false, step: 'select', status: r.status, body: (await r.text()).slice(0, 300) });
      return;
    }
    rows = await r.json();
  } catch (e) {
    res.status(502).json({ ok: false, step: 'select', error: String(e).slice(0, 200) });
    return;
  }

  const paths = [];
  for (const row of rows) {
    const m = /^VOICE::(.+?)::(\d+(?:\.\d+)?)(?:::\d+)?$/.exec(String(row.message || ''));
    if (!m) continue;
    const p = m[1].replace(LIVE_URL + '/storage/v1/object/public/' + BUCKET + '/', '');
    if (p.indexOf('http') === 0) continue;
    paths.push(p);
  }

  let deleted = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const batch = paths.slice(i, i + 100);
    try {
      const d = await fetch(LIVE_URL + '/storage/v1/object/' + BUCKET, {
        method: 'DELETE',
        headers: Object.assign({}, H, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: batch })
      });
      if (d.ok) deleted += batch.length;
    } catch (e) { /* يفضل للجولة الجاية */ }
  }

  // تنظيف مخلفات الاختبار (ملفات باسم voice_probe* / chat_voice_probe*) — في البكتين
  // الحذف محتاج service_role لأن سياسات التخزين بتمنع الأدمن العادي من الحذف (403 AccessDenied).
  let probes = 0;
  for (const bk of [BUCKET, 'receipts']) {
    for (const pre of ['voice_probe', 'chat_voice_probe']) {
      try {
        const lr = await fetch(LIVE_URL + '/storage/v1/object/list/' + bk, {
          method: 'POST',
          headers: Object.assign({}, H, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefix: pre, limit: 100 })
        });
        if (!lr.ok) continue;
        const list = await lr.json();
        const names = (Array.isArray(list) ? list : []).map(x => x.name).filter(n => String(n).indexOf(pre) === 0);
        if (!names.length) continue;
        const d2 = await fetch(LIVE_URL + '/storage/v1/object/' + bk, {
          method: 'DELETE',
          headers: Object.assign({}, H, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefixes: names })
        });
        if (d2.ok) probes += names.length;
      } catch (e) { /* تجاهل */ }
    }
  }

  // حذف الملفات اليتيمة: أي ملف voice_* مش مربوط برسالة موجودة (رسالة اتحذفت أو تسجيل اختبار)
  // شرط العمر ساعة على الأقل عشان مايمسحش ملف اترفع لسه ورسالته في الطريق.
  let orphans = 0;
  try {
    const refs = new Set();
    for (let off = 0; off < 5000; off += 1000) {
      const rq = LIVE_URL + '/rest/v1/grade_messages?select=message&message=like.'
        + encodeURIComponent('VOICE::%') + '&limit=1000&offset=' + off;
      const rr = await fetch(rq, { headers: H });
      if (!rr.ok) break;
      const chunk = await rr.json();
      for (const row of chunk) {
        const m = /^VOICE::(.+?)::/.exec(String(row.message || ''));
        if (m) refs.add(m[1].replace(LIVE_URL + '/storage/v1/object/public/' + BUCKET + '/', ''));
      }
      if (!Array.isArray(chunk) || chunk.length < 1000) break;
    }
    const stale = [];
    for (let off = 0; off < 1000; off += 100) {
      const lr = await fetch(LIVE_URL + '/storage/v1/object/list/' + BUCKET, {
        method: 'POST',
        headers: Object.assign({}, H, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefix: 'voice_', limit: 100, offset: off })
      });
      if (!lr.ok) break;
      const list = await lr.json();
      if (!Array.isArray(list) || !list.length) break;
      for (const o of list) {
        if (String(o.name).indexOf('voice_') !== 0) continue;
        if (refs.has(o.name)) continue;
        if (Date.now() - new Date(o.created_at || 0).getTime() < 3600e3) continue;
        stale.push(o.name);
      }
      if (list.length < 100) break;
    }
    for (let i = 0; i < stale.length; i += 100) {
      const batch = stale.slice(i, i + 100);
      try {
        const d3 = await fetch(LIVE_URL + '/storage/v1/object/' + BUCKET, {
          method: 'DELETE',
          headers: Object.assign({}, H, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefixes: batch })
        });
        if (d3.ok) orphans += batch.length;
      } catch (e) { /* الجولة الجاية */ }
    }
  } catch (e) { /* تجاهل */ }

  res.status(200).json({ ok: true, checked: rows.length, files: paths.length, deleted: deleted, probes: probes, orphans: orphans, cutoff: cutoff });
}
