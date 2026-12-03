import { useState, useEffect } from 'react';
import { usePiar } from '../../context/PiarContext';
import { useAuth } from '../../context/AuthContext';
import ConfirmModal from '../ui/ConfirmModal';
import ListPagination from '../ui/ListPagination';
import RightDrawer from '../ui/RightDrawer';
import NewStudentDrawer from './NewStudentDrawer';
import { isUniversityStudent } from '../../lib/universityStudentUtils';

const STUDENTS_PER_PAGE = 8;

export default function Dashboard({ switchTab, showToast }) {
  const { piars, activeStudentId, setActiveStudentId, deletePiar, loading, editLogs } = usePiar();
  const { user, isSuperAdmin } = useAuth();
  const [historyModalPiar, setHistoryModalPiar] = useState(null);
  const [deleteModalPiar, setDeleteModalPiar] = useState(null);
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const [showNewDrawer, setShowNewDrawer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'diligenciado' | 'pendiente'
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const handleOutsideClick = () => setActiveDropdownId(null);
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(new Date(dateStr));
  };


  const validPiars = piars.filter(p => p.data?.id !== 'blanco-temp' && !isUniversityStudent(p));
  const checkIsDiligenciado = (piar) => {
    const hasUserEdited = editLogs[piar.id]?.some(log => log.editor_id === user?.id) || false;
    return isSuperAdmin ? Boolean(piar.diligenciado || (editLogs[piar.id]?.length > 0)) : hasUserEdited;
  };
  const diligenciadosCount = validPiars.filter(checkIsDiligenciado).length;
  const pendientesCount = Math.max(0, validPiars.length - diligenciadosCount);

  const filteredPiars = validPiars.filter(piar => {
    const isDil = checkIsDiligenciado(piar);
    if (statusFilter === 'diligenciado' && !isDil) return false;
    if (statusFilter === 'pendiente' && isDil) return false;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const nombre = (piar.nombre || '').toLowerCase();
    const doc = (piar.data?.anexo1?.estudiante?.numeroIdentificacion || '').toLowerCase();
    const grado = (piar.grado || '').toLowerCase();
    const docente = (piar.owner_name || piar.owner_email || '').toLowerCase();
    return nombre.includes(q) || doc.includes(q) || grado.includes(q) || docente.includes(q);
  });

  const totalPages = Math.max(1, Math.ceil(filteredPiars.length / STUDENTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPiars = filteredPiars.slice(
    (safePage - 1) * STUDENTS_PER_PAGE,
    safePage * STUDENTS_PER_PAGE
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const handleManage = (piar) => {
    setActiveStudentId(piar.id);
    switchTab('tab-anexo1', piar.id);
    showToast(`Gestionando PIAR de: ${piar.nombre}`);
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

  return (
    <div className="dashboard-layout">
      {/* KPI Summary Cards */}
      <div className="dashboard-kpi-grid no-print">
        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-primary">
            <span className="material-symbols-outlined">groups</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Total Estudiantes</span>
            <strong className="dashboard-kpi-value">{validPiars.length}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-success">
            <span className="material-symbols-outlined">task_alt</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Diligenciados</span>
            <strong className="dashboard-kpi-value">{diligenciadosCount}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-warning">
            <span className="material-symbols-outlined">pending_actions</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Pendientes</span>
            <strong className="dashboard-kpi-value">{pendientesCount}</strong>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="dashboard-col-left">
          <div className="md3-card">
            <div className="md3-card-header">
              <div className="md3-card-title-group">
                <span className="material-symbols-outlined text-primary">groups</span>
                <h3 className="font-headline-sm">Estudiantes en Gestión</h3>
              </div>
              <div className="md3-card-actions">
                <button
                  id="btn-new-student"
                  type="button"
                  className="btn-md3-filled"
                  onClick={() => setShowNewDrawer(true)}
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  <span>Nuevo</span>
                </button>
              </div>
            </div>

            {validPiars.length > 0 && (
              <div className="dashboard-toolbar no-print">
                <div className="dashboard-search-box">
                  <span className="material-symbols-outlined dashboard-search-icon">search</span>
                  <input
                    type="text"
                    className="dashboard-search-input"
                    placeholder="Buscar por nombre, documento, grado o docente..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="dashboard-search-clear"
                      onClick={() => setSearchQuery('')}
                      title="Limpiar búsqueda"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>close</span>
                    </button>
                  )}
                </div>

                <div className="dashboard-filter-pills">
                  {[
                    { id: 'all', label: `Todos (${validPiars.length})` },
                    { id: 'diligenciado', label: `Diligenciados (${diligenciadosCount})` },
                    { id: 'pendiente', label: `Pendientes (${pendientesCount})` }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`dashboard-filter-pill ${statusFilter === tab.id ? 'active' : ''}`}
                      onClick={() => setStatusFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <NewStudentDrawer
              isOpen={showNewDrawer}
              onClose={() => setShowNewDrawer(false)}
              switchTab={switchTab}
              showToast={showToast}
            />

            <div id="dashboard-student-list" className="student-list-container">
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[1, 2, 3].map(i => (
                  <div key={i} className="skeleton-card">
                    {/* Cuerpo de la tarjeta (emula sc-body) */}
                    <div className="sc-body" style={{ width: '100%', gap: '16px' }}>
                      
                      {/* Row 1: Nombre + Badge de grado */}
                      <div className="sc-row sc-row-top" style={{ alignItems: 'center', gap: '16px' }}>
                        <div className="skeleton skeleton-line title" style={{ margin: 0, height: '24px', width: '45%' }} />
                        <div className="skeleton skeleton-line badge" style={{ margin: 0, height: '24px', width: '80px', borderRadius: '6px' }} />
                      </div>

                      {/* Row 2: Documento y Docente */}
                      <div className="sc-row sc-row-meta" style={{ gap: '20px', marginTop: '8px' }}>
                        <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '30%', height: '14px' }} />
                        <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '35%', height: '14px' }} />
                      </div>

                      {/* Row 3: Pills de estado y fecha */}
                      <div className="sc-row sc-row-status" style={{ marginTop: '8px' }}>
                        <div className="sc-pills" style={{ display: 'flex', gap: '8px' }}>
                          <div className="skeleton skeleton-line badge" style={{ width: '100px', height: '26px', borderRadius: '20px' }} />
                          <div className="skeleton skeleton-line badge" style={{ width: '110px', height: '26px', borderRadius: '20px' }} />
                        </div>
                        <div className="skeleton skeleton-line short" style={{ width: '160px', height: '12px' }} />
                      </div>
                      
                    </div>

                    {/* Botones de acción */}
                    <div className="skeleton-actions">
                      <div className="skeleton skeleton-btn-wide" style={{ width: '120px', height: '40px', borderRadius: '20px' }} />
                      <div className="skeleton skeleton-btn" style={{ width: '40px', height: '40px', borderRadius: '12px' }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : validPiars.length === 0 ? (
              <div style={{ 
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
              }}>
                <div style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '8px'
                }}>
                  <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
                    <line x1="20" y1="8" x2="20" y2="14" /><line x1="23" y1="11" x2="17" y2="11" />
                  </svg>
                </div>
                <h3 style={{ fontSize: '1.2rem', color: 'var(--text-main)', margin: 0 }}>No hay estudiantes registrados</h3>
                <p style={{ margin: 0, maxWidth: '320px', lineHeight: '1.5' }}>
                  El sistema está listo. Para comenzar a trabajar, registra el primer estudiante en gestión.
                </p>
                <button
                  type="button"
                  className="btn-md3-filled"
                  onClick={onNewStudent}
                  style={{ marginTop: '4px' }}
                >
                  <span className="material-symbols-outlined text-[18px]">person_add</span>
                  <span>Crear primer PIAR</span>
                </button>
              </div>
            ) : filteredPiars.length === 0 ? (
              <div style={{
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
              }}>
                <span className="material-symbols-outlined" style={{ fontSize: '32px', color: 'var(--primary)', opacity: 0.75 }}>manage_search</span>
                <strong style={{ color: 'var(--text-main)', fontSize: '0.98rem' }}>No se encontraron coincidencias</strong>
                <span style={{ fontSize: '0.85rem' }}>Prueba con otro término de búsqueda o cambia el filtro de estado.</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                  style={{ marginTop: '4px' }}
                >
                  Limpiar filtros
                </button>
              </div>
            ) : paginatedPiars.map((piar) => {
              const isActive = piar.id === activeStudentId;
              const isDiligenciado = checkIsDiligenciado(piar);
              // Eliminada isLastItem por falta de uso
              return (
                <div
                  key={piar.id}
                  className={`student-card-item ${isActive ? 'active' : ''} ${activeDropdownId === piar.id ? 'menu-open' : ''}`}
                >
                  {/* Left content area */}
                  <div className="sc-body">

                    {/* Row 1: Name + Grade badge */}
                    <div className="sc-row sc-row-top">
                      <span className="sc-name">{piar.nombre}</span>
                      <span className="sc-grade-badge">Grado: {piar.grado || 'S/G'}</span>
                    </div>

                    {/* Row 2: Document + Teacher meta */}
                    <div className="sc-row sc-row-meta">
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon">badge</span>
                        Documento: <strong>{piar.data?.anexo1?.estudiante?.numeroIdentificacion || 'Sin documento'}</strong>
                      </span>
                      {piar.owner_id && (
                        <span className="sc-meta-item">
                          <span className="material-symbols-outlined sc-meta-icon">person</span>
                          Docente: <strong>{piar.owner_name || piar.owner_email || 'Asignado'}</strong>
                        </span>
                      )}
                    </div>

                    {/* Row 3: Status pills + last edit */}
                    <div className="sc-row sc-row-status">
                      <div className="sc-pills">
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
                        {isActive ? (
                          <span className="sc-pill sc-pill-active">
                            <span className="sc-pill-dot" />
                            Gestionando
                          </span>
                        ) : (
                          <span className="sc-pill sc-pill-inactive">
                            Inactivo
                          </span>
                        )}
                      </div>
                      {editLogs[piar.id]?.length > 0 && (
                        <span className="sc-last-edit">
                          U. Edición: {formatDate(editLogs[piar.id][0].edited_at)}
                        </span>
                      )}
                    </div>

                  </div>

                  {/* Right: Action buttons */}
                  <div className="sc-actions no-print" onClick={e => e.stopPropagation()}>
                    {isActive ? (
                      <button
                        className="sc-btn-deselect"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveStudentId(null);
                          showToast('Se quitó la selección del estudiante.');
                        }}
                        title="Quitar Selección de Estudiante"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
                        Deseleccionar
                      </button>
                    ) : (
                      <button
                        className="sc-btn-manage"
                        onClick={(e) => { e.stopPropagation(); handleManage(piar); }}
                        title="Gestionar PIAR"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>edit_document</span>
                        Gestionar
                      </button>
                    )}

                    <div className="sc-more-wrapper" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <button
                        className={`sc-btn-more ${activeDropdownId === piar.id ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDropdownId(activeDropdownId === piar.id ? null : piar.id);
                        }}
                        title="Más acciones"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>more_vert</span>
                      </button>

                      {activeDropdownId === piar.id && (
                        <div className="sc-dropdown">
                          {editLogs[piar.id]?.length > 0 && (
                            <button
                              className="sc-dropdown-item"
                              onClick={(e) => {
                                e.stopPropagation();
                                setHistoryModalPiar(piar);
                                setActiveDropdownId(null);
                              }}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>history</span>
                              Ver Historial
                            </button>
                          )}

                          <button
                            className="sc-dropdown-item sc-dropdown-item-danger"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteModalPiar(piar);
                              setActiveDropdownId(null);
                            }}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>delete</span>
                            Eliminar PIAR
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>

            <ListPagination
              currentPage={safePage}
              totalItems={filteredPiars.length}
              pageSize={STUDENTS_PER_PAGE}
              onPageChange={setCurrentPage}
            />
          </div>
      </div>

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
                  {editLogs[historyModalPiar.id].length === 1 ? 'edición registrada' : 'ediciones registradas'}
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
              <p>No hay registros de edición para este estudiante.</p>
            </div>
          )}
        </div>
      </RightDrawer>

      {/* Modal de Confirmación para Eliminar PIAR */}
      <ConfirmModal
        isOpen={Boolean(deleteModalPiar)}
        titleId="modal-delete-piar-title"
        icon="delete_forever"
        title="¿Eliminar registro PIAR?"
        confirmLabel="Eliminar permanentemente"
        confirmIcon="delete_forever"
        confirmVariant="danger"
        onCancel={handleCloseDeleteModal}
        onConfirm={handleConfirmDelete}
      >
        <p>
          Se eliminará permanentemente el expediente PIAR de{' '}
          <strong>{deleteModalPiar?.nombre}</strong>. Esta acción no se puede deshacer.
        </p>
      </ConfirmModal>
    </div>
  );
}
