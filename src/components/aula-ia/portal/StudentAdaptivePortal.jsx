import { useEffect, useMemo, useRef, useState } from 'react';
import { computePackageMetrics, formatGradeScale5 } from '../../../lib/aulaProgress';
import { hydrateCoherentPackage } from '../../../lib/piarAiEngine';
import { runViewTransition, smoothScrollToElement } from '../../../lib/motionCraft';
import { useAulaIa } from '../../../context/AulaIaContext';
import { findMatchingTeacherCourse } from '../../../lib/teacherCourseUtils';
import { normalizeCourseMaterialsBucket } from '../../../lib/studyDocumentUtils';
import { useFullscreenToggle } from '../shared/useFullscreenToggle';
import StudyDocumentViewer from '../shared/StudyDocumentViewer';
import AdaptiveSlidesViewer from './AdaptiveSlidesViewer';
import AdaptiveVideoGuide from './AdaptiveVideoGuide';
import AdaptiveInfographicViewer from './AdaptiveInfographicViewer';
import AdaptiveGamesArena from './AdaptiveGamesArena';
import AdaptiveQuizMultiAttempt from './AdaptiveQuizMultiAttempt';

const VALID_STUDENT_MODULES = new Set(['slides', 'video', 'infographic', 'games', 'quiz']);

function loadSavedStudentModule(pkgId) {
  if (!pkgId) return 'slides';
  try {
    const raw = window.sessionStorage.getItem('piar_student_active_module');
    if (!raw) return 'slides';
    const parsed = JSON.parse(raw);
    if (parsed?.pkgId === pkgId && VALID_STUDENT_MODULES.has(parsed?.module)) {
      return parsed.module;
    }
  } catch {
    // Ignorar valores antiguos o restricciones de almacenamiento
  }
  return 'slides';
}

