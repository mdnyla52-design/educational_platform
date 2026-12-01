// دالة البحث عن بريد الحساب لتسجيل الدخول بالرقم أو البريد
// الغرض: منع أي حد من قراءة جدول الطلاب مباشرة - البحث بقى في السيرفر بس
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { checkRateLimit, normalizeEgyptianPhone } from "../_shared/rate-limit.ts"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { identifier } = await req.json()
    const cleanIdentifier = String(identifier || '').trim()

    if (!cleanIdentifier || cleanIdentifier.length > 120) {
      return new Response(JSON.stringify({ error: 'invalid_input' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400,
      })
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // حد أقصى 10 محاولات كل 5 دقائق لكل IP
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rate = await checkRateLimit(supabaseAdmin, `login:${ip}`, 10, 5)
    if (!rate.allowed) {
      return new Response(JSON.stringify({ error: 'rate_limited', retryAfterMinutes: rate.retryAfterMinutes }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 429,
      })
    }

    // جرب الرقم بعد التطبيع والقيمة الأصلية (لو بريد إلكتروني)
    const normalizedPhone = normalizeEgyptianPhone(cleanIdentifier)
    const candidates = [...new Set([cleanIdentifier, normalizedPhone].filter(Boolean))]

    let matched = null
    for (const candidate of candidates) {
      // استعلامات منفصلة بـ eq بدل or(...) عشان محدش يحقن شروط في الفلتر ويسحب إيميلات غيره
      for (const col of ['email', 'student_phone', 'parent_phone']) {
        const { data, error } = await supabaseAdmin
          .from('profiles')
          .select('email')
          .eq(col, candidate)
          .limit(1)
        if (error) throw error
        if (data && data.length > 0) { matched = data[0]; break }
      }
      if (matched) break
    }

    if (!matched) {
      return new Response(JSON.stringify({ error: 'not_found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404,
      })
    }

    return new Response(JSON.stringify({ email: matched.email }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200,
    })
  } catch (err) {
    console.error('lookup-login-email error:', err)
    return new Response(JSON.stringify({ error: 'server_error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500,
    })
  }
})
