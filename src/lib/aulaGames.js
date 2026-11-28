// Juegos Didácticos Adaptativos (Fase 1)
// La IA solo genera DATOS (JSON) que rellenan plantillas controladas por la app.
// Nunca se ejecuta HTML/JS generado por la IA.

export const GAME_TYPES = {
  memory: { label: 'Memoria de Parejas', icon: 'style', skill: 'Atención y memoria de trabajo' },
  crossword: { label: 'Crucigrama', icon: 'grid_on', skill: 'Vocabulario y memoria semántica' },
  order: { label: 'Ordenar los Pasos', icon: 'format_list_numbered', skill: 'Funciones ejecutivas y secuenciación' },
  fill: { label: 'Completar la Frase', icon: 'edit_note', skill: 'Comprensión lectora y vocabulario' }
};

const clean = (value, max = 160) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

const CROSSWORD_STOPWORDS = new Set([
  'PARA', 'COMO', 'SOBRE', 'ENTRE', 'DESDE', 'DONDE', 'CUANDO', 'TODOS', 'TODAS',
  'ESTOS', 'ESTAS', 'TIENE', 'PUEDE', 'HACER', 'OTROS', 'OTRAS', 'PERO', 'SINO',
  'ESTO', 'ESTA', 'AQUI', 'CADA', 'MUCHO', 'MUCHA', 'POCO', 'POCA', 'ALGUN',
  'ALGUNA', 'ANTES', 'DESPUES', 'LUEGO', 'PORQUE', 'AUNQUE', 'MIENTRAS', 'SEGUN',
  'HACIA', 'HASTA', 'MISMO', 'MISMA', 'OTRO', 'OTRA', 'TODO', 'TODA', 'SOLO'
]);

/** Normaliza una letra o palabra para el crucigrama (A-Z y Ñ, sin tildes). */
export function normalizeCrosswordChar(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/ñ/gi, '__ENIE__')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/__ENIE__/g, 'Ñ')
    .toUpperCase()
    .replace(/[^A-ZÑ]/g, '');
}

function normalizeCrosswordAnswer(raw) {
  const cleaned = clean(raw, 40);
  if (!cleaned) return '';
  const tokens = cleaned
    .split(/\s+/)
    .map((t) => normalizeCrosswordChar(t))
    .filter((t) => t.length >= 3);
  if (tokens.length === 1 && tokens[0].length <= 12) return tokens[0];
  if (tokens.length > 1) {
    const valid = tokens.filter((t) => t.length >= 3 && t.length <= 12 && !CROSSWORD_STOPWORDS.has(t));
    if (valid.length > 0) {
      return valid.sort((a, b) => b.length - a.length)[0];
    }
    const joined = tokens.join('');
    if (joined.length >= 3 && joined.length <= 12) return joined;
  }
  const single = normalizeCrosswordChar(cleaned);
  return single.length >= 3 && single.length <= 12 ? single : '';
}

function canPlaceWord(word, row, col, dir, grid, cellDirs) {
  const dr = dir === 'down' ? 1 : 0;
  const dc = dir === 'across' ? 1 : 0;

  // No debe tocar otra letra justo antes del inicio ni justo después del final
  if (grid.has(`${row - dr},${col - dc}`)) return -1;
  if (grid.has(`${row + dr * word.length},${col + dc * word.length}`)) return -1;

  let intersections = 0;

  for (let i = 0; i < word.length; i += 1) {
    const r = row + dr * i;
    const c = col + dc * i;
    const key = `${r},${c}`;
    const existing = grid.get(key);

    if (existing) {
      if (existing !== word[i]) return -1;
      if (cellDirs.get(key)?.has(dir)) return -1;
      intersections += 1;
    } else {
      // Evitar letras pegadas en paralelo sin cruce real
      const sideA = `${r - dc},${c - dr}`;
      const sideB = `${r + dc},${c + dr}`;
      if (grid.has(sideA) || grid.has(sideB)) return -1;
    }
  }

  return intersections;
}

function placeWordOnGrid(word, row, col, dir, grid, cellDirs) {
  const dr = dir === 'down' ? 1 : 0;
  const dc = dir === 'across' ? 1 : 0;
  for (let i = 0; i < word.length; i += 1) {
    const r = row + dr * i;
    const c = col + dc * i;
    const key = `${r},${c}`;
    grid.set(key, word[i]);
    if (!cellDirs.has(key)) cellDirs.set(key, new Set());
    cellDirs.get(key).add(dir);
  }
}

