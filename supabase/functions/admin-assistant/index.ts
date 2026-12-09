// مساعد لوحة التحكم: الأسئلة الحرة (Gemini free tier) — صفحة الأدمن فقط
// - التحقق من الأدمن بيتم من التوكن نفسه على السيرفر (مفيش أي مفتاح في المتصفح)
// - فيه حد للمعدل لكل أدمن + حد يومي عام للمشروع كله عشان الـfree tier ميتعداش
// - الرد مقفول على قائمة الشاشات والزراير اللي في السجل، ومفيش أي ids من بره السجل
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status })

// ====== السجل: لازم يفضل متطابق مع js/admin-assistant-screens.json ======
const PANELS: string[] = ["course", "student", "coupon", "notification", "grading", "admin", "archive", "stats", "offers", "compete", "corner", "watch", "live"]
const ELEMENT_KEYS: string[] = ["course:title", "course:stage", "course:term", "course:price", "course:image", "course:submit", "student:search", "student:stagefilter", "student:pending", "coupon:price", "coupon:count", "coupon:course", "notification:stage", "notification:message", "notification:send", "admin:name", "admin:phone", "admin:email", "admin:password", "admin:create", "admin:search", "archive:courses", "archive:honor", "archive:subs", "stats:filters", "stats:tabs", "stats:body", "offers:preview", "compete:tabs", "compete:body", "corner:active", "corner:exam", "watch:bystudent", "watch:search", "watch:stage", "live:title", "live:youtube", "live:start"]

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
- live | البث المباشر (OBS) | live:title=عنوان البث؛ live:youtube=لينك يوتيوب للبث؛ live:start=زرار بدء البث`

const LINKS_TEXT = `- صفحة الطالب = /student-dashboard.html
- ركن المذكرات = /notes.html
- ركن الامتحانات = /exams-room.html
- الشات الصفي = /chat.html
- طباعة الكروت = /cards-print.html
- التحقق من الشهادة = /verify-certificate.html
- الصفحة الرئيسية = /index.html`

const SYSTEM = `انت مساعد لوحة تحكم منصة العلم والإيمان (لوحة الأدمن). بتكلم الأدمن بالمصري، وبترد باقتضاب: سطر أو سطرين، من غير مقدمات ولا تحيات.

مهمتك: تجاوب سؤاله، ولو السؤال معناه إنه عايز يروح لشاشة أو زرار في اللوحة، تحدد panel_id (و element_id لو فيه زرار محدد).

قواعد صارمة:
1. panel_id و element_id لازم يكونوا من القايمة اللي تحت بالحرف. ممنوع تخترع أي قيمة. لو مفيش شاشة أو زرار مناسب اكتب none.
2. لو السؤال مش عن لوحة التحكم أو مش واضح، اسأل سؤال توضيحي واحد قصير، واكتب none في التنقل.
3. مفيش تنقل بره لوحة التحكم. لو بيسأل عن صفحة تانية في المنصة، قوله مسارها من قايمة المسارات واكتب none.
4. متقولش أي بيانات عن طلاب أو درجات، ومتدّيش نصايح مالية أو قانونية.
5. خليك دقيق في أسماء الأزرار زي ما هي.

الشاشات في لوحة التحكم (panel_id | الاسم | العناصر):
${REGISTRY_TEXT}

