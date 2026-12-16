import { useEffect, useMemo, useState } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import { CREATE_NEW_CATALOG_ENTRY_VALUE } from '../../../lib/universityCatalog';

/**
 * Desplegable con opciones base, persistencia de opciones personalizadas,
 * creación inline y edición/eliminación de opciones creadas por el usuario.
 */
export default function CatalogComboSelect({
  id,
  label,
  required = false,
  value = '',
  onChange,
  entries = [],
  placeholder = 'Seleccionar...',
  emptyOptionLabel = '',
  createOptionLabel = '+ Agregar nuevo...',
  createPlaceholder = 'Escribe el nombre...',
  createAriaLabel = 'Nuevo elemento',
  onCreateEntry,
  onRenameEntry,
  onDeleteEntry,
  isOpen = true
}) {
  const [mode, setMode] = useState('idle'); // 'idle' | 'create' | 'rename'
  const [draftText, setDraftText] = useState('');
  const [inlineError, setInlineError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setMode('idle');
    setDraftText('');
    setInlineError('');
  }, [isOpen]);

  const cleanValue = String(value || '').trim();

  const selectedCustomEntry = useMemo(
    () => entries.find((item) => item.label === cleanValue && !item.isBase) || null,
    [entries, cleanValue]
  );

  const selectOptions = useMemo(() => {
    const list = [];
    if (emptyOptionLabel) {
      list.push({ value: '', label: emptyOptionLabel });
    }

    for (const item of entries) {
      list.push({
        value: item.label,
        label: item.label,
        group: item.group || ''
      });
    }

    const existsInEntries = entries.some((item) => item.label === cleanValue);
    if (cleanValue && !existsInEntries) {
      list.unshift({
        value: cleanValue,
        label: cleanValue,
        group: 'Valor actual del registro'
      });
    }

    list.push({
      value: CREATE_NEW_CATALOG_ENTRY_VALUE,
      label: createOptionLabel,
      group: 'Personalizar catálogo'
    });

    return list;
  }, [entries, cleanValue, emptyOptionLabel, createOptionLabel]);

  const handleSelectChange = (nextValue) => {
    if (nextValue === CREATE_NEW_CATALOG_ENTRY_VALUE) {
      setMode('create');
      setDraftText('');
      setInlineError('');
      return;
    }

    setMode('idle');
    setDraftText('');
    setInlineError('');
    if (onChange) onChange(nextValue);
  };

  const handleConfirmCreate = () => {
    if (!onCreateEntry) return;
    const res = onCreateEntry(draftText);
    if (!res?.ok) {
      setInlineError(res?.error || 'No se pudo guardar.');
      return;
    }
    if (onChange) onChange(res.label);
    setMode('idle');
    setDraftText('');
    setInlineError('');
  };

  const handleConfirmRename = () => {
    if (!onRenameEntry || !selectedCustomEntry) return;
    const res = onRenameEntry(selectedCustomEntry.label, draftText);
    if (!res?.ok) {
      setInlineError(res?.error || 'No se pudo renombrar.');
      return;
    }
    if (onChange) onChange(res.label);
    setMode('idle');
    setDraftText('');
    setInlineError('');
  };

  const handleDeleteCustom = () => {
    if (!onDeleteEntry || !selectedCustomEntry) return;
    onDeleteEntry(selectedCustomEntry.label);
    if (onChange) onChange('');
    setMode('idle');
    setDraftText('');
    setInlineError('');
  };

  const handleCancelInline = () => {
    setMode('idle');
    setDraftText('');
    setInlineError('');
  };

  const labelId = `${id}-label`;

  return (
    <div className="aia-uni-field">
      <label id={labelId} htmlFor={id}>
        {label} {required && <span className="required">*</span>}
      </label>

      <CustomSelect
        id={id}
        ariaLabelledBy={labelId}
        value={cleanValue}
        onChange={handleSelectChange}
        options={selectOptions}
        placeholder={placeholder}
      />

      {mode === 'idle' && selectedCustomEntry && (onRenameEntry || onDeleteEntry) && (
        <div className="aia-catalog-inline-actions">
          {onRenameEntry && (
            <button
              type="button"
              className="aia-catalog-inline-btn"
              onClick={() => {
                setMode('rename');
                setDraftText(selectedCustomEntry.label);
                setInlineError('');
              }}
            >
              <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                edit
              </span>
              <span>Renombrar</span>
            </button>
          )}
          {onDeleteEntry && (
            <button
              type="button"
              className="aia-catalog-inline-btn is-danger"
              onClick={handleDeleteCustom}
            >
              <span className="material-symbols-outlined aia-icon-14" aria-hidden="true">
                delete
              </span>
              <span>Quitar del catálogo</span>
            </button>
          )}
        </div>
      )}

      {mode !== 'idle' && (
        <div className="aia-condition-creator">
          <div className="aia-condition-creator-row">
            <input
              type="text"
              className="aia-uni-input"
              placeholder={createPlaceholder}
              aria-label={mode === 'rename' ? `Renombrar ${label}` : createAriaLabel}
              value={draftText}
              onChange={(e) => {
                setDraftText(e.target.value);
                if (inlineError) setInlineError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (mode === 'rename') handleConfirmRename();
                  else handleConfirmCreate();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  handleCancelInline();
                }
              }}
              autoFocus
            />
            <div className="aia-condition-creator-actions">
              <button
                type="button"
                className="aia-btn-primary aia-btn-sm"
                onClick={mode === 'rename' ? handleConfirmRename : handleConfirmCreate}
              >
                {mode === 'rename' ? 'Actualizar' : 'Guardar'}
              </button>
              <button
                type="button"
                className="aia-btn-secondary aia-btn-sm"
                onClick={handleCancelInline}
              >
                Cancelar
              </button>
            </div>
          </div>
          {inlineError && (
            <p className="aia-condition-error" role="alert">
              {inlineError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
