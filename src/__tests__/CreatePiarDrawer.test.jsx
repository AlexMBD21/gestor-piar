import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CreatePiarDrawer from '../components/layout/CreatePiarDrawer';

const mockUsePiar = vi.fn();

vi.mock('../context/PiarContext', () => ({
  usePiar: () => mockUsePiar()
}));

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb()
}));

const SCHOOL_STUDENT_NO_PIAR = {
  id: 'stu-school-1',
  area: 'school',
  full_name: 'Mateo Gómez Ruiz',
  document_number: '1098765432',
  academic_label: 'Grado 10°',
  profile_data: {
    nombres: 'Mateo',
    apellidos: 'Gómez Ruiz',
    grado: '10°',
    institucion: 'I.E. San José'
  }
};

const SCHOOL_STUDENT_WITH_PIAR = {
  id: 'stu-school-2',
  area: 'school',
  full_name: 'Camila Torres Díaz',
  document_number: '1045123789',
  academic_label: 'Grado 8°',
  profile_data: {
    nombres: 'Camila',
    apellidos: 'Torres Díaz',
    grado: '8°',
    institucion: 'I.E. San José'
  }
};

const UNI_STUDENT_NO_PIAR = {
  id: 'stu-uni-1',
  area: 'university',
  full_name: 'Laura Méndez Rojas',
  document_number: '1065890123',
  academic_label: '6° Semestre · Ingeniería de Software',
  profile_data: {
    nombres: 'Laura',
    apellidos: 'Méndez Rojas',
    programaAcademico: 'Ingeniería de Software',
    semestre: '6° Semestre',
    universidad: 'Universidad Nacional'
  }
};

const PRIOR_PIAR_CAMILA = {
  id: 'piar-camila-2025',
  student_id: 'stu-school-2',
  piar_type: 'school',
  period_label: '2025 · Grado 7°',
  status: 'active',
  nombre: 'Camila Torres Díaz',
  grado: '7°',
  created_at: '2025-02-10T10:00:00.000Z'
};

function setupPiarContext(overrides = {}) {
  const students = overrides.students || [
    SCHOOL_STUDENT_NO_PIAR,
    SCHOOL_STUDENT_WITH_PIAR,
    UNI_STUDENT_NO_PIAR
  ];
  const piars = overrides.piars || [PRIOR_PIAR_CAMILA];
  const createPiarForStudent =
    overrides.createPiarForStudent ||
    vi.fn().mockResolvedValue({
      id: 'piar-new-1',
      student_id: SCHOOL_STUDENT_NO_PIAR.id,
      piar_type: 'school',
      period_label: '2026 · Grado 10°',
      status: 'active',
      nombre: SCHOOL_STUDENT_NO_PIAR.full_name
    });
  const setActiveStudentId = overrides.setActiveStudentId || vi.fn();
  const createStudent = overrides.createStudent || vi.fn();
  const getPiarsForStudent =
    overrides.getPiarsForStudent ||
    vi.fn((studentId) => piars.filter((p) => p.student_id === studentId));

  mockUsePiar.mockReturnValue({
    students,
    piars,
    createPiarForStudent,
    setActiveStudentId,
    createStudent,
    getPiarsForStudent
  });

  return {
    createPiarForStudent,
    setActiveStudentId,
    createStudent,
    getPiarsForStudent
  };
}