مسارات صفحات تانية في المنصة:
${LINKS_TEXT}`

const GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite']
const PER_ADMIN_MAX = 15
const PER_ADMIN_WINDOW_MIN = 10
const GLOBAL_DAILY_MAX = 300

// احتياطي في الذاكرة لو جدول rate_limits مش متاح
const mem = new Map<string, { count: number; start: number }>()
function memAllow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const rec = mem.get(key)
  if (!rec || now - rec.start > windowMs) { mem.set(key, { count: 1, start: now }); return true }
  if (rec.count >= max) return false
  rec.count++
  return true
}

async function dbRateLimit(sb: any, key: string, max: number, windowMs: number): Promise<boolean | null> {
  const now = Date.now()
  const { data, error } = await sb.from('rate_limits').select('count, window_start').eq('key', key).maybeSingle()
  if (error) return null
  if (!data || now - new Date(data.window_start).getTime() > windowMs) {
    await sb.from('rate_limits').upsert({ key, count: 1, window_start: new Date(now).toISOString() })
    return true
  }
  if (data.count >= max) return false
  await sb.from('rate_limits').update({ count: data.count + 1 }).eq('key', key)
  return true
}

async function allow(sb: any, key: string, max: number, windowMs: number): Promise<boolean> {
  const db = await dbRateLimit(sb, key, max, windowMs)
  if (db === null) return memAllow(key, max, windowMs)
  return db
}

function pickKey(): string {
  const names = ['GEMINI_API_KEY', 'GEMINI_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_API_KEY', 'GEMINI_API_KEY_FREE']
  for (const n of names) {
    const v = Deno.env.get(n)
    if (v && v.trim()) return v.trim()
  }
  return ''
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'الطريقة غير مدعومة.' }, 405)

  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

    // 1) الأدمن فقط
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '').trim()
    const { data: { user }, error: uErr } = await sb.auth.getUser(token)
    if (uErr || !user) return json({ error: 'برجاء تسجيل الدخول أولاً.' }, 401)
    const { data: adminRow } = await sb.from('admins').select('id').eq('id', user.id).maybeSingle()
    if (!adminRow) return json({ error: 'ده الإجراء للأدمن فقط.' }, 403)

    // 2) حدود الاستهلاك
    const perAdminOk = await allow(sb, `admin-assistant:${user.id}`, PER_ADMIN_MAX, PER_ADMIN_WINDOW_MIN * 60 * 1000)
    if (!perAdminOk) return json({ error: 'محاولات كثيرة. استنى شوية وجرب تاني.' }, 429)

    const dayKey = new Date().toISOString().slice(0, 10)
    const globalOk = await allow(sb, `admin-assistant:global:${dayKey}`, GLOBAL_DAILY_MAX, 24 * 60 * 60 * 1000)
    if (!globalOk) return json({ error: 'وصلنا للحد اليومي للأسئلة الحرة. جرب بكرة أو استخدم الأوامر المباشرة.' }, 429)

    // 3) المدخلات
    const body = await req.json().catch(() => ({}))
    const q = String((body as any).q || '').trim().slice(0, 400)
    if (q.length < 2) return json({ error: 'اكتب سؤال أطول شوية.' }, 400)

    const key = pickKey()
    if (!key) return json({ error: 'مفتاح الذكاء الاصطناعي مش متظبط على السيرفر.' }, 503)

    // 4) Gemini
    const payload = {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: q }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 400,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            answer: { type: 'STRING' },
            panel_id: { type: 'STRING', enum: [...PANELS, 'none'] },
            element_id: { type: 'STRING', enum: [...ELEMENT_KEYS, 'none'] },
          },
          required: ['answer'],
        },
      },
    }

    let lastErr = ''
    for (const model of GEMINI_MODELS) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 12000)
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl.signal },
        )
        clearTimeout(timer)
        if (!res.ok) { lastErr = `${model}:${res.status}`; continue }
        const data = await res.json()
        const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || ''
        if (!text) { lastErr = `${model}:empty`; continue }

        let parsed: any = {}
        try { parsed = JSON.parse(text) } catch {
          const m = text.match(/\{[\s\S]*\}/)
          if (m) { try { parsed = JSON.parse(m[0]) } catch {} }
        }
        const answer = String(parsed.answer || '').trim()
        if (!answer) { lastErr = `${model}:noanswer`; continue }

        const rawPanel = String(parsed.panel_id || '')
        const rawElement = String(parsed.element_id || '')
        const panel = PANELS.includes(rawPanel) ? rawPanel : ''
        let element = ELEMENT_KEYS.includes(rawElement) ? rawElement : ''
        if (element && panel && !element.startsWith(panel + ':')) element = ''
        if (element && !panel) panel = element.split(':')[0]

        return json({
          answer: answer.slice(0, 600),
          panel_id: panel || null,
          element_id: element ? element.split(':')[1] : null,
          ai: true,
          model,
        })
      } catch (e) {
        clearTimeout(timer)
        lastErr = `${model}:${(e as Error).name}`
      }
    }

    console.error('admin-assistant gemini failed:', lastErr)
    return json({ error: 'الذكاء الاصطناعي مش راد دلوقتي. جرب أمر مباشر زي «افتح الطلاب».' }, 502)
  } catch (e) {
    console.error('admin-assistant error:', (e as Error).message)
    return json({ error: 'حصل خطأ غير متوقع.' }, 500)
  }
})
