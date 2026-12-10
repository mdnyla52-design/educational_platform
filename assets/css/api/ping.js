// فحص مؤقت: هل Vercel بيشغّل مجلد api كدوال سيرفر في المشروع ده؟
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, runtime: 'node', at: new Date().toISOString() });
};
