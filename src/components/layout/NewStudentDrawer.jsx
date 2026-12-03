import { useRef, useState } from 'react';
import { usePiar } from '../../context/PiarContext';
import { createBlankPiar } from '../../lib/piarTemplates';
import RightDrawer from '../ui/RightDrawer';

const QUICK_GRADES = ['Transición', '1°', '3°', '5°', '6°', '8°', '9°', '10°', '11°'];

function buildInitials(name, lastname) {
  const first = (name || '').trim().charAt(0).toUpperCase();
  const second = (lastname || '').trim().charAt(0).toUpperCase();
  return `${first}${second}`;
}

export default function NewStudentDrawer({ isOpen, onClose, switchTab, showToast }) {
  const { createPiar, setActiveStudentId } = usePiar();
  const [name, setName] = useState('');
  const [lastname, setLastname] = useState('');
  const [grade, setGrade] = useState('');
  const [loading, setLoading] = useState(false);
  const nameInputRef = useRef(null);

  const previewName = [name.trim(), lastname.trim()].filter(Boolean).join(' ');
  const initials = buildInitials(name, lastname);
  const isReady = Boolean(name.trim() && lastname.trim());

  const handleClose = () => {
    setName('');
    setLastname('');
    setGrade('');
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isReady) {
      showToast('Nombre y apellido son requeridos.', 'danger');
      nameInputRef.current?.focus();
      return;
    }
    setLoading(true);
    const blankData = createBlankPiar(name.trim(), lastname.trim(), grade.trim());
    const created = await createPiar(blankData);
    setLoading(false);
    if (created) {
      setActiveStudentId(created.id);
      handleClose();
      switchTab('tab-anexo1', created.id);
      showToast(`Se creó el PIAR de ${created.nombre}`);
    } else {
      showToast('Error al crear el estudiante.', 'danger');
    }
  };

  return (
    <RightDrawer
      isOpen={isOpen}
      onClose={handleClose}
      titleId="student-drawer-title"
      eyebrow="EXPEDIENTE PIAR"
      title="Nuevo Estudiante"
      icon="person_add"
      busy={loading}
      onAfterOpen={() => nameInputRef.current?.focus()}
    >
      <form className="student-drawer-form" onSubmit={handleSubmit}>
        <div className="student-drawer-body">
          {/* Tarjeta de identidad en vivo */}
          <div className="student-drawer-preview student-drawer-stagger" style={{ '--stagger-i': 0 }}>
            <span
              className={`student-drawer-preview-avatar ${initials ? 'has-initials' : ''}`}
              aria-hidden="true"
            >
              {initials || <span className="material-symbols-outlined">person</span>}
            </span>
            <div className="student-drawer-preview-info">
              <strong className={previewName ? '' : 'is-placeholder'}>
                {previewName || 'Nombre y apellidos'}
              </strong>
              <span className="student-drawer-preview-sub">
                {isReady ? 'Listo para iniciar Anexo 1' : 'Completa nombres y apellidos'}
              </span>
            </div>
            <span className={`student-drawer-preview-grade ${grade.trim() ? 'has-value' : ''}`}>
              {grade.trim() || 'Grado'}
            </span>
          </div>

          <div className="student-drawer-fields-group">
            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 1 }}>
              <label htmlFor="drawer-student-name">
                Nombres <span className="required">*</span>
              </label>
              <div className="student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">
                  badge
                </span>
                <input
                  ref={nameInputRef}
                  type="text"
                  id="drawer-student-name"
                  className="form-control"
                  placeholder="Ej. Carlos Eduardo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 2 }}>
              <label htmlFor="drawer-student-lastname">
                Apellidos <span className="required">*</span>
              </label>
              <div className="student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">
                  person
                </span>
                <input
                  type="text"
                  id="drawer-student-lastname"
                  className="form-control"
                  placeholder="Ej. Bolaño Londoño"
                  value={lastname}
                  onChange={(e) => setLastname(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 3 }}>
              <label htmlFor="drawer-student-grade">Grado del estudiante</label>
              <div className="student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">
                  school
                </span>
                <input
                  type="text"
                  id="drawer-student-grade"
                  className="form-control"
                  placeholder="Ej. 10°3"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  disabled={loading}
                />
              </div>
              <div className="student-drawer-grade-chips" role="group" aria-label="Grados rápidos">
                {QUICK_GRADES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`student-drawer-grade-chip ${grade.trim() === g ? 'active' : ''}`}
                    onClick={() => setGrade(g)}
                    disabled={loading}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="student-drawer-footer">
          <button
            type="submit"
            id="btn-drawer-student-submit"
            className="btn-md3-success student-drawer-submit-btn"
            disabled={loading || !isReady}
            aria-busy={loading}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              {loading ? 'hourglass_top' : 'check'}
            </span>
            <span>{loading ? 'Creando...' : 'Crear'}</span>
          </button>
        </div>
      </form>
    </RightDrawer>
  );
}
