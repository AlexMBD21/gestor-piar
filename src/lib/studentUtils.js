// Utilidades puras para gestión de estudiantes (Colegio y Universidad) y su vinculación con expedientes PIAR

export const STUDENT_AREAS = {
  SCHOOL: 'school',
  UNIVERSITY: 'university'
};

export const SCHOOL_GRADES = [
  'Transición',
  '1°',
  '2°',
  '3°',
  '4°',
  '5°',
  '6°',
  '7°',
  '8°',
  '9°',
  '10°',
  '11°'
];

export const SCHOOL_SHIFTS = ['Mañana', 'Tarde', 'Única', 'Virtual'];

export const UNIVERSITY_MODALITIES = ['Presencial', 'Virtual', 'Híbrida'];

export const UNIVERSITY_SEMESTERS = [
  '1° Semestre',
  '2° Semestre',
  '3° Semestre',
  '4° Semestre',
  '5° Semestre',
  '6° Semestre',
  '7° Semestre',
  '8° Semestre',
  '9° Semestre',
  '10° Semestre'
];

function cleanStr(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value).trim();
}

function normalizeArea(area) {
  return area === STUDENT_AREAS.UNIVERSITY ? STUDENT_AREAS.UNIVERSITY : STUDENT_AREAS.SCHOOL;
}

/**
 * Determina el área académica ('school' | 'university') de un estudiante, PIAR o registro legado.
 */
export function getStudentArea(record) {
  if (!record || typeof record !== 'object') return STUDENT_AREAS.SCHOOL;
  if (
    record.area === STUDENT_AREAS.UNIVERSITY ||
    record.piar_type === STUDENT_AREAS.UNIVERSITY ||
    record.data?.studentOrigin === STUDENT_AREAS.UNIVERSITY
  ) {
    return STUDENT_AREAS.UNIVERSITY;
  }
  return STUDENT_AREAS.SCHOOL;
}

export function isUniversityRecord(record) {
  return getStudentArea(record) === STUDENT_AREAS.UNIVERSITY;
}

