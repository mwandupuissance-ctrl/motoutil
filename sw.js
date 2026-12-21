const CACHE_NAME = 'motoutil-static-v25';
const ROUTES = [
  '/',
  '/index.html',
  '/404.html',
  '/compteur-mots.html',
  '/trouveur-rimes.html',
  '/compteur-lettres.html',
  '/compteur-phrases.html',
  '/generateur-mots-aleatoires.html',
  '/anagrammes.html',
  '/inverseur-texte.html',
  '/convertisseur-majuscule-minuscule.html',
  '/melangeur-lettres.html',
  '/defis-calcul.html',
  '/generateur-codes-numeriques.html',
  '/correcteur-orthographe.html',
  '/mentions-legales.html',
  '/politique-confidentialite.html',
  '/contact.html',
  '/a-propos.html',
  '/defi-semaine.html'
];
const OFFLINE_NOT_FOUND_PAGE = '/404.html';
const ASSETS = [
  '/assets/styles.css?v=25',
  '/assets/app.js?v=25',
  '/assets/site-routes.js?v=25',
  '/assets/lexique-loader.js',
  '/assets/lexique-words.json.gz',
  '/assets/lexique-rhymes.json.gz',
  '/assets/lexique-source.txt',
  '/assets/lexique-license.txt',
  OFFLINE_NOT_FOUND_PAGE,
  '/assets/motoutil-partage.webp',
  '/motoutil-mark.svg',
  '/favicon.svg',
  '/manifest.webmanifest',
  '/robots.txt',
  '/sitemap.xml',
  '/ads.txt'
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll([...ROUTES, ...ASSETS]))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match(OFFLINE_NOT_FOUND_PAGE)))
  );
});