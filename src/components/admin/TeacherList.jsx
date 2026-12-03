import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import TeacherEditModal from './TeacherEditModal';
import ConfirmModal from '../ui/ConfirmModal';
import ListPagination from '../ui/ListPagination';
import RightDrawer from '../ui/RightDrawer';

const TEACHERS_PER_PAGE = 8;

function formatCreatedDate(dateStr) {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(parsed);
}

export default function TeacherList() {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'teacher' | 'superadmin'
  const [currentPage, setCurrentPage] = useState(1);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [deleteModalTeacher, setDeleteModalTeacher] = useState(null);
  const createNameInputRef = useRef(null);

  // Form para crear profesor
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createName, setCreateName] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetchTeachers();
  }, []);

  const fetchTeachers = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      setTeachers(data);
    }
    setLoading(false);
  };

  const handleCloseCreateModal = () => {
    setShowCreateModal(false);
    setErrorMsg('');
    setCreateEmail('');
    setCreatePassword('');
    setCreateName('');
    setShowCreatePassword(false);
  };

  const handleCreateTeacher = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!createEmail || !createPassword || !createName) {
      setErrorMsg('Todos los campos son obligatorios.');
      return;
    }

    setActionLoading(true);

    // Llamar a la Edge Function (usa Admin API con hash compatible)
    const { data, error } = await supabase.functions.invoke('create-teacher', {
      body: {
        teacher_email: createEmail.trim(),
        teacher_password: createPassword,
        teacher_name: createName.trim()
      }
    });

    setActionLoading(false);
    if (error || data?.error) {
      setErrorMsg(data?.error || error?.message || 'Error al crear el profesor.');
    } else {
      handleCloseCreateModal();
      fetchTeachers();
    }
  };

  const handleConfirmDeleteTeacher = async () => {
    if (!deleteModalTeacher) return;
    const target = deleteModalTeacher;
    setDeleteModalTeacher(null);
    const { error } = await supabase.rpc('admin_delete_teacher', {
      teacher_id: target.id
    });
    if (error) {
      alert(error.message);
    } else {
      fetchTeachers();
    }
  };

  const adminCount = useMemo(
    () => teachers.filter((t) => t.role === 'superadmin').length,
    [teachers]
  );

  const teacherCount = Math.max(0, teachers.length - adminCount);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachers.filter((t) => {
      const isAdmin = t.role === 'superadmin';
      if (roleFilter === 'superadmin' && !isAdmin) return false;
      if (roleFilter === 'teacher' && isAdmin) return false;
      if (!q) return true;
      const name = (t.full_name || '').toLowerCase();
      const email = (t.email || '').toLowerCase();
      const roleLabel = isAdmin ? 'administrador superadmin' : 'profesor teacher docente';
      return name.includes(q) || email.includes(q) || roleLabel.includes(q);
    });
  }, [teachers, searchQuery, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTeachers.length / TEACHERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedTeachers = useMemo(
    () =>
      filteredTeachers.slice(
        (safePage - 1) * TEACHERS_PER_PAGE,
        safePage * TEACHERS_PER_PAGE
      ),
    [filteredTeachers, safePage]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, roleFilter]);

  return (
    <div className="dashboard-layout">
      {/* KPIs compactos (mismo lenguaje que PIAR y Aula IA) */}
      <div className="dashboard-kpi-grid no-print">
        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-primary">
            <span className="material-symbols-outlined">groups</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Total Cuentas</span>
            <strong className="dashboard-kpi-value aia-tabular">{teachers.length}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-success">
            <span className="material-symbols-outlined">school</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Profesores</span>
            <strong className="dashboard-kpi-value aia-tabular">{teacherCount}</strong>
          </div>
        </div>

        <div className="dashboard-kpi-card">
          <div className="dashboard-kpi-icon kpi-warning">
            <span className="material-symbols-outlined">admin_panel_settings</span>
          </div>
          <div className="dashboard-kpi-info">
            <span className="dashboard-kpi-label">Administradores</span>
            <strong className="dashboard-kpi-value aia-tabular">{adminCount}</strong>
          </div>
        </div>
      </div>

      {/* Panel principal de gestión de docentes */}
      <div className="md3-card">
        <div className="md3-card-header">
          <div className="md3-card-title-group">
            <span className="material-symbols-outlined text-primary">admin_panel_settings</span>
            <h3 className="font-headline-sm">Listado de Profesores</h3>
          </div>
          <div className="md3-card-actions">
            <button
              id="btn-new-teacher"
              type="button"
              className="btn-md3-filled"
              onClick={() => setShowCreateModal(true)}
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Nuevo Profesor</span>
            </button>
          </div>
        </div>

        {teachers.length > 0 && (
          <div className="dashboard-toolbar no-print">
            <div className="dashboard-search-box">
              <span className="material-symbols-outlined dashboard-search-icon" aria-hidden="true">
                search
              </span>
              <input
                type="text"
                className="dashboard-search-input"
                placeholder="Buscar por nombre o correo electrónico..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar profesores"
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

            <div className="dashboard-filter-pills" role="group" aria-label="Filtrar por rol">
              {[
                { id: 'all', label: `Todos (${teachers.length})` },
                { id: 'teacher', label: `Profesores (${teacherCount})` },
                { id: 'superadmin', label: `Admins (${adminCount})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`dashboard-filter-pill ${roleFilter === tab.id ? 'active' : ''}`}
                  onClick={() => setRoleFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="student-list-container">
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[1, 2, 3].map((i) => (
                <div key={i} className="skeleton-card">
                  <div className="sc-body" style={{ width: '100%', gap: '10px' }}>
                    <div className="sc-row sc-row-top" style={{ alignItems: 'center', gap: '12px' }}>
                      <div className="skeleton skeleton-line title" style={{ margin: 0, height: '20px', width: '36%' }} />
                      <div className="skeleton skeleton-line badge" style={{ margin: 0, height: '22px', width: '90px', borderRadius: '999px' }} />
                    </div>
                    <div className="sc-row sc-row-meta" style={{ gap: '18px' }}>
                      <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '34%', height: '14px' }} />
                      <div className="skeleton skeleton-line sub" style={{ margin: 0, width: '22%', height: '14px' }} />
                    </div>
                  </div>
                  <div className="skeleton-actions">
                    <div className="skeleton skeleton-btn-wide" style={{ width: '92px', height: '32px', borderRadius: '8px' }} />
                    <div className="skeleton skeleton-btn" style={{ width: '34px', height: '34px', borderRadius: '9px' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredTeachers.length === 0 ? (
            <div className="aia-uni-dash-empty">
              <span
                className="material-symbols-outlined"
                style={{ fontSize: '32px', color: 'var(--primary)', opacity: 0.75, marginBottom: '8px' }}
              >
                manage_search
              </span>
              <h4>No se encontraron coincidencias</h4>
              <p style={{ marginBottom: '12px' }}>
                Prueba con otro término de búsqueda o cambia el filtro de rol.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('all');
                }}
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            paginatedTeachers.map((t) => {
              const isAdmin = t.role === 'superadmin';
              return (
                <div key={t.id} className="student-card-item">
                  <div className="sc-body">
                    {/* Fila 1: Nombre + Pill de rol */}
                    <div className="sc-row sc-row-top">
                      <span className="sc-name">{t.full_name || 'Sin nombre'}</span>
                      <span className={`sc-pill ${isAdmin ? 'sc-pill-active' : 'sc-pill-success'}`}>
                        <span className="sc-pill-dot" />
                        {isAdmin ? 'Administrador' : 'Profesor'}
                      </span>
                    </div>

                    {/* Fila 2: Correo + Fecha de creación */}
                    <div className="sc-row sc-row-meta">
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          mail
                        </span>
                        <strong>{t.email || 'Sin correo'}</strong>
                      </span>
                      <span className="sc-meta-item">
                        <span className="material-symbols-outlined sc-meta-icon" aria-hidden="true">
                          calendar_today
                        </span>
                        Creado:{' '}
                        <strong className="aia-tabular">{formatCreatedDate(t.created_at)}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Acciones derecha: Editar (Neumorfismo 2.0) + Eliminar unificado */}
                  <div className="sc-actions no-print">
                    <button
                      type="button"
                      className="sc-btn-manage"
                      onClick={() => setSelectedTeacher(t)}
                      title={`Editar cuenta de ${t.full_name || t.email}`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                        edit
                      </span>
                      <span>Editar</span>
                    </button>

                    {!isAdmin && (
                      <button
                        type="button"
                        className="btn-icon-danger"
                        onClick={() => setDeleteModalTeacher(t)}
                        title={`Eliminar cuenta de ${t.full_name || t.email}`}
                        aria-label={`Eliminar profesor ${t.full_name || t.email}`}
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <ListPagination
          currentPage={safePage}
          totalItems={filteredTeachers.length}
          pageSize={TEACHERS_PER_PAGE}
          onPageChange={setCurrentPage}
        />
      </div>

      {/* Drawer para Crear Profesor */}
      <RightDrawer
        isOpen={showCreateModal}
        onClose={handleCloseCreateModal}
        titleId="drawer-create-teacher-title"
        eyebrow="GESTIÓN DOCENTE"
        title="Nuevo Profesor"
        icon="person_add"
        busy={actionLoading}
        onAfterOpen={() => createNameInputRef.current?.focus()}
      >
        <form className="student-drawer-form" onSubmit={handleCreateTeacher}>
          <div className="student-drawer-body">
            {errorMsg && (
              <div className="login-error" style={{ marginBottom: 4 }}>
                {errorMsg}
              </div>
            )}

            <div className="student-drawer-preview student-drawer-stagger" style={{ '--stagger-i': 0 }}>
              <span
                className={`student-drawer-preview-avatar ${createName.trim() ? 'has-initials' : ''}`}
                aria-hidden="true"
              >
                {createName.trim()
                  ? createName.trim().slice(0, 2).toUpperCase()
                  : <span className="material-symbols-outlined">school</span>}
              </span>
              <div className="student-drawer-preview-info">
                <strong className={createName.trim() ? '' : 'is-placeholder'}>
                  {createName.trim() || 'Nombre del docente'}
                </strong>
                <span className="student-drawer-preview-sub">
                  {createEmail.trim() || 'correo@institucion.edu.co'}
                </span>
              </div>
              <span className="student-drawer-preview-grade">Docente</span>
            </div>

            <div className="student-drawer-fields-group">
              <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 1 }}>
                <label htmlFor="drawer-teacher-name">
                  Nombre Completo <span className="required">*</span>
                </label>
                <div className="student-drawer-input-wrap">
                  <span className="material-symbols-outlined student-drawer-input-icon">
                    badge
                  </span>
                  <input
                    ref={createNameInputRef}
                    id="drawer-teacher-name"
                    type="text"
                    className="form-control"
                    placeholder="Ej. Juan Pérez"
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    required
                    disabled={actionLoading}
                  />
                </div>
              </div>

              <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 2 }}>
                <label htmlFor="drawer-teacher-email">
                  Correo Electrónico <span className="required">*</span>
                </label>
                <div className="student-drawer-input-wrap">
                  <span className="material-symbols-outlined student-drawer-input-icon">
                    mail
                  </span>
                  <input
                    id="drawer-teacher-email"
                    type="email"
                    className="form-control"
                    placeholder="juan@institucion.edu.co"
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    required
                    disabled={actionLoading}
                  />
                </div>
              </div>

              <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 3 }}>
                <label htmlFor="drawer-teacher-password">
                  Contraseña Inicial <span className="required">*</span>
                </label>
                <div className="password-input-wrapper student-drawer-input-wrap">
                  <span className="material-symbols-outlined student-drawer-input-icon">
                    lock
                  </span>
                  <input
                    id="drawer-teacher-password"
                    type={showCreatePassword ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Mínimo 6 caracteres"
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    required
                    disabled={actionLoading}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    aria-label={showCreatePassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                      {showCreatePassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="student-drawer-footer">
            <button
              type="submit"
              className="btn-md3-success student-drawer-submit-btn"
              disabled={actionLoading || !createName.trim() || !createEmail.trim() || !createPassword}
              aria-busy={actionLoading}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                {actionLoading ? 'hourglass_top' : 'check'}
              </span>
              <span>{actionLoading ? 'Registrando...' : 'Registrar'}</span>
            </button>
          </div>
        </form>
      </RightDrawer>

      {/* Drawer para Editar Profesor */}
      <TeacherEditModal
        teacher={selectedTeacher}
        onClose={() => setSelectedTeacher(null)}
        onSuccess={() => {
          setSelectedTeacher(null);
          fetchTeachers();
        }}
      />

      {/* Modal de Confirmación para Eliminar Profesor */}
      <ConfirmModal
        isOpen={Boolean(deleteModalTeacher)}
        titleId="modal-delete-teacher-title"
        icon="person_remove"
        title="¿Eliminar cuenta de profesor?"
        confirmLabel="Eliminar Profesor"
        confirmIcon="delete"
        confirmVariant="danger"
        onCancel={() => setDeleteModalTeacher(null)}
        onConfirm={handleConfirmDeleteTeacher}
      >
        <p>
          ¿Estás seguro de que deseas eliminar al profesor{' '}
          <strong>{deleteModalTeacher?.full_name || deleteModalTeacher?.email}</strong>? Esta acción
          eliminará permanentemente la cuenta y todos sus PIARs asociados.
        </p>
      </ConfirmModal>
    </div>
  );
}
