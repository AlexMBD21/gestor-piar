export default function StudentSidebar({
  studentName = 'Estudiante',
  studentAcademic = '',
  activeView = 'courses',
  onChangeView,
  sidebarCollapsed = false,
  setSidebarCollapsed,
  darkMode = false,
  onToggleDarkMode,
  onSignOut
}) {
  const navItems = [
    {
      id: 'courses',
      label: 'Mis Materias',
      icon: 'menu_book'
    },
    {
      id: 'materials',
      label: 'Materiales IA',
      icon: 'auto_awesome'
    },
    {
      id: 'profile',
      label: 'Mi Perfil',
      icon: 'psychology'
    }
  ];

  return (
    <aside className="sidebar no-print">
      <button
        type="button"
        className="sidebar-collapse-btn"
        title={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
      >
        <span className="material-symbols-outlined">chevron_left</span>
      </button>

      <div className="sidebar-inner">
        <div className="sidebar-header">
          <div className="sidebar-brand-mark">
            <span className="material-symbols-outlined">psychology</span>
          </div>
          <div className="sidebar-logo-text">
            <h1>Mi Aula IA</h1>
            <p>AULA ADAPTATIVA IA</p>
          </div>
        </div>

        <div className="sidebar-student-selector">
          <p>ESTUDIANTE ACTIVO</p>
          <div className="sidebar-student-card sidebar-student-card--active">
            <div className="sidebar-student-card__icon">
              <span className="material-symbols-outlined">person</span>
              <span className="sidebar-student-card__dot" />
            </div>
            <div
              className="sidebar-student-card__info"
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                textAlign: 'left',
                gap: '2px',
                overflow: 'hidden'
              }}
            >
              <span
                className="student-name"
                style={{
                  width: '100%',
                  display: 'block',
                  textAlign: 'left',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
                title={studentName}
              >
                {studentName}
              </span>
              {studentAcademic && (
                <span
                  className="student-grade"
                  style={{ fontSize: '11px', opacity: 0.72, textAlign: 'left' }}
                >
                  {studentAcademic}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="sidebar-nav" role="navigation" aria-label="Navegación del estudiante">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <a
                key={item.id}
                role="button"
                tabIndex={0}
                className={`nav-link nav-link-premium ${isActive ? 'active' : ''}`}
                onClick={() => onChangeView?.(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onChangeView?.(item.id);
                  }
                }}
                data-tooltip={item.label}
              >
                <div className="nav-icon-box">
                  <span className="material-symbols-outlined">{item.icon}</span>
                </div>
                <div className="nav-item-text">
                  <span className="nav-item-title">{item.label}</span>
                </div>
              </a>
            );
          })}
        </div>

        <div className="sidebar-footer">
          {onToggleDarkMode && (
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              className={`sidebar-theme-btn ${darkMode ? 'is-dark' : ''}`}
              onClick={onToggleDarkMode}
              data-tooltip={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo pizarra'}
              title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo pizarra'}
            >
              <span className="sidebar-theme-icon" aria-hidden="true">
                <svg
                  className="theme-svg-sun"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l1.41 1.41M19.07 4.93l1.41 1.41" />
                </svg>
                <svg
                  className="theme-svg-moon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
                </svg>
              </span>
              <span className="sidebar-theme-label">
                {darkMode ? 'Modo Pizarra' : 'Modo Claro'}
              </span>
              <span className="sidebar-theme-track" aria-hidden="true">
                <span className="sidebar-theme-stars">
                  <span className="sidebar-theme-star s1" />
                  <span className="sidebar-theme-star s2" />
                </span>
                <span className="sidebar-theme-thumb" />
              </span>
            </button>
          )}
          <a
            className="footer-link footer-link-logout"
            onClick={onSignOut}
            data-tooltip="Cerrar Sesión"
          >
            <span className="material-symbols-outlined">logout</span>
            <span>Cerrar Sesión</span>
          </a>
        </div>
      </div>
    </aside>
  );
}
