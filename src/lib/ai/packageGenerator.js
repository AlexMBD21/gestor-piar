import { normalizeGames, deriveGamesFromPackage } from '../aulaGames';
import { enrichQuizQuestionsWithImages } from '../quizImageResolver';
import {
  sanitizeQuizQuestions,
  sanitizeInfographic,
  resolveSubjectDomain,
  buildDefaultYoutubeVideo,
  extractStudentPedagogicalProfile
} from './pedagogicalProfile';
import {
  invokeSecureGeminiFunction,
  invokeVercelGeminiApi,
  invokeDirectGeminiFallback
} from './geminiTransport';
import {
  buildDomainMaterials,
  buildFallbackInfographic,
  buildContextualPedagogicalContent
} from './domainFallbacks';

function buildGeminiPrompt({
  profile,
  subject,
  topic,
  carenciaObservada,
  teacherNotes,
  studyDocument = null
}) {
  const areaMatch =
    profile.ajustesPorArea.find(
      (a) =>
        a.area?.toLowerCase().includes(subject.toLowerCase()) ||
        a.asignatura?.toLowerCase().includes(subject.toLowerCase())
    ) || profile.ajustesPorArea[0] || {
      objetivos: 'Alcanzar los desempeños esenciales del periodo con andamiaje.',
      barreras: 'Dificultad para sostener atención en explicaciones abstractas extensas.',
      ajustes: 'Desglose visual paso a paso, ejemplos cotidianos y refuerzo auditivo.',
      evaluacion: 'Evaluación formativa por micro-retos.'
    };

  const allAreasSummary = (profile.ajustesPorArea || [])
    .map(
      (a) =>
        `  * [${a.area}] Objetivo: ${a.objetivos} | Barrera: ${a.barreras} | Ajuste: ${a.ajustes} | Evaluación: ${a.evaluacion}`
    )
    .join('\n');

  const pmiSummary = (profile.pmiRecomendaciones || [])
    .map((r) => `  * [${r.actor}] Acciones: ${r.acciones} | Estrategias: ${r.estrategias}`)
    .join('\n');

  const hogarSummary = (profile.actividadesHogar || [])
    .map((h) => `  * ${h.actividad}: ${h.descripcion || ''} (${h.frecuencia || 'Periódica'})`)
    .join('\n');

  const approvedPlanBlock =
    studyDocument?.analysis?.perteneceAlCurso === true
      ? `
PLAN DE TRATAMIENTO DUA APROBADO TRAS ANALIZAR EL DOCUMENTO:
- Tema principal verificado: ${studyDocument.analysis.temaDetectadoEnDocumento || topic}
- Temas clave extraídos del documento: ${(studyDocument.analysis.temasClaveExtraidos || []).join(' | ') || topic}
- Estrategia de tratamiento DUA acordada: ${studyDocument.analysis.planTratamientoDua || areaMatch.ajustes}
- Enfoque por recurso:
  * Diapositivas: ${studyDocument.analysis.adaptacionesPorRecurso?.diapositivas || 'Explicación visual paso a paso'}
  * Audio y Video: ${studyDocument.analysis.adaptacionesPorRecurso?.audioYVideo || 'Narración guiada con ejemplos aplicados'}
  * Juegos y Examen: ${studyDocument.analysis.adaptacionesPorRecurso?.juegosYEvaluacion || 'Micro-retos aplicados sin carga innecesaria'}`
      : '';

  const isUniversity = profile.isUniversity === true;
  const hasUsableStudyDoc = Boolean(
    studyDocument &&
      studyDocument.hasMaterials !== false &&
      (studyDocument.textContent || studyDocument.fileDataUrl)
  );

  const unitLabels =
    isUniversity && Array.isArray(studyDocument?.unitLabels)
      ? studyDocument.unitLabels.filter(Boolean)
      : [];
  const aggregatedTopics =
    isUniversity && Array.isArray(studyDocument?.aggregatedTopics)
      ? studyDocument.aggregatedTopics.filter(Boolean)
      : [];
  const multiUnitBlock =
    isUniversity && unitLabels.length > 0
      ? `
INTEGRACIÓN MULTI-UNIDAD (OBLIGATORIA):
- Unidades habilitadas para este curso: ${unitLabels.join(' | ')}
${aggregatedTopics.length > 0 ? `- Temas y conceptos consolidados de las unidades habilitadas: ${aggregatedTopics.slice(0, 14).join(' | ')}` : ''}
- La evaluación ("quizQuestions") y la infografía ("infographic") DEBEN integrar conceptos de TODAS las unidades habilitadas (${unitLabels.join(', ')}).
- Etiqueta CADA pregunta en "quizQuestions" y CADA sección en "infographic.sections" con su campo "unitRef" correspondiente (ej. "${unitLabels[0]}"${unitLabels[1] ? `, "${unitLabels[1]}"` : ''}).`
      : '';

  const conditionGuide = profile.conditionGuide || {};
  const conditionDirectiveBlock = `
CRITERIO OBLIGATORIO SEGÚN CONDICIÓN E INFORMACIÓN DEL ESTUDIANTE:
- Condición registrada: ${profile.condicionEstudiante || 'Perfil general DUA'}
- Información del estudiante: ${profile.informacionEstudiante || profile.necesidadesApoyo || profile.caracteristicas || 'Sin observaciones adicionales'}
- Directriz para resumen, diapositivas y audio: ${conditionGuide.summaryDirective || 'Lenguaje claro, estructurado y accesible paso a paso.'}
- Directriz para video de YouTube ("youtubeVideo.searchQuery", "title", "keyMoments" y "adaptationRationale"): ${conditionGuide.videoDirective || 'Videos pausados, claros y visuales paso a paso.'}
- Directriz para infografía ("infographic"): ${conditionGuide.infographicDirective || 'Bloques visuales ordenados y legibles con ideas clave.'}
- Directriz para evaluación ("quizQuestions"): ${conditionGuide.quizDirective || 'Preguntas claras, concretas y sin ambigüedades.'}`;

  const studyDocSection = hasUsableStudyDoc
    ? studyDocument.textContent
      ? `

DOCUMENTO / MATERIAL DE ESTUDIO SUMINISTRADO POR EL DOCENTE PARA ESTE CURSO ("${studyDocument.fileName || 'Material de estudio'}"):
"""
${studyDocument.textContent}
"""${approvedPlanBlock}${multiUnitBlock}
REGLA DE FIDELIDAD AL MATERIAL DE ESTUDIO (OBLIGATORIA):
- Usa el documento suministrado arriba como FUENTE PRINCIPAL para construir las 5 diapositivas, la infografía visual, los 4 bloques de audio, las 4 escenas del video-guía, los 4 juegos didácticos y las 5 preguntas del examen.
- Adapta obligatoriamente el lenguaje, la estructura y los ejemplos aplicando la DIFICULTAD OBSERVADA ("${areaMatch.barreras}") y el APOYO DUA SUGERIDO ("${areaMatch.ajustes}") registrados para este estudiante y curso.`
      : `

DOCUMENTO ADJUNTO SUMINISTRADO POR EL DOCENTE ("${studyDocument.fileName || 'Documento del curso'}"):
- Se adjunta el documento guía del curso (${studyDocument.mimeType || 'archivo'}).${approvedPlanBlock}${multiUnitBlock}
- REGLA DE FIDELIDAD AL MATERIAL DE ESTUDIO (OBLIGATORIA): Analiza el documento adjunto y construye las 5 diapositivas, la infografía visual, la cápsula de audio, el video-guía, los 4 juegos y las 5 preguntas del examen con base en su contenido real, adaptándolo estrictamente a la DIFICULTAD OBSERVADA ("${areaMatch.barreras}") y al APOYO DUA SUGERIDO ("${areaMatch.ajustes}") de este estudiante.`
    : '';

  const contextHeader = profile.isUniversity
    ? `Eres un Especialista en Educación Superior Inclusiva, Andragogía y Diseño Universal para el Aprendizaje (DUA Universitario).
Evalúa el PERFIL ACADÉMICO UNIVERSITARIO del estudiante (no es un expediente PIAR escolar; es educación superior), calibra el rigor conceptual y el lenguaje para un joven/adulto universitario de ${profile.edad} años en "${profile.programaAcademico}" (${profile.semestre}, modalidad ${profile.modalidad}), y genera el diagnóstico docente + 4 materiales didácticos adaptativos en JSON estricto.

PERFIL UNIVERSITARIO DEL ESTUDIANTE:
- Estudiante (solo nombre de pila): ${profile.primerNombre} | Edad: ${profile.edad} años
- Universidad / Institución: ${profile.institucionEducativa}${profile.facultad ? ` | Facultad: ${profile.facultad}` : ''}
- Programa Académico: ${profile.programaAcademico} | Semestre: ${profile.semestre} | Modalidad: ${profile.modalidad}
- Estilo de Aprendizaje: ${profile.estiloAprendizaje}
- Fortalezas Académicas: ${profile.fortalezasUniversitarias}
- Necesidades de Apoyo Generales: ${profile.necesidadesApoyo}
- Acuerdos de Acompañamiento Docente: ${profile.compromisosAula}
- Cursos del Programa Registrados:
${allAreasSummary || '  * Curso universitario en curso'}

CRITERIOS OBLIGATORIOS DEL CURSO SELECCIONADO (APLICAR EN TODOS LOS MATERIALES):
- Curso Universitario: ${subject}
- Meta / Resultado de Aprendizaje: ${topic}
- DIFICULTAD OBSERVADA EN ESTE CURSO: ${areaMatch.barreras}
- APOYO DUA SUGERIDO PARA ESTE CURSO: ${areaMatch.ajustes}
- Criterio de Evaluación y Notas Docentes: ${teacherNotes}
IMPORTANTE: Cada diapositiva, segmento de audio, escena de video, juego interactivo y pregunta de examen debe diseñarse específicamente para superar la dificultad "${areaMatch.barreras}" utilizando el apoyo DUA "${areaMatch.ajustes}".${studyDocSection}`
    : `Eres un Agente Psicopedagógico Especialista en Educación Inclusiva (Decreto 1421) y Diseño Universal para el Aprendizaje (DUA).
Evalúa el MAPEO INTEGRAL 360° DEL EXPEDIENTE PIAR del estudiante (Anexos 1, 2 y 3 en modo lectura), detecta sus carencias con precisión absoluta y genera un diagnóstico técnico para el docente junto con los 4 materiales didácticos adaptativos en formato JSON estricto.

MAPEO INTEGRAL DEL PIAR DEL ESTUDIANTE (CONTEXTO ABSOLUTO):
1. ANEXO 1 (ENTORNO PERSONAL, SALUD Y TRAYECTORIA):
- Estudiante (solo nombre de pila, datos anonimizados): ${profile.primerNombre} | Edad: ${profile.edad} años | Grado: ${profile.grado}
- Diagnóstico Clínico / Salud: ${profile.diagnosticoSalud}
- Tratamiento / Medicación: ${profile.tratamientoMedico}
- Terapias Activas: ${profile.terapiasActivas.join(', ') || 'En seguimiento pedagógico'}
- Productos de Apoyo: ${profile.productosApoyo}
- Entorno Familiar y Cuidador: ${profile.apoyoFamiliar}
- Observaciones de Trayectoria Educativa: ${profile.observacionesTrayectoria}

2. ANEXO 2 (CARACTERÍSTICAS, AJUSTES RAZONABLES POR ÁREA Y RECOMENDACIONES PMI):
- Características Psicopedagógicas y Estilo de Aprendizaje: ${profile.caracteristicas}
- Mapeo de todas las Áreas del PIAR:
${allAreasSummary || '  * Área general en observación'}
- Recomendaciones Institucionales (PMI):
${pmiSummary || '  * Implementación continua de ajustes DUA'}

3. ANEXO 3 (ACTA DE ACUERDO: AULA Y HOGAR):
- Compromisos Pedagógicos en el Aula: ${profile.compromisosAula}
- Actividades de Apoyo en el Hogar:
${hogarSummary || '  * Refuerzo cotidiano acompañado'}

ÁREA FOCALIZADA EN ESTA GENERACIÓN:
- Asignatura / Área del PIAR: ${subject} (${areaMatch.asignatura || subject})
- Meta / Desempeño del PIAR: ${topic}
- Carencia / Barrera Principal Detectada en el PIAR: ${carenciaObservada} — ${areaMatch.barreras}
- Ajuste Razonable y Evaluación Estipulados en el PIAR: ${teacherNotes}`;

  return `${contextHeader}
${conditionDirectiveBlock}

REGLA DE COHERENCIA DISCIPLINAR ESTRICTA:
Todo el contenido (las 5 diapositivas, los 4 bloques de audio, las 4 escenas del video-guía, los juegos didácticos y las 5 preguntas del examen) debe pertenecer 100% al dominio real de "${subject}" y al tema "${topic}". Por ejemplo, si el área es Educación Física o Artes, usa ejemplos motrices, deportivos o expresivos reales — nunca metas problemas matemáticos ni fórmulas fuera de contexto.

REGLA DE ALINEACIÓN CON LA META DE APRENDIZAJE (OBLIGATORIA):
1. La meta de aprendizaje es: "${topic}". Las diapositivas ENSEÑAN esa meta, los juegos la PRACTICAN y el examen la EVALÚA. Nada puede salirse de ella.
2. Genera EXACTAMENTE 5 diapositivas, EXACTAMENTE 5 preguntas de examen (4 opciones cada una, "correctIndex" entre 0 y 3) y EXACTAMENTE 4 juegos en este orden: memory, order, crossword, fill.
3. Cada pregunta del examen evalúa un concepto que se explicó explícitamente en una diapositiva; su "remediationRef" debe decir "Repasar Diapositiva N" con el número real de esa lámina.
4. Los juegos usan el MISMO vocabulario y conceptos de las diapositivas: memory = términos clave del tema con su significado; order = el proceso o secuencia real del tema; crossword = crucigrama con 5 palabras clave del tema (UNA sola palabra de 4 a 11 letras sin espacios ni signos, que compartan letras entre sí para poder cruzarse) y su pista breve y clara; fill = frases clave de las diapositivas con la palabra técnica omitida ("___").
5. Las preguntas deben ser situaciones concretas y cercanas a un estudiante de ${profile.edad} años, aplicando el ajuste razonable del PIAR (enunciados cortos, una idea por pregunta, sin dobles negaciones).
6. No repitas la misma respuesta correcta en la misma posición en todas las preguntas.

Responde ÚNICAMENTE con un objeto JSON válido con la siguiente estructura exacta:
{
  "teacherDiagnosis": {
    "deficitType": "Conceptual | Metodológica | Atención y Memoria de Trabajo | Motivacional",
    "cognitiveCalibration": "Explicación técnica para el docente sobre cómo se calibró el lenguaje y abstracción para ${profile.edad} años.",
    "rootCauseAnalysis": "Análisis psicopedagógico que cruza la falla del examen con las barreras del PIAR.",
    "pedagogicalStrategy": "Estrategia aplicada en las diapositivas, audio y video para superar el obstáculo.",
    "detectedStrengths": ["Fortaleza 1", "Fortaleza 2"],
    "detectedBarriers": ["Barrera puntual 1", "Barrera puntual 2"]
  },
  "studentDiagnosis": {
    "greetingTitle": "Saludo empático y motivador para ${profile.primerNombre}",
    "encouragementMessage": "Mensaje cálido en segunda persona resaltando lo que sí sabe hacer y explicando sin tecnicismos clínicos qué va a dominar hoy.",
    "learningGoal": "Meta clara y alcanzable en 1 frase",
    "superpowerTip": "Consejo práctico de estudio adaptado a su estilo de aprendizaje"
  },
  "slides": [
    {
      "step": 1,
      "title": "Título corto de la lámina",
      "badge": "Concepto Clave | Analogía Visual | Paso a Paso | Ejemplo Real | Resumen",
      "visualType": "concept | steps | comparison | example | summary",
      "bullets": ["Punto visual corto 1", "Punto visual corto 2", "Punto visual corto 3"],
      "content": "Explicación clara y directa adaptada a su edad",
      "visualAnalogy": "Ejemplo de la vida real o analogía cercana para el estudiante",
      "keyTakeaway": "Frase corta para recordar",
      "checkQuestion": "¿Pregunta rápida de reflexión en esta lámina?"
    }
  ],
  "audioCapsule": {
    "title": "Título de la cápsula de audio",
    "estimatedDurationSec": 95,
    "voiceTone": "Cálido, pausado y motivador",
    "segments": [
      { "id": 1, "timeLabel": "0:00", "speaker": "Mentor IA", "text": "Párrafo 1 conversacional..." },
      { "id": 2, "timeLabel": "0:25", "speaker": "Mentor IA", "text": "Párrafo 2 con ejemplo práctico..." },
      { "id": 3, "timeLabel": "0:55", "speaker": "Mentor IA", "text": "Párrafo 3 con truco paso a paso..." },
      { "id": 4, "timeLabel": "1:20", "speaker": "Mentor IA", "text": "Cierre motivador invitando al reto..." }
    ]
  },
  "videoGuide": {
    "title": "Título del Video / Guía Interactiva Paso a Paso",
    "durationLabel": "2 min 30 s",
    "scenes": [
      {
        "sceneNumber": 1,
        "title": "Escena 1: El punto de partida",
        "durationSec": 35,
        "visualCue": "Descripción visual esquemática",
        "narration": "Explicación guiada de la escena",
        "scaffoldingStep": "Acción concreta que el estudiante comprende en este paso"
      }
    ]
  },
  "quizQuestions": [
    {
      "id": "q1",
      "skillTag": "Nombre corto de la micro-habilidad evaluada",
      "unitRef": "${unitLabels[0] || ''}",
      "imageQuery": "2 a 4 palabras de un OBJETO VISUAL O DIAGRAMA CONCRETO (nunca términos abstractos como 'autorregulación' o 'conectores'; ej. 'corazón sistema circulatorio', 'mapa mental esquema', 'pirámide narrativa', 'cuaderno escritura', 'triángulo geometría')",
      "question": "Enunciado claro de la pregunta adaptada",
      "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "correctIndex": 0,
      "hint": "Pista de andamiaje cognitivo si falla en un intento",
      "remediationRef": "Repasar Diapositiva 2 o Escena 1 del Video",
      "explanation": "Por qué esta respuesta es la correcta explicado con sencillez"
    }
  ],
  "infographic": {
    "title": "Título visual breve de la infografía para ${topic}",
    "subtitle": "Subtítulo orientador adaptado a la condición del estudiante",
    "conditionBadge": "${profile.condicionEstudiante || 'Apoyo Visual DUA'}",
    "layoutStyle": "structured_steps | visual_map | comparison_cards",
    "keyConcept": "Idea central resumida en 1 frase clara",
    "sections": [
      {
        "number": 1,
        "unitRef": "${unitLabels[0] || ''}",
        "icon": "🧭",
        "heading": "Título corto del bloque 1",
        "summary": "Síntesis clara y concreta del bloque 1",
        "bulletPoints": ["Punto visual 1", "Punto visual 2"],
        "visualCue": "Apoyo gráfico sugerido"
      }
    ],
    "visualFlow": ["Paso 1", "Paso 2", "Paso 3"],
    "takeaway": "Frase final de cierre para recordar lo esencial"
  },
  "games": [
    {
      "type": "memory",
      "title": "Memoria de Conceptos Clave",
      "instructions": "Une cada concepto con su definición o llave visual.",
      "pairs": [
        { "term": "Concepto 1", "match": "Definición corta o ejemplo" },
        { "term": "Concepto 2", "match": "Definición corta o ejemplo" },
        { "term": "Concepto 3", "match": "Definición corta o ejemplo" }
      ]
    },
    {
      "type": "order",
      "title": "Ordena los Pasos",
      "instructions": "Organiza la secuencia correcta de inicio a fin.",
      "steps": ["Paso 1...", "Paso 2...", "Paso 3...", "Paso 4..."]
    },
    {
      "type": "crossword",
      "title": "Crucigrama del Tema",
      "instructions": "Lee cada pista y completa las palabras clave del tema en el crucigrama.",
      "entries": [
        { "answer": "CONCEPTO", "clue": "Pista breve y clara para descubrir esta palabra del tema" },
        { "answer": "PROCESO", "clue": "Pista breve y clara para descubrir esta palabra del tema" },
        { "answer": "EJEMPLO", "clue": "Pista breve y clara para descubrir esta palabra del tema" },
        { "answer": "CLAVE", "clue": "Pista breve y clara para descubrir esta palabra del tema" },
        { "answer": "META", "clue": "Pista breve y clara para descubrir esta palabra del tema" }
      ]
    },
    {
      "type": "fill",
      "title": "Completa la Idea Clave",
      "instructions": "Elige la palabra exacta que completa cada frase (usa ___ en el espacio).",
      "sentences": [
        { "text": "Antes de resolver, debemos ___ el dato total.", "answer": "encerrar", "options": ["encerrar", "borrar", "saltar"] },
        { "text": "Cada ejercicio se divide en pasos ___.", "answer": "cortos", "options": ["cortos", "largos", "ocultos"] }
      ]
    }
  ],
  "youtubeVideo": {
    "searchQuery": "Términos exactos en español para buscar un video explicativo de ${topic} en YouTube adaptado a la condición del estudiante",
    "title": "Título sugerido del video de apoyo para ${topic}",
    "keyMoments": ["0:30 Idea clave inicial", "1:15 Ejemplo paso a paso"],
    "adaptationRationale": "Por qué este tipo de video se ajusta a la condición e información del estudiante"
  }
}`;
}

