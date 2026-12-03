import { createPortal } from 'react-dom';

export default function AreaCatalogModal({
  isOpen,
  isClosing,
  editingAreaOriginalName,
  newAreaName,
  onChangeNewAreaName,
  newAsignaturaInput,
  onChangeNewAsignaturaInput,
  tempAsignaturas,
  effectiveAreasCatalog,
  targetRowIdForNewArea,
  areaModalBodyRef,
  areaNameInputRef,
  onClose,
  onAddTempAsignatura,
  onRemoveTempAsignatura,
  onCancelEdit,
  onSave,
  onEditCatalogItem,
  onDeleteCatalogItem
}) {
  if (!isOpen) return null;

  return createPortal(
    <div
      id="modal-manage-areas"
      className={`modal-overlay active ${isClosing ? 'closing' : ''}`}
      onClick={(e) => e.target.id === 'modal-manage-areas' && onClose()}
    >
      <div className="modal-container area-modal-shell">
        <div className="modal-header area-modal-header">
          <div className="area-modal-title-wrap">
            <span className="area-modal-icon-well" aria-hidden="true">
              <span className="material-symbols-outlined">category</span>
            </span>
            <div className="area-modal-title-copy">
              <h3 className="modal-title area-modal-title">
                {editingAreaOriginalName
                  ? `Editar Área: ${editingAreaOriginalName}`
                  : 'Áreas y Asignaturas'}
              </h3>
              <span className="area-modal-subtitle">
                {editingAreaOriginalName
                  ? 'Actualiza el nombre o las asignaturas asociadas'
                  : 'Crea áreas y asocia ramas para el desplegable del PIAR'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Cerrar modal"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>close</span>
          </button>
        </div>

        <div ref={areaModalBodyRef} className="modal-body area-modal-body">
          {/* Formulario compacto superior */}
          <div className={`area-modal-form-card ${editingAreaOriginalName ? 'is-editing' : ''}`}>
            <div className="area-modal-form-grid">
              <div className="area-modal-field">
                <label htmlFor="area-modal-name-input" className="area-modal-label">
                  Nombre del área
                </label>
                <input
                  ref={areaNameInputRef}
                  id="area-modal-name-input"
                  type="text"
                  className="form-control area-modal-input"
                  placeholder="Ej. Matemáticas, Ciencias Naturales..."
                  value={newAreaName}
                  onChange={(e) => onChangeNewAreaName(e.target.value)}
                />
              </div>

              <div className="area-modal-field">
                <label htmlFor="area-modal-asig-input" className="area-modal-label">
                  Asignaturas asociadas <span className="area-modal-optional">(opcional)</span>
                </label>
                <div className="area-modal-asig-row">
                  <input
                    id="area-modal-asig-input"
                    type="text"
                    className="form-control area-modal-input"
                    placeholder="Ej. Estadística, Geometría... (Enter)"
                    value={newAsignaturaInput}
                    onChange={(e) => onChangeNewAsignaturaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onAddTempAsignatura();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm area-modal-assoc-btn"
                    onClick={onAddTempAsignatura}
                    disabled={!newAsignaturaInput.trim()}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>add</span>
                    <span>Asociar</span>
                  </button>
                </div>
              </div>
            </div>

            {tempAsignaturas.length > 0 && (
              <div className="area-modal-chips-row">
                {tempAsignaturas.map((asig) => (
                  <span key={asig} className="asignatura-chip area-modal-chip">
                    <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>menu_book</span>
                    <span>{asig}</span>
                    <button
                      type="button"
                      className="asignatura-chip-remove"
                      onClick={() => onRemoveTempAsignatura(asig)}
                      title="Quitar asignatura"
                      aria-label={`Quitar asignatura ${asig}`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>close</span>
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="area-modal-form-actions">
              {editingAreaOriginalName && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm area-modal-action-btn"
                  onClick={onCancelEdit}
                >
                  Cancelar
                </button>
              )}
              <button
                type="button"
                className="aia-btn-success area-modal-action-btn"
                onClick={onSave}
                disabled={!newAreaName.trim()}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                  {editingAreaOriginalName ? 'check_circle' : 'save'}
                </span>
                <span>{editingAreaOriginalName ? 'Actualizar Área' : 'Guardar Área'}</span>
              </button>
            </div>
          </div>

          {/* Catálogo compacto inferior */}
          <div className="area-modal-catalog">
            <div className="area-modal-catalog-header">
              <span>Áreas disponibles</span>
              <span className="area-catalog-count-pill aia-tabular">
                {effectiveAreasCatalog.length}
              </span>
            </div>
            <div className="area-modal-catalog-list">
              {effectiveAreasCatalog.map((cat) => {
                const isEditingThis = Boolean(
                  editingAreaOriginalName &&
                    editingAreaOriginalName.toLowerCase() === cat.area.toLowerCase()
                );
                return (
                  <div
                    key={cat.area}
                    className={`area-catalog-card area-modal-cat-row ${isEditingThis ? 'is-editing' : ''}`}
                  >
                    <div className="area-modal-cat-info">
                      <div className="area-modal-cat-title">
                        <span>{cat.area}</span>
                        {isEditingThis && (
                          <span className="area-modal-editing-badge">Editando</span>
                        )}
                      </div>
                      {cat.asignaturas.length > 0 ? (
                        <div className="area-modal-cat-chips">
                          {cat.asignaturas.map((asig) => (
                            <span key={asig} className="area-catalog-mini-chip">
                              {asig}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="area-modal-cat-empty">Solo área</span>
                      )}
                    </div>
                    <div className="area-modal-cat-actions">
                      <button
                        type="button"
                        className="sc-btn-manage area-modal-edit-btn"
                        onClick={() => onEditCatalogItem(cat, targetRowIdForNewArea)}
                        title="Editar área o sus asignaturas"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>edit</span>
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        className="btn-icon-danger area-modal-del-btn"
                        onClick={() => onDeleteCatalogItem(cat.area)}
                        title="Eliminar área del listado"
                        aria-label={`Eliminar área ${cat.area}`}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
