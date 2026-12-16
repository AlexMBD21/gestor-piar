import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TeacherCoursesManager from '../components/aula-ia/courses/TeacherCoursesManager';
import { normalizeCourseMaterialsBucket } from '../lib/studyDocumentUtils';

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb(),
  animateStaggerIn: () => () => {},
  animateDirectionalSwitch: () => () => {}
}));

const mockAulaIa = {
  teacherCourses: [],
  createTeacherCourse: vi.fn(),
  updateTeacherCourse: vi.fn(),
  deleteTeacherCourse: vi.fn(),
  saveTeacherCourseMaterial: vi.fn(),
  removeTeacherCourseMaterial: vi.fn(),
  toggleTeacherCourseUnitUnlock: vi.fn(),
  setTeacherCourseCorteUnlock: vi.fn(),
  analyzeTeacherCourseMaterial: vi.fn()
};

vi.mock('../context/AulaIaContext', () => ({
  useAulaIa: () => mockAulaIa
}));

function buildCourse(overrides = {}) {
  return {
    id: 'tc-1',
    area: 'university',
    nombre: 'Software project',
    semestre: '5° Semestre',
    grado: '',
    programaAcademico: 'Ingeniería de Software',
    objetivos: 'Construir soluciones escalables en equipo.',
    materialsBucket: normalizeCourseMaterialsBucket(null),
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

describe('TeacherCoursesManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAulaIa.teacherCourses = [];
    mockAulaIa.createTeacherCourse.mockImplementation((input) => ({
      ok: true,
      course: buildCourse({ id: 'tc-new', ...input })
    }));
    mockAulaIa.updateTeacherCourse.mockImplementation((id, patch) => ({
      ok: true,
      course: buildCourse({ id, ...patch })
    }));
    mockAulaIa.analyzeTeacherCourseMaterial.mockResolvedValue({
      perteneceAlCurso: true,
      porcentajeCoherencia: 94
    });
  });

  it('creates a university course "Software project" assigned to "5° Semestre" inside RightDrawer', () => {
    render(<TeacherCoursesManager students={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Nuevo Curso \/ Materia/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Nuevo curso universitario/i)).toBeInTheDocument();

    const nameTrigger = screen.getByLabelText(/Nombre del curso o materia/i);
    fireEvent.click(nameTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Software Project' }));

    const semesterTrigger = screen.getByLabelText(/Semestre/i);
    fireEvent.click(semesterTrigger);
    fireEvent.click(screen.getByRole('option', { name: '5° Semestre' }));

    const facultyTrigger = screen.getByLabelText(/Facultad universitaria/i);
    fireEvent.click(facultyTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Facultad de Ingeniería' }));

    const programTrigger = screen.getByLabelText(/Programa académico/i);
    fireEvent.click(programTrigger);
    fireEvent.click(screen.getByRole('option', { name: 'Ingeniería de Software' }));

    fireEvent.click(screen.getByRole('button', { name: /Crear curso/i }));

    expect(mockAulaIa.createTeacherCourse).toHaveBeenCalledTimes(1);
    expect(mockAulaIa.createTeacherCourse).toHaveBeenCalledWith(
      expect.objectContaining({
        area: 'university',
        nombre: 'Software Project',
        semestre: '5° Semestre',
        facultad: 'Facultad de Ingeniería',
        programaAcademico: 'Ingeniería de Software'
      })
    );
  });

  it('edits an existing course inside RightDrawer and submits updated data', () => {
    mockAulaIa.teacherCourses = [
      buildCourse({
        id: 'tc-edit',
        nombre: 'Software project',
        semestre: '5° Semestre',
        programaAcademico: 'Ingeniería de Software',
        objetivos: 'Objetivo inicial'
      })
    ];

    render(<TeacherCoursesManager students={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Editar Software project/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Editar curso universitario/i)).toBeInTheDocument();

    const nameTrigger = screen.getByLabelText(/Nombre del curso o materia/i);
    expect(nameTrigger).toHaveTextContent('Software project');
    fireEvent.click(nameTrigger);
    fireEvent.click(screen.getByRole('option', { name: '+ Agregar otro curso...' }));
    fireEvent.change(screen.getByLabelText('Nuevo nombre de curso o materia'), {
      target: { value: 'Software Project II' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByLabelText(/Nombre del curso o materia/i)).toHaveTextContent(
      'Software Project II'
    );

    const goalInput = screen.getByLabelText(/Meta académica/i);
    fireEvent.change(goalInput, { target: { value: 'Entregar arquitectura en producción.' } });

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(mockAulaIa.updateTeacherCourse).toHaveBeenCalledTimes(1);
    expect(mockAulaIa.updateTeacherCourse).toHaveBeenCalledWith(
      'tc-edit',
      expect.objectContaining({
        area: 'university',
        nombre: 'Software Project II',
        semestre: '5° Semestre',
        programaAcademico: 'Ingeniería de Software',
        objetivos: 'Entregar arquitectura en producción.'
      })
    );
  });

  it('filters university courses by "5° Semestre" in the LMS card grid and hides "4° Semestre" courses', () => {
    mockAulaIa.teacherCourses = [
      buildCourse({ id: 'tc-5', nombre: 'Software project', semestre: '5° Semestre' }),
      buildCourse({ id: 'tc-4', nombre: 'Estructuras de Datos', semestre: '4° Semestre' })
    ];

    render(<TeacherCoursesManager students={[]} />);

    expect(screen.getByText('Software project')).toBeInTheDocument();
    expect(screen.getByText('Estructuras de Datos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Todos los semestres/i }));
    fireEvent.click(screen.getByRole('option', { name: '5° Semestre' }));

    expect(screen.getByText('Software project')).toBeInTheDocument();
    expect(screen.queryByText('Estructuras de Datos')).not.toBeInTheDocument();
  });

  it('opens Course Detail View via "Ver curso", switches to Unidad 2, toggles unlock, pastes material, and returns to card grid', async () => {
    const course = buildCourse({
      id: 'tc-soft',
      nombre: 'Software project',
      semestre: '5° Semestre'
    });
    mockAulaIa.teacherCourses = [course];

    render(<TeacherCoursesManager students={[]} />);

    // Abrir vista interior desde botón "Ver curso"
    fireEvent.click(screen.getByRole('button', { name: /Ver curso/i }));

    // Verificar pestañas de la Vista Interior del Curso
    expect(screen.getByRole('tab', { name: /Presentación/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 1/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 2/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 3/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 4/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Trabajo TCC/i })).toBeInTheDocument();

    // Cambiar a Unidad 2 y desbloquearla
    fireEvent.click(screen.getByRole('tab', { name: /Unidad 2/i }));
    fireEvent.click(screen.getByRole('button', { name: /Desbloquear unidad/i }));
    expect(mockAulaIa.toggleTeacherCourseUnitUnlock).toHaveBeenCalledWith('tc-soft', 'u2', true);

    // Pegar apuntes de Unidad 2 y guardar material
    fireEvent.click(screen.getByRole('button', { name: /Pegar apuntes/i }));
    fireEvent.change(
      screen.getByPlaceholderText(/Pega aquí el contenido, lectura o apuntes/i),
      {
        target: {
          value:
            'Arquitectura limpia, pruebas unitarias y diseño modular para proyectos de software en equipo.'
        }
      }
    );
    fireEvent.click(screen.getByRole('button', { name: /Adjuntar y verificar/i }));

    expect(mockAulaIa.saveTeacherCourseMaterial).toHaveBeenCalledWith(
      'tc-soft',
      expect.objectContaining({
        sourceType: 'pasted_text',
        textContent: expect.stringContaining('Arquitectura limpia')
      }),
      'u2'
    );
    await waitFor(() => {
      expect(mockAulaIa.analyzeTeacherCourseMaterial).toHaveBeenCalledTimes(1);
    });

    // Volver al catálogo de tarjetas
    fireEvent.click(screen.getByRole('button', { name: /Volver a Cursos y Materias/i }));
    expect(screen.getByRole('button', { name: /Ver curso/i })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Presentación/i })).not.toBeInTheDocument();
  });

  it('shows duplicate validation error from createTeacherCourse', () => {
    mockAulaIa.createTeacherCourse.mockReturnValue({
      ok: false,
      error: 'Ya existe el curso "Software project" en 5° Semestre.'
    });

    render(<TeacherCoursesManager students={[]} />);

    fireEvent.click(screen.getByRole('button', { name: /Nuevo Curso \/ Materia/i }));
    fireEvent.click(screen.getByLabelText(/Nombre del curso o materia/i));
    fireEvent.click(screen.getByRole('option', { name: 'Software Project' }));
    fireEvent.click(screen.getByRole('button', { name: /Crear curso/i }));

    expect(
      screen.getByText(/Ya existe el curso "Software project" en 5° Semestre/i)
    ).toBeInTheDocument();
  });
});
