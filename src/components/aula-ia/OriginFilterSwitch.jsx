import { useRef, useLayoutEffect, useState, useCallback } from 'react';

const FILTER_OPTIONS = [
  { id: 'all', label: 'Todos', icon: 'apps', tone: 'is-all' },
  { id: 'piar', label: 'PIAR', icon: 'assignment', tone: 'is-piar' },
  { id: 'university', label: 'Univ.', icon: 'school', tone: 'is-uni' }
];

export default function OriginFilterSwitch({
  value = 'all',
  onChange,
  counts = { all: 0, piar: 0, university: 0 }
}) {
  const trackRef = useRef(null);
  const btnRefs = useRef({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const measure = useCallback(() => {
    const track = trackRef.current;
    const activeBtn = btnRefs.current[value];
    if (!track || !activeBtn) return;
    const trackRect = track.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    setIndicator({
      left: Math.round(btnRect.left - trackRect.left),
      width: Math.round(btnRect.width),
      ready: true
    });
  }, [value]);

  useLayoutEffect(() => {
    measure();
    const handleResize = () => measure();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [measure, counts.all, counts.piar, counts.university]);

  const activeTone =
    FILTER_OPTIONS.find((opt) => opt.id === value)?.tone || 'is-all';

  return (
    <div className="aia-origin-filter-wrap">
      <span className="aia-context-eyebrow aia-origin-eyebrow">FILTRAR LISTADO</span>
      <div
        ref={trackRef}
        className="aia-origin-segmented"
        role="tablist"
        aria-label="Filtrar estudiantes por origen"
      >
        {indicator.ready && (
          <span
            className={`aia-origin-seg-indicator ${activeTone}`}
            style={{
              width: `${indicator.width}px`,
              transform: `translate3d(${indicator.left}px, 0, 0)`
            }}
            aria-hidden="true"
          />
        )}

        {FILTER_OPTIONS.map((opt) => {
          const isActive = value === opt.id;
          const count = counts[opt.id] ?? 0;
          const isEmptyGroup = opt.id !== 'all' && count === 0;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                btnRefs.current[opt.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={isEmptyGroup}
              className={`aia-origin-seg-btn ${opt.tone} ${isActive ? 'active' : ''}`}
              onClick={() => onChange && onChange(opt.id)}
              title={
                isEmptyGroup
                  ? `No hay estudiantes en ${opt.label}`
                  : `Mostrar ${opt.label === 'Univ.' ? 'estudiantes universitarios' : opt.label.toLowerCase()} (${count})`
              }
            >
              <span className="material-symbols-outlined aia-origin-seg-icon" aria-hidden="true">
                {opt.icon}
              </span>
              <span>{opt.label}</span>
              <span className="aia-origin-seg-count aia-tabular">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
