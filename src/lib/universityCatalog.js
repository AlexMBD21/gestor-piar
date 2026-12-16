// Catálogo base y persistencia local de Universidades, Facultades y Programas Académicos

export const UNIVERSITY_CATALOG_STORAGE_KEY = 'piar_university_catalog_v1';
export const CREATE_NEW_CATALOG_ENTRY_VALUE = '__create_new_catalog_entry__';

export const BASE_UNIVERSITIES = [
  'Universidad de Cartagena',
  'Universidad de Córdoba',
  'Universidad Popular del Cesar',
  'Universidad Tecnológica de Bolívar',
  'Universidad del Atlántico',
  'Universidad del Norte',
  'Universidad Nacional de Colombia',
  'Universidad Nacional Abierta y a Distancia (UNAD)',
  'Corporación Universitaria del Caribe (CECAR)',
  'Fundación Universitaria Tecnológico Comfenalco'
];

export const BASE_FACULTIES = [
  'Facultad de Ingeniería',
  'Facultad de Ciencias de la Salud',
  'Facultad de Ciencias Económicas',
  'Facultad de Ciencias Sociales y Humanas',
  'Facultad de Educación',
  'Facultad de Derecho y Ciencias Políticas',
  'Facultad de Ciencias Básicas',
  'Facultad de Arquitectura y Diseño'
];

export const BASE_PROGRAMS_BY_FACULTY = {
  'Facultad de Ingeniería': [
    'Ingeniería de Software',
    'Ingeniería de Sistemas',
    'Ingeniería Industrial',
    'Ingeniería Civil',
    'Ingeniería Mecánica',
    'Ingeniería Electrónica',
    'Ingeniería Química',
    'Ingeniería Ambiental'
  ],
  'Facultad de Ciencias de la Salud': [
    'Medicina',
    'Enfermería',
    'Odontología',
    'Bacteriología',
    'Fisioterapia',
    'Fonoaudiología',
    'Nutrición y Dietética'
  ],
  'Facultad de Ciencias Económicas': [
    'Administración de Empresas',
    'Contaduría Pública',
    'Economía',
    'Finanzas y Negocios Internacionales',
    'Mercadeo'
  ],
  'Facultad de Ciencias Sociales y Humanas': [
    'Psicología',
    'Trabajo Social',
    'Comunicación Social',
    'Sociología',
    'Historia'
  ],
  'Facultad de Educación': [
    'Licenciatura en Educación Infantil',
    'Licenciatura en Educación Especial',
    'Licenciatura en Matemáticas',
    'Licenciatura en Lenguas Extranjeras',
    'Licenciatura en Ciencias Naturales'
  ],
  'Facultad de Derecho y Ciencias Políticas': [
    'Derecho',
    'Ciencia Política',
    'Relaciones Internacionales'
  ],
  'Facultad de Ciencias Básicas': [
    'Matemáticas',
    'Biología',
    'Química',
    'Física',
    'Estadística'
  ],
  'Facultad de Arquitectura y Diseño': [
    'Arquitectura',
    'Diseño Gráfico',
    'Diseño Industrial'
  ]
};

export const BASE_UNIVERSITY_COURSES_BY_GROUP = {
  'Ingeniería y Tecnología': [
    'Cálculo Diferencial',
    'Cálculo Integral',
    'Álgebra Lineal',
    'Estructuras de Datos',
    'Bases de Datos',
    'Ingeniería de Software',
    'Arquitectura de Software',
    'Redes de Computadores',
    'Sistemas Operativos',
    'Inteligencia Artificial',
    'Software Project'
  ],
  'Ciencias Básicas y Generales': [
    'Metodología de la Investigación',
    'Estadística Inferencial',
    'Física Mecánica',
    'Ética Profesional',
    'Comunicación Oral y Escrita'
  ],
  'Salud, Humanas y Derecho': [
    'Psicología General',
    'Neuropsicología',
    'Anatomía Humana',
    'Derecho Constitucional',
    'Contabilidad General',
    'Administración General'
  ]
};

export const BASE_SCHOOL_SUBJECTS = [
  'Matemáticas',
  'Lengua Castellana',
  'Ciencias Naturales',
  'Ciencias Sociales',
  'Inglés',
  'Educación Física',
  'Educación Artística',
  'Tecnología e Informática',
  'Ética y Valores'
];

