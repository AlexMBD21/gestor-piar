import { extractStudentPedagogicalProfile } from './pedagogicalProfile';
import { sanitizeStringList } from './piarAnalyzer';
import {
  invokeSecureGeminiFunction,
  invokeVercelGeminiApi,
  invokeDirectGeminiFallback
} from './geminiTransport';

const UNIVERSITY_DOMAIN_LEXICON = [
  {
    id: 'tech_data',
    label: 'Ciencia de Datos / Ingeniería de Software',
    keywords: [
      'datos', 'dataset', 'python', 'sql', 'algoritm', 'software', 'programac', 'código', 'codigo',
      'limpieza', 'machine learning', 'modelo', 'variable', 'dataframe', 'pandas', 'estadístic',
      'estadistic', 'base de datos', 'servidor', 'api', 'arquitectura', 'grafo', 'árbol', 'arbol',
      'computac', 'red neuronal', 'inteligencia artificial', 'nulo', 'outlier', 'etl', 'sistema'
    ]
  },
  {
    id: 'natural_sciences',
    label: 'Ciencias Naturales / Biología / Química',
    keywords: [
      'fotosíntesis', 'fotosintesis', 'célula', 'celula', 'ecosistema', 'clorofila', 'organismo',
      'biodiversidad', 'planta', 'animal', 'mitosis', 'adn', 'genética', 'genetica', 'molécula',
      'molecula', 'átomo', 'atomo', 'reacción química', 'reaccion quimica', 'biolog', 'botánic',
      'botanic', 'anatomía', 'anatomia', 'respiración celular', 'cadena alimenticia', 'vertebrado'
    ]
  },
  {
    id: 'law_social',
    label: 'Derecho / Ciencias Sociales / Humanidades',
    keywords: [
      'constitución', 'constitucion', 'artículo', 'articulo', 'ley', 'jurisprudencia', 'derecho',
      'contrato', 'demanda', 'tutela', 'tribunal', 'código civil', 'penal', 'historia', 'filosofía',
      'filosofia', 'sociolog', 'política', 'politica', 'ética', 'etica', 'ciudadanía', 'ciudadania'
    ]
  },
  {
    id: 'health_psych',
    label: 'Salud / Medicina / Psicología',
    keywords: [
      'paciente', 'clínico', 'clinico', 'diagnóstico', 'diagnostico', 'síntoma', 'sintoma',
      'terapia', 'psicolog', 'neurolog', 'enfermería', 'enfermeria', 'fármaco', 'farmaco',
      'salud mental', 'conducta', 'cognitivo', 'patología', 'patologia', 'tratamiento'
    ]
  },
  {
    id: 'admin_finance',
    label: 'Administración / Contabilidad / Economía',
    keywords: [
      'balance', 'contabilidad', 'finanza', 'presupuesto', 'mercado', 'empresa', 'marketing',
      'inversión', 'inversion', 'macroeconomía', 'microeconomía', 'oferta', 'demanda económica',
      'estado financiero', 'activo', 'pasivo', 'patrimonio', 'gerencia', 'costos'
    ]
  }
];

function detectLexiconDomain(text = '') {
  const norm = String(text || '').toLowerCase();
  let best = { id: null, label: '', score: 0 };
  UNIVERSITY_DOMAIN_LEXICON.forEach((entry) => {
    let hits = 0;
    entry.keywords.forEach((kw) => {
      if (norm.includes(kw)) hits += 1;
    });
    if (hits > best.score) {
      best = { id: entry.id, label: entry.label, score: hits };
    }
  });
  return best;
}

function isValidStudyDocumentAnalysis(parsed) {
  return (
    parsed &&
    typeof parsed === 'object' &&
    typeof parsed.perteneceAlCurso === 'boolean' &&
    typeof parsed.justificacionPertinencia === 'string' &&
    parsed.justificacionPertinencia.trim().length >= 12
  );
}

/**
 * Evaluador local determinista de coherencia disciplinar y plan de tratamiento DUA
 * (usado como respaldo cuando Gemini no responde y para pruebas unitarias).
 */
