import { useState, useRef, useEffect } from 'react';
import {
  ACCEPTED_STUDY_DOC_TYPES,
  buildPastedStudyDocument,
  formatBytesCompact,
  readStudyDocumentFile
} from '../../lib/studyDocumentUtils';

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

function getStudyDocIcon(doc) {
  if (!doc) return 'upload_file';
  if (doc.sourceType === 'file_pdf' || doc.mimeType === 'application/pdf') return 'picture_as_pdf';
  if (doc.sourceType === 'file_image' || String(doc.mimeType || '').startsWith('image/')) return 'image';
  return 'description';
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
  isAnalyzingCourseDoc = false,
  onSaveCourseDoc = null,
  onRemoveCourseDoc = null,
  onEditUniversity = null
}) {
  const isUniversity = Boolean(profile?.isUniversity);
  const fileInputRef = useRef(null);
  const [docError, setDocError] = useState('');
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [docPlanCollapsed, setDocPlanCollapsed] = useState(false);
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

  const processStudyFile = async (file) => {
    if (!file) return;
    setDocError('');
    const result = await readStudyDocumentFile(file);
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    setIsPasteOpen(false);
    if (onSaveCourseDoc) onSaveCourseDoc(result.doc);
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await processStudyFile(file);
  };

  const handleDragOverDoc = (event) => {
    if (activeCourseDoc || isGenerating) return;
    event.preventDefault();
    event.stopPropagation();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeaveDoc = (event) => {
    if (!isDraggingFile) return;
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setIsDraggingFile(false);
  };

  const handleDropDoc = async (event) => {
    if (activeCourseDoc || isGenerating) return;
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    const file = event.dataTransfer?.files?.[0];
    await processStudyFile(file);
  };

  const handleSavePastedDoc = () => {
    setDocError('');
    const result = buildPastedStudyDocument(
      pasteText,
      pasteTitle || `Apuntes · ${activeArea?.displayArea || 'Curso'}`
    );
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    if (onSaveCourseDoc) onSaveCourseDoc(result.doc);
    setPasteText('');
    setPasteTitle('');
    setIsPasteOpen(false);
  };

  const realPct =
    typeof profile.realCompleteness === 'number'
      ? profile.realCompleteness
      : profile.contextCompleteness;
  const analyzedDateLabel = formatAnalysisDate(studentAnalysis?.analyzedAt);

  return (
    <div className="aia-bento-card aia-studio-main-card">
      {/* Cabecera compacta con metadatos complementarios (sin repetir el nombre ya visible en el selector) */}
      <div className="aia-dna-header-row">
        <div className="aia-dna-header-info">
          <div className="aia-dna-title-line">
            <h3 className="aia-bento-title">
              {isUniversity ? 'Perfil Universitario' : 'Expediente PIAR'}
            </h3>
            {isUniversity && (
              <span className="aia-origin-pill is-university">
                <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                  school
                </span>
                <span>Educación Superior</span>
              </span>
            )}
          </div>
          <p className="aia-piar-meta-line">
            {isUniversity
              ? [profile.semestre, profile.programaAcademico, profile.facultad, profile.institucionEducativa]
                  .filter(Boolean)
                  .join(' · ')
              : `Grado ${profile.grado} · ${profile.edad} años · ${profile.institucionEducativa}`}
          </p>
        </div>

        <div className="aia-dna-header-actions">
          {isUniversity && onEditUniversity && (
            <button
              type="button"
              className="aia-analysis-mini-btn"
              onClick={onEditUniversity}
              disabled={isGenerating}
              title="Editar cursos, metas y criterios DUA de este estudiante universitario"
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                edit
              </span>
              <span>Editar cursos</span>
            </button>
          )}
          <span
            className="aia-status-badge readonly aia-tabular"
            title={
              isUniversity
                ? 'Porcentaje de completitud del perfil universitario y sus cursos'
                : 'Porcentaje real de secciones diligenciadas en Anexos 1, 2 y 3'
            }
          >
            {realPct}% diligenciado
          </span>
        </div>
      </div>

      {/* MODO PIAR: Resumen psicopedagógico generado bajo demanda por el Agente IA */}
      {!isUniversity && (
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

      {/* Selector de Área del PIAR o Curso Universitario */}
      <div className="aia-area-selector-section">
        <div className="aia-area-selector-head">
          <span className="aia-dna-label">
            {isUniversity ? 'Cursos del programa' : 'Área del PIAR'}{' '}
            <span className="aia-tabular">({detectedAreas.length})</span>
          </span>
        </div>
        <div
          className="aia-package-pills aia-area-pills-row"
          role="group"
          aria-label={isUniversity ? 'Seleccionar curso del programa' : 'Seleccionar área del PIAR'}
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
                onClick={() => {
                  onSelectAreaIndex(idx);
                  setDocError('');
                  setIsPasteOpen(false);
                }}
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

        {/* Criterios DUA del curso seleccionado (Dificultad + Apoyo que aplicará la IA) */}
        {isUniversity && activeArea && (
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

      {/* MODO UNIVERSITARIO: Ingreso, Verificación Disciplinar y Plan DUA del Documento de Estudio */}
      {isUniversity && activeArea && (() => {
        const docAnalysis = activeCourseDoc?.analysis || null;
        const isDocVerified = Boolean(docAnalysis?.perteneceAlCurso === true);
        const isDocMismatch = Boolean(docAnalysis && docAnalysis.perteneceAlCurso === false);

        return (
          <div
            className={`aia-study-doc-panel ${
              isDocMismatch ? 'is-mismatch' : isDocVerified ? 'is-verified' : ''
            } ${isDraggingFile ? 'is-dragover' : ''}`}
            onDragOver={handleDragOverDoc}
            onDragLeave={handleDragLeaveDoc}
            onDrop={handleDropDoc}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_STUDY_DOC_TYPES}
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            {activeCourseDoc ? (
              <>
                <div className="aia-study-doc-attached">
                  <div className="aia-study-doc-file-info">
                    <div
                      className={`aia-study-doc-icon ${
                        isDocMismatch ? 'is-mismatch' : isDocVerified ? 'is-ready' : ''
                      }`}
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined">
                        {isDocMismatch ? 'error_outline' : getStudyDocIcon(activeCourseDoc)}
                      </span>
                    </div>
                    <div className="aia-study-doc-copy">
                      <div className="aia-study-doc-title-row">
                        <strong>{activeCourseDoc.fileName}</strong>
                        {isAnalyzingCourseDoc ? (
                          <span className="aia-study-doc-status-pill is-checking">
                            <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
                            <span>Verificando...</span>
                          </span>
                        ) : isDocMismatch ? (
                          <span className="aia-study-doc-status-pill is-mismatch">
                            No corresponde al curso
                          </span>
                        ) : isDocVerified ? (
                          <span className="aia-study-doc-status-pill is-ready aia-tabular">
                            Verificado · {docAnalysis.porcentajeCoherencia}% coherencia
                          </span>
                        ) : (
                          <span className="aia-study-doc-status-pill">Pendiente de verificar</span>
                        )}
                      </div>
                      <p>
                        Material para <strong>{activeArea.displayArea}</strong> ·{' '}
                        {activeCourseDoc.sourceType === 'pasted_text'
                          ? `${activeCourseDoc.textContent?.length || 0} caracteres`
                          : formatBytesCompact(activeCourseDoc.sizeBytes)}
                      </p>
                    </div>
                  </div>

                  <div className="aia-study-doc-actions">
                    <button
                      type="button"
                      className="aia-analysis-mini-btn is-ghost"
                      onClick={() => {
                        setDocError('');
                        if (onRemoveCourseDoc) onRemoveCourseDoc();
                      }}
                      disabled={isGenerating || isAnalyzingCourseDoc}
                      title="Quitar documento o texto adjunto"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                        close
                      </span>
                      <span>Quitar</span>
                    </button>
                  </div>
                </div>

                {isAnalyzingCourseDoc && (
                  <div className="aia-doc-analyzing-box" role="status" aria-live="polite">
                    <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
                    <span>
                      Leyendo el documento, validando si pertenece a{' '}
                      <strong>{activeArea.displayArea}</strong> y definiendo cómo adaptarlo según
                      la dificultad y apoyo DUA...
                    </span>
                  </div>
                )}

                {!isAnalyzingCourseDoc && isDocMismatch && (
                  <div className="aia-doc-mismatch-box" role="alert">
                    <div className="aia-doc-mismatch-head">
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                        gpp_maybe
                      </span>
                      <strong>
                        Incompatibilidad detectada: este material no pertenece a {activeArea.displayArea}
                      </strong>
                    </div>
                    <p className="aia-doc-mismatch-text">{docAnalysis.justificacionPertinencia}</p>
                    <div className="aia-doc-mismatch-meta">
                      <span>
                        <strong>Tema detectado:</strong> {docAnalysis.temaDetectadoEnDocumento}
                      </span>
                      {docAnalysis.areaDetectada && (
                        <span>
                          <strong>Área detectada:</strong> {docAnalysis.areaDetectada}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {!isAnalyzingCourseDoc && isDocVerified && (
                  <div className="aia-doc-plan-box">
                    <div className="aia-doc-plan-header">
                      <span className="aia-doc-plan-eyebrow">
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                          verified
                        </span>
                        <span>Plan de tratamiento DUA · {docAnalysis.temaDetectadoEnDocumento}</span>
                      </span>
                      <button
                        type="button"
                        className="aia-analysis-mini-btn is-ghost"
                        onClick={() => setDocPlanCollapsed((prev) => !prev)}
                        aria-expanded={!docPlanCollapsed}
                      >
                        <span
                          className={`material-symbols-outlined aia-chevron-rotatable ${!docPlanCollapsed ? 'is-open' : ''}`}
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                        <span>{docPlanCollapsed ? 'Ver plan' : 'Ocultar'}</span>
                      </button>
                    </div>

                    <div
                      className={`aia-collapse-shell ${docPlanCollapsed ? 'is-collapsed' : 'is-open'}`}
                      aria-hidden={docPlanCollapsed}
                    >
                      <div className="aia-collapse-inner">
                        <div className="aia-doc-plan-body">
                          <p className="aia-doc-plan-summary">{docAnalysis.planTratamientoDua}</p>

                          {docAnalysis.temasClaveExtraidos?.length > 0 && (
                            <div className="aia-doc-topics-row">
                              {docAnalysis.temasClaveExtraidos.map((topicItem, idx) => (
                                <span key={`${topicItem}-${idx}`} className="aia-doc-topic-chip">
                                  {topicItem}
                                </span>
                              ))}
                            </div>
                          )}

                          {docAnalysis.adaptacionesPorRecurso && (
                            <div className="aia-doc-resource-grid">
                              {docAnalysis.adaptacionesPorRecurso.diapositivas && (
                                <div className="aia-doc-resource-item">
                                  <strong>Diapositivas</strong>
                                  <span>{docAnalysis.adaptacionesPorRecurso.diapositivas}</span>
                                </div>
                              )}
                              {docAnalysis.adaptacionesPorRecurso.audioYVideo && (
                                <div className="aia-doc-resource-item">
                                  <strong>Audio y Video</strong>
                                  <span>{docAnalysis.adaptacionesPorRecurso.audioYVideo}</span>
                                </div>
                              )}
                              {docAnalysis.adaptacionesPorRecurso.juegosYEvaluacion && (
                                <div className="aia-doc-resource-item">
                                  <strong>Juegos y Examen</strong>
                                  <span>{docAnalysis.adaptacionesPorRecurso.juegosYEvaluacion}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="aia-study-doc-empty">
                <div className="aia-study-doc-file-info">
                  <div className="aia-study-doc-icon" aria-hidden="true">
                    <span className="material-symbols-outlined">upload_file</span>
                  </div>
                  <div className="aia-study-doc-copy">
                    <strong>Material de estudio · {activeArea.displayArea}</strong>
                    <p>
                      {isDraggingFile
                        ? 'Suelta aquí el archivo (PDF, imagen o TXT) para verificarlo con IA.'
                        : 'Arrastra o adjunta un PDF, imagen o TXT, o pega apuntes. La IA verificará su coherencia con el curso antes de generar.'}
                    </p>
                  </div>
                </div>

                <div className="aia-study-doc-actions">
                  <button
                    type="button"
                    className="aia-btn-secondary aia-btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isGenerating}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                      attach_file
                    </span>
                    <span>Subir documento</span>
                  </button>
                  <button
                    type="button"
                    className="aia-analysis-mini-btn is-ghost"
                    onClick={() => {
                      setDocError('');
                      setIsPasteOpen((prev) => !prev);
                    }}
                    disabled={isGenerating}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                      notes
                    </span>
                    <span>{isPasteOpen ? 'Cerrar apuntes' : 'Pegar texto'}</span>
                  </button>
                </div>
              </div>
            )}

            {!activeCourseDoc && (
              <div
                className={`aia-collapse-shell ${isPasteOpen ? 'is-open' : 'is-collapsed'}`}
                aria-hidden={!isPasteOpen}
              >
                <div className="aia-collapse-inner">
                  <div className="aia-study-doc-paste-box">
                    <input
                      type="text"
                      className="aia-uni-input"
                      placeholder={`Título del material (ej. Guía Unidad 2 - ${activeArea.displayArea})`}
                      value={pasteTitle}
                      onChange={(e) => setPasteTitle(e.target.value)}
                      tabIndex={isPasteOpen ? 0 : -1}
                    />
                    <textarea
                      rows={4}
                      className="aia-uni-textarea"
                      placeholder="Pega aquí el contenido, lectura o apuntes del curso que la IA debe verificar y adaptar..."
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      tabIndex={isPasteOpen ? 0 : -1}
                    />
                    <div className="aia-study-doc-paste-footer">
                      <button
                        type="button"
                        className="aia-btn-secondary aia-btn-sm"
                        onClick={() => setIsPasteOpen(false)}
                        tabIndex={isPasteOpen ? 0 : -1}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="aia-btn-primary aia-btn-sm"
                        onClick={handleSavePastedDoc}
                        tabIndex={isPasteOpen ? 0 : -1}
                      >
                        <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                          manage_search
                        </span>
                        <span>Adjuntar y verificar</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {docError && <div className="aia-access-feedback error">{docError}</div>}
          </div>
        );
      })()}

      {/* Barra de Acción Balanceada: Contexto del área + Botón Único de Generación */}
      {(() => {
        const isDocMismatch = Boolean(
          isUniversity && activeCourseDoc?.analysis && activeCourseDoc.analysis.perteneceAlCurso === false
        );
        const isPkgPublished = activeAreaPackage?.status === 'published';
        return (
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
              disabled={isGenerating || isAnalyzingCourseDoc || isDocMismatch}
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
                    {hasExistingForActiveArea ? 'Actualizar Material IA' : 'Generar Material IA'} ·{' '}
                    {activeArea.displayArea}
                  </span>
                </>
              )}
            </button>
          </div>
        );
      })()}
    </div>
  );
}