export const BASE_SCHOOLS = [
  'I.E. Nacional Agustín Codazzi',
  'I.E. Alfonso López Pumarejo',
  'I.E. Loperena',
  'I.E. Pedro Castro Monsalvo (INSTPECAM)',
  'I.E. Rafael Valle Meza',
  'I.E. Prudencia Daza',
  'I.E. Técnico Industrial',
  'I.E. José Eugenio Martínez',
  'Colegio Santa Fe',
  'Colegio Comfacesar'
];

function collapseSpaces(rawValue) {
  if (rawValue === null || rawValue === undefined) return '';
  return String(rawValue).trim().replace(/\s+/g, ' ');
}

function normalizeCatalogKey(rawValue) {
  return collapseSpaces(rawValue)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window?.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function getBaseListForKind(kind) {
  if (kind === 'universidades') return BASE_UNIVERSITIES;
  if (kind === 'facultades') return BASE_FACULTIES;
  if (kind === 'programas') {
    return Object.values(BASE_PROGRAMS_BY_FACULTY).flat();
  }
  if (kind === 'cursos_uni') {
    return Object.values(BASE_UNIVERSITY_COURSES_BY_GROUP).flat();
  }
  if (kind === 'cursos_school') {
    return BASE_SCHOOL_SUBJECTS;
  }
  if (kind === 'colegios') {
    return BASE_SCHOOLS;
  }
  return [];
}

function sanitizeCustomStringList(rawList, baseList) {
  if (!Array.isArray(rawList)) return [];
  const baseKeys = new Set(baseList.map(normalizeCatalogKey));
  const seen = new Set();
  const cleaned = [];

  for (const item of rawList) {
    if (typeof item !== 'string') continue;
    const label = collapseSpaces(item);
    const key = normalizeCatalogKey(label);
    if (label.length < 3 || baseKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(label);
  }
  return cleaned;
}

function sanitizeCustomPrograms(rawList) {
  if (!Array.isArray(rawList)) return [];
  const baseKeys = new Set(getBaseListForKind('programas').map(normalizeCatalogKey));
  const seen = new Set();
  const cleaned = [];

  for (const item of rawList) {
    const rawNombre = typeof item === 'string' ? item : item?.nombre;
    const nombre = collapseSpaces(rawNombre);
    const key = normalizeCatalogKey(nombre);
    if (nombre.length < 3 || baseKeys.has(key) || seen.has(key)) continue;
    seen.add(key);
    cleaned.push({
      nombre,
      facultad: collapseSpaces(typeof item === 'object' && item ? item.facultad : '')
    });
  }
  return cleaned;
}

function emptyCatalogState() {
  return {
    universidades: [],
    facultades: [],
    programas: [],
    cursos_uni: [],
    cursos_school: [],
    colegios: [],
    lastUniversity: '',
    lastSchool: ''
  };
}

/**
 * Carga el catálogo universitario personalizado desde localStorage de forma segura.
 */
export function loadUniversityCatalog() {
  const storage = getSafeStorage();
  if (!storage) return emptyCatalogState();

  try {
    const raw = storage.getItem(UNIVERSITY_CATALOG_STORAGE_KEY);
    if (!raw) return emptyCatalogState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyCatalogState();

    return {
      universidades: sanitizeCustomStringList(parsed.universidades, BASE_UNIVERSITIES),
      facultades: sanitizeCustomStringList(parsed.facultades, BASE_FACULTIES),
      programas: sanitizeCustomPrograms(parsed.programas),
      cursos_uni: sanitizeCustomStringList(
        parsed.cursos_uni,
        getBaseListForKind('cursos_uni')
      ),
      cursos_school: sanitizeCustomStringList(
        parsed.cursos_school,
        BASE_SCHOOL_SUBJECTS
      ),
      colegios: sanitizeCustomStringList(parsed.colegios, BASE_SCHOOLS),
      lastUniversity: collapseSpaces(parsed.lastUniversity),
      lastSchool: collapseSpaces(parsed.lastSchool)
    };
  } catch {
    return emptyCatalogState();
  }
}

function persistUniversityCatalog(catalog) {
  const storage = getSafeStorage();
  if (!storage) return { ok: true };
  try {
    storage.setItem(UNIVERSITY_CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'No se pudo guardar en el almacenamiento local del navegador.'
    };
  }
}

function buildFlatEntries(baseList, customList) {
  return [
    ...baseList.map((label) => ({ label, isBase: true })),
    ...customList.map((label) => ({ label, isBase: false }))
  ];
}

export function getUniversitiesList() {
  const catalog = loadUniversityCatalog();
  return buildFlatEntries(BASE_UNIVERSITIES, catalog.universidades);
}

export function getFacultiesList() {
  const catalog = loadUniversityCatalog();
  return buildFlatEntries(BASE_FACULTIES, catalog.facultades);
}

export function getSchoolsList() {
  const catalog = loadUniversityCatalog();
  return buildFlatEntries(BASE_SCHOOLS, catalog.colegios);
}

/**
 * Devuelve la lista base + personalizada de cursos universitarios o asignaturas escolares.
 */
export function getCourseNamesList(area = 'university') {
  const catalog = loadUniversityCatalog();
  if (area === 'school') {
    return [
      ...BASE_SCHOOL_SUBJECTS.map((label) => ({
        label,
        isBase: true,
        group: 'Asignaturas escolares base'
      })),
      ...catalog.cursos_school.map((label) => ({
        label,
        isBase: false,
        group: 'Asignaturas personalizadas'
      }))
    ];
  }

  const list = [];
  for (const [groupName, items] of Object.entries(BASE_UNIVERSITY_COURSES_BY_GROUP)) {
    for (const label of items) {
      list.push({ label, isBase: true, group: groupName });
    }
  }
  for (const label of catalog.cursos_uni) {
    list.push({ label, isBase: false, group: 'Cursos personalizados' });
  }
  return list;
}

/**
 * Devuelve todos los programas académicos; si se indica facultad, prioriza los de esa facultad arriba.
 */
export function getProgramsList(selectedFaculty = '') {
  const catalog = loadUniversityCatalog();
  const cleanFaculty = collapseSpaces(selectedFaculty);
  const facultyKey = normalizeCatalogKey(cleanFaculty);

  const allEntries = [];
  for (const [facName, progNames] of Object.entries(BASE_PROGRAMS_BY_FACULTY)) {
    for (const nombre of progNames) {
      allEntries.push({ label: nombre, faculty: facName, isBase: true });
    }
  }
  for (const custom of catalog.programas) {
    allEntries.push({
      label: custom.nombre,
      faculty: custom.facultad || 'Personalizados',
      isBase: false
    });
  }

  if (!facultyKey) {
    return allEntries.map((item) => ({
      ...item,
      group: item.faculty
    }));
  }

  const matched = [];
  const others = [];
  const matchedGroupLabel = `Programas de ${cleanFaculty}`;

  for (const item of allEntries) {
    if (normalizeCatalogKey(item.faculty) === facultyKey) {
      matched.push({ ...item, group: matchedGroupLabel });
    } else {
      others.push({ ...item, group: 'Otros programas' });
    }
  }

  if (matched.length === 0) {
    return allEntries.map((item) => ({
      ...item,
      group: item.faculty
    }));
  }

  return [...matched, ...others];
}

function validateLabelForKind(kind, rawLabel, catalog, { ignoreKey = '' } = {}) {
  const label = collapseSpaces(rawLabel);
  if (label.length < 3) {
    return { ok: false, error: 'Escribe un nombre válido de al menos 3 caracteres.' };
  }

  const candidateKey = normalizeCatalogKey(label);
  const baseKeys = new Set(getBaseListForKind(kind).map(normalizeCatalogKey));
  const customItems =
    kind === 'programas'
      ? catalog.programas.map((p) => p.nombre)
      : catalog[kind] || [];

  const isDupBase = baseKeys.has(candidateKey);
  const isDupCustom = customItems.some((item) => {
    const key = normalizeCatalogKey(item);
    return key === candidateKey && key !== ignoreKey;
  });

  if (isDupBase || isDupCustom) {
    return { ok: false, error: 'Ese elemento ya existe en el catálogo.' };
  }

  return { ok: true, label };
}

const VALID_CATALOG_KINDS = [
  'universidades',
  'facultades',
  'programas',
  'cursos_uni',
  'cursos_school',
  'colegios'
];

/**
 * Agrega una nueva universidad, facultad, programa o curso al catálogo persistido.
 */
export function addUniversityCatalogEntry(kind, rawLabel, { faculty = '' } = {}) {
  if (!VALID_CATALOG_KINDS.includes(kind)) {
    return { ok: false, error: 'Tipo de catálogo no válido.' };
  }

  const catalog = loadUniversityCatalog();
  const validation = validateLabelForKind(kind, rawLabel, catalog);
  if (!validation.ok) return validation;

  const { label } = validation;
  const nextCatalog = { ...catalog };

  if (kind === 'programas') {
    nextCatalog.programas = [
      ...catalog.programas,
      { nombre: label, facultad: collapseSpaces(faculty) }
    ];
  } else {
    nextCatalog[kind] = [...catalog[kind], label];
  }

  const saved = persistUniversityCatalog(nextCatalog);
  if (!saved.ok) return saved;
  return { ok: true, label };
}

/**
 * Renombra una entrada personalizada existente (las entradas base no se modifican).
 */
export function renameUniversityCatalogEntry(kind, oldLabel, newRawLabel) {
  if (!VALID_CATALOG_KINDS.includes(kind)) {
    return { ok: false, error: 'Tipo de catálogo no válido.' };
  }

  const catalog = loadUniversityCatalog();
  const oldKey = normalizeCatalogKey(oldLabel);
  const validation = validateLabelForKind(kind, newRawLabel, catalog, { ignoreKey: oldKey });
  if (!validation.ok) return validation;

  const { label } = validation;
  const nextCatalog = { ...catalog };
  let found = false;

  if (kind === 'programas') {
    nextCatalog.programas = catalog.programas.map((item) => {
      if (normalizeCatalogKey(item.nombre) === oldKey) {
        found = true;
        return { ...item, nombre: label };
      }
      return item;
    });
  } else {
    nextCatalog[kind] = catalog[kind].map((item) => {
      if (normalizeCatalogKey(item) === oldKey) {
        found = true;
        return label;
      }
      return item;
    });

    if (kind === 'universidades' && normalizeCatalogKey(catalog.lastUniversity) === oldKey) {
      nextCatalog.lastUniversity = label;
    }
    if (kind === 'colegios' && normalizeCatalogKey(catalog.lastSchool) === oldKey) {
      nextCatalog.lastSchool = label;
    }
    if (kind === 'facultades') {
      nextCatalog.programas = catalog.programas.map((item) =>
        normalizeCatalogKey(item.facultad) === oldKey ? { ...item, facultad: label } : item
      );
    }
  }

  if (!found) {
    return { ok: false, error: 'Solo se pueden renombrar opciones personalizadas.' };
  }

  const saved = persistUniversityCatalog(nextCatalog);
  if (!saved.ok) return saved;
  return { ok: true, label };
}

/**
 * Elimina una entrada personalizada del catálogo.
 */
export function removeUniversityCatalogEntry(kind, rawLabel) {
  if (!VALID_CATALOG_KINDS.includes(kind)) {
    return { ok: false, error: 'Tipo de catálogo no válido.' };
  }

  const catalog = loadUniversityCatalog();
  const targetKey = normalizeCatalogKey(rawLabel);
  const nextCatalog = { ...catalog };

  if (kind === 'programas') {
    nextCatalog.programas = catalog.programas.filter(
      (item) => normalizeCatalogKey(item.nombre) !== targetKey
    );
  } else {
    nextCatalog[kind] = catalog[kind].filter((item) => normalizeCatalogKey(item) !== targetKey);
    if (kind === 'universidades' && normalizeCatalogKey(catalog.lastUniversity) === targetKey) {
      nextCatalog.lastUniversity = '';
    }
    if (kind === 'colegios' && normalizeCatalogKey(catalog.lastSchool) === targetKey) {
      nextCatalog.lastSchool = '';
    }
  }

  return persistUniversityCatalog(nextCatalog);
}

export function getLastSelectedUniversity() {
  return loadUniversityCatalog().lastUniversity || '';
}

export function setLastSelectedUniversity(rawLabel) {
  const clean = collapseSpaces(rawLabel);
  if (!clean || clean === CREATE_NEW_CATALOG_ENTRY_VALUE) return;
  const catalog = loadUniversityCatalog();
  if (catalog.lastUniversity === clean) return;
  persistUniversityCatalog({ ...catalog, lastUniversity: clean });
}

export function getLastSelectedSchool() {
  return loadUniversityCatalog().lastSchool || '';
}

export function setLastSelectedSchool(rawLabel) {
  const clean = collapseSpaces(rawLabel);
  if (!clean || clean === CREATE_NEW_CATALOG_ENTRY_VALUE) return;
  const catalog = loadUniversityCatalog();
  if (catalog.lastSchool === clean) return;
  persistUniversityCatalog({ ...catalog, lastSchool: clean });
}
