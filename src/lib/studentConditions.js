// Catálogo de condiciones del estudiante, persistencia local de condiciones personalizadas y directrices de adaptación DUA/IA

export const CREATE_NEW_CONDITION_VALUE = '__create_new_condition__';
export const CUSTOM_CONDITIONS_STORAGE_KEY = 'piar_custom_student_conditions_v1';

export const BASE_STUDENT_CONDITIONS = [
  {
    id: 'discapacidad_intelectual_leve',
    label: 'Trastorno de discapacidad intelectual leve',
    isBase: true
  },
  {
    id: 'tea',
    label: 'Trastorno del espectro autista (TEA)',
    isBase: true
  }
];

function collapseLabelSpaces(rawValue) {
  if (rawValue === null || rawValue === undefined) return '';
  return String(rawValue).trim().replace(/\s+/g, ' ');
}

function normalizeConditionKey(rawValue) {
  return collapseLabelSpaces(rawValue)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getSafeLocalStorage() {
  try {
    if (typeof window !== 'undefined' && window?.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isBaseConditionKey(normalizedKey) {
  if (!normalizedKey) return false;
  return BASE_STUDENT_CONDITIONS.some(
    (item) =>
      normalizeConditionKey(item.label) === normalizedKey ||
      normalizeConditionKey(item.id) === normalizedKey
  );
}

function slugifyConditionId(label, index = 0) {
  const slug = normalizeConditionKey(label)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug ? `custom_${slug}` : `custom_${index + 1}`;
}

/**
 * Carga la lista de condiciones personalizadas almacenadas en localStorage.
 * Tolera ausencia de window/localStorage o JSON inválido retornando [].
 */
export function loadCustomConditions() {
  const storage = getSafeLocalStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(CUSTOM_CONDITIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set();
    const cleaned = [];
    for (const entry of parsed) {
      if (typeof entry !== 'string') continue;
      const label = collapseLabelSpaces(entry);
      const key = normalizeConditionKey(label);
      if (label.length < 3 || isBaseConditionKey(key) || seen.has(key)) continue;
      seen.add(key);
      cleaned.push(label);
    }
    return cleaned;
  } catch {
    return [];
  }
}

/**
 * Valida, normaliza y persiste una nueva condición personalizada en localStorage.
 */
export function saveCustomCondition(rawLabel) {
  const existing = loadCustomConditions();
  const label = collapseLabelSpaces(rawLabel);

  if (label.length < 3) {
    return {
      ok: false,
      conditions: existing,
      error: 'Escribe una condición válida de al menos 3 caracteres.'
    };
  }

  const candidateKey = normalizeConditionKey(label);
  const isDuplicateCustom = existing.some((item) => normalizeConditionKey(item) === candidateKey);

  if (isBaseConditionKey(candidateKey) || isDuplicateCustom) {
    return {
      ok: false,
      conditions: existing,
      error: 'Esta condición ya se encuentra registrada en el catálogo.'
    };
  }

  const updated = [...existing, label];
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(CUSTOM_CONDITIONS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      return {
        ok: false,
        conditions: existing,
        error: 'No se pudo guardar la condición en el almacenamiento local.'
      };
    }
  }

  return {
    ok: true,
    label,
    conditions: updated
  };
}

/**
 * Devuelve el catálogo completo de condiciones (base + personalizadas).
 */
export function getAllStudentConditions() {
  const baseItems = BASE_STUDENT_CONDITIONS.map((item) => ({
    id: item.id,
    label: item.label,
    isBase: true
  }));

  const customItems = loadCustomConditions().map((label, index) => ({
    id: slugifyConditionId(label, index),
    label,
    isBase: false
  }));

  return [...baseItems, ...customItems];
}

function matchBaseCondition(conditionLabel) {
  const norm = normalizeConditionKey(conditionLabel);
  if (!norm) return null;

  if (
    norm === normalizeConditionKey(BASE_STUDENT_CONDITIONS[0].label) ||
    norm === 'discapacidad intelectual leve' ||
    norm === 'discapacidad_intelectual_leve'
  ) {
    return BASE_STUDENT_CONDITIONS[0];
  }

  if (
    norm === normalizeConditionKey(BASE_STUDENT_CONDITIONS[1].label) ||
    norm === 'tea' ||
    norm === 'trastorno del espectro autista'
  ) {
    return BASE_STUDENT_CONDITIONS[1];
  }

  return null;
}

/**
 * Resuelve las directrices pedagógicas de adaptación para resumen, video, infografía y quiz
 * según la condición del estudiante y su información descriptiva complementaria.
 */
export function resolveConditionAdaptationGuide(conditionLabel, studentInfo = '') {
  const cleanLabel = collapseLabelSpaces(conditionLabel);
  const cleanInfo = collapseLabelSpaces(studentInfo);
  const infoSuffix = cleanInfo
    ? ` Información específica del estudiante: ${cleanInfo}`
    : '';

  const matchedBase = matchBaseCondition(cleanLabel);

  if (matchedBase?.id === 'tea') {
    return {
      conditionLabel: matchedBase.label,
      isBase: true,
      summaryDirective:
        `Usa lenguaje literal y directo, con estructura predecible paso a paso, sin metáforas ambiguas ni sobrecarga visual.${infoSuffix}`,
      videoDirective:
        `Prioriza videos pausados con estructura clara, secuencia predecible y explicaciones literales sin estímulos visuales distractores.${infoSuffix}`,
      infographicDirective:
        `Presenta bloques ordenados paso a paso con lenguaje literal y directo, evitando metáforas ambiguas y sobrecarga visual.${infoSuffix}`,
      quizDirective:
        `Formula preguntas literales y directas con estructura predecible paso a paso, sin metáforas ambiguas ni opciones capciosas.${infoSuffix}`
    };
  }

  if (matchedBase?.id === 'discapacidad_intelectual_leve') {
    return {
      conditionLabel: matchedBase.label,
      isBase: true,
      summaryDirective:
        `Redacta con frases cortas y concretas, una idea por bloque, ejemplos de la vida cotidiana, apoyos visuales claros y vocabulario accesible.${infoSuffix}`,
      videoDirective:
        `Prioriza videos pausados con vocabulario accesible, ejemplos de la vida cotidiana y apoyos visuales claros paso a paso.${infoSuffix}`,
      infographicDirective:
        `Usa tarjetas con una idea por bloque, frases cortas y concretas, apoyos visuales claros y ejemplos de la vida cotidiana.${infoSuffix}`,
      quizDirective:
        `Construye preguntas con frases cortas y concretas, vocabulario accesible y ejemplos de la vida cotidiana, evaluando una idea por ítem.${infoSuffix}`
    };
  }

  const baseNotice = cleanLabel
    ? `Adapta el contenido respetando la condición "${cleanLabel}" y las características individuales del estudiante.`
    : 'Adapta el contenido aplicando principios DUA con lenguaje claro, estructura accesible y apoyos pertinentes.';

  return {
    conditionLabel: cleanLabel,
    isBase: false,
    summaryDirective: `${baseNotice} Organiza el resumen de forma clara, dosificada y coherente con su perfil.${infoSuffix}`,
    videoDirective: `${baseNotice} Selecciona videos claros, bien estructurados y alineados con sus apoyos de aprendizaje.${infoSuffix}`,
    infographicDirective: `${baseNotice} Diseña apoyos visuales ordenados, legibles y centrados en los conceptos clave.${infoSuffix}`,
    quizDirective: `${baseNotice} Formula preguntas claras y contextualizadas que respeten el ritmo y estilo de respuesta del estudiante.${infoSuffix}`
  };
}
