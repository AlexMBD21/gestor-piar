import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import StudioPiarCard from '../components/aula-ia/studio/StudioPiarCard';
import { normalizeCourseMaterialsBucket } from '../lib/studyDocumentUtils';

const baseUniProfile = {
  isUniversity: true,
  primerNombre: 'Camila',
  semestre: '5° Semestre',
  programaAcademico: 'Ingeniería de Software',
  facultad: 'Ingeniería',
  institucionEducativa: 'Universidad Demo',
  realCompleteness: 85
};

const baseUniArea = {
  area: 'Software project',
  displayArea: 'Software project',
  asignatura: 'Software project',
  objetivos: 'Diseñar y entregar un proyecto de software iterativo con Scrum.',
  barreras: 'Sobrecarga al leer especificaciones extensas sin esquema visual.',
  ajustes: 'Dividir entregas en micro-hitos con listas de verificación.'
};

function buildUniBucketWithU1U2() {
  return normalizeCourseMaterialsBucket({
    slots: {
      u1: {
        fileName: 'unidad1_scrum.pdf',
        textContent: 'Fundamentos de metodologías ágiles y Scrum en equipos de software.',
        analysis: { perteneceAlCurso: true, porcentajeCoherencia: 95 }
      },
      u2: {
        fileName: 'unidad2_arquitectura.pdf',
        textContent: 'Arquitectura limpia, patrones de diseño y pruebas automatizadas.',
        analysis: { perteneceAlCurso: true, porcentajeCoherencia: 92 }
      }
    },
    unlockedSlots: {
      u1: true,
      u2: true,
      u3: false,
      u4: false,
      tcc: false
    }
  });
}

