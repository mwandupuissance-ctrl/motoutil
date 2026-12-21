(() => {
  'use strict';
  const validPaths = new Set([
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
  ]);
  const path = window.location.pathname;
  if (document.body.dataset.notFound === 'true' || path === '/404' || path === '/404/' || path === '/404.html') return;
  if (validPaths.has(path)) return;

  const trimmed = path.replace(/\/+$/u, '');
  if (trimmed && validPaths.has(`${trimmed}.html`)) {
    window.location.replace(`${trimmed}.html${window.location.search}${window.location.hash}`);
  }
})();