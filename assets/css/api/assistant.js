// مساعد لوحة التحكم: الأسئلة الحرة (Gemini free tier) — Vercel Serverless Function
// - مفتاح Gemini على السيرفر فقط (env: GEMINI_API_KEY)، مبيوصلش للمتصفح أبدًا
// - التحقق من الأدمن بيتم بجلسة الأدمن نفسها اللي الصفحة شغالة بيها (مش محتاجين أي مفتاح خدمة)
// - الرد مقفول على قائمة الشاشات والزراير اللي في السجل (js/admin-assistant-screens.json)
const LIVE_URL = 'https://qevjftfnxcelrlsunagq.supabase.co';
const LIVE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFldmpmdGZueGNlbHJsc3VuYWdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk4NDI3MTYsImV4cCI6MjEwNTQxODcxNn0.5A6-cdKiYxt4EvCzuGK5DnNi1qHfiKGcGzRhJo0v884';

const PANELS = ["course", "student", "coupon", "notification", "grading", "admin", "archive", "stats", "offers", "compete", "corner", "watch", "live"];
const ELEMENT_KEYS = ["course:title", "course:stage", "course:term", "course:price", "course:image", "course:submit", "student:search", "student:stagefilter", "student:pending", "coupon:price", "coupon:count", "coupon:course", "notification:stage", "notification:message", "notification:send", "admin:name", "admin:phone", "admin:email", "admin:password", "admin:create", "admin:search", "archive:courses", "archive:honor", "archive:subs", "stats:filters", "stats:tabs", "stats:body", "offers:preview", "compete:tabs", "compete:body", "corner:active", "corner:exam", "watch:bystudent", "watch:search", "watch:stage", "live:title", "live:youtube", "live:start"];

const REGISTRY_TEXT = `- course | رفع المحاضرات والأجزاء | course:title=خانة عنوان الكورس؛ course:stage=اختيار الصف الدراسي؛ course:term=اختيار الترم؛ course:price=خانة السعر؛ course:image=صورة الكورس؛ course:submit=زرار حفظ الكورس
- student | الطلاب والاشتراكات | student:search=خانة بحث الطلاب؛ student:stagefilter=فلتر الصف في الطلاب؛ student:pending=جدول طلبات الاشتراك المعلقة
- coupon | أكواد الكروت | coupon:price=سعر الكارت؛ coupon:count=عدد الكروت؛ coupon:course=اختيار الكورس للكارت
- notification | التنبيهات | notification:stage=اختيار جمهور التنبيه؛ notification:message=نص التنبيه؛ notification:send=زرار إرسال التنبيه
- grading | تصحيح المقالي | مفيش عناصر داخلية
- admin | إدارة الأدمن | admin:name=خانة اسم الأدمن؛ admin:phone=خانة هاتف الأدمن؛ admin:email=خانة جيميل الأدمن؛ admin:password=خانة باسورد الأدمن؛ admin:create=زرار إنشاء الأدمن؛ admin:search=بحث الأدمن
- archive | الأرشيف الأكاديمي | archive:courses=جدول الكورسات المؤرشفة؛ archive:honor=أرشيف لوحة الشرف؛ archive:subs=سجل الاشتراكات المؤرشف
- stats | الإحصائيات | stats:filters=فلاتر الإحصائيات؛ stats:tabs=أقسام الإحصائيات؛ stats:body=جدول الإحصائيات
- offers | الخصومات والباقات | offers:preview=معاينة الباقة
- compete | المنافسة | compete:tabs=أقسام المنافسة؛ compete:body=جدول المتصدرين
- corner | الركن | corner:active=حالة الركن؛ corner:exam=قسم امتحانات المسابقة
- watch | متابعة المشاهدة | watch:bystudent=عرض حسب الطالب؛ watch:search=بحث في المشاهدة؛ watch:stage=فلتر الصف في المشاهدة
- live | البث المباشر (OBS) | live:title=عنوان البث؛ live:youtube=لينك يوتيوب للبث؛ live:start=زرار بدء البث`;

const LINKS_TEXT = `- صفحة الطالب = /student-dashboard.html
- ركن المذكرات = /notes.html
- ركن الامتحانات = /exams-room.html
- الشات الصفي = /chat.html
- طباعة الكروت = /cards-print.html
- التحقق من الشهادة = /verify-certificate.html
- الصفحة الرئيسية = /index.html`;

// شاشات مقفولة على الأدمن المحدود
const LIMITED_BLOCKED_PANELS = ['stats', 'archive'];
const LIMITED_BLOCKED_KEYS = ['archive:courses', 'archive:honor', 'archive:subs', 'stats:filters', 'stats:tabs', 'stats:body'];

