import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { usePiar } from '../../context/PiarContext';
import { useAuth } from '../../context/AuthContext';
import ConfirmModal from '../ui/ConfirmModal';
import ListPagination from '../ui/ListPagination';
import RightDrawer from '../ui/RightDrawer';
import ActionMenu from '../ui/ActionMenu';
import CreatePiarDrawer from './CreatePiarDrawer';
import StudentPiarHistoryDrawer from './StudentPiarHistoryDrawer';
import OriginFilterSwitch from '../aula-ia/studio/OriginFilterSwitch';
import { STUDENT_AREAS, getStudentArea } from '../../lib/studentUtils';
import { animateDirectionalSwitch } from '../../lib/motionCraft';

const STUDENTS_PER_PAGE = 8;

function resolvePiarAcademicBadge(piar, linkedStudent, isUniversity) {
  const profile = linkedStudent?.profile_data || piar?.data?.universityProfile || {};
  if (isUniversity) {
    const label =
      linkedStudent?.academic_label ||
      [profile.semestre, profile.programaAcademico].filter(Boolean).join(' · ') ||
      piar?.grado;
    return label || 'Educación Superior';
  }
  const rawGrade = piar?.grado || linkedStudent?.academic_label || profile.grado || '';
  if (!rawGrade) return 'Grado: S/G';
  if (/^grado\b|^transici[oó]n$/i.test(rawGrade)) return rawGrade;
  return `Grado: ${rawGrade}`;
}

