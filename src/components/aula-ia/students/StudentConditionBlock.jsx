import { useState, useEffect, useMemo } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import {
  CREATE_NEW_CONDITION_VALUE,
  getAllStudentConditions,
  saveCustomCondition
} from '../../../lib/studentConditions';

/**
 * Bloque reutilizable del Paso 1 para seleccionar o crear la condición del estudiante
 * y registrar información descriptiva que personaliza los materiales de Aula IA.
 */
export default function StudentConditionBlock({
  conditionValue = '',
  infoValue = '',
  onConditionChange,
  onInfoChange,
  idPrefix = 'aula',
  isOpen = true
}) {
  const [conditions, setConditions] = useState(() => getAllStudentConditions());
  const [isCreatingCondition, setIsCreatingCondition] = useState(false);
  const [newConditionText, setNewConditionText] = useState('');
  const [conditionError, setConditionError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setConditions(getAllStudentConditions());
    setIsCreatingCondition(false);
    setNewConditionText('');
    setConditionError('');
  }, [isOpen]);

  const options = useMemo(() => {
    const cleanSelected = String(conditionValue || '').trim();
    const list = [
      { value: '', label: 'Seleccionar condición (opcional)...' },
      ...conditions.map((item) => ({ value: item.label, label: item.label }))
    ];

    if (
      cleanSelected &&
      cleanSelected !== CREATE_NEW_CONDITION_VALUE &&
      !conditions.some((item) => item.label === cleanSelected)
    ) {
      list.push({ value: cleanSelected, label: cleanSelected });
    }

    list.push({
      value: CREATE_NEW_CONDITION_VALUE,
      label: '+ Crear nueva condición...'
    });

    return list;
  }, [conditions, conditionValue]);

  const handleSelectChange = (nextValue) => {
    if (nextValue === CREATE_NEW_CONDITION_VALUE) {
      setIsCreatingCondition(true);
      setNewConditionText('');
      setConditionError('');
      return;
    }

    setIsCreatingCondition(false);
    setNewConditionText('');
    setConditionError('');
    if (onConditionChange) {
      onConditionChange(nextValue);
    }
  };

  const handleSaveNewCondition = () => {
    const res = saveCustomCondition(newConditionText);
    if (!res.ok) {
      setConditionError(res.error || 'No se pudo guardar la condición.');
      return;
    }

    setConditions(getAllStudentConditions());
    if (onConditionChange) {
      onConditionChange(res.label);
    }
    setIsCreatingCondition(false);
    setNewConditionText('');
    setConditionError('');
  };

  const handleCancelNewCondition = () => {
    setIsCreatingCondition(false);
    setNewConditionText('');
    setConditionError('');
  };

  return (
    <div className="aia-uni-block">
      <span className="aia-uni-block-label">Condición y perfil de apoyo para Aula IA</span>

      <div className="aia-uni-field">
        <label htmlFor={`${idPrefix}-condicion`}>Condición del estudiante (opcional)</label>
        <CustomSelect
          id={`${idPrefix}-condicion`}
          value={conditionValue}
          onChange={handleSelectChange}
          options={options}
          placeholder="Seleccionar condición (opcional)..."
        />
      </div>

      {isCreatingCondition && (
        <div className="aia-condition-creator">
          <div className="aia-condition-creator-row">
            <input
              type="text"
              className="aia-uni-input"
              placeholder="Ej. TDAH, Dislexia, Baja visión..."
              aria-label="Nueva condición del estudiante"
              value={newConditionText}
              onChange={(e) => {
                setNewConditionText(e.target.value);
                if (conditionError) setConditionError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSaveNewCondition();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleCancelNewCondition();
                }
              }}
              autoFocus
            />
            <div className="aia-condition-creator-actions">
              <button
                type="button"
                className="aia-btn-primary aia-btn-sm"
                onClick={handleSaveNewCondition}
              >
                Guardar condición
              </button>
              <button
                type="button"
                className="aia-btn-secondary aia-btn-sm"
                onClick={handleCancelNewCondition}
              >
                Cancelar
              </button>
            </div>
          </div>
          {conditionError && (
            <p className="aia-condition-error" role="alert">
              {conditionError}
            </p>
          )}
        </div>
      )}

      <div className="aia-uni-field">
        <label htmlFor={`${idPrefix}-info-ia`}>
          Información del estudiante para adaptación IA
        </label>
        <textarea
          id={`${idPrefix}-info-ia`}
          rows={3}
          className="aia-uni-textarea"
          placeholder="Ej. Intereses, estilo de comunicación, qué le ayuda a concentrarse o qué evitar en videos, infografías y evaluaciones..."
          value={infoValue}
          onChange={(e) => onInfoChange?.(e.target.value)}
        />
      </div>
    </div>
  );
}