describe('CreatePiarDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('filtra estudiantes registrados según el ámbito activo (Colegio vs Universidad) sin selector redundante', () => {
    setupPiarContext();

    const { rerender } = render(
      <CreatePiarDrawer
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onCreated={vi.fn()}
      />
    );

    expect(screen.getByText('Nuevo PIAR de Colegio')).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: /Seleccionar área del PIAR/i })).not.toBeInTheDocument();

    // En Colegio aparecen Mateo y Camila, pero no Laura (Universidad)
    expect(screen.getByText('Mateo Gómez Ruiz')).toBeInTheDocument();
    expect(screen.getByText('Camila Torres Díaz')).toBeInTheDocument();
    expect(screen.queryByText('Laura Méndez Rojas')).not.toBeInTheDocument();

    // Abrir desde ámbito Universidad
    rerender(
      <CreatePiarDrawer
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        onCreated={vi.fn()}
      />
    );

    expect(screen.getByText('Nuevo PIAR Universitario')).toBeInTheDocument();
    expect(screen.getByText('Laura Méndez Rojas')).toBeInTheDocument();
    expect(screen.queryByText('Mateo Gómez Ruiz')).not.toBeInTheDocument();
    expect(screen.queryByText('Camila Torres Díaz')).not.toBeInTheDocument();
  });

  it('prellena periodLabel y llama createPiarForStudent sin clonación ni archivado cuando el estudiante tiene 0 PIAR previos', async () => {
    const { createPiarForStudent, setActiveStudentId } = setupPiarContext();
    const onClose = vi.fn();
    const onCreated = vi.fn();

    render(
      <CreatePiarDrawer
        isOpen={true}
        onClose={onClose}
        initialArea="school"
        onCreated={onCreated}
      />
    );

    // Seleccionar a Mateo (0 PIAR previos)
    fireEvent.click(screen.getByRole('button', { name: /Mateo Gómez Ruiz/i }));

    const periodInput = screen.getByLabelText(/Periodo \/ Vigencia/i);
    expect(periodInput.value).toMatch(/Grado 10°/);

    // No debe mostrar la opción de clonar desde el último PIAR
    expect(screen.queryByText(/Clonar desde el último PIAR/i)).not.toBeInTheDocument();

    // Enviar formulario
    fireEvent.click(screen.getByRole('button', { name: /Crear PIAR/i }));

    await waitFor(() => {
      expect(createPiarForStudent).toHaveBeenCalledTimes(1);
    });

    expect(createPiarForStudent).toHaveBeenCalledWith({
      studentId: 'stu-school-1',
      periodLabel: periodInput.value,
      cloneFromPiarId: null,
      archivePrevious: false
    });
    expect(setActiveStudentId).toHaveBeenCalledWith('piar-new-1');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'piar-new-1' })
    );
  });

  it('muestra opción de clonar y checkbox de archivar cuando el estudiante tiene >= 1 PIAR previo y envía cloneFromPiarId + archivePrevious: true', async () => {
    const createdClone = {
      id: 'piar-camila-2026',
      student_id: 'stu-school-2',
      piar_type: 'school',
      period_label: '2026 · Grado 8°',
      status: 'active',
      nombre: 'Camila Torres Díaz'
    };
    const { createPiarForStudent, setActiveStudentId } = setupPiarContext({
      createPiarForStudent: vi.fn().mockResolvedValue(createdClone)
    });
    const onClose = vi.fn();
    const onCreated = vi.fn();

    render(
      <CreatePiarDrawer
        isOpen={true}
        onClose={onClose}
        initialArea="school"
        onCreated={onCreated}
      />
    );

    // Seleccionar a Camila (1 PIAR previo: "2025 · Grado 7°")
    fireEvent.click(screen.getByRole('button', { name: /Camila Torres Díaz/i }));

    // Debe aparecer opción de clonar con el periodo anterior y checkbox de archivar marcado por defecto
    const cloneRadio = screen.getByRole('radio', {
      name: /Clonar desde el último PIAR \(2025 · Grado 7°\)/i
    });
    const archiveCheckbox = screen.getByRole('checkbox', {
      name: /Marcar el PIAR anterior como Histórico/i
    });

    expect(cloneRadio).toBeInTheDocument();
    expect(archiveCheckbox).toBeChecked();

    // Elegir clonar desde el último PIAR
    fireEvent.click(cloneRadio);
    expect(cloneRadio).toBeChecked();

    const periodInput = screen.getByLabelText(/Periodo \/ Vigencia/i);
    fireEvent.change(periodInput, { target: { value: '2026 · Grado 8°' } });

    // Enviar
    fireEvent.click(screen.getByRole('button', { name: /Crear PIAR/i }));

    await waitFor(() => {
      expect(createPiarForStudent).toHaveBeenCalledTimes(1);
    });

    expect(createPiarForStudent).toHaveBeenCalledWith({
      studentId: 'stu-school-2',
      periodLabel: '2026 · Grado 8°',
      cloneFromPiarId: 'piar-camila-2025',
      archivePrevious: true
    });
    expect(setActiveStudentId).toHaveBeenCalledWith('piar-camila-2026');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onCreated).toHaveBeenCalledWith(createdClone);
  });
});
