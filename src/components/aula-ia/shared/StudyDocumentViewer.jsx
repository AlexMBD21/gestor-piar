import { useEffect, useState } from 'react';
import { formatBytesCompact } from '../../../lib/studyDocumentUtils';

function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(5, commaIdx);
    const base64Data = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^([^;]+)/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = window.atob(base64Data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export default function StudyDocumentViewer({
  doc = null,
  fallbackSummary = '',
  fallbackPreview = ''
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [blobUrl, setBlobUrl] = useState('');

  const isPdf = Boolean(
    doc && (doc.sourceType === 'file_pdf' || doc.mimeType === 'application/pdf')
  );
  const isImage = Boolean(
    doc && (doc.sourceType === 'file_image' || String(doc.mimeType || '').startsWith('image/'))
  );
  const rawUrl = doc?.fileDataUrl || '';

  useEffect(() => {
    if (!isPdf || !rawUrl) {
      setBlobUrl('');
      return undefined;
    }

    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('blob:')) {
      setBlobUrl(rawUrl);
      return undefined;
    }

    const blob = dataUrlToBlob(rawUrl);
    if (!blob || typeof URL?.createObjectURL !== 'function') {
      setBlobUrl(rawUrl);
      return undefined;
    }

    const created = URL.createObjectURL(blob);
    setBlobUrl(created);
    return () => {
      if (typeof URL?.revokeObjectURL === 'function') {
        URL.revokeObjectURL(created);
      }
    };
  }, [isPdf, rawUrl]);

  const textBody = String(doc?.textContent || fallbackPreview || '').trim();
  const titleLabel = doc?.fileName || 'Material de lectura';

  const handleCopyText = async () => {
    if (!textBody || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(textBody);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
  };

  const handleDownloadText = () => {
    if (!textBody || typeof URL?.createObjectURL !== 'function') return;
    const blob = new Blob([textBody], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = titleLabel.endsWith('.txt') ? titleLabel : `${titleLabel}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  };

  if (isPdf) {
    const pdfSrc = blobUrl || rawUrl;
    return (
      <div className="aia-doc-viewer">
        <div className="aia-doc-viewer-bar">
          <div className="aia-doc-viewer-meta">
            <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
              picture_as_pdf
            </span>
            <strong className="aia-doc-viewer-title">{titleLabel}</strong>
            {Number(doc?.sizeBytes) > 0 && (
              <span className="aia-doc-viewer-size aia-tabular">
                {formatBytesCompact(doc.sizeBytes)}
              </span>
            )}
          </div>

          {pdfSrc && (
            <div className="aia-doc-viewer-actions">
              <button
                type="button"
                className="aia-analysis-mini-btn is-ghost"
                onClick={() => setIsExpanded((prev) => !prev)}
              >
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                  {isExpanded ? 'close_fullscreen' : 'open_in_full'}
                </span>
                <span>{isExpanded ? 'Vista normal' : 'Ampliar'}</span>
              </button>
              <a
                href={pdfSrc}
                target="_blank"
                rel="noopener noreferrer"
                className="aia-analysis-mini-btn is-ghost"
              >
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                  open_in_new
                </span>
                <span>Abrir en pestaña</span>
              </a>
              <a
                href={pdfSrc}
                download={titleLabel}
                className="aia-analysis-mini-btn is-ghost"
              >
                <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                  download
                </span>
                <span>Descargar</span>
              </a>
            </div>
          )}
        </div>

        {pdfSrc ? (
          <iframe
            title={`Visor PDF: ${titleLabel}`}
            src={pdfSrc}
            className={`aia-doc-pdf-frame ${isExpanded ? 'is-expanded' : ''}`}
          />
        ) : (
          <div className="aia-doc-viewer-fallback">
            {fallbackSummary && <p className="aia-unit-reading-summary">{fallbackSummary}</p>}
            {fallbackPreview && <div className="aia-doc-text-reader">{fallbackPreview}</div>}
            <p className="aia-doc-viewer-note">
              El archivo PDF original permanece almacenado en el navegador del docente.
            </p>
          </div>
        )}
      </div>
    );
  }

  if (isImage && rawUrl) {
    return (
      <div className="aia-doc-viewer">
        <div className="aia-doc-viewer-bar">
          <div className="aia-doc-viewer-meta">
            <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
              image
            </span>
            <strong className="aia-doc-viewer-title">{titleLabel}</strong>
            {Number(doc?.sizeBytes) > 0 && (
              <span className="aia-doc-viewer-size aia-tabular">
                {formatBytesCompact(doc.sizeBytes)}
              </span>
            )}
          </div>
          <div className="aia-doc-viewer-actions">
            <a
              href={rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="aia-analysis-mini-btn is-ghost"
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                open_in_new
              </span>
              <span>Abrir</span>
            </a>
            <a
              href={rawUrl}
              download={titleLabel}
              className="aia-analysis-mini-btn is-ghost"
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                download
              </span>
              <span>Descargar</span>
            </a>
          </div>
        </div>
        <div className="aia-doc-image-wrap">
          <img src={rawUrl} alt={titleLabel} className="aia-doc-image-frame" />
        </div>
      </div>
    );
  }

  if (!textBody && !fallbackSummary) return null;

  return (
    <div className="aia-doc-viewer">
      <div className="aia-doc-viewer-bar">
        <div className="aia-doc-viewer-meta">
          <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
            description
          </span>
          <strong className="aia-doc-viewer-title">{titleLabel}</strong>
          {textBody && (
            <span className="aia-doc-viewer-size aia-tabular">
              {textBody.length} caracteres
            </span>
          )}
        </div>
        {textBody && (
          <div className="aia-doc-viewer-actions">
            <button
              type="button"
              className="aia-analysis-mini-btn is-ghost"
              onClick={handleCopyText}
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copiado ✓' : 'Copiar texto'}</span>
            </button>
            <button
              type="button"
              className="aia-analysis-mini-btn is-ghost"
              onClick={handleDownloadText}
            >
              <span className="material-symbols-outlined aia-icon-15" aria-hidden="true">
                download
              </span>
              <span>Descargar .txt</span>
            </button>
          </div>
        )}
      </div>

      {fallbackSummary && !doc?.textContent && (
        <p className="aia-unit-reading-summary">{fallbackSummary}</p>
      )}
      {textBody && <div className="aia-doc-text-reader">{textBody}</div>}
    </div>
  );
}
