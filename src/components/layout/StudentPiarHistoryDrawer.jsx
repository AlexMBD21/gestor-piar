import { useMemo } from 'react';
import RightDrawer from '../ui/RightDrawer';
import { usePiar } from '../../context/PiarContext';
import { isUniversityRecord } from '../../lib/studentUtils';

function formatDate(dateStr) {
  if (!dateStr) return 'Sin ediciones';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(parsed);
}

export default function StudentPiarHistoryDrawer({
  isOpen,
  onClose,
  student,
  piars = [],
  activePiarId = null,
  onSelectPiar
}) {
  const piarContext = usePiar();
  const editLogs = piarContext?.editLogs || {};

  const sortedPiars = useMemo(() => {
    return [...(Array.isArray(piars) ? piars : [])].sort((a, b) => {
      const tsA = Date.parse(a?.created_at || '') || 0;
      const tsB = Date.parse(b?.created_at || '') || 0;
      return tsB - tsA;
    });
  }, [piars]);

  const studentName =
    student?.full_name ||
    student?.nombre ||
    sortedPiars[0]?.nombre ||
    'Estudiante';
  const isUniversity = student
    ? isUniversityRecord(student)
    : sortedPiars[0]
      ? isUniversityRecord(sortedPiars[0])
      : false;

  return (
    <RightDrawer
      isOpen={isOpen}
      onClose={onClose}
      titleId="drawer-student-piar-history-title"
      eyebrow={isUniversity ? 'HISTORIAL PIAR · UNIVERSIDAD' : 'HISTORIAL PIAR · COLEGIO'}
      title={studentName}
      icon="history_edu"
      width="460px"
    >
      <div className="student-drawer-body piar-history-drawer-body">
        {sortedPiars.length > 0 ? (
          <>
            <div className="piar-history-summary">
              <span className="piar-history-summary-count aia-tabular">
                {sortedPiars.length}{' '}
                {sortedPiars.length === 1 ? 'expediente PIAR' : 'expedientes PIAR'}
              </span>
              <span className="piar-history-summary-date">
                Los PIAR históricos siguen siendo editables
              </span>
            </div>

            <div className="piar-student-history-list">
              {sortedPiars.map((piar) => {
                const isArchived = piar.status === 'archived';
                const isActive = piar.id === activePiarId;
                const logs = editLogs[piar.id] || [];
                const isDiligenciado = Boolean(piar.diligenciado || logs.length > 0);
                const lastEditDate = logs[0]?.edited_at || piar.updated_at || piar.created_at;

                return (
                  <div
                    key={piar.id}
                    className={`piar-student-history-card ${isActive ? 'is-active' : ''} ${
                      isArchived ? 'is-archived' : ''
                    }`}
                  >
                    <div className="piar-student-history-card-top">
                      <div className="piar-student-history-period">
                        <span className="material-symbols-outlined aia-icon-16" aria-hidden="true">
                          calendar_month
                        </span>
                        <strong>{piar.period_label || piar.grado || 'Periodo sin definir'}</strong>
                      </div>
                      <span
                        className={`sc-pill ${isArchived ? 'sc-pill-archived' : 'sc-pill-vigente'}`}
                      >
                        <span className="sc-pill-dot" />
                        {isArchived ? 'Histórico' : 'Vigente'}
                      </span>
                    </div>

                    <div className="piar-student-history-meta">
                      <span
                        className={`sc-pill ${isDiligenciado ? 'sc-pill-success' : 'sc-pill-warning'}`}
                      >
                        <span className="sc-pill-dot" />
                        {isDiligenciado ? 'Diligenciado' : 'Pendiente'}
                      </span>
                      <span className="sc-last-edit aia-tabular">
                        {logs.length > 0
                          ? `Últ. edición: ${formatDate(lastEditDate)}`
                          : `Creado: ${formatDate(piar.created_at)}`}
                      </span>
                    </div>

                    <div className="piar-student-history-actions">
                      {isActive ? (
                        <span className="sc-pill sc-pill-active">
                          <span className="sc-pill-dot" />
                          En gestión actual
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="sc-btn-manage"
                          onClick={() => {
                            onSelectPiar?.(piar);
                            onClose?.();
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                            edit_document
                          </span>
                          <span>Gestionar</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="piar-history-empty">
            <span className="material-symbols-outlined">history_toggle_off</span>
            <p>Este estudiante aún no tiene expedientes PIAR registrados.</p>
          </div>
        )}
      </div>
    </RightDrawer>
  );
}