export default function StudentAdaptivePortal({
  pkg: rawPkg,
  activity,
  isMirrorPreview = false,
  hideStandaloneBar = false,
  externalFullscreen = false,
  onToggleExternalFullscreen,
  studentProfile,
  onBackToSubjects,
  onSignOutStudent,
  initialSlideRequest = null
}) {
  const pkg = useMemo(() => hydrateCoherentPackage(rawPkg), [rawPkg]);
  const [activeModule, setActiveModule] = useState(() =>
    initialSlideRequest ? 'slides' : loadSavedStudentModule(rawPkg?.id)
  ); // 'slides' | 'video' | 'games' | 'quiz'
  const [remediationFocus, setRemediationFocus] = useState(() =>
    initialSlideRequest
      ? { slideIndex: initialSlideRequest.slideIndex, isSelfReview: true }
      : null
  );
  const [showGuide, setShowGuide] = useState(false);
  const [highlightGuide, setHighlightGuide] = useState(true);
  const [openReadingSlotId, setOpenReadingSlotId] = useState(null);
  const portalContainerRef = useRef(null);
  const stageContainerRef = useRef(null);
  const prevPkgIdRef = useRef(pkg?.id || null);
  const aulaCtx = useAulaIa();
  const { isFullscreen, toggleFullscreen: handleToggleFullscreen } = useFullscreenToggle(
    portalContainerRef
  );

  useEffect(() => {
    if (!initialSlideRequest) return;
    setActiveModule('slides');
    setRemediationFocus({
      slideIndex: initialSlideRequest.slideIndex,
      isSelfReview: true,
      nonce: initialSlideRequest.nonce
    });
  }, [initialSlideRequest]);

  useEffect(() => {
    if (!pkg?.id) return;
    setHighlightGuide(true);
    setShowGuide(false);
    setOpenReadingSlotId(null);
    if (prevPkgIdRef.current && prevPkgIdRef.current !== pkg.id) {
      setActiveModule('slides');
      if (!initialSlideRequest) {
        setRemediationFocus(null);
      }
    }
    prevPkgIdRef.current = pkg.id;
  }, [pkg?.id, initialSlideRequest]);

  useEffect(() => {
    if (!pkg?.id) return;
    try {
      window.sessionStorage.setItem(
        'piar_student_active_module',
        JSON.stringify({ pkgId: pkg.id, module: activeModule })
      );
    } catch {
      // Ignorar restricciones de almacenamiento
    }
  }, [pkg?.id, activeModule]);

  if (!pkg) {
    return (
      <div className="aia-bento-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
        <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--primary)' }}>
          auto_awesome
        </span>
        <h3 style={{ marginTop: '12px' }}>Preparando tu Aula Adaptativa...</h3>
        <p style={{ color: 'var(--text-muted)', maxWidth: '480px', margin: '8px auto 0' }}>
          Tu profesor aún no ha publicado una misión de refuerzo activa para este periodo.
        </p>
      </div>
    );
  }

  const studentDiag = pkg.studentDiagnosis || {};
  const {
    slidesPct,
    videoPct,
    infographicViewed,
    infographicPct,
    totalGames,
    gamesCompletedCount,
    gamesMaxPercent: gamesPct,
    quizDone: quizCompleted,
    bestQuizGrade5
  } = computePackageMetrics(pkg, activity);
  const unitReadings = Array.isArray(pkg.unitReadings) ? pkg.unitReadings : [];
  const activeReadingUnit =
    unitReadings.find((u) => u.slotId === openReadingSlotId && u.unlocked && u.hasMaterial) || null;

  const switchModule = (nextModule) => {
    runViewTransition(() => setActiveModule(nextModule));
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const targetEl = stageContainerRef.current;
          if (!targetEl) return;
          const isStandaloneStudent = Boolean(targetEl.closest('.aia-student-scroll-viewport'));
          const mobileHeader = !isStandaloneStudent ? document.querySelector('.mobile-top-bar') : null;
          const headerBottom = mobileHeader ? mobileHeader.getBoundingClientRect().bottom : 56;
          const desiredOffset = isStandaloneStudent ? 10 : Math.max(66, Math.round(headerBottom) + 10);
          smoothScrollToElement(targetEl, { offset: desiredOffset, duration: 0.34 });
        });
      });
    }
  };

  const handleNavigateFromQuiz = (targetModule, context = null) => {
    const safeTarget = targetModule === 'audio' ? 'slides' : targetModule;
    if (safeTarget === 'slides' && context) {
      setRemediationFocus(context);
    } else {
      setRemediationFocus(null);
    }
    switchModule(safeTarget);
  };

  const modules = [
    {
      id: 'slides',
      step: '01',
      icon: 'slideshow',
      label: 'Diapositivas',
      metric: `${slidesPct}%`,
      progress: slidesPct,
      done: slidesPct >= 100
    },
    {
      id: 'video',
      step: '02',
      icon: 'smart_display',
      label: 'Video YouTube',
      metric: videoPct > 0 ? `${videoPct}%` : 'Ver video',
      progress: videoPct,
      done: videoPct >= 90
    },
    {
      id: 'infographic',
      step: '03',
      icon: 'schema',
      label: 'Infografía',
      metric: infographicViewed ? 'Vista' : 'Ver guía',
      progress: infographicPct,
      done: infographicViewed
    },
    {
      id: 'games',
      step: '04',
      icon: 'sports_esports',
      label: 'Juegos',
      metric: gamesCompletedCount > 0 ? `${gamesCompletedCount}/${totalGames}` : 'Jugar',
      progress: gamesPct,
      done: gamesCompletedCount >= totalGames
    },
    {
      id: 'quiz',
      step: '05',
      icon: 'quiz',
      label: 'Mi Examen',
      metric:
        quizCompleted && bestQuizGrade5 !== null
          ? `Nota ${formatGradeScale5(bestQuizGrade5)}/5.0`
          : `${pkg.maxAttempts || 3} int.`,
      progress: quizCompleted ? 100 : 0,
      done: quizCompleted
    }
  ];

  const isAnyFullscreen = isFullscreen || externalFullscreen;

  const fullscreenButton = (
    <button
      type="button"
      className={`aia-portal-fs-btn aia-stage-fs-btn ${isAnyFullscreen ? 'active' : ''}`}
      onClick={onToggleExternalFullscreen ? onToggleExternalFullscreen : handleToggleFullscreen}
      title={isAnyFullscreen ? 'Salir de pantalla completa (Esc)' : 'Ver en pantalla completa'}
      aria-label={isAnyFullscreen ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
      aria-pressed={isAnyFullscreen}
    >
      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
        {isAnyFullscreen ? 'fullscreen_exit' : 'fullscreen'}
      </span>
    </button>
  );

  return (
    <div
      ref={portalContainerRef}
      className={`aia-student-portal-wrap ${isFullscreen ? 'is-fullscreen' : ''}`}
    >
      {/* Barra superior estudiantil (solo si no la provee la página contenedora) */}
      {!isMirrorPreview && !hideStandaloneBar && !isAnyFullscreen && (
        <header className="aia-student-standalone-bar">
          <div className="aia-student-brand">
            <div className="aia-student-brand-badge">
              <span className="material-symbols-outlined">school</span>
            </div>
            <div>
              <h2>Mi Aula Adaptativa · Gestor PIAR</h2>
              <span>
                Estudiante: <strong>{pkg.studentName || studentProfile?.nombreCompleto}</strong> ·{' '}
                {studentProfile?.isUniversity
                  ? pkg.studentGrade ||
                    [studentProfile?.semestre, studentProfile?.programaAcademico]
                      .filter(Boolean)
                      .join(' · ')
                  : `Grado ${pkg.studentGrade || studentProfile?.grado || '—'}`}
              </span>
            </div>
          </div>

          {onSignOutStudent && (
            <button type="button" className="aia-btn-secondary" onClick={onSignOutStudent}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                logout
              </span>
              <span>Salir de Mi Aula</span>
            </button>
          )}
        </header>
      )}

      {/* Cabecera compacta de foco de estudio + Guía y meta colapsable (se oculta en pantalla completa) */}
      {!isAnyFullscreen && (
        <section className="aia-portal-focus-wrap">
          <div className="aia-portal-focus-header">
            <div className="aia-portal-focus-main">
              <div className="aia-portal-focus-badges">
                {!isMirrorPreview && onBackToSubjects && (
                  <button
                    type="button"
                    className="aia-back-subjects-btn"
                    onClick={onBackToSubjects}
                    title="Volver a la lista de tus materias"
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                      arrow_back
                    </span>
                    <span>Mis Materias</span>
                  </button>
                )}

                {!isMirrorPreview && (
                  <span className="aia-subject-tag">
                    <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                      auto_awesome
                    </span>
                    <span>{pkg.subject}</span>
                  </span>
                )}

                {isMirrorPreview && (
                  <span className="aia-mirror-indicator">
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                      visibility
                    </span>
                    <span>Vista Estudiante · {pkg.studentFirstName || 'Alumno'}</span>
                  </span>
                )}
              </div>

              <strong className="aia-portal-focus-topic" title={pkg.topic}>
                {pkg.topic}
              </strong>
            </div>

            <div className="aia-portal-focus-actions">
              <button
                type="button"
                className={`aia-portal-guide-toggle ${showGuide ? 'is-open' : ''} ${
                  highlightGuide && !showGuide ? 'is-attention' : ''
                }`}
                onMouseEnter={() => setHighlightGuide(false)}
                onClick={() => {
                  setHighlightGuide(false);
                  setShowGuide((prev) => !prev);
                }}
                aria-expanded={showGuide}
                aria-controls="aia-portal-guide-drawer"
                title="Ver tu meta de hoy y consejos personalizados"
              >
                <span className="aia-guide-icon-badge" aria-hidden="true">
                  <svg
                    className="aia-guide-bulb-svg"
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                  >
                    {/* Relleno amarillo del vidrio (se enciende y parpadea solo esta parte) */}
                    <path
                      className="aia-guide-bulb-glass"
                      d="M12 2.5C7.9 2.5 5 5.4 5 9.2C5 11.7 6.3 13.4 7.5 14.9C8.2 15.8 8.7 16.6 8.9 17.4H15.1C15.3 16.6 15.8 15.8 16.5 14.9C17.7 13.4 19 11.7 19 9.2C19 5.4 16.1 2.5 12 2.5Z"
                    />
                    {/* Contorno del vidrio */}
                    <path
                      d="M12 2.5C7.9 2.5 5 5.4 5 9.2C5 11.7 6.3 13.4 7.5 14.9C8.2 15.8 8.7 16.6 8.9 17.4H15.1C15.3 16.6 15.8 15.8 16.5 14.9C17.7 13.4 19 11.7 19 9.2C19 5.4 16.1 2.5 12 2.5Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    {/* Reflejo curvo superior izquierdo */}
                    <path
                      className="aia-guide-bulb-shine"
                      d="M7.6 8.6C7.8 7 8.8 5.8 10.2 5.2"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                    {/* Filamento interno */}
                    <path
                      d="M10.4 17.2V13.6C10.4 12.8 9.7 12.2 9 12.6C8.4 13 8.8 14 9.6 14H14.4C15.2 14 15.6 13 15 12.6C14.3 12.2 13.6 12.8 13.6 13.6V17.2"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Base roscada */}
                    <rect
                      x="8.7"
                      y="17.4"
                      width="6.6"
                      height="3"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M9.8 20.4C10.2 21.3 11 21.8 12 21.8C13 21.8 13.8 21.3 14.2 20.4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span>Guía y meta</span>
                <span
                  className={`material-symbols-outlined aia-chevron-rotatable ${showGuide ? 'is-open' : ''}`}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>
            </div>
          </div>

          <div
            className={`aia-collapse-shell ${showGuide ? 'is-open' : 'is-collapsed'}`}
            aria-hidden={!showGuide}
          >
            <div className="aia-collapse-inner">
              <div id="aia-portal-guide-drawer" className="aia-portal-guide-drawer">
                {(studentDiag.greetingTitle || studentDiag.encouragementMessage) && (
                  <div className="aia-portal-guide-intro">
                    {studentDiag.greetingTitle && (
                      <h3 className="aia-friendly-title">{studentDiag.greetingTitle}</h3>
                    )}
                    {studentDiag.encouragementMessage && (
                      <p className="aia-friendly-message">{studentDiag.encouragementMessage}</p>
                    )}
                  </div>
                )}

                <div className="aia-friendly-highlights">
                  <div className="aia-friendly-pill-box">
                    <div className="aia-friendly-pill-icon goal">
                      <span className="material-symbols-outlined">flag</span>
                    </div>
                    <div className="aia-friendly-pill-content">
                      <small>Tu Meta de Hoy</small>
                      <strong>
                        {studentDiag.learningGoal || 'Completar tu ruta de refuerzo paso a paso.'}
                      </strong>
                    </div>
                  </div>
                  <div className="aia-friendly-pill-box">
                    <div className="aia-friendly-pill-icon tip">
                      <span className="material-symbols-outlined">bolt</span>
                    </div>
                    <div className="aia-friendly-pill-content">
                      <small>Consejo Personalizado</small>
                      <strong>
                        {studentDiag.superpowerTip || 'Aprende a tu propio ritmo con calma.'}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Stepper compacto de los 4 pasos */}
      <div className="aia-stepper-with-fs is-full-width">
        <nav className="aia-student-module-grid aia-stepper-compact" aria-label="Ruta de estudio y evaluación">
          {modules.map((m) => {
            const isActive = activeModule === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  if (m.id !== 'slides') setRemediationFocus(null);
                  switchModule(m.id);
                }}
                aria-current={isActive ? 'step' : undefined}
                className={`aia-module-nav-card ${isActive ? 'active' : ''} ${m.done ? 'completed' : ''}`}
              >
                <div className="aia-module-nav-inline">
                  <span className="aia-module-icon-wrap">
                    <span className="material-symbols-outlined aia-module-icon">{m.icon}</span>
                  </span>
                  <div className="aia-module-text-stack">
                    <div className="aia-module-nav-top">
                      <span className="aia-module-step aia-tabular">PASO {m.step}</span>
                      <span className={`aia-module-metric aia-tabular ${m.done ? 'done' : ''}`}>
                        {m.done ? `✓ ${m.metric}` : m.metric}
                      </span>
                    </div>
                    <span className="aia-module-label">{m.label}</span>
                  </div>
                </div>
                <div className="aia-module-mini-bar" aria-hidden="true">
                  <div
                    className="aia-module-mini-bar-fill"
                    style={{ width: `${Math.max(isActive ? 14 : 0, m.progress)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Franja de unidades y lectura universitaria (solo cuando el estudiante/paquete es universitario e incluye unitReadings) */}
      {!isAnyFullscreen && (studentProfile?.isUniversity || pkg?.isUniversity) && unitReadings.length > 0 && (
        <section className="aia-unit-readings-strip" aria-label="Unidades y lectura del curso">
          <div className="aia-unit-readings-head">
            <div className="aia-unit-readings-title">
              <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                menu_book
              </span>
              <strong>Unidades y lectura del curso</strong>
            </div>

            <div className="aia-unit-readings-pills" role="group" aria-label="Unidades del curso">
              {unitReadings.map((unit) => {
                const isClickable = Boolean(unit.unlocked && unit.hasMaterial);
                const isOpen = openReadingSlotId === unit.slotId && isClickable;

                if (!unit.unlocked) {
                  return (
                    <button
                      key={unit.slotId}
                      type="button"
                      disabled
                      className="aia-unit-reading-pill is-locked"
                      title="Bloqueada — tu docente la habilitará al avanzar el corte"
                      aria-label={`${unit.label}: Bloqueada — tu docente la habilitará al avanzar el corte`}
                    >
                      <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                        lock
                      </span>
                      <span className="aia-tabular">{unit.shortLabel || unit.label}</span>
                    </button>
                  );
                }

                if (!unit.hasMaterial) {
                  return (
                    <span
                      key={unit.slotId}
                      className="aia-unit-reading-pill is-empty"
                      title={`${unit.label}: habilitada sin documento adjunto aún`}
                    >
                      <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                        lock_open
                      </span>
                      <span className="aia-tabular">{unit.shortLabel || unit.label}</span>
                    </span>
                  );
                }

                return (
                  <button
                    key={unit.slotId}
                    type="button"
                    className={`aia-unit-reading-pill is-unlocked ${isOpen ? 'is-open' : ''}`}
                    aria-expanded={isOpen}
                    aria-controls={`aia-unit-reading-panel-${unit.slotId}`}
                    onClick={() =>
                      setOpenReadingSlotId((prev) => (prev === unit.slotId ? null : unit.slotId))
                    }
                    title={`Abrir lectura de ${unit.label}${unit.fileName ? ` · ${unit.fileName}` : ''}`}
                  >
                    <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                      lock_open
                    </span>
                    <span className="aia-tabular">{unit.shortLabel || unit.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeReadingUnit && (
            <div
              id={`aia-unit-reading-panel-${activeReadingUnit.slotId}`}
              className="aia-unit-reading-panel"
              role="region"
              aria-label={`Lectura de ${activeReadingUnit.label}`}
            >
              <div className="aia-unit-reading-panel-head">
                <div className="aia-unit-reading-panel-meta">
                  <span className="aia-unit-ref-chip">{activeReadingUnit.label}</span>
                  {activeReadingUnit.corte && (
                    <span className="aia-unit-reading-corte">{activeReadingUnit.corte}</span>
                  )}
                  {activeReadingUnit.fileName && (
                    <strong className="aia-unit-reading-filename">
                      {activeReadingUnit.fileName}
                    </strong>
                  )}
                </div>
                <button
                  type="button"
                  className="aia-unit-reading-close"
                  onClick={() => setOpenReadingSlotId(null)}
                  aria-label={`Cerrar lectura de ${activeReadingUnit.label}`}
                >
                  <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              {Array.isArray(activeReadingUnit.topics) && activeReadingUnit.topics.length > 0 && (
                <div className="aia-unit-reading-topics">
                  {activeReadingUnit.topics.map((topicItem, idx) => (
                    <span key={`utopic-${idx}`} className="aia-unit-reading-topic-chip">
                      {topicItem}
                    </span>
                  ))}
                </div>
              )}

              {(() => {
                const liveCourse = findMatchingTeacherCourse(aulaCtx?.teacherCourses || [], {
                  courseId: pkg?.includedCourseId || '',
                  area: 'university',
                  subjectName: pkg?.subject || '',
                  semestre: studentProfile?.semestre || ''
                });
                const liveBucket = liveCourse
                  ? normalizeCourseMaterialsBucket(liveCourse.materialsBucket)
                  : null;
                const liveSlotDoc = liveBucket?.slots?.[activeReadingUnit.slotId] || null;
                const resolvedDoc =
                  liveSlotDoc && liveSlotDoc?.analysis?.perteneceAlCurso !== false
                    ? liveSlotDoc
                    : activeReadingUnit.fileName
                      ? {
                          fileName: activeReadingUnit.fileName,
                          mimeType: activeReadingUnit.mimeType || '',
                          sourceType: activeReadingUnit.sourceType || '',
                          sizeBytes: activeReadingUnit.sizeBytes || 0,
                          textContent: activeReadingUnit.textContent || ''
                        }
                      : null;

                return (
                  <StudyDocumentViewer
                    doc={resolvedDoc}
                    fallbackSummary={activeReadingUnit.summary}
                    fallbackPreview={activeReadingUnit.textPreview}
                  />
                );
              })()}
            </div>
          )}
        </section>
      )}

      {/* Escenario Activo */}
      <div ref={stageContainerRef} className="aia-student-stage-container">
        {activeModule === 'slides' && (
          <AdaptiveSlidesViewer
            pkg={pkg}
            activity={activity}
            isMirrorPreview={isMirrorPreview}
            remediationFocus={remediationFocus}
            fullscreenButton={fullscreenButton}
            onClearRemediation={() => setRemediationFocus(null)}
            onReturnToQuiz={() => {
              setRemediationFocus(null);
              switchModule('quiz');
            }}
            onCompleteSlides={() => {
              setRemediationFocus(null);
              switchModule('video');
            }}
          />
        )}
        {activeModule === 'video' && (
          <AdaptiveVideoGuide
            pkg={pkg}
            activity={activity}
            isMirrorPreview={isMirrorPreview}
            fullscreenButton={fullscreenButton}
            onBackToSlides={() => switchModule('slides')}
            onCompleteVideo={() => switchModule('infographic')}
          />
        )}
        {activeModule === 'infographic' && (
          <AdaptiveInfographicViewer
            pkg={pkg}
            isMirrorPreview={isMirrorPreview}
            fullscreenButton={fullscreenButton}
            onStartQuiz={() => switchModule('quiz')}
          />
        )}
        {activeModule === 'games' && (
          <AdaptiveGamesArena
            pkg={pkg}
            activity={activity}
            isMirrorPreview={isMirrorPreview}
            fullscreenButton={fullscreenButton}
            onBackToVideo={() => switchModule('infographic')}
            onCompleteGames={() => switchModule('quiz')}
          />
        )}
        {activeModule === 'quiz' && (
          <AdaptiveQuizMultiAttempt
            pkg={pkg}
            activity={activity}
            isMirrorPreview={isMirrorPreview}
            studentFirstName={studentProfile?.primerNombre || pkg?.studentFirstName || ''}
            fullscreenButton={fullscreenButton}
            onNavigateToMedia={handleNavigateFromQuiz}
          />
        )}
      </div>
    </div>
  );
}