function registryTextFor(limited) {
  if (!limited) return REGISTRY_TEXT;
  return REGISTRY_TEXT
    .split('\n')
    .filter((line) => !LIMITED_BLOCKED_PANELS.some((p) => line.indexOf('- ' + p + ' |') === 0))
    .join('\n');
}

function linksTextFor(limited) {
  if (!limited) return LINKS_TEXT;
  return LINKS_TEXT
    .split('\n')
    .filter((line) => line.indexOf('طباعة الكروت') === -1)
    .join('\n');
}

function buildSystem(limited) {
  return `انت مساعد لوحة تحكم منصة العلم والإيمان (لوحة الأدمن). بتكلم الأدمن بالمصري، وبترد باقتضاب: سطر أو سطرين، من غير مقدمات ولا تحيات.

مهمتك: تجاوب سؤاله، ولو السؤال معناه إنه عايز يروح لشاشة أو زرار في اللوحة، تحدد panel_id (و element_id لو فيه زرار محدد).

قواعد صارمة:
1. panel_id و element_id لازم يكونوا من القايمة اللي تحت بالحرف. ممنوع تخترع أي قيمة. لو مفيش شاشة أو زرار مناسب اكتب none.
2. لو السؤال مش عن لوحة التحكم أو مش واضح، اسأل سؤال توضيحي واحد قصير، واكتب none في التنقل.
3. مفيش تنقل بره لوحة التحكم. لو بيسأل عن صفحة تانية في المنصة، قوله مسارها من قايمة المسارات واكتب none.
4. متقولش أي بيانات عن طلاب أو درجات، ومتدّيش نصايح مالية أو قانونية.
5. خليك دقيق في أسماء الأزرار زي ما هي.
${limited ? '6. اللي بيسألك دلوقتي أدمن محدود: ممنوع تمامًا تتكلم عن أي رقم مالي (أسعار، مبالغ مدفوعة، إيرادات، قيم كروت أو كوبونات، إجماليات) وممنوع تفتح شاشة الإحصائيات أو الأرشيف. لو سأل عن أي حاجة من دي قوله: «الأرقام المالية والإحصائيات مش متاحة للأدمن المحدود.» واكتب none.\n7. الأعداد العادية (عدد الطلاب، عدد الكورسات، عدد الأكواد، عدد الأدمن، الطلبات المعلقة) مسموح بيها.' : ''}

الشاشات في لوحة التحكم (panel_id | الاسم | العناصر):
${registryTextFor(limited)}

مسارات صفحات تانية في المنصة:
${linksTextFor(limited)}`;
}

// تقليل بيانات الطلبة: بنشيل الإيميلات وأرقام الموبايل من السؤال قبل ما يتبعت للـAI
function redact(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[بريد]')
    .replace(/\+?\d[\d\s\-]{8,}\d/g, '[رقم]');
}

const MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite'];
const PER_ADMIN_MAX = 10;
const PER_ADMIN_WINDOW_MS = 10 * 60 * 1000;
const GLOBAL_DAILY_MAX = 200;

// حد احتياطي في ذاكرة النسخة (serverless مفيش مخزن مشترك على الخطة المجانية)
const buckets = new Map();
function allowInMemory(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.start > windowMs) { buckets.set(key, { count: 1, start: now }); return true; }
  if (b.count >= max) return false;
  b.count++;
  return true;
}

async function liveUser(token) {
  const r = await fetch(`${LIVE_URL}/auth/v1/user`, {
    headers: { apikey: LIVE_ANON, Authorization: `Bearer ${token}` },
  });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && u.id ? u : null;
}

async function adminRow(userId, token) {
  const h = { apikey: LIVE_ANON, Authorization: `Bearer ${token}` };
  const r = await fetch(`${LIVE_URL}/rest/v1/admins?select=id,admin_type&id=eq.${encodeURIComponent(userId)}`, { headers: h });
  if (r.ok) {
    const rows = await r.json().catch(() => null);
    if (Array.isArray(rows) && rows.length) return rows[0];
    if (Array.isArray(rows)) return null;
  }
  // لو عمود نوع الأدمن لسه مش موجود على السيرفر
  const r2 = await fetch(`${LIVE_URL}/rest/v1/admins?select=id&id=eq.${encodeURIComponent(userId)}`, { headers: h });
  if (!r2.ok) return null;
  const rows2 = await r2.json().catch(() => null);
  return Array.isArray(rows2) && rows2.length ? { id: userId, admin_type: 'full' } : null;
}

// أي سؤال فيه رقم مالي: للأدمن المحدود بنرفضه قبل ما يتبعت للـAI (توفير + نتيجة مضمونة)
const MONEY_RE = /(فلوس|مبلغ|مدفوع|مدفوعات|دفعت|إيراد|ايراد|إيرادات|ايرادات|سعر|أسعار|اسعار|بكام|بكم|تكلفة|كوبون|كوبونات|خصم|خصومات|كارت|كروت|كارنيه|إجمالي|اجمالي|حصيلة|تحصيل|قيمة|قيم|ميزانية|دخل|أرباح|ارباح|فاتورة|فواتير|إيصال|ايصال|إيصالات|ايسالات|receipt|revenue|price|amount)/i;

