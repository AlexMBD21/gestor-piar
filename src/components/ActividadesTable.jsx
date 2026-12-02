import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import CollaborativeSection from './CollaborativeSection';
import CustomSelect from './CustomSelect';
import ConfirmModal from './aula-ia/ConfirmModal';
import { findScrollContainer, prefersReducedMotion } from '../lib/motionCraft';

export default function ActividadesTable({ list, studentData, onUpdate }) {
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
    let scrollTween = null;
    let focusTimer = null;
    let highlightTimer = null;

    const rafId = window.requestAnimationFrame(() => {
      const scroller = findScrollContainer(rowEl);
      const isDocScroller =
        scroller === document.scrollingElement ||
        scroller === document.documentElement ||
        scroller === document.body;

      const quickNav = document.querySelector('.anexo-quick-nav');
      const quickNavBottom = quickNav ? quickNav.getBoundingClientRect().bottom : 120;
      const scrollerTop = isDocScroller ? 0 : scroller.getBoundingClientRect().top;
      const visibleHeight = isDocScroller
        ? window.innerHeight || document.documentElement.clientHeight
        : scroller.clientHeight;

      // Posicionar la nueva fila cómodamente debajo de AnexoQuickNav (en el tercio medio visible)
      const safeTopClearance = Math.max(150, quickNavBottom - scrollerTop + 44);
      const desiredTop = Math.min(safeTopClearance + 48, Math.round(visibleHeight * 0.38));

      const currentScroll = isDocScroller ? window.scrollY : scroller.scrollTop;
      const rowRect = rowEl.getBoundingClientRect();
      const rawGoal = currentScroll + (rowRect.top - scrollerTop) - desiredTop;
      const maxScroll = Math.max(0, scroller.scrollHeight - visibleHeight);
      const goalScroll = Math.max(0, Math.min(rawGoal, maxScroll));

      if (prefersReducedMotion()) {
        if (isDocScroller) window.scrollTo(0, goalScroll);
        else scroller.scrollTop = goalScroll;
      } else if (Math.abs(goalScroll - currentScroll) >= 4) {
        const proxy = { y: currentScroll };
        scrollTween = gsap.to(proxy, {
          y: goalScroll,
          duration: 0.72,
          ease: 'power3.out',
          onUpdate: () => {
            if (isDocScroller) window.scrollTo(0, proxy.y);
            else scroller.scrollTop = proxy.y;
          }
        });
      }

      const firstInput = rowEl.querySelector('input.table-input');
      focusTimer = window.setTimeout(() => {
        if (firstInput && typeof firstInput.focus === 'function') {
          firstInput.focus({ preventScroll: true });
        }
      }, prefersReducedMotion() ? 40 : 420);

      highlightTimer = window.setTimeout(() => {
        setJustAddedId((curr) => (curr === targetId ? null : curr));
      }, 1900);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (scrollTween) scrollTween.kill();
      if (focusTimer) window.clearTimeout(focusTimer);
      if (highlightTimer) window.clearTimeout(highlightTimer);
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
        <h3 className="card-title">Y en casa apoyará con las siguientes actividades:</h3>
        <button type="button" id="btn-add-actividad" className="btn btn-primary btn-sm no-print" onClick={handleAddField}>
          <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>add</span>
          <span>Agregar Actividad</span>
        </button>
      </div>
      <p className="card-description no-print" style={{ marginBottom: 16 }}>
        Especifique las actividades acordadas con la familia para el acompañamiento y refuerzo escolar en el hogar.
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
                    <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.9rem' }}>Sin actividades registradas para el hogar</span>
                    <span style={{ fontSize: '0.8rem' }}>Haz clic en <strong>&ldquo;Agregar Actividad&rdquo;</strong> para definir compromisos familiares.</span>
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
          <strong>&ldquo;{deleteModalActividad?.actividad || 'esta actividad'}&rdquo;</strong> de
          los compromisos del hogar. Esta acción no se puede deshacer.
        </p>
      </ConfirmModal>
    </CollaborativeSection>
  );
}
