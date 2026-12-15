import { useState, useRef, useEffect } from 'react';
import {
  buildAggregatedUnitsStudyPayload,
  countLoadedMaterialSlots
} from '../../../lib/studyDocumentUtils';

function formatAnalysisDate(isoString) {
  if (!isoString) return '';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-CO', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return '';
  }
}

export default function StudioPiarCard({
  profile,
  detectedAreas,
  selectedAreaIndex,
  onSelectAreaIndex,
  hasPackageForArea,
  activeArea,
  activeAreaPackage = null,
  isGenerating,
  shortGenerationLabel,
  onGenerate,
  studentAnalysis = null,
  isAnalysisStale = false,
  isAnalyzingPiar = false,
  onAnalyzePiar,
  activeCourseDoc = null,
  courseMaterialsBucket = null,
  linkedTeacherCourse = null,
  onOpenCourseManager = null,
  onEditStudent = null,
  onEditUniversity = null,
  linkedPiarCount = 0,
  hasDuaProfile = false
}) {
  const isUniversity = Boolean(profile?.isUniversity);
  const handleEditSubjects = onEditStudent || onEditUniversity;
  const showAnalysisPanel = Boolean(
    onAnalyzePiar && (linkedPiarCount > 0 || hasDuaProfile || studentAnalysis)
  );
  const [justCompletedAction, setJustCompletedAction] = useState(null); // null | 'created' | 'updated'
  const wasGeneratingRef = useRef(false);
  const isUpdatingRunRef = useRef(false);
  const activeAreaLabel = activeArea?.displayArea || activeArea?.area || '';
  const hasExistingForActiveArea = Boolean(activeAreaLabel && hasPackageForArea(activeAreaLabel));

  useEffect(() => {
    let timerId = null;
    if (isGenerating) {
      if (!wasGeneratingRef.current) {
        isUpdatingRunRef.current = hasExistingForActiveArea;
      }
      wasGeneratingRef.current = true;
      setJustCompletedAction(null);
    } else if (wasGeneratingRef.current) {
      wasGeneratingRef.current = false;
      setJustCompletedAction(isUpdatingRunRef.current ? 'updated' : 'created');
      timerId = window.setTimeout(() => setJustCompletedAction(null), 2400);
    }
    return () => {
      if (timerId) window.clearTimeout(timerId);
    };
  }, [isGenerating, hasExistingForActiveArea]);
  const [analysisCollapsed, setAnalysisCollapsed] = useState(() => {
    try {
      return window.sessionStorage.getItem('aula_ia_analysis_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleAnalysisCollapsed = () => {
    setAnalysisCollapsed((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem('aula_ia_analysis_collapsed', next ? 'true' : 'false');
      } catch {
        // Ignorar restricciones de almacenamiento
      }
      return next;
    });
  };

  const realPct =
    typeof profile.realCompleteness === 'number'
      ? profile.realCompleteness
      : profile.contextCompleteness;
  const analyzedDateLabel = formatAnalysisDate(studentAnalysis?.analyzedAt);

  const schoolGradeDisplay = profile?.grado
    ? /^grado\b|^transici[oó]n$/i.test(String(profile.grado).trim())
      ? profile.grado
      : `Grado ${profile.grado}`
    : '';

  const resolvedMaterialBucket = courseMaterialsBucket ?? activeCourseDoc;
  const loadedMaterialsCount = countLoadedMaterialSlots(resolvedMaterialBucket);
  const aggregatedMaterials = buildAggregatedUnitsStudyPayload(resolvedMaterialBucket, {
    onlyUnlocked: true
  });
  const unlockedUnitLabels = Array.isArray(aggregatedMaterials?.unitLabels)
    ? aggregatedMaterials.unitLabels
    : [];
  const isDocMismatch = Boolean(aggregatedMaterials?.allMismatched);
  const linkedPeriodBadge = linkedTeacherCourse
    ? linkedTeacherCourse.semestre || linkedTeacherCourse.grado || ''
    : '';
  const isPkgPublished = activeAreaPackage?.status === 'published';

  return (
    <div className="aia-bento-card aia-studio-main-card">
      {/* Cabecera compacta con metadatos complementarios (sin repetir el nombre ya visible en el selector) */}
      <div className="aia-dna-header-row">
        <div className="aia-dna-header-info">
          <div className="aia-dna-title-line">
            <h3 className="aia-bento-title">
              {isUniversity ? 'Perfil Universitario' : 'Perfil Escolar'}
            </h3>
            <span className={`aia-origin-pill ${isUniversity ? 'is-university' : 'is-school'}`}>
              <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                {isUniversity ? 'school' : 'domain'}
              </span>
              <span>{isUniversity ? 'Universidad' : 'Colegio'}</span>
            </span>
            {linkedPiarCount > 0 && (
              <span className="aia-piar-count-badge has-piar aia-tabular">
                <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                  assignment
                </span>
                <span>{linkedPiarCount} PIAR</span>
              </span>
            )}
          </div>
          <p className="aia-piar-meta-line">
            {isUniversity
              ? [profile.semestre, profile.programaAcademico, profile.facultad, profile.institucionEducativa]
                  .filter(Boolean)
                  .join(' · ')
              : [schoolGradeDisplay, profile.edad ? `${profile.edad} años` : '', profile.institucionEducativa]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
        </div>

        <div className="aia-dna-header-actions">
          {handleEditSubjects && (
            <button
              type="button"
              className="aia-analysis-mini-btn"
              onClick={handleEditSubjects}
              disabled={isGenerating}
              title={
                isUniversity
                  ? 'Editar cursos, metas y criterios DUA de este estudiante universitario'
                  : 'Editar perfil de aprendizaje y apoyos DUA de este estudiante de colegio'
              }
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                {isUniversity ? 'edit' : 'psychology'}
              </span>
              <span>{isUniversity ? 'Editar cursos' : 'Perfil de aprendizaje'}</span>
            </button>
          )}
          <span
            className="aia-status-badge readonly aia-tabular"
            title={
              isUniversity
                ? 'Porcentaje de completitud del perfil universitario y sus cursos'
                : 'Porcentaje de completitud del perfil escolar y expediente PIAR'
            }
          >
            {realPct}% diligenciado
          </span>
        </div>
      </div>

      {/* Resumen psicopedagógico generado bajo demanda por el Agente IA */}
      {showAnalysisPanel && (
        <div className="aia-piar-analysis-panel">
          {isAnalyzingPiar ? (
            <div className="aia-skel-analysis" role="status" aria-live="polite" aria-label="Analizando expediente con IA">
              <div className="aia-skel-row-between">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="aia-skel aia-skel-pill" style={{ width: '124px', height: '24px' }} />
                  <span className="aia-skel" style={{ width: '88px', height: '12px' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="aia-skel" style={{ width: '112px', height: '26px', borderRadius: '8px' }} />
                  <span className="aia-skel" style={{ width: '74px', height: '26px', borderRadius: '8px' }} />
                </div>
              </div>
              <span className="aia-skel" style={{ width: '94%', height: '13px' }} />
              <div className="aia-skel-analysis-grid">
                <div className="aia-skel-analysis-box is-strength">
                  <span className="aia-skel" style={{ width: '44%', height: '10px' }} />
                  <span className="aia-skel" style={{ width: '88%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '72%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '80%', height: '12px' }} />
                </div>
                <div className="aia-skel-analysis-box is-barrier">
                  <span className="aia-skel" style={{ width: '42%', height: '10px' }} />
                  <span className="aia-skel" style={{ width: '86%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '76%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '82%', height: '12px' }} />
                </div>
                <div className="aia-skel-analysis-box full">
                  <span className="aia-skel" style={{ width: '28%', height: '10px' }} />
                  <span className="aia-skel" style={{ width: '64%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '58%', height: '12px' }} />
                  <span className="aia-skel" style={{ width: '68%', height: '12px' }} />
                </div>
              </div>
              <span className="aia-skel" style={{ width: '54%', height: '11px' }} />
            </div>
          ) : !studentAnalysis ? (
            <div className="aia-analysis-empty">
              <div className="aia-analysis-empty-copy">
                <div className="aia-analysis-icon-badge" aria-hidden="true">
                  <span className="material-symbols-outlined">psychology_alt</span>
                </div>
                <div>
                  <strong className="aia-analysis-empty-title">
                    Resumen psicopedagógico del estudiante (Agente IA)
                  </strong>
                  <p className="aia-analysis-empty-sub">
                    Analiza los Anexos 1, 2 y 3 solo cuando lo necesites. El resumen queda guardado
                    para que no tenga que cargarse cada vez que selecciones este estudiante.
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="aia-btn-secondary aia-analysis-action-btn"
                disabled={isAnalyzingPiar || isGenerating}
                aria-busy={isAnalyzingPiar}
                onClick={onAnalyzePiar}
              >
                {isAnalyzingPiar ? (
                  <>
                    <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
                    <span>Analizando...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                      manage_search
                    </span>
                    <span>Analizar</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <>
              <div className="aia-analysis-bar">
                <div className="aia-analysis-bar-left">
                  <span className="aia-analysis-mode-pill">
                    <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                      {studentAnalysis.engineMode === 'gemini' ? 'auto_awesome' : 'summarize'}
                    </span>
                    <span>
                      {studentAnalysis.engineMode === 'gemini'
                        ? 'Análisis Agente IA'
                        : 'Resumen del PIAR'}
                    </span>
                  </span>
                  {analyzedDateLabel && (
                    <span className="aia-analysis-date aia-tabular">{analyzedDateLabel}</span>
                  )}
                  {isAnalysisStale && (
                    <span
                      className="aia-analysis-stale-pill"
                      title="El expediente PIAR fue modificado después de este análisis"
                    >
                      PIAR actualizado · conviene renovar
                    </span>
                  )}
                </div>

                <div className="aia-analysis-bar-actions">
                  <button
                    type="button"
                    className="aia-analysis-mini-btn"
                    disabled={isAnalyzingPiar || isGenerating}
                    aria-busy={isAnalyzingPiar}
                    onClick={onAnalyzePiar}
                    title="Volver a analizar los Anexos 1, 2 y 3 con el Agente IA"
                  >
                    {isAnalyzingPiar ? (
                      <>
                        <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
                        <span>Renovando...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                          refresh
                        </span>
                        <span>Renovar análisis</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="aia-analysis-mini-btn is-ghost"
                    onClick={handleToggleAnalysisCollapsed}
                    aria-expanded={!analysisCollapsed}
                  >
                    <span
                      className={`material-symbols-outlined aia-chevron-rotatable ${!analysisCollapsed ? 'is-open' : ''}`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                    <span>{analysisCollapsed ? 'Ver resumen' : 'Ocultar'}</span>
                  </button>
                </div>
              </div>

              <div
                className={`aia-collapse-shell ${analysisCollapsed ? 'is-collapsed' : 'is-open'}`}
                aria-hidden={analysisCollapsed}
              >
                <div className="aia-collapse-inner">
                  <div className="aia-analysis-body">
                    <p className="aia-analysis-summary-text">{studentAnalysis.resumenEjecutivo}</p>

                    <div className="aia-analysis-grid">
                      {studentAnalysis.fortalezas?.length > 0 && (
                        <div className="aia-analysis-box is-strength">
                          <span className="aia-dna-label">Fortalezas y apoyos</span>
                          <ul className="aia-analysis-list">
                            {studentAnalysis.fortalezas.map((item, idx) => (
                              <li key={`str-${idx}`}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {studentAnalysis.barrerasClave?.length > 0 && (
                        <div className="aia-analysis-box is-barrier">
                          <span className="aia-dna-label">Barreras detectadas</span>
                          <ul className="aia-analysis-list">
                            {studentAnalysis.barrerasClave.map((item, idx) => (
                              <li key={`bar-${idx}`}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {studentAnalysis.estrategiasAula?.length > 0 && (
                        <div className="aia-analysis-box full">
                          <span className="aia-dna-label">Estrategias recomendadas en aula</span>
                          <ul className="aia-analysis-list">
                            {studentAnalysis.estrategiasAula.map((item, idx) => (
                              <li key={`est-${idx}`}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {studentAnalysis.acuerdoHogar && (
                      <p className="aia-analysis-home-line">
                        <strong>Hogar / Anexo 3:</strong> {studentAnalysis.acuerdoHogar}
                      </p>
                    )}

                    {studentAnalysis.alertasPrioritarias?.length > 0 && (
                      <div className="aia-analysis-alert-box">
                        <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                          info
                        </span>
                        <div>
                          <strong>Pendiente por completar en el PIAR:</strong>{' '}
                          {studentAnalysis.alertasPrioritarias.join(' · ')}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Selector de Asignatura (Colegio) o Curso (Universidad) */}
      <div className="aia-area-selector-section">
        <div className="aia-area-selector-head">
          <span className="aia-dna-label">
            {isUniversity ? 'Cursos del programa' : 'Asignaturas / Áreas'}{' '}
            <span className="aia-tabular">({detectedAreas.length})</span>
          </span>
        </div>
        <div
          className="aia-package-pills aia-area-pills-row"
          role="group"
          aria-label={isUniversity ? 'Seleccionar curso del programa' : 'Seleccionar asignatura'}
        >
          {detectedAreas.map((ar, idx) => {
            const areaKey = ar.displayArea || ar.area || `area-${idx}`;
            const alreadyGenerated = hasPackageForArea(ar.displayArea);
            const isSelected = selectedAreaIndex === idx;
            return (
              <button
                key={areaKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectAreaIndex(idx)}
                className={`aia-pkg-pill ${isSelected ? 'active' : ''} ${alreadyGenerated ? 'is-generated' : ''}`}
              >
                <span
                  className={`material-symbols-outlined aia-icon-15 ${alreadyGenerated ? 'aia-pill-check-icon' : ''}`}
                  aria-hidden="true"
                >
                  {alreadyGenerated ? 'check_circle' : 'auto_awesome'}
                </span>
                <span>{ar.displayArea}</span>
              </button>
            );
          })}
        </div>

        {activeArea && (
          <div className="aia-area-goal-line">
            <span
              className="material-symbols-outlined"
              style={{ fontSize: '16px', color: 'var(--primary)' }}
            >
              flag
            </span>
            <span>
              <strong>{isUniversity ? 'Meta académica:' : 'Meta PIAR:'}</strong> {activeArea.objetivos}
            </span>
          </div>
        )}

        {/* Criterios DUA del curso o asignatura seleccionada */}
        {activeArea && (activeArea.barreras || activeArea.ajustes) && (
          <div className="aia-uni-criteria-grid">
            <div className="aia-uni-criteria-card is-difficulty">
              <span className="aia-uni-criteria-label">
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  warning_amber
                </span>
                <span>Dificultad observada (criterio IA)</span>
              </span>
              <p className="aia-uni-criteria-text">{activeArea.barreras}</p>
            </div>
            <div className="aia-uni-criteria-card is-support">
              <span className="aia-uni-criteria-label">
                <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                  support
                </span>
                <span>Apoyo DUA sugerido (criterio IA)</span>
              </span>
              <p className="aia-uni-criteria-text">{activeArea.ajustes}</p>
            </div>
          </div>
        )}
      </div>

      {/* Franja compacta de vinculación con Cursos y Materias */}
      {activeArea && (
        <div
          className={`aia-studio-course-link-bar ${linkedTeacherCourse ? 'is-linked' : 'is-unlinked'} ${isDocMismatch ? 'is-mismatch' : ''}`}
        >
          <div className="aia-studio-course-link-main">
            <span className="aia-studio-course-link-icon" aria-hidden="true">
              <span className="material-symbols-outlined aia-icon-18">menu_book</span>
            </span>
            <div className="aia-studio-course-link-body">
              <div className="aia-studio-course-link-title-row">
                <strong className="aia-studio-course-link-title">
                  {linkedTeacherCourse
                    ? `Curso vinculado: ${linkedTeacherCourse.nombre}`
                    : `Material del curso: ${activeAreaLabel}`}
                </strong>
                {linkedPeriodBadge && (
                  <span className="aia-studio-course-link-pill">{linkedPeriodBadge}</span>
                )}
                {isDocMismatch && (
                  <span className="aia-studio-course-link-warning">
                    <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                      error
                    </span>
                    <span>Material incompatible — revisar en Cursos y Materias</span>
                  </span>
                )}
              </div>

              <p className="aia-studio-course-link-meta aia-tabular">
                {linkedTeacherCourse
                  ? isUniversity
                    ? `${loadedMaterialsCount}/5 materiales cargados · ${
                        unlockedUnitLabels.length > 0
                          ? `Habilitadas: ${unlockedUnitLabels.join(', ')}`
                          : 'Sin unidades habilitadas con material'
                      }`
                    : loadedMaterialsCount > 0
                      ? 'Material de estudio listo'
                      : 'Sin material adjunto aún'
                  : loadedMaterialsCount > 0
                    ? `${loadedMaterialsCount} material(es) previos disponibles`
                    : "Sin curso vinculado en 'Cursos y Materias' (puedes gestionar sus unidades allí o generar directo con el perfil DUA)"}
              </p>
            </div>
          </div>

          {onOpenCourseManager && (
            <button
              type="button"
              className="aia-studio-course-link-btn"
              disabled={isGenerating}
              onClick={() =>
                onOpenCourseManager(linkedTeacherCourse ? linkedTeacherCourse.id : null)
              }
            >
              <span>
                {linkedTeacherCourse
                  ? isUniversity
                    ? 'Gestionar unidades →'
                    : 'Gestionar material →'
                  : 'Ir a Cursos y Materias →'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Barra de Acción Balanceada: Contexto del área + Botón Único de Generación */}
      <div className="aia-studio-generate-row">
        <div className="aia-studio-generate-context">
          {isDocMismatch ? (
            <>
              <span className="aia-pkg-status-dot is-danger" aria-hidden="true" />
              <span>Cambia o retira el documento incompatible para habilitar la generación.</span>
            </>
          ) : hasExistingForActiveArea ? (
            <>
              <span
                className={`aia-pkg-status-dot ${isPkgPublished ? 'is-published' : 'is-draft'}`}
                aria-hidden="true"
              />
              <span>
                <strong>{isPkgPublished ? 'Publicado' : 'En revisión'}</strong> · Incluye
                Diapositivas, Video, Juegos y Examen
              </span>
            </>
          ) : (
            <>
              <span className="aia-pkg-status-dot is-idle" aria-hidden="true" />
              <span>
                Sin generar aún · Creará Diapositivas, Video, Juegos didácticos y Examen
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          className={`${justCompletedAction ? 'aia-btn-success' : 'aia-btn-primary'} aia-studio-generate-btn ${isGenerating ? 'aia-btn-generating' : ''}`}
          disabled={isGenerating || isDocMismatch}
          aria-busy={isGenerating}
          onClick={() => onGenerate(activeArea)}
        >
          {isGenerating ? (
            <>
              <span className="aia-btn-spinner" aria-hidden="true" />
              <span>
                {isUpdatingRunRef.current && shortGenerationLabel.startsWith('Generando')
                  ? shortGenerationLabel.replace(/^Generando/, 'Actualizando')
                  : shortGenerationLabel}
              </span>
            </>
          ) : justCompletedAction ? (
            <>
              <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                check_circle
              </span>
              <span>
                {justCompletedAction === 'updated'
                  ? 'Material actualizado'
                  : 'Material generado'}
              </span>
            </>
          ) : isDocMismatch ? (
            <>
              <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                block
              </span>
              <span>Documento incompatible · Cambia o retira el archivo</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                {hasExistingForActiveArea ? 'autorenew' : 'auto_awesome'}
              </span>
              <span>
                {hasExistingForActiveArea ? 'Actualizar Material IA' : 'Generar Material IA'}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
