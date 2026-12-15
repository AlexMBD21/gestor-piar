import {
  STUDENT_AREAS,
  UNIVERSITY_MODALITIES,
  UNIVERSITY_SEMESTERS
} from './studentUtils';

// Utilidades puras para gestionar estudiantes universitarios dentro del Aula Adaptativa IA

export const UNIVERSITY_STUDENT_ORIGIN = STUDENT_AREAS.UNIVERSITY;

export { UNIVERSITY_MODALITIES, UNIVERSITY_SEMESTERS };

/**
 * Determina si un registro pertenece a un estudiante o PIAR universitario
 * (compatible con `public.students.area`, `public.piars.piar_type` y formato legado `data.studentOrigin`).
 */
export function isUniversityStudent(record) {
  return (
    record?.area === UNIVERSITY_STUDENT_ORIGIN ||
    record?.piar_type === UNIVERSITY_STUDENT_ORIGIN ||
    record?.data?.studentOrigin === UNIVERSITY_STUDENT_ORIGIN
  );
}

export function createEmptyUniversitySubject(index = 1) {
  return {
    id: `uni-mat-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    courseId: '',
    semestre: '',
    asignatura: '',
    objetivos: '',
    barreras: '',
    ajustes: '',
    evaluacion: ''
  };
}

export function createInitialUniversityFormState() {
  return {
    nombres: '',
    apellidos: '',
    numeroIdentificacion: '',
    edad: '',
    universidad: '',
    facultad: '',
    programaAcademico: '',
    semestre: '1° Semestre',
    modalidad: 'Presencial',
    condicionEstudiante: '',
    informacionEstudiante: '',
    estiloAprendizaje: '',
    fortalezas: '',
    necesidadesApoyo: '',
    acuerdosAcompanamiento: '',
    materias: [createEmptyUniversitySubject(1)]
  };
}

export function buildUniversityGradeLabel(semestre = '', programaAcademico = '') {
  const cleanSem = String(semestre || '').trim();
  const cleanProg = String(programaAcademico || '').trim();
  if (cleanSem && cleanProg) return `${cleanSem} · ${cleanProg}`;
  if (cleanProg) return cleanProg;
  if (cleanSem) return `Universitario · ${cleanSem}`;
  return 'Educación Superior';
}

/**
 * Construye el payload JSONB persistible para un estudiante universitario.
 * Si se edita un registro existente, preserva paquetes, telemetría y análisis IA previos.
 */
export function buildUniversityRecordPayload(formState, existingData = null) {
  const nombres = String(formState?.nombres || '').trim();
  const apellidos = String(formState?.apellidos || '').trim();
  const estudianteNombre = `${nombres} ${apellidos}`.replace(/\s+/g, ' ').trim() || 'Estudiante Universitario';
  const programaAcademico = String(formState?.programaAcademico || '').trim();
  const semestre = String(formState?.semestre || '').trim() || '1° Semestre';
  const grado = buildUniversityGradeLabel(semestre, programaAcademico);

  const rawMaterias = Array.isArray(formState?.materias) ? formState.materias : [];
  const materias = rawMaterias
    .map((m, idx) => {
      const courseId = String(m?.courseId || '').trim();
      const matSemestre = String(m?.semestre || '').trim();
      return {
        id: m?.id || `uni-mat-${idx + 1}`,
        ...(courseId ? { courseId } : {}),
        ...(matSemestre ? { semestre: matSemestre } : {}),
        asignatura: String(m?.asignatura || '').trim(),
        objetivos: String(m?.objetivos || '').trim(),
        barreras: String(m?.barreras || '').trim(),
        ajustes: String(m?.ajustes || '').trim(),
        evaluacion: String(m?.evaluacion || '').trim()
      };
    })
    .filter((m) => m.asignatura.length > 0);

  const universityProfile = {
    nombres,
    apellidos,
    numeroIdentificacion: String(formState?.numeroIdentificacion || '').replace(/\s+/g, '').trim(),
    edad: String(formState?.edad || '').trim(),
    universidad: String(formState?.universidad || '').trim(),
    facultad: String(formState?.facultad || '').trim(),
    programaAcademico,
    semestre,
    modalidad: String(formState?.modalidad || 'Presencial').trim() || 'Presencial',
    condicionEstudiante: String(formState?.condicionEstudiante ?? '').trim(),
    informacionEstudiante: String(formState?.informacionEstudiante ?? '').trim(),
    estiloAprendizaje: String(formState?.estiloAprendizaje || '').trim(),
    fortalezas: String(formState?.fortalezas || '').trim(),
    necesidadesApoyo: String(formState?.necesidadesApoyo || '').trim(),
    acuerdosAcompanamiento: String(formState?.acuerdosAcompanamiento || '').trim(),
    materias,
    updatedAt: new Date().toISOString()
  };

  return {
    ...(existingData && typeof existingData === 'object' ? existingData : {}),
    studentOrigin: UNIVERSITY_STUDENT_ORIGIN,
    estudianteNombre,
    grado,
    universityProfile
  };
}

/**
 * Convierte un registro universitario almacenado en el estado editable del formulario.
 */
export function extractUniversityFormState(record) {
  const up = record?.profile_data || record?.data?.universityProfile || {};
  const fallbackNameParts = String(record?.full_name || record?.nombre || '').trim().split(/\s+/);
  const nombres = up.nombres || fallbackNameParts.slice(0, Math.ceil(fallbackNameParts.length / 2)).join(' ');
  const apellidos = up.apellidos || fallbackNameParts.slice(Math.ceil(fallbackNameParts.length / 2)).join(' ');

  const materias =
    Array.isArray(up.materias) && up.materias.length > 0
      ? up.materias.map((m, idx) => ({
          id: m?.id || `uni-mat-${idx + 1}`,
          courseId: String(m?.courseId || '').trim(),
          semestre: String(m?.semestre || '').trim(),
          asignatura: m?.asignatura || '',
          objetivos: m?.objetivos || '',
          barreras: m?.barreras || '',
          ajustes: m?.ajustes || '',
          evaluacion: m?.evaluacion || ''
        }))
      : [createEmptyUniversitySubject(1)];

  return {
    nombres,
    apellidos,
    numeroIdentificacion: record?.document_number || up.numeroIdentificacion || '',
    edad: up.edad || '',
    universidad: up.universidad || '',
    facultad: up.facultad || '',
    programaAcademico: up.programaAcademico || '',
    semestre: up.semestre || '1° Semestre',
    modalidad: up.modalidad || 'Presencial',
    condicionEstudiante: String(up.condicionEstudiante ?? '').trim(),
    informacionEstudiante: String(up.informacionEstudiante ?? '').trim(),
    estiloAprendizaje: up.estiloAprendizaje || '',
    fortalezas: up.fortalezas || '',
    necesidadesApoyo: up.necesidadesApoyo || '',
    acuerdosAcompanamiento: up.acuerdosAcompanamiento || '',
    materias
  };
}

/**
 * Etiqueta escaneable para el selector unificado de estudiantes en el Aula IA.
 */
export function formatAulaStudentOptionLabel(record) {
  if (!record) return '';
  const displayName = record.full_name || record.nombre || '';
  if (isUniversityStudent(record)) {
    const up = record?.profile_data || record?.data?.universityProfile || {};
    const detail = record.academic_label || buildUniversityGradeLabel(up.semestre, up.programaAcademico);
    return `[UNI] ${displayName} — ${detail}`;
  }
  return `[PIAR] ${displayName} — Grado ${record.grado || record.academic_label || 'S/A'}`;
}

/**
 * Construye una opción estructurada (con grupo, badge y subtítulo) para CustomSelect.
 */
export function buildAulaStudentSelectOption(record, { includeGroup = true } = {}) {
  if (!record) return null;
  const displayName = record.full_name || record.nombre || '';
  if (isUniversityStudent(record)) {
    const up = record?.profile_data || record?.data?.universityProfile || {};
    return {
      value: record.id,
      label: displayName || 'Estudiante Universitario',
      sublabel: record.academic_label || buildUniversityGradeLabel(up.semestre, up.programaAcademico),
      badge: 'UNI',
      badgeTone: 'is-uni',
      group: includeGroup ? 'Estudiantes Universitarios' : ''
    };
  }
  return {
    value: record.id,
    label: displayName || 'Estudiante',
    sublabel: record.academic_label || `Grado ${record.grado || 'S/A'}`,
    badge: 'PIAR',
    badgeTone: 'is-piar',
    group: includeGroup ? 'Estudiantes PIAR (Secundaria)' : ''
  };
}
