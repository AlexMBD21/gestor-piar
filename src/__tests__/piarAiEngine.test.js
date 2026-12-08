import { describe, it, expect } from 'vitest';
import {
  extractYoutubeVideoId,
  sanitizeQuizQuestions,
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
});
