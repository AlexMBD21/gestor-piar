import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useAulaIa } from '../../../context/AulaIaContext';
import { speakTextSequence, stopSpeaking } from '../../../lib/speechHelper';
import {
  getScoreTone,
  computeAttemptGradeScale5,
  formatGradeScale5,
  getQuestionPointValue,
  formatQuestionPointValue,
  getGradePerformanceLabel
} from '../../../lib/aulaProgress';
import {
  prefersReducedMotion,
  runViewTransition,
  smoothScrollToElement
} from '../../../lib/motionCraft';
import { buildStudentQuizFeedback } from '../../../lib/quizFeedbackMessages';
import { enrichQuizQuestionsWithImages } from '../../../lib/quizImageResolver';
import AdaptiveInfographicViewer from './AdaptiveInfographicViewer';

const RING_RADIUS = 34;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const GRADING_TRANSITION_MS = 1050;
const REVEAL_CLOSE_RING_RADIUS = 15;
const REVEAL_CLOSE_RING_CIRCUMFERENCE = 2 * Math.PI * REVEAL_CLOSE_RING_RADIUS;
const REVEAL_AUTO_CLOSE_SEC = 6.5;

const CONFETTI_COLORS = [
  '#22c55e',
  '#facc15',
  '#38bdf8',
  '#fb7185',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#f472b6'
];

function launchCanvasConfetti(canvas, originRect) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const centerX = originRect ? originRect.left + originRect.width / 2 : width / 2;
  const topY = originRect ? originRect.top + 48 : height * 0.35;
  const leftX = originRect ? originRect.left + 28 : width * 0.38;
  const rightX = originRect ? originRect.right - 28 : width * 0.62;

  const particles = [];
  const spawnBurst = (x, y, angleCenterDeg, spreadDeg, count, speedMin, speedMax) => {
    for (let i = 0; i < count; i += 1) {
      const angleDeg = angleCenterDeg + (Math.random() - 0.5) * spreadDeg;
      const rad = (angleDeg * Math.PI) / 180;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      particles.push({
        x,
        y,
        vx: Math.cos(rad) * speed,
        vy: Math.sin(rad) * speed,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        isCircle: Math.random() < 0.22,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.24,
        tilt: Math.random() * Math.PI * 2,
        tiltSpeed: 0.08 + Math.random() * 0.12,
        wobblePhase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 95 + Math.random() * 45
      });
    }
  };

  // Oleada 1: disparo desde el centro superior y las dos esquinas del banner
  spawnBurst(centerX, topY, -90, 90, 44, 6.5, 13.5);
  spawnBurst(leftX, topY + 24, -118, 52, 24, 6, 12.5);
  spawnBurst(rightX, topY + 24, -62, 52, 24, 6, 12.5);

  const secondWaveTimer = window.setTimeout(() => {
    spawnBurst(centerX, topY + 8, -90, 110, 32, 5.5, 11.5);
  }, 220);

  let rafId = 0;
  const render = () => {
    ctx.clearRect(0, 0, width, height);
    let alive = 0;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.life += 1;
      if (p.life >= p.maxLife) continue;

      p.vx *= 0.985;
      p.vy = p.vy * 0.988 + 0.28; // gravedad natural + leve resistencia del aire
      p.wobblePhase += 0.1;
      p.x += p.vx + Math.sin(p.wobblePhase) * 0.65;
      p.y += p.vy;
      p.rotation += p.rotSpeed;
      p.tilt += p.tiltSpeed;

      const fadeStart = p.maxLife * 0.68;
      const alpha =
        p.life > fadeStart ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart)) : 1;

      if (alpha <= 0.01 || p.y > height + 30) continue;
      alive += 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.scale(1, Math.cos(p.tilt));
      ctx.fillStyle = p.color;

      if (p.isCircle) {
        ctx.beginPath();
        ctx.arc(0, 0, p.h * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }

    if (alive > 0) {
      rafId = window.requestAnimationFrame(render);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  };

  rafId = window.requestAnimationFrame(render);

  return () => {
    window.clearTimeout(secondWaveTimer);
    if (rafId) window.cancelAnimationFrame(rafId);
    ctx.clearRect(0, 0, width, height);
  };
}

