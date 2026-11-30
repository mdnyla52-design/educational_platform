// دالة تفعيل كود السنتر - التحقق والتفعيل بيتم في السيرفر فقط
// الغرض: الأكواد مبقتش مقروءة لأي حد، ومحدش يقدر يفعل كود مش بتاعه
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { checkRateLimit } from "../_shared/rate-limit.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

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
    // التأكد من هوية الطالب من التوكين نفسه
    const authHeader = req.headers.get('Authorization') || ''
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
    if (userError || !user) {
      return jsonResponse({ error: 'برجاء تسجيل الدخول أولاً.' }, 401)
    }

    // حد أقصى 10 محاولات تفعيل كل 10 دقائق لكل طالب (ضد تخمين الأكواد)
    const rate = await checkRateLimit(supabaseAdmin, `redeem:${user.id}`, 10, 10)
    if (!rate.allowed) {
      return jsonResponse({ error: `محاولات كثيرة جداً. حاول بعد ${rate.retryAfterMinutes} دقيقة.` }, 429)
    }

    const { course_id, code } = await req.json()
    const cleanCode = String(code || '').trim().toUpperCase()
    const courseId = Number(course_id)

    if (!cleanCode || !courseId) {
      return jsonResponse({ error: 'يرجى إدخال كود الشحن والتأكد من الكورس المحدد.' }, 400)
    }

    // التأكد إنه مش مشترك بالفعل
    const { data: existingSub } = await supabaseAdmin
      .from('course_subscriptions')
      .select('id')
      .eq('student_id', user.id)
      .eq('course_id', courseId)
      .maybeSingle()
    if (existingSub) {
      return jsonResponse({ error: 'أنت مشترك بالفعل في هذا الكورس!' }, 400)
    }

    // جلب الكود والتحقق منه
    const { data: codeData, error: codeErr } = await supabaseAdmin
      .from('center_codes')
      .select('*')
      .eq('code', cleanCode)
      .maybeSingle()

    if (codeErr) throw codeErr
    if (!codeData) return jsonResponse({ error: 'كود السنتر غير صحيح، يرجى إعادة كتابته بدقة.' }, 400)
    if (codeData.is_used === true) return jsonResponse({ error: 'هذا الكود تم استخدامه مسبقاً من قِبل طالب آخر!' }, 400)
    if (Number(codeData.course_id) !== courseId) {
      return jsonResponse({ error: 'هذا الكود غير مخصص لهذا الكورس، يرجى التأكد من الكورس المحدد.' }, 400)
    }

    // تحديث ذري: لو حد استخدمه في نفس اللحظة مش هيرجع صفوف
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('center_codes')
      .update({ is_used: true })
      .eq('id', codeData.id)
      .eq('is_used', false)
      .select('id')

    if (updateErr) throw updateErr
    if (!updated || updated.length === 0) {
      return jsonResponse({ error: 'فشل شحن كود التفعيل، قد يكون تم استخدامه في نفس اللحظة.' }, 409)
    }

    // تفعيل الاشتراك
    const { error: subErr } = await supabaseAdmin
      .from('course_subscriptions')
      .insert({ student_id: user.id, course_id: courseId, status: 'active' })

    if (subErr) {
      // ترجع الكود لو الاشتراك فشل
      await supabaseAdmin.from('center_codes').update({ is_used: false }).eq('id', codeData.id)
      console.error('subscription insert error:', subErr)
      return jsonResponse({ error: 'فشل تفعيل الكورس، يرجى التواصل مع الدعم الفني فوراً لحل المشكلة.' }, 500)
    }

    return jsonResponse({ ok: true }, 200)
  } catch (err) {
    console.error('redeem-center-code error:', err)
    return jsonResponse({ error: 'حدث خطأ في السيرفر، حاول مرة أخرى.' }, 500)
  }
})
