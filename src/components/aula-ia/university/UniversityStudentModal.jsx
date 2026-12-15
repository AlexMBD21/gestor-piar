import { useState, useEffect, useRef, useMemo } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import RightDrawer from '../../ui/RightDrawer';
import StudentConditionBlock from '../students/StudentConditionBlock';
import {
  UNIVERSITY_MODALITIES,
  UNIVERSITY_SEMESTERS,
  buildUniversityRecordPayload,
  createEmptyUniversitySubject,
  createInitialUniversityFormState,
  extractUniversityFormState
} from '../../../lib/universityStudentUtils';
import {
  filterTeacherCoursesForStudent,
  normalizeCourseCompareText
} from '../../../lib/teacherCourseUtils';
import {
  countLoadedMaterialSlots,
  UNIVERSITY_MATERIAL_SLOTS
} from '../../../lib/studyDocumentUtils';
import { STUDENT_AREAS } from '../../../lib/studentUtils';
import { prefersReducedMotion, runViewTransition } from '../../../lib/motionCraft';

const MANUAL_COURSE_OPTION = '__manual_course__';
const LEGACY_COURSE_PREFIX = '__legacy_course__:';

function trimString(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

export default function UniversityStudentModal({
  isOpen,
  onClose,
  editingStudent = null,
  initialStep = 1,
  teacherCourses = [],
  onSave
}) {
  const isEditing = Boolean(editingStudent?.id);
  const [step, setStep] = useState(initialStep);
  const [form, setForm] = useState(() => createInitialUniversityFormState());
  const [showDuaDetails, setShowDuaDetails] = useState(false);
  const [manualSubjectIds, setManualSubjectIds] = useState(() => new Set());
  const [catalogPickerForcedIds, setCatalogPickerForcedIds] = useState(() => new Set());
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const subjectCardRefs = useRef({});
  const pendingFocusSubjectIdRef = useRef(null);

  // Inicializa el formulario solo al abrir o cambiar de estudiante/paso (nunca al cambiar `saving`)
  useEffect(() => {
    if (!isOpen) return;
    setStep(initialStep === 2 ? 2 : 1);
    setErrorMsg('');
    setSaving(false);
    setManualSubjectIds(new Set());
    setCatalogPickerForcedIds(new Set());
    pendingFocusSubjectIdRef.current = null;
    if (editingStudent) {
      const extracted = extractUniversityFormState(editingStudent);
      setForm(extracted);
      setShowDuaDetails(
        Boolean(
          trimString(extracted.estiloAprendizaje) ||
            trimString(extracted.fortalezas) ||
            trimString(extracted.acuerdosAcompanamiento)
        )
      );
    } else {
      setForm(createInitialUniversityFormState());
      setShowDuaDetails(false);
    }
  }, [isOpen, editingStudent, initialStep]);

  // Scroll suave y foco automático al agregar un curso nuevo en el Paso 2
  useEffect(() => {
    const targetId = pendingFocusSubjectIdRef.current;
    if (!targetId) return undefined;
    const cardEl = subjectCardRefs.current[targetId];
    if (!cardEl) return undefined;

    pendingFocusSubjectIdRef.current = null;
    if (typeof cardEl.scrollIntoView === 'function') {
      cardEl.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'nearest'
      });
    }
    const nameControl =
      cardEl.querySelector('input[id^="uni-mat-name-"]') ||
      cardEl.querySelector('[id^="uni-mat-name-"] button.custom-select-trigger');
    const timer = window.setTimeout(() => {
      if (nameControl && typeof nameControl.focus === 'function') {
        nameControl.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 20 : 220);

    return () => window.clearTimeout(timer);
  }, [form.materias.length]);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errorMsg) setErrorMsg('');
  };

  const updateSubject = (index, field, value) => {
    setForm((prev) => {
      const nextMaterias = prev.materias.map((m, idx) =>
        idx === index ? { ...m, [field]: value } : m
      );
      return { ...prev, materias: nextMaterias };
    });
    if (errorMsg) setErrorMsg('');
  };

  const handleAddSubject = () => {
    setForm((prev) => {
      const nextSubj = createEmptyUniversitySubject(prev.materias.length + 1);
      pendingFocusSubjectIdRef.current = nextSubj.id;
      return {
        ...prev,
        materias: [...prev.materias, nextSubj]
      };
    });
  };

  const handleRemoveSubject = (index) => {
    setForm((prev) => {
      if (prev.materias.length <= 1) return prev;
      return {
        ...prev,
        materias: prev.materias.filter((_, idx) => idx !== index)
      };
    });
  };

  const validateStep1 = () => {
    if (!form.nombres.trim() || !form.apellidos.trim()) {
      setErrorMsg('Ingresa los nombres y apellidos del estudiante universitario.');
      return false;
    }
    if (!form.programaAcademico.trim()) {
      setErrorMsg('Indica el programa académico o carrera universitaria.');
      return false;
    }
    return true;
  };

  const handleSwitchStep = (targetStep) => {
    if (targetStep === 2 && !validateStep1()) return;
    setErrorMsg('');
    runViewTransition(() => setStep(targetStep));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    const validSubjects = form.materias.filter((m) => m.asignatura.trim().length > 0);
    if (validSubjects.length === 0) {
      setStep(2);
      setErrorMsg('Agrega al menos un curso o materia del programa para trabajar en el Aula Educativa.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    const payload = buildUniversityRecordPayload(form, editingStudent?.data || null);
    const result = await onSave(payload, editingStudent || null);
    setSaving(false);

    if (result?.error) {
      setErrorMsg(
        result.error.message || 'No se pudo guardar el estudiante universitario. Intenta nuevamente.'
      );
      return;
    }
    onClose();
  };

  const filledCoursesCount = form.materias.filter((m) => m.asignatura.trim()).length;
  const periodLabel = trimString(form.semestre) || 'este semestre';

  const availableCatalogCourses = useMemo(
    () =>
      filterTeacherCoursesForStudent(teacherCourses, {
        area: STUDENT_AREAS.UNIVERSITY,
        semestre: form.semestre
      }),
    [teacherCourses, form.semestre]
  );

  const findMatchedCatalogCourse = (mat) => {
    const cid = trimString(mat?.courseId);
    if (cid) {
      const byId = availableCatalogCourses.find((c) => c.id === cid);
      if (byId) return byId;
    }
    const nameNorm = normalizeCourseCompareText(mat?.asignatura);
    if (nameNorm) {
      const byName = availableCatalogCourses.find(
        (c) => normalizeCourseCompareText(c.nombre) === nameNorm
      );
      if (byName) return byName;
    }
    return null;
  };

  const handleSelectCourseFromDropdown = (index, mat, selectedValue) => {
    if (selectedValue === MANUAL_COURSE_OPTION) {
      setManualSubjectIds((prev) => {
        const next = new Set(prev);
        next.add(mat.id);
        return next;
      });
      setCatalogPickerForcedIds((prev) => {
        if (!prev.has(mat.id)) return prev;
        const next = new Set(prev);
        next.delete(mat.id);
        return next;
      });
      if (trimString(mat.courseId)) {
        setForm((prev) => ({
          ...prev,
          materias: prev.materias.map((m, idx) =>
            idx === index
              ? { ...m, courseId: '', asignatura: '', semestre: '', grado: '' }
              : m
          )
        }));
      }
      if (errorMsg) setErrorMsg('');
      return;
    }

    if (String(selectedValue).startsWith(LEGACY_COURSE_PREFIX)) {
      return;
    }

    const course = availableCatalogCourses.find((c) => c.id === selectedValue);
    if (!course) return;

    setManualSubjectIds((prev) => {
      if (!prev.has(mat.id)) return prev;
      const next = new Set(prev);
      next.delete(mat.id);
      return next;
    });
    setCatalogPickerForcedIds((prev) => {
      if (!prev.has(mat.id)) return prev;
      const next = new Set(prev);
      next.delete(mat.id);
      return next;
    });

    setForm((prev) => {
      const nextMaterias = prev.materias.map((m, idx) => {
        if (idx !== index) return m;
        const prevCourse = trimString(m.courseId)
          ? teacherCourses.find((c) => c.id === m.courseId)
          : null;
        const prevCourseGoal = trimString(prevCourse?.objetivos);
        const currentGoal = trimString(m.objetivos);
        const nextCourseGoal = trimString(course.objetivos);
        const shouldPopulateGoal =
          Boolean(nextCourseGoal) &&
          (!currentGoal || (Boolean(prevCourseGoal) && currentGoal === prevCourseGoal));

        return {
          ...m,
          courseId: course.id,
          asignatura: trimString(course.nombre),
          semestre: trimString(course.semestre),
          grado: trimString(course.grado),
          ...(shouldPopulateGoal ? { objetivos: nextCourseGoal } : {})
        };
      });
      return { ...prev, materias: nextMaterias };
    });
    if (errorMsg) setErrorMsg('');
  };

  const handleReturnToCourseList = (matId) => {
    setManualSubjectIds((prev) => {
      if (!prev.has(matId)) return prev;
      const next = new Set(prev);
      next.delete(matId);
      return next;
    });
    setCatalogPickerForcedIds((prev) => {
      const next = new Set(prev);
      next.add(matId);
      return next;
    });
  };

  return (
    <RightDrawer
      isOpen={isOpen}
      onClose={onClose}
      titleId="aia-uni-modal-title"
      eyebrow="EDUCACIÓN SUPERIOR · AULA IA"
      title={isEditing ? 'Editar Universitario' : 'Nuevo Universitario'}
      icon="school"
      width="580px"
      busy={saving}
      sheetClassName="aia-uni-drawer-sheet"
    >
      {/* Selector de pasos limpio */}
      <div className="aia-uni-drawer-steps-wrap">
        <div className="aia-uni-step-tabs" role="tablist" aria-label="Pasos del registro universitario">
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            className={`aia-uni-step-tab ${step === 1 ? 'active' : ''}`}
            onClick={() => handleSwitchStep(1)}
          >
            <span className="aia-uni-step-num aia-tabular">1</span>
            <span>Datos y Facultad</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            className={`aia-uni-step-tab ${step === 2 ? 'active' : ''}`}
            onClick={() => handleSwitchStep(2)}
          >
            <span className="aia-uni-step-num aia-tabular">2</span>
            <span>Cursos del Programa ({filledCoursesCount})</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="student-drawer-form aia-uni-drawer-form">
        <div className="student-drawer-body aia-uni-drawer-body">
          {step === 1 ? (
            <div className="aia-uni-form-body">
              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Identificación del estudiante</span>
                <div className="aia-uni-grid-2">
                  <div className="aia-uni-field">
                    <label htmlFor="uni-nombres">
                      Nombres <span className="required">*</span>
                    </label>
                    <input
                      id="uni-nombres"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Laura Sofía"
                      value={form.nombres}
                      onChange={(e) => updateField('nombres', e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="uni-apellidos">
                      Apellidos <span className="required">*</span>
                    </label>
                    <input
                      id="uni-apellidos"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Méndez Rojas"
                      value={form.apellidos}
                      onChange={(e) => updateField('apellidos', e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="aia-uni-grid-3">
                  <div className="aia-uni-field">
                    <label htmlFor="uni-doc">Documento (CC / TI)</label>
                    <input
                      id="uni-doc"
                      type="text"
                      className="aia-uni-input aia-tabular"
                      placeholder="Ej. 1065890123"
                      value={form.numeroIdentificacion}
                      onChange={(e) => updateField('numeroIdentificacion', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="uni-edad">Edad</label>
                    <input
                      id="uni-edad"
                      type="number"
                      min="15"
                      max="90"
                      className="aia-uni-input aia-tabular"
                      placeholder="Ej. 20"
                      value={form.edad}
                      onChange={(e) => updateField('edad', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="uni-modalidad">Modalidad</label>
                    <CustomSelect
                      id="uni-modalidad"
                      value={form.modalidad}
                      onChange={(val) => updateField('modalidad', val)}
                      options={UNIVERSITY_MODALITIES}
                    />
                  </div>
                </div>
              </div>

              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Facultad y programa académico</span>
                <div className="aia-uni-grid-2">
                  <div className="aia-uni-field">
                    <label htmlFor="uni-facultad">Facultad universitaria</label>
                    <input
                      id="uni-facultad"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Facultad de Ingenierías y Tecnologías"
                      value={form.facultad}
                      onChange={(e) => updateField('facultad', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="uni-universidad">Universidad / Institución</label>
                    <input
                      id="uni-universidad"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Universidad Popular del Cesar"
                      value={form.universidad}
                      onChange={(e) => updateField('universidad', e.target.value)}
                    />
                  </div>
                </div>

                <div className="aia-uni-grid-3">
                  <div className="aia-uni-field aia-uni-span-2">
                    <label htmlFor="uni-programa">
                      Programa académico / Carrera <span className="required">*</span>
                    </label>
                    <input
                      id="uni-programa"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Ingeniería de Sistemas, Psicología, Derecho..."
                      value={form.programaAcademico}
                      onChange={(e) => updateField('programaAcademico', e.target.value)}
                      required
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="uni-semestre">Semestre</label>
                    <CustomSelect
                      id="uni-semestre"
                      value={form.semestre}
                      onChange={(val) => updateField('semestre', val)}
                      options={UNIVERSITY_SEMESTERS}
                    />
                  </div>
                </div>
              </div>

              <StudentConditionBlock
                conditionValue={form.condicionEstudiante}
                infoValue={form.informacionEstudiante}
                onConditionChange={(val) => updateField('condicionEstudiante', val)}
                onInfoChange={(val) => updateField('informacionEstudiante', val)}
                idPrefix="uni"
                isOpen={isOpen}
              />
            </div>
          ) : (
            <div className="aia-uni-form-body">
              <div className="aia-uni-subjects-intro">
                <p>
                  Registra los cursos o materias de{' '}
                  <strong>{form.programaAcademico.trim() || 'este programa'}</strong> que cursará{' '}
                  <strong>{form.nombres.trim() || 'el estudiante'}</strong> en el Aula Educativa IA.
                </p>
                <button
                  type="button"
                  className="aia-btn-secondary aia-btn-sm"
                  onClick={handleAddSubject}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                    add
                  </span>
                  <span>Agregar curso</span>
                </button>
              </div>

              <div className="aia-uni-subjects-list">
                {form.materias.map((mat, idx) => {
                  const matchedCourse = findMatchedCatalogCourse(mat);
                  const hasUnmatchedExistingValue =
                    Boolean(trimString(mat.asignatura)) && !matchedCourse;
                  const isManualMode =
                    availableCatalogCourses.length === 0 ||
                    manualSubjectIds.has(mat.id) ||
                    (hasUnmatchedExistingValue && !catalogPickerForcedIds.has(mat.id));

                  const courseOptions = [
                    ...(hasUnmatchedExistingValue
                      ? [
                          {
                            value: `${LEGACY_COURSE_PREFIX}${trimString(mat.asignatura)}`,
                            label: trimString(mat.asignatura)
                          }
                        ]
                      : []),
                    ...availableCatalogCourses.map((course) => {
                      const loadedUnits = countLoadedMaterialSlots(course.materialsBucket);
                      return {
                        value: course.id,
                        label: `${course.nombre} (${loadedUnits}/${UNIVERSITY_MATERIAL_SLOTS.length} unid.)`
                      };
                    }),
                    {
                      value: MANUAL_COURSE_OPTION,
                      label: '+ Escribir otro curso manualmente...'
                    }
                  ];

                  const dropdownValue = matchedCourse
                    ? matchedCourse.id
                    : hasUnmatchedExistingValue
                      ? `${LEGACY_COURSE_PREFIX}${trimString(mat.asignatura)}`
                      : '';

                  return (
                    <div
                      key={mat.id}
                      ref={(el) => {
                        if (el) subjectCardRefs.current[mat.id] = el;
                        else delete subjectCardRefs.current[mat.id];
                      }}
                      className="aia-uni-subject-card"
                    >
                      <div className="aia-uni-subject-head">
                        <div className="aia-uni-subject-head-left">
                          <span className="aia-uni-subject-index aia-tabular">
                            Curso #{idx + 1}
                          </span>
                          {trimString(mat.courseId) && (
                            <span className="aia-linked-course-pill">
                              <span
                                className="material-symbols-outlined"
                                style={{ fontSize: '13px' }}
                                aria-hidden="true"
                              >
                                link
                              </span>
                              <span>Vinculado al catálogo</span>
                            </span>
                          )}
                        </div>
                        {form.materias.length > 1 && (
                          <button
                            type="button"
                            className="aia-uni-remove-btn"
                            onClick={() => handleRemoveSubject(idx)}
                            title="Quitar curso"
                            aria-label={`Quitar curso ${idx + 1}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                              delete
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="aia-uni-grid-2">
                        <div className="aia-uni-field">
                          <label htmlFor={`uni-mat-name-${idx}`}>
                            Curso o materia del programa <span className="required">*</span>
                          </label>
                          {isManualMode ? (
                            <>
                              <input
                                id={`uni-mat-name-${idx}`}
                                type="text"
                                className="aia-uni-input"
                                placeholder="Ej. Estructuras de Datos, Cálculo Integral..."
                                value={mat.asignatura}
                                onChange={(e) => updateSubject(idx, 'asignatura', e.target.value)}
                                required
                              />
                              {availableCatalogCourses.length > 0 ? (
                                <button
                                  type="button"
                                  className="aia-manual-course-back-btn"
                                  onClick={() => handleReturnToCourseList(mat.id)}
                                >
                                  ← Volver a la lista de cursos
                                </button>
                              ) : (
                                <p className="aia-course-field-hint">
                                  No hay cursos en &apos;Cursos y Materias&apos; para {periodLabel}.
                                  Puedes escribirlo aquí o crearlo primero en Cursos y Materias.
                                </p>
                              )}
                            </>
                          ) : (
                            <CustomSelect
                              id={`uni-mat-name-${idx}`}
                              value={dropdownValue}
                              onChange={(val) => handleSelectCourseFromDropdown(idx, mat, val)}
                              options={courseOptions}
                              placeholder={`Seleccionar curso de ${periodLabel}...`}
                            />
                          )}
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor={`uni-mat-goal-${idx}`}>Tema o resultado de aprendizaje</label>
                          <input
                            id={`uni-mat-goal-${idx}`}
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Implementar árboles binarios en casos prácticos"
                            value={mat.objetivos}
                            onChange={(e) => updateSubject(idx, 'objetivos', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="aia-uni-grid-2">
                        <div className="aia-uni-field">
                          <label htmlFor={`uni-mat-barriers-${idx}`}>
                            Dificultad puntual en este curso (opcional)
                          </label>
                          <input
                            id={`uni-mat-barriers-${idx}`}
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Abstracción compleja sin ejemplos visuales"
                            value={mat.barreras}
                            onChange={(e) => updateSubject(idx, 'barreras', e.target.value)}
                          />
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor={`uni-mat-adjust-${idx}`}>
                            Apoyo DUA en este curso (opcional)
                          </label>
                          <input
                            id={`uni-mat-adjust-${idx}`}
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Diagramas paso a paso y ejercicios guiados"
                            value={mat.ajustes}
                            onChange={(e) => updateSubject(idx, 'ajustes', e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bloque opcional contraíble para Apoyos DUA adicionales */}
              <div className="aia-uni-dua-accordion">
                <button
                  type="button"
                  className="aia-uni-dua-toggle"
                  onClick={() => setShowDuaDetails((prev) => !prev)}
                  aria-expanded={showDuaDetails}
                >
                  <span className="aia-uni-dua-toggle-left">
                    <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                      psychology_alt
                    </span>
                    <span>Apoyos DUA adicionales (opcional)</span>
                  </span>
                  <span
                    className={`material-symbols-outlined aia-chevron-rotatable ${showDuaDetails ? 'is-open' : ''}`}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </button>

                <div
                  className={`aia-collapse-shell ${showDuaDetails ? 'is-open' : 'is-collapsed'}`}
                  aria-hidden={!showDuaDetails}
                >
                  <div className="aia-collapse-inner">
                    <div className="aia-uni-dua-body">
                      <div className="aia-uni-grid-2">
                        <div className="aia-uni-field">
                          <label htmlFor="uni-estilo">Estilo de aprendizaje</label>
                          <input
                            id="uni-estilo"
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Visual, mapas conceptuales y casos prácticos"
                            value={form.estiloAprendizaje}
                            onChange={(e) => updateField('estiloAprendizaje', e.target.value)}
                          />
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor="uni-fortalezas">Fortalezas e intereses</label>
                          <input
                            id="uni-fortalezas"
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Razonamiento lógico, participación en talleres"
                            value={form.fortalezas}
                            onChange={(e) => updateField('fortalezas', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="aia-uni-field">
                        <label htmlFor="uni-acuerdos">Acuerdos de acompañamiento docente</label>
                        <textarea
                          id="uni-acuerdos"
                          rows={2}
                          className="aia-uni-textarea"
                          placeholder="Ej. Rúbricas claras, retroalimentación por hitos y cápsulas de repaso."
                          value={form.acuerdosAcompanamiento}
                          onChange={(e) => updateField('acuerdosAcompanamiento', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {errorMsg && <div className="aia-access-feedback error">{errorMsg}</div>}
        </div>

        <div className="student-drawer-footer aia-uni-drawer-footer">
          {step === 1 ? (
            <button
              type="button"
              className="aia-btn-primary student-drawer-submit-btn"
              onClick={() => handleSwitchStep(2)}
            >
              <span>Siguiente: Cursos</span>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                arrow_forward
              </span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="aia-btn-secondary"
                onClick={() => handleSwitchStep(1)}
                disabled={saving}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                  arrow_back
                </span>
                <span>Volver</span>
              </button>
              <button
                type="submit"
                className="aia-btn-success"
                disabled={saving}
                aria-busy={saving}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  {saving ? 'hourglass_top' : 'check'}
                </span>
                <span>
                  {saving
                    ? 'Guardando...'
                    : isEditing
                      ? 'Guardar'
                      : 'Agendar'}
                </span>
              </button>
            </>
          )}
        </div>
      </form>
    </RightDrawer>
  );
}
