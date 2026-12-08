import { useEffect, useRef, useState } from 'react';
import CollaborativeSection from '../../ui/CollaborativeSection';
import CustomSelect from '../../ui/CustomSelect';
import ConfirmModal from '../../ui/ConfirmModal';
import { prefersReducedMotion, scrollBelowQuickNav } from '../../../lib/motionCraft';

export default function ActividadesTable({
  list,
  studentData,
  onUpdate,
  isUniversityPiar = false
}) {
  const actividades = list || studentData?.anexo3?.actividadesHogar || [];

  const [deleteModalActividad, setDeleteModalActividad] = useState(null);
  const [justAddedId, setJustAddedId] = useState(null);
  const pendingFocusIdRef = useRef(null);
  const rowRefs = useRef({});

  useEffect(() => {
    const targetId = pendingFocusIdRef.current;
    if (!targetId) return undefined;
    const rowEl = rowRefs.current[targetId];
    if (!rowEl) return undefined;

    pendingFocusIdRef.current = null;
    const stopScroll = scrollBelowQuickNav(rowEl, {
      minClearance: 150,
      extraTop: 44,
      viewportRatio: 0.38
    });

    const firstInput = rowEl.querySelector('input.table-input');
    const focusTimer = window.setTimeout(() => {
      if (firstInput && typeof firstInput.focus === 'function') {
        firstInput.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 40 : 420);

    const highlightTimer = window.setTimeout(() => {
      setJustAddedId((curr) => (curr === targetId ? null : curr));
    }, 1900);

    return () => {
      stopScroll();
      window.clearTimeout(focusTimer);
      window.clearTimeout(highlightTimer);
    };
  }, [actividades.length]);

  const handleUpdate = (updated) => {
    if (typeof onUpdate === 'function') {
      if (onUpdate.length >= 3) {
        onUpdate('anexo3', 'actividadesHogar', updated);
      } else {
        onUpdate(updated);
      }
    }
  };

  const handleAddField = () => {
    const newId = 'act-' + Date.now();
    const newAct = {
      id: newId,
      actividad: '',
      descripcion: '',
      frecuencia: 'D'
    };
    pendingFocusIdRef.current = newId;
    setJustAddedId(newId);
    // Insertar arriba (al inicio) igual que en Anexo 2 para visualización y edición inmediata
    const updated = [newAct, ...actividades];
    handleUpdate(updated);
  };

  const handleChange = (id, field, value) => {
    const updated = actividades.map(item =>
      item.id === id ? { ...item, [field]: value } : item
    );
    handleUpdate(updated);
  };

  const handleCloseDeleteModal = () => {
    setDeleteModalActividad(null);
  };

  const handleDeleteRequest = (item) => {
    setDeleteModalActividad(item);
  };

  const handleConfirmDelete = () => {
    if (!deleteModalActividad) return;
    const updated = actividades.filter(item => item.id !== deleteModalActividad.id);
    handleUpdate(updated);
    setDeleteModalActividad(null);
  };

  return (
    <CollaborativeSection sectionKey="anexo3-actividades" className="print-page">
      <div className="card-title-container">
        <h3 className="card-title">
          {isUniversityPiar
            ? 'Plan de trabajo autónomo y apoyos'
            : 'Y en casa apoyará con las siguientes actividades:'}
        </h3>
        <button type="button" id="btn-add-actividad" className="btn btn-primary btn-sm no-print" onClick={handleAddField}>
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>add</span>
          <span>Agregar Actividad</span>
        </button>
      </div>
      <p className="card-description no-print" style={{ marginBottom: 16 }}>
        {isUniversityPiar
          ? 'Especifique las estrategias de trabajo autónomo, tutorías y apoyos acordados con el estudiante y Bienestar Universitario.'
          : 'Especifique las actividades acordadas con la familia para el acompañamiento y refuerzo escolar en el hogar.'}
      </p>

      <div className="table-wrapper mobile-card-table-wrapper">
        <table className="custom-table" id="tabla-actividades-hogar">
          <thead>
            <tr>
              <th style={{ width: '25%' }}>Nombre de la Actividad</th>
              <th style={{ width: '55%' }}>Descripción de la estrategia</th>
              <th style={{ width: '20%' }}>Frecuencia (D / S / P)</th>
              <th className="action-cell no-print"></th>
            </tr>
          </thead>
          <tbody id="tbody-actividades-hogar">
            {actividades.length === 0 ? (
              <tr>
                <td colSpan="4" style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                    <span className="material-symbols-outlined" style={{ fontSize: '26px', color: 'var(--primary)', opacity: 0.8 }}>home_work</span>
                    <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>
                      {isUniversityPiar
                        ? 'Sin actividades registradas en el plan de trabajo autónomo'
                        : 'Sin actividades registradas para el hogar'}
                    </span>
                    <span style={{ fontSize: '0.8rem' }}>
                      {isUniversityPiar ? (
                        <>Haz clic en <strong>&ldquo;Agregar Actividad&rdquo;</strong> para definir estrategias de trabajo autónomo y apoyos.</>
                      ) : (
                        <>Haz clic en <strong>&ldquo;Agregar Actividad&rdquo;</strong> para definir compromisos familiares.</>
                      )}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              actividades.map(item => (
                <tr
                  key={item.id}
                  ref={(el) => {
                    if (el) rowRefs.current[item.id] = el;
                    else delete rowRefs.current[item.id];
                  }}
                  className={justAddedId === item.id ? 'anexo-row-just-added' : undefined}
                >
                  <td data-label="Actividad">
                    <input
                      type="text"
                      className="table-input"
                      style={{ width: '100%', boxSizing: 'border-box' }}
                      value={item.actividad || ''}
                      onChange={e => handleChange(item.id, 'actividad', e.target.value)}
                      placeholder="Ej. Rutina de repaso"
                    />
                  </td>
                  <td data-label="Descripción">
                    <textarea
                      className="table-textarea"
                      style={{ width: '100%', boxSizing: 'border-box' }}
                      value={item.descripcion || ''}
                      onChange={e => handleChange(item.id, 'descripcion', e.target.value)}
                      placeholder="Descripción breve..."
                    />
                  </td>
                  <td data-label="Frecuencia (D / S / P)">
                    <CustomSelect
                      value={item.frecuencia || 'D'}
                      onChange={val => handleChange(item.id, 'frecuencia', val)}
                      options={[
                        { value: 'D', label: 'D (Diaria)' },
                        { value: 'S', label: 'S (Semanal)' },
                        { value: 'P', label: 'P (Permanente)' }
                      ]}
                    />
                  </td>
                  <td className="action-cell no-print">
                    <button
                      type="button"
                      className="btn-icon-danger btn-delete-actividad"
                      onClick={() => handleDeleteRequest(item)}
                      title="Eliminar fila"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal de Confirmación para Eliminar Actividad */}
      <ConfirmModal
        isOpen={Boolean(deleteModalActividad)}
        titleId="modal-delete-actividad-title"
        icon="delete_forever"
        title="¿Eliminar actividad?"
        confirmLabel="Eliminar actividad"
        confirmIcon="delete_forever"
        confirmVariant="danger"
        onCancel={handleCloseDeleteModal}
        onConfirm={handleConfirmDelete}
      >
        <p>
          Se eliminará{' '}
          <strong>&ldquo;{deleteModalActividad?.actividad || 'esta actividad'}&rdquo;</strong>{' '}
          {isUniversityPiar ? 'del plan de trabajo autónomo.' : 'de los compromisos del hogar.'}{' '}
          Esta acción no se puede deshacer.
        </p>
      </ConfirmModal>
    </CollaborativeSection>
  );
}
