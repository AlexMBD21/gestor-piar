import { isUniversityStudent, buildUniversityGradeLabel } from '../universityStudentUtils';

const YT_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extrae el ID de 11 caracteres de un video de YouTube desde enlaces watch, youtu.be, embed, shorts o ID directo.
 */
export function extractYoutubeVideoId(urlOrId = '') {
  const raw = typeof urlOrId === 'string' ? urlOrId.trim() : '';
  if (!raw) return null;
  if (YT_ID_REGEX.test(raw)) return raw;

  try {
    const normalizedUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(normalizedUrl);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v');
      if (vParam && YT_ID_REGEX.test(vParam)) return vParam;

      const parts = parsed.pathname.split('/').filter(Boolean);
      const markerIdx = parts.findIndex((p) => ['embed', 'shorts', 'live', 'v'].includes(p));
      if (markerIdx !== -1 && parts[markerIdx + 1] && YT_ID_REGEX.test(parts[markerIdx + 1])) {
        return parts[markerIdx + 1];
      }
    }
  } catch {
    // Fallback con expresión regular si la URL viene incompleta
  }

  const fallbackMatch = raw.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return fallbackMatch ? fallbackMatch[1] : null;
}

export function sanitizeQuizQuestions(rawQuestions) {
  return (Array.isArray(rawQuestions) ? rawQuestions : [])
    .map((q, i) => {
      const options = (Array.isArray(q?.options) ? q.options : [])
        .map((o) => String(o ?? '').trim())
        .filter(Boolean)
        .slice(0, 4);
      const correctIndex = Number(q?.correctIndex);
      const question = String(q?.question ?? '').trim();
      if (
        !question ||
        options.length < 2 ||
        !Number.isInteger(correctIndex) ||
        correctIndex < 0 ||
        correctIndex >= options.length
      ) {
        return null;
      }
      return {
        ...q,
        id: q.id || `q${i + 1}`,
        skillTag: String(q.skillTag || `Habilidad ${i + 1}`).trim(),
        question,
        options,
        correctIndex
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

/** Verifica que la respuesta de la IA tenga los materiales mínimos completos. */
export function isCompleteGeneratedPackage(parsed) {
  const slides = Array.isArray(parsed?.slides) ? parsed.slides.filter((s) => s?.title) : [];
  return slides.length >= 3 && sanitizeQuizQuestions(parsed?.quizQuestions).length >= 3;
}

/**
 * Clasifica la asignatura en un dominio pedagógico sin colisiones (ej. "Educación Física" vs "Física").
 */
export function resolveSubjectDomain(subject = '', topic = '') {
  const norm = `${subject} ${topic}`.toLowerCase();
  if (
    norm.includes('educación fís') ||
    norm.includes('educacion fis') ||
    norm.includes('deport') ||
    norm.includes('motora') ||
    norm.includes('motric') ||
    norm.includes('coordinación') ||
    norm.includes('coordinacion') ||
    norm.includes('recreac') ||
    norm.includes('gimnas')
  ) {
    return 'edu_fisica';
  }
  if (
    norm.includes('arte') ||
    norm.includes('artíst') ||
    norm.includes('artist') ||
    norm.includes('dibuj') ||
    norm.includes('pintur') ||
    norm.includes('músic') ||
    norm.includes('music') ||
    norm.includes('teatr') ||
    norm.includes('danz')
  ) {
    return 'artes';
  }
  if (
    norm.includes('químic') ||
    norm.includes('quimic') ||
    norm.includes('materia') ||
    norm.includes('biolog') ||
    norm.includes('ciencia') ||
    norm.includes('ecosist') ||
    norm.includes('natural') ||
    norm.includes('físic') ||
    norm.includes('fisic')
  ) {
    return 'ciencias';
  }
  if (
    norm.includes('español') ||
    norm.includes('espanol') ||
    norm.includes('lengua') ||
    norm.includes('literat') ||
    norm.includes('lect') ||
    norm.includes('castellano') ||
    norm.includes('comprensi')
  ) {
    return 'espanol';
  }
  if (
    norm.includes('social') ||
    norm.includes('histor') ||
    norm.includes('geograf') ||
    norm.includes('ética') ||
    norm.includes('etica') ||
    norm.includes('ciudadan') ||
    norm.includes('convivencia') ||
    norm.includes('relig')
  ) {
    return 'convivencia';
  }
  return 'matematicas';
}

/**
 * Provee un recurso de video educativo en español acorde a la asignatura sin alojar video en el servidor.
 */
export function buildDefaultYoutubeVideo(subject = '', topic = '') {
  const norm = `${subject} ${topic}`.toLowerCase();
  const cleanSubject = subject?.trim() || 'Refuerzo Escolar';
  const cleanTopic = topic?.trim() || cleanSubject;
  const domain = resolveSubjectDomain(subject, topic);
  const searchQuery = `${cleanSubject} ${cleanTopic} explicación fácil paso a paso español`
    .replace(/\s+/g, ' ')
    .trim();

  if (domain === 'edu_fisica') {
    return {
      videoId: 'F5nGQTnoacQ',
      fallbackVideoIds: ['wUxWiu5Veg8'],
      title: `Guía Práctica: ${cleanTopic} (${cleanSubject})`,
      channelTitle: 'Lezama Sports TV',
      searchQuery,
      keyMoments: [
        '0:30 Calentamiento articular y ubicación espacial en cancha',
        '1:15 Ejercicio progresivo de coordinación ritmo-movimiento',
        '2:10 Aplicación en equipo y pautas de comunicación clara'
      ]
    };
  }

  if (domain === 'artes') {
    return {
      videoId: 'Jh5LAEcWVZs',
      fallbackVideoIds: ['MNKRUoKcWb0'],
      title: `Taller Visual: ${cleanTopic} (${cleanSubject})`,
      channelTitle: 'Miss Teresa Art',
      searchQuery,
      keyMoments: [
        '0:30 Preparación del espacio y trazos iniciales suaves',
        '1:15 Aplicación de color, contraste y proporción paso a paso',
        '2:15 Revisión final y detalles expresivos de la obra'
      ]
    };
  }

  if (domain === 'convivencia') {
    return {
      videoId: 'ZjZHxOEv1p8',
      fallbackVideoIds: ['hsECYeYB2po'],
      title: `Análisis Participativo: ${cleanTopic} (${cleanSubject})`,
      channelTitle: 'Smile and Learn - Español',
      searchQuery,
      keyMoments: [
        '0:30 Contexto cotidiano y lectura del caso central',
        '1:20 Diálogo respetuoso, roles y toma de acuerdos',
        '2:15 Conclusiones clave para aplicar en comunidad'
      ]
    };
  }

  if (domain === 'ciencias' && (norm.includes('químic') || norm.includes('quimic') || norm.includes('materia') || norm.includes('físic') || norm.includes('fisic'))) {
    return {
      videoId: 'swcjamDFsn0',
      fallbackVideoIds: ['3y0dPYDLXPY'],
      title: `La Materia y sus Propiedades (${cleanSubject})`,
      channelTitle: 'Happy Learning Español',
      searchQuery,
      keyMoments: [
        '0:35 Concepto base de la materia con ejemplos cotidianos',
        '1:45 Propiedades generales y específicas paso a paso',
        '2:30 Resumen visual para repasar antes del examen'
      ]
    };
  }

  if (domain === 'ciencias') {
    return {
      videoId: '3y0dPYDLXPY',
      fallbackVideoIds: ['vrZIYVjR0js', 'ru6rZNQg3eM', 'swcjamDFsn0'],
      title: `Ecosistemas y Procesos Naturales (${cleanSubject})`,
      channelTitle: 'Happy Learning Español',
      searchQuery,
      keyMoments: [
        '0:30 Componentes principales explicados visualmente',
        '1:25 Cómo se relacionan los elementos entre sí',
        '2:15 Ideas clave para responder tu examen'
      ]
    };
  }

  if (domain === 'espanol') {
    return {
      videoId: 'B-Gt430Y-GY',
      fallbackVideoIds: ['aA-O5WW6dRQ'],
      title: `Comprensión Lectora y Estructura Narrativa (${cleanSubject})`,
      channelTitle: 'YouTube Educativo',
      searchQuery,
      keyMoments: [
        '0:40 Identificación rápida de las partes e ideas clave del texto',
        '1:50 Ejemplos prácticos paso a paso',
        '2:40 Trucos para evitar errores en lectura'
      ]
    };
  }

  return {
    videoId: 'bhGa-GNlBT0',
    title: `Resolución de Problemas y Ecuaciones Paso a Paso (${cleanSubject})`,
    channelTitle: 'Daniel Carreón',
    searchQuery,
    keyMoments: [
      '0:30 Regla visual inicial para no saturar la memoria',
      '1:15 Ejemplo guiado en cámara lenta paso a paso',
      '2:20 Verificación final antes de marcar la respuesta'
    ]
  };
}

/**
 * Extrae el perfil psicopedagógico en modo 100% SOLO LECTURA desde el expediente PIAR
 * o desde el perfil Universitario registrado en Aula IA. Nunca muta el objeto original.
 */
export function extractStudentPedagogicalProfile(piar) {
  const data = piar?.data || {};

  if (isUniversityStudent(piar)) {
    const up = data.universityProfile || {};
    const nombreCompleto =
      piar?.nombre ||
      data?.estudianteNombre ||
      `${up.nombres || ''} ${up.apellidos || ''}`.trim() ||
      'Estudiante Universitario';
    const edad = up.edad || '20';
    const facultad = up.facultad?.trim() || '';
    const programaAcademico = up.programaAcademico?.trim() || 'Programa Universitario';
    const semestre = up.semestre?.trim() || '1° Semestre';
    const modalidad = up.modalidad?.trim() || 'Presencial';
    const grado = piar?.grado || buildUniversityGradeLabel(semestre, programaAcademico);
    const numeroIdentificacion = up.numeroIdentificacion || '';
    const institucionEducativa = up.universidad?.trim() || 'Institución de Educación Superior';

    const estiloAprendizaje =
      up.estiloAprendizaje?.trim() ||
      'Aprendizaje autónomo apoyado en organizadores visuales, casos aplicados y síntesis paso a paso.';
    const fortalezasUniversitarias =
      up.fortalezas?.trim() || 'Motivación académica y disposición para el trabajo práctico guiado.';
    const necesidadesApoyo =
      up.necesidadesApoyo?.trim() ||
      'Requiere estructuración clara de contenidos densos, ejemplos aplicados y retroalimentación oportuna.';
    const compromisosAula =
      up.acuerdosAcompanamiento?.trim() ||
      'Acompañamiento docente con rúbricas claras, recursos multimedia y evaluación formativa.';

    const caracteristicas = [
      `Programa: ${programaAcademico} (${semestre} · ${modalidad}).`,
      up.estiloAprendizaje?.trim() ? `Estilo de aprendizaje: ${up.estiloAprendizaje.trim()}.` : '',
      up.fortalezas?.trim() ? `Fortalezas: ${up.fortalezas.trim()}.` : '',
      up.necesidadesApoyo?.trim() ? `Necesidades de apoyo: ${up.necesidadesApoyo.trim()}.` : ''
    ]
      .filter(Boolean)
      .join(' ');

    const ajustesPorArea = Array.isArray(up.materias)
      ? up.materias
          .filter((m) => m?.asignatura?.trim())
          .map((m) => {
            const asignaturaName = m.asignatura.trim();
            const objetivosText =
              m.objetivos?.trim() ||
              `Dominar los conceptos fundamentales y aplicaciones prácticas de ${asignaturaName}.`;
            const barrerasText =
              m.barreras?.trim() ||
              necesidadesApoyo;
            const ajustesText =
              m.ajustes?.trim() ||
              'Síntesis conceptual estructurada, cápsulas de audio y casos prácticos guiados (DUA universitario).';
            const evaluacionText =
              m.evaluacion?.trim() ||
              'Evaluación formativa por casos aplicados con retroalimentación argumentada.';

            const lowerB = `${barrerasText} ${necesidadesApoyo} ${estiloAprendizaje}`.toLowerCase();
            let carenciaInferida = 'Organización Conceptual y Aplicación Práctica (Perfil Universitario)';
            if (lowerB.includes('atención') || lowerB.includes('tdah') || lowerB.includes('concentra') || lowerB.includes('distra')) {
              carenciaInferida = 'Atención Sostenida y Gestión de Carga Cognitiva (Perfil Universitario)';
            } else if (lowerB.includes('lect') || lowerB.includes('escri') || lowerB.includes('redac') || lowerB.includes('text')) {
              carenciaInferida = 'Comprensión de Lectura Académica y Síntesis (Perfil Universitario)';
            } else if (lowerB.includes('matem') || lowerB.includes('cálcul') || lowerB.includes('algorit') || lowerB.includes('lógic')) {
              carenciaInferida = 'Razonamiento Formal y Secuenciación de Procedimientos (Perfil Universitario)';
            }

            return {
              area: asignaturaName,
              asignatura: asignaturaName,
              trimestre: semestre,
              docente: 'Docente Universitario',
              objetivos: objetivosText,
              barreras: barrerasText,
              ajustes: ajustesText,
              evaluacion: evaluacionText,
              carenciaDetectadaPorIa: carenciaInferida,
              temaExtraidoPorIa: objetivosText.replace(/\.$/, '')
            };
          })
      : [];

    let filledSignals = 0;
    const hasIdentity = Boolean(up.nombres?.trim() || up.apellidos?.trim() || up.numeroIdentificacion?.trim());
    const hasAcademic = Boolean(up.programaAcademico?.trim() && up.semestre?.trim());
    const hasInstitution = Boolean(up.universidad?.trim());
    const hasLearningProfile = Boolean(up.estiloAprendizaje?.trim() || up.fortalezas?.trim());
    const hasSupportNeeds = Boolean(up.necesidadesApoyo?.trim());
    const hasAreas = ajustesPorArea.length > 0;
    const hasAgreements = Boolean(up.acuerdosAcompanamiento?.trim());

    if (hasIdentity) filledSignals += 2;
    if (hasAcademic) filledSignals += 2;
    if (hasInstitution) filledSignals += 1;
    if (hasLearningProfile) filledSignals += 1;
    if (hasSupportNeeds) filledSignals += 1;
    if (hasAreas) filledSignals += 2;
    if (hasAgreements) filledSignals += 1;
    const realCompleteness = Math.min(100, Math.round((filledSignals / 10) * 100));
    const contextCompleteness = Math.min(100, Math.max(60, realCompleteness));

    return {
      piarId: piar?.id || 'uni-demo',
      isUniversity: true,
      studentOrigin: 'university',
      nombreCompleto,
      primerNombre: nombreCompleto.split(' ')[0] || 'Estudiante',
      edad,
      grado,
      facultad,
      programaAcademico,
      semestre,
      modalidad,
      numeroIdentificacion,
      institucionEducativa,
      docentesEquipo: 'Docente Universitario · Aula IA',
      diagnosticoSalud: necesidadesApoyo,
      tratamientoMedico: 'No aplica (Perfil Universitario)',
      terapiasActivas: [],
      productosApoyo: estiloAprendizaje,
      apoyoFamiliar: 'Estudio autónomo y tutoría universitaria',
      observacionesTrayectoria: `${programaAcademico} · ${semestre} (${modalidad})`,
      programasComplementarios: '',
      estiloAprendizaje,
      fortalezasUniversitarias,
      necesidadesApoyo,
      caracteristicas,
      ajustesPorArea,
      pmiRecomendaciones: [],
      compromisosAula,
      actividadesHogar: [],
      contextCompleteness,
      realCompleteness,
      realDataFlags: {
        hasIdentity,
        hasHealthInfo: hasSupportNeeds,
        hasFamilyOrHistory: hasAcademic,
        hasCharacteristics: hasLearningProfile || hasSupportNeeds,
        hasAreas,
        hasPmi: false,
        hasAgreements
      }
    };
  }

  const gen1 = data?.anexo1?.general || {};
  const est = data?.anexo1?.estudiante || {};
  const salud = data?.anexo1?.salud || {};
  const hogar = data?.anexo1?.hogar || {};
  const trayectoria = data?.anexo1?.trayectoria || {};
  const inst1 = data?.anexo1?.institucion || {};
  const anexo2 = data?.anexo2 || {};
  const anexo3 = data?.anexo3 || {};

  const nombreCompleto =
    piar?.nombre ||
    data?.estudianteNombre ||
    `${est.nombres || ''} ${est.apellidos || ''}`.trim() ||
    'Estudiante';

  const edad = est.edad || '12';
  const grado = piar?.grado || est.gradoAspirado || anexo2?.general?.grado || 'Secundaria';
  const numeroIdentificacion = est.numeroIdentificacion || '1000000000';

  const diagnosticoSalud =
    salud.diagnosticoMedico === 'SI' && salud.diagnosticoCual
      ? salud.diagnosticoCual
      : 'Ritmo y estilo de aprendizaje particular en observación pedagógica';

  const tratamientoMedico =
    salud.tratamientoMedico === 'SI' && salud.tratamientoCual
      ? `${salud.tratamientoCual}${salud.medicamentosFrecuencia ? ` (${salud.medicamentosFrecuencia})` : ''}`
      : 'Sin medicación clínica reportada';

  const terapiasActivas = Array.isArray(salud.terapias)
    ? salud.terapias.filter((t) => t?.cual?.trim()).map((t) => `${t.cual} (${t.frecuencia || 'Periódica'})`)
    : [];

  const productosApoyo =
    salud.productosApoyo === 'SI' && salud.productosApoyoCuales
      ? salud.productosApoyoCuales
      : 'Apoyos visuales y tecnológicos en aula';

  const caracteristicas =
    anexo2.caracteristicasEstudiante?.trim() ||
    'Estudiante receptivo a explicaciones visuales y ejemplos concretos conectados con su cotidianidad. Requiere fragmentación de instrucciones extensas en pasos cortos y verificables.';

  const ajustesPorArea = Array.isArray(anexo2.ajustesRazonables)
    ? anexo2.ajustesRazonables
        .filter((a) => a?.area || a?.barreras || a?.ajustes || a?.objetivos)
        .map((a) => {
          const areaName = a.area || 'General';
          const asignaturaName = a.asignatura || areaName;
          const trimestreName = a.trimestre || 'Primer Trimestre';
          const docenteArea = a.docente || anexo2?.general?.docentesElaboran || 'Docente de Área';
          const objetivosText =
            a.objetivos?.trim() ||
            `Alcanzar los desempeños esenciales de ${asignaturaName} con andamiaje visual y secuencial.`;
          const barrerasText =
            a.barreras?.trim() ||
            'Sobrecarga en textos densos o instrucciones múltiples simultáneas.';
          const ajustesText =
            a.ajustes?.trim() ||
            'Uso de organizadores gráficos, cápsulas de audio y evaluación segmentada.';
          const evaluacionText =
            a.evaluacion?.trim() ||
            'Evaluación formativa por micro-retos con retroalimentación inmediata.';

          // El Agente IA deduce automáticamente el tipo de carencia a partir de las barreras y características del PIAR
          const lowerB = `${barrerasText} ${caracteristicas} ${diagnosticoSalud}`.toLowerCase();
          let carenciaInferida = 'Metodológica (Secuenciación de pasos y organización ejecutiva)';
          if (lowerB.includes('atención') || lowerB.includes('tdah') || lowerB.includes('distra') || lowerB.includes('larg')) {
            carenciaInferida = 'Atención Sostenida y Memoria de Trabajo (Detectada en Anexo 1 y 2)';
          } else if (lowerB.includes('escri') || lowerB.includes('lect') || lowerB.includes('text') || lowerB.includes('idea')) {
            carenciaInferida = 'Procesamiento Lector y Estructuración de Ideas (Detectada en Anexo 2)';
          } else if (lowerB.includes('impulsiv') || lowerB.includes('regla') || lowerB.includes('motiv')) {
            carenciaInferida = 'Autorregulación y Control Ejecutivo Paso a Paso (Detectada en Anexo 2)';
          }

          return {
            area: areaName,
            asignatura: asignaturaName,
            trimestre: trimestreName,
            docente: docenteArea,
            objetivos: objetivosText,
            barreras: barrerasText,
            ajustes: ajustesText,
            evaluacion: evaluacionText,
            carenciaDetectadaPorIa: carenciaInferida,
            temaExtraidoPorIa: objetivosText.replace(/\.$/, '')
          };
        })
    : [];

  const pmiRecomendaciones = Array.isArray(anexo2.pmiRecomendaciones)
    ? anexo2.pmiRecomendaciones
        .filter((r) => r?.acciones?.trim() || r?.estrategias?.trim())
        .map((r) => ({
          actor: r.actor || 'Actor Institucional',
          acciones: r.acciones?.trim() || '',
          estrategias: r.estrategias?.trim() || ''
        }))
    : [];

  const compromisosAula =
    anexo3.compromisosAula?.trim() ||
    'Brindar instrucciones paso a paso, verificar comprensión y permitir apoyos multisensoriales.';

  const actividadesHogar = Array.isArray(anexo3.actividadesHogar)
    ? anexo3.actividadesHogar.filter((h) => h?.actividad?.trim())
    : [];

  const institucionEducativa =
    inst1.nombreIE || anexo2?.general?.institucion || anexo3?.general?.institucionSede || 'Institución Educativa';

  const docentesEquipo =
    anexo2?.general?.docentesElaboran || anexo3?.general?.docentesEquipo || gen1.nombreDiligencia || 'Equipo Docente PIAR';

  // Calcular nivel de mapeo de los 3 Anexos del PIAR
  let filledSignals = 0;
  const hasIdentity = Boolean(est.nombres || est.edad || est.numeroIdentificacion);
  const hasHealthInfo = Boolean(
    (salud.diagnosticoMedico === 'SI' && salud.diagnosticoCual?.trim()) ||
      terapiasActivas.length > 0 ||
      (salud.productosApoyo === 'SI' && salud.productosApoyoCuales?.trim())
  );
  const hasFamilyOrHistory = Boolean(
    hogar.nombreCuidador?.trim() ||
      hogar.personasConQuienVive?.trim() ||
      trayectoria.observaciones?.trim()
  );
  const hasCharacteristics = Boolean(anexo2.caracteristicasEstudiante?.trim());
  const hasAreas = ajustesPorArea.length > 0;
  const hasPmi = pmiRecomendaciones.length > 0;
  const hasAgreements = Boolean(anexo3.compromisosAula?.trim() || actividadesHogar.length > 0);

  if (hasIdentity) filledSignals += 2;
  if (hasHealthInfo) filledSignals += 1;
  if (hasFamilyOrHistory) filledSignals += 1;
  if (hasCharacteristics) filledSignals += 2;
  if (hasAreas) filledSignals += 2;
  if (hasPmi) filledSignals += 1;
  if (hasAgreements) filledSignals += 1;
  const realCompleteness = Math.min(100, Math.round((filledSignals / 10) * 100));
  const contextCompleteness = Math.min(100, Math.max(60, realCompleteness));

  return {
    piarId: piar?.id || 'demo',
    isUniversity: false,
    studentOrigin: 'piar',
    nombreCompleto,
    primerNombre: nombreCompleto.split(' ')[0] || 'Estudiante',
    edad,
    grado,
    numeroIdentificacion,
    institucionEducativa,
    docentesEquipo,
    diagnosticoSalud,
    tratamientoMedico,
    terapiasActivas,
    productosApoyo,
    apoyoFamiliar:
      hogar.personasConQuienVive ||
      (hogar.nombreCuidador ? `${hogar.nombreCuidador} (${hogar.parentescoCuidador || 'Acudiente'})` : 'Núcleo familiar'),
    observacionesTrayectoria:
      trayectoria.observaciones || 'Trayectoria académica en seguimiento continuo.',
    programasComplementarios: trayectoria.programasCuales || '',
    caracteristicas,
    ajustesPorArea,
    pmiRecomendaciones,
    compromisosAula,
    actividadesHogar,
    contextCompleteness,
    realCompleteness,
    realDataFlags: {
      hasIdentity,
      hasHealthInfo,
      hasFamilyOrHistory,
      hasCharacteristics,
      hasAreas,
      hasPmi,
      hasAgreements
    }
  };
}

/**
 * Construye el prompt estructurado para Gemini API cruzando el perfil del PIAR con la evidencia de clase.
 */

export function computePiarAnalysisFingerprint(piar) {
  const data = piar?.data || {};
  const payload = JSON.stringify({
    studentOrigin: data?.studentOrigin || 'piar',
    nombre: piar?.nombre || data?.estudianteNombre || '',
    grado: piar?.grado || data?.grado || '',
    anexo1: data?.anexo1 || null,
    anexo2: data?.anexo2 || null,
    anexo3: data?.anexo3 || null,
    universityProfile: data?.universityProfile || null
  });
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fp_${(hash >>> 0).toString(36)}_${payload.length}`;
}
