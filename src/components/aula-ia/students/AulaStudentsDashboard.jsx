import { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import { animateStaggerIn, animateDirectionalSwitch } from '../../../lib/motionCraft';
import { STUDENT_AREAS, buildAcademicLabel } from '../../../lib/studentUtils';
import OriginFilterSwitch from '../studio/OriginFilterSwitch';
import ListPagination from '../../ui/ListPagination';
import ActionMenu from '../../ui/ActionMenu';
import RightDrawer from '../../ui/RightDrawer';

const STUDENTS_PER_PAGE = 8;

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

export default function AulaStudentsDashboard({
  activeArea = STUDENT_AREAS.SCHOOL,
  onChangeArea,
  students = [],
  areaCounts = { school: 0, university: 0 },
  activeStudentId = null,
  packagesByStudent = {},
  accessByStudent = {},
  getPiarsForStudent = null,
  onOpenCreate,
  onOpenEdit,
  onOpenAccess = null,
  onRequestDelete,
  onSelectForStudio,
  onDeselectStudent = null
}) {
  const isUniversity = activeArea === STUDENT_AREAS.UNIVERSITY;
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'with-material' | 'pending'
  const [currentPage, setCurrentPage] = useState(1);
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const [profilePreviewStudent, setProfilePreviewStudent] = useState(null);
  const dashboardRef = useRef(null);
  const listRef = useRef(null);
  const prevAreaRef = useRef(activeArea);
  const skipNextListStaggerRef = useRef(false);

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

  useEffect(() => {
    setSearchQuery('');
    setStatusFilter('all');
    setCurrentPage(1);
    setActiveDropdownId(null);
  }, [activeArea]);

  // KPIs específicos por área
  const uniqueGrades = useMemo(() => {
    const set = new Set();
    students.forEach((s) => {
      const grade =
        s?.profile_data?.grado?.trim() ||
        s?.academic_label?.trim() ||
        '';
      if (grade) set.add(grade);
    });
    return Array.from(set);
  }, [students]);

  const uniquePrograms = useMemo(() => {
    const set = new Set();
    students.forEach((s) => {
      const prog = s?.profile_data?.programaAcademico?.trim();
      if (prog) set.add(prog);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [students]);

  const totalSubjects = useMemo(
    () =>
      students.reduce((acc, s) => {
        const list = s?.profile_data?.materias;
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
      const profile = s?.profile_data || {};
      const searchable = [
        s.full_name || s.nombre,
        s.document_number || profile.numeroIdentificacion,
        s.academic_label,
        profile.institucion,
        profile.grado,
        profile.jornada,
        profile.facultad,
        profile.programaAcademico,
        profile.semestre,
        profile.universidad,
        profile.modalidad,
        ...(Array.isArray(profile.materias) ? profile.materias.map((m) => m?.asignatura || '') : [])
      ]
        .join(' ')
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [students, packagesByStudent, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / STUDENTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedStudents = useMemo(
    () =>
      filteredStudents.slice(
        (safePage - 1) * STUDENTS_PER_PAGE,
        safePage * STUDENTS_PER_PAGE
      ),
    [filteredStudents, safePage]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  useLayoutEffect(() => {
    if (prevAreaRef.current === activeArea) return undefined;
    const direction = activeArea === STUDENT_AREAS.UNIVERSITY ? 1 : -1;
    prevAreaRef.current = activeArea;
    skipNextListStaggerRef.current = true;

    return animateDirectionalSwitch(
      dashboardRef.current,
      [
        {
          selector: '.aia-students-area-bar-sub',
          x: 16,
          duration: 0.24,
          at: 0
        },
        {
          selector: '.aia-uni-kpi-card',
          x: 28,
          y: 4,
          scale: 0.985,
          duration: 0.34,
          stagger: 0.045,
          directionalStagger: true,
          at: 0.02
        },
        {
          selector: '.md3-card-title-group',
          x: 18,
          duration: 0.26,
          at: 0.04
        },
        {
          selector: '.student-card-item, .aia-uni-dash-empty',
          x: 32,
          y: 4,
          duration: 0.36,
          stagger: 0.038,
          at: 0.06
        }
      ],
      direction
    );
  }, [activeArea]);

  useEffect(() => {
    if (skipNextListStaggerRef.current) {
      skipNextListStaggerRef.current = false;
      return undefined;
    }
    if (!listRef.current || paginatedStudents.length === 0) return undefined;
    return animateStaggerIn(listRef.current, '.student-card-item', {
      y: 8,
      duration: 0.3,
      stagger: 0.04
    });
  }, [paginatedStudents.length, statusFilter, safePage, activeArea]);

  return (
    <div ref={dashboardRef} className="aia-suite-container aia-uni-dash">
      {/* Barra superior con selector estricto Colegio | Universidad */}
      <div className="aia-students-area-bar">
        <div className="aia-students-area-bar-copy">
          <span className="aia-context-eyebrow">DIRECTORIO DE ESTUDIANTES · AULA IA</span>
          <p className="aia-students-area-bar-sub">
            {isUniversity
              ? 'Gestiona estudiantes universitarios, sus programas académicos y cursos.'
              : 'Gestiona estudiantes de colegio, sus grados y perfil de aprendizaje DUA.'}
          </p>
        </div>
        <OriginFilterSwitch
          value={activeArea}
          onChange={onChangeArea}
          counts={areaCounts}
          showEyebrow={false}
        />
      </div>

      {/* KPIs específicos del área activa */}
      {isUniversity ? (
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
      ) : (
        <div className="aia-uni-kpi-grid">
          <div className="aia-bento-card aia-uni-kpi-card">
            <div className="aia-uni-kpi-icon is-primary">
              <span className="material-symbols-outlined">domain</span>
            </div>
            <div className="aia-uni-kpi-info">
              <span className="aia-uni-kpi-label">Estudiantes Colegio</span>
              <strong className="aia-uni-kpi-value aia-tabular">{students.length}</strong>
            </div>
          </div>

          <div className="aia-bento-card aia-uni-kpi-card">
            <div className="aia-uni-kpi-icon is-indigo">
              <span className="material-symbols-outlined">stairs</span>
            </div>
            <div className="aia-uni-kpi-info">
              <span className="aia-uni-kpi-label">Grados</span>
              <strong className="aia-uni-kpi-value aia-tabular">{uniqueGrades.length}</strong>
            </div>
          </div>

          <div className="aia-bento-card aia-uni-kpi-card">
            <div className="aia-uni-kpi-icon is-emerald">
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <div className="aia-uni-kpi-info">
              <span className="aia-uni-kpi-label">Con material IA</span>
              <strong className="aia-uni-kpi-value aia-tabular">{withMaterialCount}</strong>
            </div>
          </div>
        </div>
      )}

      {/* Panel principal de gestión */}
      <div className="md3-card">
        <div className="md3-card-header">
          <div className="md3-card-title-group">
            <span className="material-symbols-outlined text-primary">
              {isUniversity ? 'school' : 'domain'}
            </span>
            <h3 className="font-headline-sm">
              {isUniversity ? 'Estudiantes de Universidad' : 'Estudiantes de Colegio'}
            </h3>
          </div>
          <div className="md3-card-actions">
            <button
              type="button"
              className="btn-md3-filled"
              onClick={() => onOpenCreate(activeArea)}
              title={
                isUniversity
                  ? 'Registrar nuevo estudiante universitario'
                  : 'Registrar nuevo estudiante de colegio'
              }
            >
              <span className="material-symbols-outlined text-[18px]">person_add</span>
              <span>Registrar</span>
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
                placeholder={
                  isUniversity
                    ? 'Buscar por nombre, documento, programa, semestre o curso...'
                    : 'Buscar por nombre, documento, colegio, grado o asignatura...'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={
                  isUniversity
                    ? 'Buscar estudiantes de universidad'
                    : 'Buscar estudiantes de colegio'
                }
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
              className="dashboard-filter-pills"
              role="group"
              aria-label="Filtrar por estado de material"
            >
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
                <span className="material-symbols-outlined">
                  {isUniversity ? 'school' : 'domain'}
                </span>
              </div>
              <h4>
                {isUniversity
                  ? 'Aún no hay estudiantes de Universidad registrados'
                  : 'Aún no hay estudiantes de Colegio registrados'}
              </h4>
              <p>
                {isUniversity
                  ? 'Registra estudiantes de educación superior, asigna su programa académico y ábrelos en el Estudio Docente IA.'
                  : 'Registra estudiantes de colegio, asigna su grado y asignaturas para generar material adaptativo en el Estudio Docente IA.'}
              </p>
              <button
                type="button"
                className="btn-md3-filled"
                onClick={() => onOpenCreate(activeArea)}
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                <span>
                  {isUniversity
                    ? 'Registrar primer estudiante de Universidad'
                    : 'Registrar primer estudiante de Colegio'}
                </span>
              </button>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="aia-uni-dash-empty">
              <span
                className="material-symbols-outlined"
                style={{
                  fontSize: '32px',
                  color: 'var(--primary)',
                  opacity: 0.75,
                  marginBottom: '8px'
                }}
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
              const profile = student?.profile_data || {};
              const materias = Array.isArray(profile.materias)
                ? profile.materias.filter((m) => m?.asignatura?.trim())
                : [];
              const pkgCount = (packagesByStudent[student.id] || []).length;
              const linkedPiarsCount =
                typeof getPiarsForStudent === 'function'
                  ? getPiarsForStudent(student.id).length
                  : 0;
              const isSelected = activeStudentId === student.id;
              const displayName = student.full_name || student.nombre || 'Estudiante';
              const academicBadge = isUniversity
                ? profile.semestre || student.academic_label || '1° Semestre'
                : student.academic_label ||
                  buildAcademicLabel(STUDENT_AREAS.SCHOOL, profile) ||
                  'Sin grado';
              const formattedDate = formatEditDate(
                profile.updatedAt || student.updated_at || student.created_at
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
                    {/* Fila 1: Nombre + Badge académico + Badge informativo de PIAR */}
                    <div className="sc-row sc-row-top">
                      <span className="sc-name">{displayName}</span>
                      <span className="sc-grade-badge">{academicBadge}</span>
                      <span
                        className={`aia-piar-count-badge aia-tabular ${
                          linkedPiarsCount > 0 ? 'has-piar' : 'no-piar'
                        }`}
                        title={
                          linkedPiarsCount > 0
                            ? `Tiene ${linkedPiarsCount} expediente(s) PIAR en el Gestor PIAR`
                            : 'Sin expedientes PIAR asociados aún'
                        }
                      >
                        <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                          assignment
                        </span>
                        <span>
                          {linkedPiarsCount > 0 ? `${linkedPiarsCount} PIAR` : 'Sin PIAR'}
                        </span>
                      </span>
                      {profile.condicionEstudiante && (
                        <button
                          type="button"
                          className="sc-grade-badge"
                          style={{
                            background: 'rgba(14, 165, 233, 0.12)',
                            color: '#0369a1',
                            border: '1px solid rgba(14, 165, 233, 0.28)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                          title="Ver condición y perfil de apoyo del estudiante"
                          onClick={(e) => {
                            e.stopPropagation();
                            setProfilePreviewStudent(student);
                          }}
                        >
                          <span className="material-symbols-outlined aia-icon-13" aria-hidden="true">
                            psychology
                          </span>
                          <span>{profile.condicionEstudiante}</span>
                        </button>
                      )}
                    </div>

                    {/* Fila 2: Metadatos específicos del área */}
                    <div className="sc-row sc-row-meta">
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          badge
                        </span>
                        Documento:{' '}
                        <strong className="aia-tabular">
                          {student.document_number ||
                            profile.numeroIdentificacion ||
                            'Sin documento'}
                        </strong>
                      </span>

                      {isUniversity ? (
                        <>
                          <span className="sc-meta-item">
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              school
                            </span>
                            Programa:{' '}
                            <strong>{profile.programaAcademico || 'Sin asignar'}</strong>
                          </span>
                          <span className="sc-meta-item">
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              laptop_mac
                            </span>
                            Modalidad: <strong>{profile.modalidad || 'Presencial'}</strong>
                          </span>
                          <span
                            className="sc-meta-item"
                            title={
                              materias.length > 0
                                ? materias.map((m) => m.asignatura).join(', ')
                                : 'Sin cursos asignados'
                            }
                          >
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              auto_stories
                            </span>
                            Cursos: <strong className="aia-tabular">{materias.length}</strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="sc-meta-item">
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              domain
                            </span>
                            Colegio: <strong>{profile.institucion || 'Sin asignar'}</strong>
                          </span>
                          <span className="sc-meta-item">
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              schedule
                            </span>
                            Jornada: <strong>{profile.jornada || 'Mañana'}</strong>
                          </span>
                          <span
                            className="sc-meta-item"
                            title={
                              materias.length > 0
                                ? materias.map((m) => m.asignatura).join(', ')
                                : 'Sin asignaturas registradas'
                            }
                          >
                            <span
                              className="material-symbols-outlined sc-meta-icon"
                              aria-hidden="true"
                            >
                              auto_stories
                            </span>
                            Asignaturas: <strong className="aia-tabular">{materias.length}</strong>
                          </span>
                        </>
                      )}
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

                        {typeof onOpenAccess === 'function' && (() => {
                          const accessMeta = accessByStudent[student.id] || null;
                          const isAccessActive = Boolean(accessMeta?.isActive);
                          const isAccessPaused = Boolean(accessMeta && !accessMeta.isActive);
                          return (
                            <button
                              type="button"
                              className={`sc-pill sc-pill-access-btn ${
                                isAccessActive
                                  ? 'is-active'
                                  : isAccessPaused
                                    ? 'is-paused'
                                    : 'is-unassigned'
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenAccess(student);
                              }}
                              title={
                                accessMeta?.studentDoc
                                  ? `Gestionar acceso de ${displayName} (Doc: ${accessMeta.studentDoc})`
                                  : `Asignar documento y PIN de acceso al portal para ${displayName}`
                              }
                              aria-haspopup="dialog"
                            >
                              <span className="material-symbols-outlined sc-pill-access-icon" aria-hidden="true">
                                key
                              </span>
                              <span>
                                {isAccessActive
                                  ? 'Acceso Activo'
                                  : isAccessPaused
                                    ? 'Acceso Pausado'
                                    : 'Asignar acceso'}
                              </span>
                            </button>
                          );
                        })()}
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
                        setProfilePreviewStudent(student);
                      }}
                      title="Ver condición y perfil de apoyo del estudiante"
                      aria-haspopup="dialog"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                        psychology
                      </span>
                      <span>Ver perfil</span>
                    </button>

                    {isSelected && typeof onDeselectStudent === 'function' ? (
                      <button
                        type="button"
                        className="sc-btn-deselect"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeselectStudent(student);
                        }}
                        title="Quitar selección del estudiante en Aula IA"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                          close
                        </span>
                        <span>Deseleccionar</span>
                      </button>
                    ) : (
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
                    )}

                    <ActionMenu
                      isOpen={activeDropdownId === student.id}
                      onToggle={() =>
                        setActiveDropdownId(activeDropdownId === student.id ? null : student.id)
                      }
                      onClose={() => setActiveDropdownId(null)}
                      ariaLabel={`Más acciones para ${displayName}`}
                      items={[
                        {
                          id: 'edit-profile',
                          label: 'Editar perfil',
                          icon: 'edit',
                          onClick: () => onOpenEdit(student, 1)
                        },
                        ...(isUniversity
                          ? [
                              {
                                id: 'edit-subjects',
                                label: 'Editar cursos',
                                icon: 'menu_book',
                                onClick: () => onOpenEdit(student, 2)
                              }
                            ]
                          : []),
                        ...(typeof onOpenAccess === 'function'
                          ? [
                              {
                                id: 'manage-access',
                                label: 'Gestionar acceso',
                                icon: 'key',
                                onClick: () => onOpenAccess(student)
                              }
                            ]
                          : []),
                        {
                          id: 'delete',
                          label: 'Eliminar',
                          icon: 'delete',
                          danger: true,
                          onClick: () => onRequestDelete(student)
                        }
                      ]}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        <ListPagination
          currentPage={safePage}
          totalItems={filteredStudents.length}
          pageSize={STUDENTS_PER_PAGE}
          onPageChange={setCurrentPage}
        />
      </div>

      {(() => {
        const previewProfile = profilePreviewStudent?.profile || {};
        const previewName =
          profilePreviewStudent?.full_name ||
          [previewProfile.nombres, previewProfile.apellidos].filter(Boolean).join(' ') ||
          'Estudiante';
        const previewCondition = previewProfile.condicionEstudiante || '';
        const previewInfo = previewProfile.informacionEstudiante || '';
        const previewDoc =
          profilePreviewStudent?.document_number ||
          previewProfile.numeroIdentificacion ||
          'Sin documento';
        const previewAcademic =
          profilePreviewStudent?.academic_label ||
          previewProfile.semestre ||
          previewProfile.grado ||
          'Sin asignar';
        const previewIsUni = profilePreviewStudent?.area === STUDENT_AREAS.UNIVERSITY;
        const previewInstitution = previewIsUni
          ? previewProfile.programaAcademico || previewProfile.institucion || 'Sin asignar'
          : previewProfile.institucion || 'Sin asignar';

        return (
          <RightDrawer
            isOpen={Boolean(profilePreviewStudent)}
            onClose={() => setProfilePreviewStudent(null)}
            titleId="student-support-profile-title"
            eyebrow={previewIsUni ? 'UNIVERSIDAD · AULA IA' : 'COLEGIO · AULA IA'}
            title={previewName}
            icon="psychology"
            width="460px"
            sheetClassName="aia-uni-drawer-sheet"
          >
            <div className="student-drawer-body aia-uni-drawer-body">
              <div className="aia-uni-form-body">
                <div className="aia-uni-block">
                  <span className="aia-uni-block-label">Identificación del estudiante</span>
                  <div className="aia-uni-grid-2">
                    <div className="aia-uni-field">
                      <label>Documento</label>
                      <div className="aia-uni-input aia-tabular" style={{ display: 'flex', alignItems: 'center' }}>
                        {previewDoc}
                      </div>
                    </div>
                    <div className="aia-uni-field">
                      <label>{previewIsUni ? 'Semestre' : 'Grado'}</label>
                      <div className="aia-uni-input" style={{ display: 'flex', alignItems: 'center' }}>
                        {previewAcademic}
                      </div>
                    </div>
                  </div>
                  <div className="aia-uni-field">
                    <label>{previewIsUni ? 'Programa académico' : 'Colegio / Institución'}</label>
                    <div className="aia-uni-input" style={{ display: 'flex', alignItems: 'center' }}>
                      {previewInstitution}
                    </div>
                  </div>
                </div>

                <div className="aia-uni-block">
                  <span className="aia-uni-block-label">Condición y perfil de apoyo para Aula IA</span>
                  <div className="aia-uni-field">
                    <label>Condición / Diagnóstico registrado</label>
                    <div
                      className="aia-uni-input"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        fontWeight: previewCondition ? 600 : 400
                      }}
                    >
                      {previewCondition || 'Sin condición específica registrada'}
                    </div>
                  </div>
                  <div className="aia-uni-field">
                    <label>Información del estudiante para adaptación IA</label>
                    <div
                      className="aia-uni-input"
                      style={{
                        minHeight: '92px',
                        whiteSpace: 'pre-wrap',
                        lineHeight: 1.45,
                        height: 'auto',
                        paddingTop: '10px',
                        paddingBottom: '10px'
                      }}
                    >
                      {previewInfo ||
                        'Aún no se ha agregado información adicional para adaptar los materiales.'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </RightDrawer>
        );
      })()}
    </div>
  );
}
