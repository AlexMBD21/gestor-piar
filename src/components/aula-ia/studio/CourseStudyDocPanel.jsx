import { useRef, useState } from 'react';
import {
  ACCEPTED_STUDY_DOC_TYPES,
  buildPastedStudyDocument,
  formatBytesCompact,
  readStudyDocumentFile
} from '../../../lib/studyDocumentUtils';

function getStudyDocIcon(doc) {
  if (!doc) return 'upload_file';
  if (doc.sourceType === 'file_pdf' || doc.mimeType === 'application/pdf') return 'picture_as_pdf';
  if (doc.sourceType === 'file_image' || String(doc.mimeType || '').startsWith('image/')) return 'image';
  return 'description';
}

export default function CourseStudyDocPanel({
  activeArea,
  activeCourseDoc = null,
  isGenerating = false,
  isAnalyzingCourseDoc = false,
  onSaveCourseDoc = null,
  onRemoveCourseDoc = null
}) {
  const fileInputRef = useRef(null);
  const [docError, setDocError] = useState('');
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [docPlanCollapsed, setDocPlanCollapsed] = useState(false);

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

  if (!activeArea) return null;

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
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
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
                <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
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
                  <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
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
              <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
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
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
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
}
