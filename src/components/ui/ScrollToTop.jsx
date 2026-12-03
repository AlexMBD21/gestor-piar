import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { prefersReducedMotion } from '../../lib/motionCraft';

export default function ScrollToTop() {
  const { pathname } = useLocation();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const getCurrentScrollTop = () => {
      const viewport = document.querySelector(
        '.main-scroll-viewport, .aia-student-scroll-viewport'
      );
      const vpScroll = viewport ? viewport.scrollTop : 0;
      const winScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
      return Math.max(vpScroll, winScroll);
    };

    const toggleVisibility = () => {
      setIsVisible(getCurrentScrollTop() > 260);
    };

    toggleVisibility();
    window.addEventListener('scroll', toggleVisibility, { passive: true, capture: true });

    return () => {
      window.removeEventListener('scroll', toggleVisibility, { capture: true });
    };
  }, [pathname]);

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