/**
 * Extrae el texto de respuesta desde la nueva API REST de Gemini Interactions (`steps` o `outputs`).
 */

export async function generateAdaptivePackageWithGemini({
  piar,
  latestPiar = null,
  subject = '',
  topic = '',
  carenciaObservada = '',
  teacherNotes = '',
  evidenceImageBase64 = null,
  studyDocument = null,
  maxAttempts = 3,
  onProgress = null
}) {
  const profile = extractStudentPedagogicalProfile(piar, latestPiar);

  const areaMatch =
    (subject &&
      profile.ajustesPorArea.find(
        (a) =>
          a.area?.toLowerCase().includes(subject.toLowerCase()) ||
          a.asignatura?.toLowerCase().includes(subject.toLowerCase())
      )) ||
    profile.ajustesPorArea[0] || {
      area: subject || 'Matemáticas',
      asignatura: subject || 'Matemáticas',
      objetivos: 'Alcanzar los desempeños esenciales del periodo mediante secuencias visuales fragmentadas.',
      barreras: 'Sobrecarga en memoria de trabajo ante enunciados extensos sin apoyo gráfico.',
      ajustes: 'Dividir cada procedimiento en 3 micro-pasos con apoyo visual y verificación guiada.',
      evaluacion: 'Evaluación formativa por micro-retos con retroalimentación inmediata.',
      carenciaDetectadaPorIa: 'Atención Sostenida y Secuenciación Ejecutiva (Inferida del PIAR)',
      temaExtraidoPorIa: 'Resolución de Problemas Paso a Paso con Apoyo Visual'
    };

  const finalSubject = subject || areaMatch.area || 'Matemáticas';
  const finalTopic =
    topic?.trim() ||
    areaMatch.temaExtraidoPorIa ||
    areaMatch.objetivos ||
    `Refuerzo Adaptativo de ${finalSubject}`;
  const finalCarencia =
    carenciaObservada?.trim() ||
    areaMatch.carenciaDetectadaPorIa ||
    'Atención Sostenida y Secuenciación Ejecutiva (Detectada del PIAR)';
  const finalNotes =
    teacherNotes?.trim() ||
    `Barrera detectada en Anexo 2 del PIAR: "${areaMatch.barreras}". Ajuste Razonable del PIAR: "${areaMatch.ajustes}". Evaluación PIAR: "${areaMatch.evaluacion}".`;

  const hasUsableStudyDoc = Boolean(
    studyDocument &&
      studyDocument.hasMaterials !== false &&
      (studyDocument.textContent || studyDocument.fileDataUrl)
  );

  {
    const effectiveAttachment =
      (hasUsableStudyDoc ? studyDocument?.fileDataUrl : null) || evidenceImageBase64 || null;
    const promptText = buildGeminiPrompt({
      profile,
      subject: finalSubject,
      topic: finalTopic,
      carenciaObservada: finalCarencia,
      teacherNotes: finalNotes,
      studyDocument
    });

    onProgress?.(
      profile.isUniversity && hasUsableStudyDoc
        ? `Leyendo "${studyDocument.fileName}" y aplicando los criterios del curso...`
        : 'Leyendo el perfil y preparando la meta de aprendizaje para el Agente IA...'
    );
    const remote =
      (await invokeVercelGeminiApi(promptText, effectiveAttachment, onProgress)) ||
      (await invokeSecureGeminiFunction(promptText, effectiveAttachment)) ||
      (await invokeDirectGeminiFallback(promptText, effectiveAttachment, onProgress));
    if (remote?.data) {
      onProgress?.('Validando coherencia e imágenes educativas del examen...');
      const pkg = buildCompletePackageObject({
        profile,
        subject: finalSubject,
        topic: finalTopic,
        carenciaObservada: finalCarencia,
        teacherNotes: finalNotes,
        evidenceImageBase64,
        studyDocument,
        maxAttempts,
        areaMatch,
        generated: remote.data,
        engineSource: `Gemini API (${remote.model})`,
        engineMode: 'gemini'
      });
      const enrichedQuiz = await enrichQuizQuestionsWithImages(pkg.quizQuestions, {
        subject: finalSubject,
        topic: finalTopic,
        verifyWithAi: true,
        onProgress
      });
      return { ...pkg, quizQuestions: enrichedQuiz };
    }
  }

  onProgress?.('La IA no respondió a tiempo; armando materiales de respaldo con el PIAR...');
  // Motor Psicopedagógico Adaptativo Local (nutrido directamente por los datos del PIAR del estudiante)
  const fallbackGenerated = buildContextualPedagogicalContent({
    profile,
    subject: finalSubject,
    topic: finalTopic,
    carenciaObservada: finalCarencia,
    teacherNotes: finalNotes,
    areaMatch,
    unitLabels: profile.isUniversity === true ? studyDocument?.unitLabels || [] : []
  });

  const fallbackPkg = buildCompletePackageObject({
    profile,
    subject: finalSubject,
    topic: finalTopic,
    carenciaObservada: finalCarencia,
    teacherNotes: finalNotes,
    evidenceImageBase64,
    studyDocument,
    maxAttempts,
    areaMatch,
    generated: fallbackGenerated,
    engineSource: 'Plantilla local de respaldo (Gemini no respondió)',
    engineMode: 'local'
  });
  const enrichedFallbackQuiz = await enrichQuizQuestionsWithImages(fallbackPkg.quizQuestions, {
    subject: finalSubject,
    topic: finalTopic,
    verifyWithAi: true,
    onProgress
  });
  return { ...fallbackPkg, quizQuestions: enrichedFallbackQuiz };
}