/**
 * Construye una cuadrícula de crucigrama válida y compacta a partir de pares { answer, clue }.
 */
export function buildCrosswordLayout(entries) {
  const valid = (Array.isArray(entries) ? entries : [])
    .map((e) => ({
      answer: normalizeCrosswordAnswer(e?.answer),
      clue: clean(e?.clue, 150)
    }))
    .filter((e) => e.answer && e.clue);

  // Eliminar respuestas repetidas conservando la primera pista
  const unique = [];
  const seen = new Set();
  for (const item of valid) {
    if (!seen.has(item.answer)) {
      seen.add(item.answer);
      unique.push(item);
    }
  }

  if (unique.length < 2) return null;

  const sorted = [...unique].sort((a, b) => b.answer.length - a.answer.length);
  const grid = new Map();
  const cellDirs = new Map();
  const placed = [];

  // Primera palabra en horizontal
  const first = sorted[0];
  placeWordOnGrid(first.answer, 0, 0, 'across', grid, cellDirs);
  placed.push({ ...first, row: 0, col: 0, dir: 'across' });

  const getBounds = () => {
    let minR = Infinity;
    let maxR = -Infinity;
    let minC = Infinity;
    let maxC = -Infinity;
    for (const key of grid.keys()) {
      const [r, c] = key.split(',').map(Number);
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (c < minC) minC = c;
      if (c > maxC) maxC = c;
    }
    return { minR, maxR, minC, maxC };
  };

  for (let idx = 1; idx < sorted.length; idx += 1) {
    const candidate = sorted[idx];
    const word = candidate.answer;
    let best = null;

    for (const existing of placed) {
      const dir = existing.dir === 'across' ? 'down' : 'across';
      for (let i = 0; i < word.length; i += 1) {
        for (let j = 0; j < existing.answer.length; j += 1) {
          if (word[i] !== existing.answer[j]) continue;
          const row = dir === 'down' ? existing.row - i : existing.row + j;
          const col = dir === 'down' ? existing.col + j : existing.col - i;
          const intersections = canPlaceWord(word, row, col, dir, grid, cellDirs);
          if (intersections <= 0) continue;

          const bounds = getBounds();
          const endR = dir === 'down' ? row + word.length - 1 : row;
          const endC = dir === 'across' ? col + word.length - 1 : col;
          const spanR = Math.max(bounds.maxR, endR) - Math.min(bounds.minR, row) + 1;
          const spanC = Math.max(bounds.maxC, endC) - Math.min(bounds.minC, col) + 1;
          const area = spanR * spanC;
          const score = intersections * 100 - area;

          if (!best || score > best.score) {
            best = { row, col, dir, score };
          }
        }
      }
    }

    if (best) {
      placeWordOnGrid(word, best.row, best.col, best.dir, grid, cellDirs);
      placed.push({ ...candidate, row: best.row, col: best.col, dir: best.dir });
    } else {
      // Respaldo separado si ninguna letra coincide: nunca se pierde la palabra
      const bounds = getBounds();
      const row = bounds.maxR + 2;
      const col = bounds.minC;
      placeWordOnGrid(word, row, col, 'across', grid, cellDirs);
      placed.push({ ...candidate, row, col, dir: 'across' });
    }
  }

  const bounds = getBounds();
  const shifted = placed.map((w) => ({
    ...w,
    row: w.row - bounds.minR,
    col: w.col - bounds.minC
  }));

  // Numeración estándar de crucigrama (de arriba a abajo, de izquierda a derecha)
  const startPositions = [];
  const startKeys = new Set();
  for (const w of shifted) {
    const key = `${w.row},${w.col}`;
    if (!startKeys.has(key)) {
      startKeys.add(key);
      startPositions.push({ row: w.row, col: w.col, key });
    }
  }
  startPositions.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
  const numberByStart = new Map(startPositions.map((p, i) => [p.key, i + 1]));

  const words = shifted
    .map((w) => {
      const number = numberByStart.get(`${w.row},${w.col}`);
      return {
        id: `${number}-${w.dir}`,
        number,
        dir: w.dir,
        row: w.row,
        col: w.col,
        answer: w.answer,
        clue: w.clue
      };
    })
    .sort((a, b) => (a.number !== b.number ? a.number - b.number : a.dir.localeCompare(b.dir)));

  return {
    rows: bounds.maxR - bounds.minR + 1,
    cols: bounds.maxC - bounds.minC + 1,
    words
  };
}

