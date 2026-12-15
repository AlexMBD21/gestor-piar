import { useCallback, useEffect, useRef, useState } from 'react';

const ANEXO_OPTIONS = [
  { tab: 'tab-anexo1', num: '01', label: 'Anexo 1', sub: 'Info General', icon: 'description' },
  { tab: 'tab-anexo2', num: '02', label: 'Anexo 2', sub: 'Plan PIAR', icon: 'assignment' },
  { tab: 'tab-anexo3', num: '03', label: 'Anexo 3', sub: 'Acta Acuerdo', icon: 'handshake' }
];

const AULA_IA_NAV_ITEMS = [
  { subTab: 'ia-university', icon: 'groups', label: 'Estud.' },
  { subTab: 'ia-courses', icon: 'menu_book', label: 'Cursos' },
  { subTab: 'ia-studio', icon: 'auto_awesome', label: 'Estudio' },
  { subTab: 'ia-mirror', icon: 'school', label: 'Espejo' },
  { subTab: 'ia-analytics', icon: 'monitoring', label: 'Datos' }
];

const JELLY_CLOSE_MS = 300;

export default function MobileBottomNav({
  activeTab,
  switchTab,
  activeIaSubTab,
  setActiveIaSubTab,
  onSwitchSuiteMode,
  isSuperAdmin
}) {
  const [popoverState, setPopoverState] = useState('closed'); // 'closed' | 'open' | 'closing'
  const closeTimerRef = useRef(null);

  const anexosOpen = popoverState === 'open';
  const isAulaIaMode = activeTab === 'tab-aula-ia';
  const activeAnexo = ANEXO_OPTIONS.find((opt) => opt.tab === activeTab) || null;
  const isAnexoActive = Boolean(activeAnexo);

  const openPopover = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPopoverState('open');
  }, []);

  const closePopover = useCallback(() => {
    setPopoverState((prev) => {
      if (prev !== 'open') return prev;
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        setPopoverState('closed');
        closeTimerRef.current = null;
      }, JELLY_CLOSE_MS);
      return 'closing';
    });
  }, []);

  const togglePopover = () => {
    if (popoverState === 'open') closePopover();
    else openPopover();
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Cerrar popover al cambiar de pestaña o presionar Escape
  useEffect(() => {
    closePopover();
  }, [activeTab, activeIaSubTab, closePopover]);

  useEffect(() => {
    if (!anexosOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closePopover();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anexosOpen, closePopover]);

  const handleSelectAnexo = (tab) => {
    closePopover();
    switchTab(tab);
  };

  return (
    <>
      {/* Overlay transparente para cerrar el dock flotante al tocar fuera */}
      {popoverState !== 'closed' && (
        <div
          className={`mobile-anexo-backdrop no-print ${popoverState === 'closing' ? 'is-closing' : ''}`}
          onClick={closePopover}
          aria-hidden="true"
        />
      )}

      {/* Dock flotante de los 3 Anexos encima de la barra móvil */}
      <div
        className={`mobile-anexo-popover no-print ${
          popoverState === 'open'
            ? 'is-open'
            : popoverState === 'closing'
              ? 'is-closing'
              : ''
        }`}
        role="menu"
        aria-label="Seleccionar Anexo PIAR"
        aria-hidden={!anexosOpen}
      >
        <div className="mobile-anexo-popover-grid">
          {ANEXO_OPTIONS.map((opt, idx) => {
            const isCurrent = activeTab === opt.tab;
            return (
              <button
                key={opt.tab}
                type="button"
                role="menuitem"
                className={`mobile-anexo-pill ${isCurrent ? 'active' : ''}`}
                style={{ '--pill-i': idx }}
                onClick={() => handleSelectAnexo(opt.tab)}
                tabIndex={anexosOpen ? 0 : -1}
              >
                <span className="mobile-anexo-pill-top">
                  <span className="material-symbols-outlined">{opt.icon}</span>
                  <span className="mobile-anexo-pill-num aia-tabular">{opt.num}</span>
                </span>
                <strong className="mobile-anexo-pill-title">{opt.label}</strong>
                <span className="mobile-anexo-pill-sub">{opt.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Barra inferior contextual (4–5 botones cómodos incluso en 320px) */}
      <nav className="mobile-bottom-nav mobile-bottom-nav--v2 no-print" aria-label="Navegación móvil">
        {!isAulaIaMode ? (
          <>
            <button
              type="button"
              className={`mobile-bottom-nav__item ${activeTab === 'tab-dashboard' ? 'active' : ''}`}
              onClick={() => switchTab('tab-dashboard')}
            >
              <div className="mobile-bottom-nav__icon-box">
                <span className="material-symbols-outlined">dashboard</span>
              </div>
              <span className="mobile-bottom-nav__label">Inicio</span>
            </button>

            <button
              type="button"
              className={`mobile-bottom-nav__item ${isAnexoActive || anexosOpen ? 'active' : ''} ${anexosOpen ? 'is-popover-open' : ''}`}
              onClick={togglePopover}
              aria-expanded={anexosOpen}
              aria-haspopup="menu"
            >
              <div className="mobile-bottom-nav__icon-box">
                <span className="material-symbols-outlined">
                  {activeAnexo ? activeAnexo.icon : 'folder_open'}
                </span>
                {activeAnexo && (
                  <span className="mobile-anexo-mini-badge aia-tabular">
                    {activeAnexo.num.slice(1)}
                  </span>
                )}
              </div>
              <span className="mobile-bottom-nav__label">
                {activeAnexo ? activeAnexo.label : 'Anexos'}
              </span>
            </button>

            <button
              type="button"
              className={`mobile-bottom-nav__item ${activeTab === 'tab-preview' ? 'active' : ''}`}
              onClick={() => switchTab('tab-preview')}
            >
              <div className="mobile-bottom-nav__icon-box">
                <span className="material-symbols-outlined">visibility</span>
              </div>
              <span className="mobile-bottom-nav__label">Vista</span>
            </button>

            {isSuperAdmin && (
              <button
                type="button"
                className={`mobile-bottom-nav__item ${activeTab === 'tab-admin' ? 'active' : ''}`}
                onClick={() => switchTab('tab-admin')}
              >
                <div className="mobile-bottom-nav__icon-box">
                  <span className="material-symbols-outlined">settings</span>
                </div>
                <span className="mobile-bottom-nav__label">Admin</span>
              </button>
            )}

            <button
              type="button"
              className="mobile-bottom-nav__item mobile-bottom-nav__item--suite"
              onClick={() => onSwitchSuiteMode('aula')}
            >
              <div className="mobile-bottom-nav__icon-box">
                <span className="material-symbols-outlined">psychology</span>
              </div>
              <span className="mobile-bottom-nav__label">Aula IA</span>
            </button>
          </>
        ) : (
          <>
            {AULA_IA_NAV_ITEMS.map((item) => {
              const isItemActive = activeIaSubTab === item.subTab;
              return (
                <button
                  key={item.subTab}
                  type="button"
                  className={`mobile-bottom-nav__item ${isItemActive ? 'active' : ''}`}
                  onClick={() => setActiveIaSubTab(item.subTab)}
                >
                  <div className="mobile-bottom-nav__icon-box">
                    <span className="material-symbols-outlined">{item.icon}</span>
                  </div>
                  <span className="mobile-bottom-nav__label">{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              className="mobile-bottom-nav__item mobile-bottom-nav__item--suite"
              onClick={() => onSwitchSuiteMode('piar')}
            >
              <div className="mobile-bottom-nav__icon-box">
                <span className="material-symbols-outlined">assignment_return</span>
              </div>
              <span className="mobile-bottom-nav__label">PIAR</span>
            </button>
          </>
        )}
      </nav>
    </>
  );
}
