import { useState, useEffect, useRef } from 'react';
import {
  generateRandomPin,
  getStudentCredential,
  normalizePin,
  normalizeStudentDoc,
  saveStudentCredential
} from '../../../lib/studentAccessService';
import { isUniversityRecord } from '../../../lib/studentUtils';
import RightDrawer from '../../ui/RightDrawer';

export default function StudentAccessModal({
  isOpen,
  onClose,
  student,
  studentPiar,
  profile,
  onSaved
}) {
  const targetStudent = student || studentPiar || null;
  const studentId = targetStudent?.id || '';
  const isUniversity = Boolean(profile?.isUniversity || isUniversityRecord(targetStudent));

  const defaultDoc = normalizeStudentDoc(
    profile?.numeroIdentificacion ||
      targetStudent?.document_number ||
      targetStudent?.profile_data?.numeroIdentificacion ||
      targetStudent?.data?.universityProfile?.numeroIdentificacion ||
      targetStudent?.data?.anexo1?.estudiante?.numeroIdentificacion ||
      ''
  );

  const [studentDoc, setStudentDoc] = useState(defaultDoc);
  const [accessPin, setAccessPin] = useState(() => generateRandomPin(4));
  const [isActive, setIsActive] = useState(true);
  const [lastLoginAt, setLastLoginAt] = useState(null);
  const [hasExisting, setHasExisting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !studentId) return undefined;
    let active = true;
    setLoading(true);
    setFeedback(null);
    setCopied(false);

    getStudentCredential(studentId).then((cred) => {
      if (!active) return;
      if (cred) {
        setHasExisting(true);
        setStudentDoc(cred.studentDoc || defaultDoc);
        setAccessPin(cred.accessPin || generateRandomPin(4));
        setIsActive(Boolean(cred.isActive));
        setLastLoginAt(cred.lastLoginAt || null);
      } else {
        setHasExisting(false);
        setStudentDoc(defaultDoc);
        setAccessPin(generateRandomPin(4));
        setIsActive(true);
        setLastLoginAt(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [isOpen, studentId, defaultDoc]);

  const studentName =
    profile?.nombreCompleto ||
    targetStudent?.full_name ||
    targetStudent?.nombre ||
    [targetStudent?.profile_data?.nombres, targetStudent?.profile_data?.apellidos]
      .filter(Boolean)
      .join(' ')
      .trim() ||
    'Estudiante';

  const rawGrade =
    profile?.grado ||
    targetStudent?.academic_label ||
    targetStudent?.profile_data?.grado ||
    targetStudent?.grado ||
    '';

  const gradeLabel = isUniversity
    ? rawGrade || 'Universitario'
    : rawGrade
      ? /^grado\b/i.test(rawGrade) || /^transici[oó]n$/i.test(rawGrade)
        ? rawGrade
        : `Grado ${rawGrade}`
      : 'Grado —';

  const handleCopyCredentials = async () => {
    if (!studentDoc || !accessPin) return;
    const payload = `Documento: ${studentDoc} | PIN: ${accessPin}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
      } else {
        const ta = document.createElement('textarea');
        ta.value = payload;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ type: 'error', text: 'No se pudo copiar al portapapeles.' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!studentId) return;
    setSaving(true);
    setFeedback(null);

    const result = await saveStudentCredential({
      studentId,
      studentDoc,
      accessPin,
      isActive,
      studentName,
      studentGrade: rawGrade,
      studentArea: isUniversity ? 'university' : 'school'
    });

    setSaving(false);

    if (!result.ok) {
      setFeedback({
        type: 'error',
        code: result.code || null,
        text: result.error || 'No se pudo guardar el acceso.'
      });
      return;
    }

    setHasExisting(true);
    setFeedback({
      type: result.warning ? 'warning' : 'ok',
      text: result.warning
        ? result.warning
        : `Cuenta ${isActive ? 'activa' : 'pausada'} y sincronizada correctamente.`
    });

    if (onSaved) onSaved(result.credential);
  };

  return (
    <RightDrawer
      isOpen={Boolean(isOpen && targetStudent)}
      onClose={onClose}
      titleId="aia-student-access-title"
      eyebrow="PORTAL ESTUDIANTE · AULA IA"
      title="Acceso al Aula"
      icon="key"
      width="430px"
      busy={saving}
    >
      {loading ? (
        <div
          className="student-drawer-body aia-skel-access-modal"
          role="status"
          aria-live="polite"
          aria-label="Cargando configuración de acceso"
        >
          <span className="aia-skel" style={{ width: '100%', height: '58px', borderRadius: '12px' }} />
          <div className="aia-skel-field">
            <span className="aia-skel" style={{ width: '58%', height: '13px' }} />
            <span className="aia-skel" style={{ width: '100%', height: '40px', borderRadius: '10px' }} />
          </div>
          <div className="aia-skel-field">
            <span className="aia-skel" style={{ width: '46%', height: '13px' }} />
            <div style={{ display: 'flex', gap: '10px' }}>
              <span className="aia-skel" style={{ flex: 1, height: '40px', borderRadius: '10px' }} />
              <span className="aia-skel" style={{ width: '116px', height: '40px', borderRadius: '10px' }} />
            </div>
          </div>
          <span className="aia-skel" style={{ width: '100%', height: '56px', borderRadius: '12px' }} />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="student-drawer-form">
          <div className="student-drawer-body" style={{ gap: '14px' }}>
            {/* Ficha editorial del estudiante (sin ícono redundante, nombre completo y estado claro) */}
            <div className="aia-access-student-card student-drawer-stagger" style={{ '--stagger-i': 0 }}>
              <div className="aia-access-student-card-top">
                <span className="aia-access-student-area">
                  {isUniversity ? 'Estudiante · Universidad' : 'Estudiante · Colegio'}
                </span>
                <span
                  className={`aia-access-status-pill ${
                    !hasExisting
                      ? 'is-unassigned'
                      : isActive
                        ? 'is-active'
                        : 'is-paused'
                  }`}
                >
                  <span className="aia-access-status-dot" aria-hidden="true" />
                  <span>
                    {!hasExisting
                      ? 'Sin acceso'
                      : isActive
                        ? 'Cuenta activa'
                        : 'Acceso pausado'}
                  </span>
                </span>
              </div>
              <strong className="aia-access-student-name">{studentName}</strong>
              {gradeLabel && (
                <div className="aia-access-student-meta">{gradeLabel}</div>
              )}
            </div>

            <div className="aia-access-field student-drawer-stagger" style={{ '--stagger-i': 1 }}>
              <label htmlFor="aia-access-doc">
                {isUniversity
                  ? 'Documento del estudiante (CC / TI)'
                  : 'Documento del estudiante (TI / RC)'}
              </label>
              <div className="aia-access-input-wrap">
                <span className="material-symbols-outlined aia-access-input-icon" aria-hidden="true">
                  badge
                </span>
                <input
                  id="aia-access-doc"
                  type="text"
                  className="aia-access-input aia-tabular"
                  value={studentDoc}
                  onChange={(e) => {
                    setStudentDoc(normalizeStudentDoc(e.target.value));
                    if (feedback?.code === 'DUPLICATE_DOC') setFeedback(null);
                  }}
                  aria-invalid={feedback?.code === 'DUPLICATE_DOC' ? 'true' : undefined}
                  placeholder="Ej. 1065987234"
                  required
                />
              </div>
              <small>Usado para ingresar al Portal del Estudiante.</small>
            </div>

            <div className="aia-access-field student-drawer-stagger" style={{ '--stagger-i': 2 }}>
              <label htmlFor="aia-access-pin">PIN de acceso (4 a 6 dígitos)</label>
              <div className="aia-access-pin-row">
                <div className="aia-access-input-wrap aia-access-pin-wrap">
                  <span className="material-symbols-outlined aia-access-input-icon" aria-hidden="true">
                    pin
                  </span>
                  <input
                    id="aia-access-pin"
                    type="text"
                    inputMode="numeric"
                    className="aia-access-input aia-tabular aia-access-pin-input"
                    value={accessPin}
                    onChange={(e) => setAccessPin(normalizePin(e.target.value))}
                    placeholder="4829"
                    minLength={4}
                    maxLength={6}
                    required
                  />
                </div>
                <button
                  type="button"
                  className="aia-btn-secondary aia-access-gen-btn"
                  onClick={() => setAccessPin(generateRandomPin(4))}
                  title="Generar un nuevo PIN aleatorio de 4 dígitos"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                    casino
                  </span>
                  <span>Generar</span>
                </button>
              </div>
            </div>

            <label
              className={`aia-access-toggle-row student-drawer-stagger ${isActive ? 'is-on' : ''}`}
              style={{ '--stagger-i': 3 }}
            >
              <span className="aia-access-toggle-copy">
                <strong>Acceso activo</strong>
                <small>
                  {isActive
                    ? 'Puede ingresar y ver sus materias publicadas.'
                    : 'Acceso pausado temporalmente.'}
                </small>
              </span>
              <span className="aia-switch">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span className="aia-switch-track" aria-hidden="true">
                  <span className="aia-switch-thumb" />
                </span>
              </span>
            </label>

            {lastLoginAt && (
              <div className="aia-access-meta-note">
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                  schedule
                </span>
                <span>
                  Último ingreso:{' '}
                  <strong>{new Date(lastLoginAt).toLocaleString('es-CO')}</strong>
                </span>
              </div>
            )}

            {feedback && (
              <div
                className={`aia-access-feedback ${feedback.type}`}
                role={feedback.type === 'error' ? 'alert' : 'status'}
                style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}
              >
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                  style={{ fontSize: '18px', flexShrink: 0, marginTop: '1px' }}
                >
                  {feedback.type === 'error'
                    ? 'error'
                    : feedback.type === 'warning'
                      ? 'warning'
                      : 'check_circle'}
                </span>
                <span>{feedback.text}</span>
              </div>
            )}
          </div>

          <div className="student-drawer-footer" style={{ gap: '10px' }}>
            <button
              type="button"
              className={`aia-btn-secondary aia-access-copy-btn ${copied ? 'is-copied' : ''}`}
              onClick={handleCopyCredentials}
              disabled={!studentDoc || !accessPin}
              title="Copiar documento y PIN para compartir con la familia"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
            <button
              type="submit"
              className="aia-btn-success"
              disabled={saving}
              aria-busy={saving}
              style={{ flex: 1, justifyContent: 'center' }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                {saving ? 'hourglass_top' : 'check'}
              </span>
              <span>
                {saving ? 'Guardando...' : hasExisting ? 'Guardar' : 'Activar'}
              </span>
            </button>
          </div>
        </form>
      )}
    </RightDrawer>
  );
}