describe('StudioPiarCard compact course link strip', () => {
  it('renders compact linked course bar for university course with u1 & u2 unlocked and does not render heavy upload panel', () => {
    const onOpenCourseManager = vi.fn();
    const bucket = buildUniBucketWithU1U2();
    const linkedTeacherCourse = {
      id: 'tc-soft-5',
      area: 'university',
      nombre: 'Software project',
      semestre: '5° Semestre',
      grado: '',
      materialsBucket: bucket
    };

    render(
      <StudioPiarCard
        profile={baseUniProfile}
        detectedAreas={[baseUniArea]}
        selectedAreaIndex={0}
        onSelectAreaIndex={vi.fn()}
        hasPackageForArea={() => false}
        activeArea={baseUniArea}
        isGenerating={false}
        shortGenerationLabel="Generando con IA..."
        onGenerate={vi.fn()}
        linkedTeacherCourse={linkedTeacherCourse}
        courseMaterialsBucket={bucket}
        onOpenCourseManager={onOpenCourseManager}
      />
    );

    expect(screen.getByText(/Curso vinculado:\s*Software project/i)).toBeInTheDocument();
    expect(screen.getAllByText('5° Semestre').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/2\/5 materiales cargados/i)).toBeInTheDocument();
    expect(screen.getByText(/Habilitadas:\s*Unidad 1, Unidad 2/i)).toBeInTheDocument();

    // Heavy CourseStudyDocPanel upload/cortes UI must NOT be inside StudioPiarCard
    expect(screen.queryByText(/Corte 1/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Subir archivo/i)).not.toBeInTheDocument();

    const manageBtn = screen.getByRole('button', { name: /Gestionar unidades/i });
    fireEvent.click(manageBtn);
    expect(onOpenCourseManager).toHaveBeenCalledTimes(1);
    expect(onOpenCourseManager).toHaveBeenCalledWith('tc-soft-5');
  });

  it('renders unlinked course bar with "Ir a Cursos y Materias" when linkedTeacherCourse is null', () => {
    const onOpenCourseManager = vi.fn();

    render(
      <StudioPiarCard
        profile={baseUniProfile}
        detectedAreas={[baseUniArea]}
        selectedAreaIndex={0}
        onSelectAreaIndex={vi.fn()}
        hasPackageForArea={() => false}
        activeArea={baseUniArea}
        isGenerating={false}
        shortGenerationLabel="Generando con IA..."
        onGenerate={vi.fn()}
        linkedTeacherCourse={null}
        courseMaterialsBucket={normalizeCourseMaterialsBucket(null)}
        onOpenCourseManager={onOpenCourseManager}
      />
    );

    expect(screen.getByText(/Material del curso:\s*Software project/i)).toBeInTheDocument();
    expect(screen.getByText(/Sin curso vinculado en 'Cursos y Materias'/i)).toBeInTheDocument();

    const goBtn = screen.getByRole('button', { name: /Ir a Cursos y Materias/i });
    fireEvent.click(goBtn);
    expect(onOpenCourseManager).toHaveBeenCalledTimes(1);
    expect(onOpenCourseManager).toHaveBeenCalledWith(null);
  });

  it('shows mismatch warning badge and disables Generate button when all unlocked materials are mismatched', () => {
    const mismatchedBucket = normalizeCourseMaterialsBucket({
      slots: {
        u1: {
          fileName: 'recetas.pdf',
          textContent: 'Recetas de cocina tradicional y panadería artesanal.',
          analysis: { perteneceAlCurso: false, porcentajeCoherencia: 10 }
        }
      },
      unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
    });
    const linkedTeacherCourse = {
      id: 'tc-soft-5',
      area: 'university',
      nombre: 'Software project',
      semestre: '5° Semestre',
      materialsBucket: mismatchedBucket
    };

    render(
      <StudioPiarCard
        profile={baseUniProfile}
        detectedAreas={[baseUniArea]}
        selectedAreaIndex={0}
        onSelectAreaIndex={vi.fn()}
        hasPackageForArea={() => false}
        activeArea={baseUniArea}
        isGenerating={false}
        shortGenerationLabel="Generando con IA..."
        onGenerate={vi.fn()}
        linkedTeacherCourse={linkedTeacherCourse}
        courseMaterialsBucket={mismatchedBucket}
        onOpenCourseManager={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Material incompatible — revisar en Cursos y Materias/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Documento incompatible/i })).toBeDisabled();
  });

  it('renders school-specific copy and "Gestionar material" for linked school course', () => {
    const onOpenCourseManager = vi.fn();
    const schoolProfile = {
      isUniversity: false,
      primerNombre: 'Mateo',
      grado: '7°',
      edad: 13,
      institucionEducativa: 'Colegio Demo',
      realCompleteness: 90
    };
    const schoolArea = {
      area: 'Matemáticas',
      displayArea: 'Matemáticas',
      objetivos: 'Resolver fracciones equivalentes con apoyo visual.'
    };
    const schoolBucket = normalizeCourseMaterialsBucket({
      slots: {
        u1: {
          fileName: 'guia_fracciones.pdf',
          textContent: 'Guía visual de fracciones equivalentes para grado séptimo.',
          analysis: { perteneceAlCurso: true, porcentajeCoherencia: 96 }
        }
      },
      unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
    });
    const linkedSchoolCourse = {
      id: 'tc-math-7',
      area: 'school',
      nombre: 'Matemáticas',
      semestre: '',
      grado: 'Grado 7°',
      materialsBucket: schoolBucket
    };

    render(
      <StudioPiarCard
        profile={schoolProfile}
        detectedAreas={[schoolArea]}
        selectedAreaIndex={0}
        onSelectAreaIndex={vi.fn()}
        hasPackageForArea={() => false}
        activeArea={schoolArea}
        isGenerating={false}
        shortGenerationLabel="Generando con IA..."
        onGenerate={vi.fn()}
        linkedTeacherCourse={linkedSchoolCourse}
        courseMaterialsBucket={schoolBucket}
        onOpenCourseManager={onOpenCourseManager}
      />
    );

    expect(screen.getByText(/Curso vinculado:\s*Matemáticas/i)).toBeInTheDocument();
    expect(screen.getByText('Material de estudio listo')).toBeInTheDocument();

    const manageBtn = screen.getByRole('button', { name: /Gestionar material/i });
    fireEvent.click(manageBtn);
    expect(onOpenCourseManager).toHaveBeenCalledWith('tc-math-7');
  });
});
