// Cálculos compartidos de progreso y tono de puntaje para Aula Adaptativa IA
// Unifica la lógica usada en StudentAulaPage, StudentAdaptivePortal, TeacherTelemetryAnalytics y AulaAdaptativaSuite.
import { getPackageGames } from './aulaGames';

/**
 * Devuelve la clase de tono visual para un porcentaje de evaluación.
 * @param {number|null|undefined} pct
 * @param {{ allowEmpty?: boolean }} [options]
 * @returns {'high'|'mid'|'low'|'empty'}
 */
export function getScoreTone(pct, { allowEmpty = false } = {}) {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return allowEmpty ? 'empty' : 'low';
  }
  const value = Number(pct);
  if (value >= 80) return 'high';
  if (value >= 50) return 'mid';
  return 'low';
}

/**
 * Calcula la calificación en escala colombiana 0.0–5.0 con un decimal.
 */
export function computeGradeScale5(score, totalQuestions) {
  const s = Number(score);
  const t = Number(totalQuestions);
  if (!Number.isFinite(s) || !Number.isFinite(t) || t <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, s / t));
  return Math.round(ratio * 50) / 10;
}

/**
 * Resuelve la calificación 0.0–5.0 de un intento (soporta intentos nuevos y heredados).
 */
export function computeAttemptGradeScale5(attempt) {
  if (!attempt || typeof attempt !== 'object') return 0;
  if (
    attempt.gradeScale5 !== null &&
    attempt.gradeScale5 !== undefined &&
    attempt.gradeScale5 !== ''
  ) {
    const raw = Number(attempt.gradeScale5);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 5) {
      return Math.round(raw * 10) / 10;
    }
  }
  if (Number(attempt.totalQuestions) > 0) {
    return computeGradeScale5(attempt.score, attempt.totalQuestions);
  }
  if (
    attempt.percentage !== null &&
    attempt.percentage !== undefined &&
    attempt.percentage !== '' &&
    Number.isFinite(Number(attempt.percentage))
  ) {
    return computeGradeScale5(attempt.percentage, 100);
  }
  return 0;
}

/**
 * Formatea una calificación en escala 0.0–5.0 con un decimal.
 */
export function formatGradeScale5(grade) {
  if (grade === null || grade === undefined || grade === '') return '0.0';
  const value = Number(grade);
  if (!Number.isFinite(value)) return '0.0';
  const clamped = Math.min(5, Math.max(0, value));
  return clamped.toFixed(1);
}

/**
 * Calcula el valor en puntos (sobre 5.0) de cada pregunta del examen.
 */
export function getQuestionPointValue(totalQuestions) {
  const t = Number(totalQuestions);
  if (!Number.isFinite(t) || t <= 0) return 0;
  return Math.round((5 / t) * 100) / 100;
}

/**
 * Formatea limpiamente el valor en puntos de una pregunta (p. ej. '1.0', '0.5', '1.25').
 */
export function formatQuestionPointValue(points) {
  const value = Number(points);
  if (!Number.isFinite(value) || value <= 0) return '0.0';
  const rounded = Math.round(value * 100) / 100;
  const twoDecimals = rounded.toFixed(2);
  return twoDecimals.endsWith('0') ? rounded.toFixed(1) : twoDecimals;
}

/**
 * Devuelve la etiqueta de desempeño nacional según la calificación en escala 0.0–5.0.
 */
export function getGradePerformanceLabel(grade) {
  const value = Number(grade);
  if (!Number.isFinite(value)) return 'En proceso';
  if (value >= 4.6) return 'Superior';
  if (value >= 4.0) return 'Alto';
  if (value >= 3.0) return 'Básico';
  return 'En proceso';
}

/**
 * Calcula las métricas completas de progreso de un paquete de estudio y su actividad.
 */