async function askGemini(key, q, limited) {
  const payload = {
    systemInstruction: { parts: [{ text: buildSystem(limited) }] },
    contents: [{ role: 'user', parts: [{ text: q }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 400,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          answer: { type: 'STRING' },
          panel_id: { type: 'STRING', enum: [...(limited ? PANELS.filter((p) => LIMITED_BLOCKED_PANELS.indexOf(p) === -1) : PANELS), 'none'] },
          element_id: { type: 'STRING', enum: [...(limited ? ELEMENT_KEYS.filter((k) => LIMITED_BLOCKED_KEYS.indexOf(k) === -1) : ELEMENT_KEYS), 'none'] },
        },
        required: ['answer'],
      },
    },
  };
  let lastErr = '';
  for (const model of MODELS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) { lastErr = `${model}:${res.status}`; continue; }
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      if (!text) { lastErr = `${model}:empty`; continue; }
      let parsed = {};
      try { parsed = JSON.parse(text); } catch {
        const m = text.match(/\{[\s\S]*\}/);
        if (m) { try { parsed = JSON.parse(m[0]); } catch {} }
      }
      const answer = String(parsed.answer || '').trim();
      if (!answer) { lastErr = `${model}:noanswer`; continue; }
      const rawPanel = String(parsed.panel_id || '');
      const rawElement = String(parsed.element_id || '');
      let panel = PANELS.includes(rawPanel) && !(limited && LIMITED_BLOCKED_PANELS.includes(rawPanel)) ? rawPanel : '';
      let element = ELEMENT_KEYS.includes(rawElement) && !(limited && LIMITED_BLOCKED_KEYS.includes(rawElement)) ? rawElement : '';
      if (element && panel && !element.startsWith(panel + ':')) element = '';
      if (element && !panel) panel = element.split(':')[0];
      return { answer: answer.slice(0, 600), panel_id: panel || null, element_id: element ? element.split(':')[1] : null, model };
    } catch (e) {
      lastErr = `${model}:${e && e.name ? e.name : 'err'}`;
    }
  }
  console.error('admin-assistant gemini failed:', lastErr);
  return null;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'الطريقة غير مدعومة.' }); return; }

  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) { res.status(401).json({ error: 'برجاء تسجيل الدخول أولاً.' }); return; }

    const user = await liveUser(token);
    if (!user) { res.status(401).json({ error: 'برجاء تسجيل الدخول أولاً.' }); return; }
    const me = await adminRow(user.id, token);
    if (!me) { res.status(403).json({ error: 'ده الإجراء للأدمن فقط.' }); return; }
    const limited = me.admin_type === 'limited';

    if (!allowInMemory(`admin:${user.id}`, PER_ADMIN_MAX, PER_ADMIN_WINDOW_MS)) {
      res.status(429).json({ error: 'محاولات كثيرة. استنى شوية وجرب تاني.' }); return;
    }
    const dayKey = `global:${new Date().toISOString().slice(0, 10)}`;
    if (!allowInMemory(dayKey, GLOBAL_DAILY_MAX, 24 * 60 * 60 * 1000)) {
      res.status(429).json({ error: 'وصلنا للحد اليومي للأسئلة الحرة. جرب بكرة أو استخدم الأوامر المباشرة.' }); return;
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const q = String(body.q || '').trim().slice(0, 400);
    if (q.length < 2) { res.status(400).json({ error: 'اكتب سؤال أطول شوية.' }); return; }

    // الأدمن المحدود: أي سؤال مالي بيترفض هنا قبل ما يستهلك أي حاجة
    if (limited && MONEY_RE.test(q)) {
      res.status(200).json({
        answer: 'الأرقام المالية والإحصائيات مش متاحة للأدمن المحدود.',
        panel_id: null, element_id: null, ai: false, limited: true,
      });
      return;
    }

    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (!key) { res.status(503).json({ error: 'مفتاح الذكاء الاصطناعي مش متظبط على السيرفر.' }); return; }

    const safeQ = redact(q);
    const out = await askGemini(key, safeQ, limited);
    if (!out) { res.status(502).json({ error: 'الذكاء الاصطناعي مش راد دلوقتي. جرب أمر مباشر زي «افتح الطلاب».' }); return; }

    res.status(200).json({ ...out, ai: true });
  } catch (e) {
    console.error('admin-assistant error:', e && e.message);
    res.status(500).json({ error: 'حصل خطأ غير متوقع.' });
  }
};
