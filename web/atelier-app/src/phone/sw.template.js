// Offline support for the phone mode. The file list and version are filled by vite.config.js.
const FILES = __FILES__, CACHE = 'cardenveil-phone-__VERSION__', KEEP = 'cardenveil-phone-data';
const PAGES = { '/atelier/': '/atelier/', '/atelier/index.html': '/atelier/', '/atelier/dice': '/atelier/dice.html', '/atelier/dice.html': '/atelier/dice.html' };
// Catalogue portraits: a few KB each, kept once seen.
const THUMBNAIL = /^\/assets\/[^/]+\/thumb\.[0-9a-f]+\.webp$/;
// The host may redirect "dice.html" to "dice": a redirected response cannot answer a navigation.
const plain = response => response.redirected ? new Response(response.body, { headers: response.headers }) : response;
async function store(cache, url, request = url) {
  const response = await fetch(request);
  if (response.ok) await cache.put(url, plain(response.clone()));
  return response;
}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all(FILES.map(async url => {
    const response = await store(cache, url, new Request(url, { cache: url.includes('/assets/') ? 'default' : 'no-cache' }));
    if (!response.ok) throw new Error(`${url} : ${response.status}`);
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names.filter(n => n.startsWith('cardenveil-phone-') && n !== CACHE && n !== KEEP).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
// Fresh from the network, from the cache when offline or when the network drags.
async function networkFirst(request, cacheName, key, save) {
  const cache = await caches.open(cacheName), saved = await cache.match(key);
  const network = fetch(request).then(async response => { if (save && response.ok) await cache.put(key, response.clone()); return response; });
  if (!saved) return network;
  network.catch(() => {});
  return Promise.race([network, new Promise(resolve => setTimeout(resolve, 3000, null))]).then(r => r ?? saved, () => saved);
}
self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') { if (PAGES[url.pathname]) event.respondWith(networkFirst(request, CACHE, PAGES[url.pathname], false)); }
  else if (['/data/characters.json', '/data/thumbnails.json'].includes(url.pathname)) event.respondWith(networkFirst(request, KEEP, url.pathname, true));
  else if (THUMBNAIL.test(url.pathname)) event.respondWith(caches.open(KEEP).then(async cache => await cache.match(url.pathname) ?? store(cache, url.pathname)));
  else if (FILES.includes(url.pathname) || url.pathname.startsWith('/assets/')) event.respondWith(caches.match(url.pathname).then(saved => saved ?? fetch(request)));
});
// The page names the pictures of the character in play: only those are kept.
self.addEventListener('message', event => {
  if (event.data?.type !== 'keep-pictures' || !Array.isArray(event.data.urls)) return;
  event.waitUntil(caches.open(KEEP).then(async cache => {
    const wanted = event.data.urls.filter(u => typeof u === 'string' && u.startsWith('/assets/'));
    for (const old of await cache.keys()) { const path = new URL(old.url).pathname; if (path.startsWith('/assets/') && !THUMBNAIL.test(path) && !wanted.includes(path)) await cache.delete(old); }
    for (const url of wanted) if (!await cache.match(url)) await store(cache, url).catch(() => {});
  }));
});