export function createEmptySubject(index = 1) {
  return {
    id: `mat-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    courseId: '',
    semestre: '',
    asignatura: '',
    objetivos: '',
    barreras: '',
    ajustes: '',
    evaluacion: ''
  };
}

export function createInitialStudentFormState(area = STUDENT_AREAS.SCHOOL) {
  const normalizedArea = normalizeArea(area);
  return {
    area: normalizedArea,
    nombres: '',
    apellidos: '',
    numeroIdentificacion: '',
    edad: '',
    // Campos Colegio
    institucion: '',
    sede: '',
    grado: '',
    jornada: 'Mañana',
    // Campos Universidad
    universidad: '',
    facultad: '',
    programaAcademico: '',
    semestre: '1° Semestre',
    modalidad: 'Presencial',
    // Perfil DUA opcional
    condicionEstudiante: '',
    informacionEstudiante: '',
    estiloAprendizaje: '',
    fortalezas: '',
    necesidadesApoyo: '',
    acuerdosAcompanamiento: '',
    materias: [createEmptySubject(1)]
  };
}

/**
 * Construye la etiqueta académica legible según el área:
 * - school: "Grado 10°", "Transición", etc.
 * - university: "6° Semestre · Ingeniería de Software"
 */
export function buildAcademicLabel(area, formState = {}) {
  const normalizedArea = normalizeArea(area);
  const safeForm = formState && typeof formState === 'object' ? formState : {};

  if (normalizedArea === STUDENT_AREAS.UNIVERSITY) {
    const cleanSem = cleanStr(safeForm.semestre);
    const cleanProg = cleanStr(safeForm.programaAcademico);
    if (cleanSem && cleanProg) return `${cleanSem} · ${cleanProg}`;
    if (cleanProg) return cleanProg;
    if (cleanSem) return `Universitario · ${cleanSem}`;
    return 'Educación Superior';
  }

  const cleanGrado = cleanStr(safeForm.grado);
  if (!cleanGrado) return '';
  if (/^grado\b/i.test(cleanGrado) || /^transici[oó]n$/i.test(cleanGrado)) {
    return cleanGrado;
  }
  return `Grado ${cleanGrado}`;
}

function sanitizeMaterias(rawMaterias) {
  if (!Array.isArray(rawMaterias)) return [];
  return rawMaterias
    .map((m, idx) => ({
      id: cleanStr(m?.id) || `mat-${idx + 1}`,
      ...(cleanStr(m?.courseId) ? { courseId: cleanStr(m?.courseId) } : {}),
      ...(cleanStr(m?.semestre) ? { semestre: cleanStr(m?.semestre) } : {}),
      asignatura: cleanStr(m?.asignatura),
      objetivos: cleanStr(m?.objetivos),
      barreras: cleanStr(m?.barreras),
      ajustes: cleanStr(m?.ajustes),
      evaluacion: cleanStr(m?.evaluacion)
    }))
    .filter((m) => m.asignatura.length > 0);
}

/**
 * Construye el payload persistible para `public.students`.
 */
export function buildStudentPayload(area, formState = {}, existingStudent = null) {
  const resolvedArea = normalizeArea(area);
  const safeForm = formState && typeof formState === 'object' ? formState : {};
  const existingProfile =
    existingStudent?.profile_data && typeof existingStudent.profile_data === 'object'
      ? existingStudent.profile_data
      : {};

  const nombres = cleanStr(safeForm.nombres);
  const apellidos = cleanStr(safeForm.apellidos);
  const fullName =
    `${nombres} ${apellidos}`.replace(/\s+/g, ' ').trim() ||
    (resolvedArea === STUDENT_AREAS.UNIVERSITY ? 'Estudiante Universitario' : 'Estudiante');
  const cleanDoc = cleanStr(safeForm.numeroIdentificacion).replace(/\s+/g, '');
  const academicLabel = buildAcademicLabel(resolvedArea, safeForm);
  const materias = sanitizeMaterias(safeForm.materias);

  const baseProfile = {
    ...existingProfile,
    nombres,
    apellidos,
    numeroIdentificacion: cleanDoc,
    edad: cleanStr(safeForm.edad),
    condicionEstudiante: cleanStr(safeForm.condicionEstudiante),
    informacionEstudiante: cleanStr(safeForm.informacionEstudiante),
    estiloAprendizaje: cleanStr(safeForm.estiloAprendizaje),
    fortalezas: cleanStr(safeForm.fortalezas),
    necesidadesApoyo: cleanStr(safeForm.necesidadesApoyo),
    acuerdosAcompanamiento: cleanStr(safeForm.acuerdosAcompanamiento),
    materias,
    updatedAt: new Date().toISOString()
  };

  const profileData =
    resolvedArea === STUDENT_AREAS.UNIVERSITY
      ? {
          ...baseProfile,
          universidad: cleanStr(safeForm.universidad),
          facultad: cleanStr(safeForm.facultad),
          programaAcademico: cleanStr(safeForm.programaAcademico),
          semestre: cleanStr(safeForm.semestre, '1° Semestre') || '1° Semestre',
          modalidad: cleanStr(safeForm.modalidad, 'Presencial') || 'Presencial'
        }
      : {
          ...baseProfile,
          institucion: cleanStr(safeForm.institucion),
          sede: cleanStr(safeForm.sede),
          grado: cleanStr(safeForm.grado),
          jornada: cleanStr(safeForm.jornada, 'Mañana') || 'Mañana'
        };

  return {
    area: resolvedArea,
    full_name: fullName,
    document_number: cleanDoc || null,
    academic_label: academicLabel,
    profile_data: profileData
  };
}

/**
 * Convierte un registro de `public.students` (o un registro legado) en estado editable para el formulario.
 */
export function extractStudentFormState(student) {
  const area = getStudentArea(student);
  const profile =
    (student?.profile_data && typeof student.profile_data === 'object' ? student.profile_data : null) ||
    (student?.data?.universityProfile && typeof student.data.universityProfile === 'object'
      ? student.data.universityProfile
      : null) ||
    {};
  const est = student?.data?.anexo1?.estudiante || {};
  const inst = student?.data?.anexo1?.institucion || {};
  const gen2 = student?.data?.anexo2?.general || {};

  const rawFullName = cleanStr(student?.full_name || student?.nombre || student?.data?.estudianteNombre);
  const fallbackParts = rawFullName ? rawFullName.split(/\s+/) : [];
  const splitIdx = Math.ceil(fallbackParts.length / 2);

  const nombres = cleanStr(profile.nombres || est.nombres) || fallbackParts.slice(0, splitIdx).join(' ');
  const apellidos = cleanStr(profile.apellidos || est.apellidos) || fallbackParts.slice(splitIdx).join(' ');

  const rawMaterias = Array.isArray(profile.materias) ? profile.materias : [];
  const materias =
    rawMaterias.length > 0
      ? rawMaterias.map((m, idx) => ({
          id: cleanStr(m?.id) || `mat-${idx + 1}`,
          courseId: cleanStr(m?.courseId),
          semestre: cleanStr(m?.semestre),
          asignatura: cleanStr(m?.asignatura),
          objetivos: cleanStr(m?.objetivos),
          barreras: cleanStr(m?.barreras),
          ajustes: cleanStr(m?.ajustes),
          evaluacion: cleanStr(m?.evaluacion)
        }))
      : [createEmptySubject(1)];

  const rawGrado = cleanStr(profile.grado || est.gradoAspirado || student?.grado || student?.academic_label);
  const normalizedGrado = rawGrado.replace(/^Grado\s+/i, '').trim();

  return {
    area,
    nombres,
    apellidos,
    numeroIdentificacion: cleanStr(
      student?.document_number || profile.numeroIdentificacion || est.numeroIdentificacion
    ),
    edad: cleanStr(profile.edad || est.edad),
    institucion: cleanStr(profile.institucion || inst.nombreIE || gen2.institucion),
    sede: cleanStr(profile.sede || inst.sede || gen2.sede),
    grado: normalizedGrado,
    jornada: cleanStr(profile.jornada || gen2.jornada, 'Mañana') || 'Mañana',
    universidad: cleanStr(profile.universidad),
    facultad: cleanStr(profile.facultad),
    programaAcademico: cleanStr(profile.programaAcademico),
    semestre: cleanStr(profile.semestre, '1° Semestre') || '1° Semestre',
    modalidad: cleanStr(profile.modalidad, 'Presencial') || 'Presencial',
    condicionEstudiante: cleanStr(profile.condicionEstudiante),
    informacionEstudiante: cleanStr(profile.informacionEstudiante),
    estiloAprendizaje: cleanStr(profile.estiloAprendizaje),
    fortalezas: cleanStr(profile.fortalezas),
    necesidadesApoyo: cleanStr(profile.necesidadesApoyo),
    acuerdosAcompanamiento: cleanStr(profile.acuerdosAcompanamiento),
    materias
  };
}

/**
 * Construye una etiqueta de periodo sugerida para un nuevo expediente PIAR.
 * Ej: "2026 · Grado 10°" (Colegio) o "2026 · 6° Semestre" (Universidad).
 */
export function buildDefaultPeriodLabel(student, year = new Date().getFullYear()) {
  const safeYear = String(year || new Date().getFullYear()).trim();
  if (!student || typeof student !== 'object') return safeYear;

  const area = getStudentArea(student);
  const profile =
    (student.profile_data && typeof student.profile_data === 'object' ? student.profile_data : null) ||
    (student.data?.universityProfile && typeof student.data.universityProfile === 'object'
      ? student.data.universityProfile
      : null) ||
    {};

  if (area === STUDENT_AREAS.UNIVERSITY) {
    const semestre = cleanStr(profile.semestre);
    if (semestre) return `${safeYear} · ${semestre}`;
    const academic = cleanStr(student.academic_label || student.grado);
    return academic ? `${safeYear} · ${academic}` : safeYear;
  }

  const academic =
    cleanStr(student.academic_label) ||
    buildAcademicLabel(STUDENT_AREAS.SCHOOL, { grado: profile.grado || student.grado });
  return academic ? `${safeYear} · ${academic}` : safeYear;
}

/**
 * Construye una opción estructurada para CustomSelect a partir de un estudiante de `public.students`.
 */
export function buildStudentSelectOption(student, { includeGroup = false } = {}) {
  if (!student || typeof student !== 'object') return null;

  const isUni = isUniversityRecord(student);
  const profile =
    (student.profile_data && typeof student.profile_data === 'object' ? student.profile_data : null) ||
    (student.data?.universityProfile && typeof student.data.universityProfile === 'object'
      ? student.data.universityProfile
      : null) ||
    {};

  if (isUni) {
    const sublabel =
      cleanStr(student.academic_label) ||
      buildAcademicLabel(STUDENT_AREAS.UNIVERSITY, profile);
    return {
      value: student.id,
      label: cleanStr(student.full_name || student.nombre) || 'Estudiante Universitario',
      sublabel,
      badge: 'UNI',
      badgeTone: 'is-uni',
      group: includeGroup ? 'Universidad' : ''
    };
  }

  const sublabel =
    cleanStr(student.academic_label) ||
    buildAcademicLabel(STUDENT_AREAS.SCHOOL, { grado: profile.grado || student.grado }) ||
    'Colegio';

  return {
    value: student.id,
    label: cleanStr(student.full_name || student.nombre) || 'Estudiante',
    sublabel,
    badge: 'COL',
    badgeTone: 'is-piar',
    group: includeGroup ? 'Colegio' : ''
  };
}

/**
 * Normaliza el nombre completo para comparación libre de tildes, mayúsculas y espacios extras.
 */
export function normalizeStudentNameForCompare(rawName = '') {
  return cleanStr(rawName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Normaliza el número de documento quitando espacios, puntos y guiones.
 */
export function normalizeStudentDocumentForCompare(rawDoc = '') {
  return cleanStr(rawDoc).replace(/[\s.-]+/g, '').toLowerCase();
}

/**
 * Valida si ya existe un estudiante registrado (en Colegio o Universidad) con el mismo
 * número de documento o con el mismo nombre completo normalizado.
 *
 * @param {Array<object>} existingStudents Lista global de estudiantes (Colegio + Universidad)
 * @param {{ full_name?: string, nombres?: string, apellidos?: string, document_number?: string, numeroIdentificacion?: string }} candidate
 * @param {{ excludeId?: string | null }} [options]
 * @returns {{ reason: 'document' | 'name', existing: object, message: string } | null}
 */
export function findDuplicateStudent(
  existingStudents = [],
  candidate = {},
  { excludeId = null, checkDocument = true, checkName = true } = {}
) {
  if (!Array.isArray(existingStudents) || existingStudents.length === 0 || !candidate) {
    return null;
  }

  const candidateRawDoc =
    candidate.document_number ??
    candidate.numeroIdentificacion ??
    candidate.profile_data?.numeroIdentificacion ??
    '';
  const candidateDoc = normalizeStudentDocumentForCompare(candidateRawDoc);

  const candidateRawName =
    cleanStr(candidate.full_name) ||
    `${cleanStr(candidate.nombres)} ${cleanStr(candidate.apellidos)}`.trim();
  const candidateName = normalizeStudentNameForCompare(candidateRawName);

  // 1. Coincidencia exacta por documento (prioridad alta, aplica en Colegio y Universidad)
  if (checkDocument && candidateDoc) {
    const byDoc = existingStudents.find((s) => {
      if (!s || (excludeId && s.id === excludeId)) return false;
      const existingDoc = normalizeStudentDocumentForCompare(
        s.document_number ?? s.profile_data?.numeroIdentificacion ?? ''
      );
      return Boolean(existingDoc) && existingDoc === candidateDoc;
    });

    if (byDoc) {
      const existingArea = isUniversityRecord(byDoc) ? 'Universidad' : 'Colegio';
      const existingName = cleanStr(byDoc.full_name || byDoc.nombre) || 'otro estudiante';
      return {
        reason: 'document',
        existing: byDoc,
        message: `Ya existe un estudiante registrado con el documento ${cleanStr(candidateRawDoc)} (${existingName} · ${existingArea}).`
      };
    }
  }

  // 2. Coincidencia por nombre completo normalizado (salvo que ambos tengan documentos distintos verificados)
  if (checkName && candidateName) {
    const byName = existingStudents.find((s) => {
      if (!s || (excludeId && s.id === excludeId)) return false;
      const existingName = normalizeStudentNameForCompare(
        s.full_name ||
          s.nombre ||
          `${cleanStr(s.profile_data?.nombres)} ${cleanStr(s.profile_data?.apellidos)}`.trim()
      );
      if (!existingName || existingName !== candidateName) return false;

      const existingDoc = normalizeStudentDocumentForCompare(
        s.document_number ?? s.profile_data?.numeroIdentificacion ?? ''
      );
      if (candidateDoc && existingDoc && candidateDoc !== existingDoc) {
        return false;
      }
      return true;
    });

    if (byName) {
      const existingArea = isUniversityRecord(byName) ? 'Universidad' : 'Colegio';
      const existingName = cleanStr(byName.full_name || byName.nombre) || candidateRawName;
      const existingRawDoc = cleanStr(byName.document_number ?? byName.profile_data?.numeroIdentificacion);
      const docHint = existingRawDoc ? ` · Doc: ${existingRawDoc}` : '';
      return {
        reason: 'name',
        existing: byName,
        message: `El estudiante "${existingName}" ya está registrado en ${existingArea}${docHint}.`
      };
    }
  }

  return null;
}
