import {
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint
} from './pedagogicalProfile';
import {
  invokeSecureGeminiFunction,
  invokeVercelGeminiApi,
  invokeDirectGeminiFallback
} from './geminiTransport';

export function sanitizeStringList(list, maxItems = 4) {
  return (Array.isArray(list) ? list : [])
    .map((item) => String(item ?? '').trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function isValidPiarAnalysis(parsed) {
  return (
    parsed &&
    typeof parsed === 'object' &&
    typeof parsed.resumenEjecutivo === 'string' &&
    parsed.resumenEjecutivo.trim().length >= 20
  );
}

function buildPiarAnalysisPrompt(piar, profile, latestLinkedPiar = null) {
  if (profile.isUniversity) {
    const realSubjects =
      profile.ajustesPorArea.length > 0
        ? profile.ajustesPorArea
            .map(
              (a) =>
                `- ${a.asignatura}: Meta="${a.objetivos}" | Barrera="${a.barreras}" | Apoyo="${a.ajustes}"`
            )
            .join('\n')
        : 'Sin asignaturas registradas aún';

    return `Eres un asesor pedagógico experto en Educación Superior Inclusiva y Diseño Universal para el Aprendizaje (DUA Universitario).
Analiza el PERFIL UNIVERSITARIO REAL del estudiante y devuelve un resumen ejecutivo claro, conciso y accionable para que el docente universitario comprenda en 10 segundos cómo acompañar al estudiante.

REGLAS ESTRICTAS:
1. Basa tu análisis EXCLUSIVAMENTE en los datos reales proporcionados abajo. No hables de PIAR escolar ni de acudientes.
2. NUNCA inventes diagnósticos médicos ni barreras que no estén escritas.
3. Si faltan campos importantes (ej. estilo de aprendizaje o asignaturas), menciónalo constructivamente en "alertasPrioritarias".
4. Escribe en español profesional, claro y directo.
5. Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "resumenEjecutivo": "2 a 3 oraciones claras sintetizando el perfil universitario actual y su foco de acompañamiento.",
  "fortalezas": ["Máximo 3 puntos breves con fortalezas o recursos académicos del estudiante"],
  "barrerasClave": ["Máximo 3 barreras o retos académicos detectados en el perfil"],
  "estrategiasAula": ["Máximo 3 acciones concretas y aplicables en clase universitaria o tutoría"],
  "alertasPrioritarias": ["Máximo 3 campos útiles por completar en el perfil universitario (vacío [] si está completo)"],
  "acuerdoHogar": "1 oración breve sobre los acuerdos de estudio autónomo y acompañamiento docente."
}

PERFIL UNIVERSITARIO REAL:
- Nombre: ${profile.nombreCompleto}
- Edad: ${profile.edad || 'No registrada'} | Programa: ${profile.programaAcademico} | Semestre: ${profile.semestre} | Modalidad: ${profile.modalidad}
- Universidad: ${profile.institucionEducativa}
- Estilo de aprendizaje: ${profile.estiloAprendizaje}
- Fortalezas: ${profile.fortalezasUniversitarias}
- Necesidades de apoyo: ${profile.necesidadesApoyo}
- Acuerdos de acompañamiento: ${profile.compromisosAula}
- Asignaturas registradas (${profile.ajustesPorArea.length}):
${realSubjects}`;
  }

  const data = latestLinkedPiar?.data || piar?.data || {};
  const est = data?.anexo1?.estudiante || {};
  const salud = data?.anexo1?.salud || {};
  const hogar = data?.anexo1?.hogar || {};
  const trayectoria = data?.anexo1?.trayectoria || {};
  const anexo2 = data?.anexo2 || {};
  const anexo3 = data?.anexo3 || {};

  const realSalud =
    salud.diagnosticoMedico === 'SI' && salud.diagnosticoCual?.trim()
      ? salud.diagnosticoCual.trim()
      : 'No diligenciado en Anexo 1';
  const realTratamiento =
    salud.tratamientoMedico === 'SI' && salud.tratamientoCual?.trim()
      ? salud.tratamientoCual.trim()
      : 'No diligenciado';
  const realTerapias =
    profile.terapiasActivas.length > 0 ? profile.terapiasActivas.join('; ') : 'Ninguna reportada';
  const realApoyos =
    salud.productosApoyo === 'SI' && salud.productosApoyoCuales?.trim()
      ? salud.productosApoyoCuales.trim()
      : 'No diligenciado';
  const realHogar =
    [hogar.personasConQuienVive, hogar.nombreCuidador].filter(Boolean).join(' · ') ||
    'No diligenciado en Anexo 1';
  const realTrayectoria = trayectoria.observaciones?.trim() || 'No diligenciado en Anexo 1';
  const realCaracteristicas =
    anexo2.caracteristicasEstudiante?.trim() || 'No diligenciado en Anexo 2';
  const realCompromisos = anexo3.compromisosAula?.trim() || 'No diligenciado en Anexo 3';
  const realAreas =
    profile.ajustesPorArea.length > 0
      ? profile.ajustesPorArea
          .map(
            (a) =>
              `- ${a.area}${a.asignatura && a.asignatura !== a.area ? ` (${a.asignatura})` : ''}: Objetivo="${a.objetivos}" | Barrera="${a.barreras}" | Ajuste="${a.ajustes}"`
          )
          .join('\n')
      : 'Sin áreas diligenciadas en Anexo 2';

  return `Eres un psicopedagogo experto en inclusión educativa colombiana (Decreto 1421 de 2017 - PIAR y DUA).
Analiza el expediente PIAR REAL del estudiante y devuelve un resumen ejecutivo claro, conciso y accionable para que el docente entienda en 10 segundos qué pasa con el estudiante y cómo acompañarlo.

REGLAS ESTRICTAS:
1. Basa tu análisis EXCLUSIVAMENTE en los datos reales proporcionados abajo.
2. NUNCA inventes diagnósticos médicos, terapias ni barreras que no estén escritos.
3. Si algún anexo clave está marcado como "No diligenciado", señálalo constructivamente en "alertasPrioritarias" para que el docente sepa qué completar.
4. Escribe en español claro, directo, empático y sin relleno.
5. Responde ÚNICAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "resumenEjecutivo": "2 a 3 oraciones claras sintetizando la situación actual del estudiante y su prioridad pedagógica.",
  "fortalezas": ["Máximo 3 puntos breves con fortalezas o recursos reales del estudiante/entorno"],
  "barrerasClave": ["Máximo 3 barreras principales detectadas en los anexos"],
  "estrategiasAula": ["Máximo 3 acciones concretas y prácticas para aplicar en clase"],
  "alertasPrioritarias": ["Máximo 3 alertas o campos importantes pendientes por diligenciar en el PIAR (vacío [] si todo está completo)"],
  "acuerdoHogar": "1 oración breve sobre el apoyo familiar registrado o recomendación para Anexo 3."
}

EXPEDIENTE PIAR REAL:
- Nombre: ${profile.nombreCompleto}
- Edad: ${est.edad || 'No registrada'} | Grado: ${profile.grado} | Institución: ${profile.institucionEducativa}
- Salud / Diagnóstico (Anexo 1): ${realSalud}
- Tratamiento médico: ${realTratamiento}
- Terapias activas: ${realTerapias}
- Productos de apoyo: ${realApoyos}
- Entorno familiar (Anexo 1): ${realHogar}
- Trayectoria educativa (Anexo 1): ${realTrayectoria}
- Características del estudiante (Anexo 2): ${realCaracteristicas}
- Áreas y ajustes razonables (Anexo 2, ${profile.ajustesPorArea.length} registradas):
${realAreas}
- Compromisos de aula / hogar (Anexo 3): ${realCompromisos}`;
}

function buildLocalPiarAnalysisFallback(piar, profile, latestLinkedPiar = null) {
  if (profile.isUniversity) {
    const up = piar?.profile_data || piar?.data?.universityProfile || {};
    const subjectsCount = profile.ajustesPorArea.length;
    const subjectNames = profile.ajustesPorArea
      .slice(0, 4)
      .map((a) => a.asignatura)
      .join(', ');

    const fortalezas = [];
    if (up.fortalezas?.trim()) fortalezas.push(up.fortalezas.trim());
    if (subjectsCount > 0) {
      fortalezas.push(
        `Registra ${subjectsCount} ${subjectsCount === 1 ? 'asignatura activa' : 'asignaturas activas'} (${subjectNames}${subjectsCount > 4 ? '…' : ''}).`
      );
    }
    if (up.estiloAprendizaje?.trim()) {
      fortalezas.push(`Estilo de aprendizaje identificado: ${up.estiloAprendizaje.trim()}.`);
    }
    if (fortalezas.length === 0) {
      fortalezas.push(`Perfil activo en ${profile.programaAcademico} (${profile.semestre}).`);
    }

    const barrerasClave = [];
    if (up.necesidadesApoyo?.trim()) barrerasClave.push(up.necesidadesApoyo.trim());
    profile.ajustesPorArea.slice(0, 2).forEach((a) => {
      if (a.barreras && a.barreras !== up.necesidadesApoyo?.trim()) {
        barrerasClave.push(`${a.asignatura}: ${a.barreras}`);
      }
    });
    if (barrerasClave.length === 0) {
      barrerasClave.push('Aún no se han registrado barreras específicas en el perfil universitario.');
    }

    const estrategiasAula = [];
    profile.ajustesPorArea.slice(0, 3).forEach((a) => {
      if (a.ajustes) estrategiasAula.push(`${a.asignatura}: ${a.ajustes}`);
    });
    if (estrategiasAula.length === 0) {
      estrategiasAula.push('Usar esquemas visuales, ejemplos aplicados de la carrera y evaluación por hitos.');
    }

    const alertasPrioritarias = [];
    if (!up.estiloAprendizaje?.trim()) {
      alertasPrioritarias.push('Completa el estilo de aprendizaje para afinar las diapositivas y cápsulas IA.');
    }
    if (!up.necesidadesApoyo?.trim()) {
      alertasPrioritarias.push('Registra las necesidades de apoyo o barreras observadas en clase.');
    }
    if (subjectsCount === 0) {
      alertasPrioritarias.push('Agrega al menos una asignatura universitaria para generar material adaptativo.');
    }

    return {
      resumenEjecutivo: `${profile.nombreCompleto} cursa ${profile.semestre} de ${profile.programaAcademico} (${profile.modalidad}) en ${profile.institucionEducativa}, con ${subjectsCount} ${subjectsCount === 1 ? 'asignatura registrada' : 'asignaturas registradas'} para acompañamiento DUA en el Aula IA.`,
      fortalezas: fortalezas.slice(0, 3),
      barrerasClave: barrerasClave.slice(0, 3),
      estrategiasAula: estrategiasAula.slice(0, 3),
      alertasPrioritarias: alertasPrioritarias.slice(0, 3),
      acuerdoHogar:
        up.acuerdosAcompanamiento?.trim() ||
        'Definir acuerdos de tutoría, entregas parciales y estudio autónomo con el estudiante.'
    };
  }

  const data = latestLinkedPiar?.data || piar?.data || {};
  const flags = profile.realDataFlags || {};
  const areasCount = profile.ajustesPorArea.length;
  const areaNames = profile.ajustesPorArea
    .slice(0, 4)
    .map((a) => a.area)
    .join(', ');

  const fortalezas = [];
  if (flags.hasAreas) {
    fortalezas.push(
      `Cuenta con ${areasCount} ${areasCount === 1 ? 'área planificada' : 'áreas planificadas'} en Anexo 2 (${areaNames}${areasCount > 4 ? '…' : ''}).`
    );
  }
  if (flags.hasHealthInfo && profile.terapiasActivas.length > 0) {
    fortalezas.push(`Recibe acompañamiento terapéutico activo: ${profile.terapiasActivas.slice(0, 2).join(', ')}.`);
  }
  if (flags.hasFamilyOrHistory && data?.anexo1?.hogar?.nombreCuidador) {
    fortalezas.push(`Acudiente identificado en Anexo 1: ${data.anexo1.hogar.nombreCuidador}.`);
  }
  if (fortalezas.length === 0) {
    fortalezas.push(`Expediente inicializado para Grado ${profile.grado}, listo para enriquecer con observaciones de aula.`);
  }

  const barrerasClave = [];
  profile.ajustesPorArea.slice(0, 3).forEach((a) => {
    if (a.barreras && !a.barreras.startsWith('Sobrecarga en textos densos')) {
      barrerasClave.push(`${a.area}: ${a.barreras}`);
    }
  });
  if (barrerasClave.length === 0 && flags.hasCharacteristics) {
    const charText =
      data?.anexo2?.caracteristicasEstudiante?.trim() || profile.caracteristicas?.trim() || '';
    if (charText) barrerasClave.push(charText.slice(0, 140));
  }
  if (barrerasClave.length === 0) {
    barrerasClave.push('Aún no se han descrito barreras específicas en el Anexo 2.');
  }

  const estrategiasAula = [];
  profile.ajustesPorArea.slice(0, 3).forEach((a) => {
    if (a.ajustes && !a.ajustes.startsWith('Uso de organizadores gráficos')) {
      estrategiasAula.push(`${a.area}: ${a.ajustes}`);
    }
  });
  if (estrategiasAula.length === 0) {
    estrategiasAula.push('Fragmentar instrucciones en pasos breves y verificar comprensión con ejemplos visuales.');
  }

  const alertasPrioritarias = [];
  if (!flags.hasHealthInfo) {
    alertasPrioritarias.push('Anexo 1: Sin diagnóstico clínico, terapias ni apoyos registrados.');
  }
  if (!flags.hasCharacteristics) {
    alertasPrioritarias.push('Anexo 2: Falta diligenciar las características psicopedagógicas del estudiante.');
  }
  if (!flags.hasAgreements) {
    alertasPrioritarias.push('Anexo 3: Aún no se registran compromisos de aula ni actividades con el hogar.');
  }

  const resumenEjecutivo = flags.hasCharacteristics
    ? `${profile.nombreCompleto} (Grado ${profile.grado}) registra perfil psicopedagógico en Anexo 2 y ${areasCount} ${areasCount === 1 ? 'área' : 'áreas'} con ajustes razonables. ${flags.hasHealthInfo ? `Reporta antecedente de salud/apoyo: ${profile.diagnosticoSalud}.` : 'No registra diagnóstico médico en Anexo 1.'}`
    : `${profile.nombreCompleto} (Grado ${profile.grado}) tiene ${areasCount} ${areasCount === 1 ? 'área registrada' : 'áreas registradas'} en su PIAR (${profile.realCompleteness}% de diligenciamiento real). Completar las características en Anexo 2 y acuerdos en Anexo 3 permitirá afinar el acompañamiento.`;

  const acuerdoHogar = flags.hasAgreements
    ? profile.compromisosAula
    : 'Pendiente acordar y registrar compromisos con la familia en el Anexo 3.';

  return {
    resumenEjecutivo,
    fortalezas: fortalezas.slice(0, 3),
    barrerasClave: barrerasClave.slice(0, 3),
    estrategiasAula: estrategiasAula.slice(0, 3),
    alertasPrioritarias: alertasPrioritarias.slice(0, 3),
    acuerdoHogar
  };
}

/**
 * Ejecuta bajo demanda el análisis psicopedagógico del expediente PIAR (Anexos 1, 2 y 3)
 * usando el Agente IA (Gemini) con respaldo local honesto si la IA no responde.
 */
export async function analyzeStudentPiarWithGemini(
  studentOrPiar,
  latestLinkedPiarOrOptions = null,
  optionsArg = {}
) {
  const isLegacyOptionsArg =
    latestLinkedPiarOrOptions &&
    typeof latestLinkedPiarOrOptions === 'object' &&
    'onProgress' in latestLinkedPiarOrOptions &&
    !('data' in latestLinkedPiarOrOptions) &&
    !('id' in latestLinkedPiarOrOptions);
  const latestLinkedPiar = isLegacyOptionsArg ? null : latestLinkedPiarOrOptions;
  const { onProgress = null } = isLegacyOptionsArg
    ? latestLinkedPiarOrOptions
    : optionsArg || {};

  const profile = extractStudentPedagogicalProfile(studentOrPiar, latestLinkedPiar);
  const fingerprint = computePiarAnalysisFingerprint(studentOrPiar, latestLinkedPiar);
  const promptText = buildPiarAnalysisPrompt(studentOrPiar, profile, latestLinkedPiar);

  onProgress?.('Analizando Anexos 1, 2 y 3 con el Agente IA...');
  const remote =
    (await invokeVercelGeminiApi(promptText, null, onProgress, isValidPiarAnalysis)) ||
    (await invokeSecureGeminiFunction(promptText, null, isValidPiarAnalysis)) ||
    (await invokeDirectGeminiFallback(promptText, null, onProgress, isValidPiarAnalysis));

  if (remote?.data) {
    return {
      resumenEjecutivo: String(remote.data.resumenEjecutivo || '').trim(),
      fortalezas: sanitizeStringList(remote.data.fortalezas, 3),
      barrerasClave: sanitizeStringList(remote.data.barrerasClave, 3),
      estrategiasAula: sanitizeStringList(remote.data.estrategiasAula, 3),
      alertasPrioritarias: sanitizeStringList(remote.data.alertasPrioritarias, 3),
      acuerdoHogar: String(remote.data.acuerdoHogar || '').trim(),
      analyzedAt: new Date().toISOString(),
      fingerprint,
      engineMode: 'gemini',
      model: remote.model || 'gemini'
    };
  }

  onProgress?.('Gemini no respondió; generando resumen directo desde los datos reales del PIAR...');
  const fallback = buildLocalPiarAnalysisFallback(studentOrPiar, profile, latestLinkedPiar);
  return {
    ...fallback,
    analyzedAt: new Date().toISOString(),
    fingerprint,
    engineMode: 'local',
    model: 'resumen-local'
  };
}
