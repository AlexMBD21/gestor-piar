import { describe, it, expect } from 'vitest';
import {
  UNIVERSITY_STUDENT_ORIGIN,
  isUniversityStudent,
  buildUniversityGradeLabel,
  buildUniversityRecordPayload,
  extractUniversityFormState,
  formatAulaStudentOptionLabel
} from '../lib/universityStudentUtils';
import {
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint,
  evaluateLocalStudyDocumentCoherence
} from '../lib/piarAiEngine';
import {
  buildCourseDocKey,
  buildPastedStudyDocument,
  formatBytesCompact
} from '../lib/studyDocumentUtils';

describe('universityStudentUtils & Aula IA university mode', () => {
  const sampleForm = {
    nombres: 'Laura Sofía',
    apellidos: 'Méndez Rojas',
    numeroIdentificacion: ' 1065 890 123 ',
    edad: '20',
    universidad: 'Universidad Popular del Cesar',
    facultad: 'Facultad de Ingenierías y Tecnologías',
    programaAcademico: 'Ingeniería de Sistemas',
    semestre: '4° Semestre',
    modalidad: 'Presencial',
    estiloAprendizaje: 'Visual y práctico con diagramas',
    fortalezas: 'Alto razonamiento lógico',
    necesidadesApoyo: 'Sobrecarga ante lecturas densas sin esquemas',
    acuerdosAcompanamiento: 'Rúbricas claras y entregas por hitos',
    materias: [
      {
        id: 'm1',
        asignatura: 'Estructuras de Datos',
        objetivos: 'Implementar árboles binarios y grafos.',
        barreras: 'Dificultad en trazas de código extensas.',
        ajustes: 'Diagramas paso a paso y cápsulas de audio.',
        evaluacion: 'Casos prácticos guiados.'
      },
      {
        id: 'm2',
        asignatura: '   ',
        objetivos: 'Debe filtrarse por estar vacía'
      }
    ]
  };

  it('builds a clean university record payload and preserves existing Aula IA data on edit', () => {
    const existingData = {
      aula_ia_packages: [{ id: 'pkg-1', subject: 'Estructuras de Datos', status: 'published' }],
      aula_ia_activity: { 'pkg-1': { slidesViewed: [1, 2] } }
    };

    const payload = buildUniversityRecordPayload(sampleForm, existingData);

    expect(payload.studentOrigin).toBe(UNIVERSITY_STUDENT_ORIGIN);
    expect(payload.estudianteNombre).toBe('Laura Sofía Méndez Rojas');
    expect(payload.grado).toBe('4° Semestre · Ingeniería de Sistemas');
    expect(payload.universityProfile.numeroIdentificacion).toBe('1065890123');
    expect(payload.universityProfile.materias).toHaveLength(1);
    expect(payload.aula_ia_packages).toEqual(existingData.aula_ia_packages);
    expect(payload.aula_ia_activity).toEqual(existingData.aula_ia_activity);
  });

  it('correctly distinguishes university students from PIAR secondary students', () => {
    const uniRecord = {
      id: 'uni-1',
      nombre: 'Laura Sofía Méndez Rojas',
      grado: buildUniversityGradeLabel('4° Semestre', 'Ingeniería de Sistemas'),
      data: buildUniversityRecordPayload(sampleForm)
    };
    const piarRecord = {
      id: 'piar-1',
      nombre: 'Carlos Bolaño',
      grado: '10°3',
      data: { anexo1: { estudiante: { nombres: 'Carlos' } } }
    };

    expect(isUniversityStudent(uniRecord)).toBe(true);
    expect(isUniversityStudent(piarRecord)).toBe(false);
    expect(formatAulaStudentOptionLabel(uniRecord)).toBe(
      '[UNI] Laura Sofía Méndez Rojas — 4° Semestre · Ingeniería de Sistemas'
    );
    expect(formatAulaStudentOptionLabel(piarRecord)).toBe('[PIAR] Carlos Bolaño — Grado 10°3');
  });

  it('round-trips a stored university record back into editable form state', () => {
    const record = {
      id: 'uni-1',
      nombre: 'Laura Sofía Méndez Rojas',
      data: buildUniversityRecordPayload(sampleForm)
    };

    const formState = extractUniversityFormState(record);
    expect(formState.nombres).toBe('Laura Sofía');
    expect(formState.apellidos).toBe('Méndez Rojas');
    expect(formState.programaAcademico).toBe('Ingeniería de Sistemas');
    expect(formState.materias).toHaveLength(1);
    expect(formState.materias[0].asignatura).toBe('Estructuras de Datos');
  });

  it('extracts a university pedagogical profile and detects fingerprint changes', () => {
    const payload = buildUniversityRecordPayload(sampleForm);
    const record = {
      id: 'uni-1',
      nombre: payload.estudianteNombre,
      grado: payload.grado,
      data: payload
    };

    const profile = extractStudentPedagogicalProfile(record);
    expect(profile.isUniversity).toBe(true);
    expect(profile.facultad).toBe('Facultad de Ingenierías y Tecnologías');
    expect(profile.programaAcademico).toBe('Ingeniería de Sistemas');
    expect(profile.semestre).toBe('4° Semestre');
    expect(profile.ajustesPorArea).toHaveLength(1);
    expect(profile.ajustesPorArea[0].asignatura).toBe('Estructuras de Datos');
    expect(profile.realCompleteness).toBe(100);

    const fpBefore = computePiarAnalysisFingerprint(record);
    const updatedPayload = buildUniversityRecordPayload({
      ...sampleForm,
      semestre: '5° Semestre'
    });
    const fpAfter = computePiarAnalysisFingerprint({
      ...record,
      grado: updatedPayload.grado,
      data: updatedPayload
    });

    expect(fpBefore).not.toBe(fpAfter);
  });

  it('normalizes course study document keys and validates pasted study material', () => {
    expect(buildCourseDocKey('uni-1', '  Ciencia de   Datos 2 ')).toBe('uni-1::ciencia de datos 2');
    expect(formatBytesCompact(1536)).toBe('1.5 KB');

    const tooShort = buildPastedStudyDocument('corto');
    expect(tooShort.ok).toBe(false);

    const valid = buildPastedStudyDocument(
      'La limpieza de datos consiste en detectar y corregir valores nulos, duplicados y atípicos antes de entrenar un modelo.',
      'Unidad 2 - Limpieza de Datos'
    );
    expect(valid.ok).toBe(true);
    expect(valid.doc.fileName).toBe('Unidad 2 - Limpieza de Datos');
    expect(valid.doc.sourceType).toBe('pasted_text');
  });

  it('flags an out-of-domain natural sciences document uploaded to a Data Science course and approves matching material', () => {
    const courseArea = {
      displayArea: 'Ciencia de Datos 2',
      asignatura: 'Ciencia de Datos 2',
      objetivos: 'Limpieza de datos y detección de valores atípicos',
      barreras: 'Abstracción compleja sin ejemplos visuales',
      ajustes: 'Diagramas paso a paso y tablas comparativas'
    };
    const profile = {
      programaAcademico: 'Ingeniería de Software',
      facultad: 'Facultad de Ingenierías'
    };

    const mismatch = evaluateLocalStudyDocumentCoherence(
      courseArea,
      {
        fileName: 'Guia_Fotosintesis.txt',
        textContent:
          'La fotosíntesis es el proceso mediante el cual la célula vegetal y la clorofila transforman la luz solar en energía para la planta y el ecosistema.'
      },
      profile
    );
    expect(mismatch.perteneceAlCurso).toBe(false);
    expect(mismatch.nivelCoherencia).toBe('baja');

    const match = evaluateLocalStudyDocumentCoherence(
      courseArea,
      {
        fileName: 'Limpieza_Datasets_Python.txt',
        textContent:
          'En ciencia de datos la limpieza de un dataset en Python con pandas elimina valores nulos, registros duplicados y detecta outliers antes de entrenar un modelo.'
      },
      profile
    );
    expect(match.perteneceAlCurso).toBe(true);
    expect(match.nivelCoherencia).toBe('alta');
    expect(match.planTratamientoDua).toContain('Abstracción compleja');
    expect(match.planTratamientoDua).toContain('Diagramas paso a paso');
  });
});
