import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import CustomSelect from '../../ui/CustomSelect';
import {
  UNIVERSITY_MODALITIES,
  UNIVERSITY_SEMESTERS,
  buildUniversityRecordPayload,
  createEmptyUniversitySubject,
  createInitialUniversityFormState,
  extractUniversityFormState
} from '../../../lib/universityStudentUtils';
import { animateModalIn, prefersReducedMotion, runViewTransition } from '../../../lib/motionCraft';

export default function UniversityStudentModal({
  isOpen,
  onClose,
  editingStudent = null,
  initialStep = 1,
  onSave
}) {
  const isEditing = Boolean(editingStudent?.id);
  const [step, setStep] = useState(initialStep);
  const [form, setForm] = useState(() => createInitialUniversityFormState());
  const [showDuaDetails, setShowDuaDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const modalRef = useRef(null);
  const subjectCardRefs = useRef({});
  const pendingFocusSubjectIdRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !modalRef.current) return undefined;
    return animateModalIn(modalRef.current);
  }, [isOpen]);

  // Inicializa el formulario solo al abrir o cambiar de estudiante/paso (nunca al cambiar `saving`)
  useEffect(() => {
    if (!isOpen) return;
    setStep(initialStep === 2 ? 2 : 1);
    setErrorMsg('');
    setSaving(false);
    pendingFocusSubjectIdRef.current = null;
    if (editingStudent) {
      const extracted = extractUniversityFormState(editingStudent);
      setForm(extracted);
      setShowDuaDetails(
        Boolean(
          extracted.estiloAprendizaje ||
            extracted.fortalezas ||
            extracted.necesidadesApoyo ||
            extracted.acuerdosAcompanamiento
        )
      );
    } else {
      setForm(createInitialUniversityFormState());
      setShowDuaDetails(false);
    }
  }, [isOpen, editingStudent, initialStep]);

  // Atajo Escape separado para no resetear el formulario durante el guardado
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onClose]);

  // Scroll suave y foco automático al agregar un curso nuevo en el Paso 2
  useEffect(() => {
    const targetId = pendingFocusSubjectIdRef.current;
    if (!targetId) return undefined;
    const cardEl = subjectCardRefs.current[targetId];
    if (!cardEl) return undefined;

    pendingFocusSubjectIdRef.current = null;
    cardEl.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'nearest'
    });
    const nameInput = cardEl.querySelector('input[id^="uni-mat-name-"]');
    const timer = window.setTimeout(() => {
      if (nameInput && typeof nameInput.focus === 'function') {
        nameInput.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 20 : 220);

    return () => window.clearTimeout(timer);
  }, [form.materias.length]);

  if (!isOpen) return null;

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

  return createPortal(
    <div
      className="aia-confirm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aia-uni-modal-title"
      onClick={() => !saving && onClose()}
    >
      <div
        ref={modalRef}
        className="aia-confirm-modal aia-uni-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aia-access-modal-head">
          <div className="aia-access-modal-title-wrap">
            <div className="aia-access-modal-icon aia-uni-modal-icon">
              <span className="material-symbols-outlined">school</span>
            </div>
            <div>
              <h3 id="aia-uni-modal-title">
                {isEditing ? 'Editar Estudiante Universitario' : 'Agendar Estudiante Universitario'}
              </h3>
              <p className="aia-access-modal-sub">
                <span>Registro académico de educación superior para Aula Educativa IA</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            className="aia-welcome-collapse-btn"
            onClick={() => !saving && onClose()}
            aria-label="Cerrar ventana"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              close
            </span>
          </button>
        </div>

        {/* Selector de pasos limpio */}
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

        <form onSubmit={handleSubmit} className="aia-uni-form">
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
                        Curso #{idx + 1}
                      </span>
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
                        <input
                          id={`uni-mat-name-${idx}`}
                          type="text"
                          className="aia-uni-input"
                          placeholder="Ej. Estructuras de Datos, Cálculo Integral..."
                          value={mat.asignatura}
                          onChange={(e) => updateSubject(idx, 'asignatura', e.target.value)}
                          required
                        />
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
                        <label htmlFor={`uni-mat-barriers-${idx}`}>Dificultad observada (opcional)</label>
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
                        <label htmlFor={`uni-mat-adjust-${idx}`}>Apoyo DUA sugerido (opcional)</label>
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
                ))}
              </div>

              {/* Bloque opcional contraíble para Perfil de Aprendizaje DUA */}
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
                    <span>Perfil de aprendizaje y apoyos DUA (opcional)</span>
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
                        <label htmlFor="uni-fortalezas">Fortalezas académicas</label>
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

                    <div className="aia-uni-grid-2">
                      <div className="aia-uni-field">
                        <label htmlFor="uni-necesidades">Necesidades de apoyo o barreras</label>
                        <textarea
                          id="uni-necesidades"
                          rows={2}
                          className="aia-uni-textarea"
                          placeholder="Ej. Sobrecarga en lecturas densas o parciales extensos sin guía visual."
                          value={form.necesidadesApoyo}
                          onChange={(e) => updateField('necesidadesApoyo', e.target.value)}
                        />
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
            </div>
          )}

          {errorMsg && <div className="aia-access-feedback error">{errorMsg}</div>}

          <div className="aia-uni-modal-footer">
            {step === 1 ? (
              <>
                <button
                  type="button"
                  className="aia-btn-secondary"
                  onClick={() => !saving && onClose()}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="aia-btn-primary"
                  onClick={() => handleSwitchStep(2)}
                >
                  <span>Siguiente: Cursos del programa</span>
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    arrow_forward
                  </span>
                </button>
              </>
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
                  <span>Volver a facultad</span>
                </button>
                <button
                  type="submit"
                  className="aia-btn-success"
                  disabled={saving}
                  aria-busy={saving}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    {saving ? 'hourglass_top' : 'check_circle'}
                  </span>
                  <span>
                    {saving
                      ? 'Guardando...'
                      : isEditing
                        ? 'Guardar cambios'
                        : 'Agendar en Aula Educativa'}
                  </span>
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
