(() => {
  'use strict';
  const asset = document.currentScript?.dataset.asset;
  const supported = new Set(['words', 'rhymes']);
  if (!supported.has(asset)) {
    window.MOTOUTIL_DATA_READY = Promise.resolve();
    return;
  }

  window.MOTOUTIL_DATA_READY = (async () => {
    if (typeof DecompressionStream !== 'function') throw new Error('Décompression gzip non prise en charge');
    const status = document.getElementById('tool-status');
    const start = Date.now();
    const timer = setInterval(() => {
      if (status) status.textContent = `Chargement de la base lexicale locale… ${Math.max(1, Math.round((Date.now() - start) / 1000))} s`;
    }, 1000);
    try {
      const response = await fetch(`/assets/lexique-${asset === 'rhymes' ? 'rhymes' : 'words'}.json.gz`);
      if (!response.ok || !response.body) throw new Error(`Base lexicale introuvable (${response.status})`);
      const decompressed = response.body.pipeThrough(new DecompressionStream('gzip'));
      const data = await new Response(decompressed).json();
      if (asset === 'words') {
        if (!Array.isArray(data) || data.length < 20000) throw new Error('Base de mots incomplète');
        window.MOTOUTIL_WORDS = data.map((item) => item[0]);
        window.MOTOUTIL_LEMMA_WORDS = data.filter((item) => item[1]).map((item) => item[0]);
      } else {
        if (!data || !data.byRhyme || !data.bySpelling) throw new Error('Index phonétique invalide');
        window.MOTOUTIL_RHYMES = data;
      }
    } finally {
      clearInterval(timer);
    }
  })().catch((error) => {
    window.MOTOUTIL_DATA_ERROR = String(error?.message || error);
  });
})();
