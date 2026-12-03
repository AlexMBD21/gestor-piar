import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const CLOSE_DURATION_MS = 310;

/**
 * Panel lateral derecho reutilizable (Right Edge-Docked Sheet).
 * Maneja Portal, animación GPU de entrada/salida (derecha <-> izquierda con contracción),
 * cierre por Escape y clic en velo, y protección cuando hay una acción en curso (busy).
 */
export default function RightDrawer({
  isOpen,
  onClose,
  titleId,
  eyebrow,
  title,
  icon,
  width = '420px',
  busy = false,
  sheetClassName = '',
  children,
  footer = null,
  onAfterOpen
}) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const closeTimerRef = useRef(null);
  const isClosingRef = useRef(false);
  const onAfterOpenRef = useRef(onAfterOpen);

  useEffect(() => {
    onAfterOpenRef.current = onAfterOpen;
  }, [onAfterOpen]);

  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      isClosingRef.current = false;
      setMounted(true);

      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setVisible(true);
        });
      });

      const afterOpenTimer = setTimeout(() => {
        onAfterOpenRef.current?.();
      }, 220);

      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
        clearTimeout(afterOpenTimer);
      };
    }

    if (mounted && !isClosingRef.current) {
      setVisible(false);
      closeTimerRef.current = setTimeout(() => {
        setMounted(false);
      }, CLOSE_DURATION_MS);
    }

    return undefined;
  }, [isOpen, mounted]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (busy || isClosingRef.current) return;
    isClosingRef.current = true;
    setVisible(false);

    closeTimerRef.current = setTimeout(() => {
      isClosingRef.current = false;
      setMounted(false);
      onClose?.();
    }, CLOSE_DURATION_MS);
  }, [busy, onClose]);

  useEffect(() => {
    if (!mounted) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mounted, requestClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className={`student-drawer-backdrop ${visible ? 'is-open' : ''}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <aside
        className={`student-drawer-sheet ${sheetClassName}`.trim()}
        style={{ '--drawer-width': width }}
      >
        <div className="student-drawer-edge-handle" aria-hidden="true" />

        <div className="student-drawer-header">
          <div className="student-drawer-title-group">
            {icon && (
              <span className="student-drawer-icon" aria-hidden="true">
                <span className="material-symbols-outlined">{icon}</span>
              </span>
            )}
            <div className="student-drawer-heading">
              {eyebrow && <span className="student-drawer-eyebrow">{eyebrow}</span>}
              <h3 id={titleId}>{title}</h3>
            </div>
          </div>
          <button
            type="button"
            className="student-drawer-close"
            onClick={requestClose}
            disabled={busy}
            aria-label="Cerrar panel"
            title="Cerrar (Esc)"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="student-drawer-content-slot">{children}</div>

        {footer && <div className="student-drawer-footer">{footer}</div>}
      </aside>
    </div>,
    document.body
  );
}
