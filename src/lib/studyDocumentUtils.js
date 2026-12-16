// Utilidades para cargar, validar y normalizar documentos de estudio por curso universitario

export const MAX_STUDY_DOC_BYTES = 4 * 1024 * 1024; // 4 MB para PDF / imagen
export const MAX_STUDY_TEXT_CHARS = 18000;

export const ACCEPTED_STUDY_DOC_TYPES = '.pdf,.txt,.md,.csv,image/png,image/jpeg,image/webp';

export function buildCourseDocKey(studentId, courseLabel = '') {
  const cleanId = String(studentId || '').trim();
  const cleanCourse = String(courseLabel || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleanId || !cleanCourse) return '';
  return `${cleanId}::${cleanCourse}`;
}

export function formatBytesCompact(bytes = 0) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function isTextBasedFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '').toLowerCase();
  return (
    type.startsWith('text/') ||
    type === 'application/json' ||
    name.endsWith('.txt') ||
    name.endsWith('.md') ||
    name.endsWith('.csv')
  );
}

export function isSupportedBinaryStudyFile(file) {
  const name = String(file?.name || '').toLowerCase();
  const type = String(file?.type || '').toLowerCase();
  return (
    type === 'application/pdf' ||
    name.endsWith('.pdf') ||
    type.startsWith('image/')
  );
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file) {
  if (typeof file?.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el contenido de texto del archivo.'));
    reader.readAsText(file);
  });
}

/**
 * Procesa un archivo seleccionado por el docente (PDF, imagen o texto) y devuelve un objeto listo para Aula IA.
 */
