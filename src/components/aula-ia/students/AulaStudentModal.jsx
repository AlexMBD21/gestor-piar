import { useState, useEffect, useRef, useMemo } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import RightDrawer from '../../ui/RightDrawer';
import StudentConditionBlock from './StudentConditionBlock';
import CatalogComboSelect from '../shared/CatalogComboSelect';
import UniversityCatalogFields from '../university/UniversityCatalogFields';
import {
  addUniversityCatalogEntry,
  getLastSelectedSchool,
  getLastSelectedUniversity,
  getSchoolsList,
  removeUniversityCatalogEntry,
  renameUniversityCatalogEntry,
  setLastSelectedSchool
} from '../../../lib/universityCatalog';
import {
  STUDENT_AREAS,
  SCHOOL_GRADES,
  SCHOOL_SHIFTS,
  UNIVERSITY_MODALITIES,
  createInitialStudentFormState,
  extractStudentFormState,
  createEmptySubject,
  getStudentArea,
  findDuplicateStudent,
  normalizeStudentNameForCompare,
  normalizeStudentDocumentForCompare
} from '../../../lib/studentUtils';
import {
  filterTeacherCoursesForStudent,
  normalizeCourseCompareText
} from '../../../lib/teacherCourseUtils';
import {
  countLoadedMaterialSlots,
  UNIVERSITY_MATERIAL_SLOTS
} from '../../../lib/studyDocumentUtils';
import { prefersReducedMotion, runViewTransition } from '../../../lib/motionCraft';

const MANUAL_COURSE_OPTION = '__manual_course__';
const LEGACY_COURSE_PREFIX = '__legacy_course__:';

