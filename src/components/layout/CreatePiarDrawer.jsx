import { useEffect, useMemo, useRef, useState } from 'react';
import { usePiar } from '../../context/PiarContext';
import RightDrawer from '../ui/RightDrawer';
import {
  STUDENT_AREAS,
  getStudentArea,
  buildDefaultPeriodLabel
} from '../../lib/studentUtils';

function getStudentAcademicSummary(student, area) {
  if (!student) return '';
  const profile = student.profile_data || {};
  if (area === STUDENT_AREAS.UNIVERSITY) {
    if (student.academic_label) return student.academic_label;
    const parts = [profile.semestre, profile.programaAcademico].filter(Boolean);
    return parts.join(' · ') || 'Educación Superior';
  }
  if (student.academic_label) return student.academic_label;
  if (profile.grado) {
    return /^grado\b|^transici[oó]n$/i.test(profile.grado)
      ? profile.grado
      : `Grado ${profile.grado}`;
  }
  return 'Sin grado asignado';
}

function getTodayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function CreatePiarDrawer({
  isOpen,
  onClose,
  initialArea = STUDENT_AREAS.SCHOOL,
  onCreated
}) {
  const {
    students,
    createPiarForStudent,
    setActiveStudentId,
    getPiarsForStudent
  } = usePiar();

  const resolvedInitialArea =
    initialArea === STUDENT_AREAS.UNIVERSITY
      ? STUDENT_AREAS.UNIVERSITY
      : STUDENT_AREAS.SCHOOL;

  const [area, setArea] = useState(resolvedInitialArea);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [periodLabel, setPeriodLabel] = useState('');
  const [creationDate, setCreationDate] = useState(() => getTodayIsoDate());
  const [creationMode, setCreationMode] = useState('fresh'); // 'fresh' | 'clone'
  const [archivePrevious, setArchivePrevious] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextArea =
      initialArea === STUDENT_AREAS.UNIVERSITY
        ? STUDENT_AREAS.UNIVERSITY
        : STUDENT_AREAS.SCHOOL;
    setArea(nextArea);
    setSearchQuery('');
    setSelectedStudentId(null);
    setPeriodLabel('');
    setCreationDate(getTodayIsoDate());
    setCreationMode('fresh');
    setArchivePrevious(true);
    setSubmitting(false);
    setErrorMsg('');
  }, [isOpen, initialArea]);

  const areaStudents = useMemo(
    () => (Array.isArray(students) ? students.filter((s) => getStudentArea(s) === area) : []),
    [students, area]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return areaStudents;
    return areaStudents.filter((s) => {
      const profile = s.profile_data || {};
      const name = String(s.full_name || '').toLowerCase();
      const doc = String(s.document_number || profile.numeroIdentificacion || '').toLowerCase();
      const academic = String(s.academic_label || '').toLowerCase();
      const grado = String(profile.grado || '').toLowerCase();
      const programa = String(profile.programaAcademico || '').toLowerCase();
      const semestre = String(profile.semestre || '').toLowerCase();
      return (
        name.includes(q) ||
        doc.includes(q) ||
        academic.includes(q) ||
        grado.includes(q) ||
        programa.includes(q) ||
        semestre.includes(q)
      );
    });
  }, [areaStudents, searchQuery]);

  const selectedStudent = useMemo(
    () => areaStudents.find((s) => s.id === selectedStudentId) || null,
    [areaStudents, selectedStudentId]
  );

  const priorPiars = useMemo(
    () => (selectedStudent ? getPiarsForStudent(selectedStudent.id) : []),
    [selectedStudent, getPiarsForStudent]
  );

  const latestPriorPiar = priorPiars.length > 0 ? priorPiars[0] : null;
  const hasPriorPiars = priorPiars.length > 0;
  const isUniversity = area === STUDENT_AREAS.UNIVERSITY;

  const handleSelectStudent = (student) => {
    if (!student) return;
    setSelectedStudentId(student.id);
    setPeriodLabel(buildDefaultPeriodLabel(student));
    setCreationDate(getTodayIsoDate());
    setCreationMode('fresh');
    setArchivePrevious(true);
    setErrorMsg('');
  };

  const handleClearSelectedStudent = () => {
    setSelectedStudentId(null);
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedStudent) {
      setErrorMsg('Selecciona un estudiante registrado para crear su PIAR.');
      return;
    }

    const trimmedPeriod = periodLabel.trim() || buildDefaultPeriodLabel(selectedStudent);
    const shouldClone = hasPriorPiars && creationMode === 'clone' && Boolean(latestPriorPiar?.id);
    const shouldArchive = hasPriorPiars ? Boolean(archivePrevious) : false;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const created = await createPiarForStudent({
        studentId: selectedStudent.id,
        periodLabel: trimmedPeriod,
        cloneFromPiarId: shouldClone ? latestPriorPiar.id : null,
        archivePrevious: shouldArchive
      });

      if (!created || created.error) {
        setErrorMsg(
          created?.error?.message || 'No se pudo crear el expediente PIAR. Intenta nuevamente.'
        );
        return;
      }

      setActiveStudentId(created.id);
      onClose?.();
      onCreated?.(created);
    } catch (err) {
      setErrorMsg(err?.message || 'Ocurrió un error al crear el expediente PIAR.');
    } finally {
      setSubmitting(false);
    }
  };

  const latestPeriodDisplay =
    latestPriorPiar?.period_label ||
    latestPriorPiar?.grado ||
    'Periodo anterior';

  return (
      <RightDrawer
        isOpen={isOpen}
        onClose={onClose}
        titleId="create-piar-drawer-title"
        eyebrow={isUniversity ? 'PIAR UNIVERSITARIO' : 'PIAR COLEGIO'}
        title={isUniversity ? 'Nuevo PIAR Universitario' : 'Nuevo PIAR de Colegio'}
        icon={isUniversity ? 'school' : 'note_add'}
        width="540px"
        busy={submitting}
        sheetClassName="aia-uni-drawer-sheet"
        onAfterOpen={() => searchInputRef.current?.focus()}
      >
        <form className="student-drawer-form aia-uni-drawer-form" onSubmit={handleSubmit}>
          <div
            className={`student-drawer-body aia-uni-drawer-body create-piar-body ${
              selectedStudent ? 'has-selection' : ''
            }`}
          >
            {/* Paso 1: Seleccionar Estudiante Registrado */}
            <section
              className={`create-piar-section ${selectedStudent ? '' : 'create-piar-section--list'}`}
              aria-label="Seleccionar Estudiante Registrado"
            >
              <div className="create-piar-step-header create-piar-step-header--between">
                <div className="create-piar-step-header-left">
                  <span className="create-piar-step-badge aia-tabular">1</span>
                  <span className="create-piar-step-title">
                    {selectedStudent
                      ? 'Estudiante seleccionado'
                      : isUniversity
                        ? 'Seleccionar Estudiante Universitario'
                        : 'Seleccionar Estudiante de Colegio'}
                  </span>
                </div>
                {selectedStudent && (
                  <button
                    type="button"
                    className="aia-btn-secondary aia-btn-sm"
                    onClick={handleClearSelectedStudent}
                    disabled={submitting}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                      swap_horiz
                    </span>
                    <span>Cambiar</span>
                  </button>
                )}
              </div>

              {selectedStudent ? (
                <div className="create-piar-selected-card">
                  <div className="create-piar-student-option-main">
                    <div className="create-piar-student-option-top">
                      <strong className="create-piar-student-name">
                        {selectedStudent.full_name}
                      </strong>
                      <span
                        className={`aia-piar-count-badge aia-tabular ${
                          priorPiars.length > 0 ? 'has-piar' : 'no-piar'
                        }`}
                      >
                        {priorPiars.length === 0
                          ? 'Sin PIAR'
                          : priorPiars.length === 1
                            ? '1 PIAR previo'
                            : `${priorPiars.length} PIAR previos`}
                      </span>
                    </div>
                    <div className="create-piar-student-option-meta">
                      <span>{getStudentAcademicSummary(selectedStudent, area)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="aia-tabular">
                        Doc:{' '}
                        {selectedStudent.document_number ||
                          selectedStudent.profile_data?.numeroIdentificacion ||
                          'Sin documento'}
                      </span>
                    </div>
                  </div>
                  <span
                    className="material-symbols-outlined create-piar-student-check is-visible"
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                </div>
              ) : (
                <>
                  <div className="dashboard-search-box create-piar-search">
                    <span className="material-symbols-outlined dashboard-search-icon">search</span>
                    <input
                      ref={searchInputRef}
                      type="text"
                      className="dashboard-search-input"
                      placeholder={
                        isUniversity
                          ? 'Buscar por nombre, documento, programa o semestre...'
                          : 'Buscar por nombre, documento o grado...'
                      }
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      disabled={submitting}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        className="dashboard-search-clear"
                        onClick={() => setSearchQuery('')}
                        title="Limpiar búsqueda"
                        aria-label="Limpiar búsqueda"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                          close
                        </span>
                      </button>
                    )}
                  </div>

                  <div
                    className="create-piar-student-list"
                    role="group"
                    aria-label="Estudiantes disponibles"
                  >
                    {filteredStudents.length === 0 ? (
                      <div className="create-piar-empty-list">
                        <span className="material-symbols-outlined" aria-hidden="true">
                          {areaStudents.length === 0 ? 'group_add' : 'search_off'}
                        </span>
                        <p>
                          {areaStudents.length === 0
                            ? `No hay estudiantes registrados en ${isUniversity ? 'Universidad' : 'Colegio'}. Regístralos primero desde Aula Adaptativa IA → Estudiantes.`
                            : 'No se encontraron estudiantes con ese criterio.'}
                        </p>
                      </div>
                    ) : (
                      filteredStudents.map((student) => {
                        const studentPiarsCount = getPiarsForStudent(student.id).length;
                        const doc =
                          student.document_number ||
                          student.profile_data?.numeroIdentificacion ||
                          'Sin documento';
                        const academic = getStudentAcademicSummary(student, area);

                        return (
                          <button
                            key={student.id}
                            type="button"
                            className="create-piar-student-option"
                            onClick={() => handleSelectStudent(student)}
                            aria-pressed={false}
                            disabled={submitting}
                          >
                            <div className="create-piar-student-option-main">
                              <div className="create-piar-student-option-top">
                                <strong className="create-piar-student-name">
                                  {student.full_name}
                                </strong>
                                <span
                                  className={`aia-piar-count-badge aia-tabular ${
                                    studentPiarsCount > 0 ? 'has-piar' : 'no-piar'
                                  }`}
                                >
                                  {studentPiarsCount === 0
                                    ? 'Sin PIAR'
                                    : studentPiarsCount === 1
                                      ? '1 PIAR previo'
                                      : `${studentPiarsCount} PIAR previos`}
                                </span>
                              </div>
                              <div className="create-piar-student-option-meta">
                                <span>{academic}</span>
                                <span aria-hidden="true">·</span>
                                <span className="aia-tabular">Doc: {doc}</span>
                              </div>
                            </div>
                            <span
                              className="material-symbols-outlined create-piar-student-chevron"
                              aria-hidden="true"
                            >
                              chevron_right
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </section>

            {/* Paso 2: Configurar Periodo e Historial */}
            {selectedStudent && (
              <section
                className="create-piar-section create-piar-config-card"
                aria-label="Configurar Periodo e Historial"
              >
                <div className="create-piar-step-header">
                  <span className="create-piar-step-badge aia-tabular">2</span>
                  <span className="create-piar-step-title">Configurar Periodo e Historial</span>
                </div>

                <div className="create-piar-period-grid">
                  <div className="student-drawer-field">
                    <label htmlFor="create-piar-period">
                      Periodo / Vigencia <span className="required">*</span>
                    </label>
                    <input
                      id="create-piar-period"
                      type="text"
                      className="form-control"
                      placeholder={
                        isUniversity ? 'Ej. 2026-2 · 6° Semestre' : 'Ej. 2026 · Grado 10°'
                      }
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                      required
                      disabled={submitting}
                    />
                  </div>

                  <div className="student-drawer-field">
                    <label htmlFor="create-piar-date">Fecha de apertura</label>
                    <input
                      id="create-piar-date"
                      type="date"
                      className="form-control aia-tabular"
                      value={creationDate}
                      onChange={(e) => setCreationDate(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>

                {hasPriorPiars && (
                  <div className="create-piar-history-options">
                    <fieldset className="create-piar-radio-group">
                      <legend className="create-piar-radio-legend">
                        Este estudiante ya cuenta con{' '}
                        <strong className="aia-tabular">{priorPiars.length}</strong>{' '}
                        {priorPiars.length === 1 ? 'PIAR registrado' : 'PIAR registrados'}:
                      </legend>

                      <label
                        className={`create-piar-radio-card ${creationMode === 'fresh' ? 'is-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="create-piar-mode"
                          value="fresh"
                          checked={creationMode === 'fresh'}
                          onChange={() => setCreationMode('fresh')}
                          disabled={submitting}
                        />
                        <div className="create-piar-radio-text">
                          <strong>Iniciar con datos base del estudiante</strong>
                          <span>Crea un expediente limpio precargado con su perfil actual.</span>
                        </div>
                      </label>

                      <label
                        className={`create-piar-radio-card ${creationMode === 'clone' ? 'is-selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name="create-piar-mode"
                          value="clone"
                          checked={creationMode === 'clone'}
                          onChange={() => setCreationMode('clone')}
                          disabled={submitting}
                        />
                        <div className="create-piar-radio-text">
                          <strong>Clonar desde el último PIAR ({latestPeriodDisplay})</strong>
                          <span>Copia Anexos 1, 2 y 3 del periodo anterior para actualizarlos.</span>
                        </div>
                      </label>
                    </fieldset>

                    <label className="create-piar-archive-check">
                      <input
                        type="checkbox"
                        checked={archivePrevious}
                        onChange={(e) => setArchivePrevious(e.target.checked)}
                        disabled={submitting}
                      />
                      <span>Marcar el PIAR anterior como Histórico (Archivado)</span>
                    </label>
                  </div>
                )}
              </section>
            )}

            {errorMsg && <div className="aia-access-feedback error">{errorMsg}</div>}
          </div>

          <div className="student-drawer-footer aia-uni-drawer-footer">
            <button
              type="button"
              className="aia-btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                close
              </span>
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              id="btn-create-piar-submit"
              className="aia-btn-success"
              disabled={submitting}
              aria-busy={submitting}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                {submitting ? 'hourglass_top' : 'check'}
              </span>
              <span>{submitting ? 'Creando PIAR...' : 'Crear PIAR'}</span>
            </button>
          </div>
        </form>
      </RightDrawer>
  );
}
