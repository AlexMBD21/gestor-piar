import { describe, it, expect } from 'vitest';
import { getPackageGames } from '../lib/aulaGames';
import {
  computeGradeScale5,
  computeAttemptGradeScale5,
  formatGradeScale5,
  getQuestionPointValue,
  formatQuestionPointValue,
  getGradePerformanceLabel,
  computePackageMetrics
} from '../lib/aulaProgress';

describe('aulaProgress - Escala de calificación 0.0–5.0', () => {
  it('calcula computeGradeScale5 correctamente incluyendo casos borde', () => {
    expect(computeGradeScale5(5, 5)).toBe(5);
    expect(computeGradeScale5(4, 5)).toBe(4);
    expect(computeGradeScale5(3, 5)).toBe(3);
    expect(computeGradeScale5(0, 5)).toBe(0);
    expect(computeGradeScale5(2, 3)).toBe(3.3);
    expect(computeGradeScale5(0, 0)).toBe(0);
    expect(computeGradeScale5(NaN, 5)).toBe(0);
    expect(computeGradeScale5(7, 5)).toBe(5);
    expect(computeGradeScale5(-2, 5)).toBe(0);
    expect(computeGradeScale5(null, 5)).toBe(0);
    expect(computeGradeScale5(3, undefined)).toBe(0);
  });

  it('calcula computeAttemptGradeScale5 para intentos nuevos y heredados', () => {
    expect(computeAttemptGradeScale5({ gradeScale5: 4.5 })).toBe(4.5);
    expect(computeAttemptGradeScale5({ score: 4, totalQuestions: 5 })).toBe(4);
    expect(computeAttemptGradeScale5({ percentage: 80 })).toBe(4);
    expect(computeAttemptGradeScale5({ percentage: 60 })).toBe(3);
    expect(computeAttemptGradeScale5(null)).toBe(0);
    expect(computeAttemptGradeScale5({})).toBe(0);
  });

  it('formatea la nota en escala 0.0–5.0 con un decimal', () => {
    expect(formatGradeScale5(4)).toBe('4.0');
    expect(formatGradeScale5(3.3)).toBe('3.3');
    expect(formatGradeScale5(null)).toBe('0.0');
    expect(formatGradeScale5(undefined)).toBe('0.0');
    expect(formatGradeScale5(NaN)).toBe('0.0');
    expect(formatGradeScale5(6.2)).toBe('5.0');
    expect(formatGradeScale5(-1)).toBe('0.0');
  });

  it('calcula y formatea el valor en puntos de cada pregunta', () => {
    expect(getQuestionPointValue(5)).toBe(1);
    expect(getQuestionPointValue(10)).toBe(0.5);
    expect(getQuestionPointValue(4)).toBe(1.25);
    expect(getQuestionPointValue(0)).toBe(0);
    expect(getQuestionPointValue(-3)).toBe(0);
    expect(getQuestionPointValue(NaN)).toBe(0);

    expect(formatQuestionPointValue(1)).toBe('1.0');
    expect(formatQuestionPointValue(0.5)).toBe('0.5');
    expect(formatQuestionPointValue(1.25)).toBe('1.25');
    expect(formatQuestionPointValue(0)).toBe('0.0');
  });

  it('asigna las etiquetas de desempeño según los umbrales', () => {
    expect(getGradePerformanceLabel(4.8)).toBe('Superior');
    expect(getGradePerformanceLabel(4.6)).toBe('Superior');
    expect(getGradePerformanceLabel(4.0)).toBe('Alto');
    expect(getGradePerformanceLabel(3.0)).toBe('Básico');
    expect(getGradePerformanceLabel(2.4)).toBe('En proceso');
    expect(getGradePerformanceLabel(0)).toBe('En proceso');
  });
});

describe('computePackageMetrics - bestQuizGrade5 e infografía retrocompatible', () => {
  const sampleSlides = [
    { step: 1, title: 'Célula', content: 'Unidad básica de los seres vivos.' },
    { step: 2, title: 'Núcleo', content: 'Centro de control celular con ADN.' }
  ];
  const sampleGames = [
    {
      type: 'memory',
      title: 'Parejas clave',
      instructions: 'Une cada concepto con su definición.',
      pairs: [
        { term: 'Célula', match: 'Unidad básica de la vida' },
        { term: 'Núcleo', match: 'Contiene el ADN celular' },
        { term: 'Membrana', match: 'Protege y regula el paso de sustancias' }
      ]
    }
  ];

  it('calcula bestQuizGrade5 para intentos heredados sin gradeScale5 y mantiene 100% / mastered en paquetes legacy', () => {
    const legacyPkg = {
      id: 'pkg-legacy',
      hasNativeInfographic: false,
      slides: sampleSlides,
      games: sampleGames
    };
    const allGameIds = getPackageGames(legacyPkg).map((g) => g.id);
    expect(allGameIds.length).toBeGreaterThan(0);
    const activity = {
      slidesViewed: [1, 2],
      videoCompleted: true,
      videoMaxPercent: 100,
      gamesCompleted: allGameIds,
      attempts: [
        { attemptNumber: 1, score: 3, totalQuestions: 5, percentage: 60 },
        { attemptNumber: 2, score: 4, totalQuestions: 5, percentage: 80 }
      ]
    };

    const metrics = computePackageMetrics(legacyPkg, activity);
    expect(metrics.bestQuizGrade5).toBe(4);
    expect(metrics.infographicViewed).toBe(false);
    expect(metrics.infographicPct).toBe(0);
    expect(metrics.overallPct).toBe(100);
    expect(metrics.status).toBe('mastered');
  });

  it('retorna bestQuizGrade5 === null cuando no hay intentos', () => {
    const pkg = { id: 'pkg-empty', slides: sampleSlides, games: sampleGames };
    const metrics = computePackageMetrics(pkg, {});
    expect(metrics.bestQuizGrade5).toBeNull();
  });

  it('pondera 5 componentes y exige infographicViewed en paquetes con infografía nativa', () => {
    const nativePkg = {
      id: 'pkg-native',
      hasNativeInfographic: true,
      slides: sampleSlides,
      games: sampleGames
    };
    const allGameIds = getPackageGames(nativePkg).map((g) => g.id);
    expect(allGameIds.length).toBeGreaterThan(0);
    const baseActivity = {
      slidesViewed: [1, 2],
      videoCompleted: true,
      videoMaxPercent: 100,
      gamesCompleted: allGameIds,
      attempts: [{ attemptNumber: 1, score: 5, totalQuestions: 5, percentage: 100, gradeScale5: 5 }]
    };

    const withoutInfographic = computePackageMetrics(nativePkg, {
      ...baseActivity,
      infographicViewed: false
    });
    expect(withoutInfographic.infographicViewed).toBe(false);
    expect(withoutInfographic.infographicPct).toBe(0);
    expect(withoutInfographic.overallPct).toBe(80);
    expect(withoutInfographic.status).toBe('progress');

    const withInfographic = computePackageMetrics(nativePkg, {
      ...baseActivity,
      infographicViewed: true
    });
    expect(withInfographic.infographicViewed).toBe(true);
    expect(withInfographic.infographicPct).toBe(100);
    expect(withInfographic.overallPct).toBe(100);
    expect(withInfographic.status).toBe('mastered');
    expect(withInfographic.bestQuizGrade5).toBe(5);
  });
});