export function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function normalizeMemory(g) {
  const pairs = (Array.isArray(g.pairs) ? g.pairs : [])
    .map((p) => ({ term: clean(p?.term, 70), match: clean(p?.match, 110) }))
    .filter((p) => p.term && p.match)
    .slice(0, 6);
  return pairs.length >= 3 ? { pairs } : null;
}

function normalizeCrossword(g) {
  const rawEntries = Array.isArray(g.entries)
    ? g.entries
    : Array.isArray(g.words)
      ? g.words
      : [];
  const entries = rawEntries
    .map((e) => ({
      answer: normalizeCrosswordAnswer(e?.answer || e?.word || e?.term),
      clue: clean(e?.clue || e?.hint || e?.definition, 150)
    }))
    .filter((e) => e.answer && e.clue)
    .slice(0, 6);

  const layout = buildCrosswordLayout(entries);
  if (!layout || layout.words.length < 3) return null;
  return {
    entries: layout.words.map(({ answer, clue }) => ({ answer, clue })),
    layout
  };
}

function normalizeOrder(g) {
  const steps = (Array.isArray(g.steps) ? g.steps : [])
    .map((s) => clean(s, 130))
    .filter(Boolean)
    .slice(0, 6);
  return steps.length >= 3 ? { steps } : null;
}

function normalizeFill(g) {
  const sentences = (Array.isArray(g.sentences) ? g.sentences : [])
    .map((s) => {
      const text = clean(s?.text, 220);
      const answer = clean(s?.answer, 50);
      const options = (Array.isArray(s?.options) ? s.options : [])
        .map((o) => clean(o, 50))
        .filter(Boolean)
        .slice(0, 4);
      if (!text.includes('___') || !answer) return null;
      const finalOptions = options.includes(answer) ? options : [answer, ...options].slice(0, 4);
      return finalOptions.length >= 2 ? { text, answer, options: finalOptions } : null;
    })
    .filter(Boolean)
    .slice(0, 5);
  return sentences.length >= 2 ? { sentences } : null;
}

const NORMALIZERS = {
  memory: normalizeMemory,
  crossword: normalizeCrossword,
  order: normalizeOrder,
  fill: normalizeFill
};

/** Valida y sanea los juegos generados por Gemini. Descarta los que no cumplan la plantilla. */
export function normalizeGames(rawGames) {
  if (!Array.isArray(rawGames)) return [];
  return rawGames
    .map((g, idx) => {
      const type = g?.type;
      if (!NORMALIZERS[type]) return null;
      const data = NORMALIZERS[type](g);
      if (!data) return null;
      return {
        id: `game-${idx + 1}-${type}`,
        type,
        title: clean(g.title, 80) || GAME_TYPES[type].label,
        instructions: clean(g.instructions, 200) || 'Lee con calma y resuelve a tu ritmo.',
        ...data
      };
    })
    .filter(Boolean)
    .slice(0, 4);
}

const firstClause = (text, max = 90) => {
  const t = clean(text, 400).replace(/^\d+\.\s*/, '');
  const cut = t.split(/[.:;!?]/)[0] || t;
  return cut.slice(0, max).trim();
};

/**
 * Deriva juegos coherentes a partir del contenido ya generado del paquete
 * (diapositivas, video-guía y examen). Sirve como respaldo local y para paquetes antiguos.
 */
