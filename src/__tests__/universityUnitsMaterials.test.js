import { describe, it, expect } from 'vitest';
import {
  MAX_STUDY_TEXT_CHARS,
  UNIVERSITY_MATERIAL_SLOTS,
  UNIVERSITY_CORTES,
  DEFAULT_UNLOCKED_SLOTS,
  normalizeCourseMaterialsBucket,
  countLoadedMaterialSlots,
  countUnlockedMaterialSlots,
  buildAggregatedUnitsStudyPayload
} from '../lib/studyDocumentUtils';
import { evaluateLocalStudyDocumentCoherence } from '../lib/ai/studyDocumentAnalyzer';

describe('University 4-unit + TCC study materials (unlocking & AI consolidation)', () => {
  it('exposes the 5 university material slots, 3 cortes, and default unlock map', () => {
    expect(UNIVERSITY_MATERIAL_SLOTS.map((s) => s.id)).toEqual(['u1', 'u2', 'u3', 'u4', 'tcc']);
    expect(UNIVERSITY_CORTES).toEqual([
      { id: 'corte1', label: 'Corte 1', slotIds: ['u1', 'u2'] },
      { id: 'corte2', label: 'Corte 2', slotIds: ['u3', 'u4'] },
      { id: 'tcc', label: 'Trabajo TCC', slotIds: ['tcc'] }
    ]);
    expect(DEFAULT_UNLOCKED_SLOTS).toEqual({
      u1: true,
      u2: false,
      u3: false,
      u4: false,
      tcc: false
    });
  });

  it('migrates a legacy single-doc entry into slot u1 with u1 unlocked and u2..tcc locked', () => {
    const legacyDoc = {
      fileName: 'Guia_Unidad_1.txt',
      textContent: 'Contenido introductorio sobre estructuras de datos y complejidad.',
      fileDataUrl: null,
      uploadedAt: '2026-03-10T12:00:00.000Z'
    };

    const bucket = normalizeCourseMaterialsBucket(legacyDoc);

    expect(bucket.slots.u1).toEqual(legacyDoc);
    expect(bucket.slots.u2).toBeNull();
    expect(bucket.slots.u3).toBeNull();
    expect(bucket.slots.u4).toBeNull();
    expect(bucket.slots.tcc).toBeNull();
    expect(bucket.unlockedSlots).toEqual({
      u1: true,
      u2: false,
      u3: false,
      u4: false,
      tcc: false
    });
    expect(bucket.updatedAt).toBe('2026-03-10T12:00:00.000Z');
    expect(countLoadedMaterialSlots(legacyDoc)).toBe(1);
    expect(countUnlockedMaterialSlots(legacyDoc)).toBe(1);
  });

  it('returns empty normalized bucket for null/undefined and preserves explicit unlock booleans', () => {
    const empty = normalizeCourseMaterialsBucket(null);
    expect(countLoadedMaterialSlots(empty)).toBe(0);
    expect(countUnlockedMaterialSlots(empty)).toBe(1);
    expect(empty.updatedAt).toBeNull();
    expect(buildAggregatedUnitsStudyPayload(empty)).toBeNull();

    const custom = normalizeCourseMaterialsBucket({
      slots: {
        u1: { fileName: 'U1.txt', textContent: 'Texto U1' },
        u3: { fileName: 'U3.txt', textContent: 'Texto U3' }
      },
      unlockedSlots: { u1: false, u3: true, tcc: true },
      updatedAt: '2026-04-01T00:00:00.000Z'
    });

    expect(custom.unlockedSlots).toEqual({
      u1: false,
      u2: false,
      u3: true,
      u4: false,
      tcc: true
    });
    expect(countLoadedMaterialSlots(custom)).toBe(2);
    expect(countUnlockedMaterialSlots(custom)).toBe(2);
  });

  it('consolidates multi-unit materials respecting onlyUnlocked, char cap, and binary PDF summaries', () => {
    const longText = 'A'.repeat(12000);
    const bucket = {
      slots: {
        u1: {
          fileName: 'Unidad1_Fundamentos.txt',
          textContent: `Fundamentos de limpieza de datos. ${longText}`,
          fileDataUrl: null,
          analysis: {
            perteneceAlCurso: true,
            temasClaveExtraidos: ['Limpieza de datos', 'Valores nulos'],
            conceptosEvaluables: ['Imputación', 'Outliers']
          }
        },
        u2: {
          fileName: 'Unidad2_Modelado.pdf',
          textContent: '',
          fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQgdW5pZGFkMg==',
          analysis: {
            perteneceAlCurso: true,
            resumenContenidoUnidad:
              'La regresión lineal y los árboles de decisión permiten modelar relaciones supervisadas usando conjuntos de entrenamiento y prueba.',
            temasClaveExtraidos: ['Regresión lineal', 'Árboles de decisión'],
            conceptosEvaluables: ['Sobreajuste', 'Validación cruzada']
          }
        },
        u3: {
          fileName: 'Unidad3_Evaluacion.pdf',
          textContent: '',
          fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQgdW5pZGFkMw==',
          analysis: {
            perteneceAlCurso: true,
            resumenContenidoUnidad:
              'Las métricas de precisión, exhaustividad y F1-score evalúan clasificadores en datos desbalanceados.',
            temasClaveExtraidos: ['Matriz de confusión', 'F1-score'],
            conceptosEvaluables: ['Precisión', 'Recall']
          }
        },
        u4: {
          fileName: 'Unidad4_Despliegue.txt',
          textContent: `Pipelines MLOps y monitoreo de modelos en producción. ${longText}`,
          fileDataUrl: null,
          analysis: {
            perteneceAlCurso: true,
            temasClaveExtraidos: ['MLOps', 'Monitoreo']
          }
        },
        tcc: {
          fileName: 'Rubrica_TCC.txt',
          textContent: 'Trabajo Colaborativo Contextualizado: proyecto integrador de analítica de datos.',
          fileDataUrl: null,
          analysis: {
            perteneceAlCurso: true,
            temasClaveExtraidos: ['Proyecto integrador']
          }
        }
      },
      unlockedSlots: {
        u1: true,
        u2: true,
        u3: false,
        u4: false,
        tcc: false
      }
    };

    const unlockedOnly = buildAggregatedUnitsStudyPayload(bucket, { onlyUnlocked: true });
    expect(unlockedOnly).not.toBeNull();
    expect(unlockedOnly.hasMaterials).toBe(true);
    expect(unlockedOnly.isMultiUnit).toBe(true);
    expect(unlockedOnly.unitLabels).toEqual(['Unidad 1', 'Unidad 2']);
    expect(unlockedOnly.loadedSlots).toHaveLength(2);
    expect(unlockedOnly.lockedWithMaterialSlots.map((s) => s.slotId)).toEqual(['u3', 'u4', 'tcc']);
    expect(unlockedOnly.excludedMismatchSlots).toHaveLength(0);
    expect(unlockedOnly.allMismatched).toBe(false);
    expect(unlockedOnly.primaryBinaryAttachment).toBeNull();
    expect(unlockedOnly.fileDataUrl).toBeNull();
    expect(unlockedOnly.textContent.length).toBeLessThanOrEqual(MAX_STUDY_TEXT_CHARS);
    expect(unlockedOnly.textContent).toContain('[Corte 1 · Unidad 1 — Unidad1_Fundamentos.txt]');
    expect(unlockedOnly.textContent).toContain('[Corte 1 · Unidad 2 — Unidad2_Modelado.pdf]');
    expect(unlockedOnly.textContent).toContain('regresión lineal');
    expect(unlockedOnly.textContent).toContain('Validación cruzada');
    expect(unlockedOnly.textContent).not.toContain('Unidad3_Evaluacion.pdf');
    expect(unlockedOnly.aggregatedTopics).toContain('Limpieza de datos');
    expect(unlockedOnly.aggregatedTopics).toContain('Regresión lineal');

    const allUnits = buildAggregatedUnitsStudyPayload(bucket, { onlyUnlocked: false });
    expect(allUnits.unitLabels).toEqual(['Unidad 1', 'Unidad 2', 'Unidad 3', 'Unidad 4', 'Trabajo TCC']);
    expect(allUnits.lockedWithMaterialSlots).toHaveLength(0);
    expect(allUnits.textContent.length).toBeLessThanOrEqual(MAX_STUDY_TEXT_CHARS);
    expect(allUnits.primaryBinaryAttachment).toBeNull();
  });

  it('keeps primaryBinaryAttachment only when a single active binary doc lacks rich text/summary', () => {
    const singleRawPdf = {
      slots: {
        u1: {
          fileName: 'Lectura_Sin_Analisis.pdf',
          textContent: '',
          fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQgc2luZ2xl'
        }
      },
      unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
    };

    const singlePayload = buildAggregatedUnitsStudyPayload(singleRawPdf);
    expect(singlePayload.primaryBinaryAttachment).toBe('data:application/pdf;base64,JVBERi0xLjQgc2luZ2xl');
    expect(singlePayload.fileDataUrl).toBe('data:application/pdf;base64,JVBERi0xLjQgc2luZ2xl');
    expect(singlePayload.fileName).toBe('Lectura_Sin_Analisis.pdf');

    const twoRawPdfs = {
      slots: {
        u1: singleRawPdf.slots.u1,
        u2: {
          fileName: 'Lectura_2.pdf',
          textContent: '',
          fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQgc2Vjb25k'
        }
      },
      unlockedSlots: { u1: true, u2: true, u3: false, u4: false, tcc: false }
    };

    const multiPdfPayload = buildAggregatedUnitsStudyPayload(twoRawPdfs);
    expect(multiPdfPayload.primaryBinaryAttachment).toBeNull();
    expect(multiPdfPayload.fileDataUrl).toBeNull();
  });

  it('excludes mismatched unlocked slots while passing valid ones, and flags allMismatched when none are valid', () => {
    const partialMismatchBucket = {
      slots: {
        u1: {
          fileName: 'Python_Pandas.txt',
          textContent: 'Limpieza de datasets con pandas en Python.',
          analysis: { perteneceAlCurso: true, temasClaveExtraidos: ['Pandas'] }
        },
        u2: {
          fileName: 'Fotosintesis.txt',
          textContent: 'Proceso de la fotosíntesis en plantas.',
          analysis: { perteneceAlCurso: false, temasClaveExtraidos: ['Clorofila'] }
        }
      },
      unlockedSlots: { u1: true, u2: true, u3: false, u4: false, tcc: false }
    };

    const partial = buildAggregatedUnitsStudyPayload(partialMismatchBucket);
    expect(partial.allMismatched).toBe(false);
    expect(partial.hasMaterials).toBe(true);
    expect(partial.loadedSlots.map((s) => s.slotId)).toEqual(['u1']);
    expect(partial.excludedMismatchSlots.map((s) => s.slotId)).toEqual(['u2']);
    expect(partial.textContent).not.toContain('Fotosintesis.txt');

    const allMismatchBucket = {
      slots: {
        u1: {
          fileName: 'Fotosintesis.txt',
          textContent: 'Proceso de la fotosíntesis en plantas.',
          analysis: { perteneceAlCurso: false }
        }
      },
      unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
    };

    const allBad = buildAggregatedUnitsStudyPayload(allMismatchBucket);
    expect(allBad.allMismatched).toBe(true);
    expect(allBad.hasMaterials).toBe(false);
    expect(allBad.loadedSlots).toHaveLength(0);
    expect(allBad.excludedMismatchSlots.map((s) => s.slotId)).toEqual(['u1']);
  });

  it('builds unitReadings accurately distinguishing unlocked vs locked units', () => {
    const bucket = {
      slots: {
        u1: {
          fileName: 'U1_Intro.txt',
          textContent: 'Introducción al análisis de datos exploratorio.',
          analysis: {
            perteneceAlCurso: true,
            resumenContenidoUnidad: 'Resumen claro de la Unidad 1.',
            temasClaveExtraidos: ['EDA', 'Estadística descriptiva']
          }
        },
        u2: {
          fileName: 'U2_Bloqueada.txt',
          textContent: 'Contenido confidencial todavía bloqueado por el docente.',
          analysis: {
            perteneceAlCurso: true,
            resumenContenidoUnidad: 'Resumen de la Unidad 2.',
            temasClaveExtraidos: ['Tema U2']
          }
        }
      },
      unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
    };

    const payload = buildAggregatedUnitsStudyPayload(bucket);
    expect(payload.unitReadings).toHaveLength(5);

    const r1 = payload.unitReadings.find((r) => r.slotId === 'u1');
    const r2 = payload.unitReadings.find((r) => r.slotId === 'u2');
    const r3 = payload.unitReadings.find((r) => r.slotId === 'u3');

    expect(r1).toMatchObject({
      slotId: 'u1',
      label: 'Unidad 1',
      shortLabel: 'U1',
      corte: 'Corte 1',
      hasMaterial: true,
      unlocked: true,
      fileName: 'U1_Intro.txt',
      summary: 'Resumen claro de la Unidad 1.',
      topics: ['EDA', 'Estadística descriptiva']
    });
    expect(r1.textPreview).toContain('Introducción al análisis de datos');

    expect(r2).toMatchObject({
      slotId: 'u2',
      label: 'Unidad 2',
      shortLabel: 'U2',
      corte: 'Corte 1',
      hasMaterial: true,
      unlocked: false,
      fileName: 'U2_Bloqueada.txt'
    });
    expect(r2.textPreview).toBe('');

    expect(r3).toMatchObject({
      slotId: 'u3',
      hasMaterial: false,
      unlocked: false,
      fileName: null
    });
  });

  it('produces resumenContenidoUnidad and conceptosEvaluables in local study document analysis', () => {
    const result = evaluateLocalStudyDocumentCoherence(
      {
        displayArea: 'Ciencia de Datos',
        objetivos: 'Aplicar limpieza de datos y validación de modelos'
      },
      {
        fileName: 'Unidad1_Limpieza.txt',
        textContent:
          'La limpieza de datos elimina registros duplicados y valores nulos en un dataset. La detección de outliers evita sesgos en el entrenamiento. La normalización escala variables numéricas antes de entrenar modelos en Python.'
      },
      { programaAcademico: 'Ingeniería de Sistemas' }
    );

    expect(typeof result.resumenContenidoUnidad).toBe('string');
    expect(result.resumenContenidoUnidad.length).toBeGreaterThan(20);
    expect(Array.isArray(result.conceptosEvaluables)).toBe(true);
    expect(result.conceptosEvaluables.length).toBeGreaterThanOrEqual(3);
  });
});
