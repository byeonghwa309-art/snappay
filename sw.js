// Snap Lyrics 서비스 워커: 앱을 폰에 설치할 수 있게 하고, 한 번 연 화면은 인터넷이 약해도 열리게 한다
const CACHE = 'snaplyrics-v2';
const SHELL = ['/', '/index.html', '/app.js', '/dict.js', '/sample.js', '/logo.png', '/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // 큰 도구 파일(vendor)은 한 번 받으면 저장해 두고 쓴다
  if (u.pathname.startsWith('/vendor/')) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(e.request, res.clone())); return res; })));
    return;
  }
  // 나머지는 새 것을 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(e.request, res.clone())); return res; }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html'))));
});
