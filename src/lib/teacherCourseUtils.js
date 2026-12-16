import { normalizeCourseMaterialsBucket } from './studyDocumentUtils';
import { STUDENT_AREAS, UNIVERSITY_SEMESTERS } from './studentUtils';

// Utilidades puras para el catálogo maestro de cursos y materias del docente (por semestre/grado)

export const STORAGE_TEACHER_COURSES_KEY = 'piar_teacher_courses_v1';

function cleanStr(value, fallback = '') {
  if (value === null || value === undefined) return fallback;
  return String(value).trim();
}

function normalizeCourseArea(area) {
  return area === STUDENT_AREAS.SCHOOL ? STUDENT_AREAS.SCHOOL : STUDENT_AREAS.UNIVERSITY;
}

/**
 * Normaliza un texto para comparaciones insensibles a mayúsculas, tildes y espacios múltiples.
 */
export function normalizeCourseCompareText(text = '') {
  return cleanStr(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeGradeForCompare(grado = '') {
  return normalizeCourseCompareText(cleanStr(grado).replace(/^grado\s+/i, ''));
}

/**
 * Crea un registro normalizado de curso/materia del docente con su bucket de materiales (U1 desbloqueada).
 */
export function createTeacherCourseRecord({
  area = STUDENT_AREAS.UNIVERSITY,
  nombre = '',
  semestre = UNIVERSITY_SEMESTERS[0],
  grado = '',
  facultad = '',
  programaAcademico = '',
  objetivos = ''
} = {}) {
  const resolvedArea = normalizeCourseArea(area);
  const nowIso = new Date().toISOString();
  const resolvedSemestre =
    resolvedArea === STUDENT_AREAS.UNIVERSITY
      ? cleanStr(semestre) || UNIVERSITY_SEMESTERS[0]
      : '';
  const resolvedGrado = resolvedArea === STUDENT_AREAS.SCHOOL ? cleanStr(grado) : '';

  return {
    id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    area: resolvedArea,
    nombre: cleanStr(nombre),
    semestre: resolvedSemestre,
    grado: resolvedGrado,
    facultad: resolvedArea === STUDENT_AREAS.UNIVERSITY ? cleanStr(facultad) : '',
    programaAcademico: cleanStr(programaAcademico),
    objetivos: cleanStr(objetivos),
    materialsBucket: normalizeCourseMaterialsBucket(null),
    createdAt: nowIso,
    updatedAt: nowIso
  };
}

/**
 * Normaliza un objeto persistido de curso del docente; devuelve null si es inválido o no tiene nombre.
 */
export function normalizeTeacherCourse(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nombre = cleanStr(raw.nombre);
  if (!nombre) return null;

  const resolvedArea = normalizeCourseArea(raw.area);
  const nowIso = new Date().toISOString();
  const resolvedSemestre =
    resolvedArea === STUDENT_AREAS.UNIVERSITY
      ? cleanStr(raw.semestre) || UNIVERSITY_SEMESTERS[0]
      : '';
  const resolvedGrado = resolvedArea === STUDENT_AREAS.SCHOOL ? cleanStr(raw.grado) : '';

  return {
    id: cleanStr(raw.id) || `tc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    area: resolvedArea,
    nombre,
    semestre: resolvedSemestre,
    grado: resolvedGrado,
    facultad: resolvedArea === STUDENT_AREAS.UNIVERSITY ? cleanStr(raw.facultad) : '',
    programaAcademico: cleanStr(raw.programaAcademico),
    objetivos: cleanStr(raw.objetivos),
    materialsBucket: normalizeCourseMaterialsBucket(raw.materialsBucket),
    createdAt: cleanStr(raw.createdAt) || nowIso,
    updatedAt: cleanStr(raw.updatedAt) || nowIso
  };
}

/**
 * Filtra los cursos disponibles para un estudiante según su área académica y semestre/grado estricto.
 */
export function filterTeacherCoursesForStudent(
  courses = [],
  { area = STUDENT_AREAS.UNIVERSITY, semestre = '', grado = '' } = {}
) {
  if (!Array.isArray(courses) || courses.length === 0) return [];
  const targetArea = normalizeCourseArea(area);

  if (targetArea === STUDENT_AREAS.UNIVERSITY) {
    const targetSem = normalizeCourseCompareText(semestre);
    return courses.filter((course) => {
      if (!course || course.area !== STUDENT_AREAS.UNIVERSITY) return false;
      if (!targetSem) return true;
      return normalizeCourseCompareText(course.semestre) === targetSem;
    });
  }

  const targetGrado = normalizeGradeForCompare(grado);
  return courses.filter((course) => {
    if (!course || course.area !== STUDENT_AREAS.SCHOOL) return false;
    if (!targetGrado) return true;
    return normalizeGradeForCompare(course.grado) === targetGrado;
  });
}

/**
 * Busca el curso maestro correspondiente a una materia del estudiante:
 * 1) Coincidencia exacta por courseId si se provee.
 * 2) Coincidencia por área + nombre normalizado + semestre/grado (si se provee).
 * 3) Respaldo por área + nombre normalizado solo si existe un único curso con ese nombre.
 */
export function findMatchingTeacherCourse(
  courses = [],
  {
    courseId = '',
    area = STUDENT_AREAS.UNIVERSITY,
    subjectName = '',
    semestre = '',
    grado = ''
  } = {}
) {
  if (!Array.isArray(courses) || courses.length === 0) return null;

  const cleanCourseId = cleanStr(courseId);
  if (cleanCourseId) {
    const exactById = courses.find((c) => c?.id === cleanCourseId);
    if (exactById) return exactById;
  }

  const targetArea = normalizeCourseArea(area);
  const targetName = normalizeCourseCompareText(subjectName);
  if (!targetName) return null;

  const sameAreaAndName = courses.filter(
    (c) => c && c.area === targetArea && normalizeCourseCompareText(c.nombre) === targetName
  );
  if (sameAreaAndName.length === 0) return null;

  if (targetArea === STUDENT_AREAS.UNIVERSITY) {
    const targetSem = normalizeCourseCompareText(semestre);
    if (targetSem) {
      const exactSem = sameAreaAndName.find(
        (c) => normalizeCourseCompareText(c.semestre) === targetSem
      );
      if (exactSem) return exactSem;
    }
  } else {
    const targetGrado = normalizeGradeForCompare(grado);
    if (targetGrado) {
      const exactGrado = sameAreaAndName.find(
        (c) => normalizeGradeForCompare(c.grado) === targetGrado
      );
      if (exactGrado) return exactGrado;
    }
  }

  if (sameAreaAndName.length === 1) {
    return sameAreaAndName[0];
  }

  return null;
}

/**
 * Detecta si ya existe un curso duplicado con el mismo nombre en la misma área y semestre/grado.
 */
export function findDuplicateTeacherCourse(
  courses = [],
  {
    area = STUDENT_AREAS.UNIVERSITY,
    nombre = '',
    semestre = '',
    grado = '',
    excludeId = null
  } = {}
) {
  if (!Array.isArray(courses) || courses.length === 0) return null;
  const targetName = normalizeCourseCompareText(nombre);
  if (!targetName) return null;

  const targetArea = normalizeCourseArea(area);
  const targetSem = normalizeCourseCompareText(semestre);
  const targetGrado = normalizeGradeForCompare(grado);

  return (
    courses.find((course) => {
      if (!course || (excludeId && course.id === excludeId)) return false;
      if (course.area !== targetArea) return false;
      if (normalizeCourseCompareText(course.nombre) !== targetName) return false;
      if (targetArea === STUDENT_AREAS.UNIVERSITY) {
        return normalizeCourseCompareText(course.semestre) === targetSem;
      }
      return normalizeGradeForCompare(course.grado) === targetGrado;
    }) || null
  );
}

/**
 * Construye un ítem de materia listo para vincularse al formulario de un estudiante a partir de un curso maestro.
 */
export function buildSubjectFromTeacherCourse(course) {
  return {
    id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    courseId: cleanStr(course?.id),
    asignatura: cleanStr(course?.nombre),
    semestre: cleanStr(course?.semestre),
    grado: cleanStr(course?.grado),
    objetivos: cleanStr(course?.objetivos),
    barreras: '',
    ajustes: '',
    evaluacion: ''
  };
}

/**
 * Serializa un curso del docente para persistirlo en `public.teacher_courses` (sin binarios pesados).
 */
export function serializeCourseForSupabase(course, teacherId) {
  if (!course?.id || !teacherId) return null;
  const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
  const compactSlots = {};
  for (const [slotId, doc] of Object.entries(bucket.slots || {})) {
    if (!doc) {
      compactSlots[slotId] = null;
      continue;
    }
    const { fileDataUrl: _omitBinary, ...rest } = doc;
    compactSlots[slotId] = rest;
  }

  return {
    id: course.id,
    teacher_id: teacherId,
    area: normalizeCourseArea(course.area),
    nombre: cleanStr(course.nombre),
    semestre: cleanStr(course.semestre),
    grado: cleanStr(course.grado),
    facultad: cleanStr(course.facultad),
    programa_academico: cleanStr(course.programaAcademico),
    objetivos: cleanStr(course.objetivos),
    materials_meta: {
      slots: compactSlots,
      unlockedSlots: bucket.unlockedSlots,
      updatedAt: bucket.updatedAt || course.updatedAt || new Date().toISOString()
    },
    created_at: course.createdAt || new Date().toISOString(),
    updated_at: course.updatedAt || new Date().toISOString()
  };
}

/**
 * Reconstruye un curso desde `public.teacher_courses`, preservando binarios locales en `localforage` si existen.
 */
export function deserializeCourseFromSupabase(row, localCourse = null) {
  if (!row?.id || !row?.nombre) return null;
  const remoteBucket = normalizeCourseMaterialsBucket(row.materials_meta);
  const localBucket = localCourse ? normalizeCourseMaterialsBucket(localCourse.materialsBucket) : null;

  if (localBucket) {
    for (const slotId of Object.keys(remoteBucket.slots)) {
      const remoteDoc = remoteBucket.slots[slotId];
      const localDoc = localBucket.slots[slotId];
      if (
        remoteDoc &&
        localDoc?.fileDataUrl &&
        localDoc.fileName === remoteDoc.fileName &&
        !remoteDoc.fileDataUrl
      ) {
        remoteBucket.slots[slotId] = { ...remoteDoc, fileDataUrl: localDoc.fileDataUrl };
      }
    }
  }

  return normalizeTeacherCourse({
    id: row.id,
    area: row.area,
    nombre: row.nombre,
    semestre: row.semestre,
    grado: row.grado,
    facultad: row.facultad,
    programaAcademico: row.programa_academico,
    objetivos: row.objetivos,
    materialsBucket: remoteBucket,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });
}
