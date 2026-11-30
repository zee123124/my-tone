/* =====================================================================
   sw.js — خدمة العمل دون اتصال (PWA)
   استراتيجية: الشبكة أولًا، والرجوع للنسخة المخزنة عند انقطاع الاتصال.
   ===================================================================== */
const CACHE = 'tone-game-v1';

const ASSETS = [
    './index.html',
    './css/style.css',
    './js/config.js',
    './js/storage.js',
    './js/data.js',
    './js/audio.js',
    './js/ui.js',
    './js/game.js',
    './js/app.js',
    './vendor/tone.js',
    './data/beats.json',
    './data/rhymes.json',
    './assets/icon.svg',
    './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(
        fetch(req)
            .then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE).then((cache) => cache.put(req, copy));
                }
                return res;
            })
            .catch(() => caches.match(req).then((hit) => {
                if (hit) return hit;
                if (req.mode === 'navigate') return caches.match('./index.html');
                return new Response('غير متاح دون اتصال', {
                    status: 503,
                    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
                });
            }))
    );
});
