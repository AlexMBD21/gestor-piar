import { useRef, useLayoutEffect, useEffect, useState, useCallback } from 'react';
import { STUDENT_AREAS } from '../../../lib/studentUtils';

const AREA_OPTIONS = [
  { id: STUDENT_AREAS.SCHOOL, label: 'Colegio', icon: 'domain', tone: 'is-piar' },
  { id: STUDENT_AREAS.UNIVERSITY, label: 'Universidad', icon: 'school', tone: 'is-uni' }
];

export default function OriginFilterSwitch({
  value = STUDENT_AREAS.SCHOOL,
  onChange,
  counts = { school: 0, university: 0 },
  eyebrow = 'ÁREA ACADÉMICA',
  showEyebrow = true,
  labels = null,
  ariaLabel = 'Seleccionar área académica'
}) {
  const trackRef = useRef(null);
  const btnRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });
  const [canAnimate, setCanAnimate] = useState(false);

  const normalizedValue =
    value === STUDENT_AREAS.UNIVERSITY ? STUDENT_AREAS.UNIVERSITY : STUDENT_AREAS.SCHOOL;

  const schoolCount = counts?.school ?? counts?.piar ?? 0;
  const universityCount = counts?.university ?? 0;

  const measure = useCallback(() => {
    const track = trackRef.current;
    const activeBtn = btnRefs.current[normalizedValue];
    if (!track || !activeBtn) return;
    const trackRect = track.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    if (trackRect.width <= 0 || btnRect.width <= 0) return;
    setIndicator({
      left: Math.round(btnRect.left - trackRect.left),
      width: Math.round(btnRect.width),
      ready: true
    });
  }, [normalizedValue]);

  useLayoutEffect(() => {
    measure();
    const handleResize = () => measure();
    window.addEventListener('resize', handleResize);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && trackRef.current) {
      observer = new ResizeObserver(() => measure());
      observer.observe(trackRef.current);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      if (observer) observer.disconnect();
    };
  }, [measure, schoolCount, universityCount]);

  useEffect(() => {
    if (!indicator.ready || canAnimate) return undefined;
    const rafId = window.requestAnimationFrame(() => setCanAnimate(true));
    return () => window.cancelAnimationFrame(rafId);
  }, [indicator.ready, canAnimate]);

  const activeTone =
    AREA_OPTIONS.find((opt) => opt.id === normalizedValue)?.tone || 'is-piar';

  return (
    <div className="aia-origin-filter-wrap">
      {showEyebrow && eyebrow && (
        <span className="aia-context-eyebrow aia-origin-eyebrow">{eyebrow}</span>
      )}
      <div
        ref={trackRef}
        className="aia-origin-segmented"
        role="tablist"
        aria-label={ariaLabel}
      >
        {indicator.ready && (
          <span
            className={`aia-origin-seg-indicator ${activeTone} ${canAnimate ? 'is-animated' : ''}`}
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`
            }}
            aria-hidden="true"
          />
        )}

        {AREA_OPTIONS.map((opt) => {
          const isActive = normalizedValue === opt.id;
          const count = opt.id === STUDENT_AREAS.UNIVERSITY ? universityCount : schoolCount;
          const optionLabel = labels?.[opt.id] || opt.label;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                btnRefs.current[opt.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`aia-origin-seg-btn ${opt.tone} ${isActive ? 'active' : ''}`}
              onClick={() => onChange && onChange(opt.id)}
              title={`Ver ${optionLabel} (${count})`}
            >
              <span className="material-symbols-outlined aia-origin-seg-icon" aria-hidden="true">
                {opt.icon}
              </span>
              <span>{optionLabel}</span>
              <span className="aia-origin-seg-count aia-tabular">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
