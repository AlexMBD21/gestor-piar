import { useRef, useState } from 'react';
import {
  ACCEPTED_STUDY_DOC_TYPES,
  UNIVERSITY_CORTES,
  UNIVERSITY_MATERIAL_SLOTS,
  buildPastedStudyDocument,
  countLoadedMaterialSlots,
  countUnlockedMaterialSlots,
  formatBytesCompact,
  normalizeCourseMaterialsBucket,
  readStudyDocumentFile
} from '../../../lib/studyDocumentUtils';
import { runViewTransition } from '../../../lib/motionCraft';

function getStudyDocIcon(doc) {
  if (!doc) return 'upload_file';
  if (doc.sourceType === 'file_pdf' || doc.mimeType === 'application/pdf') return 'picture_as_pdf';
  if (doc.sourceType === 'file_image' || String(doc.mimeType || '').startsWith('image/')) return 'image';
  return 'description';
}

function getSlotStatusKind(doc, isChecking) {
  if (isChecking) return 'checking';
  if (!doc) return 'empty';
  if (doc.analysis?.perteneceAlCurso === false) return 'mismatch';
  if (doc.analysis?.perteneceAlCurso === true) return 'verified';
  return 'loaded';
}

export default function CourseStudyDocPanel({
  activeArea,
  courseMaterialsBucket = null,
  activeCourseDoc = null,
  isUniversity = true,
  isGenerating = false,
  analyzingSlotId = null,
  isAnalyzingCourseDoc = false,
  onSaveCourseDoc = null,
  onRemoveCourseDoc = null,
  onToggleUnitUnlock = null,
  onToggleCorteUnlock = null
}) {
  const fileInputRef = useRef(null);
  const [activeSlotId, setActiveSlotId] = useState('u1');
  const [docError, setDocError] = useState('');
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [docPlanCollapsed, setDocPlanCollapsed] = useState(false);

  if (!activeArea) return null;

  const bucket = normalizeCourseMaterialsBucket(courseMaterialsBucket ?? activeCourseDoc);
  const effectiveSlotId = isUniversity ? activeSlotId : 'u1';
  const activeSlotMeta =
    UNIVERSITY_MATERIAL_SLOTS.find((slot) => slot.id === effectiveSlotId) ||
    UNIVERSITY_MATERIAL_SLOTS[0];

  const currentDoc = bucket.slots[effectiveSlotId] || null;
  const isSlotUnlocked = Boolean(bucket.unlockedSlots[effectiveSlotId]);
  const isCurrentSlotAnalyzing = Boolean(
    analyzingSlotId ? analyzingSlotId === effectiveSlotId : isAnalyzingCourseDoc
  );
  const isAnySlotAnalyzing = Boolean(analyzingSlotId) || Boolean(isAnalyzingCourseDoc);
  const isAnotherSlotAnalyzing = Boolean(
    isUniversity && analyzingSlotId && analyzingSlotId !== effectiveSlotId
  );

  const loadedCount = countLoadedMaterialSlots(bucket);
  const unlockedCount = countUnlockedMaterialSlots(bucket);
  const totalSlots = UNIVERSITY_MATERIAL_SLOTS.length;

  const unlockedMismatchedSlots = UNIVERSITY_MATERIAL_SLOTS.filter(
    (slot) =>
      Boolean(bucket.unlockedSlots[slot.id]) &&
      bucket.slots[slot.id]?.analysis?.perteneceAlCurso === false
  );
  const lockedLoadedSlots = UNIVERSITY_MATERIAL_SLOTS.filter(
    (slot) => !bucket.unlockedSlots[slot.id] && Boolean(bucket.slots[slot.id])
  );

  const handleSelectSlot = (nextSlotId) => {
    if (nextSlotId === activeSlotId) return;
    runViewTransition(() => {
      setActiveSlotId(nextSlotId);
      setIsPasteOpen(false);
      setDocError('');
      setIsDraggingFile(false);
    });
  };

  const processStudyFile = async (file) => {
    if (!file || isGenerating || isAnySlotAnalyzing) return;
    setDocError('');
    const result = await readStudyDocumentFile(file);
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    setIsPasteOpen(false);
    if (onSaveCourseDoc) onSaveCourseDoc(result.doc, effectiveSlotId);
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await processStudyFile(file);
  };

  const handleDragOverDoc = (event) => {
    if (currentDoc || isGenerating || isAnySlotAnalyzing) return;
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
    if (currentDoc || isGenerating || isAnySlotAnalyzing) return;
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    const file = event.dataTransfer?.files?.[0];
    await processStudyFile(file);
  };

  const handleSavePastedDoc = () => {
    if (isGenerating || isAnySlotAnalyzing) return;
    setDocError('');
    const fallbackTitle = isUniversity
      ? `Apuntes ${activeSlotMeta.label} · ${activeArea?.displayArea || 'Curso'}`
      : `Apuntes · ${activeArea?.displayArea || 'Curso'}`;
    const result = buildPastedStudyDocument(pasteText, pasteTitle || fallbackTitle);
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    if (onSaveCourseDoc) onSaveCourseDoc(result.doc, effectiveSlotId);
    setPasteText('');
    setPasteTitle('');
    setIsPasteOpen(false);
  };

  const docAnalysis = currentDoc?.analysis || null;
  const isDocVerified = Boolean(docAnalysis?.perteneceAlCurso === true);
  const isDocMismatch = Boolean(docAnalysis && docAnalysis.perteneceAlCurso === false);

  return (
    <div
      className={`aia-study-doc-panel ${isUniversity ? 'is-university-units' : ''} ${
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

      {isUniversity && (
        <div className="aia-cortes-header-block">
          <div className="aia-cortes-summary-row">
            <div className="aia-cortes-title-wrap">
              <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                library_books
              </span>
              <strong>Materiales por Cortes y Unidades · {activeArea.displayArea}</strong>
            </div>
            <span className="aia-cortes-counter aia-tabular">
              {loadedCount}/{totalSlots} materiales cargados · {unlockedCount}{' '}
              {unlockedCount === 1 ? 'unidad habilitada' : 'unidades habilitadas'} para lectura y
              evaluación IA
            </span>
          </div>

          <div
            className="aia-cortes-strip"
            role="tablist"
            aria-label={`Cortes y unidades de ${activeArea.displayArea}`}
          >
            {UNIVERSITY_CORTES.map((corte) => {
              const corteSlots = corte.slotIds
                .map((id) => UNIVERSITY_MATERIAL_SLOTS.find((s) => s.id === id))
                .filter(Boolean);
              const allCorteUnlocked = corte.slotIds.every((id) =>
                Boolean(bucket.unlockedSlots[id])
              );

              return (
                <div key={corte.id} className="aia-corte-group">
                  <div className="aia-corte-group-head">
                    <span className="aia-corte-group-label">{corte.label}</span>
                    <button
                      type="button"
                      className={`aia-corte-toggle-btn ${allCorteUnlocked ? 'is-unlocked' : 'is-locked'}`}
                      onClick={() => onToggleCorteUnlock?.(corte.id, !allCorteUnlocked)}
                      disabled={isGenerating}
                      aria-label={
                        allCorteUnlocked ? `Bloquear ${corte.label}` : `Desbloquear ${corte.label}`
                      }
                      title={
                        allCorteUnlocked
                          ? `Bloquear todas las unidades de ${corte.label}`
                          : `Desbloquear todas las unidades de ${corte.label}`
                      }
                    >
                      <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                        {allCorteUnlocked ? 'lock_open' : 'lock'}
                      </span>
                      <span>{allCorteUnlocked ? 'Bloquear' : 'Desbloquear'}</span>
                    </button>
                  </div>

                  <div className="aia-corte-units-row">
                    {corteSlots.map((slot) => {
                      const slotDoc = bucket.slots[slot.id] || null;
                      const slotUnlocked = Boolean(bucket.unlockedSlots[slot.id]);
                      const isSelected = effectiveSlotId === slot.id;
                      const slotAnalyzing = Boolean(
                        analyzingSlotId ? analyzingSlotId === slot.id : false
                      );
                      const statusKind = getSlotStatusKind(slotDoc, slotAnalyzing);

                      return (
                        <button
                          key={slot.id}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          className={`aia-unit-tab ${isSelected ? 'is-active' : ''} ${
                            slotUnlocked ? 'is-unlocked' : 'is-locked'
                          } is-status-${statusKind}`}
                          onClick={() => handleSelectSlot(slot.id)}
                        >
                          <span
                            className={`aia-unit-status-dot is-${statusKind}`}
                            aria-hidden="true"
                          />
                          <span className="aia-unit-tab-label">{slot.label}</span>
                          <span
                            className={`material-symbols-outlined aia-unit-tab-lock ${
                              slotUnlocked ? 'is-unlocked' : 'is-locked'
                            }`}
                            aria-hidden="true"
                          >
                            {slotUnlocked ? 'lock_open' : 'lock'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isUniversity && (
        <div className="aia-unit-detail-bar">
          <div className="aia-unit-detail-identity">
            <span className="aia-unit-corte-badge">{activeSlotMeta.corte}</span>
            <strong className="aia-unit-detail-name">{activeSlotMeta.label}</strong>
            <span
              className={`aia-unit-access-pill ${isSlotUnlocked ? 'is-unlocked' : 'is-locked'}`}
            >
              <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                {isSlotUnlocked ? 'visibility' : 'lock'}
              </span>
              <span>
                {isSlotUnlocked ? 'Habilitada para el estudiante' : 'Bloqueada para el estudiante'}
              </span>
            </span>
          </div>

          <button
            type="button"
            className={`aia-unit-lock-btn ${isSlotUnlocked ? 'is-unlocked' : 'is-locked'}`}
            onClick={() => onToggleUnitUnlock?.(effectiveSlotId, !isSlotUnlocked)}
            disabled={isGenerating}
          >
            <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
              {isSlotUnlocked ? 'lock' : 'lock_open'}
            </span>
            <span>
              {isSlotUnlocked ? 'Bloquear unidad' : 'Desbloquear unidad para el estudiante'}
            </span>
          </button>
        </div>
      )}

      {currentDoc ? (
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
                  {isDocMismatch ? 'error_outline' : getStudyDocIcon(currentDoc)}
                </span>
              </div>
              <div className="aia-study-doc-copy">
                <div className="aia-study-doc-title-row">
                  <strong>{currentDoc.fileName}</strong>
                  {isCurrentSlotAnalyzing ? (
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
                  Material {isUniversity ? `de ${activeSlotMeta.label} ` : ''}para{' '}
                  <strong>{activeArea.displayArea}</strong> ·{' '}
                  {currentDoc.sourceType === 'pasted_text'
                    ? `${currentDoc.textContent?.length || 0} caracteres`
                    : formatBytesCompact(currentDoc.sizeBytes)}
                </p>
              </div>
            </div>

            <div className="aia-study-doc-actions">
              <button
                type="button"
                className="aia-analysis-mini-btn is-ghost"
                onClick={() => {
                  setDocError('');
                  if (onRemoveCourseDoc) onRemoveCourseDoc(effectiveSlotId);
                }}
                disabled={isGenerating || isCurrentSlotAnalyzing}
                title="Quitar documento o texto adjunto"
              >
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                  close
                </span>
                <span>Quitar</span>
              </button>
            </div>
          </div>

          {isCurrentSlotAnalyzing && (
            <div className="aia-doc-analyzing-box" role="status" aria-live="polite">
              <span className="aia-btn-spinner aia-spinner-dark" aria-hidden="true" />
              <span>
                Leyendo el documento{isUniversity ? ` de ${activeSlotMeta.label}` : ''}, validando
                si pertenece a <strong>{activeArea.displayArea}</strong> y definiendo cómo adaptarlo
                según la dificultad y apoyo DUA...
              </span>
            </div>
          )}

          {!isCurrentSlotAnalyzing && isDocMismatch && (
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

          {!isCurrentSlotAnalyzing && isDocVerified && (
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
              <strong>
                {isUniversity
                  ? `Material de ${activeSlotMeta.label} · ${activeArea.displayArea}`
                  : `Material de estudio · ${activeArea.displayArea}`}
              </strong>
              <p>
                {isAnotherSlotAnalyzing
                  ? 'Esperando a que termine la verificación de otra unidad...'
                  : isDraggingFile
                    ? `Suelta aquí el archivo (PDF, imagen o TXT) para ${
                        isUniversity ? activeSlotMeta.label : 'verificarlo con IA'
                      }.`
                    : isUniversity
                      ? `Arrastra o adjunta un PDF, imagen o TXT, o pega apuntes para ${activeSlotMeta.label}. La IA verificará su coherencia con el curso.`
                      : 'Arrastra o adjunta un PDF, imagen o TXT, o pega apuntes. La IA verificará su coherencia con el curso antes de generar.'}
              </p>
            </div>
          </div>

          <div className="aia-study-doc-actions">
            <button
              type="button"
              className="aia-btn-secondary aia-btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isGenerating || isAnySlotAnalyzing}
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
              disabled={isGenerating || isAnySlotAnalyzing}
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                notes
              </span>
              <span>{isPasteOpen ? 'Cerrar apuntes' : 'Pegar texto'}</span>
            </button>
          </div>
        </div>
      )}

      {!currentDoc && (
        <div
          className={`aia-collapse-shell ${isPasteOpen ? 'is-open' : 'is-collapsed'}`}
          aria-hidden={!isPasteOpen}
        >
          <div className="aia-collapse-inner">
            <div className="aia-study-doc-paste-box">
              <input
                type="text"
                className="aia-uni-input"
                placeholder={`Título del material (ej. Guía ${
                  isUniversity ? activeSlotMeta.label : 'Unidad 2'
                } - ${activeArea.displayArea})`}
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
                  disabled={isGenerating || isAnySlotAnalyzing}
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

      {isUniversity && unlockedMismatchedSlots.length > 0 && (
        <div className="aia-cortes-notice is-warning" role="status">
          <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
            info
          </span>
          <span>
            Las unidades con material incompatible (
            <strong>{unlockedMismatchedSlots.map((s) => s.label).join(', ')}</strong>) quedan
            excluidas de la evaluación hasta que reemplaces o retires su archivo.
          </span>
        </div>
      )}

      {isUniversity && lockedLoadedSlots.length > 0 && (
        <div className="aia-cortes-notice is-calm" role="status">
          <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
            lock_clock
          </span>
          <span>
            {lockedLoadedSlots.length === 1
              ? 'Hay 1 unidad con material guardado pero bloqueada; desbloquéala cuando quieras incluirla en lectura y evaluación.'
              : `Hay ${lockedLoadedSlots.length} unidades con material guardado pero bloqueadas; desbloquéalas cuando quieras incluirlas en lectura y evaluación.`}
          </span>
        </div>
      )}

      {docError && <div className="aia-access-feedback error">{docError}</div>}
    </div>
  );
}