export function evaluateLocalStudyDocumentCoherence(courseArea = {}, studyDocument = {}, profile = {}) {
  const courseName = courseArea?.displayArea || courseArea?.asignatura || courseArea?.area || 'Curso Universitario';
  const courseGoal = courseArea?.objetivos || '';
  const courseDifficulty = courseArea?.barreras || profile?.necesidadesApoyo || 'Carga cognitiva en contenidos extensos.';
  const courseSupport = courseArea?.ajustes || profile?.estiloAprendizaje || 'Explicación visual paso a paso y ejemplos aplicados.';
  const programName = profile?.programaAcademico || '';
  const facultyName = profile?.facultad || '';

  const courseContextText = `${courseName} ${courseGoal} ${programName} ${facultyName}`;
  const docText = `${studyDocument?.fileName || ''} ${studyDocument?.textContent || ''}`.trim();

  const courseDomain = detectLexiconDomain(courseContextText);
  const docDomain = detectLexiconDomain(docText);

  const courseTokens = courseContextText
    .toLowerCase()
    .split(/[^a-záéíóúñ0-9]+/i)
    .filter((t) => t.length >= 4);
  const docLower = docText.toLowerCase();
  const tokenHits = courseTokens.filter((t) => docLower.includes(t)).length;

  const isBinaryWithoutText = !studyDocument?.textContent && Boolean(studyDocument?.fileDataUrl);
  const hasStrongDomainConflict =
    Boolean(courseDomain.id && docDomain.id && courseDomain.id !== docDomain.id && docDomain.score >= 2 && tokenHits === 0);

  const perteneceAlCurso = !hasStrongDomainConflict;
  const nivelCoherencia = hasStrongDomainConflict
    ? 'baja'
    : tokenHits >= 2 || (courseDomain.id && courseDomain.id === docDomain.id)
      ? 'alta'
      : 'media';
  const porcentajeCoherencia = hasStrongDomainConflict
    ? 18
    : nivelCoherencia === 'alta'
      ? 88
      : 70;

  const temaDetectadoEnDocumento = hasStrongDomainConflict
    ? `Contenido de ${docDomain.label} ("${studyDocument?.fileName || 'documento'}")`
    : studyDocument?.fileName || courseGoal || courseName;

  const areaDetectada = docDomain.label || courseDomain.label || programName || 'Área académica general';

  const justificacionPertinencia = hasStrongDomainConflict
    ? `El material cargado corresponde principalmente a ${docDomain.label}, lo cual no coincide con el curso seleccionado "${courseName}"${programName ? ` (${programName})` : ''}. Cambia el documento o selecciona el curso correcto antes de generar.`
    : isBinaryWithoutText
      ? `Documento "${studyDocument?.fileName}" adjuntado para "${courseName}". La verificación profunda del archivo se completará automáticamente con Gemini al generar.`
      : `El material suministrado guarda coherencia con "${courseName}" y puede adaptarse aplicando los criterios DUA del estudiante.`;

  const rawSentences = studyDocument?.textContent
    ? studyDocument.textContent
        .split(/[\n.!?;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 12)
    : [];

  const temasClaveExtraidos = rawSentences.length > 0
    ? rawSentences.slice(0, 3).map((s) => (s.length > 90 ? `${s.slice(0, 87)}…` : s))
    : [courseGoal || `Fundamentos clave de ${courseName}`];

  const resumenContenidoUnidad =
    rawSentences.length > 0
      ? rawSentences
          .slice(0, 3)
          .join('. ')
          .slice(0, 460)
          .replace(/\.+$/, '') + '.'
      : `Material "${studyDocument?.fileName || courseName}" orientado a ${courseGoal || `los fundamentos de ${courseName}`}. Se utilizará como base conceptual y aplicada para la evaluación adaptativa DUA.`;

  const fallbackConcepts = [
    `Fundamentos de ${courseName}`,
    courseGoal ? courseGoal.slice(0, 80) : `Aplicación práctica en ${courseName}`,
    `Criterios de análisis en ${areaDetectada}`
  ];
  const conceptosEvaluables = sanitizeStringList(
    rawSentences.length >= 3
      ? rawSentences.slice(0, 6).map((s) => (s.length > 85 ? `${s.slice(0, 82)}…` : s))
      : [...temasClaveExtraidos, ...fallbackConcepts],
    6
  );

  return {
    perteneceAlCurso,
    nivelCoherencia,
    porcentajeCoherencia,
    temaDetectadoEnDocumento,
    areaDetectada,
    justificacionPertinencia,
    temasClaveExtraidos,
    resumenContenidoUnidad,
    conceptosEvaluables,
    planTratamientoDua: perteneceAlCurso
      ? `Se estructurará el contenido de "${studyDocument?.fileName || courseName}" en pasos claros para atender la dificultad "${courseDifficulty}" aplicando el apoyo DUA "${courseSupport}".`
      : 'No se recomienda generar material adaptativo con este documento hasta cargar un recurso alineado al curso.',
    adaptacionesPorRecurso: {
      diapositivas: `5 láminas progresivas aplicando "${courseSupport}".`,
      audioYVideo: `Explicación pausada con ejemplos de ${courseName} reduciendo "${courseDifficulty}".`,
      juegosYEvaluacion: 'Retos breves y preguntas aplicadas directamente sobre el material suministrado.'
    },
    analyzedAt: new Date().toISOString(),
    engineMode: 'local',
    model: 'verificador-local'
  };
}

function buildStudyDocAnalysisPrompt({ profile, courseArea, studyDocument }) {
  const courseName = courseArea?.displayArea || courseArea?.asignatura || courseArea?.area || 'Curso Universitario';
  const courseGoal = courseArea?.objetivos || `Dominar los fundamentos de ${courseName}`;
  const courseDifficulty = courseArea?.barreras || profile?.necesidadesApoyo || 'Sin dificultad específica registrada';
  const courseSupport = courseArea?.ajustes || profile?.estiloAprendizaje || 'Apoyo visual paso a paso y ejemplos aplicados';

  const docContentBlock = studyDocument?.textContent
    ? `CONTENIDO TEXTUAL DEL DOCUMENTO ("${studyDocument.fileName || 'Material'}"):\n"""\n${studyDocument.textContent.slice(0, 12000)}\n"""`
    : `ARCHIVO ADJUNTO: "${studyDocument?.fileName || 'Documento'}" (${studyDocument?.mimeType || 'archivo'}). Lee cuidadosamente el PDF o imagen adjunto para extraer su tema real y verificar su pertinencia.`;

  return `Eres un Auditor Académico y Especialista en Diseño Universal para el Aprendizaje (DUA Universitario).
Tu tarea es realizar DOS verificaciones rigurosas sobre el documento de estudio suministrado por el docente ANTES de generar diapositivas, audio, video, juegos y examen:

1. VERIFICACIÓN DE PERTINENCIA DISCIPLINAR (CRÍTICA):
   - Determina si el documento suministrado REALMENTE pertenece al curso seleccionado ("${courseName}") y al programa académico ("${profile.programaAcademico}").
   - Ejemplo de incoherencia: si el curso es "Ciencia de Datos" y el documento trata sobre "Fotosíntesis / Ciencias Naturales" o "Derecho Romano", DEBES responder "perteneceAlCurso": false y "nivelCoherencia": "baja".
   - Solo marca "perteneceAlCurso": true si el tema del documento pertenece al curso o es un prerrequisito/fundamento directo de él.

2. PLAN DE TRATAMIENTO PEDAGÓGICO DUA:
   - Si pertenece al curso, diseña cómo tratar la información de ESE documento específicamente para este estudiante universitario, cruzando:
     * Dificultad observada en el curso: "${courseDifficulty}"
     * Apoyo DUA sugerido en el curso: "${courseSupport}"
     * Estilo de aprendizaje y fortalezas: "${profile.estiloAprendizaje}" | "${profile.fortalezasUniversitarias}"

CONTEXTO DEL ESTUDIANTE Y CURSO:
- Programa Académico: ${profile.programaAcademico} (${profile.semestre} · ${profile.modalidad})${profile.facultad ? ` | Facultad: ${profile.facultad}` : ''}
- Curso seleccionado: ${courseName}
- Meta académica del curso: ${courseGoal}
- Dificultad observada: ${courseDifficulty}
- Apoyo DUA sugerido: ${courseSupport}

${docContentBlock}

Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "perteneceAlCurso": true,
  "nivelCoherencia": "alta | media | baja",
  "porcentajeCoherencia": 92,
  "temaDetectadoEnDocumento": "Tema real principal que trata el documento",
  "areaDetectada": "Disciplina o área real del documento",
  "justificacionPertinencia": "1 a 2 oraciones claras explicando por qué corresponde o NO corresponde al curso seleccionado.",
  "temasClaveExtraidos": ["Tema clave 1 del documento", "Tema clave 2", "Tema clave 3"],
  "resumenContenidoUnidad": "Resumen factual conciso de 2 a 5 oraciones con los conceptos, definiciones y procedimientos reales de esta unidad para evaluación multi-unidad.",
  "conceptosEvaluables": ["Concepto evaluable 1", "Concepto evaluable 2", "Concepto evaluable 3", "Concepto evaluable 4"],
  "planTratamientoDua": "2 oraciones concretas explicando cómo se transformará este documento aplicando la dificultad observada y el apoyo DUA del curso.",
  "adaptacionesPorRecurso": {
    "diapositivas": "Cómo se estructurarán las 5 diapositivas para este estudiante",
    "audioYVideo": "Cómo se enfocará el audio y video-guía",
    "juegosYEvaluacion": "Cómo se diseñarán los 4 juegos y las 5 preguntas del examen"
  }
}`;
}

/**
 * Analiza y verifica con Gemini IA si un documento de estudio universitario corresponde al curso
 * seleccionado y construye el Plan de Tratamiento DUA usando la dificultad y apoyo del estudiante.
 */
export async function analyzeUniversityStudyDocumentWithGemini({
  piar,
  courseArea,
  studyDocument,
  onProgress = null
}) {
  const profile = extractStudentPedagogicalProfile(piar);
  const promptText = buildStudyDocAnalysisPrompt({ profile, courseArea, studyDocument });
  const attachment = studyDocument?.fileDataUrl || null;

  onProgress?.('Verificando pertinencia del documento con el curso y criterios DUA...');
  const remote =
    (await invokeVercelGeminiApi(promptText, attachment, onProgress, isValidStudyDocumentAnalysis)) ||
    (await invokeSecureGeminiFunction(promptText, attachment, isValidStudyDocumentAnalysis)) ||
    (await invokeDirectGeminiFallback(promptText, attachment, onProgress, isValidStudyDocumentAnalysis));

  if (remote?.data) {
    const rawLevel = String(remote.data.nivelCoherencia || '').toLowerCase();
    const nivelCoherencia = ['alta', 'media', 'baja'].includes(rawLevel)
      ? rawLevel
      : remote.data.perteneceAlCurso
        ? 'alta'
        : 'baja';
    const pct = Number(remote.data.porcentajeCoherencia);
    const porcentajeCoherencia = Number.isFinite(pct)
      ? Math.min(100, Math.max(0, Math.round(pct)))
      : remote.data.perteneceAlCurso
        ? 90
        : 20;

    const temasClaveExtraidos = sanitizeStringList(remote.data.temasClaveExtraidos, 4);
    const conceptosEvaluables = sanitizeStringList(remote.data.conceptosEvaluables, 6);
    const resumenContenidoUnidad = String(
      remote.data.resumenContenidoUnidad ||
        String(studyDocument?.textContent || '').trim().slice(0, 420) ||
        remote.data.temaDetectadoEnDocumento ||
        ''
    ).trim();

    return {
      perteneceAlCurso: Boolean(remote.data.perteneceAlCurso),
      nivelCoherencia,
      porcentajeCoherencia,
      temaDetectadoEnDocumento: String(
        remote.data.temaDetectadoEnDocumento || studyDocument?.fileName || courseArea?.displayArea || ''
      ).trim(),
      areaDetectada: String(remote.data.areaDetectada || profile.programaAcademico || '').trim(),
      justificacionPertinencia: String(remote.data.justificacionPertinencia || '').trim(),
      temasClaveExtraidos,
      resumenContenidoUnidad,
      conceptosEvaluables: conceptosEvaluables.length > 0 ? conceptosEvaluables : temasClaveExtraidos,
      planTratamientoDua: String(remote.data.planTratamientoDua || '').trim(),
      adaptacionesPorRecurso: {
        diapositivas: String(remote.data.adaptacionesPorRecurso?.diapositivas || '').trim(),
        audioYVideo: String(remote.data.adaptacionesPorRecurso?.audioYVideo || '').trim(),
        juegosYEvaluacion: String(remote.data.adaptacionesPorRecurso?.juegosYEvaluacion || '').trim()
      },
      analyzedAt: new Date().toISOString(),
      engineMode: 'gemini',
      model: remote.model || 'gemini'
    };
  }

  onProgress?.('Gemini no respondió; ejecutando verificación local de coherencia del documento...');
  return evaluateLocalStudyDocumentCoherence(courseArea, studyDocument, profile);
}

/**
 * Genera el paquete adaptativo con Gemini (vía Edge Function segura o respaldo con API key local)
 * o con el motor psicopedagógico local nutrido con los datos reales del PIAR del estudiante.
 */
