import { useCallback, useEffect, useState } from 'react';
import CustomSelect from '../../ui/CustomSelect';
import CatalogComboSelect from '../shared/CatalogComboSelect';
import { UNIVERSITY_SEMESTERS } from '../../../lib/studentUtils';
import {
  addUniversityCatalogEntry,
  getFacultiesList,
  getProgramsList,
  getUniversitiesList,
  removeUniversityCatalogEntry,
  renameUniversityCatalogEntry,
  setLastSelectedUniversity
} from '../../../lib/universityCatalog';

/**
 * Bloque compartido del Paso 1 para Facultad, Universidad, Programa Académico y Semestre
 * con listas predeterminadas editables y persistentes.
 */
export default function UniversityCatalogFields({
  form,
  onUpdateField,
  idPrefix = 'aula',
  isOpen = true
}) {
  const [catalogVersion, setCatalogVersion] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCatalogVersion((v) => v + 1);
    }
  }, [isOpen]);

  const refreshCatalog = useCallback(() => {
    setCatalogVersion((v) => v + 1);
  }, []);

  // `catalogVersion` fuerza recomputación al agregar/renombrar/quitar entradas del catálogo en localStorage
  const universities = catalogVersion >= 0 ? getUniversitiesList() : [];
  const faculties = catalogVersion >= 0 ? getFacultiesList() : [];
  const programs = catalogVersion >= 0 ? getProgramsList(form.facultad) : [];

  const handleUniversityChange = (val) => {
    if (val) {
      setLastSelectedUniversity(val);
    }
    onUpdateField('universidad', val);
  };

  return (
    <div className="aia-uni-block">
      <span className="aia-uni-block-label">Facultad y programa académico</span>

      <div className="aia-uni-grid-2">
        <CatalogComboSelect
          id={`${idPrefix}-facultad`}
          label="Facultad universitaria"
          value={form.facultad}
          onChange={(val) => onUpdateField('facultad', val)}
          entries={faculties}
          placeholder="Seleccionar facultad (opcional)..."
          emptyOptionLabel="Sin especificar"
          createOptionLabel="+ Agregar otra facultad..."
          createPlaceholder="Ej. Facultad de Artes y Humanidades"
          createAriaLabel="Nueva facultad universitaria"
          onCreateEntry={(raw) => {
            const res = addUniversityCatalogEntry('facultades', raw);
            if (res.ok) refreshCatalog();
            return res;
          }}
          onRenameEntry={(oldLabel, nextRaw) => {
            const res = renameUniversityCatalogEntry('facultades', oldLabel, nextRaw);
            if (res.ok) refreshCatalog();
            return res;
          }}
          onDeleteEntry={(label) => {
            const res = removeUniversityCatalogEntry('facultades', label);
            refreshCatalog();
            return res;
          }}
          isOpen={isOpen}
        />

        <CatalogComboSelect
          id={`${idPrefix}-universidad`}
          label="Universidad / Institución"
          value={form.universidad}
          onChange={handleUniversityChange}
          entries={universities}
          placeholder="Seleccionar universidad (opcional)..."
          emptyOptionLabel="Sin especificar"
          createOptionLabel="+ Agregar otra universidad..."
          createPlaceholder="Ej. Universidad del Sinú"
          createAriaLabel="Nueva universidad o institución"
          onCreateEntry={(raw) => {
            const res = addUniversityCatalogEntry('universidades', raw);
            if (res.ok) {
              setLastSelectedUniversity(res.label);
              refreshCatalog();
            }
            return res;
          }}
          onRenameEntry={(oldLabel, nextRaw) => {
            const res = renameUniversityCatalogEntry('universidades', oldLabel, nextRaw);
            if (res.ok) refreshCatalog();
            return res;
          }}
          onDeleteEntry={(label) => {
            const res = removeUniversityCatalogEntry('universidades', label);
            refreshCatalog();
            return res;
          }}
          isOpen={isOpen}
        />
      </div>

      <div className="aia-uni-grid-3">
        <div className="aia-uni-span-2">
          <CatalogComboSelect
            id={`${idPrefix}-programa`}
            label="Programa académico / Carrera"
            required
            value={form.programaAcademico}
            onChange={(val) => onUpdateField('programaAcademico', val)}
            entries={programs}
            placeholder="Seleccionar programa académico..."
            createOptionLabel="+ Agregar otro programa..."
            createPlaceholder="Ej. Ingeniería Biomédica"
            createAriaLabel="Nuevo programa académico"
            onCreateEntry={(raw) => {
              const res = addUniversityCatalogEntry('programas', raw, {
                faculty: form.facultad
              });
              if (res.ok) refreshCatalog();
              return res;
            }}
            onRenameEntry={(oldLabel, nextRaw) => {
              const res = renameUniversityCatalogEntry('programas', oldLabel, nextRaw);
              if (res.ok) refreshCatalog();
              return res;
            }}
            onDeleteEntry={(label) => {
              const res = removeUniversityCatalogEntry('programas', label);
              refreshCatalog();
              return res;
            }}
            isOpen={isOpen}
          />
        </div>

        <div className="aia-uni-field">
          <label id={`${idPrefix}-semestre-label`} htmlFor={`${idPrefix}-semestre`}>
            Semestre <span className="required">*</span>
          </label>
          <CustomSelect
            id={`${idPrefix}-semestre`}
            ariaLabelledBy={`${idPrefix}-semestre-label`}
            value={form.semestre}
            onChange={(val) => onUpdateField('semestre', val)}
            options={UNIVERSITY_SEMESTERS}
          />
        </div>
      </div>
    </div>
  );
}
