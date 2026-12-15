import { usePiar } from '../../context/PiarContext';
import { useAulaIa } from '../../context/AulaIaContext';
import { isUniversityRecord } from '../../lib/studentUtils';

export default function Sidebar({
  activeTab,
  switchTab,
  activeIaSubTab = 'ia-studio',
  setActiveIaSubTab,
  sidebarCollapsed,
  setSidebarCollapsed,
  darkMode = false,
  onToggleDarkMode,
  isSuperAdmin,
  onSignOut
}) {
  const { getActiveStudent } = usePiar();
  const { activeAulaStudent } = useAulaIa();

  const isAulaIaMode = activeTab === 'tab-aula-ia';
  const piarActiveStudent = getActiveStudent();
  const activeStudent = isAulaIaMode ? activeAulaStudent : piarActiveStudent;
  const activeStudentName = activeStudent?.full_name || activeStudent?.nombre || '';
  const activeStudentAcademic = activeStudent?.academic_label || activeStudent?.grado || '';

  const handleStudentShortcutClick = () => {
    if (isAulaIaMode) {
      if (setActiveIaSubTab) setActiveIaSubTab('ia-studio');
      document.querySelector('.main-scroll-viewport')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    switchTab('tab-dashboard');
  };

  const mainItem = {
    tab: 'tab-dashboard',
    label: 'Panel de Control',
    sub: 'Inicio y estudiantes',
    icon: <span className="material-symbols-outlined">dashboard</span>
  };

  const anexoItems = [
    {
      tab: 'tab-anexo1',
      label: 'Anexo 1: Info General',
      sub: 'Datos, salud y hogar',
      step: '01',
      icon: <span className="material-symbols-outlined">description</span>
    },
    {
      tab: 'tab-anexo2',
      label: 'Anexo 2: Plan PIAR',
      sub: 'Ajustes razonables',
      step: '02',
      icon: <span className="material-symbols-outlined">assignment</span>
    },
    {
      tab: 'tab-anexo3',
      label: 'Anexo 3: Acta Acuerdo',
      sub: 'Compromisos y firmas',
      step: '03',
      icon: <span className="material-symbols-outlined">handshake</span>
    }
  ];

  const previewItem = {
    tab: 'tab-preview',
    label: 'Vista Previa / Imprimir',
    sub: 'Exportar Word y PDF',
    icon: <span className="material-symbols-outlined">visibility</span>
  };

  const aulaUniversityItem = {
    subTab: 'ia-university',
    label: 'Estudiantes',
    sub: 'Colegio y Universidad',
    icon: <span className="material-symbols-outlined">groups</span>
  };

  const aulaCoursesItem = {
    subTab: 'ia-courses',
    label: 'Cursos y Materias',
    sub: 'Semestres y unidades',
    icon: <span className="material-symbols-outlined">menu_book</span>
  };

  const aulaIaItems = [
    {
      subTab: 'ia-studio',
      label: 'Estudio Docente IA',
      sub: 'Ingesta OCR y Gemini',
      step: '01',
      icon: <span className="material-symbols-outlined">auto_awesome</span>
    },
    {
      subTab: 'ia-mirror',
      label: 'Ver como Estudiante',
      sub: 'Slides, audio y video',
      step: '02',
      icon: <span className="material-symbols-outlined">school</span>
    },
    {
      subTab: 'ia-analytics',
      label: 'Intentos y Telemetría',
      sub: 'Curva de aprendizaje',
      step: '03',
      icon: <span className="material-symbols-outlined">monitoring</span>
    }
  ];

  return (
    <aside className="sidebar no-print">
      {/* Botón flotante de colapso/expansión */}
      <button
        className="sidebar-collapse-btn"
        title={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
      >
        <span className="material-symbols-outlined">chevron_left</span>
      </button>

      <div className="sidebar-inner">
        {/* Header con emblema dinámico según el apartado activo */}
        <div className="sidebar-header">
          <div className="sidebar-brand-mark">
            <span className="material-symbols-outlined">
              {isAulaIaMode ? 'psychology' : 'school'}
            </span>
          </div>
          <div className="sidebar-logo-text">
            <h1>{isAulaIaMode ? 'Aula Educativa' : 'Gestor PIAR'}</h1>
            <p>{isAulaIaMode ? 'AULA ADAPTATIVA IA' : 'DECRETO 1421 DE 2017'}</p>
          </div>
        </div>

        {/* Student Selector — expandido */}
        <div className="sidebar-student-selector">
          <p>{isAulaIaMode ? 'ESTUDIANTE EN AULA IA' : 'ESTUDIANTE EN GESTIÓN'}</p>
          {activeStudent ? (
            <div className="sidebar-student-card sidebar-student-card--active">
              <div className="sidebar-student-card__icon">
                <span className="material-symbols-outlined">
                  {isUniversityRecord(activeStudent) ? 'school' : 'person'}
                </span>
                <span className="sidebar-student-card__dot" />
              </div>
              <div className="sidebar-student-card__info">
                <span className="student-name">{activeStudentName}</span>
                {!isAulaIaMode ? (
                  <>
                    <div className="sidebar-piar-badges">
                      <span
                        className={`sidebar-piar-scope-badge ${
                          isUniversityRecord(activeStudent) ? 'is-university' : 'is-school'
                        }`}
                      >
                        {isUniversityRecord(activeStudent) ? 'PIAR Universitario' : 'PIAR Colegio'}
                      </span>
                      {activeStudent.status === 'archived' && (
                        <span className="sidebar-piar-archived-badge">Histórico</span>
                      )}
                    </div>
                    <span className="sidebar-student-card__grade aia-tabular">
                      {activeStudent.period_label ||
                        (isUniversityRecord(activeStudent)
                          ? activeStudentAcademic || 'Universidad'
                          : activeStudentAcademic
                            ? /^grado\b|^transici[oó]n$/i.test(activeStudentAcademic)
                              ? activeStudentAcademic
                              : `Grado: ${activeStudentAcademic}`
                            : 'Grado: Sin asignar')}
                    </span>
                  </>
                ) : (
                  <span className="sidebar-student-card__grade">
                    {isUniversityRecord(activeStudent)
                      ? activeStudentAcademic || 'Universidad'
                      : activeStudentAcademic
                        ? /^grado\b|^transici[oó]n$/i.test(activeStudentAcademic)
                          ? activeStudentAcademic
                          : `Grado: ${activeStudentAcademic}`
                        : 'Grado: Sin asignar'}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div
              className="sidebar-student-card sidebar-student-card--empty"
              onClick={handleStudentShortcutClick}
              title={
                isAulaIaMode
                  ? 'Seleccionar un estudiante en el Aula IA'
                  : 'Ir al Panel de Control para seleccionar un estudiante'
              }
              style={{ cursor: 'pointer' }}
            >
              <div className="sidebar-student-card__icon sidebar-student-card__icon--muted">
                <span className="material-symbols-outlined">person_search</span>
              </div>
              <div className="sidebar-student-card__info">
                <span className="sidebar-student-card__empty-title">Ningún estudiante</span>
                <span className="sidebar-student-card__empty-sub">
                  {isAulaIaMode ? 'Seleccionar en Aula IA →' : 'Seleccionar en Panel →'}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Student Avatar — solo visible cuando está contraído */}
        <div
          className={`sidebar-student-avatar ${activeStudent ? 'sidebar-student-avatar--active' : ''}`}
          title={
            activeStudent
              ? `${isAulaIaMode ? 'Estudiante en Aula IA' : 'Estudiante'}: ${activeStudentName}`
              : isAulaIaMode
                ? 'Ningún estudiante en Aula IA'
                : 'Ningún estudiante (Ir al Panel)'
          }
          onClick={handleStudentShortcutClick}
        >
          <span className="material-symbols-outlined">
            {activeStudent ? 'person' : 'person_search'}
          </span>
          {activeStudent && <span className="sidebar-student-card__dot" />}
        </div>

        {/* Main Navigation: cambia dinámicamente según el Apartado de la Suite */}
        {!isAulaIaMode ? (
          <div className="sidebar-nav">
            <div className="sidebar-section-label">APARTADO 1 · GESTIÓN</div>
            <a
              className={`nav-link nav-link-premium ${activeTab === mainItem.tab ? 'active' : ''}`}
              onClick={() => switchTab(mainItem.tab)}
              data-tooltip={mainItem.label}
            >
              <div className="nav-icon-box">{mainItem.icon}</div>
              <div className="nav-item-text">
                <span className="nav-item-title">{mainItem.label}</span>
                <span className="nav-item-subtitle">{mainItem.sub}</span>
              </div>
            </a>

            <div className="sidebar-section-label" style={{ marginTop: '8px' }}>
              EXPEDIENTE PIAR
            </div>
            <div className="sidebar-anexos-group">
              {anexoItems.map((item) => (
                <a
                  key={item.tab}
                  className={`nav-link nav-link-premium ${activeTab === item.tab ? 'active' : ''}`}
                  onClick={() => switchTab(item.tab)}
                  data-tooltip={item.label}
                >
                  <div className="nav-icon-box">{item.icon}</div>
                  <div className="nav-item-text">
                    <span className="nav-item-title">{item.label}</span>
                    <span className="nav-item-subtitle">{item.sub}</span>
                  </div>
                  {item.step && <span className="sidebar-step-pill">{item.step}</span>}
                </a>
              ))}
            </div>

            <div className="sidebar-section-label" style={{ marginTop: '8px' }}>
              DOCUMENTO FINAL
            </div>
            <a
              className={`nav-link nav-link-preview nav-link-preview-premium ${
                activeTab === previewItem.tab ? 'active' : ''
              }`}
              onClick={() => switchTab(previewItem.tab)}
              data-tooltip={previewItem.label}
            >
              <div className="nav-icon-box nav-icon-box--preview">{previewItem.icon}</div>
              <div className="nav-item-text">
                <span className="nav-item-title">{previewItem.label}</span>
                <span className="nav-item-subtitle">{previewItem.sub}</span>
              </div>
              <span className="material-symbols-outlined nav-preview-arrow">
                arrow_forward_ios
              </span>
            </a>
          </div>
        ) : (
          <div className="sidebar-nav">
            <div className="sidebar-section-label">APARTADO 2 · GESTIÓN</div>
            <a
              className={`nav-link nav-link-premium ${
                isAulaIaMode && activeIaSubTab === aulaUniversityItem.subTab ? 'active' : ''
              }`}
              onClick={() => {
                switchTab('tab-aula-ia');
                if (setActiveIaSubTab) setActiveIaSubTab(aulaUniversityItem.subTab);
              }}
              data-tooltip={aulaUniversityItem.label}
            >
              <div className="nav-icon-box">{aulaUniversityItem.icon}</div>
              <div className="nav-item-text">
                <span className="nav-item-title">{aulaUniversityItem.label}</span>
                <span className="nav-item-subtitle">{aulaUniversityItem.sub}</span>
              </div>
            </a>

            <a
              className={`nav-link nav-link-premium ${
                isAulaIaMode && activeIaSubTab === aulaCoursesItem.subTab ? 'active' : ''
              }`}
              onClick={() => {
                switchTab('tab-aula-ia');
                if (setActiveIaSubTab) setActiveIaSubTab(aulaCoursesItem.subTab);
              }}
              data-tooltip={aulaCoursesItem.label}
            >
              <div className="nav-icon-box">{aulaCoursesItem.icon}</div>
              <div className="nav-item-text">
                <span className="nav-item-title">{aulaCoursesItem.label}</span>
                <span className="nav-item-subtitle">{aulaCoursesItem.sub}</span>
              </div>
            </a>

            <div className="sidebar-section-label" style={{ marginTop: '8px' }}>
              AULA ADAPTATIVA IA
            </div>
            <div className="sidebar-anexos-group">
              {aulaIaItems.map((item) => {
                const isItemActive = isAulaIaMode && activeIaSubTab === item.subTab;
                return (
                  <a
                    key={item.subTab}
                    className={`nav-link nav-link-premium ${isItemActive ? 'active' : ''}`}
                    onClick={() => {
                      switchTab('tab-aula-ia');
                      if (setActiveIaSubTab) setActiveIaSubTab(item.subTab);
                    }}
                    data-tooltip={item.label}
                  >
                    <div className="nav-icon-box">{item.icon}</div>
                    <div className="nav-item-text">
                      <span className="nav-item-title">{item.label}</span>
                      <span className="nav-item-subtitle">{item.sub}</span>
                    </div>
                    {item.step && <span className="sidebar-step-pill">{item.step}</span>}
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Navigation */}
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
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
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
          {isSuperAdmin && (
            <a
              className={`footer-link ${activeTab === 'tab-admin' ? 'active' : ''}`}
              onClick={() => switchTab('tab-admin')}
              data-tooltip="Panel Admin"
            >
              <span className="material-symbols-outlined">settings</span>
              <span>Panel Admin</span>
            </a>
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
