import { useState, useRef, useEffect } from 'react';
import gsap from 'gsap';
import { useAulaIa } from '../../context/AulaIaContext';
import { speakTextSequence, stopSpeaking } from '../../lib/speechHelper';
import { getScoreTone } from '../../lib/aulaProgress';
import { prefersReducedMotion, runViewTransition } from '../../lib/motionCraft';
import { buildStudentQuizFeedback } from '../../lib/quizFeedbackMessages';

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const BANNER_CLOSE_RING_RADIUS = 16;
const BANNER_CLOSE_RING_CIRCUMFERENCE = 2 * Math.PI * BANNER_CLOSE_RING_RADIUS;
const BANNER_AUTO_DISMISS_SEC = 9;

function parseTargetSlideIndex(remediationRef, fallbackIdx, totalSlides) {
  const safeTotal = Math.max(1, totalSlides || 5);
  const match = String(remediationRef || '').match(/diapositivas?\s*(\d+)/i);
  if (match?.[1]) {
    const parsed = Number.parseInt(match[1], 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      return Math.min(parsed - 1, safeTotal - 1);
    }
  }
  return fallbackIdx % safeTotal;
}

export default function AdaptiveQuizMultiAttempt({
  pkg,
  activity,
  isMirrorPreview = false,
  studentFirstName = '',
  fullscreenButton = null,
  onNavigateToMedia
}) {
  const { submitQuizAttempt } = useAulaIa();
  const questions = Array.isArray(pkg?.quizQuestions) ? pkg.quizQuestions : [];
  const attempts = isMirrorPreview ? [] : Array.isArray(activity?.attempts) ? activity.attempts : [];
  const maxAttempts = pkg?.maxAttempts || 3;

  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [isSpeakingQuestion, setIsSpeakingQuestion] = useState(false);
  const [isSpeakingResult, setIsSpeakingResult] = useState(false);
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all' | 'reinforce' | 'correct'
  const [expandAllReview, setExpandAllReview] = useState(false);
  const [expandedReviewMap, setExpandedReviewMap] = useState({});
  const [animatedPct, setAnimatedPct] = useState(0);
  const [lastSubmittedAttempt, setLastSubmittedAttempt] = useState(
    () => attempts[attempts.length - 1] || null
  );
  const [isTakingNewAttempt, setIsTakingNewAttempt] = useState(() => attempts.length === 0);
  const [showResultBanner, setShowResultBanner] = useState(false);
  const [isBannerAutoPressing, setIsBannerAutoPressing] = useState(false);
  const bannerRef = useRef(null);
  const bannerCloseRingRef = useRef(null);
  const bannerTimerTweenRef = useRef(null);
  const bannerHoverPausedRef = useRef(false);
  const userStartedAttemptRef = useRef(false);
  const startTimeRef = useRef(Date.now());

  const stopSpeech = () => {
    stopSpeaking();
    setIsSpeakingQuestion(false);
    setIsSpeakingResult(false);
  };

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Si los intentos llegan de forma asíncrona (hidratación local/nube) o cambia el paquete,
  // mostrar automáticamente los resultados salvo que el estudiante haya pulsado "Intentar de nuevo"
  useEffect(() => {
    userStartedAttemptRef.current = false;
    setShowResultBanner(false);
    if (attempts.length > 0) {
      setLastSubmittedAttempt(attempts[attempts.length - 1]);
      setIsTakingNewAttempt(false);
    } else {
      setLastSubmittedAttempt(null);
      setIsTakingNewAttempt(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg?.id]);

  const latestActivityAttempt = attempts.length > 0 ? attempts[attempts.length - 1] : null;
  const latestActivityAttemptNumber = latestActivityAttempt?.attemptNumber ?? 0;

  useEffect(() => {
    if (isMirrorPreview) return;
    if (latestActivityAttempt && !userStartedAttemptRef.current) {
      setLastSubmittedAttempt((prev) =>
        prev?.attemptNumber === latestActivityAttemptNumber ? prev : latestActivityAttempt
      );
      setIsTakingNewAttempt(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestActivityAttemptNumber, isMirrorPreview]);

  const displayedAttempt = lastSubmittedAttempt || attempts[attempts.length - 1];
  const isInReviewMode = !isTakingNewAttempt && !isMirrorPreview && Boolean(displayedAttempt);
  const displayedPct = displayedAttempt?.percentage ?? 0;

  // Abre por defecto solo la primera pregunta por reforzar (enfoque paso a paso DUA)
  useEffect(() => {
    if (!isInReviewMode || !displayedAttempt) return;
    setReviewFilter('all');
    setExpandAllReview(false);
    const firstFailedIdx = questions.findIndex(
      (q, idx) => displayedAttempt.answers?.[idx] !== q.correctIndex
    );
    setExpandedReviewMap(firstFailedIdx >= 0 ? { [firstFailedIdx]: true } : {});
  }, [isInReviewMode, displayedAttempt?.attemptNumber, pkg?.id, questions.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Animación serena GSAP del porcentaje y trazo SVG sincronizados
  useEffect(() => {
    if (!isInReviewMode) return undefined;

    if (prefersReducedMotion()) {
      setAnimatedPct(displayedPct);
      return undefined;
    }

    const proxy = { val: 0 };
    const counterTween = gsap.to(proxy, {
      val: displayedPct,
      duration: 0.7,
      ease: 'power3.out',
      onUpdate: () => setAnimatedPct(Math.round(proxy.val))
    });

    return () => {
      counterTween.kill();
    };
  }, [isInReviewMode, displayedPct, displayedAttempt?.attemptNumber]);

  // Entrada orquestada GSAP del banner + temporizador circular en el botón de cierre (X)
  useEffect(() => {
    if (!showResultBanner || !isInReviewMode || !bannerRef.current) return undefined;
    setIsBannerAutoPressing(false);
    bannerHoverPausedRef.current = false;

    if (prefersReducedMotion()) return undefined;

    let pressTimeoutId = null;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        bannerRef.current,
        { opacity: 0, y: -10, scale: 0.985 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.34,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        }
      );

      if (bannerCloseRingRef.current) {
        gsap.set(bannerCloseRingRef.current, {
          strokeDashoffset: BANNER_CLOSE_RING_CIRCUMFERENCE
        });

        bannerTimerTweenRef.current = gsap.to(bannerCloseRingRef.current, {
          strokeDashoffset: 0,
          duration: BANNER_AUTO_DISMISS_SEC,
          ease: 'none',
          delay: 0.35,
          onComplete: () => {
            setIsBannerAutoPressing(true);
            pressTimeoutId = window.setTimeout(() => {
              setIsBannerAutoPressing(false);
              runViewTransition(() => setShowResultBanner(false));
            }, 150);
          }
        });
      }
    }, bannerRef);

    return () => {
      if (pressTimeoutId) window.clearTimeout(pressTimeoutId);
      bannerTimerTweenRef.current = null;
      ctx.revert();
    };
  }, [showResultBanner, isInReviewMode, displayedAttempt?.attemptNumber]);

  // Pausa el temporizador automáticamente mientras la lectura en voz alta (TTS) está activa
  useEffect(() => {
    const tween = bannerTimerTweenRef.current;
    if (!tween) return;
    if (isSpeakingResult || bannerHoverPausedRef.current) {
      tween.pause();
    } else {
      tween.resume();
    }
  }, [isSpeakingResult]);

  if (questions.length === 0) return null;

  const bestScorePct =
    attempts.length > 0 ? Math.max(...attempts.map((a) => a.percentage || 0)) : 0;
  const attemptsUsed = attempts.length;
  const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);
  const hasMastered = bestScorePct === 100;
  const canRetry = remainingAttempts > 0 && !hasMastered;

  const safeQIdx = Math.min(Math.max(0, currentQIdx), questions.length - 1);
  const currentQuestion = questions[safeQIdx];

  const handleSelectOption = (qIdx, optIdx) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const handleJumpQuestion = (idx) => {
    if (idx < 0 || idx >= questions.length) return;
    stopSpeech();
    setCurrentQIdx(idx);
  };

  const handleStartNewAttempt = () => {
    if (!canRetry) return;
    stopSpeech();
    setShowResultBanner(false);
    userStartedAttemptRef.current = true;
    setSelectedAnswers({});
    setCurrentQIdx(0);
    startTimeRef.current = Date.now();
    setIsTakingNewAttempt(true);
  };

  const handleBackToResults = () => {
    if (attempts.length === 0) return;
    stopSpeech();
    userStartedAttemptRef.current = false;
    setLastSubmittedAttempt(attempts[attempts.length - 1]);
    setIsTakingNewAttempt(false);
  };

  const handleToggleSpeakQuestion = () => {
    if (!currentQuestion) return;
    if (isSpeakingQuestion) {
      stopSpeech();
      return;
    }

    const optsParts = (currentQuestion.options || []).map(
      (opt, idx) => `Opción ${String.fromCharCode(65 + idx)}: ${opt}`
    );
    speakTextSequence([`Pregunta ${safeQIdx + 1}`, currentQuestion.question, ...optsParts], {
      rate: 0.96,
      onStart: () => setIsSpeakingQuestion(true),
      onEnd: () => setIsSpeakingQuestion(false),
      onError: () => setIsSpeakingQuestion(false)
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isMirrorPreview) return;
    stopSpeech();
    const durationSec = Math.max(
      15,
      Math.round((Date.now() - startTimeRef.current) / 1000)
    );
    const createdAttempt = submitQuizAttempt(pkg, selectedAnswers, durationSec);
    if (createdAttempt) {
      userStartedAttemptRef.current = false;
      setLastSubmittedAttempt(createdAttempt);
      setIsTakingNewAttempt(false);
      setShowResultBanner(true);
    }
  };

  const handleDismissResultBanner = () => {
    bannerTimerTweenRef.current?.kill();
    bannerTimerTweenRef.current = null;
    setIsBannerAutoPressing(false);
    stopSpeech();
    runViewTransition(() => setShowResultBanner(false));
  };

  const handlePauseBannerTimer = () => {
    bannerHoverPausedRef.current = true;
    bannerTimerTweenRef.current?.pause();
  };

  const handleResumeBannerTimer = () => {
    bannerHoverPausedRef.current = false;
    if (!isSpeakingResult) {
      bannerTimerTweenRef.current?.resume();
    }
  };

  const answeredCount = Object.keys(selectedAnswers).length;
  const allAnswered = answeredCount === questions.length;
  const progressPct = Math.round((answeredCount / questions.length) * 100);
  const bestScoreTone = getScoreTone(bestScorePct, { allowEmpty: attemptsUsed === 0 });
  const resolvedFirstName = studentFirstName || pkg?.studentFirstName || '';

  const displayedFeedback = displayedAttempt
    ? buildStudentQuizFeedback({
        percentage: displayedAttempt.percentage,
        score: displayedAttempt.score,
        totalQuestions: displayedAttempt.totalQuestions || questions.length,
        attemptNumber: displayedAttempt.attemptNumber,
        remainingAttempts,
        maxAttempts,
        studentFirstName: resolvedFirstName,
        seed: pkg?.id || pkg?.topic || 'quiz'
      })
    : null;

  const handleToggleSpeakResult = () => {
    if (!displayedAttempt || !displayedFeedback) return;
    if (isSpeakingResult) {
      stopSpeech();
      return;
    }

    speakTextSequence(displayedFeedback.speechParts, {
      rate: 0.96,
      onStart: () => setIsSpeakingResult(true),
      onEnd: () => setIsSpeakingResult(false),
      onError: () => setIsSpeakingResult(false)
    });
  };

  const toggleReviewQuestion = (qIdx) => {
    setExpandedReviewMap((prev) => ({
      ...prev,
      [qIdx]: !(expandAllReview ? prev[qIdx] !== false : Boolean(prev[qIdx]))
    }));
  };

  const isReviewQuestionOpen = (qIdx) =>
    expandAllReview ? expandedReviewMap[qIdx] !== false : Boolean(expandedReviewMap[qIdx]);

  return (
    <div className="aia-media-surface">
      {/* Cabecera de intentos y mejor puntaje (o modo vista previa no evaluativo para el docente) */}
      <div className="aia-media-header">
        <div className="aia-media-title-group">
          <span className="aia-step-pill">PASO 04 · Mi Examen de Refuerzo</span>
          {isMirrorPreview ? (
            <span className="aia-badge-soft aia-tabular">
              Vista previa · {questions.length} preguntas ({maxAttempts} intentos)
            </span>
          ) : (
            <>
              <span className="aia-badge-soft aia-tabular">
                {isTakingNewAttempt
                  ? `Intento ${Math.min(attemptsUsed + 1, maxAttempts)} de ${maxAttempts}`
                  : `Realizados: ${attemptsUsed} de ${maxAttempts}`}
              </span>
              {isTakingNewAttempt && attemptsUsed > 0 && (
                <button
                  type="button"
                  className="aia-attempt-q-toggle"
                  onClick={handleBackToResults}
                  title="Ver el historial de tus intentos realizados, respuestas y pistas"
                >
                  <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                    history
                  </span>
                  <span className="aia-tabular">Historial ({attemptsUsed})</span>
                </button>
              )}
            </>
          )}
        </div>

        <div className="aia-media-header-right">
          {isMirrorPreview ? (
            <div className="aia-telemetry-chip">
              <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                visibility
              </span>
              <span>Solo vista de recursos</span>
            </div>
          ) : (
            <div className={`aia-telemetry-chip aia-best-score-chip tone-${bestScoreTone}`}>
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                emoji_events
              </span>
              <span className="aia-tabular">Mejor logro: {bestScorePct}%</span>
            </div>
          )}
          {fullscreenButton}
        </div>
      </div>

      {/* Modo 1: Estudiante respondiendo 1 pregunta a la vez (o docente revisando preguntas en modo vista previa) */}
      {(isTakingNewAttempt || isMirrorPreview) && currentQuestion ? (
        <form onSubmit={handleSubmit} className="aia-quiz-form aia-quiz-fixed-shell">
          <div className="aia-stage-scroll-body aia-quiz-scroll-inner">
            <div className="aia-quiz-stepper-top">
            <div className="aia-quiz-stepper-info">
              <strong>
                {isMirrorPreview
                  ? `Vista previa · Pregunta ${safeQIdx + 1} de ${questions.length}`
                  : `Intento #${attemptsUsed + 1} de ${maxAttempts} · Pregunta ${safeQIdx + 1} de ${questions.length}`}
              </strong>
              <span className="aia-tabular">
                {answeredCount}/{questions.length} respondidas
              </span>
            </div>

            <div className="aia-progress-track">
              <div className="aia-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="aia-quiz-q-pills" role="tablist" aria-label="Preguntas del examen">
              {questions.map((q, idx) => {
                const isAnswered = selectedAnswers[idx] !== undefined;
                const isCurrent = idx === safeQIdx;
                return (
                  <button
                    key={q.id || idx}
                    type="button"
                    onClick={() => handleJumpQuestion(idx)}
                    className={`aia-quiz-q-pill aia-tabular ${isCurrent ? 'current' : ''} ${
                      isAnswered ? 'answered' : ''
                    }`}
                  >
                    {isAnswered ? `✓ P${idx + 1}` : `P${idx + 1}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="aia-question-card aia-question-card-focus">
            <div className="aia-question-card-top">
              <div className="aia-question-meta">
                <span className="aia-question-num aia-tabular">P{safeQIdx + 1}</span>
                <span className="aia-question-skill">{currentQuestion.skillTag}</span>
              </div>

              <button
                type="button"
                className={`aia-tts-btn ${isSpeakingQuestion ? 'speaking' : ''}`}
                onClick={handleToggleSpeakQuestion}
                title={
                  isSpeakingQuestion
                    ? 'Detener lectura de la pregunta'
                    : 'Escuchar esta pregunta y sus opciones en voz alta'
                }
              >
                <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                  {isSpeakingQuestion ? 'stop_circle' : 'volume_up'}
                </span>
                <span>{isSpeakingQuestion ? 'Detener voz' : 'Escuchar pregunta'}</span>
              </button>
            </div>

            <p className="aia-question-text aia-question-text-lg">{currentQuestion.question}</p>

            <div className="aia-options-grid">
              {(currentQuestion.options || []).map((optText, optIdx) => {
                const isSelected = selectedAnswers[safeQIdx] === optIdx;
                const letter = String.fromCharCode(65 + optIdx);
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => handleSelectOption(safeQIdx, optIdx)}
                    className={`aia-option-btn ${isSelected ? 'selected' : ''}`}
                  >
                    <span className="aia-option-letter">{letter}</span>
                    <span className="aia-option-label">{optText}</span>
                  </button>
                );
              })}
            </div>
          </div>
          </div>

          <div className="aia-slide-footer">
            <button
              type="button"
              className="aia-btn-secondary"
              onClick={() => handleJumpQuestion(safeQIdx - 1)}
              disabled={safeQIdx === 0}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                arrow_back
              </span>
              <span>Anterior</span>
            </button>

            <span className="aia-slide-counter">
              {isMirrorPreview
                ? 'Modo vista previa · Las calificaciones se consultan en Intentos y Telemetría.'
                : allAnswered
                  ? '✓ Todas respondidas. Ya puedes calificar tu intento.'
                  : `Te faltan ${questions.length - answeredCount} por responder.`}
            </span>

            {safeQIdx < questions.length - 1 ? (
              <button
                type="button"
                className="aia-btn-primary"
                onClick={() => handleJumpQuestion(safeQIdx + 1)}
              >
                <span>Siguiente pregunta</span>
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  arrow_forward
                </span>
              </button>
            ) : !isMirrorPreview ? (
              <button
                type="submit"
                className="aia-btn-primary"
                disabled={!allAnswered}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  send
                </span>
                <span>Calificar Intento #{attemptsUsed + 1}</span>
              </button>
            ) : (
              <button
                type="button"
                className="aia-btn-secondary"
                onClick={() => handleJumpQuestion(0)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  first_page
                </span>
                <span>Volver a P1</span>
              </button>
            )}
          </div>
        </form>
      ) : (
        /* Modo 2: Revisión Formativa del Intento Seleccionado (Calma cognitiva DUA / Paso a paso) */
        displayedAttempt && displayedFeedback && (() => {
          const correctCount = displayedAttempt.score || 0;
          const reinforceCount = Math.max(0, (displayedAttempt.totalQuestions || questions.length) - correctCount);
          const resultTier = displayedFeedback.tier;

          const visibleQuestionEntries = questions
            .map((q, qIdx) => ({
              q,
              qIdx,
              isCorrect: displayedAttempt.answers?.[qIdx] === q.correctIndex
            }))
            .filter(({ isCorrect }) => {
              if (reviewFilter === 'reinforce') return !isCorrect;
              if (reviewFilter === 'correct') return isCorrect;
              return true;
            });

          return (
            <div className="aia-attempt-review aia-stage-scroll-body">
              {/* Banner informativo visual no bloqueante con temporizador circular en su botón de cierre (X) */}
              {showResultBanner && (
                <section
                  ref={bannerRef}
                  className={`aia-quiz-feedback-banner ${resultTier}`}
                  role="status"
                  aria-live="polite"
                  onMouseEnter={handlePauseBannerTimer}
                  onMouseLeave={handleResumeBannerTimer}
                  onFocus={handlePauseBannerTimer}
                  onBlur={handleResumeBannerTimer}
                >
                  <div className={`aia-quiz-banner-emblem ${resultTier}`} aria-hidden="true">
                    <span className="material-symbols-outlined">{displayedFeedback.icon}</span>
                  </div>

                  <div className="aia-quiz-banner-body">
                    <div className="aia-quiz-banner-meta">
                      <span className={`aia-result-outcome-pill ${resultTier}`}>
                        <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                          {displayedFeedback.passed ? 'verified' : 'auto_awesome'}
                        </span>
                        <span>{displayedFeedback.badgeLabel}</span>
                      </span>
                      <span className={`aia-quiz-banner-score-chip ${resultTier} aia-tabular`}>
                        <strong>{displayedAttempt.percentage}%</strong>
                        <span>
                          {correctCount}/{displayedAttempt.totalQuestions || questions.length} aciertos
                        </span>
                      </span>
                    </div>

                    <h3 className="aia-quiz-banner-title">{displayedFeedback.title}</h3>
                    <p className="aia-quiz-banner-phrase">{displayedFeedback.freshPhrase}</p>
                  </div>

                  <button
                    type="button"
                    className={`aia-quiz-banner-close ${resultTier} ${
                      isBannerAutoPressing ? 'is-auto-pressing' : ''
                    }`}
                    onClick={handleDismissResultBanner}
                    aria-label="Cerrar aviso de resultado"
                    title="Cerrar aviso (se cierra automáticamente al completar el círculo; pasa el cursor para pausar)"
                  >
                    <svg
                      className="aia-quiz-banner-close-ring"
                      viewBox="0 0 38 38"
                      width="38"
                      height="38"
                      aria-hidden="true"
                    >
                      <circle
                        className="aia-quiz-banner-close-track"
                        cx="19"
                        cy="19"
                        r={BANNER_CLOSE_RING_RADIUS}
                      />
                      <circle
                        ref={bannerCloseRingRef}
                        className="aia-quiz-banner-close-progress"
                        cx="19"
                        cy="19"
                        r={BANNER_CLOSE_RING_RADIUS}
                        strokeDasharray={BANNER_CLOSE_RING_CIRCUMFERENCE}
                        strokeDashoffset={BANNER_CLOSE_RING_CIRCUMFERENCE}
                      />
                    </svg>
                    <span className="material-symbols-outlined aia-icon-17" aria-hidden="true">
                      close
                    </span>
                  </button>
                </section>
              )}

              <div className={`aia-result-hero-card aia-result-hero-calm ${resultTier}`}>
                <div className="aia-result-hero-main">
                  {/* Anillo SVG sereno animado (reemplaza la caja naranja sólida) */}
                  <div
                    className={`aia-result-ring-wrap ${resultTier}`}
                    aria-label={`Calificación: ${displayedAttempt.percentage}% (${correctCount} de ${displayedAttempt.totalQuestions} aciertos)`}
                  >
                    <svg className="aia-result-ring-svg" viewBox="0 0 84 84" width="84" height="84" aria-hidden="true">
                      <circle className="aia-result-ring-track" cx="42" cy="42" r={RING_RADIUS} />
                      <circle
                        className="aia-result-ring-fill"
                        cx="42"
                        cy="42"
                        r={RING_RADIUS}
                        strokeDasharray={RING_CIRCUMFERENCE}
                        strokeDashoffset={RING_CIRCUMFERENCE * (1 - animatedPct / 100)}
                      />
                    </svg>
                    <div className="aia-result-ring-center aia-tabular">
                      <strong>{animatedPct}%</strong>
                      <span>
                        {correctCount}/{displayedAttempt.totalQuestions}
                      </span>
                    </div>
                  </div>

                  <div className="aia-result-hero-copy">
                    <div className="aia-result-hero-kicker-row">
                      <span className="aia-result-hero-kicker aia-tabular">
                        Intento #{displayedAttempt.attemptNumber} de {maxAttempts}
                      </span>
                      {!showResultBanner && (
                        <span className={`aia-result-outcome-pill ${resultTier}`}>
                          <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                            {displayedFeedback.icon}
                          </span>
                          <span>{displayedFeedback.badgeLabel}</span>
                        </span>
                      )}
                    </div>
                    {showResultBanner ? (
                      <>
                        <h4>Resumen de tu intento</h4>
                        <p className="aia-result-action-note">{displayedFeedback.actionNote}</p>
                      </>
                    ) : (
                      <>
                        <h4>{displayedFeedback.title}</h4>
                        <p className="aia-result-fresh-phrase">{displayedFeedback.freshPhrase}</p>
                        <p className="aia-result-action-note">{displayedFeedback.actionNote}</p>
                      </>
                    )}
                  </div>

                  <div className="aia-result-hero-cta">
                    <button
                      type="button"
                      className={`aia-tts-btn ${isSpeakingResult ? 'speaking' : ''}`}
                      onClick={handleToggleSpeakResult}
                      title={
                        isSpeakingResult
                          ? 'Detener lectura del resultado'
                          : 'Escuchar tu calificación y consejos en voz alta'
                      }
                    >
                      <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                        {isSpeakingResult ? 'stop_circle' : 'volume_up'}
                      </span>
                      <span>{isSpeakingResult ? 'Detener voz' : 'Escuchar'}</span>
                    </button>

                    {canRetry && (
                      <button
                        type="button"
                        className="aia-btn-primary"
                        onClick={handleStartNewAttempt}
                      >
                        <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                          replay
                        </span>
                        <span>
                          Intentar de nuevo ({attemptsUsed + 1}/{maxAttempts})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Historial de intentos siempre visible (realizados + cupos disponibles) */}
                {attempts.length > 0 && (
                  <div className="aia-result-history-row">
                    <span className="aia-attempts-strip-label">
                      <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                        history
                      </span>
                      <span>Historial de intentos:</span>
                    </span>
                    <div
                      className="aia-attempts-pills"
                      role="tablist"
                      aria-label="Historial de intentos del examen"
                    >
                      {Array.from(
                        { length: Math.max(maxAttempts, attempts.length) },
                        (_, slotIdx) => {
                          const slotNumber = slotIdx + 1;
                          const att = attempts[slotIdx] || null;
                          if (att) {
                            const prevPct = slotIdx > 0 ? attempts[slotIdx - 1].percentage : null;
                            const improved = prevPct !== null && att.percentage > prevPct;
                            const isSelected =
                              displayedAttempt?.attemptNumber === att.attemptNumber;
                            return (
                              <button
                                key={`att-${att.attemptNumber}`}
                                type="button"
                                role="tab"
                                aria-selected={isSelected}
                                onClick={() => {
                                  stopSpeech();
                                  runViewTransition(() => setLastSubmittedAttempt(att));
                                }}
                                className={`aia-attempt-pill aia-tabular ${
                                  isSelected ? 'active' : ''
                                }`}
                                title={`Revisar respuestas y pistas del Intento #${att.attemptNumber} (${att.score}/${att.totalQuestions})`}
                              >
                                <span>Intento {att.attemptNumber}:</span>
                                <strong>{att.percentage}%</strong>
                                {improved && (
                                  <span className="aia-improvement-tag">
                                    +{att.percentage - prevPct}% ↑
                                  </span>
                                )}
                              </button>
                            );
                          }

                          const isNextAvailable = canRetry && slotNumber === attemptsUsed + 1;
                          if (isNextAvailable) {
                            return (
                              <button
                                key={`slot-${slotNumber}`}
                                type="button"
                                onClick={handleStartNewAttempt}
                                className="aia-attempt-pill is-next-slot aia-tabular"
                                title={`Iniciar Intento #${slotNumber} de ${maxAttempts}`}
                              >
                                <span
                                  className="material-symbols-outlined aia-icon-14"
                                  aria-hidden="true"
                                >
                                  play_arrow
                                </span>
                                <span>Intento {slotNumber} · Disponible</span>
                              </button>
                            );
                          }

                          return (
                            <span
                              key={`slot-${slotNumber}`}
                              className="aia-attempt-pill is-pending-slot aia-tabular"
                              aria-disabled="true"
                            >
                              <span>
                                Intento {slotNumber} · {hasMastered ? 'No requerido' : 'Pendiente'}
                              </span>
                            </span>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Barra interactiva de filtros + Expandir / Compactar */}
              <div className="aia-review-toolbar">
                <div className="aia-review-filter-group" role="group" aria-label="Filtrar preguntas del intento">
                  {[
                    { id: 'all', label: `Todas (${questions.length})`, tone: 'neutral' },
                    { id: 'reinforce', label: `Por reforzar (${reinforceCount})`, tone: 'warn', disabled: reinforceCount === 0 },
                    { id: 'correct', label: `Acertadas (${correctCount})`, tone: 'ok', disabled: correctCount === 0 }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      disabled={f.disabled}
                      aria-pressed={reviewFilter === f.id}
                      onClick={() => runViewTransition(() => setReviewFilter(f.id))}
                      className={`aia-review-filter-pill tone-${f.tone} aia-tabular ${
                        reviewFilter === f.id ? 'active' : ''
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {visibleQuestionEntries.length > 1 && (
                  <button
                    type="button"
                    className="aia-attempt-q-toggle"
                    onClick={() => {
                      setExpandAllReview((v) => !v);
                      setExpandedReviewMap({});
                    }}
                    aria-expanded={expandAllReview}
                  >
                    <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                      {expandAllReview ? 'unfold_less' : 'unfold_more'}
                    </span>
                    <span>{expandAllReview ? 'Compactar' : 'Expandir'}</span>
                  </button>
                )}
              </div>

              {/* Desglose guiado paso a paso (1ª por reforzar abierta, resto en 1 línea limpia) */}
              <div className="aia-questions-stack aia-questions-stack-calm">
                {visibleQuestionEntries.map(({ q, qIdx, isCorrect }) => {
                  const isOpen = isReviewQuestionOpen(qIdx);
                  const targetSlideIdx = parseTargetSlideIndex(
                    q.remediationRef,
                    qIdx,
                    pkg?.slides?.length || 5
                  );

                  return (
                    <div
                      key={q.id || qIdx}
                      className={`aia-question-card aia-review-card-flat ${
                        isCorrect ? 'review-correct' : 'review-failed'
                      } ${isOpen ? 'is-open' : 'is-collapsed'}`}
                    >
                      <button
                        type="button"
                        className="aia-review-card-trigger"
                        onClick={() => toggleReviewQuestion(qIdx)}
                        aria-expanded={isOpen}
                      >
                        <div className="aia-question-meta">
                          <span className="aia-question-num aia-tabular">P{qIdx + 1}</span>
                          <span className="aia-question-skill">{q.skillTag}</span>
                        </div>
                        {!isOpen && (
                          <span className="aia-review-card-preview">{q.question}</span>
                        )}
                        <div className="aia-review-card-right">
                          <span className={`aia-review-status ${isCorrect ? 'ok' : 'fail'}`}>
                            {isCorrect ? '✓ Acertada' : 'Para reforzar'}
                          </span>
                          <span
                            className={`material-symbols-outlined aia-chevron-rotatable ${isOpen ? 'is-open' : ''}`}
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </div>
                      </button>

                      <div
                        className={`aia-collapse-shell ${isOpen ? 'is-open' : 'is-collapsed'}`}
                        aria-hidden={!isOpen}
                      >
                        <div className="aia-collapse-inner">
                          <div className="aia-review-flat-body">
                            <p className="aia-question-text">{q.question}</p>

                            {(() => {
                              const chosenIdx = displayedAttempt.answers?.[qIdx];
                              const hasChoice =
                                typeof chosenIdx === 'number' &&
                                chosenIdx >= 0 &&
                                chosenIdx < (q.options?.length || 0);
                              const chosenLetter = hasChoice
                                ? String.fromCharCode(65 + chosenIdx)
                                : null;
                              const chosenText = hasChoice
                                ? q.options[chosenIdx]
                                : 'Sin respuesta registrada';
                              return (
                                <div
                                  className={`aia-review-chosen-answer ${
                                    isCorrect ? 'is-ok' : 'is-fail'
                                  }`}
                                >
                                  <span
                                    className="material-symbols-outlined aia-icon-15"
                                    aria-hidden="true"
                                  >
                                    {isCorrect ? 'check_circle' : 'edit_note'}
                                  </span>
                                  <span>
                                    <strong>Tu respuesta:</strong>{' '}
                                    {chosenLetter ? `${chosenLetter} · ${chosenText}` : chosenText}
                                  </span>
                                </div>
                              );
                            })()}

                            <div className={`aia-review-feedback-strip ${isCorrect ? 'is-ok' : 'is-hint'}`}>
                              {isCorrect ? (
                                <p className="aia-review-ok-text">
                                  <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                                    verified
                                  </span>
                                  <span>
                                    <strong>¡Excelente!</strong> {q.explanation}
                                  </span>
                                </p>
                              ) : (
                                <div className="aia-review-hint-content">
                                  <p className="aia-review-hint-line">
                                    <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                                      lightbulb
                                    </span>
                                    <span>
                                      <strong>Pista para tu siguiente intento:</strong> {q.hint}
                                    </span>
                                  </p>
                                  <div className="aia-remediation-row">
                                    <span>Recurso recomendado: {q.remediationRef}</span>
                                    {onNavigateToMedia && (
                                      <div className="aia-remediation-btns">
                                        <button
                                          type="button"
                                          className="aia-link-pill"
                                          onClick={() =>
                                            onNavigateToMedia('slides', {
                                              slideIndex: targetSlideIdx,
                                              skillTag: q.skillTag,
                                              hint: q.hint,
                                              question: q.question,
                                              remediationRef: q.remediationRef
                                            })
                                          }
                                        >
                                          <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                                            slideshow
                                          </span>
                                          <span>Repasar Lámina {targetSlideIdx + 1}</span>
                                        </button>
                                        <button
                                          type="button"
                                          className="aia-link-pill"
                                          onClick={() => onNavigateToMedia('video')}
                                        >
                                          <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                                            smart_display
                                          </span>
                                          <span>Ver Video</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
