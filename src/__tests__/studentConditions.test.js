import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  BASE_STUDENT_CONDITIONS,
  CREATE_NEW_CONDITION_VALUE,
  CUSTOM_CONDITIONS_STORAGE_KEY,
  loadCustomConditions,
  saveCustomCondition,
  getAllStudentConditions,
  resolveConditionAdaptationGuide
} from '../lib/studentConditions';
import {
  createInitialStudentFormState,
  buildStudentPayload,
  extractStudentFormState
} from '../lib/studentUtils';
import {
  createInitialUniversityFormState,
  buildUniversityRecordPayload,
  extractUniversityFormState
} from '../lib/universityStudentUtils';

describe('studentConditions catalog, normalization, adaptation directives & profile round-trips', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  describe('1. Constants and base catalog', () => {
    it('exports the exact 2 base conditions and storage/sentinel constants', () => {
      expect(CREATE_NEW_CONDITION_VALUE).toBe('__create_new_condition__');
      expect(CUSTOM_CONDITIONS_STORAGE_KEY).toBe('piar_custom_student_conditions_v1');

      expect(BASE_STUDENT_CONDITIONS).toHaveLength(2);
      expect(BASE_STUDENT_CONDITIONS[0]).toMatchObject({
        id: 'discapacidad_intelectual_leve',
        label: 'Trastorno de discapacidad intelectual leve',
        isBase: true
      });
      expect(BASE_STUDENT_CONDITIONS[1]).toMatchObject({
        id: 'tea',
        label: 'Trastorno del espectro autista (TEA)',
        isBase: true
      });
    });
  });

  describe('2. Custom condition persistence, normalization, and deduplication', () => {
    it('returns an empty list initially and tolerates corrupted or unavailable localStorage', () => {
      expect(loadCustomConditions()).toEqual([]);

      window.localStorage.setItem(CUSTOM_CONDITIONS_STORAGE_KEY, '{invalid-json');
      expect(loadCustomConditions()).toEqual([]);

      vi.stubGlobal('window', undefined);
      vi.stubGlobal('localStorage', undefined);
      expect(loadCustomConditions()).toEqual([]);
      expect(getAllStudentConditions()).toHaveLength(2);
    });

    it('trims, collapses internal spaces, saves custom conditions, and lists them after base items', () => {
      const saved = saveCustomCondition('  TDAH   tipo   combinado  ');
      expect(saved.ok).toBe(true);
      expect(saved.label).toBe('TDAH tipo combinado');
      expect(saved.conditions).toEqual(['TDAH tipo combinado']);
      expect(loadCustomConditions()).toEqual(['TDAH tipo combinado']);

      const all = getAllStudentConditions();
      expect(all).toHaveLength(3);
      expect(all[0].isBase).toBe(true);
      expect(all[1].isBase).toBe(true);
      expect(all[2]).toMatchObject({
        label: 'TDAH tipo combinado',
        isBase: false
      });
      expect(typeof all[2].id).toBe('string');
      expect(all[2].id.length).toBeGreaterThan(0);
    });

    it('rejects empty or short (< 3 chars) condition labels', () => {
      for (const invalid of ['', '   ', 'ab', '  a  ', null, undefined]) {
        const res = saveCustomCondition(invalid);
        expect(res.ok).toBe(false);
        expect(typeof res.error).toBe('string');
        expect(res.error.length).toBeGreaterThan(0);
      }
      expect(loadCustomConditions()).toEqual([]);
    });

    it('rejects case-insensitive and accent-normalized duplicates against base and custom conditions', () => {
      const dupBaseTea = saveCustomCondition('  trastorno del espectro autista (tea) ');
      expect(dupBaseTea.ok).toBe(false);
      expect(dupBaseTea.error).toBeTruthy();

      const dupBaseMild = saveCustomCondition('TRASTORNO DE DISCAPACIDAD INTELECTUAL LEVE');
      expect(dupBaseMild.ok).toBe(false);

      const firstCustom = saveCustomCondition('Disléxia fonológica');
      expect(firstCustom.ok).toBe(true);

      const dupCustom = saveCustomCondition('  dislexia   fonologica  ');
      expect(dupCustom.ok).toBe(false);
      expect(dupCustom.conditions).toEqual(['Disléxia fonológica']);
    });
  });

  describe('3. Condition adaptation directives', () => {
    it('produces TEA directives with literal/step-by-step guidance and incorporates studentInfo', () => {
      const info = 'Se concentra mejor con ejemplos de programación paso a paso y sin ruido visual.';
      const guide = resolveConditionAdaptationGuide('Trastorno del espectro autista (TEA)', info);

      expect(guide.conditionLabel).toBe('Trastorno del espectro autista (TEA)');
      expect(guide.isBase).toBe(true);
      expect(guide.summaryDirective.toLowerCase()).toMatch(/literal|directo|predecible|paso a paso/);
      expect(guide.videoDirective.toLowerCase()).toMatch(/pausad|estructura|clara|predecible/);
      expect(guide.infographicDirective.toLowerCase()).toMatch(/sobrecarga|visual|metáforas|literal/);
      expect(guide.quizDirective.toLowerCase()).toMatch(/literal|direct|ambigu|paso/);
      expect(guide.summaryDirective).toContain(info);
    });

    it('produces mild intellectual disability directives with concrete/short guidance and incorporates studentInfo', () => {
      const info = 'Aprende mejor con ejemplos de compras en tienda y frases cortas.';
      const guide = resolveConditionAdaptationGuide(
        'Trastorno de discapacidad intelectual leve',
        info
      );

      expect(guide.conditionLabel).toBe('Trastorno de discapacidad intelectual leve');
      expect(guide.isBase).toBe(true);
      expect(guide.summaryDirective.toLowerCase()).toMatch(/frases cortas|concret|una idea|cotidiana/);
      expect(guide.videoDirective.toLowerCase()).toMatch(/cotidiana|vocabulario|accesible|apoyos visuales|paus/);
      expect(guide.infographicDirective.toLowerCase()).toMatch(/una idea|apoyos visuales|claro|sencill/);
      expect(guide.quizDirective.toLowerCase()).toMatch(/cortas|concret|vocabulario|cotidian/);
      expect(guide.summaryDirective).toContain(info);
    });

    it('produces generic adaptive directives for custom conditions and handles empty studentInfo safely', () => {
      const info = 'Necesita pausas breves cada 5 minutos y refuerzo con diagramas.';
      const customGuide = resolveConditionAdaptationGuide('TDAH combinado', info);

      expect(customGuide.conditionLabel).toBe('TDAH combinado');
      expect(customGuide.isBase).toBe(false);
      expect(customGuide.summaryDirective).toContain('TDAH combinado');
      expect(customGuide.summaryDirective).toContain(info);
      expect(customGuide.videoDirective.length).toBeGreaterThan(10);
      expect(customGuide.infographicDirective.length).toBeGreaterThan(10);
      expect(customGuide.quizDirective.length).toBeGreaterThan(10);

      const emptyGuide = resolveConditionAdaptationGuide('', '');
      expect(emptyGuide.conditionLabel).toBe('');
      expect(emptyGuide.isBase).toBe(false);
      expect(typeof emptyGuide.summaryDirective).toBe('string');
      expect(typeof emptyGuide.videoDirective).toBe('string');
      expect(typeof emptyGuide.infographicDirective).toBe('string');
      expect(typeof emptyGuide.quizDirective).toBe('string');
    });
  });

  describe('4. studentUtils and universityStudentUtils condition & info fields', () => {
    it('initializes, saves, round-trips, and tolerates legacy records in studentUtils', () => {
      const initialSchool = createInitialStudentFormState('school');
      expect(initialSchool.condicionEstudiante).toBe('');
      expect(initialSchool.informacionEstudiante).toBe('');

      const payload = buildStudentPayload('school', {
        ...initialSchool,
        nombres: 'Sofía',
        apellidos: 'Ríos',
        grado: '7°',
        condicionEstudiante: '  Trastorno del espectro autista (TEA)  ',
        informacionEstudiante: '  Prefiere instrucciones numeradas y ejemplos visuales.  '
      });

      expect(payload.profile_data.condicionEstudiante).toBe('Trastorno del espectro autista (TEA)');
      expect(payload.profile_data.informacionEstudiante).toBe(
        'Prefiere instrucciones numeradas y ejemplos visuales.'
      );

      const roundTrip = extractStudentFormState({ id: 'stu-1', ...payload });
      expect(roundTrip.condicionEstudiante).toBe('Trastorno del espectro autista (TEA)');
      expect(roundTrip.informacionEstudiante).toBe(
        'Prefiere instrucciones numeradas y ejemplos visuales.'
      );

      const legacy = extractStudentFormState({
        id: 'legacy-1',
        area: 'school',
        full_name: 'Carlos Gómez',
        profile_data: { grado: '8°', condicionEstudiante: null }
      });
      expect(legacy.condicionEstudiante).toBe('');
      expect(legacy.informacionEstudiante).toBe('');
    });

    it('initializes, saves, round-trips, and tolerates legacy records in universityStudentUtils', () => {
      const initialUni = createInitialUniversityFormState();
      expect(initialUni.condicionEstudiante).toBe('');
      expect(initialUni.informacionEstudiante).toBe('');

      const payload = buildUniversityRecordPayload({
        ...initialUni,
        nombres: 'Mateo',
        apellidos: 'Castro',
        programaAcademico: 'Diseño Gráfico',
        condicionEstudiante: '  Discalculia leve  ',
        informacionEstudiante: '  Requiere apoyos visuales paso a paso en fórmulas.  '
      });

      expect(payload.universityProfile.condicionEstudiante).toBe('Discalculia leve');
      expect(payload.universityProfile.informacionEstudiante).toBe(
        'Requiere apoyos visuales paso a paso en fórmulas.'
      );

      const roundTrip = extractUniversityFormState({ id: 'uni-1', data: payload });
      expect(roundTrip.condicionEstudiante).toBe('Discalculia leve');
      expect(roundTrip.informacionEstudiante).toBe(
        'Requiere apoyos visuales paso a paso en fórmulas.'
      );

      const legacy = extractUniversityFormState({
        id: 'uni-legacy',
        nombre: 'Ana Ruiz',
        data: { studentOrigin: 'university', universityProfile: { programaAcademico: 'Derecho' } }
      });
      expect(legacy.condicionEstudiante).toBe('');
      expect(legacy.informacionEstudiante).toBe('');
    });
  });
});