function buildCompletePackageObject({
  profile,
  subject,
  topic,
  carenciaObservada,
  teacherNotes,
  evidenceImageBase64,
  studyDocument = null,
  maxAttempts,
  areaMatch,
  generated,
  engineSource,
  engineMode = 'local'
}) {
  const sanitizedQuiz = sanitizeQuizQuestions(generated.quizQuestions);
  const quizQuestions = sanitizedQuiz.length >= 3 ? sanitizedQuiz : generated.quizQuestions;

  // Completar los 4 juegos: los válidos de la IA + los derivados del mismo contenido para los tipos faltantes
  const aiGames = normalizeGames(generated.games);
  const presentTypes = new Set(aiGames.map((g) => g.type));
  const derivedGames =
    aiGames.length >= 4 ? [] : deriveGamesFromPackage({ ...generated, quizQuestions });
  const games = [...aiGames, ...derivedGames.filter((g) => !presentTypes.has(g.type))]
    .slice(0, 4)
    .map((g, idx) => ({ ...g, id: `game-${idx + 1}-${g.type}` }));

  const defaultYoutube = buildDefaultYoutubeVideo(
    subject,
    topic,
    profile?.conditionGuide || null
  );
  // Nunca confiar en un videoId inventado por el LLM; conservar solo búsqueda, título y momentos clave de la IA + videoId verificado por defecto
  const youtubeVideo = {
    ...defaultYoutube,
    ...(generated.youtubeVideo || {}),
    videoId: defaultYoutube.videoId,
    adaptationRationale:
      String(generated?.youtubeVideo?.adaptationRationale || defaultYoutube.adaptationRationale || '').trim()
  };

  const isUniversity = profile.isUniversity === true;
  const includedUnitLabels =
    isUniversity && Array.isArray(studyDocument?.unitLabels)
      ? studyDocument.unitLabels
      : [];
  const unitReadings =
    isUniversity && Array.isArray(studyDocument?.unitReadings)
      ? studyDocument.unitReadings
      : [];

  const fallbackInfographic = buildFallbackInfographic({
    profile,
    subject,
    topic,
    slides: generated.slides,
    unitLabels: includedUnitLabels
  });
  const infographic = sanitizeInfographic(generated?.infographic, fallbackInfographic);

  return {
    id: `pkg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    piarId: profile.piarId,
    isUniversity: Boolean(profile.isUniversity),
    studentName: profile.nombreCompleto,
    studentFirstName: profile.primerNombre,
    studentAge: profile.edad,
    studentGrade: profile.grado,
    studentDoc: profile.numeroIdentificacion,
    subject,
    topic,
    carenciaObservada,
    teacherNotes:
      teacherNotes ||
      `Evaluación analizada cruzando el perfil PIAR de ${profile.nombreCompleto} con el desempeño en ${topic}.`,
    hasEvidenceImage: Boolean(evidenceImageBase64),
    evidenceImagePreview: evidenceImageBase64 || null,
    status: 'draft', // Se genera en borrador para supervisión previa del docente antes de publicar
    maxAttempts: Number(maxAttempts) || 3,
    engineSource,
    engineMode,
    createdAt: new Date().toISOString(),
    publishedAt: null,
    piarContextSnapshot: {
      diagnosticoSalud: profile.diagnosticoSalud,
      condicionEstudiante: profile.condicionEstudiante || '',
      informacionEstudiante: profile.informacionEstudiante || '',
      caracteristicas: profile.caracteristicas,
      barrerasAplicadas: areaMatch.barreras,
      ajustesAplicados: areaMatch.ajustes,
      compromisosAula: profile.compromisosAula,
      contextCompleteness: profile.contextCompleteness
    },
    teacherDiagnosis: generated.teacherDiagnosis,
    studentDiagnosis: generated.studentDiagnosis,
    slides: generated.slides,
    infographic,
    hasNativeInfographic: true,
    unitReadings,
    includedUnitLabels,
    audioCapsule: generated.audioCapsule,
    videoGuide: generated.videoGuide,
    quizQuestions,
    games,
    youtubeVideo
  };
}

export function hydrateCoherentPackage(pkg) {
  if (!pkg || typeof pkg !== 'object') return pkg;
  const domain = resolveSubjectDomain(pkg.subject, pkg.topic);
  const firstSlideText = String(pkg.slides?.[0]?.content || '');
  const firstAudioText = String(pkg.audioCapsule?.segments?.[1]?.text || '');

  const hasStaleMathFallback =
    domain !== 'matematicas' &&
    (firstSlideText.includes('Antes de hacer cálculos largos') ||
      firstAudioText.includes('traen muchos datos juntos'));

  const hasMisclassifiedEduFisicaVideo =
    domain === 'edu_fisica' && pkg.youtubeVideo?.videoId === 'aG3j675kZbc';

  const hasExistingInfographic = Boolean(
    pkg.infographic &&
      typeof pkg.infographic === 'object' &&
      Array.isArray(pkg.infographic.sections) &&
      pkg.infographic.sections.length >= 3
  );

  const coherent = hasStaleMathFallback
    ? buildDomainMaterials({
        domain,
        firstName: pkg.studentFirstName || 'Estudiante',
        subject: pkg.subject || 'Área General',
        topic: pkg.topic || pkg.subject || 'Tema de refuerzo'
      })
    : null;

  const effectiveSlides = coherent?.slides || pkg.slides || [];
  const fallbackInfographic = buildFallbackInfographic({
    profile: pkg.piarContextSnapshot?.condicionEstudiante
      ? {
          conditionGuide: {
            conditionLabel: pkg.piarContextSnapshot.condicionEstudiante
          }
        }
      : null,
    subject: pkg.subject || 'Área General',
    topic: pkg.topic || pkg.subject || 'Tema de refuerzo',
    slides: effectiveSlides,
    unitLabels: Array.isArray(pkg.includedUnitLabels) ? pkg.includedUnitLabels : []
  });

  const nextInfographic = hasExistingInfographic
    ? sanitizeInfographic(pkg.infographic, fallbackInfographic)
    : fallbackInfographic;
  const nextHasNativeInfographic = hasExistingInfographic
    ? pkg.hasNativeInfographic !== false
    : false;

  const nextYoutube = hasMisclassifiedEduFisicaVideo
    ? buildDefaultYoutubeVideo(pkg.subject, pkg.topic)
    : pkg.youtubeVideo || buildDefaultYoutubeVideo(pkg.subject, pkg.topic);

  return {
    ...pkg,
    ...(coherent
      ? {
          ...coherent,
          games: deriveGamesFromPackage(coherent)
        }
      : {}),
    infographic: nextInfographic,
    hasNativeInfographic: nextHasNativeInfographic,
    youtubeVideo: nextYoutube
  };
}
