import { useEffect, useRef, useState } from 'react';
import { STUDENT_AREAS, UNIVERSITY_SEMESTERS } from '../../../lib/studentUtils';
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
import { animateStaggerIn, runViewTransition } from '../../../lib/motionCraft';

const COURSE_COVER_THEMES = [
  {
    id: 'indigo-royal',
    gradient: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 52%, #0ea5e9 100%)',
    accent: '#93c5fd',
    pattern: 0
  },
  {
    id: 'emerald-teal',
    gradient: 'linear-gradient(135deg, #064e3b 0%, #0f766e 54%, #10b981 100%)',
    accent: '#6ee7b7',
    pattern: 1
  },
  {
    id: 'violet-slate',
    gradient: 'linear-gradient(135deg, #312e81 0%, #5b21b6 55%, #7c3aed 100%)',
    accent: '#c4b5fd',
    pattern: 2
  },
  {
    id: 'navy-cyan',
    gradient: 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 55%, #0284c7 100%)',
    accent: '#7dd3fc',
    pattern: 3
  },
  {
    id: 'plum-rose',
    gradient: 'linear-gradient(135deg, #4c1d95 0%, #9d174d 55%, #db2777 100%)',
    accent: '#f9a8d4',
    pattern: 0
  },
  {
    id: 'forest-amber',
    gradient: 'linear-gradient(135deg, #1e293b 0%, #0f766e 50%, #d97706 100%)',
    accent: '#fcd34d',
    pattern: 2
  }
];