export function deriveGamesFromPackage(pkg) {
  const slides = Array.isArray(pkg?.slides) ? pkg.slides : [];
  const scenes = Array.isArray(pkg?.videoGuide?.scenes) ? pkg.videoGuide.scenes : [];
  const questions = Array.isArray(pkg?.quizQuestions) ? pkg.quizQuestions : [];
  const games = [];

  const pairs = slides
    .filter((s) => s?.badge && s?.keyTakeaway)
    .map((s) => ({ term: clean(s.badge, 60), match: firstClause(s.keyTakeaway, 100) }))
    .filter((p, i, arr) => p.term && p.match && arr.findIndex((x) => x.term === p.term) === i)
    .slice(0, 5);
  if (pairs.length >= 3) {
    games.push({
      type: 'memory',
      title: 'Memoria de las Llaves del Tema',
      instructions: 'Voltea dos tarjetas y une cada idea con su llave para recordar. ¡Sin prisa!',
      pairs
    });
  }

  const steps = scenes.map((sc) => clean(sc?.scaffoldingStep, 120)).filter(Boolean);
  if (steps.length >= 3) {
    games.push({
      type: 'order',
      title: 'Ordena el Procedimiento',
      instructions: 'Organiza los pasos en el orden correcto usando las flechas. Luego pulsa Comprobar.',
      steps
    });
  }

  // Juego 3: Crucigrama derivado de conceptos clave del paquete
  const crosswordEntries = [];
  const usedAnswers = new Set();
  const pushEntry = (rawAnswer, rawClue) => {
    const answer = normalizeCrosswordAnswer(rawAnswer);
    const clue = clean(rawClue, 150);
    if (!answer || !clue || usedAnswers.has(answer) || CROSSWORD_STOPWORDS.has(answer)) return;
    usedAnswers.add(answer);
    crosswordEntries.push({ answer, clue });
  };

  for (const s of slides) {
    const takeaway = clean(s?.keyTakeaway, 180);
    const title = clean(s?.title, 100);
    const badge = clean(s?.badge, 60);
    if (badge && takeaway) {
      pushEntry(badge, firstClause(takeaway, 120));
    }
    if (takeaway) {
      const words = takeaway
        .split(/\s+/)
        .map((w) => ({ raw: w, norm: normalizeCrosswordChar(w) }))
        .filter((w) => w.norm.length >= 5 && w.norm.length <= 11 && !CROSSWORD_STOPWORDS.has(w.norm));
      if (words.length > 0) {
        const chosen = words[0];
        const masked = takeaway.replace(chosen.raw, '___');
        pushEntry(chosen.norm, masked !== takeaway ? masked : title || takeaway);
      }
    }
    if (crosswordEntries.length >= 5) break;
  }

  if (crosswordEntries.length < 5) {
    for (const q of questions) {
      const correctOpt = clean(q?.options?.[q?.correctIndex], 100);
      const questionText = clean(q?.question, 140);
      if (correctOpt && questionText) {
        pushEntry(correctOpt, questionText);
      }
      if (crosswordEntries.length >= 5) break;
    }
  }

  if (crosswordEntries.length >= 3) {
    games.push({
      type: 'crossword',
      title: 'Crucigrama del Tema',
      instructions: 'Lee cada pista y completa las palabras clave del tema en el crucigrama.',
      entries: crosswordEntries.slice(0, 5)
    });
  }

  const fillCandidates = slides
    .map((s) => clean(s?.keyTakeaway, 200))
    .map((text) => {
      const words = text.split(' ').filter((w) => w.replace(/[^\p{L}]/gu, '').length >= 6);
      if (!words.length) return null;
      const target = words[Math.floor(words.length / 2)];
      const answer = target.replace(/[^\p{L}\p{N}]/gu, '');
      return answer ? { text: text.replace(target, target.replace(answer, '___')), answer } : null;
    })
    .filter(Boolean)
    .slice(0, 4);
  if (fillCandidates.length >= 2) {
    const answerPool = fillCandidates.map((c) => c.answer);
    games.push({
      type: 'fill',
      title: 'Completa las Llaves del Examen',
      instructions: 'Elige la palabra que completa cada frase clave del tema.',
      sentences: fillCandidates.map((c) => ({
        text: c.text,
        answer: c.answer,
        options: shuffleArray([c.answer, ...answerPool.filter((a) => a !== c.answer).slice(0, 2)])
      }))
    });
  }

  return normalizeGames(games);
}

/** Devuelve los juegos del paquete (generados por IA) o derivados de su contenido. */
export function getPackageGames(pkg) {
  const fromAi = normalizeGames(pkg?.games);
  if (fromAi.length === 0) return deriveGamesFromPackage(pkg);
  // Compatibilidad con paquetes antiguos que tenían 'classify' en lugar de 'crossword'
  const hasCrossword = fromAi.some((g) => g.type === 'crossword');
  if (!hasCrossword && fromAi.length < 4) {
    const derived = deriveGamesFromPackage(pkg);
    const derivedCrossword = derived.find((g) => g.type === 'crossword');
    if (derivedCrossword) {
      const merged = [...fromAi];
      const insertAt = Math.min(2, merged.length);
      merged.splice(insertAt, 0, derivedCrossword);
      return merged.slice(0, 4).map((g, idx) => ({ ...g, id: `game-${idx + 1}-${g.type}` }));
    }
  }
  return fromAi;
}

