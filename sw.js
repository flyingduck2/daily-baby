const V = 'seungwoo-v6';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png',
  './app.js', './style.css', './calendar.js', './calendar.css', './sync.js',
  './fonts/Jua-subset.woff2', './fonts/GowunDodum-subset.woff2',
  './data/schedules/vaccines.json', './data/schedules/checkups.json', './data/schedules/anniversaries.json',
  './data/schedules/weaning.json', './data/schedules/wonderweeks.json'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 네트워크 우선, 오프라인이면 캐시 사용 (업데이트가 바로 반영되도록)
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
