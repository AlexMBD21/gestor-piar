import { useState, useEffect, useCallback } from 'react';

/**
 * Hook reutilizable para alternar pantalla completa (Fullscreen API con fallback CSS).
 */
export function useFullscreenToggle(targetRef, { fallbackToDocument = false } = {}) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = targetRef?.current || (fallbackToDocument ? document.documentElement : null);
    if (!el) return;

    // En móvil (<= 768px) usamos modo pantalla completa CSS fluida para evitar bloqueos
    // de scroll/entrada de la Fullscreen API nativa en navegadores móviles y emuladores.
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth <= 768;
    if (isMobileViewport && !document.fullscreenElement) {
      setIsFullscreen((prev) => !prev);
      return;
    }

    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
        return;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        return;
      }
    } catch {
      // Fallback CSS fullscreen si el navegador lo restringe
    }
    setIsFullscreen((prev) => !prev);
  }, [targetRef, fallbackToDocument]);

  return { isFullscreen, toggleFullscreen };
}
