import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { prefersReducedMotion } from '../../lib/motionCraft';

const IDLE_HIDE_MS = 1800;

export default function ScrollToTop() {
  const { pathname } = useLocation();
  const [isVisible, setIsVisible] = useState(false);
  const hideTimerRef = useRef(null);
  const isInteractingRef = useRef(false);

  useEffect(() => {
    const clearHideTimer = () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };

    const scheduleAutoHide = () => {
      clearHideTimer();
      hideTimerRef.current = setTimeout(() => {
        if (!isInteractingRef.current) {
          setIsVisible(false);
        }
      }, IDLE_HIDE_MS);
    };

    const getCurrentScrollTop = () => {
      const viewport = document.querySelector(
        '.main-scroll-viewport, .aia-student-scroll-viewport'
      );
      const vpScroll = viewport ? viewport.scrollTop : 0;
      const winScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
      return Math.max(vpScroll, winScroll);
    };

    const handleScroll = () => {
      if (getCurrentScrollTop() > 260) {
        setIsVisible(true);
        scheduleAutoHide();
      } else {
        clearHideTimer();
        setIsVisible(false);
      }
    };

    setIsVisible(false);
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });

    return () => {
      clearHideTimer();
      window.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [pathname]);

  const handleInteractionStart = () => {
    isInteractingRef.current = true;
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const handleInteractionEnd = () => {
    isInteractingRef.current = false;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (!isInteractingRef.current) {
        setIsVisible(false);
      }
    }, IDLE_HIDE_MS);
  };

  const scrollToTop = () => {
    const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
    window.scrollTo({ top: 0, behavior });

    const viewport = document.querySelector(
      '.main-scroll-viewport, .aia-student-scroll-viewport'
    );
    if (viewport) {
      viewport.scrollTo({ top: 0, behavior });
    }

    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
      mainContent.scrollTo({ top: 0, behavior });
    }
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      onMouseEnter={handleInteractionStart}
      onMouseLeave={handleInteractionEnd}
      onFocus={handleInteractionStart}
      onBlur={handleInteractionEnd}
      className={`scroll-to-top no-print ${isVisible ? 'is-visible' : ''}`}
      title="Subir al inicio"
      aria-label="Subir al inicio"
      aria-hidden={!isVisible}
      tabIndex={isVisible ? 0 : -1}
    >
      <span className="material-symbols-outlined scroll-to-top-icon" aria-hidden="true">
        arrow_upward
      </span>
    </button>
  );
}