function trimString(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function formatPeriodLabel(isUniversity, semestre = '', grado = '') {
  if (isUniversity) {
    return trimString(semestre) || 'este semestre';
  }
  const cleanGrado = trimString(grado);
  if (!cleanGrado) return 'este grado';
  if (/^grado\b|^transici[oó]n$/i.test(cleanGrado)) return cleanGrado;
  return `Grado ${cleanGrado}`;
}

function buildTrimmedFormState(area, form) {
  const trimmedMaterias = (Array.isArray(form.materias) ? form.materias : [])
    .map((m, idx) => {
      const courseId = trimString(m?.courseId);
      const semestre = trimString(m?.semestre);
      const grado = trimString(m?.grado);
      return {
        id: trimString(m?.id) || `mat-${idx + 1}`,
        ...(courseId ? { courseId } : {}),
        ...(semestre ? { semestre } : {}),
        ...(grado ? { grado } : {}),
        asignatura: trimString(m?.asignatura),
        objetivos: trimString(m?.objetivos),
        barreras: trimString(m?.barreras),
        ajustes: trimString(m?.ajustes),
        evaluacion: trimString(m?.evaluacion)
      };
    })
    .filter((m) => m.asignatura.length > 0);

  return {
    area,
    nombres: trimString(form.nombres),
    apellidos: trimString(form.apellidos),
    numeroIdentificacion: trimString(form.numeroIdentificacion).replace(/\s+/g, ''),
    edad: trimString(form.edad),
    institucion: trimString(form.institucion),
    sede: trimString(form.sede),
    grado: trimString(form.grado),
    jornada: trimString(form.jornada) || 'Mañana',
    universidad: trimString(form.universidad),
    facultad: trimString(form.facultad),
    programaAcademico: trimString(form.programaAcademico),
    semestre: trimString(form.semestre) || '1° Semestre',
    modalidad: trimString(form.modalidad) || 'Presencial',
    condicionEstudiante: trimString(form.condicionEstudiante),
    informacionEstudiante: trimString(form.informacionEstudiante),
    estiloAprendizaje: trimString(form.estiloAprendizaje),
    fortalezas: trimString(form.fortalezas),
    necesidadesApoyo: trimString(form.necesidadesApoyo),
    acuerdosAcompanamiento: trimString(form.acuerdosAcompanamiento),
    materias: trimmedMaterias
  };
}

export default function AulaStudentModal({
  isOpen,
  onClose,
  initialArea = STUDENT_AREAS.SCHOOL,
  editingStudent = null,
  initialStep = 1,
  existingStudents = [],
  teacherCourses = [],
  onSave,
  onSaved = null
}) {
  const isEditing = Boolean(editingStudent?.id);
  const resolvedInitialArea = isEditing
    ? getStudentArea(editingStudent)
    : initialArea === STUDENT_AREAS.UNIVERSITY
      ? STUDENT_AREAS.UNIVERSITY
      : STUDENT_AREAS.SCHOOL;

  const [area, setArea] = useState(resolvedInitialArea);
  const [step, setStep] = useState(initialStep === 2 ? 2 : 1);
  const [form, setForm] = useState(() => createInitialStudentFormState(resolvedInitialArea));
  const [showDuaDetails, setShowDuaDetails] = useState(false);
  const [manualSubjectIds, setManualSubjectIds] = useState(() => new Set());
  const [catalogPickerForcedIds, setCatalogPickerForcedIds] = useState(() => new Set());
  const [schoolCatalogVersion, setSchoolCatalogVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const formRef = useRef(null);
  const subjectCardRefs = useRef({});
  const pendingFocusSubjectIdRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextArea = editingStudent?.id
      ? getStudentArea(editingStudent)
      : initialArea === STUDENT_AREAS.UNIVERSITY
        ? STUDENT_AREAS.UNIVERSITY
        : STUDENT_AREAS.SCHOOL;

    setArea(nextArea);
    setStep(initialStep === 2 ? 2 : 1);
    setErrorMsg('');
    setSaving(false);
    setManualSubjectIds(new Set());
    setCatalogPickerForcedIds(new Set());
    setSchoolCatalogVersion((v) => v + 1);
    pendingFocusSubjectIdRef.current = null;

    if (editingStudent) {
      const extracted = extractStudentFormState(editingStudent);
      setForm(extracted);
      setShowDuaDetails(
        Boolean(
          trimString(extracted.estiloAprendizaje) ||
            trimString(extracted.fortalezas) ||
            trimString(extracted.acuerdosAcompanamiento)
        )
      );
    } else {
      const initial = createInitialStudentFormState(nextArea);
      if (nextArea === STUDENT_AREAS.UNIVERSITY) {
        const lastUni = getLastSelectedUniversity();
        if (lastUni) initial.universidad = lastUni;
      } else if (nextArea === STUDENT_AREAS.SCHOOL) {
        const lastSchool = getLastSelectedSchool();
        if (lastSchool) initial.institucion = lastSchool;
      }
      setForm(initial);
      setShowDuaDetails(false);
    }
  }, [isOpen, editingStudent, initialArea, initialStep]);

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
      cardEl.querySelector('input[id^="aula-mat-name-"]') ||
      cardEl.querySelector('[id^="aula-mat-name-"] button.custom-select-trigger');
    const timer = window.setTimeout(() => {
      if (nameControl && typeof nameControl.focus === 'function') {
        nameControl.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 20 : 220);

    return () => window.clearTimeout(timer);
  }, [form.materias.length]);

  const isUniversity = area === STUDENT_AREAS.UNIVERSITY;
  const periodLabel = formatPeriodLabel(isUniversity, form.semestre, form.grado);
  const refreshSchoolCatalog = () => setSchoolCatalogVersion((v) => v + 1);
  const availableSchools = schoolCatalogVersion >= 0 ? getSchoolsList() : [];

  const availableCatalogCourses = useMemo(
    () =>
      filterTeacherCoursesForStudent(teacherCourses, {
        area,
        semestre: form.semestre,
        grado: form.grado
      }),
    [teacherCourses, area, form.semestre, form.grado]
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
      const nextSubj = createEmptySubject(prev.materias.length + 1);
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

  const focusInvalidField = (selector) => {
    const root = formRef.current || (typeof document !== 'undefined' ? document : null);
    const el = root?.querySelector?.(selector);
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'center'
        });
      } catch {
        // Ignorar en entornos sin soporte completo de scrollIntoView
      }
    }
    if (typeof el.focus === 'function') {
      el.focus();
    }
  };

  const validateStep1 = () => {
    if (!trimString(form.nombres) || !trimString(form.apellidos)) {
      setErrorMsg('Ingresa los nombres y apellidos del estudiante.');
      focusInvalidField(!trimString(form.nombres) ? '#aula-nombres' : '#aula-apellidos');
      return false;
    }
    if (isUniversity) {
      if (!trimString(form.programaAcademico)) {
        setErrorMsg('Indica el programa académico o carrera universitaria.');
        focusInvalidField('#aula-programa button.custom-select-trigger');
        return false;
      }
      if (!trimString(form.semestre)) {
        setErrorMsg('Selecciona el semestre actual del estudiante.');
        focusInvalidField('#aula-semestre button.custom-select-trigger');
        return false;
      }
    } else if (!trimString(form.grado)) {
      setErrorMsg('Selecciona el grado escolar del estudiante.');
      focusInvalidField('#aula-grado button.custom-select-trigger');
      return false;
    }

    const candidateDoc = normalizeStudentDocumentForCompare(form.numeroIdentificacion);
    const candidateName = normalizeStudentNameForCompare(`${form.nombres} ${form.apellidos}`);
    const origDoc = isEditing
      ? normalizeStudentDocumentForCompare(
          editingStudent?.document_number ?? editingStudent?.profile_data?.numeroIdentificacion ?? ''
        )
      : '';
    const origName = isEditing
      ? normalizeStudentNameForCompare(
          editingStudent?.full_name ||
            editingStudent?.nombre ||
            `${editingStudent?.profile_data?.nombres || ''} ${editingStudent?.profile_data?.apellidos || ''}`
        )
      : '';

    const duplicate = findDuplicateStudent(
      existingStudents,
      {
        nombres: form.nombres,
        apellidos: form.apellidos,
        numeroIdentificacion: form.numeroIdentificacion
      },
      {
        excludeId: editingStudent?.id || null,
        checkDocument: !isEditing || candidateDoc !== origDoc,
        checkName: !isEditing || candidateName !== origName
      }
    );
    if (duplicate) {
      setErrorMsg(duplicate.message);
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
    if (step === 1) {
      handleSwitchStep(2);
      return;
    }
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    const trimmedFormState = buildTrimmedFormState(area, form);

    if (isUniversity && trimmedFormState.materias.length === 0) {
      setStep(2);
      setErrorMsg('Agrega al menos un curso o materia del programa para trabajar en el Aula IA.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const result = onSave
        ? await onSave({ area, formState: trimmedFormState }, editingStudent || null)
        : null;

      if (result?.error) {
        setErrorMsg(
          result.error.message || 'No se pudo guardar el estudiante. Intenta nuevamente.'
        );
        return;
      }

      if (onSaved && result) {
        onSaved(result);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err?.message || 'Ocurrió un error al guardar el estudiante. Intenta nuevamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  const filledSubjectsCount = form.materias.filter((m) => trimString(m.asignatura)).length;

  return (
    <RightDrawer
      isOpen={isOpen}
      onClose={onClose}
      titleId="aia-student-modal-title"
      eyebrow={isUniversity ? 'UNIVERSIDAD · AULA IA' : 'COLEGIO · AULA IA'}
      title={
        isEditing
          ? isUniversity
            ? 'Editar Estudiante Universitario'
            : 'Editar Estudiante de Colegio'
          : isUniversity
            ? 'Registrar Estudiante Universitario'
            : 'Registrar Estudiante de Colegio'
      }
      icon={isUniversity ? 'school' : 'person_add'}
      width="580px"
      busy={saving}
      sheetClassName="aia-uni-drawer-sheet"
    >
      {/* Selector de pasos limpio */}
      <div className="aia-uni-drawer-steps-wrap">
        <div className="aia-uni-step-tabs" role="tablist" aria-label="Pasos del registro de estudiante">
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            className={`aia-uni-step-tab ${step === 1 ? 'active' : ''}`}
            onClick={() => handleSwitchStep(1)}
          >
            <span className="aia-uni-step-num aia-tabular">1</span>
            <span>{isUniversity ? 'Datos y Facultad' : 'Datos y Colegio'}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            className={`aia-uni-step-tab ${step === 2 ? 'active' : ''}`}
            onClick={() => handleSwitchStep(2)}
          >
            <span className="aia-uni-step-num aia-tabular">2</span>
            <span>
              {isUniversity
                ? `Cursos del Programa (${filledSubjectsCount})`
                : 'Perfil de Aprendizaje'}
            </span>
          </button>
        </div>
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="student-drawer-form aia-uni-drawer-form">
        <div className="student-drawer-body aia-uni-drawer-body">
          {step === 1 ? (
            <div className="aia-uni-form-body">
              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Identificación del estudiante</span>
                <div className="aia-uni-grid-2">
                  <div className="aia-uni-field">
                    <label htmlFor="aula-nombres">
                      Nombres <span className="required">*</span>
                    </label>
                    <input
                      id="aula-nombres"
                      type="text"
                      className="aia-uni-input"
                      placeholder={isUniversity ? 'Ej. Laura Sofía' : 'Ej. Mateo Andrés'}
                      value={form.nombres}
                      onChange={(e) => updateField('nombres', e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="aula-apellidos">
                      Apellidos <span className="required">*</span>
                    </label>
                    <input
                      id="aula-apellidos"
                      type="text"
                      className="aia-uni-input"
                      placeholder={isUniversity ? 'Ej. Méndez Rojas' : 'Ej. Gómez Ruiz'}
                      value={form.apellidos}
                      onChange={(e) => updateField('apellidos', e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="aia-uni-grid-3">
                  <div className="aia-uni-field">
                    <label htmlFor="aula-doc">
                      {isUniversity ? 'Documento (CC / TI)' : 'Documento (TI / RC)'}
                    </label>
                    <input
                      id="aula-doc"
                      type="text"
                      className="aia-uni-input aia-tabular"
                      placeholder="Ej. 1065890123"
                      value={form.numeroIdentificacion}
                      onChange={(e) => updateField('numeroIdentificacion', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="aula-edad">Edad</label>
                    <input
                      id="aula-edad"
                      type="number"
                      min={isUniversity ? '15' : '4'}
                      max="90"
                      className="aia-uni-input aia-tabular"
                      placeholder={isUniversity ? 'Ej. 20' : 'Ej. 13'}
                      value={form.edad}
                      onChange={(e) => updateField('edad', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor={isUniversity ? 'aula-modalidad' : 'aula-jornada'}>
                      {isUniversity ? 'Modalidad' : 'Jornada'}
                    </label>
                    <CustomSelect
                      id={isUniversity ? 'aula-modalidad' : 'aula-jornada'}
                      value={isUniversity ? form.modalidad : form.jornada}
                      onChange={(val) =>
                        updateField(isUniversity ? 'modalidad' : 'jornada', val)
                      }
                      options={isUniversity ? UNIVERSITY_MODALITIES : SCHOOL_SHIFTS}
                    />
                  </div>
                </div>
              </div>

              {isUniversity ? (
                <UniversityCatalogFields
                  form={form}
                  onUpdateField={updateField}
                  idPrefix="aula"
                  isOpen={isOpen}
                />
              ) : (
                <div className="aia-uni-block">
                  <span className="aia-uni-block-label">Información escolar</span>
                  <div className="aia-uni-grid-3">
                    <div className="aia-uni-span-2">
                      <CatalogComboSelect
                        id="aula-institucion"
                        label="Colegio / Institución Educativa"
                        value={form.institucion}
                        onChange={(val) => {
                          if (val) setLastSelectedSchool(val);
                          updateField('institucion', val);
                        }}
                        entries={availableSchools}
                        placeholder="Seleccionar colegio o institución (opcional)..."
                        emptyOptionLabel="Sin especificar"
                        createOptionLabel="+ Agregar otra institución..."
                        createPlaceholder="Ej. I.E. San José"
                        createAriaLabel="Nueva institución educativa"
                        onCreateEntry={(raw) => {
                          const res = addUniversityCatalogEntry('colegios', raw);
                          if (res.ok) {
                            setLastSelectedSchool(res.label);
                            refreshSchoolCatalog();
                          }
                          return res;
                        }}
                        onRenameEntry={(oldLabel, nextRaw) => {
                          const res = renameUniversityCatalogEntry('colegios', oldLabel, nextRaw);
                          if (res.ok) refreshSchoolCatalog();
                          return res;
                        }}
                        onDeleteEntry={(label) => {
                          const res = removeUniversityCatalogEntry('colegios', label);
                          refreshSchoolCatalog();
                          return res;
                        }}
                        isOpen={isOpen}
                      />
                    </div>
                    <div className="aia-uni-field">
                      <label htmlFor="aula-grado">
                        Grado <span className="required">*</span>
                      </label>
                      <CustomSelect
                        id="aula-grado"
                        value={form.grado}
                        onChange={(val) => updateField('grado', val)}
                        options={SCHOOL_GRADES}
                        placeholder="Seleccionar grado..."
                      />
                    </div>
                  </div>
                </div>
              )}

              <StudentConditionBlock
                conditionValue={form.condicionEstudiante}
                infoValue={form.informacionEstudiante}
                onConditionChange={(val) => updateField('condicionEstudiante', val)}
                onInfoChange={(val) => updateField('informacionEstudiante', val)}
                idPrefix="aula"
                isOpen={isOpen}
              />
            </div>
          ) : !isUniversity ? (
            <div className="aia-uni-form-body">
              <div className="aia-school-dua-info">
                <span className="material-symbols-outlined aia-school-dua-info-icon" aria-hidden="true">
                  psychology_alt
                </span>
                <div>
                  <strong>Perfil propio del estudiante (DUA)</strong>
                  <p>
                    Las asignaturas y ajustes por materia de{' '}
                    <strong>{trimString(form.nombres) || 'este estudiante'}</strong> se tomarán del
                    PIAR que le asignen sus docentes. Aquí puedes complementar su estilo de
                    aprendizaje, fortalezas y acuerdos de acompañamiento (opcional).
                  </p>
                </div>
              </div>

              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Perfil de aprendizaje y apoyos DUA</span>
                <div className="aia-uni-grid-2">
                  <div className="aia-uni-field">
                    <label htmlFor="aula-estilo">Estilo de aprendizaje</label>
                    <input
                      id="aula-estilo"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Visual, apoyos gráficos, instrucciones paso a paso"
                      value={form.estiloAprendizaje}
                      onChange={(e) => updateField('estiloAprendizaje', e.target.value)}
                    />
                  </div>
                  <div className="aia-uni-field">
                    <label htmlFor="aula-fortalezas">Fortalezas e intereses</label>
                    <input
                      id="aula-fortalezas"
                      type="text"
                      className="aia-uni-input"
                      placeholder="Ej. Dibujo, memoria visual, trabajo colaborativo"
                      value={form.fortalezas}
                      onChange={(e) => updateField('fortalezas', e.target.value)}
                    />
                  </div>
                </div>

                <div className="aia-uni-field">
                  <label htmlFor="aula-acuerdos">Apoyos y acuerdos de acompañamiento</label>
                  <textarea
                    id="aula-acuerdos"
                    rows={3}
                    className="aia-uni-textarea"
                    placeholder="Ej. Tiempo adicional en evaluaciones, guías visuales, pausas activas, lectura en voz alta..."
                    value={form.acuerdosAcompanamiento}
                    onChange={(e) => updateField('acuerdosAcompanamiento', e.target.value)}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="aia-uni-form-body">
              <div className="aia-uni-subjects-intro">
                <p>
                  Registra los cursos o materias de{' '}
                  <strong>{trimString(form.programaAcademico) || 'este programa'}</strong> que
                  cursará <strong>{trimString(form.nombres) || 'el estudiante'}</strong> en el Aula
                  Educativa IA.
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
                            {isUniversity ? `Curso #${idx + 1}` : `Asignatura #${idx + 1}`}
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
                            title={isUniversity ? 'Quitar curso' : 'Quitar asignatura'}
                            aria-label={
                              isUniversity
                                ? `Quitar curso ${idx + 1}`
                                : `Quitar asignatura ${idx + 1}`
                            }
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                              delete
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="aia-uni-grid-2">
                        <div className="aia-uni-field">
                          <label htmlFor={`aula-mat-name-${idx}`}>
                            {isUniversity ? (
                              <>
                                Curso o materia del programa <span className="required">*</span>
                              </>
                            ) : (
                              'Área o asignatura (opcional)'
                            )}
                          </label>
                          {isManualMode ? (
                            <>
                              <input
                                id={`aula-mat-name-${idx}`}
                                type="text"
                                className="aia-uni-input"
                                placeholder={
                                  isUniversity
                                    ? 'Ej. Estructuras de Datos, Cálculo Integral...'
                                    : 'Ej. Matemáticas, Lengua Castellana, Ciencias...'
                                }
                                value={mat.asignatura}
                                onChange={(e) => updateSubject(idx, 'asignatura', e.target.value)}
                                required={isUniversity}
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
                              id={`aula-mat-name-${idx}`}
                              value={dropdownValue}
                              onChange={(val) => handleSelectCourseFromDropdown(idx, mat, val)}
                              options={courseOptions}
                              placeholder={`Seleccionar curso de ${periodLabel}...`}
                            />
                          )}
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor={`aula-mat-goal-${idx}`}>
                            Tema o resultado de aprendizaje
                          </label>
                          <input
                            id={`aula-mat-goal-${idx}`}
                            type="text"
                            className="aia-uni-input"
                            placeholder={
                              isUniversity
                                ? 'Ej. Implementar árboles binarios en casos prácticos'
                                : 'Ej. Resolver problemas de fracciones paso a paso'
                            }
                            value={mat.objetivos}
                            onChange={(e) => updateSubject(idx, 'objetivos', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="aia-uni-grid-2">
                        <div className="aia-uni-field">
                          <label htmlFor={`aula-mat-barriers-${idx}`}>
                            Dificultad puntual en este curso (opcional)
                          </label>
                          <input
                            id={`aula-mat-barriers-${idx}`}
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Abstracción compleja sin ejemplos visuales"
                            value={mat.barreras}
                            onChange={(e) => updateSubject(idx, 'barreras', e.target.value)}
                          />
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor={`aula-mat-adjust-${idx}`}>
                            Apoyo DUA en este curso (opcional)
                          </label>
                          <input
                            id={`aula-mat-adjust-${idx}`}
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
                          <label htmlFor="aula-estilo">Estilo de aprendizaje</label>
                          <input
                            id="aula-estilo"
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Visual, mapas conceptuales, instrucciones paso a paso"
                            value={form.estiloAprendizaje}
                            onChange={(e) => updateField('estiloAprendizaje', e.target.value)}
                          />
                        </div>
                        <div className="aia-uni-field">
                          <label htmlFor="aula-fortalezas">Fortalezas e intereses</label>
                          <input
                            id="aula-fortalezas"
                            type="text"
                            className="aia-uni-input"
                            placeholder="Ej. Razonamiento lógico, memoria visual, participación en talleres"
                            value={form.fortalezas}
                            onChange={(e) => updateField('fortalezas', e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="aia-uni-field">
                        <label htmlFor="aula-acuerdos">Acuerdos de acompañamiento docente</label>
                        <textarea
                          id="aula-acuerdos"
                          rows={2}
                          className="aia-uni-textarea"
                          placeholder="Ej. Tiempo adicional en evaluaciones, guías visuales, rúbricas claras, retroalimentación por hitos..."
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

        </div>

        {errorMsg && (
          <div className="aia-access-feedback error aia-drawer-sticky-error" role="alert">
            {errorMsg}
          </div>
        )}

        <div className="student-drawer-footer aia-uni-drawer-footer">
          {step === 1 ? (
            <button
              type="button"
              className="aia-btn-primary student-drawer-submit-btn"
              onClick={() => handleSwitchStep(2)}
            >
              <span>{isUniversity ? 'Siguiente: Cursos' : 'Siguiente: Perfil DUA'}</span>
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
                      ? 'Guardar cambios'
                      : 'Registrar estudiante'}
                </span>
              </button>
            </>
          )}
        </div>
      </form>
    </RightDrawer>
  );
}
