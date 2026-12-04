import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Menú desplegable de acciones (⋮) con posicionamiento inteligente por Portal.
 * Detecta automáticamente el espacio disponible arriba/abajo (respetando la barra
 * inferior móvil) y evita recortes horizontales incluso en 320px.
 */
export default function ActionMenu({
  isOpen,
  onToggle,
  onClose,
  items = [],
  ariaLabel = 'Más acciones'
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [coords, setCoords] = useState(null);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !menuRef.current) {
      setCoords(null);
      return;
    }

    const rect = triggerRef.current.getBoundingClientRect();
    const menuW = menuRef.current.offsetWidth || 180;
    const menuH = menuRef.current.offsetHeight || items.length * 40 + 16;

    const isMobile = window.innerWidth <= 768;
    const topSafe = isMobile ? 60 : 12;
    const bottomSafe = isMobile ? 84 : 14;

    const spaceBelow = window.innerHeight - bottomSafe - rect.bottom;
    const spaceAbove = rect.top - topSafe;

    const openUpward = spaceBelow < menuH + 8 && spaceAbove > spaceBelow;
    const rawTop = openUpward ? rect.top - menuH - 6 : rect.bottom + 6;
    const top = Math.max(
      topSafe,
      Math.min(rawTop, window.innerHeight - bottomSafe - menuH)
    );

    const rawLeft = rect.right - menuW;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuW - 8));

    setCoords({
      top,
      left,
      origin: openUpward ? 'bottom right' : 'top right'
    });
  }, [isOpen, items.length]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    const onScrollOrResize = () => onClose();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, { capture: true });
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isOpen, onClose]);

  return (
    <div
      className="sc-more-wrapper"
      style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`sc-btn-more ${isOpen ? 'active' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        title="Más acciones"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
          more_vert
        </span>
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="sc-dropdown sc-dropdown--portal"
            role="menu"
            style={{
              position: 'fixed',
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              right: 'auto',
              bottom: 'auto',
              marginTop: 0,
              zIndex: 1050,
              transformOrigin: coords?.origin || 'top right',
              visibility: coords ? 'visible' : 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className={`sc-dropdown-item ${item.danger ? 'sc-dropdown-item-danger' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                  item.onClick();
                }}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                  {item.icon}
                </span>
                {item.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
