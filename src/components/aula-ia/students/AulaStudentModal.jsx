import { useState, useEffect, useRef } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import RightDrawer from '../../ui/RightDrawer';
import {
  STUDENT_AREAS,
  SCHOOL_GRADES,
  SCHOOL_SHIFTS,
  UNIVERSITY_MODALITIES,
  UNIVERSITY_SEMESTERS,
  createInitialStudentFormState,
  extractStudentFormState,
  createEmptySubject,
  getStudentArea,
  findDuplicateStudent,
  normalizeStudentNameForCompare,
  normalizeStudentDocumentForCompare
} from '../../../lib/studentUtils';
import { prefersReducedMotion, runViewTransition } from '../../../lib/motionCraft';

function trimString(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function buildTrimmedFormState(area, form) {
  const trimmedMaterias = (Array.isArray(form.materias) ? form.materias : [])
    .map((m, idx) => ({
      id: trimString(m?.id) || `mat-${idx + 1}`,
      asignatura: trimString(m?.asignatura),
      objetivos: trimString(m?.objetivos),
      barreras: trimString(m?.barreras),
      ajustes: trimString(m?.ajustes),
      evaluacion: trimString(m?.evaluacion)
    }))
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
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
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
    pendingFocusSubjectIdRef.current = null;

    if (editingStudent) {
      const extracted = extractStudentFormState(editingStudent);
      setForm(extracted);
    } else {
      setForm(createInitialStudentFormState(nextArea));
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
    const nameInput = cardEl.querySelector('input[id^="aula-mat-name-"]');
    const timer = window.setTimeout(() => {
      if (nameInput && typeof nameInput.focus === 'function') {
        nameInput.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 20 : 220);

    return () => window.clearTimeout(timer);
  }, [form.materias.length]);

  const isUniversity = area === STUDENT_AREAS.UNIVERSITY;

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

  const validateStep1 = () => {
    if (!trimString(form.nombres) || !trimString(form.apellidos)) {
      setErrorMsg('Ingresa los nombres y apellidos del estudiante.');
      return false;
    }
    if (isUniversity) {
      if (!trimString(form.programaAcademico)) {
        setErrorMsg('Indica el programa académico o carrera universitaria.');
        return false;
      }
      if (!trimString(form.semestre)) {
        setErrorMsg('Selecciona el semestre actual del estudiante.');
        return false;
      }
    } else if (!trimString(form.grado)) {
      setErrorMsg('Selecciona el grado escolar del estudiante.');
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

      <form onSubmit={handleSubmit} className="student-drawer-form aia-uni-drawer-form">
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
                <div className="aia-uni-block">
                  <span className="aia-uni-block-label">Facultad y programa académico</span>
                  <div className="aia-uni-grid-2">
                    <div className="aia-uni-field">
                      <label htmlFor="aula-facultad">Facultad universitaria</label>
                      <input
                        id="aula-facultad"
                        type="text"
                        className="aia-uni-input"
                        placeholder="Ej. Facultad de Ingenierías y Tecnologías"
                        value={form.facultad}
                        onChange={(e) => updateField('facultad', e.target.value)}
                      />
                    </div>
                    <div className="aia-uni-field">
                      <label htmlFor="aula-universidad">Universidad / Institución</label>
                      <input
                        id="aula-universidad"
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
                      <label htmlFor="aula-programa">
                        Programa académico / Carrera <span className="required">*</span>
                      </label>
                      <input
                        id="aula-programa"
                        type="text"
                        className="aia-uni-input"
                        placeholder="Ej. Ingeniería de Sistemas, Psicología, Derecho..."
                        value={form.programaAcademico}
                        onChange={(e) => updateField('programaAcademico', e.target.value)}
                        required
                      />
                    </div>
                    <div className="aia-uni-field">
                      <label htmlFor="aula-semestre">
                        Semestre <span className="required">*</span>
                      </label>
                      <CustomSelect
                        id="aula-semestre"
                        value={form.semestre}
                        onChange={(val) => updateField('semestre', val)}
                        options={UNIVERSITY_SEMESTERS}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="aia-uni-block">
                  <span className="aia-uni-block-label">Información escolar</span>
                  <div className="aia-uni-grid-3">
                    <div className="aia-uni-field aia-uni-span-2">
                      <label htmlFor="aula-institucion">Colegio / Institución Educativa</label>
                      <input
                        id="aula-institucion"
                        type="text"
                        className="aia-uni-input"
                        placeholder="Ej. I.E. San José, Colegio Nacional..."
                        value={form.institucion}
                        onChange={(e) => updateField('institucion', e.target.value)}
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
                    PIAR que le asignen sus docentes. Aquí registras sus características cognitivas,
                    discapacidad o apoyos permanentes (opcional).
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
                  <label htmlFor="aula-necesidades">
                    Condición, discapacidad o barreras de aprendizaje
                  </label>
                  <textarea
                    id="aula-necesidades"
                    rows={3}
                    className="aia-uni-textarea"
                    placeholder="Ej. TDAH, dislexia, discapacidad auditiva, dificultad en lecturas extensas o sobrecarga sensorial..."
                    value={form.necesidadesApoyo}
                    onChange={(e) => updateField('necesidadesApoyo', e.target.value)}
                  />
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
                {form.materias.map((mat, idx) => (
                  <div
                    key={mat.id}
                    ref={(el) => {
                      if (el) subjectCardRefs.current[mat.id] = el;
                      else delete subjectCardRefs.current[mat.id];
                    }}
                    className="aia-uni-subject-card"
                  >
                    <div className="aia-uni-subject-head">
                      <span className="aia-uni-subject-index aia-tabular">
                        {isUniversity ? `Curso #${idx + 1}` : `Asignatura #${idx + 1}`}
                      </span>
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
                          Dificultad observada (opcional)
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
                          Apoyo DUA sugerido (opcional)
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
                ))}
              </div>

              {/* Bloque unificado para Perfil de Aprendizaje y Apoyos DUA (mismo formato que Colegio) */}
              <div className="aia-school-dua-info">
                <span className="material-symbols-outlined aia-school-dua-info-icon" aria-hidden="true">
                  psychology_alt
                </span>
                <div>
                  <strong>Perfil propio del estudiante (DUA)</strong>
                  <p>
                    Registra las características cognitivas, discapacidad o apoyos permanentes de{' '}
                    <strong>{trimString(form.nombres) || 'este estudiante'}</strong> que aplican de
                    forma transversal a todos sus cursos (opcional).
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
                  <label htmlFor="aula-necesidades">
                    Condición, discapacidad o barreras de aprendizaje
                  </label>
                  <textarea
                    id="aula-necesidades"
                    rows={3}
                    className="aia-uni-textarea"
                    placeholder="Ej. TDAH, dislexia, discapacidad auditiva, dificultad en lecturas extensas o sobrecarga sensorial..."
                    value={form.necesidadesApoyo}
                    onChange={(e) => updateField('necesidadesApoyo', e.target.value)}
                  />
                </div>

                <div className="aia-uni-field">
                  <label htmlFor="aula-acuerdos">Apoyos y acuerdos de acompañamiento</label>
                  <textarea
                    id="aula-acuerdos"
                    rows={3}
                    className="aia-uni-textarea"
                    placeholder="Ej. Tiempo adicional en evaluaciones, guías visuales, rúbricas claras, retroalimentación por hitos..."
                    value={form.acuerdosAcompanamiento}
                    onChange={(e) => updateField('acuerdosAcompanamiento', e.target.value)}
                  />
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
