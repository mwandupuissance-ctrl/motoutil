(() => {
  'use strict';

  const dataReady = window.MOTOUTIL_DATA_READY || Promise.resolve();
  dataReady.then(() => initialize());
})();

function initialize() {
  'use strict';
  const MAX_TEXT = 10000;
  const WORDS = Array.isArray(window.MOTOUTIL_WORDS) ? window.MOTOUTIL_WORDS : [];
  const LEMMA_WORDS = Array.isArray(window.MOTOUTIL_LEMMA_WORDS) ? window.MOTOUTIL_LEMMA_WORDS : WORDS;
  const RHYME_INDEX = window.MOTOUTIL_RHYMES || { byRhyme: {}, bySpelling: {} };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const normalize = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('fr-FR');
  const graphemes = (value) => {
    if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(value), (part) => part.segment);
    return Array.from(value);
  };
  const wordMatches = (text) => text.match(/[\p{L}\p{M}\p{N}]+(?:[’'][\p{L}\p{M}\p{N}]+)*/gu) || [];
  const sentenceMatches = (text) => (text.match(/[^.!?…]+(?:[.!?…]+|$)/gu) || []).map((item) => item.trim()).filter(Boolean);
  const paragraphMatches = (text) => text.split(/\r?\n\s*\r?\n/gu).map((part) => part.trim()).filter(Boolean);
  const textInput = $('#tool-input');
  const output = $('#tool-output');
  const resultCount = $('#result-count');
  const inputCount = $('#input-count');
  const status = $('#tool-status');
  const bench = $('[data-tool]');
  const kind = bench?.dataset.tool;
  const examples = {
    anagram: 'chien', letters: 'Les mots prennent vie ici.',
    words: 'Un bon texte commence par une idée claire. Comptez les mots, puis relisez chaque phrase à votre rythme.',
    sentences: 'Une phrase courte va droit au but. Une autre peut ajouter un détail, une nuance ou une idée complémentaire.',
    case: 'Motoutil vous aide à transformer votre texte en un instant.',
    shuffle: 'Le hasard réorganise les lettres.', rhymes: 'bateau', reverse: 'Bonjour les mots !',
    spell: "La recontre a lieu demain matin. Il faut absoluement verifier ce texte avant de l'envoyer.",
  };
  let mode = $('[data-mode].is-selected')?.dataset.mode || (kind === 'case' ? 'upper' : 'chars');
  const collator = new Intl.Collator('fr', { sensitivity: 'base' });
  const modeHelp = kind === 'reverse' ? $('#reverse-mode-help') : null;
  const reverseModeHelp = {
    chars: 'Les caractères et emojis restent groupés ; l’ordre entier est inversé.',
    mirror: 'Le texte inversé est retourné visuellement, comme un reflet dans un miroir. Copiez le résultat pour l’utiliser tel quel.',
    words: 'Les mots changent de place ; la ponctuation suit le mot et les espaces restent en place.',
  };
  $$('.mode-button', bench || document).forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));

  function showResult(value, count = '') {
    if (output) {
      output.textContent = value || 'Votre résultat s’affichera ici.';
      output.classList.toggle('is-mirrored', kind === 'reverse' && mode === 'mirror' && Boolean(value));
    }
    if (resultCount) resultCount.textContent = count;
    if (status && value) status.textContent = '';
  }

  function countCharacters() {
    const value = textInput?.value || '';
    const count = graphemes(value).length;
    if (inputCount) inputCount.textContent = `${count.toLocaleString('fr-FR')} / ${MAX_TEXT.toLocaleString('fr-FR')} caractères`;
    return { value, count };
  }

  function fitsLetters(candidate, counts) {
    for (const character of normalize(candidate).match(/\p{L}/gu) || []) {
      const remaining = counts.get(character) || 0;
      if (!remaining) return false;
      counts.set(character, remaining - 1);
    }
    return true;
  }

  function findAnagrams(value) {
    const letters = normalize(value).match(/\p{L}/gu) || [];
    if (!letters.length) return [];
    const counts = new Map();
    letters.forEach((letter) => counts.set(letter, (counts.get(letter) || 0) + 1));
    return WORDS.filter((word) => {
      const candidateLetters = normalize(word).match(/\p{L}/gu) || [];
      if (!candidateLetters.length || candidateLetters.length > letters.length) return false;
      return fitsLetters(word, new Map(counts));
    }).sort((a, b) => graphemes(b).length - graphemes(a).length || collator.compare(a, b));
  }

  function metrics(value) {
    const words = wordMatches(value);
    const sentences = sentenceMatches(value);
    const paragraphs = paragraphMatches(value);
    const chars = graphemes(value);
    const noSpaces = graphemes(value.replace(/\s/gu, '')).length;
    const letters = (value.match(/\p{L}/gu) || []).length;
    return { words, sentences, paragraphs, chars, noSpaces, letters };
  }

  function transformCase(value, selectedMode) {
    if (selectedMode === 'upper') return value.toLocaleUpperCase('fr-FR');
    if (selectedMode === 'lower') return value.toLocaleLowerCase('fr-FR');
    if (selectedMode === 'title') return value.toLocaleLowerCase('fr-FR').replace(/(^|[\s-])([\p{L}])/gu, (_, boundary, letter) => boundary + letter.toLocaleUpperCase('fr-FR'));
    return graphemes(value).map((letter) => {
      const upper = letter.toLocaleUpperCase('fr-FR');
      const lower = letter.toLocaleLowerCase('fr-FR');
      if (upper === lower) return letter;
      return letter === upper ? lower : upper;
    }).join('');
  }

  function shuffleLetters(value) {
    const original = graphemes(value);
    const indices = [];
    const letters = [];
    original.forEach((character, index) => {
      if (/\p{L}/u.test(character)) { indices.push(index); letters.push(character); }
    });
    for (let i = letters.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    indices.forEach((index, i) => { original[index] = letters[i]; });
    return original.join('');
  }

  function getRhymes(value) {
    const normalized = normalize(value.trim()).replace(/[^a-z]/gu, '');
    if (!normalized) return { words: [], total: 0 };
    const keys = RHYME_INDEX.bySpelling?.[normalized] || [];
    const results = new Set(keys.flatMap((key) => RHYME_INDEX.byRhyme?.[key] || []));
    const unique = new Map();
    results.forEach((word) => { if (normalize(word) !== normalized) unique.set(normalize(word), word); });
    const frequency = RHYME_INDEX.frequency || {};
    const ranked = Array.from(unique.values()).sort((a, b) => (Number(frequency[b]) || 0) - (Number(frequency[a]) || 0));
    return { words: ranked.slice(0, 60), total: ranked.length };
  }

  function reverseText(value, selectedMode) {
    if (selectedMode === 'words') {
      const leading = value.match(/^\s*/u)?.[0] || '';
      const chunks = Array.from(value.matchAll(/\S+/gu), (match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));
      const groups = [];
      const separators = [];
      let prefix = '';
      let separator = '';
      let cursor = leading.length;
      for (const chunk of chunks) {
        separator += value.slice(cursor, chunk.start);
        if (/^[\p{P}\p{S}]+$/u.test(chunk.text)) {
          if (groups.length) groups[groups.length - 1] += separator + chunk.text;
          else prefix += separator + chunk.text;
          separator = '';
        } else {
          if (groups.length) separators.push(separator);
          else prefix += separator;
          groups.push(prefix + chunk.text);
          prefix = '';
          separator = '';
        }
        cursor = chunk.end;
      }
      separator += value.slice(cursor);
      if (!groups.length) return value;
      const reversed = groups.slice().reverse();
      return leading + reversed.map((group, index) => `${index ? separators[index - 1] : ''}${group}`).join('') + separator;
    }
    const flipped = graphemes(value).reverse();
    if (selectedMode !== 'mirror') return flipped.join('');
    return flipped.join('');
  }

  function runTool() {
    if (!bench || !textInput || !output) return;
    const { value, count } = countCharacters();
    if (!value.trim()) { showResult('', '0 résultat'); return; }
    if (kind === 'anagram') {
      if (!WORDS.length) { showResult('La base lexicale locale n’est pas disponible. Vérifiez votre connexion, puis rechargez cette page.', 'Base indisponible'); return; }
      const results = findAnagrams(value);
      showResult(results.length ? results.join(' · ') : 'Aucun mot trouvé dans la base intégrée. Essayez un autre tirage.', `${results.length.toLocaleString('fr-FR')} mot${results.length > 1 ? 's' : ''}`);
    } else if (kind === 'letters') {
      const m = metrics(value);
      showResult(`Caractères avec espaces : ${m.chars.length}\nCaractères sans espaces : ${m.noSpaces}\nLettres : ${m.letters}`, `${m.chars.length.toLocaleString('fr-FR')} caractères`);
    } else if (kind === 'words') {
      const m = metrics(value);
      const minutes = m.words.length ? Math.max(1, Math.ceil(m.words.length / 200)) : 0;
      const reading = !m.words.length ? '0 min' : minutes === 1 ? '≈ 1 min' : `≈ ${minutes} min`;
      showResult(`Mots : ${m.words.length}\nPhrases : ${m.sentences.length}\nParagraphes : ${m.paragraphs.length}\nTemps de lecture : ${reading}`, `${m.words.length.toLocaleString('fr-FR')} mot${m.words.length === 1 ? '' : 's'}`);
    } else if (kind === 'sentences') {
      const m = metrics(value);
      const average = m.sentences.length ? (m.words.length / m.sentences.length).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '0';
      const longest = Array.from(new Set(m.words.map((word) => word.toLocaleLowerCase('fr-FR')))).sort((a, b) => graphemes(b).length - graphemes(a).length || collator.compare(a, b)).slice(0, 5);
      showResult(`Phrases : ${m.sentences.length}\nMoyenne : ${average} mot${average === '1' ? '' : 's'} par phrase\nMots les plus longs : ${longest.join(', ') || '—'}`, `${m.sentences.length.toLocaleString('fr-FR')} phrase${m.sentences.length === 1 ? '' : 's'}`);
    } else if (kind === 'case') {
      const result = transformCase(value, mode);
      showResult(result, `${count.toLocaleString('fr-FR')} caractère${count === 1 ? '' : 's'}`);
    } else if (kind === 'shuffle') {
      showResult('Votre texte est prêt. Appuyez sur « Mélanger les lettres » pour lancer le tirage.', `${count.toLocaleString('fr-FR')} caractère${count === 1 ? '' : 's'}`);
    } else if (kind === 'rhymes') {
      if (!Object.keys(RHYME_INDEX.bySpelling || {}).length) { showResult('L’index phonétique local n’est pas disponible. Vérifiez votre connexion, puis rechargez cette page.', 'Base indisponible'); return; }
      const { words, total } = getRhymes(value);
      const message = words.length
        ? words.join(' · ')
        : 'Aucune rime phonétique trouvée dans l’extrait Lexique pour cette graphie. Essayez un autre mot.';
      const count = total > words.length
        ? `${words.length.toLocaleString('fr-FR')} affichées sur ${total.toLocaleString('fr-FR')} · triées par fréquence`
        : `${total.toLocaleString('fr-FR')} rime${total === 1 ? '' : 's'} · triées par fréquence`;
      showResult(message, count);
    } else if (kind === 'reverse') {
      showResult(reverseText(value, mode), `${count.toLocaleString('fr-FR')} caractère${count === 1 ? '' : 's'}`);
    } else if (kind === 'spell') {
      if (!WORDS.length) { showResult('La base lexicale locale n’est pas disponible. Vérifiez votre connexion, puis rechargez cette page.', 'Base indisponible'); return; }
      const report = spellcheck(value);
      showResult(report.text, report.label);
    }
  }

  function generateWords() {
    const length = Number($('#word-length')?.value || 0);
    if (!WORDS.length) { showResult('La base lexicale locale n’est pas disponible. Vérifiez votre connexion, puis rechargez cette page.', 'Base indisponible'); return; }
    const candidates = WORDS.filter((word) => !length || graphemes(word).length === length);
    if (!candidates.length) { showResult(`Aucun mot ne correspond au filtre de ${length} lettres. Choisissez une autre longueur.`, '0 mot disponible'); return; }
    const picked = [];
    const pool = candidates.slice();
    const amount = Math.min(10, pool.length);
    for (let index = 0; index < amount; index += 1) {
      const pick = index + Math.floor(Math.random() * (pool.length - index));
      [pool[index], pool[pick]] = [pool[pick], pool[index]];
      picked.push(pool[index]);
    }
    showResult(picked.join(' · '), `${picked.length} mot${picked.length === 1 ? '' : 's'} tiré${picked.length === 1 ? '' : 's'} · ${candidates.length.toLocaleString('fr-FR')} disponible${candidates.length === 1 ? '' : 's'} · ${length ? `${length} lettres` : 'toutes longueurs'}`);
  }

  function spellcheck(value) {
    const tokens = value.match(/[\p{L}\p{M}]+(?:[’'][\p{L}\p{M}]+)*/gu) || [];
    const dictionary = spellDictionary();
    const unknown = new Map();
    let checked = 0;
    for (const token of tokens) {
      const fold = normalize(token);
      if (fold.length < 2 || /^\d+$/u.test(fold)) continue;
      checked += 1;
      if (dictionary.has(fold)) continue;
      if (!unknown.has(fold)) unknown.set(fold, { display: token, count: 0, suggestions: null });
      unknown.get(fold).count += 1;
    }
    const entries = Array.from(unknown.entries()).slice(0, 60);
    let suggestions = 0;
    const lines = entries.map(([fold, item]) => {
      item.suggestions = closestWords(fold, dictionary);
      suggestions += item.suggestions.length;
      return `${item.display} (×${item.count}) → ${item.suggestions.length ? item.suggestions.join(', ') : 'aucune suggestion proche'}`;
    });
    const flagged = unknown.size;
    const header = `Mots vérifiés : ${checked.toLocaleString('fr-FR')}\nMots inconnus : ${flagged.toLocaleString('fr-FR')}${unknown.size > entries.length ? ` (les ${entries.length} premiers sont détaillés)` : ''}\nSuggestions proposées : ${suggestions.toLocaleString('fr-FR')}`;
    const body = lines.length ? `\n\n${lines.join('\n')}` : '';
    const verdict = flagged === 0
      ? '\n\nAucune faute détectée : tous les mots figurent dans la base française intégrée.'
      : '\n\nRelisez chaque mot signalé : certains peuvent être des noms propres ou des termes absents de la base, pas forcément des fautes.';
    return {
      text: header + body + verdict,
      label: flagged === 0 ? 'Aucune faute détectée' : `${flagged.toLocaleString('fr-FR')} mot${flagged === 1 ? '' : 's'} à vérifier`,
    };
  }

  let SPELL_DICTIONARY = null;
  let SPELL_BY_LENGTH = null;
  function spellDictionary() {
    if (SPELL_DICTIONARY) return SPELL_DICTIONARY;
    SPELL_DICTIONARY = new Set();
    SPELL_BY_LENGTH = new Map();
    const seen = new Set();
    for (const word of WORDS) {
      const fold = normalize(word);
      if (fold.length < 2 || seen.has(fold)) continue;
      seen.add(fold);
      SPELL_DICTIONARY.add(fold);
      if (!SPELL_BY_LENGTH.has(fold.length)) SPELL_BY_LENGTH.set(fold.length, []);
      SPELL_BY_LENGTH.get(fold.length).push(fold);
    }
    return SPELL_DICTIONARY;
  }

  function closestWords(target, dictionary) {
    const maxDistance = target.length <= 4 ? 1 : 2;
    const first = target[0];
    const scored = [];
    for (let length = Math.max(2, target.length - maxDistance); length <= target.length + maxDistance; length += 1) {
      const bucket = SPELL_BY_LENGTH.get(length);
      if (!bucket) continue;
      for (const candidate of bucket) {
        if (candidate === target) continue;
        if (Math.abs(candidate.charCodeAt(0) - first.charCodeAt(0)) > maxDistance * 12) continue;
        const distance = editDistance(target, candidate, maxDistance);
        if (distance <= maxDistance) scored.push([distance, candidate]);
      }
    }
    return scored
      .sort((a, b) => a[0] - b[0] || Math.abs(a[1].length - target.length) - Math.abs(b[1].length - target.length) || collator.compare(a[1], b[1]))
      .slice(0, 5).map((entry) => entry[1]);
  }

  function editDistance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i += 1) {
      let current = [i];
      let rowMin = i;
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
        if (current[j] < rowMin) rowMin = current[j];
      }
      if (rowMin > limit) return limit + 1;
      previous = current;
    }
    return previous[b.length];
  }

  function shuffled(values) {
    const result = values.slice();
    for (let index = result.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [result[index], result[swap]] = [result[swap], result[index]];
    }
    return result;
  }

  function buildMathExpression(values) {
    if (values.length === 1) return { value: BigInt(values[0]), expression: String(values[0]) };
    const split = 1 + Math.floor(Math.random() * (values.length - 1));
    const left = buildMathExpression(values.slice(0, split));
    const right = buildMathExpression(values.slice(split));
    for (const operator of shuffled(['+', '-', '*', '/'])) {
      if (operator === '/' && (right.value === 0n || left.value % right.value !== 0n)) continue;
      const value = operator === '+' ? left.value + right.value
        : operator === '-' ? left.value - right.value
          : operator === '*' ? left.value * right.value : left.value / right.value;
      return { value, expression: `(${left.expression} ${operator} ${right.expression})` };
    }
    return { value: left.value + right.value, expression: `(${left.expression} + ${right.expression})` };
  }

  const mathNumberCount = $('#math-number-count');
  const mathNumbersNode = $('#math-numbers');
  const mathTargetNode = $('#math-target');
  const mathExpressionInput = $('#math-expression');
  const mathSolutionDetails = $('.math-solution');
  const mathSolutionText = $('#math-solution-text');
  const mathFeedback = $('#math-feedback');
  let currentMathChallenge = null;

  function generateMathChallenge() {
    if (!mathNumberCount || !mathNumbersNode || !mathTargetNode || !mathSolutionText) return;
    const count = Number(mathNumberCount.value) === 5 ? 5 : 4;
    let chosen = null;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const numbers = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * 9));
      const sum = numbers.reduce((total, number) => total + number, 0);
      if (sum < 10) continue;
      const candidate = buildMathExpression(shuffled(numbers));
      if (candidate.value >= 10n && candidate.value <= 999n) {
        chosen = { numbers, target: candidate.value, solution: candidate.expression };
        break;
      }
      if (!chosen) chosen = { numbers, target: BigInt(sum), solution: numbers.map(String).join(' + ') };
    }
    if (!chosen) {
      const numbers = count === 5 ? [2, 2, 2, 2, 2] : [2, 2, 2, 4];
      chosen = { numbers, target: BigInt(numbers.reduce((total, number) => total + number, 0)), solution: numbers.join(' + ') };
    }
    currentMathChallenge = chosen;
    mathNumbersNode.textContent = chosen.numbers.join(' · ');
    mathTargetNode.textContent = chosen.target.toString();
    mathSolutionText.textContent = `${chosen.solution} = ${chosen.target}`;
    if (mathSolutionDetails) mathSolutionDetails.open = false;
    if (mathExpressionInput) mathExpressionInput.value = '';
    if (mathFeedback) mathFeedback.textContent = 'Saisissez une expression avec tous les chiffres.';
    showResult('Saisissez une expression, puis vérifiez-la.', 'Défi prêt');
  }

  function validateMathExpression(expression, challenge) {
    const compact = String(expression || '').replace(/\s/gu, '');
    const tokens = compact.match(/\d|[()+\-*\/]/gu) || [];
    if (!compact || tokens.join('') !== compact) return { ok: false, message: 'Expression invalide : utilisez seulement les chiffres du défi, les quatre opérations et des parenthèses.' };
    let cursor = 0;
    const used = [];
    function primary() {
      const token = tokens[cursor];
      if (token === '(') {
        cursor += 1;
        const value = additive();
        if (tokens[cursor] !== ')') throw new Error('syntax');
        cursor += 1;
        return value;
      }
      if (!token || !/^\d$/u.test(token)) throw new Error('syntax');
      used.push(Number(token));
      cursor += 1;
      return BigInt(token);
    }
    function multiplicative() {
      let value = primary();
      while (tokens[cursor] === '*' || tokens[cursor] === '/') {
        const operator = tokens[cursor++];
        const right = primary();
        if (operator === '/') {
          if (right === 0n) throw new Error('division-zero');
          if (value % right !== 0n) throw new Error('division-inexacte');
          value /= right;
        } else value *= right;
      }
      return value;
    }
    function additive() {
      let value = multiplicative();
      while (tokens[cursor] === '+' || tokens[cursor] === '-') {
        const operator = tokens[cursor++];
        const right = multiplicative();
        value = operator === '+' ? value + right : value - right;
      }
      return value;
    }
    let result;
    try {
      result = additive();
      if (cursor !== tokens.length) throw new Error('syntax');
    } catch (error) {
      if (error.message === 'division-inexacte') return { ok: false, message: 'Division non exacte : chaque division doit tomber juste.' };
      if (error.message === 'division-zero') return { ok: false, message: 'Division par zéro impossible.' };
      return { ok: false, message: 'Expression invalide : vérifiez les opérateurs et les parenthèses.' };
    }
    const expected = challenge.numbers.slice().sort((a, b) => a - b);
    const actual = used.slice().sort((a, b) => a - b);
    if (actual.length !== expected.length || actual.some((number, index) => number !== expected[index])) {
      return { ok: false, message: 'Utilisez chaque chiffre du défi exactement une fois, sans en ajouter ni en oublier.' };
    }
    if (result !== challenge.target) return { ok: false, message: `Cette expression donne ${result}, pas ${challenge.target}.` };
    return { ok: true, result };
  }

  $('#math-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!currentMathChallenge) return;
    const validation = validateMathExpression(mathExpressionInput?.value, currentMathChallenge);
    const message = validation.ok ? `Bravo ! L’expression atteint bien la cible ${currentMathChallenge.target}.` : validation.message;
    if (mathFeedback) mathFeedback.textContent = message;
    showResult(message, validation.ok ? 'Réponse correcte' : 'À vérifier');
  });
  mathNumberCount?.addEventListener('change', generateMathChallenge);
  if (kind === 'math-challenge') generateMathChallenge();

  const codeLengthInput = $('#code-length');
  const codeCountInput = $('#code-count');
  const codeLeadingZeroInput = $('#code-leading-zero');
  const codeFixedDigitsInput = $('#code-fixed-digits');
  const codeFixedPositionInput = $('#code-fixed-position');
  const codeSplash = $('#code-splash');
  const excludedDigitInputs = $$('.code-exclude-digit', bench || document);
  let codeSplashTimer = null;

  codeFixedDigitsInput?.addEventListener('input', () => {
    const digits = codeFixedDigitsInput.value.replace(/[^0-9]/gu, '').slice(0, 4);
    if (codeFixedDigitsInput.value !== digits) codeFixedDigitsInput.value = digits;
  });

  function randomIndexWithoutModuloBias(size) {
    const range = 0x100000000;
    const limit = Math.floor(range / size) * size;
    const sample = new Uint32Array(1);
    let value;
    do {
      window.crypto.getRandomValues(sample);
      value = sample[0];
    } while (value >= limit);
    return value % size;
  }

  function hideNumericCodeSplash() {
    if (codeSplashTimer !== null) window.clearTimeout(codeSplashTimer);
    codeSplashTimer = null;
    if (codeSplash) {
      codeSplash.hidden = true;
      codeSplash.classList.remove('is-active');
    }
  }

  function showNumericCodeSplash(code) {
    if (!codeSplash) return;
    hideNumericCodeSplash();
    codeSplash.textContent = code;
    codeSplash.hidden = false;
    void codeSplash.offsetWidth;
    codeSplash.classList.add('is-active');
    codeSplashTimer = window.setTimeout(() => {
      codeSplash.hidden = true;
      codeSplash.classList.remove('is-active');
      codeSplashTimer = null;
    }, 1800);
  }

  function generateNumericCodes() {
    hideNumericCodeSplash();
    const length = Number(codeLengthInput?.value);
    const amount = Number(codeCountInput?.value);
    if (!Number.isInteger(length) || length < 4 || length > 32) {
      showResult('Choisissez une longueur entière de 4 à 32 chiffres.', 'Longueur invalide');
      setStatus('Corrigez la longueur avant de générer.');
      return;
    }
    if (!Number.isInteger(amount) || amount < 1 || amount > 20) {
      showResult('Choisissez une quantité entière de 1 à 20 codes.', 'Quantité invalide');
      setStatus('Corrigez la quantité avant de générer.');
      return;
    }
    const fixedDigits = codeFixedDigitsInput?.value || '';
    const fixedPosition = codeFixedPositionInput?.value === 'suffix' ? 'suffix' : 'prefix';
    if (!/^\d{0,4}$/u.test(fixedDigits)) {
      showResult('Saisissez au maximum quatre chiffres de 0 à 9 à fixer.', 'Chiffres fixes invalides');
      setStatus('Corrigez les chiffres à fixer avant de générer.');
      return;
    }
    if (fixedDigits.length > length) {
      showResult('La suite de chiffres à fixer ne peut pas dépasser la longueur du code.', 'Réglages impossibles');
      setStatus('Réduisez le nombre de chiffres fixes ou augmentez la longueur du code.');
      return;
    }
    const excluded = new Set(excludedDigitInputs.filter((input) => input.checked).map((input) => Number(input.value)));
    if (Array.from(fixedDigits).some((digit) => excluded.has(Number(digit)))) {
      showResult('Un chiffre imposé est aussi dans la liste des chiffres à exclure. Modifiez l’un de ces réglages.', 'Réglages incompatibles');
      setStatus('Retirez les chiffres imposés des exclusions, ou changez la suite fixe.');
      return;
    }
    const available = Array.from({ length: 10 }, (_, digit) => digit).filter((digit) => !excluded.has(digit));
    const first = available.filter((digit) => codeLeadingZeroInput?.checked || digit !== 0);
    if (!available.length || !first.length) {
      showResult('Ces exclusions ne laissent aucun premier chiffre possible. Autorisez le zéro initial ou réactivez un chiffre.', 'Réglages impossibles');
      setStatus('Modifiez les chiffres exclus ou autorisez un zéro initial.');
      return;
    }
    if (fixedDigits && !codeLeadingZeroInput?.checked && fixedPosition === 'prefix' && fixedDigits[0] === '0') {
      showResult('Le préfixe commence par zéro, mais le zéro initial est désactivé. Autorisez-le ou modifiez le préfixe.', 'Réglages incompatibles');
      setStatus('Le préfixe doit respecter la règle du zéro initial.');
      return;
    }
    if (fixedDigits && !codeLeadingZeroInput?.checked && fixedPosition === 'suffix' && fixedDigits.length === length && fixedDigits[0] === '0') {
      showResult('Le suffixe occupe tout le code et commence par zéro, mais le zéro initial est désactivé.', 'Réglages incompatibles');
      setStatus('Autorisez le zéro initial ou changez le suffixe.');
      return;
    }
    if (!window.crypto?.getRandomValues) {
      showResult('Le générateur cryptographique du navigateur n’est pas disponible. Ouvrez cette page dans un navigateur compatible en HTTPS.', 'API indisponible');
      setStatus('Aucun code n’a été généré.');
      return;
    }
    try {
      const codes = Array.from({ length: amount }, () => {
        if (fixedPosition === 'prefix') {
          let code = fixedDigits;
          if (!code) code = String(first[randomIndexWithoutModuloBias(first.length)]);
          while (code.length < length) code += String(available[randomIndexWithoutModuloBias(available.length)]);
          return code;
        }
        const randomLength = length - fixedDigits.length;
        let randomPart = '';
        if (randomLength > 0) {
          randomPart = String(first[randomIndexWithoutModuloBias(first.length)]);
          while (randomPart.length < randomLength) randomPart += String(available[randomIndexWithoutModuloBias(available.length)]);
        }
        return `${randomPart}${fixedDigits}`;
      });
      showResult(codes.join('\n'), `${codes.length} code${codes.length === 1 ? '' : 's'} · ${length} chiffres chacun`);
      setStatus('Codes générés localement. Ils ne sont pas garantis uniques et ne doivent pas servir de mots de passe.');
      showNumericCodeSplash(codes[0]);
    } catch (_) {
      showResult('La génération cryptographique a échoué. Vérifiez les réglages de votre navigateur puis réessayez.', 'Échec de génération');
      setStatus('Aucun code n’a été généré.');
    }
  }
  function setStatus(message) { if (status) status.textContent = message; }


  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const temporary = document.createElement('textarea');
      temporary.value = text;
      temporary.setAttribute('readonly', '');
      temporary.style.position = 'fixed';
      temporary.style.opacity = '0';
      document.body.appendChild(temporary);
      temporary.select();
      const copied = document.execCommand('copy');
      temporary.remove();
      return copied;
    }
  }

  async function copyResult() {
    const text = output?.textContent?.trim();
    if (!text || text === 'Votre résultat s’affichera ici.') { setStatus('Rien à copier pour le moment.'); return; }
    setStatus(await copyText(text) ? 'Copié ! Prêt à être collé où tu veux.' : 'Copie non disponible : sélectionne le résultat.');
  }

  function clearTool() {
    if (textInput) textInput.value = '';
    if (kind === 'generator' && $('#word-length')) $('#word-length').value = '0';
    if (kind === 'math-challenge') { if (mathExpressionInput) mathExpressionInput.value = ''; if (mathSolutionDetails) mathSolutionDetails.open = false; }
    if (kind === 'number-codes') { if (codeLengthInput) codeLengthInput.value = '8'; if (codeCountInput) codeCountInput.value = '5'; if (codeLeadingZeroInput) codeLeadingZeroInput.checked = true; if (codeFixedDigitsInput) codeFixedDigitsInput.value = ''; if (codeFixedPositionInput) codeFixedPositionInput.value = 'prefix'; excludedDigitInputs.forEach((input) => { input.checked = false; }); hideNumericCodeSplash(); }
    if (inputCount) inputCount.textContent = `0 / ${MAX_TEXT.toLocaleString('fr-FR')} caractères`;
    showResult('', kind === 'generator' ? '0 mot' : '0 résultat');
    setStatus('C’est effacé. Nouveau départ !');
  }

  if (textInput) {
    textInput.addEventListener('input', runTool);
    runTool();
  }
  if (bench) {
    bench.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.mode) {
        mode = button.dataset.mode;
        $$('.mode-button', bench).forEach((item) => {
          item.classList.toggle('is-selected', item === button);
          item.setAttribute('aria-pressed', String(item === button));
        });
        if (modeHelp) modeHelp.textContent = reverseModeHelp[mode] || '';
        if (textInput) runTool();
      } else if (button.dataset.action === 'copy') copyResult();
      else if (button.dataset.action === 'clear') clearTool();
      else if (button.dataset.action === 'example') {
        if (kind === 'generator') {
          if ($('#word-length')) $('#word-length').value = '5';
          generateWords();
        } else {
          textInput.value = examples[kind] || '';
          runTool();
          textInput.focus();
        }
        setStatus('Exemple prêt. À toi de jouer !');
      } else if (button.dataset.action === 'generate') generateWords();
      else if (button.dataset.action === 'generate-codes') generateNumericCodes();
      else if (button.dataset.action === 'new-challenge') { generateMathChallenge(); setStatus('Nouveau défi prêt.'); }
      else if (button.dataset.action === 'shuffle' && textInput?.value) {
        showResult(shuffleLetters(textInput.value), `${graphemes(textInput.value).length.toLocaleString('fr-FR')} caractères mélangés`);
        setStatus('Nouveau tirage ! Tu peux recommencer.');
      }
    });
    $('#word-length')?.addEventListener('change', generateWords);
  }

  if (kind === 'reverse') {
    $$('[data-reverse-example]').forEach((exampleButton) => {
      exampleButton.addEventListener('click', () => {
        const exampleMode = exampleButton.dataset.reverseMode;
        const modeButton = $$('.mode-button', bench).find((item) => item.dataset.mode === exampleMode);
        if (!modeButton || !textInput) return;
        mode = exampleMode;
        $$('.mode-button', bench).forEach((item) => {
          const selected = item === modeButton;
          item.classList.toggle('is-selected', selected);
          item.setAttribute('aria-pressed', String(selected));
        });
        if (modeHelp) modeHelp.textContent = reverseModeHelp[mode] || '';
        textInput.value = exampleButton.dataset.reverseExample || '';
        runTool();
        setStatus('Exemple chargé dans le mode correspondant.');
        textInput.focus();
      });
    });
  }

  // Search stays local and indexes the eleven static tool pages.
  const search = $('#tool-search');
  const suggestions = $('#search-suggestions');
  const searchable = [
    { name: 'Compteur de mots', slug: 'compteur-mots', desc: 'Mots, phrases et temps de lecture' },
    { name: 'Trouveur de rimes', slug: 'trouveur-rimes', desc: 'Trouver des mots qui riment' },
    { name: 'Compteur de lettres', slug: 'compteur-lettres', desc: 'Caractères avec et sans espaces' },
    { name: 'Compteur de phrases', slug: 'compteur-phrases', desc: 'Phrases, moyenne et mots longs' },
    { name: 'Générateur de mots aléatoires', slug: 'generateur-mots-aleatoires', desc: 'Tirer dix mots français' },
    { name: 'Générateur d’anagrammes', slug: 'anagrammes', desc: 'Former des mots avec vos lettres' },
    { name: 'Inverseur de texte', slug: 'inverseur-texte', desc: 'Miroir ou lecture à l’envers' },
    { name: 'Convertisseur majuscules / minuscules', slug: 'convertisseur-majuscule-minuscule', desc: 'Changer la casse du texte' },
    { name: 'Mélangeur de lettres', slug: 'melangeur-lettres', desc: 'Mélanger les lettres au hasard' },
    { name: 'Défi de calcul mental', slug: 'defis-calcul', desc: 'Combiner quatre ou cinq chiffres pour atteindre une cible' },
    { name: 'Générateur de codes numériques', slug: 'generateur-codes-numeriques', desc: 'Créer des codes réglables avec chiffres exclus' }
  ];
  function updateSearch() {
    if (!search || !suggestions) return;
    const query = normalize(search.value.trim());
    suggestions.replaceChildren();
    if (!query) { suggestions.hidden = true; search.setAttribute('aria-expanded', 'false'); return; }
    const matches = searchable.filter((item) => normalize(`${item.name} ${item.desc} ${item.slug}`).includes(query)).slice(0, 6);
    if (!matches.length) {
      const empty = document.createElement('div'); empty.className = 'search-empty'; empty.textContent = 'Aucun outil trouvé. Essaie un autre mot.'; suggestions.appendChild(empty);
    } else matches.forEach((item) => {
      const link = document.createElement('a'); link.href = `/${item.slug}/`; link.innerHTML = `<strong>${item.name}</strong><small>${item.desc}</small>`; suggestions.appendChild(link);
    });
    suggestions.hidden = false;
    search.setAttribute('aria-expanded', 'true');
  }
  search?.addEventListener('input', updateSearch);
  search?.addEventListener('keydown', (event) => { if (event.key === 'Escape') { suggestions.hidden = true; search.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('click', (event) => { if (suggestions && !event.target.closest('.nav-search')) { suggestions.hidden = true; search?.setAttribute('aria-expanded', 'false'); } });

  // Daily challenge IDs make every shared round deterministic on every device.
  const challenge = $('[data-daily-challenge]');
  if (challenge) {
    const pool = Array.from(new Set(LEMMA_WORDS.filter((word) => graphemes(word).length >= 4 && graphemes(word).length <= 8)));
    const form = $('#challenge-form');
    const nextButton = $('#challenge-next');
    const revealButton = $('#challenge-reveal');
    const copyButton = $('#challenge-copy');
    const shareLink = $('#challenge-whatsapp');
    const facebookLink = $('#challenge-facebook');
    const telegramLink = $('#challenge-telegram');
    const xLink = $('#challenge-x');
    const feedback = $('#challenge-feedback');
    const roundLabel = $('#challenge-round');
    const cards = $$('.challenge-word', challenge);
    const inputs = cards.map((card) => $('.challenge-answer', card));
    const definitionButtons = cards.map((card) => $('.challenge-definition-button', card));
    const definitionResults = cards.map((card) => $('.challenge-definition-result', card));
    let targets = [];
    let challengeDate = new Date().toISOString().slice(0, 10);
    let roundIndex = 0n;
    const requestedRound = new URL(location.href).searchParams.get('defi')?.match(/^(\d{4}-\d{2}-\d{2})\.(0|[1-9]\d*)$/u);
    if (requestedRound && !Number.isNaN(Date.parse(`${requestedRound[1]}T00:00:00Z`)) && new Date(`${requestedRound[1]}T00:00:00Z`).toISOString().slice(0, 10) === requestedRound[1]) {
      challengeDate = requestedRound[1];
      roundIndex = BigInt(requestedRound[2]);
    }
    const sharedUrl = () => {
      const url = new URL(location.href);
      url.searchParams.set('defi', `${challengeDate}.${roundIndex}`);
      url.hash = 'daily-challenge';
      return url.toString();
    };
    const shareCaption = (scrambled) => `Défi Motoutil · ${challengeDate} · manche ${roundIndex + 1n}\nRemets ces trois mots dans l’ordre :\n${scrambled.join('\n')}\n\nÀ toi de jouer !`;
    const sharedText = (scrambled) => `${shareCaption(scrambled)}\n${sharedUrl()}`;
    function updateShareLinks(scrambled) {
      const url = sharedUrl();
      const caption = shareCaption(scrambled);
      if (shareLink) shareLink.href = `https://wa.me/?text=${encodeURIComponent(`${caption}\n${url}`)}`;
      if (facebookLink) facebookLink.href = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(caption)}`;
      if (telegramLink) telegramLink.href = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(caption)}`;
      if (xLink) xLink.href = `https://twitter.com/intent/tweet?text=${encodeURIComponent(caption)}&url=${encodeURIComponent(url)}`;
    }
    function resetDefinition(index) {
      const button = definitionButtons[index];
      const result = definitionResults[index];
      if (button) {
        button.disabled = false;
        button.textContent = 'Voir le sens';
        button.dataset.expanded = 'false';
        button.dataset.loaded = 'false';
        button.setAttribute('aria-expanded', 'false');
      }
      if (result) {
        result.replaceChildren();
        result.textContent = '';
        result.hidden = true;
      }
    }
    definitionButtons.forEach((button, index) => {
      button?.addEventListener('click', async () => {
        const word = targets[index];
        const result = definitionResults[index];
        if (!word || button.hidden || !result) return;
        if (button.dataset.expanded === 'true') {
          button.dataset.expanded = 'false';
          button.setAttribute('aria-expanded', 'false');
          button.textContent = 'Voir le sens';
          result.hidden = true;
          return;
        }
        button.dataset.expanded = 'true';
        button.setAttribute('aria-expanded', 'true');
        button.textContent = 'Masquer le sens';
        result.hidden = false;
        if (button.dataset.loaded === 'true') return;
        button.disabled = true;
        result.textContent = 'Recherche dans le Wiktionnaire…';
        try {
          const params = new URLSearchParams({ action: 'query', prop: 'extracts', explaintext: '1', exchars: '1600', titles: word, redirects: '1', format: 'json', origin: '*' });
          params.set('explaintext', '1');
          const response = await fetch(`https://fr.wiktionary.org/w/api.php?${params}`, { headers: { Accept: 'application/json' } });
          if (!response.ok) throw new Error('HTTP');
          const data = await response.json();
          const page = Object.values(data.query?.pages || {})[0];
          if (!page || page.missing !== undefined || !page.extract) {
            result.textContent = 'Aucune définition disponible pour ce mot.';
            button.dataset.loaded = 'true';
            return;
          }
          result.replaceChildren();
          const excerpt = document.createElement('p'); excerpt.textContent = page.extract;
          const link = document.createElement('a'); link.href = `https://fr.wiktionary.org/wiki/${encodeURIComponent(page.title.replace(/ /gu, '_'))}`;
          link.textContent = 'Voir l’entrée complète sur le Wiktionnaire'; link.rel = 'noopener noreferrer'; link.target = '_blank';
          result.append(excerpt, link);
          button.dataset.loaded = 'true';
        } catch (_) { result.textContent = 'La définition n’a pas pu être chargée. Vérifiez votre connexion ou ouvrez le Wiktionnaire.'; }
        finally { button.disabled = false; }
      });
    });
    function makeRound() {
      if (pool.length < 3) {
        feedback.textContent = 'La base de mots est indisponible. Vérifiez votre connexion, puis rechargez la page.';
        [nextButton, revealButton, copyButton, $('#challenge-check')].forEach((button) => { if (button) button.disabled = true; });
        return;
      }
      let seed = 2166136261;
      for (const character of `${challengeDate}:${roundIndex}`) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
      const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      targets = [];
      while (targets.length < 3) {
        const candidate = pool[Math.floor(random() * pool.length)];
        if (!targets.includes(candidate)) targets.push(candidate);
      }
      const scrambled = targets.map((target, index) => {
        const letters = graphemes(target);
        for (let i = letters.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [letters[i], letters[j]] = [letters[j], letters[i]]; }
        if (letters.join('') === target) letters.push(letters.shift());
        const lettersNode = $('.challenge-letters', cards[index]);
        if (lettersNode) lettersNode.textContent = letters.join(' · ');
        const answerNode = $('.challenge-answer-reveal', cards[index]);
        if (answerNode) { answerNode.textContent = ''; answerNode.hidden = true; }
        resetDefinition(index);
        if (definitionButtons[index]) definitionButtons[index].hidden = true;
        inputs[index].value = '';
        cards[index].classList.remove('is-correct');
        return letters.join('');
      });
      if (revealButton) {
        revealButton.disabled = false;
        revealButton.textContent = 'Révéler les réponses';
      }
      if (roundLabel) roundLabel.textContent = `Défi du ${new Date(`${challengeDate}T00:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })} · manche ${roundIndex + 1n}`;
      feedback.textContent = 'Trois mots à retrouver, sans chronomètre ni limite de manches.';
      challenge.classList.remove('is-complete');
      updateShareLinks(scrambled);
      const url = new URL(location.href);
      url.searchParams.set('defi', `${challengeDate}.${roundIndex}`);
      url.hash = 'daily-challenge';
      if (window.history?.replaceState) window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      const correct = inputs.map((input, index) => normalize(input.value.trim()) === normalize(targets[index] || ''));
      const found = correct.filter(Boolean).length;
      cards.forEach((card, index) => {
        card.classList.toggle('is-correct', correct[index]);
        resetDefinition(index);
        if (definitionButtons[index]) definitionButtons[index].hidden = !correct[index];
      });
      if (found === cards.length) {
        feedback.textContent = 'Bravo, les trois mots sont trouvés ! Tu peux rejouer tout de suite avec « Suivant ». ';
        challenge.classList.add('is-complete');
      } else if (!inputs.some((input) => input.value.trim())) {
        feedback.textContent = 'Saisis tes réponses dans les trois cases, puis vérifie-les.';
      } else {
        feedback.textContent = `${found} mot${found === 1 ? '' : 's'} sur 3 trouvé${found === 1 ? '' : 's'} ; il en reste ${3 - found}. Tu peux réessayer autant que tu veux.`;
      }
    });
    revealButton?.addEventListener('click', () => {
      if (!targets.length) return;
      cards.forEach((card, index) => {
        const answerNode = $('.challenge-answer-reveal', card);
        if (answerNode) {
          answerNode.textContent = `Réponse : ${targets[index]}`;
          answerNode.hidden = false;
        }
        resetDefinition(index);
        if (definitionButtons[index]) definitionButtons[index].hidden = false;
      });
      revealButton.disabled = true;
      revealButton.textContent = 'Réponses révélées';
      feedback.textContent = 'Les réponses de cette manche sont affichées sous les cases. Appuie sur « Suivant » pour rejouer.';
    });
    nextButton?.addEventListener('click', () => {
      roundIndex += 1n;
      makeRound();
      inputs[0]?.focus();
    });
    copyButton?.addEventListener('click', async () => {
      const scrambled = cards.map((card) => $('.challenge-letters', card)?.textContent || '');
      feedback.textContent = await copyText(sharedText(scrambled)) ? 'Défi copié avec son lien : tu peux le coller dans WhatsApp ou ailleurs.' : 'La copie est indisponible dans ce navigateur.';
    });
    makeRound();
  }

  // Contact uses the visitor's own email app only after the visitor validates the prepared message.
  const contactForm = $('#contact-form');
  contactForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const recipient = contactForm.dataset.contactEmail || 'A_COMPLETER';
    const contactStatus = $('#contact-status');
    if (!recipient || recipient === 'A_COMPLETER' || !recipient.includes('@')) {
      contactStatus.textContent = 'L’adresse de réception reste à compléter par le propriétaire. Aucun message n’a été envoyé.';
      return;
    }
    const name = $('#contact-name').value.trim();
    const reply = $('#contact-reply').value.trim();
    const message = $('#contact-message').value.trim();
    const subject = encodeURIComponent(`Message Motoutil de ${name}`);
    const body = encodeURIComponent(`${message}\n\nRéponse à : ${reply}`);
    window.location.href = `mailto:${encodeURIComponent(recipient)}?subject=${subject}&body=${body}`;
    contactStatus.textContent = 'Votre application de courrier va préparer le message. Motoutil ne reçoit pas le formulaire.';
  });

  // Défi de la semaine : tirage déterministe, validation lexicale, classement local.
  initWeeklyChallenge();

  function initWeeklyChallenge() {
    const board = $('#weekly-board');
    if (!board) return;
    const lettersNode = $('#weekly-letters');
    const titleNode = $('#weekly-title');
    const form = $('#weekly-form');
    const input = $('#weekly-input');
    const feedback = $('#weekly-feedback');
    const foundList = $('#weekly-found');
    const countNode = $('#weekly-count');
    const scoreNode = $('#weekly-score');
    const maxNode = $('#weekly-max');
    const pseudoInput = $('#weekly-pseudo');
    const saveButton = $('#weekly-save');
    const saveStatus = $('#weekly-save-status');
    const boardList = $('#weekly-board-list');

    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1);
    const weekNo = Math.ceil((((now - start) / 86400000) + start.getDay() + 1) / 7);
    const weekKey = `${now.getFullYear()}-W${weekNo}`;
    const seedBase = now.getFullYear() * 100 + weekNo;
    let seedState = seedBase >>> 0;
    const random = () => { seedState = (Math.imul(seedState, 1664525) + 1013904223) >>> 0; return seedState / 4294967296; };

    const vowelWeights = { e: 4, a: 3, i: 3, o: 2, u: 2, y: 0.5 };
    const consonantWeights = { r: 3, s: 3, n: 3, t: 3, l: 3, d: 2.5, c: 2, m: 2, p: 2, g: 1.5, b: 1.5, f: 1, v: 1, h: 0.8, j: 0.6, q: 0.4, x: 0.4, z: 0.3, k: 0.2, w: 0.5 };
    const pickWeighted = (weights) => {
      let total = 0;
      for (const letter in weights) total += weights[letter];
      let roll = random() * total;
      for (const letter in weights) { roll -= weights[letter]; if (roll <= 0) return letter; }
      return 'e';
    };
    const vowelCount = 2 + (random() < 0.5 ? 1 : 0);
    const draw = [];
    for (let i = 0; i < vowelCount; i += 1) draw.push(pickWeighted(vowelWeights));
    while (draw.length < 7) draw.push(pickWeighted(consonantWeights));
    for (let i = draw.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [draw[i], draw[j]] = [draw[j], draw[i]]; }

    lettersNode.innerHTML = draw.map((letter) => `<span>${letter}</span>`).join('');
    titleNode.textContent = `Semaine ${weekNo} · ${now.getFullYear()}`;

    const drawCounts = new Map();
    draw.forEach((letter) => drawCounts.set(letter, (drawCounts.get(letter) || 0) + 1));
    const fits = (word) => {
      const counts = new Map(drawCounts);
      for (const character of normalize(word).match(/\p{L}/gu) || []) {
        const remaining = counts.get(character) || 0;
        if (!remaining) return false;
        counts.set(character, remaining - 1);
      }
      return true;
    };
    const dictionary = spellDictionary();
    const possible = WORDS.filter((word) => { const fold = normalize(word); return fold.length >= 3 && fold.length <= 7 && fits(fold) && dictionary.has(fold); });
    const maxScore = possible.reduce((total, word) => total + normalize(word).length, 0);
    maxNode.textContent = `${possible.length.toLocaleString('fr-FR')} mot${possible.length === 1 ? '' : 's'} possible${possible.length === 1 ? '' : 's'} · score maximum ${maxScore.toLocaleString('fr-FR')} pts`;

    const found = new Map();
    let score = 0;

    const escHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
    const storageKey = 'motoutil-weekly-scores';
    const loadScores = () => { try { return JSON.parse(localStorage.getItem(storageKey)) || []; } catch (_) { return []; } };
    const saveScores = (entries) => { try { localStorage.setItem(storageKey, JSON.stringify(entries)); } catch (_) {} };

    function renderScores() {
      const entries = loadScores().filter((entry) => entry.week === weekKey).sort((a, b) => b.score - a.score).slice(0, 10);
      boardList.innerHTML = entries.length
        ? entries.map((entry) => `<li><strong>${escHtml(entry.pseudo)}</strong> <span class="weekly-board-score">${entry.score.toLocaleString('fr-FR')} pts</span></li>`).join('')
        : '<li class="weekly-board-empty">Aucun score enregistré cette semaine sur cet appareil. Sois le premier !</li>';
    }

    function renderFound() {
      foundList.innerHTML = Array.from(found.entries()).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([word, points]) => `<li>${escHtml(word)} <small>+${points}</small></li>`).join('');
      countNode.textContent = found.size.toLocaleString('fr-FR');
      scoreNode.textContent = score.toLocaleString('fr-FR');
    }

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = input.value.trim().toLocaleLowerCase('fr-FR');
      const fold = normalize(raw).replace(/[^\p{L}]/gu, '');
      const safe = escHtml(raw);
      feedback.classList.remove('is-won', 'is-error');
      if (fold.length < 3) {
        feedback.textContent = 'Trois lettres minimum pour valider un mot.';
        feedback.classList.add('is-error');
      } else if (found.has(fold)) {
        feedback.textContent = `« ${safe} » est déjà dans ta liste. Cherche un autre mot !`;
      } else if (!fits(fold)) {
        feedback.textContent = `« ${safe} » utilise une lettre absente du tirage, ou plus de fois qu’elle n’y figure.`;
        feedback.classList.add('is-error');
      } else if (!dictionary.has(fold)) {
        feedback.textContent = `« ${safe} » n’existe pas dans la base lexicale française intégrée.`;
        feedback.classList.add('is-error');
      } else {
        const points = fold.length;
        found.set(fold, points);
        score += points;
        feedback.textContent = `« ${safe} » accepté : +${points} point${points === 1 ? '' : 's'} !`;
        feedback.classList.add('is-won');
        renderFound();
      }
      input.value = '';
      input.focus();
    });

    saveButton.addEventListener('click', () => {
      if (score <= 0) { saveStatus.textContent = 'Valide au moins un mot avant d’enregistrer un score.'; return; }
      const pseudo = (pseudoInput.value.trim() || 'Anonyme').slice(0, 24);
      const entries = loadScores().filter((entry) => !(entry.week === weekKey && entry.pseudo === pseudo));
      entries.push({ week: weekKey, pseudo, score, words: found.size, savedAt: new Date().toISOString() });
      saveScores(entries);
      saveStatus.textContent = `Score de ${pseudo} enregistré pour la semaine ${weekNo}.`;
      renderScores();
    });

    renderFound();
    renderScores();
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
}
