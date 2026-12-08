import { describe, it, expect } from 'vitest';
import {
  STUDENT_AREAS,
  SCHOOL_GRADES,
  SCHOOL_SHIFTS,
  UNIVERSITY_MODALITIES,
  UNIVERSITY_SEMESTERS,
  getStudentArea,
  isUniversityRecord,
  createEmptySubject,
  createInitialStudentFormState,
  buildAcademicLabel,
  buildStudentPayload,
  extractStudentFormState,
  buildDefaultPeriodLabel,
  buildStudentSelectOption
} from '../lib/studentUtils';
import { isUniversityStudent } from '../lib/universityStudentUtils';
import { createPiarFromStudent, clonePiarForNewPeriod } from '../lib/piarTemplates';
import {
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint
} from '../lib/ai/pedagogicalProfile';

describe('Task 2: studentUtils, piarTemplates (school & university), and pedagogicalProfile', () => {
  describe('1. studentUtils: area detection, labels, payloads and form round-trips', () => {
    it('exports expected domain constants', () => {
      expect(STUDENT_AREAS).toEqual({ SCHOOL: 'school', UNIVERSITY: 'university' });
      expect(SCHOOL_GRADES).toEqual([
        'Transición', '1°', '2°', '3°', '4°', '5°', '6°', '7°', '8°', '9°', '10°', '11°'
      ]);
      expect(SCHOOL_SHIFTS).toEqual(['Mañana', 'Tarde', 'Única', 'Virtual']);
      expect(UNIVERSITY_MODALITIES).toContain('Presencial');
      expect(UNIVERSITY_SEMESTERS).toContain('1° Semestre');
    });

    it('detects student area across new students, piars, and legacy records', () => {
      expect(getStudentArea({ area: 'university' })).toBe('university');
      expect(getStudentArea({ piar_type: 'university' })).toBe('university');
      expect(getStudentArea({ data: { studentOrigin: 'university' } })).toBe('university');
      expect(getStudentArea({ area: 'school' })).toBe('school');
      expect(getStudentArea({ piar_type: 'school' })).toBe('school');
      expect(getStudentArea(null)).toBe('school');
      expect(getStudentArea(undefined)).toBe('school');

      expect(isUniversityRecord({ area: 'university' })).toBe(true);
      expect(isUniversityRecord({ area: 'school' })).toBe(false);

      // Compatibility with universityStudentUtils.isUniversityStudent
      expect(isUniversityStudent({ area: 'university' })).toBe(true);
      expect(isUniversityStudent({ piar_type: 'university' })).toBe(true);
      expect(isUniversityStudent({ data: { studentOrigin: 'university' } })).toBe(true);
      expect(isUniversityStudent({ area: 'school' })).toBe(false);
    });

    it('builds academic labels and default period labels for school and university', () => {
      expect(buildAcademicLabel('school', { grado: '10°' })).toBe('Grado 10°');
      expect(buildAcademicLabel('school', { grado: 'Grado 9°1' })).toBe('Grado 9°1');
      expect(buildAcademicLabel('school', { grado: 'Transición' })).toBe('Transición');
      expect(buildAcademicLabel('school', { grado: '' })).toBe('');

      expect(
        buildAcademicLabel('university', {
          semestre: '6° Semestre',
          programaAcademico: 'Ingeniería de Software'
        })
      ).toBe('6° Semestre · Ingeniería de Software');

      const schoolStudent = {
        id: 'stu-school-1',
        area: 'school',
        full_name: 'Mateo Díaz',
        academic_label: 'Grado 10°',
        profile_data: { grado: '10°' }
      };
      const uniStudent = {
        id: 'stu-uni-1',
        area: 'university',
        full_name: 'Laura Méndez',
        academic_label: '6° Semestre · Ingeniería de Software',
        profile_data: { semestre: '6° Semestre', programaAcademico: 'Ingeniería de Software' }
      };

      expect(buildDefaultPeriodLabel(schoolStudent, 2026)).toBe('2026 · Grado 10°');
      expect(buildDefaultPeriodLabel(uniStudent, 2026)).toBe('2026 · 6° Semestre');
    });

    it('builds and round-trips school and university student payloads without undefined fields', () => {
      const initSchool = createInitialStudentFormState('school');
      expect(initSchool.area).toBe('school');
      expect(initSchool.materias).toHaveLength(1);

      const emptySubj = createEmptySubject(2);
      expect(emptySubj.asignatura).toBe('');

      const schoolPayload = buildStudentPayload('school', {
        nombres: '  Camila ',
        apellidos: ' Pérez López ',
        numeroIdentificacion: ' 1020 3040 ',
        edad: '14',
        institucion: 'I.E. Camilo Torres',
        sede: 'Principal',
        grado: '9°',
        jornada: 'Mañana',
        materias: [
          { id: 'm1', asignatura: 'Matemáticas', objetivos: 'Álgebra básica', barreras: '', ajustes: 'Guía visual', evaluacion: '' },
          { id: 'm2', asignatura: '   ' }
        ]
      });

      expect(schoolPayload.area).toBe('school');
      expect(schoolPayload.full_name).toBe('Camila Pérez López');
      expect(schoolPayload.document_number).toBe('10203040');
      expect(schoolPayload.academic_label).toBe('Grado 9°');
      expect(schoolPayload.profile_data.materias).toHaveLength(1);

      const roundTrip = extractStudentFormState({ id: 's-1', ...schoolPayload });
      expect(roundTrip.nombres).toBe('Camila');
      expect(roundTrip.apellidos).toBe('Pérez López');
      expect(roundTrip.numeroIdentificacion).toBe('10203040');
      expect(roundTrip.institucion).toBe('I.E. Camilo Torres');
      expect(roundTrip.grado).toBe('9°');
      expect(roundTrip.materias).toHaveLength(1);

      const option = buildStudentSelectOption({ id: 's-1', ...schoolPayload }, { includeGroup: true });
      expect(option.value).toBe('s-1');
      expect(option.label).toBe('Camila Pérez López');
      expect(option.sublabel).toBe('Grado 9°');
      expect(option.group).toBeTruthy();
    });

    it('tolerates null/empty fields without producing undefined values', () => {
      const partialPayload = buildStudentPayload('university', {
        nombres: 'Alex',
        apellidos: '',
        numeroIdentificacion: null,
        materias: null
      });

      expect(partialPayload.full_name).toBe('Alex');
      expect(partialPayload.document_number).toBeNull();
      expect(partialPayload.profile_data.numeroIdentificacion).toBe('');
      expect(partialPayload.profile_data.materias).toEqual([]);

      const extracted = extractStudentFormState({
        id: 'u-null',
        area: 'university',
        full_name: 'Alex',
        document_number: null,
        academic_label: null,
        profile_data: null
      });

      Object.values(extracted).forEach((val) => {
        expect(val).not.toBeUndefined();
      });
      expect(extracted.materias).toHaveLength(1);
    });
  });

  describe('2. piarTemplates: createPiarFromStudent & clonePiarForNewPeriod', () => {
    const uniStudent = {
      id: 'stu-uni-42',
      area: 'university',
      full_name: 'Laura Sofía Méndez',
      document_number: '1065890123',
      academic_label: '4° Semestre · Ingeniería de Sistemas',
      profile_data: {
        nombres: 'Laura Sofía',
        apellidos: 'Méndez',
        numeroIdentificacion: '1065890123',
        edad: '20',
        universidad: 'Universidad Popular del Cesar',
        facultad: 'Facultad de Ingenierías',
        programaAcademico: 'Ingeniería de Sistemas',
        semestre: '4° Semestre',
        modalidad: 'Híbrida',
        estiloAprendizaje: 'Visual con diagramas',
        fortalezas: 'Razonamiento lógico',
        necesidadesApoyo: 'Lecturas densas',
        acuerdosAcompanamiento: 'Entregas por hitos',
        materias: [
          {
            id: 'mat-1',
            asignatura: 'Estructuras de Datos',
            objetivos: 'Árboles y grafos',
            barreras: 'Trazas extensas',
            ajustes: 'Diagramas paso a paso',
            evaluacion: 'Casos prácticos'
          }
        ]
      }
    };

    it('creates a university PIAR with ALL PreviewTab.jsx base keys and pre-populated courses', () => {
      const piar = createPiarFromStudent(uniStudent, { periodLabel: '2026-2 · 4° Semestre' });

      expect(piar.student_id).toBe('stu-uni-42');
      expect(piar.piar_type).toBe('university');
      expect(piar.period_label).toBe('2026-2 · 4° Semestre');
      expect(piar.status).toBe('active');
      expect(piar.nombre).toBe('Laura Sofía Méndez');
      expect(piar.grado).toBe('4° Semestre · Ingeniería de Sistemas');
      expect(piar.diligenciado).toBe(false);

      // PreviewTab.jsx mandatory base keys
      expect(piar.data.anexo1).toBeDefined();
      expect(piar.data.anexo1.general).toBeDefined();
      expect(piar.data.anexo1.estudiante).toBeDefined();
      expect(piar.data.anexo1.salud).toBeDefined();
      expect(piar.data.anexo1.hogar).toBeDefined();
      expect(piar.data.anexo1.trayectoria).toBeDefined();
      expect(piar.data.anexo1.institucion).toBeDefined();
      expect(piar.data.anexo1.firmas).toBeDefined();

      expect(piar.data.anexo2).toBeDefined();
      expect(piar.data.anexo2.general).toBeDefined();
      expect(piar.data.anexo2.caracteristicasEstudiante).toBeDefined();
      expect(piar.data.anexo2.ajustesRazonables).toBeDefined();
      expect(piar.data.anexo2.pmiRecomendaciones).toBeDefined();
      expect(piar.data.anexo2.firmas).toBeDefined();

      expect(piar.data.anexo3).toBeDefined();
      expect(piar.data.anexo3.general).toBeDefined();
      expect(piar.data.anexo3.compromisosAula).toBeDefined();
      expect(piar.data.anexo3.actividadesHogar).toBeDefined();
      expect(piar.data.anexo3.firmas).toBeDefined();

      // University-specific mappings
      expect(piar.data.anexo1.estudiante.tipoIdentificacion).toBe('CC');
      expect(piar.data.anexo1.estudiante.numeroIdentificacion).toBe('1065890123');
      expect(piar.data.anexo1.estudiante.gradoAspirado).toBe('4° Semestre · Ingeniería de Sistemas');
      expect(piar.data.anexo1.institucion.nombreIE).toBe('Universidad Popular del Cesar');
      expect(piar.data.anexo2.general.institucion).toBe('Universidad Popular del Cesar');
      expect(piar.data.anexo2.general.sede).toBe('Facultad de Ingenierías');
      expect(piar.data.anexo2.general.jornada).toBe('Híbrida');
      expect(piar.data.anexo2.general.grado).toBe('4° Semestre · Ingeniería de Sistemas');

      expect(piar.data.anexo2.ajustesRazonables).toHaveLength(1);
      expect(piar.data.anexo2.ajustesRazonables[0].asignatura).toBe('Estructuras de Datos');
      expect(piar.data.anexo2.ajustesRazonables[0].ajustes).toBe('Diagramas paso a paso');
    });

    it('clones an existing PIAR for a new period without mutating sourcePiar and resets sectionMetadata', () => {
      const sourcePiar = createPiarFromStudent(uniStudent, { periodLabel: '2026-1 · 4° Semestre' });
      sourcePiar.data.sectionMetadata = { 'anexo1-personal': { editedBy: 'Docente A', editedAt: '2026-01-10' } };
      sourcePiar.data.anexo2.caracteristicasEstudiante = 'Características previas detalladas.';
      sourcePiar.data.anexo1.general.fechaDiligenciamiento = '2025-02-01';
      sourcePiar.data.aula_ia_packages = [{ id: 'pkg-old' }];

      const cloned = clonePiarForNewPeriod(sourcePiar, uniStudent, { periodLabel: '2026-2 · 5° Semestre' });

      expect(cloned.period_label).toBe('2026-2 · 5° Semestre');
      expect(cloned.status).toBe('active');
      expect(cloned.diligenciado).toBe(false);
      expect(cloned.data.sectionMetadata).toEqual({});
      expect(cloned.data.anexo2.caracteristicasEstudiante).toBe('Características previas detalladas.');
      expect(cloned.data.anexo1.general.fechaDiligenciamiento).not.toBe('2025-02-01');
      expect(cloned.data.aula_ia_packages).toBeUndefined();

      // Mutating cloned does NOT mutate sourcePiar
      cloned.data.anexo2.caracteristicasEstudiante = 'Modificado en nuevo periodo';
      expect(sourcePiar.data.anexo2.caracteristicasEstudiante).toBe('Características previas detalladas.');
      expect(sourcePiar.data.sectionMetadata['anexo1-personal']).toBeDefined();
    });
  });

  describe('3. pedagogicalProfile: supports new public.students records + optional latestPiar', () => {
    it('extracts profile from a new university student record and enriches with latestPiar', () => {
      const student = {
        id: 'stu-uni-99',
        area: 'university',
        full_name: 'Carlos Andrés Ruiz',
        document_number: '1002345678',
        academic_label: '6° Semestre · Psicología',
        profile_data: {
          nombres: 'Carlos Andrés',
          apellidos: 'Ruiz',
          numeroIdentificacion: '1002345678',
          edad: '22',
          universidad: 'Universidad Nacional',
          facultad: 'Ciencias Humanas',
          programaAcademico: 'Psicología',
          semestre: '6° Semestre',
          modalidad: 'Presencial',
          materias: [
            { id: 'c1', asignatura: 'Neuropsicología', objetivos: 'Funciones ejecutivas', barreras: '', ajustes: 'Mapas conceptuales', evaluacion: '' }
          ]
        }
      };

      const latestPiar = {
        id: 'piar-uni-1',
        piar_type: 'university',
        data: {
          anexo2: {
            caracteristicasEstudiante: 'Observación PIAR: requiere pausas activas.',
            pmiRecomendaciones: [{ actor: 'DOCENTES', acciones: 'Entregar guías anticipadas', estrategias: 'Resumen semanal' }]
          },
          anexo3: {
            compromisosAula: 'Compromiso PIAR de seguimiento quincenal.'
          }
        }
      };

      const profile = extractStudentPedagogicalProfile(student, latestPiar);
      expect(profile.isUniversity).toBe(true);
      expect(profile.nombreCompleto).toBe('Carlos Andrés Ruiz');
      expect(profile.programaAcademico).toBe('Psicología');
      expect(profile.facultad).toBe('Ciencias Humanas');
      expect(profile.ajustesPorArea).toHaveLength(1);
      expect(profile.ajustesPorArea[0].asignatura).toBe('Neuropsicología');
      expect(profile.caracteristicas).toContain('pausas activas');
      expect(profile.pmiRecomendaciones).toHaveLength(1);

      const fp1 = computePiarAnalysisFingerprint(student, latestPiar);
      const fp2 = computePiarAnalysisFingerprint(
        { ...student, academic_label: '7° Semestre · Psicología' },
        latestPiar
      );
      expect(fp1).not.toBe(fp2);
    });

    it('extracts profile from a new school student record with and without latestPiar', () => {
      const schoolStudent = {
        id: 'stu-sch-77',
        area: 'school',
        full_name: 'Sofía Vargas',
        document_number: '1099887766',
        academic_label: 'Grado 8°',
        profile_data: {
          nombres: 'Sofía',
          apellidos: 'Vargas',
          edad: '13',
          institucion: 'I.E. Santa Rosa',
          grado: '8°',
          estiloAprendizaje: 'Visual y auditivo',
          materias: [
            { id: 's1', asignatura: 'Ciencias Naturales', objetivos: 'Célula y tejidos', barreras: 'Textos largos', ajustes: 'Infografías', evaluacion: 'Exposición oral' }
          ]
        }
      };

      const profileWithoutPiar = extractStudentPedagogicalProfile(schoolStudent);
      expect(profileWithoutPiar.isUniversity).toBe(false);
      expect(profileWithoutPiar.nombreCompleto).toBe('Sofía Vargas');
      expect(profileWithoutPiar.grado).toBe('Grado 8°');
      expect(profileWithoutPiar.institucionEducativa).toBe('I.E. Santa Rosa');
      expect(profileWithoutPiar.ajustesPorArea).toHaveLength(1);
      expect(profileWithoutPiar.ajustesPorArea[0].asignatura).toBe('Ciencias Naturales');

      const latestPiar = {
        id: 'piar-sch-1',
        piar_type: 'school',
        data: {
          anexo1: {
            salud: { diagnosticoMedico: 'SI', diagnosticoCual: 'Dislexia leve' }
          },
          anexo2: {
            caracteristicasEstudiante: 'Destaca en expresión oral.',
            ajustesRazonables: [
              { id: 'ar-1', area: 'Lenguaje', asignatura: 'Lenguaje', objetivos: 'Comprensión', barreras: 'Lectura extensa', ajustes: 'Audiolectura', evaluacion: 'Oral' }
            ]
          }
        }
      };

      const profileWithPiar = extractStudentPedagogicalProfile(schoolStudent, latestPiar);
      expect(profileWithPiar.diagnosticoSalud).toBe('Dislexia leve');
      expect(profileWithPiar.caracteristicas).toBe('Destaca en expresión oral.');
      expect(profileWithPiar.ajustesPorArea[0].asignatura).toBe('Lenguaje');
    });
  });
});
