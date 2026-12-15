import { describe, it, expect } from 'vitest';
import {
  extractYoutubeVideoId,
  sanitizeQuizQuestions,
  sanitizeInfographic,
  resolveSubjectDomain,
  buildDefaultYoutubeVideo,
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint,
  evaluateLocalStudyDocumentCoherence,
  analyzeStudentPiarWithGemini,
  analyzeUniversityStudyDocumentWithGemini,
  generateAdaptivePackageWithGemini,
  hydrateCoherentPackage
} from '../lib/piarAiEngine';
import { resolveConditionAdaptationGuide } from '../lib/studentConditions';
import { buildFallbackInfographic } from '../lib/ai/domainFallbacks';

describe('piarAiEngine barrel & modularized helpers', () => {
  it('preserves all 11 public exports from the barrel', () => {
    expect(typeof extractYoutubeVideoId).toBe('function');
    expect(typeof sanitizeQuizQuestions).toBe('function');
    expect(typeof resolveSubjectDomain).toBe('function');
    expect(typeof buildDefaultYoutubeVideo).toBe('function');
    expect(typeof extractStudentPedagogicalProfile).toBe('function');
    expect(typeof computePiarAnalysisFingerprint).toBe('function');
    expect(typeof evaluateLocalStudyDocumentCoherence).toBe('function');
    expect(typeof analyzeStudentPiarWithGemini).toBe('function');
    expect(typeof analyzeUniversityStudyDocumentWithGemini).toBe('function');
    expect(typeof generateAdaptivePackageWithGemini).toBe('function');
    expect(typeof hydrateCoherentPackage).toBe('function');
  });

  it('extracts YouTube video IDs from standard, short and embed URLs', () => {
    expect(extractYoutubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeVideoId('')).toBeNull();
  });

  it('resolves subject domains and builds deterministic PIAR fingerprints', () => {
    expect(resolveSubjectDomain('Matemáticas', 'Fracciones')).toBeTruthy();
    const samplePiar = {
      id: 'piar-1',
      nombre: 'Santiago Gómez',
      grado: '9°1',
      data: {
        anexo1: { estudiante: { nombres: 'Santiago', apellidos: 'Gómez', edad: '15' } },
        anexo2: { ajustesRazonables: [] },
        anexo3: {}
      }
    };
    const profile = extractStudentPedagogicalProfile(samplePiar);
    expect(profile.primerNombre).toBe('Santiago');
    const fp1 = computePiarAnalysisFingerprint(samplePiar);
    const fp2 = computePiarAnalysisFingerprint(samplePiar);
    expect(fp1).toBe(fp2);
  });

  it('sanitizes quiz questions safely', () => {
    const clean = sanitizeQuizQuestions([
      {
        question: '¿Cuánto es 2 + 2?',
        options: ['3', '4', '5', '6'],
        correctIndex: 1,
        explanation: '2 + 2 = 4'
      }
    ]);
    expect(clean).toHaveLength(1);
    expect(clean[0].correctIndex).toBe(1);
  });

  it('falls back to trimestres[] values in extractStudentPedagogicalProfile for school and university PIARs', () => {
    const schoolStudent = {
      id: 'stu-school-trim',
      area: 'school',
      full_name: 'Ana Pérez',
      academic_label: 'Grado 6°',
      profile_data: {}
    };
    const latestSchoolPiar = {
      id: 'piar-school-trim',
      data: {
        anexo2: {
          ajustesRazonables: [
            {
              area: 'Matemáticas',
              asignatura: 'Aritmética',
              trimestres: [
                {
                  trimestre: 'Primer Trimestre',
                  objetivos: 'Resolver sumas con apoyo visual',
                  barreras: 'Fatiga lectora en enunciados largos',
                  ajustes: 'Guías con pictogramas',
                  evaluacion: 'Micro-retos guiados'
                },
                {
                  trimestre: 'Segundo Trimestre',
                  objetivos: 'Aplicar multiplicaciones básicas',
                  barreras: '',
                  ajustes: 'Tablas visuales',
                  evaluacion: 'Rúbrica formativa'
                }
              ]
            }
          ]
        }
      }
    };

    const schoolProfile = extractStudentPedagogicalProfile(schoolStudent, latestSchoolPiar);
    expect(schoolProfile.ajustesPorArea).toHaveLength(1);
    expect(schoolProfile.ajustesPorArea[0].objetivos).toBe(
      'Resolver sumas con apoyo visual | Aplicar multiplicaciones básicas'
    );
    expect(schoolProfile.ajustesPorArea[0].barreras).toBe('Fatiga lectora en enunciados largos');
    expect(schoolProfile.ajustesPorArea[0].ajustes).toBe('Guías con pictogramas | Tablas visuales');
    expect(schoolProfile.ajustesPorArea[0].evaluacion).toBe('Micro-retos guiados | Rúbrica formativa');

    const uniStudent = {
      id: 'stu-uni-trim',
      area: 'university',
      full_name: 'Luis Mora',
      academic_label: '3° Semestre · Ingeniería',
      profile_data: {
        programaAcademico: 'Ingeniería',
        semestre: '3° Semestre'
      }
    };
    const latestUniPiar = {
      id: 'piar-uni-trim',
      data: {
        anexo2: {
          ajustesRazonables: [
            {
              area: 'Cálculo I',
              trimestres: [
                {
                  objetivos: 'Interpretar límites gráficos',
                  barreras: 'Sobrecarga simbólica',
                  ajustes: 'Mapas paso a paso',
                  evaluacion: 'Casos aplicados'
                }
              ]
            }
          ]
        }
      }
    };

    const uniProfile = extractStudentPedagogicalProfile(uniStudent, latestUniPiar);
    expect(uniProfile.ajustesPorArea).toHaveLength(1);
    expect(uniProfile.ajustesPorArea[0].objetivos).toBe('Interpretar límites gráficos');
    expect(uniProfile.ajustesPorArea[0].barreras).toBe('Sobrecarga simbólica');
    expect(uniProfile.ajustesPorArea[0].ajustes).toBe('Mapas paso a paso');
    expect(uniProfile.ajustesPorArea[0].evaluacion).toBe('Casos aplicados');
  });

  it('extracts condicionEstudiante, informacionEstudiante, and conditionGuide for TEA & Mild Intellectual Disability and falls back to necesidadesApoyo', () => {
    const teaUniStudent = {
      id: 'stu-uni-tea',
      area: 'university',
      full_name: 'Sofía Castro',
      profile_data: {
        programaAcademico: 'Psicología',
        semestre: '2° Semestre',
        condicionEstudiante: 'Trastorno del espectro autista (TEA)',
        informacionEstudiante: 'Prefiere instrucciones literales y anticipación de cambios.'
      }
    };
    const teaProfile = extractStudentPedagogicalProfile(teaUniStudent);
    expect(teaProfile.condicionEstudiante).toBe('Trastorno del espectro autista (TEA)');
    expect(teaProfile.informacionEstudiante).toBe(
      'Prefiere instrucciones literales y anticipación de cambios.'
    );
    expect(teaProfile.conditionGuide).toBeDefined();
    expect(teaProfile.conditionGuide.isBase).toBe(true);
    expect(teaProfile.conditionGuide.summaryDirective).toMatch(/literal/i);
    expect(teaProfile.conditionGuide.infographicDirective).toMatch(/paso a paso/i);

    const mildIdSchoolStudent = {
      id: 'stu-school-id',
      area: 'school',
      full_name: 'Mateo Ríos',
      profile_data: {
        condicionEstudiante: 'Trastorno de discapacidad intelectual leve',
        informacionEstudiante: 'Se beneficia de ejemplos concretos de la vida diaria.'
      }
    };
    const mildIdProfile = extractStudentPedagogicalProfile(mildIdSchoolStudent);
    expect(mildIdProfile.condicionEstudiante).toBe('Trastorno de discapacidad intelectual leve');
    expect(mildIdProfile.informacionEstudiante).toBe(
      'Se beneficia de ejemplos concretos de la vida diaria.'
    );
    expect(mildIdProfile.conditionGuide.isBase).toBe(true);
    expect(mildIdProfile.conditionGuide.summaryDirective).toMatch(/frases cortas/i);
    expect(mildIdProfile.conditionGuide.quizDirective).toMatch(/una idea/i);

    const legacyUniStudent = {
      id: 'stu-uni-legacy',
      area: 'university',
      full_name: 'Carlos Legado',
      profile_data: {
        programaAcademico: 'Derecho',
        semestre: '4° Semestre',
        necesidadesApoyo: 'Requiere esquemas visuales y tiempo adicional en lectura.'
      }
    };
    const legacyProfile = extractStudentPedagogicalProfile(legacyUniStudent);
    expect(legacyProfile.condicionEstudiante).toBe('');
    expect(legacyProfile.informacionEstudiante).toBe(
      'Requiere esquemas visuales y tiempo adicional en lectura.'
    );
    expect(legacyProfile.conditionGuide).toBeDefined();
    expect(legacyProfile.conditionGuide.summaryDirective).toContain(
      'Requiere esquemas visuales y tiempo adicional en lectura.'
    );
  });

  it('preserves optional unitRef in sanitizeQuizQuestions', () => {
    const clean = sanitizeQuizQuestions([
      {
        id: 'q1',
        unitRef: '  Unidad 2  ',
        question: '¿Qué principio se estudió en la unidad 2?',
        options: ['Principio A', 'Principio B', 'Principio C', 'Principio D'],
        correctIndex: 0
      },
      {
        id: 'q2',
        question: 'Pregunta sin unidad',
        options: ['Sí', 'No'],
        correctIndex: 1
      }
    ]);
    expect(clean).toHaveLength(2);
    expect(clean[0].unitRef).toBe('Unidad 2');
    expect(clean[1].unitRef).toBe('');
  });

  it('builds and sanitizes infographics with guaranteed valid structure', () => {
    const guide = resolveConditionAdaptationGuide(
      'Trastorno del espectro autista (TEA)',
      'Usa apoyos paso a paso'
    );
    const fallback = buildFallbackInfographic({
      profile: { conditionGuide: guide, primerNombre: 'Sofía' },
      subject: 'Biología',
      topic: 'La Célula',
      slides: [
        { title: '1. Membrana', content: 'Protege la célula', bullets: ['Capa externa'], keyTakeaway: 'Barrera selectiva' },
        { title: '2. Citoplasma', content: 'Sostiene organelos', bullets: ['Medio interno'], keyTakeaway: 'Espacio activo' },
        { title: '3. Núcleo', content: 'Guarda el ADN', bullets: ['Control genético'], keyTakeaway: 'Centro de mando' }
      ],
      unitLabels: ['Unidad 1', 'Unidad 2']
    });

    expect(fallback.title).toBeTruthy();
    expect(fallback.sections.length).toBeGreaterThanOrEqual(3);
    expect(fallback.visualFlow.length).toBeGreaterThanOrEqual(3);
    expect(fallback.conditionBadge).toContain('TEA');
    expect(fallback.takeaway).toBeTruthy();

    const sanitizedFromMalformed = sanitizeInfographic({ title: 'Infografía rota', sections: [] }, fallback);
    expect(sanitizedFromMalformed.title).toBe('Infografía rota');
    expect(sanitizedFromMalformed.sections.length).toBeGreaterThanOrEqual(3);
    expect(sanitizedFromMalformed.visualFlow.length).toBeGreaterThanOrEqual(3);
    expect(sanitizedFromMalformed.takeaway).toBe(fallback.takeaway);
  });

  it('incorporates conditionGuide cues and adaptationRationale in buildDefaultYoutubeVideo while staying backward compatible', () => {
    const legacyVideo = buildDefaultYoutubeVideo('Matemáticas', 'Fracciones');
    expect(legacyVideo.videoId).toBeTruthy();
    expect(legacyVideo.searchQuery).toContain('Fracciones');

    const teaGuide = resolveConditionAdaptationGuide(
      'Trastorno del espectro autista (TEA)',
      'Evitar estímulos rápidos'
    );
    const adaptedVideo = buildDefaultYoutubeVideo('Matemáticas', 'Fracciones', teaGuide);
    expect(adaptedVideo.videoId).toBe(legacyVideo.videoId);
    expect(adaptedVideo.searchQuery).toMatch(/paso a paso|visual|clara/i);
    expect(adaptedVideo.adaptationRationale).toBeTruthy();
    expect(adaptedVideo.adaptationRationale).toMatch(/TEA|literal|secuencia|pausados/i);
  });

  it('hydrateCoherentPackage attaches a valid fallback infographic to legacy packages and sets hasNativeInfographic: false', () => {
    const legacyPkg = {
      id: 'pkg-legacy-1',
      subject: 'Matemáticas',
      topic: 'Fracciones',
      studentFirstName: 'Mateo',
      slides: [
        { title: '1. ¿Qué es una fracción?', content: 'Parte de un todo', bullets: ['Numerador', 'Denominador'], keyTakeaway: 'Partes iguales' },
        { title: '2. Cómo representarla', content: 'Dibuja un círculo', bullets: ['Divide', 'Colorea'], keyTakeaway: 'Apoyo visual' },
        { title: '3. Suma homogénea', content: 'Suma numeradores', bullets: ['Mismo denominador'], keyTakeaway: 'Conserva la base' }
      ],
      audioCapsule: { segments: [{ id: 1, text: 'Hola' }, { id: 2, text: 'Fracciones paso a paso' }] },
      youtubeVideo: { videoId: 'bhGa-GNlBT0', title: 'Fracciones' }
    };

    const hydrated = hydrateCoherentPackage(legacyPkg);
    expect(hydrated.hasNativeInfographic).toBe(false);
    expect(hydrated.infographic).toBeDefined();
    expect(hydrated.infographic.title).toBeTruthy();
    expect(hydrated.infographic.sections.length).toBeGreaterThanOrEqual(3);
    expect(hydrated.infographic.visualFlow.length).toBeGreaterThanOrEqual(3);
    expect(hydrated.infographic.takeaway).toBeTruthy();
  });

  it('hydrateCoherentPackage preserves hasNativeInfographic: true when package already has a native infographic', () => {
    const nativePkg = {
      id: 'pkg-native-1',
      subject: 'Biología',
      topic: 'Ecosistemas',
      studentFirstName: 'Ana',
      hasNativeInfographic: true,
      slides: [
        { title: '1. Factores bióticos', content: 'Seres vivos', bullets: ['Plantas', 'Animales'] },
        { title: '2. Factores abióticos', content: 'Elementos sin vida', bullets: ['Luz', 'Agua'] },
        { title: '3. Cadena trófica', content: 'Flujo de energía', bullets: ['Productores', 'Consumidores'] }
      ],
      audioCapsule: { segments: [{ id: 1, text: 'Hola' }, { id: 2, text: 'Ecosistemas' }] },
      youtubeVideo: { videoId: '3y0dPYDLXPY', title: 'Ecosistemas' },
      infographic: {
        title: 'Infografía Nativa: Ecosistemas',
        subtitle: 'Resumen visual adaptado',
        conditionBadge: 'Trastorno del espectro autista (TEA)',
        layoutStyle: 'structured_steps',
        keyConcept: 'Interacción entre seres vivos y su entorno.',
        sections: [
          { number: 1, unitRef: 'Unidad 1', icon: '🌿', heading: 'Bióticos', summary: 'Seres vivos', bulletPoints: ['Plantas'], visualCue: 'Icono hoja' },
          { number: 2, unitRef: 'Unidad 1', icon: '☀️', heading: 'Abióticos', summary: 'Medio físico', bulletPoints: ['Luz'], visualCue: 'Icono sol' },
          { number: 3, unitRef: 'Unidad 2', icon: '🔄', heading: 'Relaciones', summary: 'Flujo de energía', bulletPoints: ['Cadenas'], visualCue: 'Flechas' }
        ],
        visualFlow: ['Observar componentes', 'Distinguir bióticos y abióticos', 'Conectar la cadena trófica'],
        takeaway: 'Todo ecosistema equilibra vida y entorno.'
      }
    };

    const hydrated = hydrateCoherentPackage(nativePkg);
    expect(hydrated.hasNativeInfographic).toBe(true);
    expect(hydrated.infographic.title).toBe('Infografía Nativa: Ecosistemas');
    expect(hydrated.infographic.sections).toHaveLength(3);
    expect(hydrated.infographic.sections[2].unitRef).toBe('Unidad 2');
  });
});
