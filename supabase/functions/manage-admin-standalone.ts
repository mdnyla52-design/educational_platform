// إدارة الأدمن من لوحة الأدمن فقط: إنشاء أدمن جديد (اسم + هاتف + جيميل + باسورد) أو تغيير باسورد أدمن
// التحقق من إن المتصل أدمن بيتم من التوكن نفسه في السيرفر، والمفتاح السري مش بيطلع للمتصفح أبدًا
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

// مساعد بسيط لتحديد معدل المحاولات (Rate Limiting) باستخدام جدول rate_limits
// الجدول بيتعمل بـ SQL ولا يمكن الوصول له إلا بمفتاح السيرفر (service role)

async function checkRateLimit(
  supabaseAdmin: any,
  key: string,
  maxAttempts: number,
  windowMinutes: number
): Promise<{ allowed: boolean; retryAfterMinutes?: number }> {
  const now = Date.now();
  const windowMs = windowMinutes * 60 * 1000;

  const { data, error } = await supabaseAdmin
    .from('rate_limits')
    .select('count, window_start')
    .eq('key', key)
    .maybeSingle();

  // لو الجدول مش موجود لسه، سيبها تعدي (الأمان الحقيقي في السياسات)
  if (error) {
    console.error('rate_limits read error:', error.message);
    return { allowed: true };
  }

  if (!data || now - new Date(data.window_start).getTime() > windowMs) {
    await supabaseAdmin
      .from('rate_limits')
      .upsert({ key, count: 1, window_start: new Date(now).toISOString() });
    return { allowed: true };
  }

  if (data.count >= maxAttempts) {
    const retryAfterMinutes = Math.ceil((new Date(data.window_start).getTime() + windowMs - now) / 60000);
    return { allowed: false, retryAfterMinutes };
  }

  await supabaseAdmin
    .from('rate_limits')
    .update({ count: data.count + 1 })
    .eq('key', key);

  return { allowed: true };
}

// تطبيع رقم الموبايل المصري: يقبل 01xxxxxxxxx أو +201xxxxxxxxx أو 201xxxxxxxxx
function normalizeEgyptianPhone(raw: string): string {
  if (!raw) return '';
  let digits = String(raw).replace(/[^0-9]/g, '');
  if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') === false && digits.length === 10) digits = '0' + digits;
  return digits;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status })

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
    const { data: { user }, error: uErr } = await sb.auth.getUser(token)
    if (uErr || !user) return json({ error: 'برجاء تسجيل الدخول أولاً.' }, 401)

    let { data: adminRow, error: adminErr } = await sb.from('admins').select('id, admin_type').eq('id', user.id).maybeSingle()
    if (adminErr) {
      // عمود نوع الأدمن لسه مش موجود على السيرفر
      const basic = await sb.from('admins').select('id').eq('id', user.id).maybeSingle()
      adminRow = basic.data
    }
    if (!adminRow) return json({ error: 'ده الإجراء للأدمن فقط.' }, 403)
    const callerIsFull = adminRow.admin_type !== 'limited'

    const rate = await checkRateLimit(sb, `manage-admin:${user.id}`, 20, 10)
    if (!rate.allowed) return json({ error: 'محاولات كثيرة. حاول بعد شوية.' }, 429)

    const body = await req.json()
    const action = String(body.action || '')

    if (action === 'set_password') {
      const adminId = String(body.admin_id || '')
      const password = String(body.password || '')
      if (password.length < 8) return json({ error: 'الباسورد لازم يكون 8 حروف على الأقل.' }, 400)
      const { data: target } = await sb.from('admins').select('id, admin_type').eq('id', adminId).maybeSingle()
      if (!target) return json({ error: 'الحساب ده مش أدمن.' }, 400)
      // الأدمن المحدود ميقدرش يغيّر باسورد أدمن كامل (وإلا ياخد على حسابه)
      if (!callerIsFull && target.admin_type !== 'limited') {
        return json({ error: 'الأدمن المحدود مش مسموح له يغيّر باسورد أدمن كامل.' }, 403)
      }
      const { error } = await sb.auth.admin.updateUserById(adminId, { password })
      if (error) return json({ error: error.message }, 400)
      return json({ ok: true })
    }

    if (action === 'create') {
      const name = String(body.full_name || '').trim()
      const email = String(body.email || '').trim().toLowerCase()
      const phone = normalizeEgyptianPhone(String(body.phone || '').trim()) || String(body.phone || '').trim()
      const password = String(body.password || '')
      if (name.length < 3 || name.length > 100) return json({ error: 'اكتب الاسم بشكل صحيح.' }, 400)
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'الجيميل غير صحيح.' }, 400)
      if (!/^01[0-9]{9}$/.test(phone)) return json({ error: 'رقم الموبايل لازم يكون 11 رقم يبدأ بـ 01.' }, 400)
      if (password.length < 8) return json({ error: 'الباسورد لازم يكون 8 حروف على الأقل.' }, 400)

      // لو الجيميل أو الرقم مسجلين كحساب موجود، نرفض بدل ما نلخبط حساب طالب
      const { data: dupE } = await sb.from('profiles').select('id').eq('email', email).limit(1)
      const { data: dupP } = await sb.from('profiles').select('id').eq('student_phone', phone).limit(1)
      if ((dupE && dupE.length > 0) || (dupP && dupP.length > 0)) return json({ error: 'الجيميل أو الرقم مسجل بالفعل. لترقية حساب موجود استخدم البحث والترقية.' }, 409)

      const { data: created, error: cErr } = await sb.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: name },
      })
      if (cErr || !created?.user) return json({ error: cErr?.message || 'فشل إنشاء الحساب.' }, 400)
      const newId = created.user.id

      const { error: pErr } = await sb.from('profiles').upsert({ id: newId, full_name: name, email, student_phone: phone }, { onConflict: 'id' })
      if (pErr) { await sb.auth.admin.deleteUser(newId); return json({ error: 'فشل حفظ البيانات: ' + pErr.message }, 400) }
      // الأدمن المحدود بيعمل أدمن محدود بس
      const wantedType = String(body.admin_type || 'full')
      const adminType = callerIsFull ? (wantedType === 'limited' ? 'limited' : 'full') : 'limited'
      const { error: aErr } = await sb.from('admins').insert({ id: newId, admin_type: adminType })
      if (aErr) { await sb.from('profiles').delete().eq('id', newId); await sb.auth.admin.deleteUser(newId); return json({ error: 'فشل منح صلاحية الأدمن: ' + aErr.message }, 400) }
      return json({ ok: true, id: newId })
    }

    return json({ error: 'إجراء غير معروف.' }, 400)
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500)
  }
})
