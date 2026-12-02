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
});