function QuizRevealEmblem({ phase, tier }) {
  if (phase === 'grading') {
    return (
      <div className="aia-reveal-medallion phase-grading" aria-hidden="true">
        <span className="aia-reveal-medallion-pulse" />
        <span className="material-symbols-outlined aia-reveal-medallion-icon is-spinning">
          progress_activity
        </span>
      </div>
    );
  }

  const iconName =
    tier === 'tier-mastered'
      ? 'emoji_events'
      : tier === 'tier-good'
        ? 'workspace_premium'
        : 'trending_up';

  return (
    <div className={`aia-reveal-medallion ${tier}`} aria-hidden="true">
      <span className="aia-reveal-medallion-pulse" />
      <span className="material-symbols-outlined aia-reveal-medallion-icon">{iconName}</span>
    </div>
  );
}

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
  const [revealPhase, setRevealPhase] = useState('closed'); // 'closed' | 'grading' | 'reveal'
  const [isRevealAutoPressing, setIsRevealAutoPressing] = useState(false);
  const [resolvedImagesByIdx, setResolvedImagesByIdx] = useState({});
  const [loadedImageUrls, setLoadedImageUrls] = useState({});
  const [brokenImageUrls, setBrokenImageUrls] = useState({});
  const [zoomedImage, setZoomedImage] = useState(null);
  const [showInfographicSupport, setShowInfographicSupport] = useState(false);
  const revealModalRef = useRef(null);
  const shellRef = useRef(null);
  const confettiCanvasRef = useRef(null);
  const revealCloseRingRef = useRef(null);
  const revealTimerTweenRef = useRef(null);
  const isClosingRevealRef = useRef(false);
  const gradingTimeoutRef = useRef(null);
  const userStartedAttemptRef = useRef(false);
  const startTimeRef = useRef(Date.now());

  const stopSpeech = () => {
    stopSpeaking();
    setIsSpeakingQuestion(false);
    setIsSpeakingResult(false);
  };

  useEffect(() => {
    return () => {
      if (gradingTimeoutRef.current) window.clearTimeout(gradingTimeoutRef.current);
      stopSpeaking();
    };
  }, []);

  // Si los intentos llegan de forma asíncrona (hidratación local/nube) o cambia el paquete,
  // mostrar automáticamente los resultados salvo que el estudiante haya pulsado "Intentar de nuevo"
  useEffect(() => {
    userStartedAttemptRef.current = false;
    if (gradingTimeoutRef.current) window.clearTimeout(gradingTimeoutRef.current);
    setRevealPhase('closed');
    setShowInfographicSupport(false);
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
  const displayedAttemptNumber = displayedAttempt?.attemptNumber ?? null;

  useEffect(() => {
    if (!isInReviewMode || displayedAttemptNumber === null) return;
    setReviewFilter('all');
    setExpandAllReview(false);
    setExpandedReviewMap({});
  }, [isInReviewMode, displayedAttemptNumber, pkg?.id, questions.length]);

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

  const animateCloseRevealModal = () => {
    if (isClosingRevealRef.current) return;
    isClosingRevealRef.current = true;
    if (gradingTimeoutRef.current) window.clearTimeout(gradingTimeoutRef.current);
    revealTimerTweenRef.current?.kill();
    revealTimerTweenRef.current = null;
    stopSpeech();

    const modalEl = revealModalRef.current;
    if (!modalEl) {
      isClosingRevealRef.current = false;
      setIsRevealAutoPressing(false);
      setRevealPhase('closed');
      return;
    }

    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 768;

    if (isMobileViewport) {
      // Salida tipo Bottom Sheet hacia abajo en móvil
      gsap.to(modalEl, {
        yPercent: 105,
        duration: 0.3,
        ease: 'power3.in',
        onComplete: () => {
          isClosingRevealRef.current = false;
          setIsRevealAutoPressing(false);
          setRevealPhase('closed');
        }
      });
      return;
    }

    // Salida estilo ventana de Mac hacia abajo (dock minimize) en escritorio
    gsap.to(modalEl, {
      y: 120,
      scaleX: 0.72,
      scaleY: 0.52,
      opacity: 0,
      transformOrigin: '50% 100%',
      duration: 0.32,
      ease: 'power3.in',
      onComplete: () => {
        isClosingRevealRef.current = false;
        setIsRevealAutoPressing(false);
        setRevealPhase('closed');
      }
    });
  };

  // Entrada estilo Bottom Sheet en móvil / ventana Mac en escritorio + anillo temporizador + confeti al llegar
  useEffect(() => {
    if (revealPhase === 'closed' || !revealModalRef.current) return undefined;
    isClosingRevealRef.current = false;
    setIsRevealAutoPressing(false);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && revealPhase === 'reveal') {
        animateCloseRevealModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 768;
    let pressTimeoutId = null;
    let stopConfetti = null;
    let confettiDelayId = null;

    const triggerConfetti = () => {
      if (revealPhase !== 'reveal' || displayedPct < 60 || !confettiCanvasRef.current) return;
      const rect = revealModalRef.current?.getBoundingClientRect() || null;
      stopConfetti = launchCanvasConfetti(confettiCanvasRef.current, rect);
    };

    const ctx = gsap.context(() => {
      if (isMobileViewport) {
        if (revealPhase === 'grading') {
          // Desplegable Bottom Sheet desde abajo
          gsap.fromTo(
            revealModalRef.current,
            { yPercent: 105 },
            {
              yPercent: 0,
              duration: 0.42,
              ease: 'power3.out',
              clearProps: 'transform'
            }
          );
        } else {
          // Impulso final de llegada arriba y disparo de confetis justo al asentarse
          gsap.fromTo(
            revealModalRef.current,
            { yPercent: 22 },
            {
              yPercent: 0,
              duration: 0.36,
              ease: 'power3.out',
              clearProps: 'transform',
              onComplete: triggerConfetti
            }
          );
        }
      } else if (revealPhase === 'grading') {
        // Entrada desde abajo estilo ventana de Mac (emerge y despliega hacia arriba)
        gsap.fromTo(
          revealModalRef.current,
          {
            y: 130,
            scaleX: 0.72,
            scaleY: 0.54,
            opacity: 0,
            transformOrigin: '50% 100%'
          },
          {
            y: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            duration: 0.46,
            ease: 'back.out(1.25)',
            clearProps: 'transform,opacity'
          }
        );
      } else {
        // Micro-impulso al revelar el resultado sobre la misma ventana
        gsap.fromTo(
          revealModalRef.current,
          { y: 12, scale: 0.96, transformOrigin: '50% 100%' },
          {
            y: 0,
            scale: 1,
            duration: 0.34,
            ease: 'back.out(1.4)',
            clearProps: 'transform'
          }
        );
      }

      if (revealPhase === 'reveal' && revealCloseRingRef.current) {
        gsap.set(revealCloseRingRef.current, {
          strokeDashoffset: REVEAL_CLOSE_RING_CIRCUMFERENCE
        });

        revealTimerTweenRef.current = gsap.to(revealCloseRingRef.current, {
          strokeDashoffset: 0,
          duration: REVEAL_AUTO_CLOSE_SEC,
          ease: 'none',
          delay: 0.38,
          onComplete: () => {
            setIsRevealAutoPressing(true);
            pressTimeoutId = window.setTimeout(() => {
              animateCloseRevealModal();
            }, 150);
          }
        });
      }
    }, revealModalRef);

    // En escritorio dispara tras breve pausa; en móvil se dispara en onComplete al llegar arriba
    if (!isMobileViewport && revealPhase === 'reveal' && displayedPct >= 60) {
      confettiDelayId = window.setTimeout(triggerConfetti, 60);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (pressTimeoutId) window.clearTimeout(pressTimeoutId);
      if (confettiDelayId) window.clearTimeout(confettiDelayId);
      if (stopConfetti) stopConfetti();
      revealTimerTweenRef.current = null;
      ctx.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealPhase, displayedPct]);

  // Hidrata automáticamente 1 imagen educativa por pregunta desde Wikimedia/Wikipedia
  // si el paquete guardado aún no tiene URLs de imagen por pregunta
  useEffect(() => {
    if (questions.length === 0) return undefined;
    let cancelled = false;
    setResolvedImagesByIdx({});
    setLoadedImageUrls({});
    setBrokenImageUrls({});
    setZoomedImage(null);

    const hasMissing = questions.some((q) => !q?.imageUrl);
    if (!hasMissing) return undefined;

    enrichQuizQuestionsWithImages(questions, {
      subject: pkg?.subject || '',
      topic: pkg?.topic || '',
      verifyWithAi: true
    }).then((enrichedList) => {
      if (cancelled) return;
      const map = {};
      enrichedList.forEach((item, idx) => {
        if (item?.imageUrl) {
          map[idx] = {
            imageUrl: item.imageUrl,
            imageAlt: item.imageAlt || item.skillTag || `Imagen de apoyo pregunta ${idx + 1}`,
            imageSource: item.imageSource || 'Wikimedia'
          };
        }
      });
      setResolvedImagesByIdx(map);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg?.id, questions.length]);

  // Precarga en segundo plano las 5 imágenes del examen para cambio instantáneo entre P1..P5
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.Image !== 'function') return;
    questions.forEach((q, idx) => {
      const url = q?.imageUrl || resolvedImagesByIdx[idx]?.imageUrl;
      if (!url || loadedImageUrls[url] || brokenImageUrls[url]) return;
      const preloader = new window.Image();
      preloader.onload = () => {
        setLoadedImageUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
      };
      preloader.onerror = () => {
        setBrokenImageUrls((prev) => (prev[url] ? prev : { ...prev, [url]: true }));
      };
      preloader.src = url;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pkg?.id, questions.length, resolvedImagesByIdx]);

  // Cierre del visor ampliado de imagen con tecla Escape
  useEffect(() => {
    if (!zoomedImage) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setZoomedImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomedImage]);

  if (questions.length === 0) return null;

  const bestScorePct =
    attempts.length > 0 ? Math.max(...attempts.map((a) => a.percentage || 0)) : 0;
  const bestGrade5 =
    attempts.length > 0 ? Math.max(...attempts.map(computeAttemptGradeScale5)) : 0;
  const attemptsUsed = attempts.length;
  const remainingAttempts = Math.max(0, maxAttempts - attemptsUsed);
  const hasMastered = bestScorePct === 100;
  const canRetry = remainingAttempts > 0 && !hasMastered;

  const safeQIdx = Math.min(Math.max(0, currentQIdx), questions.length - 1);
  const currentQuestion = questions[safeQIdx];
  const pointsPerQuestion = getQuestionPointValue(questions.length);
  const pointsPerQuestionLabel = formatQuestionPointValue(pointsPerQuestion);
  const displayedGrade5 = displayedAttempt ? computeAttemptGradeScale5(displayedAttempt) : 0;
  const displayedGradeLabel = formatGradeScale5(displayedGrade5);
  const displayedPerformanceLabel = getGradePerformanceLabel(displayedGrade5);
  const displayedPointsPerQuestion =
    displayedAttempt?.pointsPerQuestion ||
    getQuestionPointValue(displayedAttempt?.totalQuestions || questions.length);
  const displayedPointsLabel = formatQuestionPointValue(displayedPointsPerQuestion);

  const handleSelectOption = (qIdx, optIdx) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
  };

  const scrollQuizIntoView = () => {
    if (!shellRef.current || typeof window === 'undefined') return;
    const isMobile = window.innerWidth <= 768;
    const isStandaloneStudent = Boolean(shellRef.current.closest('.aia-student-scroll-viewport'));
    const mobileHeader = isMobile && !isStandaloneStudent ? document.querySelector('.mobile-top-bar') : null;
    const headerBottom = mobileHeader ? mobileHeader.getBoundingClientRect().bottom : 56;
    const desiredOffset = isStandaloneStudent
      ? 10
      : isMobile
        ? Math.max(66, Math.round(headerBottom) + 10)
        : 14;
    const rect = shellRef.current.getBoundingClientRect();

    if (isMobile || rect.top < desiredOffset || rect.top > window.innerHeight * 0.45) {
      smoothScrollToElement(shellRef.current, {
        offset: desiredOffset,
        duration: 0.34
      });
    }
  };

  const handleJumpQuestion = (idx, { scrollToTopOfShell = false } = {}) => {
    if (idx < 0 || idx >= questions.length) return;
    stopSpeech();
    setCurrentQIdx(idx);
    if (scrollToTopOfShell) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => scrollQuizIntoView());
      });
    }
  };

  const handleStartNewAttempt = () => {
    if (!canRetry) return;
    stopSpeech();
    if (gradingTimeoutRef.current) window.clearTimeout(gradingTimeoutRef.current);
    setRevealPhase('closed');
    setShowInfographicSupport(false);
    userStartedAttemptRef.current = true;
    setSelectedAnswers({});
    setCurrentQIdx(0);
    startTimeRef.current = Date.now();
    setIsTakingNewAttempt(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollQuizIntoView());
    });
  };

  const handleBackToResults = () => {
    if (attempts.length === 0) return;
    stopSpeech();
    userStartedAttemptRef.current = false;
    setLastSubmittedAttempt(attempts[attempts.length - 1]);
    setIsTakingNewAttempt(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollQuizIntoView());
    });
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
    if (gradingTimeoutRef.current) window.clearTimeout(gradingTimeoutRef.current);
    const durationSec = Math.max(
      15,
      Math.round((Date.now() - startTimeRef.current) / 1000)
    );
    const createdAttempt = submitQuizAttempt(pkg, selectedAnswers, durationSec);
    if (createdAttempt) {
      userStartedAttemptRef.current = false;
      setLastSubmittedAttempt(createdAttempt);
      setIsTakingNewAttempt(false);
      setRevealPhase('grading');
      gradingTimeoutRef.current = window.setTimeout(() => {
        setRevealPhase('reveal');
      }, GRADING_TRANSITION_MS);
    }
  };

  const handleCloseRevealModal = () => {
    animateCloseRevealModal();
  };

  const handlePauseRevealTimer = () => {
    revealTimerTweenRef.current?.pause();
  };

  const handleResumeRevealTimer = () => {
    revealTimerTweenRef.current?.resume();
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
    <div ref={shellRef} className="aia-media-surface">
      {/* Cabecera de intentos y mejor puntaje (o modo vista previa no evaluativo para el docente) */}
      <div className="aia-media-header">
        <div className="aia-media-title-group">
          <span className="aia-step-pill">PASO 05 · Mi Examen de Refuerzo</span>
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
          <button
            type="button"
            className={`aia-btn-secondary aia-quiz-infographic-toggle ${showInfographicSupport ? 'is-open' : ''}`}
            onClick={() => setShowInfographicSupport((prev) => !prev)}
            aria-expanded={showInfographicSupport}
            aria-controls="aia-quiz-infographic-drawer"
            title="Consultar la infografía visual del tema sin perder tus respuestas"
          >
            <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
              {showInfographicSupport ? 'visibility_off' : 'schema'}
            </span>
            <span>{showInfographicSupport ? 'Ocultar infografía' : 'Ver infografía de apoyo'}</span>
          </button>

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
              <span className="aia-tabular">
                Mejor logro:{' '}
                {attemptsUsed > 0
                  ? `${formatGradeScale5(bestGrade5)} / 5.0 (${bestScorePct}%)`
                  : '0.0 / 5.0'}
              </span>
            </div>
          )}
          {fullscreenButton}
        </div>
      </div>

      {showInfographicSupport && (
        <div
          id="aia-quiz-infographic-drawer"
          className="aia-quiz-infographic-drawer"
          role="region"
          aria-label="Infografía de apoyo rápido"
        >
          <AdaptiveInfographicViewer
            pkg={pkg}
            isMirrorPreview={isMirrorPreview}
            compact={true}
          />
        </div>
      )}

      {/* Modo 1: Estudiante respondiendo 1 pregunta a la vez (o docente revisando preguntas en modo vista previa) */}
      {(isTakingNewAttempt || isMirrorPreview) && currentQuestion ? (
        <form onSubmit={handleSubmit} className="aia-quiz-form aia-quiz-fixed-shell">
          <div className="aia-stage-scroll-body aia-quiz-scroll-inner">
            <div className="aia-quiz-stepper-top">
            <div className="aia-quiz-stepper-info">
              <strong>
                {isMirrorPreview
                  ? `Vista previa · Pregunta #${safeQIdx + 1} de ${questions.length}`
                  : `Intento #${attemptsUsed + 1} de ${maxAttempts} · Pregunta #${safeQIdx + 1} de ${questions.length}`}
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
                    aria-label={`Pregunta ${idx + 1}`}
                    title={`Pregunta #${idx + 1}`}
                    className={`aia-quiz-q-pill aia-tabular ${isCurrent ? 'current' : ''} ${
                      isAnswered ? 'answered' : ''
                    }`}
                  >
                    {isAnswered ? `✓ ${idx + 1}` : `${idx + 1}`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="aia-question-card aia-question-card-focus">
            <div className="aia-question-card-top">
              <div className="aia-question-meta">
                <span className="aia-question-num aia-tabular">
                  Pregunta #{safeQIdx + 1} de {questions.length}
                </span>
                <span className="aia-grade-points-chip aia-tabular">
                  Valor: {pointsPerQuestionLabel} / 5.0
                </span>
                {currentQuestion.unitRef && (
                  <span className="aia-unit-ref-chip">{currentQuestion.unitRef}</span>
                )}
                {currentQuestion.skillTag && (
                  <span className="aia-question-skill">{currentQuestion.skillTag}</span>
                )}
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

            {(() => {
              const resolvedVisual = resolvedImagesByIdx[safeQIdx];
              const visualUrl = currentQuestion.imageUrl || resolvedVisual?.imageUrl || '';
              const visualAlt =
                currentQuestion.imageAlt ||
                resolvedVisual?.imageAlt ||
                currentQuestion.skillTag ||
                'Imagen de apoyo';
              const visualSource =
                currentQuestion.imageSource || resolvedVisual?.imageSource || 'Wikimedia';
              const showVisual = Boolean(visualUrl) && !brokenImageUrls[visualUrl];
              const isVisualReady = Boolean(loadedImageUrls[visualUrl]);

              return (
                <>
                  <p className="aia-question-text aia-question-text-lg">
                    {currentQuestion.question}
                  </p>

                  <div
                    className={
                      showVisual
                        ? 'aia-options-visual-arena'
                        : 'aia-options-grid'
                    }
                  >
                    {(currentQuestion.options || []).map((optText, optIdx) => {
                      const isSelected = selectedAnswers[safeQIdx] === optIdx;
                      const letter = String.fromCharCode(65 + optIdx);
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectOption(safeQIdx, optIdx)}
                          className={`aia-option-btn ${showVisual ? `aia-arena-opt-${optIdx}` : ''} ${
                            isSelected ? 'selected' : ''
                          }`}
                        >
                          <span className="aia-option-letter">{letter}</span>
                          <span className="aia-option-label">{optText}</span>
                        </button>
                      );
                    })}

                    {showVisual && (
                      <button
                        type="button"
                        className={`aia-question-visual-card aia-arena-visual ${
                          isVisualReady ? 'is-ready' : 'is-loading'
                        }`}
                        onClick={() =>
                          setZoomedImage({
                            url: visualUrl,
                            alt: visualAlt,
                            source: visualSource
                          })
                        }
                        title="Ampliar imagen de apoyo"
                        aria-label={`Ampliar imagen de apoyo: ${visualAlt}`}
                      >
                        {!isVisualReady && (
                          <span className="aia-question-visual-skeleton" aria-hidden="true" />
                        )}
                        <img
                          key={visualUrl}
                          src={visualUrl}
                          alt={visualAlt}
                          decoding="async"
                          onLoad={() =>
                            setLoadedImageUrls((prev) =>
                              prev[visualUrl] ? prev : { ...prev, [visualUrl]: true }
                            )
                          }
                          onError={() =>
                            setBrokenImageUrls((prev) => ({ ...prev, [visualUrl]: true }))
                          }
                        />
                        <span className="aia-question-visual-zoom-pill" aria-hidden="true">
                          <span className="material-symbols-outlined aia-icon-15">zoom_in</span>
                        </span>
                        <span className="aia-question-visual-caption">
                          <span className="aia-question-visual-alt">{visualAlt}</span>
                        </span>
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
          </div>

          <div className="aia-slide-footer">
            <button
              type="button"
              className="aia-btn-secondary"
              onClick={() => handleJumpQuestion(safeQIdx - 1, { scrollToTopOfShell: true })}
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
                onClick={() => handleJumpQuestion(safeQIdx + 1, { scrollToTopOfShell: true })}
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
                onClick={() => handleJumpQuestion(0, { scrollToTopOfShell: true })}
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
              <div className={`aia-result-hero-card aia-result-hero-calm ${resultTier}`}>
                <div className="aia-result-hero-main">
                  {/* Anillo SVG sereno animado (reemplaza la caja naranja sólida) */}
                  <div
                    className={`aia-result-ring-wrap ${resultTier}`}
                    aria-label={`Calificación: ${displayedGradeLabel} / 5.0 — ${displayedPerformanceLabel} (${correctCount} de ${displayedAttempt.totalQuestions || questions.length} correctas, ${displayedAttempt.percentage}%)`}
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
                      <strong>{displayedGradeLabel}</strong>
                      <span>/ 5.0</span>
                    </div>
                  </div>

                  <div className="aia-result-hero-copy">
                    <div className="aia-result-hero-kicker-row">
                      <span className="aia-result-hero-kicker aia-tabular">
                        Intento #{displayedAttempt.attemptNumber} de {maxAttempts}
                      </span>
                      <span className={`aia-result-outcome-pill ${resultTier}`}>
                        <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                          {displayedFeedback.icon}
                        </span>
                        <span>{displayedPerformanceLabel}</span>
                      </span>
                    </div>
                    <h4 className="aia-tabular">
                      Calificación: {displayedGradeLabel} / 5.0 ·{' '}
                      {displayedFeedback.outcome === 'mastered'
                        ? 'Dominio completo del tema'
                        : displayedFeedback.outcome === 'passed'
                          ? 'Examen superado'
                          : 'Resumen de tu práctica'}
                    </h4>
                    <div className="aia-result-grade-meta aia-tabular">
                      <span>
                        {correctCount} de {displayedAttempt.totalQuestions || questions.length}{' '}
                        correctas ({displayedAttempt.percentage}%)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Valor por pregunta: {displayedPointsLabel} pts</span>
                    </div>
                    <p className="aia-result-action-note">{displayedFeedback.actionNote}</p>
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
                                <strong>{formatGradeScale5(computeAttemptGradeScale5(att))}/5.0</strong>
                                <span>({att.percentage}%)</span>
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
                          <span className="aia-question-num aia-tabular">#{qIdx + 1}</span>
                          {q.unitRef && <span className="aia-unit-ref-chip">{q.unitRef}</span>}
                          <span className="aia-question-skill">{q.skillTag}</span>
                        </div>
                        {!isOpen && (
                          <span className="aia-review-card-preview">{q.question}</span>
                        )}
                        <div className="aia-review-card-right">
                          <span className={`aia-question-earned-pts aia-tabular ${isCorrect ? 'ok' : 'fail'}`}>
                            {isCorrect ? `+${displayedPointsLabel} pts` : '0.0 pts'}
                          </span>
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

      {/* Aviso flotante informativo de 2 fases (portal en document.body para evitar recortes de contenedores) */}
      {revealPhase !== 'closed' &&
        isInReviewMode &&
        displayedAttempt &&
        displayedFeedback &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="aia-quiz-reveal-backdrop"
            role="status"
            aria-live="polite"
            aria-labelledby="aia-quiz-reveal-title"
          >
            {/* Canvas de confeti 60fps disparado desde el banner cuando el estudiante gana */}
            {revealPhase === 'reveal' && displayedFeedback.passed && (
              <canvas ref={confettiCanvasRef} className="aia-confetti-canvas" aria-hidden="true" />
            )}

            <div
              ref={revealModalRef}
              className={`aia-quiz-reveal-modal ${
                revealPhase === 'grading' ? 'phase-grading' : displayedFeedback.tier
              }`}
              onMouseEnter={handlePauseRevealTimer}
              onMouseLeave={handleResumeRevealTimer}
              onFocus={handlePauseRevealTimer}
              onBlur={handleResumeRevealTimer}
            >
              {/* Cabecera visual a color completo con medallón de alto contraste y ondas suaves */}
              <div
                className={`aia-quiz-reveal-hero ${
                  revealPhase === 'grading' ? 'phase-grading' : displayedFeedback.tier
                }`}
              >
                {revealPhase === 'reveal' && (
                  <button
                    type="button"
                    className={`aia-quiz-reveal-close ${isRevealAutoPressing ? 'is-auto-pressing' : ''}`}
                    onClick={handleCloseRevealModal}
                    aria-label="Cerrar aviso de calificación"
                    title="Cerrar (se cierra automáticamente al completar el círculo; pasa el cursor para pausar)"
                  >
                    <svg
                      className="aia-quiz-reveal-close-ring"
                      viewBox="0 0 36 36"
                      width="36"
                      height="36"
                      aria-hidden="true"
                    >
                      <circle
                        className="aia-quiz-reveal-close-track"
                        cx="18"
                        cy="18"
                        r={REVEAL_CLOSE_RING_RADIUS}
                      />
                      <circle
                        ref={revealCloseRingRef}
                        className="aia-quiz-reveal-close-progress"
                        cx="18"
                        cy="18"
                        r={REVEAL_CLOSE_RING_RADIUS}
                        strokeDasharray={REVEAL_CLOSE_RING_CIRCUMFERENCE}
                        strokeDashoffset={REVEAL_CLOSE_RING_CIRCUMFERENCE}
                      />
                    </svg>
                    <span className="material-symbols-outlined aia-icon-17" aria-hidden="true">
                      close
                    </span>
                  </button>
                )}

                <QuizRevealEmblem phase={revealPhase} tier={displayedFeedback.tier} />

                {revealPhase === 'reveal' && (
                  <div className="aia-quiz-reveal-score-badge aia-tabular">
                    <strong>{displayedGradeLabel} / 5.0</strong>
                    <span>
                      {displayedPerformanceLabel} · {displayedAttempt.score || 0} de{' '}
                      {displayedAttempt.totalQuestions || questions.length} correctas (
                      {displayedAttempt.percentage}%)
                    </span>
                  </div>
                )}

                {/* Nubes / ondas suaves en la base del header a color */}
                <svg
                  className="aia-quiz-reveal-clouds"
                  viewBox="0 0 420 46"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M0 46V28C22 14 54 12 82 24C108 10 144 10 172 24C198 14 232 14 256 26C284 12 322 10 350 24C376 14 402 18 420 28V46H0Z"
                    fill="currentColor"
                    opacity="0.35"
                  />
                  <path
                    d="M0 46V34C30 22 66 22 96 34C126 18 168 20 198 34C228 22 268 22 296 34C328 20 374 20 420 34V46H0Z"
                    fill="currentColor"
                  />
                </svg>
              </div>

              {/* Cuerpo puramente informativo (sin botones inferiores; las acciones viven en el resumen detrás) */}
              <div className="aia-quiz-reveal-body">
                {revealPhase === 'grading' ? (
                  <>
                    <span className="aia-quiz-reveal-kicker">Revisando tus respuestas</span>
                    <h3 id="aia-quiz-reveal-title" className="aia-quiz-reveal-title">
                      Calculando tu calificación...
                    </h3>
                    <p className="aia-quiz-reveal-phrase">
                      Preparando tu resultado y consejos personalizados.
                    </p>
                    <div className="aia-quiz-grading-bar" aria-hidden="true">
                      <div className="aia-quiz-grading-bar-fill" />
                    </div>
                  </>
                ) : (
                  <>
                    <span className={`aia-result-outcome-pill ${displayedFeedback.tier} aia-tabular`}>
                      Calificación: {displayedGradeLabel} / 5.0 · {displayedPerformanceLabel}
                    </span>
                    <h3 id="aia-quiz-reveal-title" className="aia-quiz-reveal-title">
                      {displayedFeedback.title}
                    </h3>
                    <p className="aia-quiz-reveal-phrase">{displayedFeedback.freshPhrase}</p>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
      {/* Visor ampliado de la imagen de apoyo de la pregunta (accesibilidad DUA / baja visión) */}
      {zoomedImage &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="aia-question-zoom-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={zoomedImage.alt}
            onClick={(event) => {
              if (event.target === event.currentTarget) setZoomedImage(null);
            }}
          >
            <div className="aia-question-zoom-card">
              <button
                type="button"
                className="aia-question-zoom-close"
                onClick={() => setZoomedImage(null)}
                aria-label="Cerrar imagen ampliada"
              >
                <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                  close
                </span>
              </button>
              <img src={zoomedImage.url} alt={zoomedImage.alt} />
              <div className="aia-question-zoom-meta">
                <strong>{zoomedImage.alt}</strong>
                <span>Fuente: {zoomedImage.source}</span>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
