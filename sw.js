const CACHE_NAME = 'motoutil-static-v24';
const ROUTES = [
  '/', '/compteur-mots/', '/trouveur-rimes/', '/compteur-lettres/', '/compteur-phrases/',
  '/generateur-mots-aleatoires/', '/anagrammes/', '/inverseur-texte/',
  '/convertisseur-majuscule-minuscule/', '/melangeur-lettres/',
  '/defis-calcul/', '/generateur-codes-numeriques/',
  '/mentions-legales/', '/politique-confidentialite/', '/contact/', '/a-propos/', '/defi-semaine/'
];
const OFFLINE_NOT_FOUND_PAGE = '/404/index.html';
const ASSETS = [
  '/assets/styles.css?v=24', '/assets/app.js?v=24', '/assets/site-routes.js?v=24', '/assets/lexique-loader.js',
  '/assets/lexique-words.json.gz', '/assets/lexique-rhymes.json.gz',
  '/assets/lexique-source.txt', '/assets/lexique-license.txt', OFFLINE_NOT_FOUND_PAGE,
  '/assets/motoutil-partage.webp', '/motoutil-mark.svg', '/favicon.svg', '/manifest.webmanifest', '/robots.txt', '/sitemap.xml', '/ads.txt'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll([...ROUTES, ...ASSETS])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then((response) => {
      if (response.ok) {
        const pageUrl = new URL(event.request.url);
        const cacheKey = new Request(`${pageUrl.origin}${pageUrl.pathname}`);
        caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, response.clone()));
      }
      return response;
    }).catch(async () => {
      const pageUrl = new URL(event.request.url);
      return (await caches.match(`${pageUrl.origin}${pageUrl.pathname}`)) || (await caches.match(OFFLINE_NOT_FOUND_PAGE)) || (await caches.match('/'));
    }));
    return;
  }
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
    if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone()));
    return response;
  })));
});
