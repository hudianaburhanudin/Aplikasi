// Hanya berkas aplikasi yang disimpan untuk mode luring. /fs/ (isi kitab & folder kerja) TIDAK BOLEH di-cache: menggandakan seluruh perpustakaan.
const CACHE='ai-lokal-v2';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||/^\/(api|fs|search|version)(\/|$)/.test(u.pathname))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(k=>k.put(e.request,c))}return r}).catch(()=>caches.match(e.request)))});
