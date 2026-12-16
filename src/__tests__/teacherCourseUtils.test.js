import { describe, it, expect } from 'vitest';
import {
  STORAGE_TEACHER_COURSES_KEY,
  normalizeCourseCompareText,
  createTeacherCourseRecord,
  normalizeTeacherCourse,
  filterTeacherCoursesForStudent,
  findMatchingTeacherCourse,
  findDuplicateTeacherCourse,
  buildSubjectFromTeacherCourse
} from '../lib/teacherCourseUtils';
import {
  buildStudentPayload,
  extractStudentFormState,
  createEmptySubject
} from '../lib/studentUtils';
import {
  buildUniversityRecordPayload,
  extractUniversityFormState,
  createEmptyUniversitySubject
} from '../lib/universityStudentUtils';

describe('teacherCourseUtils', () => {
  it('exports the expected storage key and normalizes comparison text without diacritics', () => {
    expect(STORAGE_TEACHER_COURSES_KEY).toBe('piar_teacher_courses_v1');
    expect(normalizeCourseCompareText('  Cálculo   Diferencial  ')).toBe('calculo diferencial');
    expect(normalizeCourseCompareText('5° Semestre')).toBe('5° semestre');
    expect(normalizeCourseCompareText(null)).toBe('');
  });

  it('creates a normalized course record with u1 unlocked and u2..tcc locked', () => {
    const course = createTeacherCourseRecord({
      area: 'university',
      nombre: '  Ciencia de Datos 2  ',
      semestre: '5° Semestre',
      programaAcademico: 'Ingeniería de Software',
      objetivos: 'Limpieza de datos y modelado predictivo.'
    });

    expect(course.id).toBeTruthy();
    expect(course.area).toBe('university');
    expect(course.nombre).toBe('Ciencia de Datos 2');
    expect(course.semestre).toBe('5° Semestre');
    expect(course.grado).toBe('');
    expect(course.programaAcademico).toBe('Ingeniería de Software');
    expect(course.objetivos).toBe('Limpieza de datos y modelado predictivo.');
    expect(course.createdAt).toBeTruthy();
    expect(course.updatedAt).toBeTruthy();

    expect(course.materialsBucket.unlockedSlots).toEqual({
      u1: true,
      u2: false,
      u3: false,
      u4: false,
      tcc: false
    });
    expect(course.materialsBucket.slots).toEqual({
      u1: null,
      u2: null,
      u3: null,
      u4: null,
      tcc: null
    });
  });

  it('returns null from normalizeTeacherCourse for invalid or nameless records', () => {
    expect(normalizeTeacherCourse(null)).toBeNull();
    expect(normalizeTeacherCourse({})).toBeNull();
    expect(normalizeTeacherCourse({ nombre: '   ' })).toBeNull();

    const normalized = normalizeTeacherCourse({
      id: 'tc-1',
      area: 'school',
      nombre: 'Matemáticas',
      grado: '5°',
      materialsBucket: {
        slots: { u1: { fileName: 'guia.pdf' } },
        unlockedSlots: { u1: true, u2: true }
      }
    });
    expect(normalized).not.toBeNull();
    expect(normalized.area).toBe('school');
    expect(normalized.grado).toBe('5°');
    expect(normalized.materialsBucket.slots.u1.fileName).toBe('guia.pdf');
    expect(normalized.materialsBucket.unlockedSlots.u2).toBe(true);
    expect(normalized.materialsBucket.unlockedSlots.u3).toBe(false);
  });

  it('filters courses strictly by area and semester for university and by grade for school', () => {
    const courses = [
      createTeacherCourseRecord({
        area: 'university',
        nombre: 'Ciencia de Datos 2',
        semestre: '5° Semestre'
      }),
      createTeacherCourseRecord({
        area: 'university',
        nombre: 'Arquitectura de Software',
        semestre: '5° Semestre'
      }),
      createTeacherCourseRecord({
        area: 'university',
        nombre: 'Estructuras de Datos',
        semestre: '4° Semestre'
      }),
      createTeacherCourseRecord({
        area: 'school',
        nombre: 'Matemáticas 5',
        grado: '5°'
      }),
      createTeacherCourseRecord({
        area: 'school',
        nombre: 'Ciencias Naturales 6',
        grado: '6°'
      })
    ];

    const uniSem5 = filterTeacherCoursesForStudent(courses, {
      area: 'university',
      semestre: '5° Semestre'
    });
    expect(uniSem5.map((c) => c.nombre)).toEqual([
      'Ciencia de Datos 2',
      'Arquitectura de Software'
    ]);

    const uniAll = filterTeacherCoursesForStudent(courses, {
      area: 'university',
      semestre: ''
    });
    expect(uniAll).toHaveLength(3);

    const schoolGrade5 = filterTeacherCoursesForStudent(courses, {
      area: 'school',
      grado: '5°'
    });
    expect(schoolGrade5.map((c) => c.nombre)).toEqual(['Matemáticas 5']);

    const schoolGrade5Prefixed = filterTeacherCoursesForStudent(courses, {
      area: 'school',
      grado: 'Grado 5°'
    });
    expect(schoolGrade5Prefixed.map((c) => c.nombre)).toEqual(['Matemáticas 5']);
  });

  it('resolves findMatchingTeacherCourse by courseId first, then nombre + semestre, and returns null when unmatched', () => {
    const c1 = {
      ...createTeacherCourseRecord({
        area: 'university',
        nombre: 'Estadística Aplicada',
        semestre: '4° Semestre'
      }),
      id: 'tc-stat-4'
    };
    const c2 = {
      ...createTeacherCourseRecord({
        area: 'university',
        nombre: 'Estadística Aplicada',
        semestre: '5° Semestre'
      }),
      id: 'tc-stat-5'
    };
    const c3 = {
      ...createTeacherCourseRecord({
        area: 'university',
        nombre: 'Cálculo Multivariado',
        semestre: '3° Semestre'
      }),
      id: 'tc-calc-3'
    };

    const courses = [c1, c2, c3];

    // 1st: exact match by courseId takes precedence
    expect(
      findMatchingTeacherCourse(courses, {
        courseId: 'tc-stat-4',
        area: 'university',
        subjectName: 'Estadística Aplicada',
        semestre: '5° Semestre'
      })?.id
    ).toBe('tc-stat-4');

    // 2nd: match by area + nombre + semestre
    expect(
      findMatchingTeacherCourse(courses, {
        area: 'university',
        subjectName: 'estadistica aplicada',
        semestre: '5° Semestre'
      })?.id
    ).toBe('tc-stat-5');

    // 3rd: fallback when only one course shares that name in the area
    expect(
      findMatchingTeacherCourse(courses, {
        area: 'university',
        subjectName: 'Calculo Multivariado'
      })?.id
    ).toBe('tc-calc-3');

    // Ambiguous name with no matching semester returns null
    expect(
      findMatchingTeacherCourse(courses, {
        area: 'university',
        subjectName: 'Estadística Aplicada',
        semestre: '8° Semestre'
      })
    ).toBeNull();

    // Unmatched subject returns null
    expect(
      findMatchingTeacherCourse(courses, {
        area: 'university',
        subjectName: 'Física Cuántica',
        semestre: '5° Semestre'
      })
    ).toBeNull();
  });

  it('blocks duplicate course names in the same semester and allows the same name in a different semester', () => {
    const existing = [
      {
        ...createTeacherCourseRecord({
          area: 'university',
          nombre: 'Bases de Datos',
          semestre: '5° Semestre'
        }),
        id: 'tc-bd-5'
      },
      {
        ...createTeacherCourseRecord({
          area: 'school',
          nombre: 'Matemáticas',
          grado: '5°'
        }),
        id: 'tc-mat-5'
      }
    ];

    // Duplicate in same semester -> blocked
    const dup = findDuplicateTeacherCourse(existing, {
      area: 'university',
      nombre: '  bases de datos ',
      semestre: '5° Semestre'
    });
    expect(dup?.id).toBe('tc-bd-5');

    // Same record excluded on edit -> allowed
    expect(
      findDuplicateTeacherCourse(existing, {
        area: 'university',
        nombre: 'Bases de Datos',
        semestre: '5° Semestre',
        excludeId: 'tc-bd-5'
      })
    ).toBeNull();

    // Same name in different semester -> allowed
    expect(
      findDuplicateTeacherCourse(existing, {
        area: 'university',
        nombre: 'Bases de Datos',
        semestre: '6° Semestre'
      })
    ).toBeNull();

    // School duplicate in same grade -> blocked; different grade -> allowed
    expect(
      findDuplicateTeacherCourse(existing, {
        area: 'school',
        nombre: 'Matematicas',
        grado: '5°'
      })?.id
    ).toBe('tc-mat-5');
    expect(
      findDuplicateTeacherCourse(existing, {
        area: 'school',
        nombre: 'Matematicas',
        grado: '6°'
      })
    ).toBeNull();
  });

  it('builds a subject item from a teacher course and preserves courseId & semestre across student and university payloads', () => {
    const course = {
      ...createTeacherCourseRecord({
        area: 'university',
        nombre: 'Ingeniería de Requisitos',
        semestre: '5° Semestre',
        objetivos: 'Levantar y validar requisitos funcionales y no funcionales.'
      }),
      id: 'tc-req-5'
    };

    const subject = buildSubjectFromTeacherCourse(course);
    expect(subject.courseId).toBe('tc-req-5');
    expect(subject.asignatura).toBe('Ingeniería de Requisitos');
    expect(subject.semestre).toBe('5° Semestre');
    expect(subject.objetivos).toBe('Levantar y validar requisitos funcionales y no funcionales.');
    expect(subject.barreras).toBe('');
    expect(subject.ajustes).toBe('');
    expect(subject.evaluacion).toBe('');

    // Empty subject helpers include courseId & semestre
    expect(createEmptySubject(1)).toHaveProperty('courseId', '');
    expect(createEmptySubject(1)).toHaveProperty('semestre', '');
    expect(createEmptyUniversitySubject(1)).toHaveProperty('courseId', '');
    expect(createEmptyUniversitySubject(1)).toHaveProperty('semestre', '');

    // University payload + extract round-trip preserves courseId and semestre
    const uniPayload = buildUniversityRecordPayload({
      nombres: 'Camila',
      apellidos: 'Torres',
      semestre: '5° Semestre',
      programaAcademico: 'Ingeniería de Software',
      materias: [subject]
    });
    expect(uniPayload.universityProfile.materias[0].courseId).toBe('tc-req-5');
    expect(uniPayload.universityProfile.materias[0].semestre).toBe('5° Semestre');

    const extractedUni = extractUniversityFormState({
      id: 'stu-1',
      nombre: 'Camila Torres',
      data: uniPayload
    });
    expect(extractedUni.materias[0].courseId).toBe('tc-req-5');
    expect(extractedUni.materias[0].semestre).toBe('5° Semestre');

    // Unified student payload + extract round-trip preserves courseId and semestre
    const studentPayload = buildStudentPayload('university', {
      nombres: 'Camila',
      apellidos: 'Torres',
      semestre: '5° Semestre',
      programaAcademico: 'Ingeniería de Software',
      materias: [subject]
    });
    expect(studentPayload.profile_data.materias[0].courseId).toBe('tc-req-5');
    expect(studentPayload.profile_data.materias[0].semestre).toBe('5° Semestre');

    const extractedStudent = extractStudentFormState({
      id: 'stu-1',
      ...studentPayload
    });
    expect(extractedStudent.materias[0].courseId).toBe('tc-req-5');
    expect(extractedStudent.materias[0].semestre).toBe('5° Semestre');
  });
});

