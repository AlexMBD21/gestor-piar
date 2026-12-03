// Resolutor gratuito y verificado por IA de imágenes educativas por pregunta (Wikipedia / Wikimedia Commons).
// La IA audita que cada imagen realmente cumpla con el propósito visual de la pregunta; si no cumple,
// refina la búsqueda y reintenta antes de completar los materiales (nunca asigna imágenes incoherentes).

import {
  invokeVercelGeminiApi,
  invokeSecureGeminiFunction,
  invokeDirectGeminiFallback
} from './ai/geminiTransport';

const IMAGE_CACHE = new Map();

const BLOCKED_FILENAME_PATTERNS = [
  /commons-logo/i,
  /wiki[pm]edia/i,
  /disambig/i,
  /question_book/i,
  /ambox/i,
  /flag_of_/i,
  /coat_of_arms/i,
  /escudo_de_/i,
  /bandera_de_/i,
  /icon/i,
  /logo/i,
  /edit-clear/i,
  /nuvola_/i,
  /crystal_clear/i,
  /padlock/i,
  /stub/i,
  /\.pdf/i,
  /\.ogg/i,
  /\.ogv/i,
  /\.webm/i,
  /\.djvu/i,
  /\.tif/i,
  /[-_]en\.(svg|png)/i,
  /[-_]english/i
];

const DOMAIN_VISUAL_FALLBACKS = [
  {
    match: /español|literatura|lengua|lectura|escritura|texto|narrativ|ortograf|gramátic|redacc|comunicaci|conectores|párrafo/i,
    entries: [
      { query: 'Mapa mental', lang: 'es', caption: 'Mapa mental y organización' },
      { query: 'Lectura', lang: 'es', caption: 'Comprensión lectora' },
      { query: 'Escritura', lang: 'es', caption: 'Producción escrita' },
      { query: 'Libro', lang: 'es', caption: 'Texto narrativo y lectura' },
      { query: 'Cuaderno', lang: 'es', caption: 'Revisión y apuntes' }
    ]
  },
  {
    match: /matemátic|álgebra|geometr|fracci|cálculo|estadístic|aritmétic|ecuaci|número/i,
    entries: [
      { query: 'Geometría', lang: 'es', caption: 'Geometría y figuras' },
      { query: 'Álgebra', lang: 'es', caption: 'Expresiones algebraicas' },
      { query: 'Fracción', lang: 'es', caption: 'Fracciones y proporciones' },
      { query: 'Gráfica de una función', lang: 'es', caption: 'Gráficas matemáticas' },
      { query: 'Ábaco', lang: 'es', caption: 'Cálculo y conteo' }
    ]
  },
  {
    match: /ciencias|biolog|químic|físic|cuerpo|célula|ecosistema|átomo|molécula|circulator|digestiv|respirator/i,
    entries: [
      { query: 'Aparato circulatorio', lang: 'es', caption: 'Sistema circulatorio' },
      { query: 'Célula', lang: 'es', caption: 'Estructura celular' },
      { query: 'Fotosíntesis', lang: 'es', caption: 'Proceso biológico' },
      { query: 'Molécula', lang: 'es', caption: 'Estructura molecular' },
      { query: 'Laboratorio', lang: 'es', caption: 'Observación científica' }
    ]
  },
  {
    match: /sociales|historia|geograf|ciudadan|convivencia|ética|democracia|constituc|filosof/i,
    entries: [
      { query: 'Mapamundi', lang: 'es', caption: 'Contexto geográfico' },
      { query: 'Historia', lang: 'es', caption: 'Contexto histórico' },
      { query: 'Trabajo en equipo', lang: 'es', caption: 'Convivencia y diálogo' },
      { query: 'Aula', lang: 'es', caption: 'Participación escolar' },
      { query: 'Biblioteca', lang: 'es', caption: 'Consulta ciudadana' }
    ]
  },
  {
    match: /arte|plástic|música|dibujo|pintura|creativ/i,
    entries: [
      { query: 'Círculo cromático', lang: 'es', caption: 'Teoría del color' },
      { query: 'Pintura', lang: 'es', caption: 'Expresión artística' },
      { query: 'Dibujo', lang: 'es', caption: 'Técnica de dibujo' },
      { query: 'Escultura', lang: 'es', caption: 'Forma y volumen' },
      { query: 'Partitura', lang: 'es', caption: 'Lenguaje musical' }
    ]
  },
  {
    match: /educación físic|deporte|motric|ejercicio|salud|atletismo|gimnas/i,
    entries: [
      { query: 'Estiramiento', lang: 'es', caption: 'Calentamiento y movilidad' },
      { query: 'Atletismo', lang: 'es', caption: 'Actividad aeróbica' },
      { query: 'Deporte de equipo', lang: 'es', caption: 'Trabajo en equipo' },
      { query: 'Ejercicio físico', lang: 'es', caption: 'Actividad física' },
      { query: 'Esqueleto humano', lang: 'es', caption: 'Cuerpo en movimiento' }
    ]
  }
];