function hashCourseKey(text = '') {
  const str = String(text || '');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getCourseCoverTheme(courseName = '', fallbackIndex = 0) {
  const clean = String(courseName || '').trim();
  const idx = clean
    ? hashCourseKey(clean) % COURSE_COVER_THEMES.length
    : Math.abs(Number(fallbackIndex) || 0) % COURSE_COVER_THEMES.length;
  return COURSE_COVER_THEMES[idx];
}

export function CourseCoverBackdrop({
  courseName = '',
  fallbackIndex = 0,
  className = '',
  children = null
}) {
  const theme = getCourseCoverTheme(courseName, fallbackIndex);
  const variant = theme.pattern;

  return (
    <div className={className} style={{ backgroundImage: theme.gradient }}>
      <svg
        className="aia-lms-cover-svg"
        viewBox="0 0 400 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {variant === 0 && (
          <g fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.5">
            <circle cx="330" cy="40" r="92" />
            <circle cx="330" cy="40" r="62" />
            <circle cx="330" cy="40" r="32" />
            <path d="M-20 155 Q 110 85 250 150 T 430 120" strokeOpacity="0.22" />
          </g>
        )}
        {variant === 1 && (
          <g fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.3">
            <path d="M0 140 L140 0 M60 180 L240 0 M160 180 L340 0 M260 180 L420 20" />
            <rect
              x="278"
              y="24"
              width="84"
              height="84"
              rx="18"
              transform="rotate(14 320 66)"
              fill="rgba(255,255,255,0.06)"
            />
            <circle cx="72" cy="42" r="26" fill="rgba(255,255,255,0.05)" />
          </g>
        )}
        {variant === 2 && (
          <g fill="none" stroke="rgba(255,255,255,0.17)" strokeWidth="1.4">
            <path d="M-10 125 C 85 60, 175 170, 290 95 S 380 40, 420 85" />
            <path
              d="M-10 152 C 95 92, 185 192, 305 120 S 390 70, 430 112"
              strokeOpacity="0.14"
            />
            <circle cx="318" cy="54" r="42" fill="rgba(255,255,255,0.06)" />
            <circle cx="268" cy="108" r="14" fill="rgba(255,255,255,0.08)" />
          </g>
        )}
        {variant === 3 && (
          <g fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.3">
            <polygon
              points="320,14 384,52 384,126 320,164 256,126 256,52"
              fill="rgba(255,255,255,0.05)"
            />
            <polygon points="320,38 362,63 362,113 320,138 278,113 278,63" />
            <line x1="20" y1="36" x2="180" y2="36" strokeDasharray="6 6" />
            <line x1="20" y1="58" x2="132" y2="58" strokeDasharray="4 6" />
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}

function formatGradeBadge(grado = '') {
  const clean = String(grado || '').trim();
  if (!clean) return 'Sin grado';
  if (/^grado\b|^transici[oó]n$/i.test(clean)) return clean;
  return `Grado ${clean}`;
}

function getStudyDocIcon(doc) {
  if (!doc) return 'upload_file';
  if (doc.sourceType === 'file_pdf' || doc.mimeType === 'application/pdf') return 'picture_as_pdf';
  if (doc.sourceType === 'file_image' || String(doc.mimeType || '').startsWith('image/')) {
    return 'image';
  }
  return 'description';
}

function getSlotStatusKind(doc, isChecking) {
  if (isChecking) return 'checking';
  if (!doc) return 'empty';
  if (doc.analysis?.perteneceAlCurso === false) return 'mismatch';
  if (doc.analysis?.perteneceAlCurso === true) return 'verified';
  return 'loaded';
}

function getStudentDisplayName(student) {
  return (
    student?.nombre ||
    student?.profile_data?.nombre ||
    student?.data?.anexo1?.nombreEstudiante ||
    student?.data?.universityProfile?.nombreEstudiante ||
    'Estudiante'
  );
}

function getStudentInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'ES';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getStudentSubtitle(student, isUniversity) {
  if (isUniversity) {
    const program =
      student?.profile_data?.programaAcademico ||
      student?.data?.universityProfile?.programaAcademico ||
      '';
    const sem =
      student?.profile_data?.semestre || student?.data?.universityProfile?.semestre || '';
    return [program, sem].filter(Boolean).join(' · ') || 'Educación Superior';
  }
  const grado = student?.profile_data?.grado || student?.grado || '';
  return grado ? formatGradeBadge(grado) : 'Educación Escolar';
}

export default function TeacherCourseDetailView({
  course,
  associatedStudents = [],
  analyzingSlotId = null,
  onBack,
  onEditCourse,
  onSaveCourseDoc,
  onRemoveCourseDoc,
  onToggleUnitUnlock,
  onToggleCorteUnlock
}) {
  const [activeTab, setActiveTab] = useState('presentacion');
  const [docError, setDocError] = useState('');
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [docPlanCollapsed, setDocPlanCollapsed] = useState(false);

  const fileInputRef = useRef(null);
  const tabContentRef = useRef(null);

  useEffect(() => {
    if (!tabContentRef.current) return undefined;
    return animateStaggerIn(tabContentRef.current, '.aia-lms-tab-stagger', {
      y: 8,
      duration: 0.28,
      stagger: 0.04
    });
  }, [activeTab, course?.id]);

  if (!course) return null;

  const isUniversity = course.area === STUDENT_AREAS.UNIVERSITY;
  const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
  const loadedCount = countLoadedMaterialSlots(bucket);
  const unlockedCount = countUnlockedMaterialSlots(bucket);
  const totalSlots = UNIVERSITY_MATERIAL_SLOTS.length;
  const periodLabel = isUniversity
    ? course.semestre || UNIVERSITY_SEMESTERS[0]
    : formatGradeBadge(course.grado);
  const programLabel =
    course.programaAcademico || (isUniversity ? 'Educación Superior' : 'Educación Escolar');

  const tabs = isUniversity
    ? [
        { id: 'presentacion', label: 'Presentación', isSlot: false },
        ...UNIVERSITY_MATERIAL_SLOTS.map((slot) => ({
          id: slot.id,
          label: slot.label,
          isSlot: true,
          slot
        }))
      ]
    : [
        { id: 'presentacion', label: 'Presentación', isSlot: false },
        {
          id: 'u1',
          label: 'Material de estudio',
          isSlot: true,
          slot: UNIVERSITY_MATERIAL_SLOTS[0]
        }
      ];

  const effectiveTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'presentacion';
  const isPresentacion = effectiveTab === 'presentacion';
  const activeSlotId = isPresentacion ? 'u1' : effectiveTab;
  const activeSlotMeta =
    UNIVERSITY_MATERIAL_SLOTS.find((s) => s.id === activeSlotId) || UNIVERSITY_MATERIAL_SLOTS[0];

  const currentDoc = bucket.slots[activeSlotId] || null;
  const isSlotUnlocked = Boolean(bucket.unlockedSlots[activeSlotId]);
  const isCurrentSlotAnalyzing = Boolean(analyzingSlotId && analyzingSlotId === activeSlotId);
  const isAnySlotAnalyzing = Boolean(analyzingSlotId);
  const isAnotherSlotAnalyzing = Boolean(
    isUniversity && analyzingSlotId && analyzingSlotId !== activeSlotId
  );

  const docAnalysis = currentDoc?.analysis || null;
  const isDocVerified = Boolean(docAnalysis?.perteneceAlCurso === true);
  const isDocMismatch = Boolean(docAnalysis && docAnalysis.perteneceAlCurso === false);

  const unlockedMismatchedSlots = UNIVERSITY_MATERIAL_SLOTS.filter(
    (slot) =>
      Boolean(bucket.unlockedSlots[slot.id]) &&
      bucket.slots[slot.id]?.analysis?.perteneceAlCurso === false
  );
  const lockedLoadedSlots = UNIVERSITY_MATERIAL_SLOTS.filter(
    (slot) => !bucket.unlockedSlots[slot.id] && Boolean(bucket.slots[slot.id])
  );

  const handleSelectTab = (nextTabId) => {
    if (nextTabId === effectiveTab) return;
    runViewTransition(() => {
      setActiveTab(nextTabId);
      setIsPasteOpen(false);
      setDocError('');
      setIsDraggingFile(false);
    });
  };

  const processStudyFile = async (file) => {
    if (!file || isAnySlotAnalyzing) return;
    setDocError('');
    const result = await readStudyDocumentFile(file);
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    setIsPasteOpen(false);
    onSaveCourseDoc?.(course.id, result.doc, activeSlotId);
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    await processStudyFile(file);
  };

  const handleDragOverDoc = (event) => {
    if (currentDoc || isAnySlotAnalyzing) return;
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
    if (currentDoc || isAnySlotAnalyzing) return;
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    const file = event.dataTransfer?.files?.[0];
    await processStudyFile(file);
  };

  const handleSavePastedDoc = () => {
    if (isAnySlotAnalyzing) return;
    setDocError('');
    const fallbackTitle = isUniversity
      ? `Apuntes ${activeSlotMeta.label} · ${course.nombre}`
      : `Apuntes · ${course.nombre}`;
    const result = buildPastedStudyDocument(pasteText, pasteTitle || fallbackTitle);
    if (!result.ok) {
      setDocError(result.error);
      return;
    }
    onSaveCourseDoc?.(course.id, result.doc, activeSlotId);
    setPasteText('');
    setPasteTitle('');
    setIsPasteOpen(false);
  };

  return (
    <div className="aia-lms-detail-view">
      {/* Breadcrumb minimalista superior */}
      <nav className="aia-lms-breadcrumb" aria-label="Ruta del curso">
        <button
          type="button"
          className="aia-lms-breadcrumb-back"
          onClick={onBack}
        >
          <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
            arrow_back
          </span>
          <span>Volver a Cursos y Materias</span>
        </button>
        <span className="aia-lms-breadcrumb-sep" aria-hidden="true">/</span>
        <span className="aia-lms-breadcrumb-current">{course.nombre}</span>
      </nav>

      {/* Hero Banner limpio del Curso */}
      <header>
        <CourseCoverBackdrop courseName={course.nombre} className="aia-lms-hero-banner">
          <div className="aia-lms-hero-overlay" aria-hidden="true" />

          <div className="aia-lms-hero-content">
          <div className="aia-lms-hero-top-row">
            <span className="aia-lms-hero-badge aia-tabular">{periodLabel}</span>
            <span className="aia-lms-hero-area-tag">
              {isUniversity ? 'Universidad' : 'Colegio'}
            </span>
          </div>

          <h2 className="aia-lms-hero-title">{course.nombre}</h2>
          <p className="aia-lms-hero-subtitle">{programLabel}</p>

          <div className="aia-lms-hero-stats">
            {isUniversity ? (
              <>
                <span className="aia-lms-hero-stat-pill aia-tabular">
                  <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                    description
                  </span>
                  <span>
                    {loadedCount}/{totalSlots} unidades cargadas
                  </span>
                </span>
                <span className="aia-lms-hero-stat-pill is-highlight aia-tabular">
                  <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                    lock_open
                  </span>
                  <span>
                    {unlockedCount} {unlockedCount === 1 ? 'habilitada' : 'habilitadas'}
                  </span>
                </span>
              </>
            ) : (
              <span className="aia-lms-hero-stat-pill aia-tabular">
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                  description
                </span>
                <span>{loadedCount > 0 ? 'Material cargado' : 'Sin material cargado'}</span>
              </span>
            )}

            <span className="aia-lms-hero-stat-pill aia-tabular">
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                groups
              </span>
              <span>
                {associatedStudents.length}{' '}
                {associatedStudents.length === 1 ? 'estudiante' : 'estudiantes'}
              </span>
            </span>
          </div>
        </div>
        </CourseCoverBackdrop>
      </header>

      {/* Navegación por pestañas horizontales + acción Editar curso */}
      <div className="aia-lms-tabs-bar">
        <div className="aia-lms-tabs-shell">
          <div
            className="aia-lms-tabs"
            role="tablist"
            aria-label={`Secciones del curso ${course.nombre}`}
          >
            {tabs.map((tab) => {
              const isSelected = effectiveTab === tab.id;
              const slotDoc = tab.isSlot ? bucket.slots[tab.id] || null : null;
              const slotUnlocked = tab.isSlot ? Boolean(bucket.unlockedSlots[tab.id]) : false;
              const slotAnalyzing = Boolean(tab.isSlot && analyzingSlotId === tab.id);
              const statusKind = tab.isSlot ? getSlotStatusKind(slotDoc, slotAnalyzing) : 'none';

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`aia-lms-tab ${isSelected ? 'is-active' : ''}`}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  {tab.isSlot && statusKind !== 'empty' && (
                    <span
                      className={`aia-lms-tab-dot is-${statusKind}`}
                      aria-hidden="true"
                    />
                  )}
                  <span>{tab.label}</span>
                  {tab.isSlot && isUniversity && (
                    <span
                      className={`material-symbols-outlined aia-lms-tab-lock ${
                        slotUnlocked ? 'is-unlocked' : 'is-locked'
                      }`}
                      aria-hidden="true"
                    >
                      {slotUnlocked ? 'lock_open' : 'lock'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="aia-lms-tabs-edit-btn"
          onClick={() => onEditCourse?.(course)}
        >
          <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
            edit
          </span>
          <span>Editar curso</span>
        </button>
      </div>

      {/* Contenido de la pestaña activa */}
      <div className="aia-lms-tab-panel" role="tabpanel" ref={tabContentRef}>
        {isPresentacion ? (
          <div className="aia-lms-presentacion-grid">
            {/* Columna principal: Información de la asignatura + Control por Cortes */}
            <div className="aia-lms-presentacion-main">
              <section className="aia-bento-card aia-lms-info-card aia-lms-tab-stagger">
                <div className="aia-lms-section-head">
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">
                    info
                  </span>
                  <h3>Información de la asignatura</h3>
                </div>

                <div className="aia-lms-meta-row">
                  <div className="aia-lms-meta-item">
                    <span className="aia-lms-meta-label">
                      {isUniversity ? 'Semestre' : 'Grado'}
                    </span>
                    <strong className="aia-tabular">{periodLabel}</strong>
                  </div>
                  <div className="aia-lms-meta-item">
                    <span className="aia-lms-meta-label">
                      {isUniversity ? 'Programa académico' : 'Nivel educativo'}
                    </span>
                    <strong>{programLabel}</strong>
                  </div>
                </div>

                <div className="aia-lms-goal-block">
                  <span className="aia-lms-meta-label">
                    Meta académica / Resultado de aprendizaje
                  </span>
                  {course.objetivos ? (
                    <p className="aia-lms-goal-text">{course.objetivos}</p>
                  ) : (
                    <p className="aia-lms-goal-empty">
                      Aún no has definido una meta académica para esta asignatura. Puedes agregarla
                      desde <strong>Editar curso</strong>.
                    </p>
                  )}
                </div>
              </section>

              {isUniversity ? (
                <section className="aia-bento-card aia-lms-cortes-card aia-lms-tab-stagger">
                  <div className="aia-lms-section-head">
                    <span className="material-symbols-outlined text-primary" aria-hidden="true">
                      view_agenda
                    </span>
                    <div>
                      <h3>Control rápido por Cortes</h3>
                      <p className="aia-lms-section-sub">
                        Habilita o bloquea cortes completos y salta directamente a cada unidad para
                        subir o verificar material.
                      </p>
                    </div>
                  </div>

                  <div className="aia-lms-cortes-list">
                    {UNIVERSITY_CORTES.map((corte) => {
                      const corteSlots = corte.slotIds
                        .map((id) => UNIVERSITY_MATERIAL_SLOTS.find((s) => s.id === id))
                        .filter(Boolean);
                      const allCorteUnlocked = corte.slotIds.every((id) =>
                        Boolean(bucket.unlockedSlots[id])
                      );

                      return (
                        <div key={corte.id} className="aia-lms-corte-row">
                          <div className="aia-lms-corte-row-head">
                            <div className="aia-lms-corte-row-title">
                              <strong>{corte.label}</strong>
                              <span className="aia-lms-corte-range aia-tabular">
                                {corteSlots.map((s) => s.shortLabel).join(' · ')}
                              </span>
                            </div>

                            <button
                              type="button"
                              className={`aia-corte-toggle-btn ${
                                allCorteUnlocked ? 'is-unlocked' : 'is-locked'
                              }`}
                              onClick={() =>
                                onToggleCorteUnlock?.(course.id, corte.id, !allCorteUnlocked)
                              }
                              aria-label={
                                allCorteUnlocked
                                  ? `Bloquear ${corte.label}`
                                  : `Desbloquear ${corte.label}`
                              }
                            >
                              <span
                                className="material-symbols-outlined aia-icon-13"
                                aria-hidden="true"
                              >
                                {allCorteUnlocked ? 'lock_open' : 'lock'}
                              </span>
                              <span>
                                {allCorteUnlocked ? 'Bloquear corte' : 'Desbloquear corte'}
                              </span>
                            </button>
                          </div>

                          <div className="aia-lms-corte-jumps">
                            {corteSlots.map((slot) => {
                              const slotDoc = bucket.slots[slot.id] || null;
                              const slotUnlocked = Boolean(bucket.unlockedSlots[slot.id]);
                              const slotAnalyzing = Boolean(analyzingSlotId === slot.id);
                              const statusKind = getSlotStatusKind(slotDoc, slotAnalyzing);

                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  className={`aia-lms-unit-jump-btn ${
                                    slotUnlocked ? 'is-unlocked' : 'is-locked'
                                  }`}
                                  onClick={() => handleSelectTab(slot.id)}
                                >
                                  <span className="aia-lms-unit-jump-left">
                                    <span
                                      className={`aia-lms-tab-dot is-${statusKind}`}
                                      aria-hidden="true"
                                    />
                                    <span className="aia-lms-unit-jump-name">{slot.label}</span>
                                    <span className="aia-lms-unit-jump-file">
                                      {slotDoc ? slotDoc.fileName : 'Sin material'}
                                    </span>
                                  </span>
                                  <span className="aia-lms-unit-jump-right">
                                    <span
                                      className={`material-symbols-outlined aia-icon-15 ${
                                        slotUnlocked ? 'is-unlocked-icon' : 'is-locked-icon'
                                      }`}
                                      aria-hidden="true"
                                    >
                                      {slotUnlocked ? 'lock_open' : 'lock'}
                                    </span>
                                    <span
                                      className="material-symbols-outlined aia-icon-16"
                                      aria-hidden="true"
                                    >
                                      chevron_right
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : (
                <section className="aia-bento-card aia-lms-cortes-card aia-lms-tab-stagger">
                  <div className="aia-lms-section-head">
                    <span className="material-symbols-outlined text-primary" aria-hidden="true">
                      auto_stories
                    </span>
                    <div>
                      <h3>Material de estudio DUA</h3>
                      <p className="aia-lms-section-sub">
                        Sube la guía, lectura o apuntes base de esta materia para generar recursos
                        adaptados.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="aia-lms-open-btn"
                    onClick={() => handleSelectTab('u1')}
                  >
                    <span>Ir a Material de estudio</span>
                    <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </section>
              )}
            </div>

            {/* Columna secundaria: Estudiantes asociados */}
            <aside className="aia-bento-card aia-lms-students-card aia-lms-tab-stagger">
              <div className="aia-lms-section-head">
                <span className="material-symbols-outlined text-primary" aria-hidden="true">
                  groups
                </span>
                <h3>Estudiantes asociados</h3>
                <span className="aia-lms-students-count-pill aia-tabular">
                  {associatedStudents.length}
                </span>
              </div>

              {associatedStudents.length === 0 ? (
                <div className="aia-lms-students-empty">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    person_add
                  </span>
                  <p>
                    Aún no hay estudiantes vinculados a esta asignatura. Al registrar o editar un
                    estudiante del mismo {isUniversity ? 'semestre' : 'grado'}, podrás vincularlo
                    automáticamente.
                  </p>
                </div>
              ) : (
                <ul className="aia-lms-students-list">
                  {associatedStudents.map((student, idx) => {
                    const displayName = getStudentDisplayName(student);
                    const subtitle = getStudentSubtitle(student, isUniversity);
                    return (
                      <li
                        key={student?.id || `${displayName}-${idx}`}
                        className="aia-lms-student-row"
                      >
                        <span className="aia-lms-student-avatar" aria-hidden="true">
                          {getStudentInitials(displayName)}
                        </span>
                        <div className="aia-lms-student-copy">
                          <strong>{displayName}</strong>
                          <span>{subtitle}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </div>
        ) : (
          /* Panel dedicado de Unidad / Material de estudio */
          <section
            className={`aia-bento-card aia-lms-unit-panel aia-lms-tab-stagger ${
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

            {/* Cabecera de unidad */}
            <div className="aia-lms-unit-head">
              <div className="aia-lms-unit-head-identity">
                <div className="aia-lms-unit-badges">
                  <span className="aia-unit-corte-badge">
                    {isUniversity ? activeSlotMeta.corte : 'MATERIAL DUA'}
                  </span>
                  {isUniversity && (
                    <span
                      className={`aia-unit-access-pill ${
                        isSlotUnlocked ? 'is-unlocked' : 'is-locked'
                      }`}
                    >
                      <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                        {isSlotUnlocked ? 'visibility' : 'lock'}
                      </span>
                      <span>
                        {isSlotUnlocked
                          ? 'Habilitada para el estudiante'
                          : 'Bloqueada para el estudiante'}
                      </span>
                    </span>
                  )}
                </div>
                <h3 className="aia-lms-unit-title">
                  {isUniversity ? activeSlotMeta.label : 'Material de estudio'}
                </h3>
              </div>

              {isUniversity && (
                <button
                  type="button"
                  className={`aia-unit-lock-btn ${isSlotUnlocked ? 'is-unlocked' : 'is-locked'}`}
                  onClick={() => onToggleUnitUnlock?.(course.id, activeSlotId, !isSlotUnlocked)}
                >
                  <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                    {isSlotUnlocked ? 'lock' : 'lock_open'}
                  </span>
                  <span>{isSlotUnlocked ? 'Bloquear unidad' : 'Desbloquear unidad'}</span>
                </button>
              )}
            </div>

            {/* Zona de archivo cargado o dropzone */}
            {currentDoc ? (
              <div className="aia-lms-unit-doc-wrap">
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
                        <strong>{course.nombre}</strong> ·{' '}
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
                        onRemoveCourseDoc?.(course.id, activeSlotId);
                      }}
                      disabled={isCurrentSlotAnalyzing}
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
                      Leyendo el documento{isUniversity ? ` de ${activeSlotMeta.label}` : ''},
                      validando si pertenece a <strong>{course.nombre}</strong> y definiendo cómo
                      adaptarlo según la dificultad y apoyo DUA...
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
                        Incompatibilidad detectada: este material no pertenece a {course.nombre}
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
                          className={`material-symbols-outlined aia-chevron-rotatable ${
                            !docPlanCollapsed ? 'is-open' : ''
                          }`}
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                        <span>{docPlanCollapsed ? 'Ver plan' : 'Ocultar'}</span>
                      </button>
                    </div>

                    <div
                      className={`aia-collapse-shell ${
                        docPlanCollapsed ? 'is-collapsed' : 'is-open'
                      }`}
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
                                  <span>
                                    {docAnalysis.adaptacionesPorRecurso.juegosYEvaluacion}
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className={`aia-lms-dropzone ${isDraggingFile ? 'is-dragover' : ''}`}>
                <div className="aia-lms-dropzone-icon" aria-hidden="true">
                  <span className="material-symbols-outlined">upload_file</span>
                </div>
                <div className="aia-lms-dropzone-copy">
                  <h4>
                    {isUniversity
                      ? `Carga el material de ${activeSlotMeta.label}`
                      : `Carga el material de ${course.nombre}`}
                  </h4>
                  <p>
                    {isAnotherSlotAnalyzing
                      ? 'Esperando a que termine la verificación de otra unidad...'
                      : isDraggingFile
                        ? `Suelta aquí el archivo (PDF, imagen o TXT) para ${
                            isUniversity ? activeSlotMeta.label : 'verificarlo con IA'
                          }.`
                        : 'Arrastra y suelta un PDF, imagen (PNG/JPG/WEBP) o archivo TXT, o pega apuntes directamente. La IA verificará su coherencia con el curso.'}
                  </p>
                </div>

                <div className="aia-lms-dropzone-actions">
                  <button
                    type="button"
                    className="btn-md3-filled"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isAnySlotAnalyzing}
                  >
                    <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                      attach_file
                    </span>
                    <span>Subir PDF o archivo</span>
                  </button>
                  <button
                    type="button"
                    className="aia-btn-secondary aia-btn-sm"
                    onClick={() => {
                      setDocError('');
                      setIsPasteOpen((prev) => !prev);
                    }}
                    disabled={isAnySlotAnalyzing}
                  >
                    <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                      notes
                    </span>
                    <span>{isPasteOpen ? 'Cerrar apuntes' : 'Pegar apuntes'}</span>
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
                        isUniversity ? activeSlotMeta.label : 'Unidad 1'
                      } - ${course.nombre})`}
                      value={pasteTitle}
                      onChange={(e) => setPasteTitle(e.target.value)}
                      tabIndex={isPasteOpen ? 0 : -1}
                    />
                    <textarea
                      rows={4}
                      className="aia-uni-textarea"
                      placeholder="Pega aquí el contenido, lectura o apuntes de esta unidad para que la IA lo verifique y adapte..."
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
                        disabled={isAnySlotAnalyzing}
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

            {docError && (
              <div className="aia-access-feedback error" role="alert">
                {docError}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