export async function readStudyDocumentFile(file) {
  if (!file) {
    return { ok: false, error: 'No se seleccionó ningún archivo.' };
  }

  if (file.size > MAX_STUDY_DOC_BYTES) {
    return {
      ok: false,
      error: `El archivo supera el límite de ${formatBytesCompact(MAX_STUDY_DOC_BYTES)}. Comprímelo o pega el texto clave.`
    };
  }

  if (isTextBasedFile(file)) {
    try {
      const rawText = await readFileAsText(file);
      const cleaned = String(rawText || '').trim();
      if (cleaned.length < 15) {
        return {
          ok: false,
          error: 'El archivo de texto está vacío o tiene muy poco contenido.'
        };
      }
      return {
        ok: true,
        doc: {
          fileName: file.name || 'material_estudio.txt',
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size || cleaned.length,
          textContent: cleaned.slice(0, MAX_STUDY_TEXT_CHARS),
          fileDataUrl: null,
          sourceType: 'file_text',
          uploadedAt: new Date().toISOString()
        }
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error al leer el archivo de texto.' };
    }
  }

  if (isSupportedBinaryStudyFile(file)) {
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const mimeType =
        file.type || (String(file.name || '').toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      return {
        ok: true,
        doc: {
          fileName: file.name || 'documento_estudio.pdf',
          mimeType,
          sizeBytes: file.size || 0,
          textContent: '',
          fileDataUrl: dataUrl,
          sourceType: mimeType === 'application/pdf' ? 'file_pdf' : 'file_image',
          uploadedAt: new Date().toISOString()
        }
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Error al procesar el documento.' };
    }
  }

  return {
    ok: false,
    error: 'Formato no soportado. Usa PDF, imagen (PNG/JPG/WEBP), TXT, MD o pega el texto directamente.'
  };
}

/**
 * Crea un documento de estudio a partir de texto o apuntes pegados por el docente.
 */
export function buildPastedStudyDocument(rawText, title = '') {
  const cleaned = String(rawText || '').trim();
  if (cleaned.length < 20) {
    return {
      ok: false,
      error: 'Ingresa o pega al menos 20 caracteres del material de estudio del curso.'
    };
  }
  const cleanTitle = String(title || '').trim() || 'Apuntes y material del curso';
  return {
    ok: true,
    doc: {
      fileName: cleanTitle,
      mimeType: 'text/plain',
      sizeBytes: cleaned.length,
      textContent: cleaned.slice(0, MAX_STUDY_TEXT_CHARS),
      fileDataUrl: null,
      sourceType: 'pasted_text',
      uploadedAt: new Date().toISOString()
    }
  };
}

export const UNIVERSITY_MATERIAL_SLOTS = [
  { id: 'u1', label: 'Unidad 1', shortLabel: 'U1', corteId: 'corte1', corte: 'Corte 1' },
  { id: 'u2', label: 'Unidad 2', shortLabel: 'U2', corteId: 'corte1', corte: 'Corte 1' },
  { id: 'u3', label: 'Unidad 3', shortLabel: 'U3', corteId: 'corte2', corte: 'Corte 2' },
  { id: 'u4', label: 'Unidad 4', shortLabel: 'U4', corteId: 'corte2', corte: 'Corte 2' },
  { id: 'tcc', label: 'Trabajo TCC', shortLabel: 'TCC', corteId: 'tcc', corte: 'Trabajo TCC' }
];

export const UNIVERSITY_CORTES = [
  { id: 'corte1', label: 'Corte 1', slotIds: ['u1', 'u2'] },
  { id: 'corte2', label: 'Corte 2', slotIds: ['u3', 'u4'] },
  { id: 'tcc', label: 'Trabajo TCC', slotIds: ['tcc'] }
];

export const DEFAULT_UNLOCKED_SLOTS = {
  u1: true,
  u2: false,
  u3: false,
  u4: false,
  tcc: false
};

function createEmptySlotsMap() {
  return {
    u1: null,
    u2: null,
    u3: null,
    u4: null,
    tcc: null
  };
}

function isLegacySingleStudyDoc(entry) {
  if (!entry || typeof entry !== 'object' || entry.slots) return false;
  return Boolean(
    typeof entry.fileName === 'string' ||
      typeof entry.textContent === 'string' ||
      typeof entry.fileDataUrl === 'string'
  );
}

/**
 * Normaliza un registro de materiales por curso (legacy de 1 documento o bucket multi-unidad de 4 unidades + TCC).
 */
export function normalizeCourseMaterialsBucket(rawEntry) {
  if (!rawEntry || typeof rawEntry !== 'object') {
    return {
      slots: createEmptySlotsMap(),
      unlockedSlots: { ...DEFAULT_UNLOCKED_SLOTS },
      updatedAt: null
    };
  }

  if (rawEntry.slots && typeof rawEntry.slots === 'object') {
    const slots = createEmptySlotsMap();
    const unlockedSlots = { ...DEFAULT_UNLOCKED_SLOTS };

    UNIVERSITY_MATERIAL_SLOTS.forEach(({ id }) => {
      const candidate = rawEntry.slots[id];
      slots[id] = candidate && typeof candidate === 'object' ? candidate : null;
      if (typeof rawEntry.unlockedSlots?.[id] === 'boolean') {
        unlockedSlots[id] = rawEntry.unlockedSlots[id];
      }
    });

    return {
      slots,
      unlockedSlots,
      updatedAt: rawEntry.updatedAt || null
    };
  }

  if (isLegacySingleStudyDoc(rawEntry)) {
    return {
      slots: {
        ...createEmptySlotsMap(),
        u1: rawEntry
      },
      unlockedSlots: {
        ...DEFAULT_UNLOCKED_SLOTS,
        u1: true
      },
      updatedAt: rawEntry.uploadedAt || null
    };
  }

  const unlockedSlots = { ...DEFAULT_UNLOCKED_SLOTS };
  UNIVERSITY_MATERIAL_SLOTS.forEach(({ id }) => {
    if (typeof rawEntry.unlockedSlots?.[id] === 'boolean') {
      unlockedSlots[id] = rawEntry.unlockedSlots[id];
    }
  });

  return {
    slots: createEmptySlotsMap(),
    unlockedSlots,
    updatedAt: rawEntry.updatedAt || null
  };
}

export function countLoadedMaterialSlots(rawEntry) {
  const bucket = normalizeCourseMaterialsBucket(rawEntry);
  return UNIVERSITY_MATERIAL_SLOTS.reduce(
    (acc, { id }) => acc + (bucket.slots[id] ? 1 : 0),
    0
  );
}

export function countUnlockedMaterialSlots(rawEntry) {
  const bucket = normalizeCourseMaterialsBucket(rawEntry);
  return UNIVERSITY_MATERIAL_SLOTS.reduce(
    (acc, { id }) => acc + (bucket.unlockedSlots[id] === true ? 1 : 0),
    0
  );
}

function extractSlotStudyBody(slotMeta, doc) {
  const rawText = String(doc?.textContent || '').trim();
  if (rawText) return rawText;

  const parts = [];
  const summary = String(doc?.analysis?.resumenContenidoUnidad || '').trim();
  if (summary) parts.push(summary);

  const topics = Array.isArray(doc?.analysis?.temasClaveExtraidos)
    ? doc.analysis.temasClaveExtraidos.map((t) => String(t || '').trim()).filter(Boolean)
    : [];
  if (topics.length > 0) parts.push(`Temas clave: ${topics.join('; ')}`);

  const concepts = Array.isArray(doc?.analysis?.conceptosEvaluables)
    ? doc.analysis.conceptosEvaluables.map((c) => String(c || '').trim()).filter(Boolean)
    : [];
  if (concepts.length > 0) parts.push(`Conceptos evaluables: ${concepts.join('; ')}`);

  if (parts.length > 0) return parts.join('\n');

  const detectedTopic = String(doc?.analysis?.temaDetectadoEnDocumento || '').trim();
  if (detectedTopic) return detectedTopic;

  return `Material adjunto: ${doc?.fileName || slotMeta.label}`;
}

/**
 * Consolida los materiales universitarios cargados en las 4 unidades + Trabajo TCC
 * respetando el estado de desbloqueo, exclusión de incoherencias y límite de caracteres para IA.
 */
export function buildAggregatedUnitsStudyPayload(rawEntry, { onlyUnlocked = true } = {}) {
  const bucket = normalizeCourseMaterialsBucket(rawEntry);
  const loadedAny = UNIVERSITY_MATERIAL_SLOTS.some(({ id }) => Boolean(bucket.slots[id]));
  if (!loadedAny) return null;

  const lockedWithMaterialSlots = [];
  const excludedMismatchSlots = [];
  const activeValidSlots = [];

  UNIVERSITY_MATERIAL_SLOTS.forEach((slot) => {
    const doc = bucket.slots[slot.id];
    if (!doc) return;

    const entry = {
      slotId: slot.id,
      label: slot.label,
      shortLabel: slot.shortLabel,
      corteId: slot.corteId,
      corte: slot.corte,
      fileName: doc.fileName || slot.label,
      doc
    };

    if (onlyUnlocked && !bucket.unlockedSlots[slot.id]) {
      lockedWithMaterialSlots.push(entry);
      return;
    }

    if (doc.analysis?.perteneceAlCurso === false) {
      excludedMismatchSlots.push(entry);
      return;
    }

    activeValidSlots.push(entry);
  });

  const allMismatched = activeValidSlots.length === 0 && excludedMismatchSlots.length > 0;

  let aggregatedTextContent = '';
  if (activeValidSlots.length > 0) {
    const separatorLen = 2;
    const totalSeparators = Math.max(0, activeValidSlots.length - 1) * separatorLen;
    const perSlotBudget = Math.max(
      200,
      Math.floor((MAX_STUDY_TEXT_CHARS - totalSeparators) / activeValidSlots.length)
    );

    const sections = activeValidSlots.map((entry) => {
      const header = `[${entry.corte} · ${entry.label} — ${entry.fileName}]`;
      const body = extractSlotStudyBody(entry, entry.doc);
      const bodyBudget = Math.max(80, perSlotBudget - header.length - 1);
      const trimmedBody = body.length > bodyBudget ? body.slice(0, bodyBudget).trimEnd() : body;
      return `${header}\n${trimmedBody}`;
    });

    aggregatedTextContent = sections.join('\n\n').slice(0, MAX_STUDY_TEXT_CHARS);
  }

  let primaryBinaryAttachment = null;
  if (activeValidSlots.length === 1) {
    const singleDoc = activeValidSlots[0].doc;
    const hasRichText = String(singleDoc?.textContent || '').trim().length >= 80;
    const hasRichSummary = String(singleDoc?.analysis?.resumenContenidoUnidad || '').trim().length >= 40;
    if (singleDoc?.fileDataUrl && !hasRichText && !hasRichSummary) {
      primaryBinaryAttachment = singleDoc.fileDataUrl;
    }
  }

  const topicSeen = new Set();
  const aggregatedTopics = [];
  activeValidSlots.forEach(({ doc }) => {
    const candidates = [
      ...(Array.isArray(doc?.analysis?.temasClaveExtraidos) ? doc.analysis.temasClaveExtraidos : []),
      ...(Array.isArray(doc?.analysis?.conceptosEvaluables) ? doc.analysis.conceptosEvaluables : [])
    ];
    candidates.forEach((rawTopic) => {
      const clean = String(rawTopic || '').trim();
      const norm = clean.toLowerCase();
      if (clean && !topicSeen.has(norm)) {
        topicSeen.add(norm);
        aggregatedTopics.push(clean);
      }
    });
  });

  const unitReadings = UNIVERSITY_MATERIAL_SLOTS.map((slot) => {
    const doc = bucket.slots[slot.id];
    const unlocked = Boolean(bucket.unlockedSlots[slot.id]);
    const isMismatched = doc?.analysis?.perteneceAlCurso === false;
    const hasMaterial = Boolean(doc) && !isMismatched;
    const canExposeContent = hasMaterial && unlocked;
    const summary = canExposeContent
      ? String(doc?.analysis?.resumenContenidoUnidad || doc?.analysis?.temaDetectadoEnDocumento || '').trim()
      : '';
    const textPreview = canExposeContent
      ? String(doc?.textContent || doc?.analysis?.resumenContenidoUnidad || '').trim().slice(0, 600)
      : '';
    const topics =
      canExposeContent && Array.isArray(doc?.analysis?.temasClaveExtraidos)
        ? doc.analysis.temasClaveExtraidos.map((t) => String(t || '').trim()).filter(Boolean)
        : [];

    return {
      slotId: slot.id,
      label: slot.label,
      shortLabel: slot.shortLabel,
      corte: slot.corte,
      hasMaterial,
      unlocked,
      fileName: hasMaterial ? doc?.fileName || null : null,
      mimeType: hasMaterial ? doc?.mimeType || '' : '',
      sourceType: hasMaterial ? doc?.sourceType || '' : '',
      sizeBytes: hasMaterial ? Number(doc?.sizeBytes) || 0 : 0,
      textContent:
        canExposeContent && !doc?.fileDataUrl ? String(doc?.textContent || '').trim() : '',
      summary,
      textPreview,
      topics
    };
  });

  const unitLabels = activeValidSlots.map((s) => s.label);
  const fileName =
    activeValidSlots.length === 1
      ? activeValidSlots[0].fileName
      : activeValidSlots.length > 1
        ? `Unidades habilitadas: ${unitLabels.join(', ')}`
        : '';

  return {
    hasMaterials: activeValidSlots.length > 0,
    isMultiUnit: true,
    fileName,
    textContent: aggregatedTextContent,
    fileDataUrl: primaryBinaryAttachment,
    primaryBinaryAttachment,
    unitLabels,
    aggregatedTopics,
    loadedSlots: activeValidSlots,
    lockedWithMaterialSlots,
    excludedMismatchSlots,
    allMismatched,
    unitReadings
  };
}