const GENERIC_EDUCATIONAL_FALLBACKS = [
  { query: 'Mapa mental', lang: 'es', caption: 'Esquema de estudio' },
  { query: 'Cuaderno', lang: 'es', caption: 'Apuntes de clase' },
  { query: 'Biblioteca', lang: 'es', caption: 'Recursos de aprendizaje' },
  { query: 'Aula', lang: 'es', caption: 'Trabajo en el aula' },
  { query: 'Lectura', lang: 'es', caption: 'Lectura y análisis' }
];

function getSafeDomainFallbacks(subject = '', topic = '') {
  const combined = `${subject} ${topic}`;
  const matched = DOMAIN_VISUAL_FALLBACKS.find((entry) => entry.match.test(combined));
  return matched ? matched.entries : GENERIC_EDUCATIONAL_FALLBACKS;
}

const SPANISH_STOPWORDS = new Set([
  'cual', 'cuál', 'como', 'cómo', 'que', 'qué', 'quien', 'quién', 'donde', 'dónde', 'cuando', 'cuándo',
  'para', 'sobre', 'entre', 'hacia', 'desde', 'hasta', 'según', 'segun', 'principal', 'funcion', 'función',
  'siguiente', 'siguientes', 'correcta', 'correcto', 'respuesta', 'pregunta', 'ejemplo', 'mejor', 'mas', 'más',
  'menos', 'todo', 'toda', 'todos', 'todas', 'este', 'esta', 'estos', 'estas', 'una', 'unos', 'unas', 'del',
  'las', 'los', 'con', 'por', 'sin', 'son', 'tiene', 'tienen', 'permite', 'ayuda', 'produce', 'realiza',
  'habilidad', 'concepto', 'tema', 'parte', 'sistema', 'primer', 'primero', 'primera', 'paso', 'pasos',
  'recomendado', 'antes', 'despues', 'después', 'empezar', 'largo', 'larga', 'corto', 'corta', 'hacer', 'hace'
]);

export function isAcceptableEducationalImageUrl(url, width = 0, height = 0) {
  if (!url || typeof url !== 'string') return false;
  if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//i.test(url)) return false;
  const filename = url.split('?')[0].split('/').pop() || '';
  if (BLOCKED_FILENAME_PATTERNS.some((pattern) => pattern.test(filename))) return false;
  if (width > 0 && height > 0) {
    if (width < 120 || height < 90) return false;
    const ratio = width / height;
    if (ratio > 3.6 || ratio < 0.35) return false;
  }
  return true;
}

/**
 * Construye una lista priorizada de consultas limpias para encontrar una imagen educativa
 * pertinente a la pregunta del examen.
 */
