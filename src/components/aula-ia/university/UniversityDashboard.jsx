import { useState, useMemo, useRef, useEffect } from 'react';
import { animateStaggerIn } from '../../../lib/motionCraft';
import ListPagination from '../../ui/ListPagination';

const UNIVERSITY_STUDENTS_PER_PAGE = 8;

function formatEditDate(dateStr) {
  if (!dateStr) return null;
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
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
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'with-material' | 'pending'
  const [currentPage, setCurrentPage] = useState(1);
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const listRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = () => setActiveDropdownId(null);
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setActiveDropdownId(null);
    };
    document.addEventListener('click', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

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

  const withMaterialCount = useMemo(
    () => students.filter((s) => (packagesByStudent[s.id] || []).length > 0).length,
    [students, packagesByStudent]
  );

  const pendingCount = Math.max(0, students.length - withMaterialCount);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const pkgCount = (packagesByStudent[s.id] || []).length;
      if (statusFilter === 'with-material' && pkgCount === 0) return false;
      if (statusFilter === 'pending' && pkgCount > 0) return false;

      if (!q) return true;
      const up = s?.data?.universityProfile || {};
      const searchable = [
        s.nombre,
        up.numeroIdentificacion,
        up.facultad,
        up.programaAcademico,
        up.semestre,
        up.universidad,
        up.modalidad,
        ...(Array.isArray(up.materias) ? up.materias.map((m) => m?.asignatura || '') : [])
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [students, packagesByStudent, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / UNIVERSITY_STUDENTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedStudents = useMemo(
    () =>
      filteredStudents.slice(
        (safePage - 1) * UNIVERSITY_STUDENTS_PER_PAGE,
        safePage * UNIVERSITY_STUDENTS_PER_PAGE
      ),
    [filteredStudents, safePage]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    if (!listRef.current || paginatedStudents.length === 0) return undefined;
    return animateStaggerIn(listRef.current, '.student-card-item', {
      y: 8,
      duration: 0.3,
      stagger: 0.04
    });
  }, [paginatedStudents.length, statusFilter, safePage]);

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

      {/* Panel principal de gestión (mismo lenguaje visual que Estudiantes en Gestión) */}
      <div className="md3-card">
        <div className="md3-card-header">
          <div className="md3-card-title-group">
            <span className="material-symbols-outlined text-primary">school</span>
            <h3 className="font-headline-sm">Estudiantes Universitarios</h3>
          </div>
          <div className="md3-card-actions">
            <button
              type="button"
              className="btn-md3-filled"
              onClick={onOpenCreate}
              title="Agendar nuevo estudiante universitario"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Nuevo</span>
            </button>
          </div>
        </div>

        {students.length > 0 && (
          <div className="dashboard-toolbar no-print">
            <div className="dashboard-search-box">
              <span className="material-symbols-outlined dashboard-search-icon" aria-hidden="true">
                search
              </span>
              <input
                type="text"
                className="dashboard-search-input"
                placeholder="Buscar por nombre, documento, programa, semestre o asignatura..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar estudiantes universitarios"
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

            <div className="dashboard-filter-pills" role="group" aria-label="Filtrar por estado de material">
              {[
                { id: 'all', label: `Todos (${students.length})` },
                { id: 'with-material', label: `Con material (${withMaterialCount})` },
                { id: 'pending', label: `Sin material (${pendingCount})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`dashboard-filter-pill aia-tabular ${statusFilter === tab.id ? 'active' : ''}`}
                  onClick={() => setStatusFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={listRef} className="student-list-container">
          {students.length === 0 ? (
            <div className="aia-uni-dash-empty">
              <div className="aia-uni-dash-empty-icon">
                <span className="material-symbols-outlined">school</span>
              </div>
              <h4>Aún no hay estudiantes universitarios agendados</h4>
              <p>
                Registra estudiantes de educación superior, asigna su programa académico y ábrelos
                en el Estudio Docente IA.
              </p>
              <button
                type="button"
                className="btn-md3-filled"
                onClick={onOpenCreate}
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                <span>Agendar primer universitario</span>
              </button>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="aia-uni-dash-empty">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '32px', color: 'var(--primary)', opacity: 0.75, marginBottom: '8px' }}
              >
                manage_search
              </span>
              <h4>No se encontraron coincidencias</h4>
              <p style={{ marginBottom: '12px' }}>
                Prueba con otro término de búsqueda o cambia el filtro de estado.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            paginatedStudents.map((student) => {
              const up = student?.data?.universityProfile || {};
              const materias = Array.isArray(up.materias)
                ? up.materias.filter((m) => m?.asignatura?.trim())
                : [];
              const pkgCount = (packagesByStudent[student.id] || []).length;
              const isSelected = activeStudentId === student.id;
              const formattedDate = formatEditDate(
                up.updatedAt || student.updated_at || student.created_at
              );

              return (
                <div
                  key={student.id}
                  className={`student-card-item ${isSelected ? 'active' : ''} ${
                    activeDropdownId === student.id ? 'menu-open' : ''
                  }`}
                >
                  {/* Área de información izquierda */}
                  <div className="sc-body">
                    {/* Fila 1: Nombre + Badge de semestre */}
                    <div className="sc-row sc-row-top">
                      <span className="sc-name">{student.nombre}</span>
                      <span className="sc-grade-badge">
                        {up.semestre || '1° Semestre'}
                      </span>
                    </div>

                    {/* Fila 2: Documento + Programa + Modalidad / Cursos */}
                    <div className="sc-row sc-row-meta">
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          badge
                        </span>
                        Documento:{' '}
                        <strong className="aia-tabular">
                          {up.numeroIdentificacion || 'Sin documento'}
                        </strong>
                      </span>
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          school
                        </span>
                        Programa:{' '}
                        <strong>{up.programaAcademico || 'Sin asignar'}</strong>
                      </span>
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          laptop_mac
                        </span>
                        Modalidad: <strong>{up.modalidad || 'Presencial'}</strong>
                      </span>
                      <span
                        className="sc-meta-item"
                        title={
                          materias.length > 0
                            ? materias.map((m) => m.asignatura).join(', ')
                            : 'Sin cursos asignados'
                        }
                      >
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          auto_stories
                        </span>
                        Cursos: <strong className="aia-tabular">{materias.length}</strong>
                      </span>
                    </div>

                    {materias.length > 0 && (
                      <div className="aia-uni-card-courses-row">
                        {materias.slice(0, 2).map((m) => (
                          <span key={m.id || m.asignatura} className="aia-uni-course-chip">
                            {m.asignatura}
                          </span>
                        ))}
                        {materias.length > 2 && (
                          <span
                            className="aia-uni-course-chip is-more aia-tabular"
                            title={materias.slice(2).map((m) => m.asignatura).join(', ')}
                          >
                            +{materias.length - 2}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Fila 3: Pills de estado + última edición */}
                    <div className="sc-row sc-row-status">
                      <div className="sc-pills">
                        {pkgCount > 0 ? (
                          <span className="sc-pill sc-pill-success">
                            <span className="sc-pill-dot" />
                            <span className="aia-tabular">
                              {pkgCount} {pkgCount === 1 ? 'material IA' : 'materiales IA'}
                            </span>
                          </span>
                        ) : (
                          <span className="sc-pill sc-pill-warning">
                            <span className="sc-pill-dot" />
                            Sin material
                          </span>
                        )}
                        {isSelected ? (
                          <span className="sc-pill sc-pill-active">
                            <span className="sc-pill-dot" />
                            En Estudio
                          </span>
                        ) : (
                          <span className="sc-pill sc-pill-inactive">Inactivo</span>
                        )}
                      </div>
                      {formattedDate && (
                        <span className="sc-last-edit">U. Edición: {formattedDate}</span>
                      )}
                    </div>
                  </div>

                  {/* Área de acciones derecha */}
                  <div className="sc-actions no-print" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="sc-btn-manage"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectForStudio(student);
                      }}
                      title="Seleccionar este estudiante y abrir su Estudio Docente IA"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                        auto_awesome
                      </span>
                      <span>Abrir Estudio</span>
                    </button>

                    <div
                      className="sc-more-wrapper"
                      style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
                    >
                      <button
                        type="button"
                        className={`sc-btn-more ${activeDropdownId === student.id ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDropdownId(activeDropdownId === student.id ? null : student.id);
                        }}
                        title="Más acciones"
                        aria-label={`Más acciones para ${student.nombre}`}
                        aria-expanded={activeDropdownId === student.id}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                          more_vert
                        </span>
                      </button>

                      {activeDropdownId === student.id && (
                        <div className="sc-dropdown">
                          <button
                            type="button"
                            className="sc-dropdown-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              onOpenEdit(student, 1);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                              edit
                            </span>
                            Editar perfil
                          </button>

                          <button
                            type="button"
                            className="sc-dropdown-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              onOpenEdit(student, 2);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                              menu_book
                            </span>
                            Editar cursos
                          </button>

                          <button
                            type="button"
                            className="sc-dropdown-item sc-dropdown-item-danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveDropdownId(null);
                              onRequestDelete(student);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                              delete
                            </span>
                            Eliminar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <ListPagination
          currentPage={safePage}
          totalItems={filteredStudents.length}
          pageSize={UNIVERSITY_STUDENTS_PER_PAGE}
          onPageChange={setCurrentPage}
        />
      </div>
    </div>
  );
}
