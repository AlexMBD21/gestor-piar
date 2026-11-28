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