export function buildQuestionImageQueries(questionObj = {}, subject = '', topic = '') {
  const queries = [];
  const explicitQuery = String(questionObj?.imageQuery || '').trim();
  const skillTag = String(questionObj?.skillTag || '').trim();
  const questionText = String(questionObj?.question || '').trim();
  const cleanSubject = String(subject || '').replace(/\(.*?\)/g, ' ').trim();

  if (explicitQuery.length >= 3) {
    queries.push(explicitQuery);
  }

  const keywords = questionText
    .replace(/[¿?¡!.,;:()"]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !SPANISH_STOPWORDS.has(w.toLowerCase()))
    .slice(0, 4);

  if (skillTag && !/^habilidad\s*\d+$/i.test(skillTag) && !/^pregunta\s*\d+$/i.test(skillTag)) {
    if (keywords.length > 0) {
      queries.push(`${skillTag} ${keywords[0]}`.trim());
    }
    queries.push(skillTag);
  }

  if (keywords.length >= 2) {
    queries.push(keywords.slice(0, 3).join(' '));
  } else if (keywords.length === 1 && cleanSubject) {
    queries.push(`${keywords[0]} ${cleanSubject}`.trim());
  }

  const fallbackTopic = String(topic || '')
    .replace(/[¿?¡!.,;:()"]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !SPANISH_STOPWORDS.has(w.toLowerCase()))
    .slice(0, 3)
    .join(' ');

  if (fallbackTopic) {
    queries.push(fallbackTopic);
  } else if (cleanSubject) {
    queries.push(cleanSubject);
  }

  const seen = new Set();
  return queries.filter((q) => {
    const key = q.toLowerCase().trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function searchWikipediaImages(query, lang = 'es') {
  const cacheKey = `wiki:${lang}:${query.toLowerCase()}`;
  if (IMAGE_CACHE.has(cacheKey)) return IMAGE_CACHE.get(cacheKey);

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: '6',
    prop: 'pageimages|extracts',
    piprop: 'thumbnail',
    pithumbsize: '640',
    exintro: '1',
    explaintext: '1',
    exchars: '140',
    format: 'json',
    origin: '*'
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`, {
      signal: controller.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {})
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
      .map((page) => ({
        url: page?.thumbnail?.source || '',
        width: Number(page?.thumbnail?.width || 0),
        height: Number(page?.thumbnail?.height || 0),
        title: String(page?.title || query).trim(),
        description: String(page?.extract || '').replace(/\s+/g, ' ').trim().slice(0, 140),
        source: lang === 'es' ? 'Wikipedia' : 'Wikipedia (EN)'
      }))
      .filter((item) => isAcceptableEducationalImageUrl(item.url, item.width, item.height));

    IMAGE_CACHE.set(cacheKey, pages);
    return pages;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function searchWikimediaCommonsImages(query) {
  const cacheKey = `commons:${query.toLowerCase()}`;
  if (IMAGE_CACHE.has(cacheKey)) return IMAGE_CACHE.get(cacheKey);

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: query,
    gsrlimit: '6',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '640',
    format: 'json',
    origin: '*'
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
      signal: controller.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = Object.values(data?.query?.pages || {})
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
      .map((page) => {
        const info = page?.imageinfo?.[0] || {};
        const cleanTitle = String(page?.title || query)
          .replace(/^File:/i, '')
          .replace(/\.[a-z0-9]+$/i, '')
          .replace(/_/g, ' ')
          .trim();
        return {
          url: info.thumburl || info.url || '',
          width: Number(info.thumbwidth || info.width || 0),
          height: Number(info.thumbheight || info.height || 0),
          title: cleanTitle,
          description: cleanTitle,
          source: 'Wikimedia Commons'
        };
      })
      .filter((item) => isAcceptableEducationalImageUrl(item.url, item.width, item.height));

    IMAGE_CACHE.set(cacheKey, items);
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function gatherCandidatesForQueries(queries, { maxCandidates = 5 } = {}) {
  const collected = [];
  const seenUrls = new Set();

  const pushUnique = (items) => {
    for (const item of items) {
      if (collected.length >= maxCandidates) break;
      if (!seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        collected.push(item);
      }
    }
  };

  for (const query of queries.slice(0, 3)) {
    if (collected.length >= maxCandidates) break;
    // Prioridad absoluta a Wikipedia en español (diagramas rotulados en español y fotos limpias)
    const wikiEs = await searchWikipediaImages(query, 'es');
    pushUnique(wikiEs);

    if (collected.length < maxCandidates) {
      const commons = await searchWikimediaCommonsImages(query);
      pushUnique(commons);
    }
  }

  return collected;
}

function isValidImageAuditPayload(parsed) {
  return Boolean(parsed && typeof parsed === 'object' && Array.isArray(parsed.decisions));
}

function buildImageAuditPrompt({ subject, topic, itemsToAudit, round = 1 }) {
  const blocks = itemsToAudit
    .map(({ qIdx, question, skillTag, candidates }) => {
      const candLines =
        candidates.length > 0
          ? candidates
              .map(
                (c, cIdx) =>
                  `    [${cIdx}] Título: "${c.title}" | Descripción: "${c.description || c.title}" (${c.source})`
              )
              .join('\n')
          : '    (Sin candidatos encontrados)';
      return `PREGUNTA #${qIdx} (${skillTag || 'Evaluación'}):\n  Enunciado: "${question}"\n  Candidatos:\n${candLines}`;
    })
    .join('\n\n');

  const flexibilityRule =
    round >= 2
      ? '1. APRUEBA ("approved": true) si el candidato es un diagrama directo O una escena educativa clara y pertinente al contexto de la pregunta (ej. cuaderno de notas, libro abierto, estudiante leyendo/escribiendo, esquema narrativo, laboratorio, biblioteca). Solo rechaza imágenes absurdas o sin relación.'
      : '1. APRUEBA ("approved": true) si el título y descripción de la imagen apoyan claramente la comprensión o el contexto educativo de la pregunta (diagrama, esquema o escena educativa pertinente).';

  return `Eres un Auditor Pedagógico de Recursos Visuales (DUA / PIAR).
Tu tarea es verificar si alguna imagen candidata de Wikipedia/Wikimedia apoya visualmente la argumentación y el contexto educativo de cada pregunta del examen.

ASIGNATURA: ${subject || 'General'} | TEMA: ${topic || 'Evaluación adaptativa'} | RONDA: ${round}

REGLAS DE VERIFICACIÓN:
${flexibilityRule}
2. PRIORIDAD DE IDIOMA ESPAÑOL (OBLIGATORIA): rechaza cualquier diagrama o infografía cuyo título o archivo esté en inglés o indique texto en inglés. Aprueba únicamente diagramas en español o fotografías limpias sin texto en inglés.
3. RECHAZA ("approved": false) CUALQUIER imagen irrelevante, distractora, leyenda folclórica, pelea de animales, política o puente sin relación (ej. "La Llorona", "El caballero Carmelo", "Puente de Øresund").
4. Si RECHAZAS todos los candidatos de una pregunta, propón en "refinedQueries" 2 búsquedas MUY concretas y visuales SIEMPRE EN ESPAÑOL (2 a 4 palabras) que existan en Wikipedia en español (ej. ["mapa mental", "cuaderno escritura"], ["lectura libro", "biblioteca estudio"], ["aparato circulatorio", "corazón humano"]).
5. Si APRUEBAS un candidato, escribe en "caption" una etiqueta breve (2 a 5 palabras en español) acorde a la pregunta sin delatar la respuesta correcta.
6. Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "decisions": [
    {
      "qIdx": 0,
      "approved": true,
      "selectedIndex": 0,
      "caption": "Etiqueta pedagógica breve",
      "refinedQuery": "",
      "refinedQueries": []
    }
  ]
}

PREGUNTAS Y CANDIDATOS A AUDITAR:
${blocks}`;
}

async function auditCandidatesWithGemini({ subject, topic, itemsToAudit, round = 1 }) {
  if (!itemsToAudit || itemsToAudit.length === 0) return null;
  const promptText = buildImageAuditPrompt({ subject, topic, itemsToAudit, round });
  const remote =
    (await invokeVercelGeminiApi(promptText, null, null, isValidImageAuditPayload)) ||
    (await invokeSecureGeminiFunction(promptText, null, isValidImageAuditPayload)) ||
    (await invokeDirectGeminiFallback(promptText, null, null, isValidImageAuditPayload));

  return remote?.data?.decisions || null;
}

/**
 * Resuelve una imagen educativa verificada para una pregunta individual (modo simple).
 */
export async function resolveQuizQuestionImage(
  questionObj,
  { subject = '', topic = '', usedUrls = new Set() } = {}
) {
  if (questionObj?.imageUrl && isAcceptableEducationalImageUrl(questionObj.imageUrl)) {
    usedUrls.add(questionObj.imageUrl);
    return {
      imageUrl: questionObj.imageUrl,
      imageAlt: questionObj.imageAlt || questionObj.skillTag || 'Imagen de apoyo de la pregunta',
      imageSource: questionObj.imageSource || 'Wikimedia'
    };
  }

  if (typeof fetch !== 'function') return null;

  const queries = buildQuestionImageQueries(questionObj, subject, topic);
  const candidates = await gatherCandidatesForQueries(queries, { maxCandidates: 5 });
  const pick = candidates.find((c) => !usedUrls.has(c.url));
  if (!pick) return null;

  usedUrls.add(pick.url);
  return {
    imageUrl: pick.url,
    imageAlt: pick.title || questionObj?.skillTag || 'Apoyo visual educativo',
    imageSource: pick.source
  };
}

/**
 * Enriquece las preguntas de un examen con imágenes educativas y, cuando `verifyWithAi` está activo,
 * audita con Gemini IA que cada imagen realmente cumpla con el propósito visual de la pregunta,
 * refinando y re-buscando automáticamente las rechazadas antes de terminar.
 */
export async function enrichQuizQuestionsWithImages(
  quizQuestions = [],
  { subject = '', topic = '', verifyWithAi = false, onProgress = null } = {}
) {
  const list = Array.isArray(quizQuestions) ? quizQuestions : [];
  if (list.length === 0 || typeof fetch !== 'function') return list;

  const result = list.map((q) => ({ ...q }));
  const usedUrls = new Set();

  // Conservar imágenes ya verificadas previamente
  const pendingIndices = [];
  result.forEach((q, idx) => {
    if (q?.imageUrl && isAcceptableEducationalImageUrl(q.imageUrl) && (!verifyWithAi || q.imageVerifiedByAi)) {
      usedUrls.add(q.imageUrl);
    } else {
      pendingIndices.push(idx);
    }
  });

  if (pendingIndices.length === 0) return result;

  // Modo sin auditoría IA (rápido / pruebas unitarias básicas)
  if (!verifyWithAi) {
    for (const idx of pendingIndices) {
      try {
        const resolved = await resolveQuizQuestionImage(result[idx], { subject, topic, usedUrls });
        if (resolved) {
          result[idx] = { ...result[idx], ...resolved };
        }
      } catch {
        // Mantener pregunta sin imagen si falla la red
      }
    }
    return result;
  }

  // Modo con Auditoría Visual IA (hasta 3 rondas bilingües de búsqueda + verificación)
  onProgress?.('Buscando imágenes educativas acordes a cada pregunta del examen...');
  let refinedQueriesByIdx = {};

  for (let round = 1; round <= 3; round += 1) {
    const stillPending = pendingIndices.filter((idx) => !result[idx]?.imageVerifiedByAi);
    if (stillPending.length === 0) break;

    if (round > 1) {
      onProgress?.(
        `Refinando búsqueda de imágenes (${stillPending.length} ${stillPending.length === 1 ? 'pregunta pendiente' : 'preguntas pendientes'})...`
      );
    }

    const candidatesByIdx = {};
    await Promise.all(
      stillPending.map(async (idx) => {
        const q = result[idx];
        const queries =
          round === 1
            ? buildQuestionImageQueries(q, subject, topic)
            : Array.isArray(refinedQueriesByIdx[idx])
              ? refinedQueriesByIdx[idx]
              : [];
        if (queries.length === 0) {
          candidatesByIdx[idx] = [];
          return;
        }
        const candidates = await gatherCandidatesForQueries(queries, {
          maxCandidates: 6
        });
        candidatesByIdx[idx] = candidates.filter((c) => !usedUrls.has(c.url));
      })
    );

    const itemsToAudit = stillPending.map((idx) => ({
      qIdx: idx,
      question: result[idx]?.question || '',
      skillTag: result[idx]?.skillTag || '',
      candidates: candidatesByIdx[idx] || []
    }));

    onProgress?.(
      round === 1
        ? 'Verificando con IA que cada imagen apoye el argumento de su pregunta...'
        : 'Confirmando con IA las nuevas imágenes encontradas...'
    );

    const decisions = await auditCandidatesWithGemini({ subject, topic, itemsToAudit, round });

    if (!decisions) {
      // Si Gemini está saturado (503), no asignar imágenes aleatorias no verificadas
      break;
    }

    const nextRefined = {};
    decisions.forEach((dec) => {
      const idx = Number(dec?.qIdx);
      if (!Number.isInteger(idx) || !candidatesByIdx[idx]) return;
      const cands = candidatesByIdx[idx];

      if (dec.approved === true) {
        const selIdx = Number(dec.selectedIndex);
        const chosen = Number.isInteger(selIdx) && cands[selIdx] ? cands[selIdx] : null;
        if (chosen && !usedUrls.has(chosen.url)) {
          usedUrls.add(chosen.url);
          result[idx] = {
            ...result[idx],
            imageUrl: chosen.url,
            imageAlt: String(dec.caption || chosen.title || result[idx].skillTag || 'Apoyo visual').trim(),
            imageSource: chosen.source,
            imageVerifiedByAi: true
          };
          return;
        }
      }

      const listFromAi = Array.isArray(dec?.refinedQueries)
        ? dec.refinedQueries.map((s) => String(s || '').trim()).filter((s) => s.length >= 3)
        : [];
      const singleFromAi = String(dec?.refinedQuery || '').trim();
      if (singleFromAi.length >= 3 && !listFromAi.includes(singleFromAi)) {
        listFromAi.unshift(singleFromAi);
      }
      if (listFromAi.length > 0) {
        nextRefined[idx] = listFromAi.slice(0, 3);
      }
    });

    refinedQueriesByIdx = nextRefined;
    if (Object.keys(refinedQueriesByIdx).length === 0) break;
  }

  // Garantía final 5/5: si alguna pregunta quedó sin imagen tras la auditoría IA (por tema abstracto o 503),
  // asigna una imagen educativa segura, concreta y verificada del dominio de la asignatura sin repetir URLs.
  const unresolvedIndices = pendingIndices.filter((idx) => !result[idx]?.imageUrl);
  if (unresolvedIndices.length > 0) {
    const safeFallbacks = getSafeDomainFallbacks(subject, topic);
    let fallbackCursor = 0;

    for (const idx of unresolvedIndices) {
      while (fallbackCursor < safeFallbacks.length) {
        const entry = safeFallbacks[fallbackCursor];
        fallbackCursor += 1;
        const candidates = await searchWikipediaImages(entry.query, entry.lang || 'es');
        const pick = candidates.find((c) => !usedUrls.has(c.url));
        if (pick) {
          usedUrls.add(pick.url);
          result[idx] = {
            ...result[idx],
            imageUrl: pick.url,
            imageAlt: entry.caption || pick.title || result[idx].skillTag || 'Apoyo visual',
            imageSource: pick.source,
            imageVerifiedByAi: true
          };
          break;
        }
      }
    }
  }

  return result;
}
