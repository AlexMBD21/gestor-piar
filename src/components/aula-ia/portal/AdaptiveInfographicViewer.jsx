import { useEffect, useMemo, useRef, useState } from 'react';
import { useAulaIa } from '../../../context/AulaIaContext';
import { hydrateCoherentPackage } from '../../../lib/piarAiEngine';
import { speakTextSequence, stopSpeaking } from '../../../lib/speechHelper';
import { animateStaggerIn } from '../../../lib/motionCraft';

const MATERIAL_ICON_RE = /^[a-z0-9_]+$/i;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildIsolatedPrintHtml(infographic, subject, topic) {
  const safeTitle = escapeHtml(infographic.title || 'Infografía Visual de Apoyo');
  const safeSubtitle = escapeHtml(infographic.subtitle || '');
  const safeBadge = escapeHtml(infographic.conditionBadge || 'Apoyo Visual DUA');
  const safeKeyConcept = escapeHtml(infographic.keyConcept || '');
  const safeTakeaway = escapeHtml(infographic.takeaway || '');
  const safeSubject = escapeHtml(subject || '');
  const safeTopic = escapeHtml(topic || '');

  const flowHtml = (infographic.visualFlow || [])
    .map(
      (step, idx) => `
      <div class="pf-node">
        <span class="pf-num">${idx + 1}</span>
        <span class="pf-label">${escapeHtml(step)}</span>
      </div>`
    )
    .join('<span class="pf-arrow">→</span>');

  const sectionsHtml = (infographic.sections || [])
    .map((sec, idx) => {
      const num = sec.number || idx + 1;
      const unitPill = sec.unitRef ? `<span class="pf-unit">${escapeHtml(sec.unitRef)}</span>` : '';
      const bullets = (Array.isArray(sec.bulletPoints) ? sec.bulletPoints : [])
        .map((b) => `<li>${escapeHtml(b)}</li>`)
        .join('');
      const cue = sec.visualCue
        ? `<div class="pf-cue"><strong>Clave visual:</strong> ${escapeHtml(sec.visualCue)}</div>`
        : '';

      return `
      <article class="pf-card">
        <div class="pf-card-head">
          <span class="pf-card-num">${String(num).padStart(2, '0')}</span>
          ${unitPill}
        </div>
        <h3>${escapeHtml(sec.heading)}</h3>
        <p>${escapeHtml(sec.summary)}</p>
        ${bullets ? `<ul>${bullets}</ul>` : ''}
        ${cue}
      </article>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.45;
    }
    .pf-wrap { max-width: 900px; margin: 0 auto; }
    .pf-meta { font-size: 12px; color: #475569; margin-bottom: 6px; font-weight: 600; }
    .pf-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 10px;
    }
    h1 { margin: 0 0 6px; font-size: 24px; color: #0f172a; }
    .pf-sub { margin: 0 0 16px; color: #475569; font-size: 14px; }
    .pf-key {
      padding: 14px 16px;
      border-radius: 12px;
      background: #f0f9ff;
      border-left: 4px solid #2563eb;
      margin-bottom: 18px;
      font-size: 14px;
    }
    .pf-flow {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 18px;
      padding: 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
    }
    .pf-node {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      font-weight: 600;
    }
    .pf-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: #2563eb;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
    }
    .pf-arrow { color: #94a3b8; font-weight: 700; }
    .pf-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      margin-bottom: 18px;
    }
    .pf-card {
      padding: 14px;
      border-radius: 12px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      break-inside: avoid;
    }
    .pf-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .pf-card-num {
      font-size: 12px;
      font-weight: 800;
      color: #1d4ed8;
      background: #eff6ff;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .pf-unit {
      font-size: 11px;
      font-weight: 700;
      color: #6d28d9;
      background: #f5f3ff;
      border: 1px solid #ddd6fe;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .pf-card h3 { margin: 0 0 6px; font-size: 15px; }
    .pf-card p { margin: 0 0 8px; font-size: 13px; color: #334155; }
    .pf-card ul { margin: 0 0 8px; padding-left: 18px; font-size: 12.5px; color: #1e293b; }
    .pf-card li { margin-bottom: 3px; }
    .pf-cue {
      font-size: 12px;
      color: #0369a1;
      background: #f0f9ff;
      padding: 6px 8px;
      border-radius: 8px;
    }
    .pf-takeaway {
      padding: 14px 16px;
      border-radius: 12px;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
      font-size: 13.5px;
      break-inside: avoid;
    }
    @media print {
      body { padding: 10px; }
      .pf-grid { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>
  <main class="pf-wrap">
    ${safeSubject || safeTopic ? `<div class="pf-meta">${safeSubject}${safeSubject && safeTopic ? ' · ' : ''}${safeTopic}</div>` : ''}
    <span class="pf-badge">${safeBadge}</span>
    <h1>${safeTitle}</h1>
    ${safeSubtitle ? `<p class="pf-sub">${safeSubtitle}</p>` : ''}
    ${safeKeyConcept ? `<div class="pf-key"><strong>Idea central:</strong> ${safeKeyConcept}</div>` : ''}
    ${flowHtml ? `<div class="pf-flow">${flowHtml}</div>` : ''}
    <section class="pf-grid">${sectionsHtml}</section>
    ${safeTakeaway ? `<div class="pf-takeaway"><strong>Para recordar antes del examen:</strong> ${safeTakeaway}</div>` : ''}
  </main>
  <script>
    window.addEventListener('load', function () {
      window.setTimeout(function () { window.print(); }, 180);
    });
  </script>
</body>
</html>`;
}

export default function AdaptiveInfographicViewer({
  pkg,
  isMirrorPreview = false,
  compact = false,
  fullscreenButton = null,
  onStartQuiz = null
}) {
  const aulaContext = useAulaIa();
  const markInfographicViewed = aulaContext?.markInfographicViewed;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const gridRef = useRef(null);

  const infographic = useMemo(() => {
    const rawInfo = pkg?.infographic;
    const hasCompleteInfographic = Boolean(
      rawInfo &&
        typeof rawInfo === 'object' &&
        Array.isArray(rawInfo.sections) &&
        rawInfo.sections.length >= 3 &&
        Array.isArray(rawInfo.visualFlow) &&
        rawInfo.visualFlow.length > 0
    );
    if (hasCompleteInfographic) {
      return rawInfo;
    }
    const hydrated = hydrateCoherentPackage(pkg);
    return hydrated?.infographic || null;
  }, [pkg]);

  // Registrar telemetría al abrir el módulo completo en el portal estudiantil
  useEffect(() => {
    if (isMirrorPreview || compact || !pkg?.id) return;
    if (typeof markInfographicViewed === 'function') {
      markInfographicViewed(pkg.id);
    }
  }, [pkg?.id, isMirrorPreview, compact, markInfographicViewed]);

  // Detener narración al cambiar de paquete o desmontar
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [pkg?.id]);

  // Coreografía sutil GSAP en tarjetas numeradas (con cleanup y soporte reduced-motion)
  useEffect(() => {
    if (!gridRef.current || !infographic?.sections?.length) return undefined;
    return animateStaggerIn(gridRef.current, '.aia-infographic-section-card', {
      y: 10,
      duration: 0.34,
      stagger: 0.045
    });
  }, [pkg?.id, infographic?.sections?.length]);

  if (!infographic) return null;

  const sections = Array.isArray(infographic.sections) ? infographic.sections : [];
  const visualFlow = Array.isArray(infographic.visualFlow) ? infographic.visualFlow : [];

  const handleToggleSpeech = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }

    const parts = [
      infographic.title,
      infographic.subtitle,
      infographic.keyConcept ? `Idea central: ${infographic.keyConcept}` : '',
      ...sections.flatMap((sec, idx) => [
        `Bloque ${sec.number || idx + 1}: ${sec.heading}`,
        sec.summary,
        ...(Array.isArray(sec.bulletPoints) ? sec.bulletPoints : [])
      ]),
      infographic.takeaway ? `Para recordar: ${infographic.takeaway}` : ''
    ].filter(Boolean);

    speakTextSequence(parts, {
      rate: 0.96,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false)
    });
  };

  const handlePrintInfographic = () => {
    if (typeof window === 'undefined') return;
    const printWin = window.open('', '_blank', 'width=960,height=780');
    if (!printWin) return;
    const html = buildIsolatedPrintHtml(infographic, pkg?.subject, pkg?.topic);
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  const renderSectionIcon = (rawIcon) => {
    const clean = String(rawIcon || '').trim();
    if (!clean) {
      return (
        <span className="material-symbols-outlined aia-infographic-card-icon-glyph" aria-hidden="true">
          lightbulb
        </span>
      );
    }
    if (MATERIAL_ICON_RE.test(clean)) {
      return (
        <span className="material-symbols-outlined aia-infographic-card-icon-glyph" aria-hidden="true">
          {clean}
        </span>
      );
    }
    return (
      <span className="aia-infographic-card-icon-emoji" aria-hidden="true">
        {clean}
      </span>
    );
  };

  return (
    <div
      className={`aia-media-surface aia-infographic-surface ${compact ? 'is-compact' : ''}`}
      data-layout-style={infographic.layoutStyle || 'structured_steps'}
    >
      {/* Cabecera del módulo o barra compacta */}
      <div className="aia-media-header aia-infographic-topbar">
        <div className="aia-media-title-group">
          {!compact && <span className="aia-step-pill">PASO 03 · Infografía Adaptativa</span>}
          <span className="aia-infographic-condition-badge">
            <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
              accessibility_new
            </span>
            <span>{infographic.conditionBadge || 'Apoyo Visual DUA'}</span>
          </span>
        </div>

        <div className="aia-media-header-right aia-infographic-actions">
          <button
            type="button"
            className={`aia-tts-btn ${isSpeaking ? 'speaking' : ''}`}
            onClick={handleToggleSpeech}
            aria-label={isSpeaking ? 'Detener audio' : 'Escuchar infografía'}
            aria-pressed={isSpeaking}
          >
            <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
              {isSpeaking ? 'stop_circle' : 'volume_up'}
            </span>
            <span>{isSpeaking ? 'Detener audio' : 'Escuchar infografía'}</span>
          </button>

          <button
            type="button"
            className="aia-btn-secondary aia-infographic-print-btn"
            onClick={handlePrintInfographic}
            aria-label="Imprimir infografía"
          >
            <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
              print
            </span>
            <span>Imprimir infografía</span>
          </button>

          {!compact && fullscreenButton}
        </div>
      </div>

      {/* Lienzo visual de la infografía */}
      <div className="aia-infographic-canvas">
        <header className="aia-infographic-hero">
          <h3 className="aia-infographic-title">{infographic.title}</h3>
          {infographic.subtitle && (
            <p className="aia-infographic-subtitle">{infographic.subtitle}</p>
          )}
        </header>

        {/* Banner de Concepto Clave */}
        {infographic.keyConcept && (
          <section className="aia-infographic-key-banner" aria-label="Concepto central">
            <div className="aia-infographic-key-icon" aria-hidden="true">
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <div className="aia-infographic-key-copy">
              <span className="aia-infographic-key-kicker">Idea central del tema</span>
              <p>{infographic.keyConcept}</p>
            </div>
          </section>
        )}

        {/* Ruta visual conectada (SVG + CSS timeline) */}
        {visualFlow.length > 0 && (
          <section className="aia-infographic-flow" aria-label="Secuencia visual de estudio">
            <div className="aia-infographic-flow-label">
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                route
              </span>
              <span>Ruta de comprensión paso a paso</span>
            </div>
            <ol className="aia-infographic-flow-track">
              {visualFlow.map((stepLabel, idx) => (
                <li key={`flow-${idx}`} className="aia-infographic-flow-item">
                  <div className="aia-infographic-flow-node">
                    <span className="aia-infographic-flow-num aia-tabular">{idx + 1}</span>
                    <span className="aia-infographic-flow-text">{stepLabel}</span>
                  </div>
                  {idx < visualFlow.length - 1 && (
                    <svg
                      className="aia-infographic-flow-connector"
                      viewBox="0 0 28 16"
                      width="28"
                      height="16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M2 8H24M19 3L25 8L19 13"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Rejilla de bloques conceptuales numerados */}
        <section
          ref={gridRef}
          className="aia-infographic-sections-grid"
          aria-label="Bloques clave de la infografía"
        >
          {sections.map((sec, idx) => {
            const num = sec.number || idx + 1;
            const bullets = Array.isArray(sec.bulletPoints) ? sec.bulletPoints : [];
            return (
              <article key={`sec-${num}-${idx}`} className="aia-infographic-section-card">
                <div className="aia-infographic-card-top">
                  <div className="aia-infographic-card-badge-group">
                    <span className="aia-infographic-card-num aia-tabular">
                      {String(num).padStart(2, '0')}
                    </span>
                    <span className="aia-infographic-card-icon">{renderSectionIcon(sec.icon)}</span>
                  </div>
                  {sec.unitRef && (
                    <span className="aia-unit-ref-chip aia-infographic-unit-pill">
                      {sec.unitRef}
                    </span>
                  )}
                </div>

                <h4 className="aia-infographic-card-heading">{sec.heading}</h4>
                {sec.summary && <p className="aia-infographic-card-summary">{sec.summary}</p>}

                {bullets.length > 0 && (
                  <ul className="aia-infographic-card-bullets">
                    {bullets.map((point, bIdx) => (
                      <li key={`b-${bIdx}`}>{point}</li>
                    ))}
                  </ul>
                )}

                {sec.visualCue && (
                  <div className="aia-infographic-visual-cue">
                    <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                      visibility
                    </span>
                    <span>{sec.visualCue}</span>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* Tarjeta de cierre / Takeaway + CTA opcional hacia Mi Examen */}
        <footer className="aia-infographic-takeaway">
          <div className="aia-infographic-takeaway-body">
            <span className="aia-infographic-takeaway-icon" aria-hidden="true">
              <span className="material-symbols-outlined">tips_and_updates</span>
            </span>
            <div>
              <span className="aia-infographic-takeaway-kicker">Síntesis para recordar</span>
              <p>{infographic.takeaway}</p>
            </div>
          </div>

          {!compact && typeof onStartQuiz === 'function' && (
            <button
              type="button"
              className="aia-btn-primary aia-infographic-quiz-cta"
              onClick={onStartQuiz}
            >
              <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                quiz
              </span>
              <span>Ir a Mi Examen</span>
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