export function computePackageMetrics(pkg, activity, { includeReviewCount = false } = {}) {
  const totalSlides = pkg?.slides?.length || 5;
  const slidesViewedCount = activity?.slidesViewed?.length || 0;
  const slidesPct = Math.min(100, Math.round((slidesViewedCount / totalSlides) * 100));

  const videoPct = activity?.videoMaxPercent || 0;
  const videoDone = Boolean(activity?.videoCompleted || videoPct >= 90);

  const infographicViewed = Boolean(activity?.infographicViewed);
  const infographicPct = infographicViewed ? 100 : 0;
  const hasNativeInfographic = pkg?.hasNativeInfographic === true;

  const gamesList = getPackageGames(pkg);
  const totalGames = gamesList.length || 4;
  const gamesCompletedList = Array.isArray(activity?.gamesCompleted) ? activity.gamesCompleted : [];
  const gamesCompletedCount = gamesCompletedList.filter((id) =>
    gamesList.some((g) => g.id === id)
  ).length;
  const gamesPct = Math.min(100, Math.round((gamesCompletedCount / totalGames) * 100));
  const gamesMaxPercent = Math.max(activity?.gamesProgress || 0, gamesPct);

  const attempts = Array.isArray(activity?.attempts) ? activity.attempts : [];
  const attemptsCount = attempts.length;
  const maxAttempts = pkg?.maxAttempts || 3;
  const quizDone = attemptsCount > 0;
  const bestQuizPct =
    attemptsCount > 0
      ? Math.max(...attempts.map((a) => Number(a?.percentage) || 0))
      : null;
  const bestQuizGrade5 =
    attemptsCount > 0
      ? Math.max(...attempts.map(computeAttemptGradeScale5))
      : null;

  const overallPct = hasNativeInfographic
    ? Math.round(
        (slidesPct + (videoDone ? 100 : videoPct) + infographicPct + gamesPct + (quizDone ? 100 : 0)) / 5
      )
    : Math.round(
        (slidesPct + (videoDone ? 100 : videoPct) + gamesPct + (quizDone ? 100 : 0)) / 4
      );

  let status = 'pending'; // 'pending' | 'progress' | 'mastered'
  const allCoreDone = slidesPct >= 100 && videoDone && gamesCompletedCount >= totalGames && quizDone;
  if (allCoreDone && (!hasNativeInfographic || infographicViewed)) {
    status = 'mastered';
  } else if (
    slidesPct > 0 ||
    videoDone ||
    videoPct > 0 ||
    (hasNativeInfographic && infographicViewed) ||
    gamesCompletedCount > 0 ||
    quizDone
  ) {
    status = 'progress';
  }

  let reviewSlideIndices = [];
  if (includeReviewCount && pkg?.id && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`piar_slide_mastery_${pkg.id}`);
      if (raw) {
        const map = JSON.parse(raw);
        if (Array.isArray(pkg?.slides) && pkg.slides.length > 0) {
          reviewSlideIndices = pkg.slides
            .map((slide, idx) => ({
              idx,
              key: String(slide?.step || idx + 1)
            }))
            .filter(({ key }) => map[key] === 'review')
            .map(({ idx }) => idx);
        } else {
          reviewSlideIndices = Object.entries(map)
            .filter(([, value]) => value === 'review')
            .map(([key]) => Math.max(0, Number(key) - 1))
            .filter((n) => !Number.isNaN(n))
            .sort((a, b) => a - b);
        }
      }
    } catch {
      // Ignorar restricciones de almacenamiento
    }
  }
  const reviewSlidesCount = reviewSlideIndices.length;

  return {
    totalSlides,
    slidesViewedCount,
    slidesPct,
    videoPct,
    videoDone,
    infographicViewed,
    infographicPct,
    gamesList,
    totalGames,
    gamesDone: gamesCompletedCount,
    gamesCompletedCount,
    gamesPct,
    gamesMaxPercent,
    attempts,
    attemptsCount,
    maxAttempts,
    quizDone,
    bestQuizPct,
    bestQuizGrade5,
    overallPct,
    status,
    reviewSlidesCount,
    reviewSlideIndices
  };
}
