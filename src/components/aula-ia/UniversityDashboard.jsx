import { useState, useMemo, useRef, useEffect } from 'react';
import { animateStaggerIn } from '../../lib/motionCraft';

function getInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function UniversityDashboard({
  students = [],
  activeStudentId = null,
  packagesByStudent = {},
  onOpenCreate,
  onOpenEdit,
  onRequestDelete,
  onSelectForStudio
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [programFilter, setProgramFilter] = useState('all');
  const listRef = useRef(null);

  const uniquePrograms = useMemo(() => {
    const set = new Set();
    students.forEach((s) => {
      const prog = s?.data?.universityProfile?.programaAcademico?.trim();
      if (prog) set.add(prog);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [students]);

  const totalSubjects = useMemo(
    () =>
      students.reduce((acc, s) => {
        const list = s?.data?.universityProfile?.materias;
        return acc + (Array.isArray(list) ? list.filter((m) => m?.asignatura?.trim()).length : 0);
      }, 0),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const up = s?.data?.universityProfile || {};
      const prog = up.programaAcademico?.trim() || '';
      if (programFilter !== 'all' && prog !== programFilter) return false;
      if (!q) return true;
      const searchable = [
        s.nombre,
        up.numeroIdentificacion,
        up.facultad,
        prog,
        up.semestre,
        up.universidad,
        up.modalidad,
        ...(Array.isArray(up.materias) ? up.materias.map((m) => m?.asignatura || '') : [])
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [students, searchQuery, programFilter]);

  useEffect(() => {
    if (!listRef.current || filteredStudents.length === 0) return undefined;
    return animateStaggerIn(listRef.current, '.aia-uni-dash-row', {
      y: 8,
      duration: 0.3,
      stagger: 0.04
    });
  }, [filteredStudents.length, programFilter]);

  return (
    <div className="aia-suite-container aia-uni-dash">
      {/* KPIs compactos */}
      <div className="aia-uni-kpi-grid">
        <div className="aia-bento-card aia-uni-kpi-card">
          <div className="aia-uni-kpi-icon is-primary">
            <span className="material-symbols-outlined">school</span>
          </div>
          <div className="aia-uni-kpi-info">
            <span className="aia-uni-kpi-label">Universitarios</span>
            <strong className="aia-uni-kpi-value aia-tabular">{students.length}</strong>
          </div>
        </div>

        <div className="aia-bento-card aia-uni-kpi-card">
          <div className="aia-uni-kpi-icon is-indigo">
            <span className="material-symbols-outlined">menu_book</span>
          </div>
          <div className="aia-uni-kpi-info">
            <span className="aia-uni-kpi-label">Programas Académicos</span>
            <strong className="aia-uni-kpi-value aia-tabular">{uniquePrograms.length}</strong>
          </div>
        </div>

        <div className="aia-bento-card aia-uni-kpi-card">
          <div className="aia-uni-kpi-icon is-emerald">
            <span className="material-symbols-outlined">auto_stories</span>
          </div>
          <div className="aia-uni-kpi-info">
            <span className="aia-uni-kpi-label">Cursos del Programa</span>
            <strong className="aia-uni-kpi-value aia-tabular">{totalSubjects}</strong>
          </div>
        </div>
      </div>

      {/* Panel principal de gestión de universitarios */}
      <div className="aia-bento-card aia-uni-dash-panel">
        <div className="aia-uni-dash-header">
          <div>
            <h3 className="aia-bento-title">Estudiantes Universitarios · Aula IA</h3>
            <p className="aia-piar-meta-line">
              Agenda estudiantes de educación superior, asigna su programa académico y ábrelos en el Estudio Docente IA.
            </p>
          </div>
          <button
            type="button"
            className="aia-btn-primary"
            onClick={onOpenCreate}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              person_add
            </span>
            <span>Agendar Universitario</span>
          </button>
        </div>

        {students.length > 0 && (
          <div className="aia-uni-dash-toolbar">
            <div className="aia-uni-search-box">
              <span className="material-symbols-outlined aia-uni-search-icon" aria-hidden="true">
                search
              </span>
              <input
                type="text"
                className="aia-uni-search-input"
                placeholder="Buscar por nombre, documento, programa, semestre o asignatura..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar estudiantes universitarios"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="aia-uni-search-clear"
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

            {uniquePrograms.length > 1 && (
              <div className="aia-uni-program-pills" role="group" aria-label="Filtrar por programa académico">
                <button
                  type="button"
                  className={`aia-origin-filter-pill ${programFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setProgramFilter('all')}
                >
                  Todos ({students.length})
                </button>
                {uniquePrograms.map((prog) => (
                  <button
                    key={prog}
                    type="button"
                    className={`aia-origin-filter-pill ${programFilter === prog ? 'active' : ''}`}
                    onClick={() => setProgramFilter(prog)}
                  >
                    {prog}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {students.length === 0 ? (
          <div className="aia-uni-dash-empty">
            <div className="aia-uni-dash-empty-icon">
              <span className="material-symbols-outlined">school</span>
            </div>
            <h4>Aún no hay estudiantes universitarios agendados</h4>
            <p style={{ marginBottom: 0 }}>
              Usa el botón <strong>Agendar Universitario</strong> para registrar estudiantes de
              educación superior sin expediente PIAR, asignar su programa académico y seleccionarlos
              luego en el Estudio IA.
            </p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="aia-uni-dash-empty">
            <p style={{ marginBottom: '12px' }}>
              No se encontraron estudiantes universitarios con los filtros actuales.
            </p>
            <button
              type="button"
              className="aia-btn-secondary aia-btn-sm"
              onClick={() => {
                setSearchQuery('');
                setProgramFilter('all');
              }}
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div ref={listRef} className="aia-uni-dash-list">
            {filteredStudents.map((student) => {
              const up = student?.data?.universityProfile || {};
              const materias = Array.isArray(up.materias)
                ? up.materias.filter((m) => m?.asignatura?.trim())
                : [];
              const pkgCount = (packagesByStudent[student.id] || []).length;
              const isSelected = activeStudentId === student.id;

              return (
                <div
                  key={student.id}
                  className={`aia-uni-dash-row ${isSelected ? 'is-active' : ''}`}
                >
                  <div className="aia-uni-row-main">
                    <div className="aia-uni-row-avatar" aria-hidden="true">
                      {getInitials(student.nombre)}
                    </div>
                    <div className="aia-uni-row-info">
                      <div className="aia-uni-row-title-line">
                        <strong className="aia-uni-row-name">{student.nombre}</strong>
                        {isSelected && (
                          <span className="aia-uni-active-badge">Activo en Estudio</span>
                        )}
                        {up.numeroIdentificacion && (
                          <span className="aia-uni-row-doc aia-tabular">
                            Doc: {up.numeroIdentificacion}
                          </span>
                        )}
                      </div>

                      <div className="aia-uni-row-meta">
                        <span className="aia-origin-pill is-university">
                          <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>
                            school
                          </span>
                          <span>{up.programaAcademico || 'Programa sin asignar'}</span>
                        </span>
                        {up.facultad && (
                          <span className="aia-uni-meta-text">{up.facultad}</span>
                        )}
                        <span className="aia-uni-meta-chip">
                          {up.semestre || '1° Semestre'} · {up.modalidad || 'Presencial'}
                        </span>
                        {up.universidad && (
                          <span className="aia-uni-meta-text">{up.universidad}</span>
                        )}
                      </div>

                      <div className="aia-uni-row-subjects">
                        {materias.slice(0, 4).map((m) => (
                          <span key={m.id || m.asignatura} className="aia-uni-subject-chip">
                            {m.asignatura}
                          </span>
                        ))}
                        {materias.length > 4 && (
                          <span className="aia-uni-subject-chip is-more aia-tabular">
                            +{materias.length - 4} más
                          </span>
                        )}
                        {pkgCount > 0 && (
                          <span className="aia-uni-pkg-count aia-tabular">
                            · {pkgCount} {pkgCount === 1 ? 'material IA' : 'materiales IA'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="aia-uni-row-actions">
                    <button
                      type="button"
                      className="aia-btn-primary aia-btn-sm"
                      onClick={() => onSelectForStudio(student)}
                      title="Seleccionar este estudiante y abrir su Estudio Docente IA"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        auto_awesome
                      </span>
                      <span>Abrir en Estudio</span>
                    </button>
                    <button
                      type="button"
                      className="aia-btn-secondary aia-btn-sm"
                      onClick={() => onOpenEdit(student, 1)}
                      title="Editar datos, programa académico y asignaturas"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>
                        edit
                      </span>
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      className="aia-btn-danger-icon aia-btn-danger-icon-sm"
                      onClick={() => onRequestDelete(student)}
                      title={`Eliminar a ${student.nombre}`}
                      aria-label={`Eliminar a ${student.nombre}`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        delete
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
