import { describe, expect, it } from 'vitest';
import {
  PASSING_SCORE_THRESHOLD,
  buildStudentQuizFeedback
} from '../lib/quizFeedbackMessages';

const HARSH_WORDS_REGEX = /\b(perdid[oa]s?|perdiste|reprobad[oa]s?|reprobaste|fracas[oa]|fallaste)\b/i;

describe('buildStudentQuizFeedback', () => {
  it('muestra felicitaciones y frase fresca cuando el estudiante logra 100%', () => {
    const res = buildStudentQuizFeedback({
      percentage: 100,
      score: 5,
      totalQuestions: 5,
      attemptNumber: 1,
      remainingAttempts: 2,
      maxAttempts: 3,
      studentFirstName: 'Sofía',
      seed: 'pkg-mate-1'
    });

    expect(res.outcome).toBe('mastered');
    expect(res.passed).toBe(true);
    expect(res.tier).toBe('tier-mastered');
    expect(res.title).toContain('Felicitaciones');
    expect(res.title).toContain('Sofía');
    expect(res.freshPhrase.length).toBeGreaterThan(20);
    expect(res.scoreLine).toBe('100% · 5 de 5 aciertos');
  });

  it('muestra felicitaciones y frase fresca cuando el estudiante aprueba (>= 60% y < 100%)', () => {
    const res = buildStudentQuizFeedback({
      percentage: PASSING_SCORE_THRESHOLD,
      score: 3,
      totalQuestions: 5,
      attemptNumber: 1,
      remainingAttempts: 2,
      maxAttempts: 3,
      studentFirstName: 'Mateo',
      seed: 'pkg-bio-2'
    });

    expect(res.outcome).toBe('passed');
    expect(res.passed).toBe(true);
    expect(res.tier).toBe('tier-good');
    expect(res.title).toContain('Felicitaciones');
    expect(res.title).toContain('Mateo');
    expect(res.freshPhrase.length).toBeGreaterThan(20);
    expect(res.actionNote).toContain('2 intentos');
  });

  it('suaviza el resultado sin palabras punitivas y motiva a intentar de nuevo cuando es menor a 60%', () => {
    const scoresToCheck = [0, 20, 40, 59];

    scoresToCheck.forEach((pct, idx) => {
      const res = buildStudentQuizFeedback({
        percentage: pct,
        score: idx,
        totalQuestions: 5,
        attemptNumber: 1,
        remainingAttempts: 2,
        maxAttempts: 3,
        studentFirstName: 'Camila',
        seed: `pkg-test-${pct}`
      });

      expect(res.outcome).toBe('retry');
      expect(res.passed).toBe(false);
      expect(res.tier).toBe('tier-grow');

      const combinedText = [
        res.badgeLabel,
        res.title,
        res.freshPhrase,
        res.actionNote,
        ...res.speechParts
      ].join(' ');

      expect(combinedText).not.toMatch(HARSH_WORDS_REGEX);
      expect(res.actionNote).toMatch(/intento/i);
    });
  });

  it('mantiene tono empático cuando ya no quedan intentos disponibles', () => {
    const res = buildStudentQuizFeedback({
      percentage: 40,
      score: 2,
      totalQuestions: 5,
      attemptNumber: 3,
      remainingAttempts: 0,
      maxAttempts: 3,
      seed: 'pkg-last-attempt'
    });

    expect(res.outcome).toBe('retry');
    expect(res.passed).toBe(false);
    const combinedText = [
      res.badgeLabel,
      res.title,
      res.freshPhrase,
      res.actionNote,
      ...res.speechParts
    ].join(' ');
    expect(combinedText).not.toMatch(HARSH_WORDS_REGEX);
    expect(res.actionNote).toContain('profesor');
  });
});
