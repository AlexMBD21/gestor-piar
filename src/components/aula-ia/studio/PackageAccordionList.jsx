import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  prefersReducedMotion,
  findScrollContainer,
  smoothScrollToElement
} from '../../../lib/motionCraft';
import ListPagination from '../../ui/ListPagination';

const PACKAGES_PER_PAGE = 8;

export default function PackageAccordionList({
  sectionRef,
  packages,
  expandedPkgId,
  profile,
  isLoading = false,
  isGenerating = false,
  generatingSubject = '',
  onToggleExpand,
  onSupervise,
  onTogglePublish,
  onRequestDelete
}) {
  const cardRefs = useRef({});
  const bodyWrapRefs = useRef({});
  const mountedRef = useRef(false);
  const scrollBeforeExpandRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);

  const safePackages = useMemo(() => (Array.isArray(packages) ? packages : []), [packages]);
  const totalPages = Math.max(1, Math.ceil(safePackages.length / PACKAGES_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPackages = safePackages.slice(
    (safePage - 1) * PACKAGES_PER_PAGE,
    safePage * PACKAGES_PER_PAGE
  );

  useEffect(() => {
    if (!expandedPkgId) return;
    const idx = safePackages.findIndex((p) => p.id === expandedPkgId);
    if (idx !== -1) {
      const targetPage = Math.floor(idx / PACKAGES_PER_PAGE) + 1;
      setCurrentPage((prev) => (prev === targetPage ? prev : targetPage));
    }
  }, [expandedPkgId, safePackages]);

  useEffect(() => {
    if (isGenerating && !safePackages.some((p) => p.subject === generatingSubject)) {
      setCurrentPage(1);
    }
  }, [isGenerating, generatingSubject, safePackages]);

  // Sincroniza apertura y cierre con GSAP (100% inmune a React StrictMode) + scroll fluido
  useEffect(() => {
    let scrollCleanup = () => {};
    const tweens = [];
    const reduced = prefersReducedMotion();
    const isInitialMount = !mountedRef.current;

    const getScrollerState = (el) => {
      if (!el || typeof window === 'undefined') return null;
      const scroller = findScrollContainer(el);
      const isDoc =
        scroller === document.scrollingElement ||
        scroller === document.documentElement ||
        scroller === document.body;
      const current = isDoc ? window.scrollY : scroller.scrollTop;
      const setPos = (val) => {
        if (isDoc) window.scrollTo(0, val);
        else scroller.scrollTop = val;
      };
      return { scroller, isDoc, current, setPos };
    };

    const animateScrollTo = (el, targetY, duration, ease = 'power3.out') => {
      const st = getScrollerState(el);
      if (!st) return;
      if (Math.abs(targetY - st.current) < 3) return;
      const proxy = { y: st.current };
      const tw = gsap.to(proxy, {
        y: Math.max(0, targetY),
        duration,
        ease,
        onUpdate: () => st.setPos(proxy.y)
      });
      tweens.push(tw);
    };

    const computeExpandScrollGoal = (cardEl, addedHeight) => {
      const st = getScrollerState(cardEl);
      if (!st) return null;
      const rect = cardEl.getBoundingClientRect();
      const viewportH = st.isDoc
        ? window.innerHeight || document.documentElement.clientHeight
        : st.scroller.clientHeight;
      const scrollerTop = st.isDoc ? 0 : st.scroller.getBoundingClientRect().top;
      const projectedBottom = rect.bottom - scrollerTop + addedHeight;
      if (projectedBottom <= viewportH - 16) return null;
      // Encuadra la tarjeta desplegada con un margen superior cómodo de 20px
      const alignCardTop = st.current + (rect.top - scrollerTop) - 20;
      const justFitBottom = st.current + (projectedBottom - viewportH) + 24;
      return Math.min(alignCardTop, justFitBottom);
    };

    paginatedPackages.forEach((pkg) => {
      const wrapEl = bodyWrapRefs.current[pkg.id];
      const cardEl = cardRefs.current[pkg.id];
      if (!wrapEl) return;

      const isTargetOpen = pkg.id === expandedPkgId;
      const innerEl = wrapEl.querySelector('.aia-collapsible-pkg-body');

      // En el primer render inicial, fijar sin animar para no saltar al cargar
      if (isInitialMount || reduced) {
        gsap.killTweensOf(wrapEl);
        if (innerEl) gsap.killTweensOf(innerEl);
        gsap.set(wrapEl, {
          height: isTargetOpen ? 'auto' : 0,
          opacity: isTargetOpen ? 1 : 0,
          overflow: isTargetOpen ? 'visible' : 'hidden'
        });
        if (isTargetOpen && !isInitialMount) {
          scrollCleanup = smoothScrollToElement(cardEl, { offset: 18, duration: 0.4 });
        }
        return;
      }

      const currentH = wrapEl.offsetHeight;

      if (isTargetOpen) {
        gsap.killTweensOf(wrapEl);
        if (innerEl) gsap.killTweensOf(innerEl);

        // Guardar posición de scroll previa si venimos de estado cerrado
        const scrollerState = getScrollerState(cardEl);
        if (scrollerState && scrollBeforeExpandRef.current === null) {
          scrollBeforeExpandRef.current = scrollerState.current;
        }

        // Medir altura real objetivo sin parpadeo
        gsap.set(wrapEl, { height: 'auto', overflow: 'hidden' });
        const targetH = wrapEl.scrollHeight;
        const startH = currentH >= targetH - 2 ? 0 : currentH;
        const scrollGoal = computeExpandScrollGoal(cardEl, Math.max(0, targetH - startH));

        gsap.set(wrapEl, { height: startH, opacity: startH > 0 ? 1 : 0, overflow: 'hidden' });

        // Un solo movimiento fluido de scroll sincronizado con la apertura
        if (scrollGoal !== null) {
          animateScrollTo(cardEl, scrollGoal, 0.52, 'power3.out');
        }

        const openTween = gsap.to(wrapEl, {
          height: targetH,
          opacity: 1,
          duration: 0.52,
          ease: 'back.out(1.22)',
          onComplete: () => {
            gsap.set(wrapEl, { height: 'auto', overflow: 'visible' });
          }
        });
        tweens.push(openTween);

        if (innerEl) {
          tweens.push(
            gsap.fromTo(
              innerEl,
              { y: -12, scaleY: 0.92, transformOrigin: 'center top' },
              {
                y: 0,
                scaleY: 1,
                duration: 0.58,
                ease: 'elastic.out(1, 0.52)',
                clearProps: 'transform'
              }
            )
          );
        }

        if (cardEl) {
          tweens.push(
            gsap.fromTo(
              cardEl,
              { scaleX: 1.01, scaleY: 0.982, transformOrigin: 'center top' },
              {
                scaleX: 1,
                scaleY: 1,
                duration: 0.62,
                ease: 'elastic.out(1.08, 0.45)',
                clearProps: 'transform'
              }
            )
          );
        }
      } else if (currentH > 1) {
        // Solo contraer si realmente estaba abierto (altura > 1px)
        gsap.killTweensOf(wrapEl);
        if (innerEl) gsap.killTweensOf(innerEl);
        gsap.set(wrapEl, { height: currentH, overflow: 'hidden' });

        // Si se están cerrando todas las tarjetas, regresar suavemente el scroll a su posición previa
        if (!expandedPkgId && scrollBeforeExpandRef.current !== null && cardEl) {
          const returnY = scrollBeforeExpandRef.current;
          scrollBeforeExpandRef.current = null;
          animateScrollTo(cardEl, returnY, 0.38, 'power3.inOut');
        }

        const closeTween = gsap.to(wrapEl, {
          height: 0,
          opacity: 0,
          duration: 0.36,
          ease: 'power3.inOut',
          onComplete: () => {
            if (cardEl) {
              const bounce = gsap.fromTo(
                cardEl,
                { scaleX: 1.01, scaleY: 0.978, transformOrigin: 'center top' },
                {
                  scaleX: 1,
                  scaleY: 1,
                  duration: 0.52,
                  ease: 'elastic.out(1.12, 0.44)',
                  clearProps: 'transform'
                }
              );
              tweens.push(bounce);
            }
          }
        });
        tweens.push(closeTween);

        if (innerEl) {
          tweens.push(
            gsap.to(innerEl, {
              y: -10,
              scaleY: 0.94,
              duration: 0.28,
              ease: 'power2.in',
              clearProps: 'transform'
            })
          );
        }
      } else {
        gsap.set(wrapEl, { height: 0, opacity: 0, overflow: 'hidden' });
      }
    });

    mountedRef.current = true;

    return () => {
      scrollCleanup();
      tweens.forEach((tw) => tw.kill());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedPkgId, safePage, safePackages.length]);

  const hasPackages = Array.isArray(packages) && packages.length > 0;
  const isUpdatingExisting = Boolean(
    isGenerating &&
      generatingSubject &&
      hasPackages &&
      packages.some((p) => p.subject === generatingSubject)
  );
  if (!hasPackages && !isLoading && !isGenerating) return null;

  return (
    <div ref={sectionRef} className="aia-generated-results-section">
      <div className="aia-materials-header">
        <h4 className="aia-materials-heading">
          <span>Materiales generados</span>
          {hasPackages && (
            <span className="aia-materials-count-pill aia-tabular">{packages.length}</span>
          )}
        </h4>
      </div>

      <div className="aia-packages-accordion-stack aia-packages-compact-list">
        {isGenerating && !isUpdatingExisting && (
          <div
            className="aia-bento-card aia-skel-pkg-card is-generating"
            role="status"
            aria-live="polite"
            aria-label={generatingSubject ? `Generando material de ${generatingSubject}` : 'Generando material'}
          >
            <div className="aia-skel-pkg-left">
              <span className="aia-skel" style={{ width: '30px', height: '30px', borderRadius: '8px', flexShrink: 0 }} />
              <div className="aia-skel-pkg-lines">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="aia-skel" style={{ width: '165px', height: '14px' }} />
                  <span className="aia-skel aia-skel-pill" style={{ width: '78px', height: '20px' }} />
                  <span className="aia-skel" style={{ width: '185px', height: '11px' }} />
                </div>
                <span className="aia-skel" style={{ width: '50%', height: '12px' }} />
              </div>
            </div>
            <div className="aia-skel-pkg-actions">
              <span className="aia-skel" style={{ width: '96px', height: '32px', borderRadius: '8px' }} />
              <span className="aia-skel" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
            </div>
          </div>
        )}

        {isLoading && !hasPackages
          ? [0, 1].map((idx) => (
              <div
                key={`pkg-skel-${idx}`}
                className="aia-bento-card aia-skel-pkg-card"
                role="status"
                aria-label="Cargando materiales generados"
              >
                <div className="aia-skel-pkg-left">
                  <span className="aia-skel" style={{ width: '30px', height: '30px', borderRadius: '8px', flexShrink: 0 }} />
                  <div className="aia-skel-pkg-lines">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="aia-skel" style={{ width: idx === 0 ? '138px' : '182px', height: '14px' }} />
                      <span className="aia-skel aia-skel-pill" style={{ width: '74px', height: '20px' }} />
                      <span className="aia-skel" style={{ width: '185px', height: '11px' }} />
                    </div>
                    <span className="aia-skel" style={{ width: idx === 0 ? '44%' : '52%', height: '12px' }} />
                  </div>
                </div>
                <div className="aia-skel-pkg-actions">
                  <span className="aia-skel" style={{ width: '96px', height: '32px', borderRadius: '8px' }} />
                  {idx === 0 && (
                    <span className="aia-skel" style={{ width: '104px', height: '32px', borderRadius: '8px' }} />
                  )}
                  <span className="aia-skel" style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
                </div>
              </div>
            ))
          : paginatedPackages.map((pkg) => {
          const isExpanded = expandedPkgId === pkg.id;
          const pkgDiag = pkg.teacherDiagnosis || {};
          const isPublished = pkg.status === 'published';
          const isUpdatingRow = Boolean(
            isGenerating && generatingSubject && pkg.subject === generatingSubject
          );

          return (
            <div
              key={pkg.id}
              ref={(el) => {
                if (el) cardRefs.current[pkg.id] = el;
                else delete cardRefs.current[pkg.id];
              }}
              className={`aia-bento-card aia-collapsible-pkg-card aia-pkg-row-compact ${
                isExpanded ? 'expanded' : 'collapsed'
              } ${isUpdatingRow ? 'is-updating' : ''}`}
              aria-busy={isUpdatingRow}
            >
              {/* Cabecera compacta de 2 líneas por materia */}
              <div className="aia-collapsible-pkg-header">
                <button
                  type="button"
                  className="aia-collapsible-pkg-trigger"
                  onClick={() => onToggleExpand(pkg.id)}
                  aria-expanded={isExpanded}
                  disabled={isUpdatingRow}
                  title={
                    isUpdatingRow
                      ? `Actualizando material de ${pkg.subject}...`
                      : isExpanded
                        ? `Contraer diagnóstico de ${pkg.subject}`
                        : `Desplegar diagnóstico de ${pkg.subject}`
                  }
                >
                  <span className="aia-collapsible-pkg-icon">
                    <span
                      className={`material-symbols-outlined aia-chevron-rotatable ${isExpanded ? 'is-open' : ''}`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </span>

                  <div className="aia-collapsible-pkg-title-wrap aia-pkg-two-line">
                    <div className="aia-pkg-line-top">
                      <strong className="aia-collapsible-pkg-subject">{pkg.subject}</strong>
                      {isUpdatingRow ? (
                        <span
                          className="aia-pkg-status-pill updating"
                          role="status"
                          aria-live="polite"
                        >
                          <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
                          <span>Actualizando material...</span>
                        </span>
                      ) : (
                        <span
                          className={`aia-pkg-status-pill ${isPublished ? 'published' : 'draft'}`}
                          title={
                            isPublished
                              ? 'Publicado y activo en el Portal del Estudiante'
                              : 'En Supervisión Docente (Oculto al estudiante)'
                          }
                        >
                          <span className="aia-pkg-status-dot" aria-hidden="true" />
                          <span>{isPublished ? 'Publicado' : 'En revisión'}</span>
                        </span>
                      )}
                      <span className="aia-pkg-inline-meta">
                        Diapositivas · Video · Juegos didácticos · Examen
                        {pkg.engineMode === 'local' ? ' · Respaldo local' : ''}
                      </span>
                    </div>
                    <span className="aia-collapsible-pkg-topic">{pkg.topic}</span>
                  </div>
                </button>

                <div className="aia-collapsible-pkg-actions">
                  <button
                    type="button"
                    className={
                      isPublished ? 'aia-btn-secondary aia-btn-sm' : 'aia-btn-primary aia-btn-sm'
                    }
                    disabled={isUpdatingRow}
                    onClick={() => onSupervise(pkg.id)}
                    title={`Entrar a supervisar los materiales didácticos de ${pkg.subject} como los verá el estudiante`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                      visibility
                    </span>
                    <span>Supervisar</span>
                  </button>

                  {isPublished && (
                    <button
                      type="button"
                      className="aia-btn-secondary aia-btn-sm"
                      onClick={() => onTogglePublish(pkg)}
                      title={`Despublicar ${pkg.subject} del portal del estudiante`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        visibility_off
                      </span>
                      <span>Despublicar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="aia-btn-danger-icon"
                    onClick={() => onRequestDelete(pkg)}
                    title={`Eliminar material de ${pkg.subject}`}
                    aria-label={`Eliminar material de ${pkg.subject}`}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                      delete
                    </span>
                  </button>
                </div>
              </div>

              {/* Cuerpo Desplegable del Área (transición fluida GSAP + gelatina + scroll) */}
              {(() => {
                const isUniversity = Boolean(profile?.isUniversity);
                const calibrationContext = isUniversity
                  ? [profile?.semestre, profile?.programaAcademico].filter(Boolean).join(' · ') ||
                    'Educación Superior'
                  : `${profile?.edad || '—'} años · Grado ${profile?.grado || '—'}`;
                return (
                  <div
                    ref={(el) => {
                      if (el) bodyWrapRefs.current[pkg.id] = el;
                      else delete bodyWrapRefs.current[pkg.id];
                    }}
                    className={`aia-pkg-collapse-wrap ${isExpanded ? 'is-open' : 'is-collapsed'}`}
                    aria-hidden={!isExpanded}
                  >
                    <div className="aia-collapsible-pkg-body">
                        <div className="aia-teacher-report-stack">
                          <div className="aia-report-block">
                            <span className="aia-report-block-label">
                              {isUniversity
                                ? '1. Dificultades Detectadas y Causa Raíz (Evaluación del Curso)'
                                : '1. Carencias Detectadas y Causa Raíz (Evaluación Automática del PIAR)'}
                            </span>
                            <p className="aia-report-block-text">{pkgDiag.rootCauseAnalysis}</p>
                          </div>

                          <div className="aia-form-row-2">
                            <div className="aia-report-block">
                              <span className="aia-report-block-label">
                                2. Calibración Cognitiva ({calibrationContext})
                              </span>
                              <p className="aia-report-block-text">{pkgDiag.cognitiveCalibration}</p>
                            </div>

                            <div className="aia-report-block">
                              <span className="aia-report-block-label">
                                3. Estrategia DUA Aplicada en los Materiales Didácticos
                              </span>
                              <p className="aia-report-block-text">{pkgDiag.pedagogicalStrategy}</p>
                            </div>
                          </div>

                          <div className="aia-report-two-cols">
                            <div className="aia-report-list-box strengths">
                              <strong>
                                {isUniversity
                                  ? '✓ Fortalezas y Recursos del Estudiante Apalancados'
                                  : '✓ Fortalezas del PIAR Apalancadas por la IA'}
                              </strong>
                              <ul>
                                {(pkgDiag.detectedStrengths || []).map((st, i) => (
                                  <li key={`st-${i}`}>{st}</li>
                                ))}
                              </ul>
                            </div>

                            <div className="aia-report-list-box barriers">
                              <strong>
                                {isUniversity
                                  ? '⚡ Dificultades y Barreras del Curso Atendidas'
                                  : '⚡ Carencias y Barreras Atendidas por la IA'}
                              </strong>
                              <ul>
                                {(pkgDiag.detectedBarriers || []).map((b, i) => (
                                  <li key={`br-${i}`}>{b}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>

      <ListPagination
        currentPage={safePage}
        totalItems={safePackages.length}
        pageSize={PACKAGES_PER_PAGE}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
