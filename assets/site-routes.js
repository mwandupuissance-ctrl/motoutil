(() => {
  'use strict';
  const validPaths = new Set(["/", "/compteur-mots/", "/trouveur-rimes/", "/compteur-lettres/", "/compteur-phrases/", "/generateur-mots-aleatoires/", "/anagrammes/", "/inverseur-texte/", "/convertisseur-majuscule-minuscule/", "/melangeur-lettres/", "/defis-calcul/", "/generateur-codes-numeriques/", "/correcteur-orthographe/", "/mentions-legales/", "/politique-confidentialite/", "/contact/", "/a-propos/", "/defi-semaine/"]);
  const path = window.location.pathname;
  if (document.body.dataset.notFound === 'true' || path === '/404' || path === '/404/') return;
  if (validPaths.has(path)) return;
  const normalized = path === '/' ? '/' : `${path.replace(/\/+$/u, '')}/`;
  if (validPaths.has(normalized)) {
    window.location.replace(`${normalized}${window.location.search}${window.location.hash}`);
    return;
  }
  // The static gateway serves /404/ with HTTP 404 and this page's noindex metadata.
  window.location.replace(`/404/${window.location.search}${window.location.hash}`);
})();