export default function Dashboard({ switchTab, showToast }) {
  const {
    students,
    piars,
    activeStudentId,
    setActiveStudentId,
    updatePiarStatus,
    deletePiar,
    getPiarsForStudent,
    loading,
    editLogs
  } = usePiar();
  const { user, isSuperAdmin } = useAuth();

  const [activeScope, setActiveScope] = useState(STUDENT_AREAS.SCHOOL);
  const [historyModalPiar, setHistoryModalPiar] = useState(null);
  const [studentHistoryTarget, setStudentHistoryTarget] = useState(null);
  const [deleteModalPiar, setDeleteModalPiar] = useState(null);
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'vigente' | 'historial' | 'diligenciado' | 'pendiente'
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const handleOutsideClick = () => setActiveDropdownId(null);
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  const studentsById = useMemo(() => {
    const map = {};
    (Array.isArray(students) ? students : []).forEach((s) => {
      if (s?.id) map[s.id] = s;
    });
    return map;
  }, [students]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(dateStr));
  };

  const allValidPiars = useMemo(
    () =>
      (Array.isArray(piars) ? piars : []).filter(
        (p) => p?.id !== 'blanco-temp' && p?.data?.id !== 'blanco-temp'
      ),
    [piars]
  );

  const schoolPiarsCount = useMemo(
    () => allValidPiars.filter((p) => getStudentArea(p) === STUDENT_AREAS.SCHOOL).length,
    [allValidPiars]
  );

  const universityPiarsCount = useMemo(
    () => allValidPiars.filter((p) => getStudentArea(p) === STUDENT_AREAS.UNIVERSITY).length,
    [allValidPiars]
  );

  const isUniversityScope = activeScope === STUDENT_AREAS.UNIVERSITY;

  const scopePiars = useMemo(
    () => allValidPiars.filter((p) => getStudentArea(p) === activeScope),
    [allValidPiars, activeScope]
  );

  const checkIsDiligenciado = (piar) => {
    const hasUserEdited = editLogs[piar.id]?.some((log) => log.editor_id === user?.id) || false;
    return isSuperAdmin
      ? Boolean(piar.diligenciado || editLogs[piar.id]?.length > 0)
      : hasUserEdited;
  };

  const diligenciadosCount = scopePiars.filter(checkIsDiligenciado).length;
  const pendientesCount = Math.max(0, scopePiars.length - diligenciadosCount);
  const vigentesCount = scopePiars.filter((p) => (p.status || 'active') !== 'archived').length;
  const historialCount = scopePiars.filter((p) => p.status === 'archived').length;

  const filteredPiars = scopePiars.filter((piar) => {
    const isDil = checkIsDiligenciado(piar);
    const isArchived = piar.status === 'archived';

    if (statusFilter === 'vigente' && isArchived) return false;
    if (statusFilter === 'historial' && !isArchived) return false;
    if (statusFilter === 'diligenciado' && !isDil) return false;
    if (statusFilter === 'pendiente' && isDil) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    const linkedStudent = piar.student_id ? studentsById[piar.student_id] : null;
    const profile = linkedStudent?.profile_data || piar.data?.universityProfile || {};
    const nombre = (piar.nombre || linkedStudent?.full_name || '').toLowerCase();
    const doc = (
      piar.data?.anexo1?.estudiante?.numeroIdentificacion ||
      linkedStudent?.document_number ||
      profile.numeroIdentificacion ||
      ''
    ).toLowerCase();
    const grado = (piar.grado || linkedStudent?.academic_label || profile.grado || '').toLowerCase();
    const programa = (profile.programaAcademico || linkedStudent?.academic_label || '').toLowerCase();
    const semestre = (profile.semestre || '').toLowerCase();
    const periodo = (piar.period_label || '').toLowerCase();
    const docente = (piar.owner_name || piar.owner_email || '').toLowerCase();

    if (isUniversityScope) {
      return (
        nombre.includes(q) ||
        doc.includes(q) ||
        programa.includes(q) ||
        semestre.includes(q) ||
        periodo.includes(q) ||
        docente.includes(q)
      );
    }

    return (
      nombre.includes(q) ||
      doc.includes(q) ||
      grado.includes(q) ||
      periodo.includes(q) ||
      docente.includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredPiars.length / STUDENTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPiars = filteredPiars.slice(
    (safePage - 1) * STUDENTS_PER_PAGE,
    safePage * STUDENTS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, activeScope]);

  const handleSwitchScope = (nextScope) => {
    if (nextScope === activeScope) return;
    setActiveScope(nextScope);
    setStatusFilter('all');
    setSearchQuery('');
    setCurrentPage(1);
  };

  const dashboardRef = useRef(null);
  const prevScopeRef = useRef(activeScope);

  useLayoutEffect(() => {
    if (prevScopeRef.current === activeScope) return undefined;
    const direction = activeScope === STUDENT_AREAS.UNIVERSITY ? 1 : -1;
    prevScopeRef.current = activeScope;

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
          selector: '.dashboard-kpi-card',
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
          selector: '.student-card-item, .empty-state-compact',
          x: 32,
          y: 4,
          duration: 0.36,
          stagger: 0.038,
          at: 0.06
        }
      ],
      direction
    );
  }, [activeScope]);

  const handleManage = (piar) => {
    setActiveStudentId(piar.id);
    switchTab('tab-anexo1', piar.id);
    showToast(`Gestionando PIAR de: ${piar.nombre}`);
  };

  const handleToggleArchive = async (piar) => {
    const nextStatus = piar.status === 'archived' ? 'active' : 'archived';
    await updatePiarStatus(piar.id, nextStatus);
    showToast(
      nextStatus === 'archived'
        ? `PIAR de ${piar.nombre} marcado como Histórico.`
        : `PIAR de ${piar.nombre} reactivado como Vigente.`
    );
  };

  const handleOpenStudentHistory = (piar) => {
    if (!piar?.student_id) return;
    const linkedStudent = studentsById[piar.student_id] || {
      id: piar.student_id,
      full_name: piar.nombre,
      area: getStudentArea(piar)
    };
    setStudentHistoryTarget(linkedStudent);
  };

  const handleCloseDeleteModal = () => {
    setDeleteModalPiar(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalPiar) return;
    const targetName = deleteModalPiar.nombre;
    const targetId = deleteModalPiar.id;
    setDeleteModalPiar(null);
    await deletePiar(targetId);
    showToast(`PIAR de ${targetName} eliminado.`, 'danger');
  };

  const historyDrawerPiars = studentHistoryTarget
    ? getPiarsForStudent(studentHistoryTarget.id)
    : [];

  return (
    <div ref={dashboardRef} className="dashboard-layout">
      {/* Barra superior unificada con Aula IA: Expedientes PIAR Colegio | Universidad */}
      <div className="aia-students-area-bar no-print">
        <div className="aia-students-area-bar-copy">
          <span className="aia-context-eyebrow">EXPEDIENTES PIAR · GESTIÓN ACADÉMICA</span>
          <p className="aia-students-area-bar-sub">
            {isUniversityScope
              ? 'Gestiona expedientes PIAR universitarios, cortes académicos e historial por semestre.'
              : 'Gestiona expedientes PIAR de colegio, grados, seguimiento e historial por periodo.'}
          </p>
        </div>
        <OriginFilterSwitch
          value={activeScope}
          onChange={handleSwitchScope}
          counts={{ school: schoolPiarsCount, university: universityPiarsCount }}
          ariaLabel="Ámbito de expedientes PIAR"
          showEyebrow={false}
        />
      </div>

      {/* KPI Summary Cards (estrictamente para el ámbito activo) */}
      <div className="dashboard-kpi-grid no-print">
        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-primary">
            <span className="material-symbols-outlined">
              {isUniversityScope ? 'school' : 'description'}
            </span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Total PIAR</span>
            <strong className="dashboard-kpi-value aia-tabular">{scopePiars.length}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-success">
            <span className="material-symbols-outlined">task_alt</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Diligenciados</span>
            <strong className="dashboard-kpi-value aia-tabular">{diligenciadosCount}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-warning">
            <span className="material-symbols-outlined">pending_actions</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Pendientes</span>
            <strong className="dashboard-kpi-value aia-tabular">{pendientesCount}</strong>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="dashboard-col-left">
        <div className="md3-card">
          <div className="md3-card-header">
            <div className="md3-card-title-group">
              <span className="material-symbols-outlined text-primary">
                {isUniversityScope ? 'school' : 'groups'}
              </span>
              <h3 className="font-headline-sm">
                {isUniversityScope ? 'Expedientes PIAR Universitarios' : 'Expedientes PIAR de Colegio'}
              </h3>
            </div>
            <div className="md3-card-actions">
              <button
                id="btn-new-student"
                type="button"
                className="btn-md3-filled"
                onClick={() => setShowCreateDrawer(true)}
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Nuevo PIAR</span>
              </button>
            </div>
          </div>

          {scopePiars.length > 0 && (
            <div className="dashboard-toolbar no-print">
              <div className="dashboard-search-box">
                <span className="material-symbols-outlined dashboard-search-icon">search</span>
                <input
                  type="text"
                  className="dashboard-search-input"
                  placeholder={
                    isUniversityScope
                      ? 'Buscar por nombre, documento, programa, semestre, periodo o docente...'
                      : 'Buscar por nombre, documento, grado, periodo o docente...'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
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

              <div className="dashboard-filter-pills">
                {[
                  { id: 'all', label: `Todos (${scopePiars.length})` },
                  { id: 'vigente', label: `Vigentes (${vigentesCount})` },
                  { id: 'historial', label: `Historial (${historialCount})` },
                  { id: 'diligenciado', label: `Diligenciados (${diligenciadosCount})` },
                  { id: 'pendiente', label: `Pendientes (${pendientesCount})` }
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

          <CreatePiarDrawer
            isOpen={showCreateDrawer}
            onClose={() => setShowCreateDrawer(false)}
            initialArea={activeScope}
            onCreated={(createdPiar) => {
              if (!createdPiar?.id) return;
              const createdArea = getStudentArea(createdPiar);
              setActiveScope(createdArea);
              switchTab('tab-anexo1', createdPiar.id);
              showToast(`Se creó el PIAR de ${createdPiar.nombre}`);
            }}
          />

          <div id="dashboard-student-list" className="student-list-container">
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton-card">
                    <div className="sc-body" style={{ width: '100%', gap: '16px' }}>
                      <div className="sc-row sc-row-top" style={{ alignItems: 'center', gap: '16px' }}>
                        <div className="skeleton skeleton-line title" style={{ margin: 0, height: '24px', width: '45%' }} />
                        <div className="skeleton skeleton-line badge" style={{ margin: 0, height: '24px', width: '80px', borderRadius: '6px' }} />
                      </div>
                      <div className="sc-row sc-row-meta" style={{ gap: '20px', marginTop: '8px' }}>
                        <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '30%', height: '14px' }} />
                        <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '35%', height: '14px' }} />
                      </div>
                      <div className="sc-row sc-row-status" style={{ marginTop: '8px' }}>
                        <div className="sc-pills" style={{ display: 'flex', gap: '8px' }}>
                          <div className="skeleton skeleton-line badge" style={{ width: '100px', height: '26px', borderRadius: '20px' }} />
                          <div className="skeleton skeleton-line badge" style={{ width: '110px', height: '26px', borderRadius: '20px' }} />
                        </div>
                        <div className="skeleton skeleton-line short" style={{ width: '160px', height: '12px' }} />
                      </div>
                    </div>
                    <div className="skeleton-actions">
                      <div className="skeleton skeleton-btn-wide" style={{ width: '120px', height: '40px', borderRadius: '20px' }} />
                      <div className="skeleton skeleton-btn" style={{ width: '40px', height: '40px', borderRadius: '12px' }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : scopePiars.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '60px 40px',
                  color: 'var(--text-muted)',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-lg)',
                  border: '1px dashed var(--border-color)',
                  margin: '20px 0',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '16px'
                }}
              >
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background: 'var(--primary-light)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '8px'
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>
                    {isUniversityScope ? 'school' : 'note_add'}
                  </span>
                </div>
                <h3 style={{ fontSize: '1.2rem', color: 'var(--text-main)', margin: 0 }}>
                  {isUniversityScope
                    ? 'No hay expedientes PIAR universitarios'
                    : 'No hay expedientes PIAR de colegio'}
                </h3>
                <p style={{ margin: 0, maxWidth: '360px', lineHeight: '1.5' }}>
                  {isUniversityScope
                    ? 'Selecciona un estudiante universitario registrado (o registra uno nuevo) para iniciar su expediente PIAR.'
                    : 'El sistema está listo. Selecciona un estudiante registrado o crea uno nuevo para iniciar su primer PIAR.'}
                </p>
                <button
                  type="button"
                  className="btn-md3-filled"
                  onClick={() => setShowCreateDrawer(true)}
                  style={{ marginTop: '4px' }}
                >
                  <span className="material-symbols-outlined text-[18px]">note_add</span>
                  <span>
                    {isUniversityScope ? 'Crear primer PIAR universitario' : 'Crear primer PIAR'}
                  </span>
                </button>
              </div>
            ) : filteredPiars.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  padding: '40px 24px',
                  color: 'var(--text-muted)',
                  background: 'var(--bg-card)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border-color)',
                  margin: '12px 0',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: '32px', color: 'var(--primary)', opacity: 0.75 }}
                >
                  manage_search
                </span>
                <strong style={{ color: 'var(--text-main)', fontSize: '0.98rem' }}>
                  No se encontraron coincidencias
                </strong>
                <span style={{ fontSize: '0.85rem' }}>
                  Prueba con otro término de búsqueda o cambia el filtro de estado.
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                  }}
                  style={{ marginTop: '4px' }}
                >
                  Limpiar filtros
                </button>
              </div>
            ) : (
              paginatedPiars.map((piar) => {
                const isActive = piar.id === activeStudentId;
                const isDiligenciado = checkIsDiligenciado(piar);
                const isArchived = piar.status === 'archived';
                const linkedStudent = piar.student_id ? studentsById[piar.student_id] : null;
                const studentPiars = piar.student_id ? getPiarsForStudent(piar.student_id) : [];
                const academicBadge = resolvePiarAcademicBadge(piar, linkedStudent, isUniversityScope);
                const docNumber =
                  piar.data?.anexo1?.estudiante?.numeroIdentificacion ||
                  linkedStudent?.document_number ||
                  linkedStudent?.profile_data?.numeroIdentificacion ||
                  'Sin documento';

                return (
                  <div
                    key={piar.id}
                    className={`student-card-item ${isActive ? 'active' : ''} ${
                      isArchived ? 'is-archived' : ''
                    } ${activeDropdownId === piar.id ? 'menu-open' : ''}`}
                  >
                    {/* Left content area */}
                    <div className="sc-body">
                      {/* Row 1: Name + Period badge + Academic badge */}
                      <div className="sc-row sc-row-top">
                        <span className="sc-name">{piar.nombre}</span>
                        {piar.period_label && (
                          <span className="sc-period-badge aia-tabular">
                            <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>
                              calendar_month
                            </span>
                            {piar.period_label}
                          </span>
                        )}
                        <span className="sc-grade-badge">{academicBadge}</span>
                      </div>

                      {/* Row 2: Document + Teacher meta */}
                      <div className="sc-row sc-row-meta">
                        <span className="sc-meta-item">
                          <span className="material-symbols-outlined sc-meta-icon">badge</span>
                          Documento: <strong className="aia-tabular">{docNumber}</strong>
                        </span>
                        {piar.owner_id && (
                          <span className="sc-meta-item">
                            <span className="material-symbols-outlined sc-meta-icon">person</span>
                            Docente: <strong>{piar.owner_name || piar.owner_email || 'Asignado'}</strong>
                          </span>
                        )}
                      </div>

                      {/* Row 3: Status pills + History pill + last edit */}
                      <div className="sc-row sc-row-status">
                        <div className="sc-pills">
                          <span
                            className={`sc-pill ${isArchived ? 'sc-pill-archived' : 'sc-pill-vigente'}`}
                          >
                            <span className="sc-pill-dot" />
                            {isArchived ? 'Histórico' : 'Vigente'}
                          </span>
                          {isDiligenciado ? (
                            <span className="sc-pill sc-pill-success">
                              <span className="sc-pill-dot" />
                              Diligenciado
                            </span>
                          ) : (
                            <span className="sc-pill sc-pill-warning">
                              <span className="sc-pill-dot" />
                              Pendiente
                            </span>
                          )}
                          {isActive && (
                            <span className="sc-pill sc-pill-active">
                              <span className="sc-pill-dot" />
                              Gestionando
                            </span>
                          )}
                          {studentPiars.length > 1 && (
                            <button
                              type="button"
                              className="sc-pill sc-pill-history-btn aia-tabular"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenStudentHistory(piar);
                              }}
                              title="Ver todos los periodos PIAR de este estudiante"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>
                                history_edu
                              </span>
                              Historial ({studentPiars.length})
                            </button>
                          )}
                        </div>
                        {editLogs[piar.id]?.length > 0 && (
                          <span className="sc-last-edit aia-tabular">
                            U. Edición: {formatDate(editLogs[piar.id][0].edited_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Right: Action buttons */}
                    <div className="sc-actions no-print" onClick={(e) => e.stopPropagation()}>
                      {isActive ? (
                        <button
                          type="button"
                          className="sc-btn-deselect"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveStudentId(null);
                            showToast('Se quitó la selección del expediente PIAR.');
                          }}
                          title="Quitar Selección de PIAR"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                            close
                          </span>
                          Deseleccionar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="sc-btn-manage"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleManage(piar);
                          }}
                          title="Gestionar PIAR"
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                            edit_document
                          </span>
                          Gestionar
                        </button>
                      )}

                      <ActionMenu
                        isOpen={activeDropdownId === piar.id}
                        onToggle={() =>
                          setActiveDropdownId(activeDropdownId === piar.id ? null : piar.id)
                        }
                        onClose={() => setActiveDropdownId(null)}
                        ariaLabel={`Más acciones para ${piar.nombre}`}
                        items={[
                          ...(editLogs[piar.id]?.length > 0
                            ? [
                                {
                                  id: 'history',
                                  label: 'Ver Historial de Ediciones',
                                  icon: 'history',
                                  onClick: () => setHistoryModalPiar(piar)
                                }
                              ]
                            : []),
                          {
                            id: 'toggle-archive',
                            label: isArchived ? 'Reactivar PIAR' : 'Archivar PIAR',
                            icon: isArchived ? 'unarchive' : 'archive',
                            onClick: () => handleToggleArchive(piar)
                          },
                          {
                            id: 'delete',
                            label: 'Eliminar PIAR',
                            icon: 'delete',
                            danger: true,
                            onClick: () => setDeleteModalPiar(piar)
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
            totalItems={filteredPiars.length}
            pageSize={STUDENTS_PER_PAGE}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {/* Drawer de Historial de Expedientes PIAR del Estudiante */}
      <StudentPiarHistoryDrawer
        isOpen={Boolean(studentHistoryTarget)}
        onClose={() => setStudentHistoryTarget(null)}
        student={studentHistoryTarget}
        piars={historyDrawerPiars}
        activePiarId={activeStudentId}
        onSelectPiar={handleManage}
      />

      {/* Drawer de Historial de Ediciones */}
      <RightDrawer
        isOpen={Boolean(historyModalPiar)}
        onClose={() => setHistoryModalPiar(null)}
        titleId="drawer-piar-history-title"
        eyebrow="HISTORIAL DE EDICIONES"
        title={historyModalPiar?.nombre || 'Historial PIAR'}
        icon="history"
        width="440px"
      >
        <div className="student-drawer-body piar-history-drawer-body">
          {historyModalPiar && editLogs[historyModalPiar.id]?.length > 0 ? (
            <>
              <div className="piar-history-summary student-drawer-stagger" style={{ '--stagger-i': 0 }}>
                <span className="piar-history-summary-count aia-tabular">
                  {editLogs[historyModalPiar.id].length}{' '}
                  {editLogs[historyModalPiar.id].length === 1
                    ? 'edición registrada'
                    : 'ediciones registradas'}
                </span>
                <span className="piar-history-summary-date">
                  Última: {formatDate(editLogs[historyModalPiar.id][0]?.edited_at)}
                </span>
              </div>

              <div className="piar-history-timeline">
                {editLogs[historyModalPiar.id].map((log, idx) => {
                  const totalLogs = editLogs[historyModalPiar.id].length;
                  const logIndex = totalLogs - idx;
                  const isLatest = idx === 0;
                  return (
                    <div key={log.id} className="piar-history-entry">
                      <span
                        className={`piar-history-dot ${isLatest ? 'is-latest' : ''}`}
                        aria-hidden="true"
                      />
                      <div className={`piar-history-card ${isLatest ? 'is-latest' : ''}`}>
                        <div className="piar-history-card-top">
                          <span className="piar-history-card-title">
                            <span className="piar-history-badge aia-tabular">#{logIndex}</span>
                            <span>{log.action_summary || 'Edición Completa'}</span>
                          </span>
                          <span className="piar-history-date">{formatDate(log.edited_at)}</span>
                        </div>

                        <div className="piar-history-editor">
                          <span className="piar-history-avatar" aria-hidden="true">
                            {log.editor_name ? log.editor_name.substring(0, 2).toUpperCase() : 'U'}
                          </span>
                          <div className="piar-history-editor-meta">
                            <strong>{log.editor_name || 'Docente'}</strong>
                            <span>{log.editor_email || ''}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="piar-history-empty">
              <span className="material-symbols-outlined">history_toggle_off</span>
              <p>No hay registros de edición para este expediente PIAR.</p>
            </div>
          )}
        </div>
      </RightDrawer>

      {/* Modal de Confirmación para Eliminar PIAR */}
      <ConfirmModal
        isOpen={Boolean(deleteModalPiar)}
        titleId="modal-delete-piar-title"
        icon="delete_forever"
        title="¿Eliminar expediente PIAR?"
        confirmLabel="Eliminar PIAR"
        confirmIcon="delete_forever"
        confirmVariant="danger"
        onCancel={handleCloseDeleteModal}
        onConfirm={handleConfirmDelete}
      >
        <p>
          Se eliminará permanentemente el expediente PIAR de{' '}
          <strong>{deleteModalPiar?.nombre}</strong>
          {deleteModalPiar?.period_label ? ` (${deleteModalPiar.period_label})` : ''}.
        </p>
        <p style={{ marginTop: '8px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Solo se eliminará este expediente PIAR. El estudiante y sus materiales de Aula IA
          permanecerán intactos.
        </p>
      </ConfirmModal>
    </div>
  );
}
