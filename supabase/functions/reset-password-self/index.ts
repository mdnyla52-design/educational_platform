// دالة استعادة كلمة المرور الذاتية للطالب
// الطالب يثبت هويته برقمه + رقم ولي أمره، والسيرفر يطلع لينك استعادة يستخدمه مرة واحدة
// ملحوظة أمان: الرد موحد في كل حالات الفشل حتى لا يتكشف هل الرقم مسجل أم لا
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { checkRateLimit, normalizeEgyptianPhone } from "../_shared/rate-limit.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GENERIC_ERROR = 'البيانات غير متطابقة. تأكد من رقم الطالب ورقم ولي الأمر المسجلين في المنصة.'

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status,
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { student_phone, parent_phone } = await req.json()
    const studentPhone = normalizeEgyptianPhone(student_phone || '')
    const parentPhone = normalizeEgyptianPhone(parent_phone || '')

    if (!studentPhone || !parentPhone) {
      return jsonResponse({ error: GENERIC_ERROR }, 400)
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // حد صارم: 5 محاولات في الساعة لكل رقم طالب، و10 في الساعة لكل IP
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const [ratePhone, rateIp] = await Promise.all([
      checkRateLimit(supabaseAdmin, `reset:phone:${studentPhone}`, 5, 60),
      checkRateLimit(supabaseAdmin, `reset:ip:${ip}`, 10, 60),
    ])
    if (!ratePhone.allowed || !rateIp.allowed) {
      return jsonResponse({ error: 'محاولات كثيرة جداً. حاول مرة أخرى بعد ساعة.' }, 429)
    }

    // البحث عن الطالب ومطابقة رقم ولي الأمر (المقارنة في السيرفر فقط)
    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, parent_phone, student_code')
      .eq('student_phone', studentPhone)
      .maybeSingle()

    if (profileErr) throw profileErr

    const isMatch = profile
      && profile.parent_phone
      && normalizeEgyptianPhone(profile.parent_phone) === parentPhone

    // تسجيل المحاولة لمتابعة المدرس
    await supabaseAdmin.from('reset_logs').insert({
      student_phone: studentPhone,
      ip,
      success: !!isMatch,
    })

    if (!isMatch) {
      return jsonResponse({ error: GENERIC_ERROR }, 400)
    }

    // إنشاء لينك استعادة رسمي من سوبابيز يوجه لصفحة تعيين كلمة المرور
    const origin = req.headers.get('origin') || 'https://educational-platform-eta-one.vercel.app'
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: profile.email,
      options: { redirectTo: `${origin}/reset_password.html` },
    })

    if (linkError) throw linkError

    const actionLink = linkData?.properties?.action_link
    if (!actionLink) throw new Error('no action_link returned')

    return jsonResponse({ link: actionLink }, 200)
  } catch (err) {
    console.error('reset-password-self error:', err)
    return jsonResponse({ error: 'حدث خطأ في السيرفر، حاول مرة أخرى.' }, 500)
  }
})
