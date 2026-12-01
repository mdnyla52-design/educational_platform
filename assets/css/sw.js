// خدمة بسيطة: بنخزّن الأيقونات والشعار بس. الصفحات والبيانات دايمًا من النت (مفيش بيانات قديمة).
const CACHE = 'ilm-shell-v1';
const OFFLINE = '/offline.html';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, '/assets/icons/icon-192.png', '/assets/icons/icon-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (url.pathname.startsWith('/assets/icons/')) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
  }
});

// إشعارات الموبايل (Web Push)
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (_) { d = { title: 'منصة العلم والإيمان', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'منصة العلم والإيمان', { body: d.body || '', icon: '/assets/icons/icon-192.png', badge: '/assets/icons/icon-192.png', tag: d.tag || undefined, dir: 'rtl', lang: 'ar', data: { url: d.url || '/student-dashboard.html' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/student-dashboard.html';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ('focus' in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); }));
});
