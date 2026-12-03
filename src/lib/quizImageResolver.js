// Resolutor gratuito y libre de derechos de imágenes educativas por pregunta usando Wikipedia / Wikimedia Commons.
// Sin gasto de tokens de imagen ni almacenamiento base64 pesado: solo guarda URLs HTTPS verificadas de Wikimedia.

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
  /\.tif/i
];

const SPANISH_STOPWORDS = new Set([
  'cual', 'cuál', 'como', 'cómo', 'que', 'qué', 'quien', 'quién', 'donde', 'dónde', 'cuando', 'cuándo',
  'para', 'sobre', 'entre', 'hacia', 'desde', 'hasta', 'según', 'segun', 'principal', 'funcion', 'función',
  'siguiente', 'siguientes', 'correcta', 'correcto', 'respuesta', 'pregunta', 'ejemplo', 'mejor', 'mas', 'más',
  'menos', 'todo', 'toda', 'todos', 'todas', 'este', 'esta', 'estos', 'estas', 'una', 'unos', 'unas', 'del',
  'las', 'los', 'con', 'por', 'sin', 'son', 'tiene', 'tienen', 'permite', 'ayuda', 'produce', 'realiza',
  'habilidad', 'concepto', 'tema', 'parte', 'sistema'
]);

export function isAcceptableEducationalImageUrl(url, width = 0, height = 0) {
  if (!url || typeof url !== 'string') return false;
  if (!/^https:\/\/upload\.wikimedia\.org\//i.test(url)) return false;
  const filename = url.split('/').pop() || '';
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

  // Extraer palabras clave sustantivas del enunciado de la pregunta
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
    prop: 'pageimages',
    piprop: 'thumbnail',
    pithumbsize: '640',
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
        return {
          url: info.thumburl || info.url || '',
          width: Number(info.thumbwidth || info.width || 0),
          height: Number(info.thumbheight || info.height || 0),
          title: String(page?.title || query)
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]+$/i, '')
            .replace(/_/g, ' ')
            .trim(),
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

/**
 * Resuelve una imagen educativa verificada para una pregunta individual,
 * evitando repetir URLs ya asignadas a otras preguntas del mismo examen.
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
  for (const query of queries.slice(0, 3)) {
    const wikiEs = await searchWikipediaImages(query, 'es');
    const pickEs = wikiEs.find((img) => !usedUrls.has(img.url)) || wikiEs[0];
    if (pickEs && !usedUrls.has(pickEs.url)) {
      usedUrls.add(pickEs.url);
      return {
        imageUrl: pickEs.url,
        imageAlt: pickEs.title || questionObj?.skillTag || 'Apoyo visual educativo',
        imageSource: pickEs.source
      };
    }

    const commons = await searchWikimediaCommonsImages(query);
    const pickCommons = commons.find((img) => !usedUrls.has(img.url));
    if (pickCommons) {
      usedUrls.add(pickCommons.url);
      return {
        imageUrl: pickCommons.url,
        imageAlt: pickCommons.title || questionObj?.skillTag || 'Apoyo visual educativo',
        imageSource: pickCommons.source
      };
    }
  }

  return null;
}

/**
 * Enriquece todas las preguntas de un examen (hasta 5) con 1 imagen educativa distinta por pregunta.
 */
export async function enrichQuizQuestionsWithImages(quizQuestions = [], { subject = '', topic = '' } = {}) {
  const list = Array.isArray(quizQuestions) ? quizQuestions : [];
  if (list.length === 0) return list;

  const usedUrls = new Set();
  const enriched = [];

  for (const q of list) {
    try {
      const resolved = await resolveQuizQuestionImage(q, { subject, topic, usedUrls });
      enriched.push(resolved ? { ...q, ...resolved } : q);
    } catch {
      enriched.push(q);
    }
  }

  return enriched;
}
