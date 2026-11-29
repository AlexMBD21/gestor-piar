const TOAST_META = {
  success: {
    label: 'Completado',
    icon: 'check_circle',
    role: 'status'
  },
  warning: {
    label: 'Aviso',
    icon: 'info',
    role: 'status'
  },
  danger: {
    label: 'Atención',
    icon: 'cancel',
    role: 'alert'
  },
  info: {
    label: 'Información',
    icon: 'notifications',
    role: 'status'
  }
};

export default function Toast({ message, type = 'success', duration = 3500, onDismiss }) {
  const meta = TOAST_META[type] || TOAST_META.success;

  return (
    <div
      className={`toast ${type}`}
      role={meta.role}
      aria-live={type === 'danger' ? 'assertive' : 'polite'}
    >
      <div className="toast-content">
        <span className="toast-icon-well" aria-hidden="true">
          <span className="material-symbols-outlined">{meta.icon}</span>
        </span>
        <div className="toast-text">
          <span className="toast-message">{message}</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            className="toast-close-btn"
            onClick={onDismiss}
            aria-label="Cerrar notificación"
            title="Cerrar"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        )}
      </div>
      <div className="toast-progress-track" aria-hidden="true">
        <div
          className="toast-progress-bar"
          style={{ animationDuration: `${duration}ms` }}
        />
      </div>
    </div>
  );
}