describe('serializeCourseForSupabase & deserializeCourseFromSupabase', () => {
  it('serializa sin binarios pesados y restaura binarios locales al deserializar', async () => {
    const {
      createTeacherCourseRecord,
      serializeCourseForSupabase,
      deserializeCourseFromSupabase
    } = await import('../lib/teacherCourseUtils');

    const course = createTeacherCourseRecord({
      area: 'university',
      nombre: 'Bases de Datos',
      semestre: '5° Semestre'
    });
    course.materialsBucket.slots.u1 = {
      fileName: 'modulo1.pdf',
      mimeType: 'application/pdf',
      sourceType: 'file_pdf',
      sizeBytes: 120000,
      fileDataUrl: 'data:application/pdf;base64,AAAA'
    };

    const row = serializeCourseForSupabase(course, 'teacher-uuid-1');
    expect(row.teacher_id).toBe('teacher-uuid-1');
    expect(row.materials_meta.slots.u1.fileName).toBe('modulo1.pdf');
    expect(row.materials_meta.slots.u1.fileDataUrl).toBeUndefined();

    const restored = deserializeCourseFromSupabase(row, course);
    expect(restored.nombre).toBe('Bases de Datos');
    expect(restored.materialsBucket.slots.u1.fileDataUrl).toBe(
      'data:application/pdf;base64,AAAA'
    );
  });
});
