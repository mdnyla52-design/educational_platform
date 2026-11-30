// مساعد بسيط لتحديد معدل المحاولات (Rate Limiting) باستخدام جدول rate_limits
// الجدول بيتعمل بـ SQL ولا يمكن الوصول له إلا بمفتاح السيرفر (service role)

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMinutes?: number;
}

export async function checkRateLimit(
  supabaseAdmin: any,
  key: string,
  maxAttempts: number,
  windowMinutes: number
): Promise<RateLimitResult> {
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
export function normalizeEgyptianPhone(raw: string): string {
  if (!raw) return '';
  let digits = String(raw).replace(/[^0-9]/g, '');
  if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') === false && digits.length === 10) digits = '0' + digits;
  return digits;
}
