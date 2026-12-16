import { describe, it, expect, beforeEach } from 'vitest';
import {
  BASE_UNIVERSITIES,
  BASE_FACULTIES,
  BASE_SCHOOLS,
  UNIVERSITY_CATALOG_STORAGE_KEY,
  getUniversitiesList,
  getFacultiesList,
  getSchoolsList,
  getProgramsList,
  addUniversityCatalogEntry,
  renameUniversityCatalogEntry,
  removeUniversityCatalogEntry,
  getLastSelectedUniversity,
  setLastSelectedUniversity,
  getLastSelectedSchool,
  setLastSelectedSchool,
  getCourseNamesList
} from '../lib/universityCatalog';

describe('universityCatalog', () => {
  beforeEach(() => {
    window.localStorage.removeItem(UNIVERSITY_CATALOG_STORAGE_KEY);
  });

  it('provee listas base limpias de universidades, facultades y programas', () => {
    const unis = getUniversitiesList();
    const faculties = getFacultiesList();
    const programs = getProgramsList();

    expect(unis.length).toBeGreaterThanOrEqual(BASE_UNIVERSITIES.length);
    expect(unis.every((item) => item.isBase)).toBe(true);
    expect(unis.some((item) => item.label === 'Universidad de Cartagena')).toBe(true);
    expect(unis.some((item) => item.label === 'Universidad de Córdoba')).toBe(true);

    expect(faculties.length).toBe(BASE_FACULTIES.length);
    expect(faculties.some((item) => item.label === 'Facultad de Ingeniería')).toBe(true);

    expect(programs.some((item) => item.label === 'Ingeniería de Software')).toBe(true);
    expect(programs.some((item) => item.label === 'Psicología')).toBe(true);
  });

  it('prioriza programas de la facultad seleccionada al inicio sin ocultar otros programas', () => {
    const programs = getProgramsList('Facultad de Ingeniería');
    const firstNonMatchingIdx = programs.findIndex(
      (p) => p.group !== 'Programas de Facultad de Ingeniería'
    );

    expect(programs[0].group).toBe('Programas de Facultad de Ingeniería');
    expect(programs[0].label).toMatch(/Ingeniería/i);
    expect(firstNonMatchingIdx).toBeGreaterThan(0);
    expect(programs.slice(firstNonMatchingIdx).every((p) => p.group === 'Otros programas')).toBe(true);
    expect(programs.some((p) => p.label === 'Psicología')).toBe(true);
  });

  it('agrega entradas personalizadas, evita duplicados con tildes/mayúsculas y permite renombrar o eliminar', () => {
    const dupBase = addUniversityCatalogEntry('universidades', '  universidad de cartagena ');
    expect(dupBase.ok).toBe(false);

    const created = addUniversityCatalogEntry('universidades', '  Universidad del Sinú  ');
    expect(created.ok).toBe(true);
    expect(created.label).toBe('Universidad del Sinú');

    const dupCustom = addUniversityCatalogEntry('universidades', 'universidad del sinu');
    expect(dupCustom.ok).toBe(false);

    const renamed = renameUniversityCatalogEntry(
      'universidades',
      'Universidad del Sinú',
      'Universidad del Sinú - Elías Bechara'
    );
    expect(renamed.ok).toBe(true);
    expect(
      getUniversitiesList().some(
        (u) => u.label === 'Universidad del Sinú - Elías Bechara' && !u.isBase
      )
    ).toBe(true);

    const removed = removeUniversityCatalogEntry(
      'universidades',
      'Universidad del Sinú - Elías Bechara'
    );
    expect(removed.ok).toBe(true);
    expect(
      getUniversitiesList().some((u) => u.label === 'Universidad del Sinú - Elías Bechara')
    ).toBe(false);
  });

  it('vincula un programa nuevo a la facultad activa y recuerda la última universidad elegida', () => {
    const progRes = addUniversityCatalogEntry('programas', 'Ingeniería Biomédica', {
      faculty: 'Facultad de Ingeniería'
    });
    expect(progRes.ok).toBe(true);

    const filtered = getProgramsList('Facultad de Ingeniería');
    const addedItem = filtered.find((p) => p.label === 'Ingeniería Biomédica');
    expect(addedItem).toBeDefined();
    expect(addedItem.isBase).toBe(false);
    expect(addedItem.group).toBe('Programas de Facultad de Ingeniería');

    setLastSelectedUniversity('Universidad de Cartagena');
    expect(getLastSelectedUniversity()).toBe('Universidad de Cartagena');
  });

  it('provee nombres base de cursos y materias y permite agregar o renombrar cursos personalizados', () => {
    const uniCourses = getCourseNamesList('university');
    const schoolSubjects = getCourseNamesList('school');

    expect(uniCourses.some((c) => c.label === 'Cálculo Integral' && c.isBase)).toBe(true);
    expect(schoolSubjects.some((c) => c.label === 'Matemáticas' && c.isBase)).toBe(true);

    const added = addUniversityCatalogEntry('cursos_uni', 'Arquitectura Cloud');
    expect(added.ok).toBe(true);
    expect(
      getCourseNamesList('university').some((c) => c.label === 'Arquitectura Cloud' && !c.isBase)
    ).toBe(true);

    const renamed = renameUniversityCatalogEntry(
      'cursos_uni',
      'Arquitectura Cloud',
      'Arquitectura Cloud Native'
    );
    expect(renamed.ok).toBe(true);
    expect(
      getCourseNamesList('university').some((c) => c.label === 'Arquitectura Cloud Native')
    ).toBe(true);
  });

  it('provee colegios base, permite agregar o renombrar colegios y recuerda el último seleccionado', () => {
    const baseSchools = getSchoolsList();
    expect(baseSchools.length).toBeGreaterThanOrEqual(BASE_SCHOOLS.length);
    expect(baseSchools.every((s) => s.isBase)).toBe(true);
    expect(baseSchools.some((s) => s.label === 'I.E. Loperena')).toBe(true);

    const added = addUniversityCatalogEntry('colegios', '  I.E. San José  ');
    expect(added.ok).toBe(true);
    expect(added.label).toBe('I.E. San José');
    expect(getSchoolsList().some((s) => s.label === 'I.E. San José' && !s.isBase)).toBe(true);

    setLastSelectedSchool('I.E. San José');
    expect(getLastSelectedSchool()).toBe('I.E. San José');

    const renamed = renameUniversityCatalogEntry(
      'colegios',
      'I.E. San José',
      'I.E. San José Sede Norte'
    );
    expect(renamed.ok).toBe(true);
    expect(getSchoolsList().some((s) => s.label === 'I.E. San José Sede Norte')).toBe(true);
    expect(getLastSelectedSchool()).toBe('I.E. San José Sede Norte');
  });
});
