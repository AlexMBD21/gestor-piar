import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AulaStudentModal from '../components/aula-ia/students/AulaStudentModal';
import { findDuplicateStudent } from '../lib/studentUtils';

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb()
}));

describe('AulaStudentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza campos de Colegio o Universidad según el ámbito activo (initialArea) sin selector redundante de área', () => {
    const { rerender } = render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={vi.fn()}
      />
    );

    expect(screen.getByText('Registrar Estudiante de Colegio')).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: /Seleccionar área académica/i })).not.toBeInTheDocument();

    // Campos específicos de Colegio visibles
    expect(screen.getByLabelText(/Colegio \/ Institución Educativa/i)).toBeInTheDocument();
    expect(screen.getByText(/^Grado/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Programa académico/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Facultad universitaria/i)).not.toBeInTheDocument();

    // Abrir en ámbito Universidad
    rerender(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        onSave={vi.fn()}
      />
    );

    expect(screen.getByText('Registrar Estudiante Universitario')).toBeInTheDocument();
    expect(screen.getByLabelText(/Programa académico/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Facultad universitaria/i)).toBeInTheDocument();
    expect(screen.getByText(/^Semestre/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Colegio \/ Institución Educativa/i)).not.toBeInTheDocument();
  });

  it('mantiene el área fija al editar un estudiante universitario (sin selector para cambiar de área)', () => {
    const editingStudent = {
      id: 'stu-uni-1',
      area: 'university',
      full_name: 'Laura Méndez',
      document_number: '1065890123',
      academic_label: '6° Semestre · Ingeniería de Software',
      profile_data: {
        nombres: 'Laura',
        apellidos: 'Méndez',
        numeroIdentificacion: '1065890123',
        edad: '21',
        universidad: 'Universidad Nacional',
        facultad: 'Ingeniería',
        programaAcademico: 'Ingeniería de Software',
        semestre: '6° Semestre',
        modalidad: 'Presencial',
        materias: [{ id: 'm1', asignatura: 'Estructuras de Datos', objetivos: '', barreras: '', ajustes: '', evaluacion: '' }]
      }
    };

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        editingStudent={editingStudent}
        onSave={vi.fn()}
      />
    );

    expect(screen.queryByRole('tablist', { name: /Seleccionar área académica/i })).not.toBeInTheDocument();
    expect(screen.getByText('Editar Estudiante Universitario')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Ingeniería de Software')).toBeInTheDocument();
  });

  it('envía { area: "school", formState } con valores recortados (trimmed) al guardar en modo Colegio', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-school-1', area: 'school', full_name: 'Sofía Gómez' });
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={onClose}
        initialArea="school"
        onSave={onSave}
        onSaved={onSaved}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: '  Sofía  ' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: '  Gómez Ruiz  ' } });
    fireEvent.change(screen.getByLabelText(/Documento/i), { target: { value: '  1098765432  ' } });
    fireEvent.change(screen.getByLabelText(/Edad/i), { target: { value: '14' } });
    fireEvent.change(screen.getByLabelText(/Colegio \/ Institución Educativa/i), {
      target: { value: '  I.E. San José  ' }
    });

    // Seleccionar grado en CustomSelect
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar grado/i }));
    fireEvent.click(screen.getByRole('option', { name: '10°' }));

    // Ir al Paso 2 (Perfil de Aprendizaje DUA — sin asignaturas para Colegio)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(screen.queryByLabelText(/Área o asignatura/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Estilo de aprendizaje/i), {
      target: { value: '  Visual y práctico  ' }
    });
    fireEvent.change(screen.getByLabelText(/Condición, discapacidad o barreras/i), {
      target: { value: '  TDAH leve  ' }
    });

    // Enviar formulario
    fireEvent.click(screen.getByRole('button', { name: /Registrar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    const [savedArg, editingArg] = onSave.mock.calls[0];
    expect(editingArg).toBeNull();
    expect(savedArg.area).toBe('school');
    expect(savedArg.formState).toMatchObject({
      area: 'school',
      nombres: 'Sofía',
      apellidos: 'Gómez Ruiz',
      numeroIdentificacion: '1098765432',
      edad: '14',
      institucion: 'I.E. San José',
      grado: '10°',
      jornada: 'Mañana',
      estiloAprendizaje: 'Visual y práctico',
      necesidadesApoyo: 'TDAH leve'
    });
    expect(savedArg.formState.materias).toEqual([]);
    expect(onSaved).toHaveBeenCalledWith({ id: 'stu-school-1', area: 'school', full_name: 'Sofía Gómez' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('bloquea el registro en el Paso 1 si el estudiante ya existe en Colegio o Universidad (por documento o nombre)', () => {
    const onSave = vi.fn();
    const existingStudents = [
      {
        id: 'stu-uni-99',
        area: 'university',
        full_name: 'Alex Miguel Bello Doria',
        document_number: '123456789'
      },
      {
        id: 'stu-col-88',
        area: 'school',
        full_name: 'María José Pérez',
        document_number: ''
      }
    ];

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        existingStudents={existingStudents}
        onSave={onSave}
      />
    );

    // Intento 1: documento duplicado con estudiante registrado en Universidad
    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Otro' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Nombre' } });
    fireEvent.change(screen.getByLabelText(/Documento/i), { target: { value: '123.456.789' } });
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar grado/i }));
    fireEvent.click(screen.getByRole('option', { name: '10°' }));
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(screen.getByText(/Ya existe un estudiante registrado con el documento/i)).toBeInTheDocument();
    expect(screen.getByText(/Universidad/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    // Intento 2: mismo nombre normalizado (sin tildes ni mayúsculas) con estudiante de Colegio sin documento
    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'maria jose' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'perez' } });
    fireEvent.change(screen.getByLabelText(/Documento/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(screen.getByText(/ya está registrado en Colegio/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('findDuplicateStudent excluye el propio id al editar y permite homónimos con documentos distintos verificados', () => {
    const existing = [
      {
        id: 'stu-1',
        area: 'school',
        full_name: 'Santiago Gómez',
        document_number: '1065987234'
      }
    ];

    // Al editar el mismo estudiante no debe marcar duplicado
    expect(
      findDuplicateStudent(
        existing,
        { nombres: 'Santiago', apellidos: 'Gómez', numeroIdentificacion: '1065987234' },
        { excludeId: 'stu-1' }
      )
    ).toBeNull();

    // Homónimo con documento distinto verificado sí se permite
    expect(
      findDuplicateStudent(existing, {
        nombres: 'Santiago',
        apellidos: 'Gómez',
        numeroIdentificacion: '9988776655'
      })
    ).toBeNull();
  });

  it('permite editar otros campos de un estudiante existente aunque haya un registro legado con el mismo nombre en otra área', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-uni-1', area: 'university', full_name: 'alex miguel bello doria' });
    const editingStudent = {
      id: 'stu-uni-1',
      area: 'university',
      full_name: 'alex miguel bello doria',
      document_number: '123456789',
      profile_data: {
        nombres: 'alex miguel',
        apellidos: 'bello doria',
        numeroIdentificacion: '123456789',
        edad: '30',
        universidad: 'cartagena',
        facultad: 'ingenieria',
        programaAcademico: 'ingenieria de software',
        semestre: '6° Semestre',
        modalidad: 'Virtual',
        materias: [{ id: 'm1', asignatura: 'ciencia de datos 2', objetivos: '', barreras: '', ajustes: '', evaluacion: '' }]
      }
    };
    const existingStudents = [
      editingStudent,
      {
        id: 'stu-col-legacy',
        area: 'school',
        full_name: 'alex miguel bello doria',
        document_number: ''
      }
    ];

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        editingStudent={editingStudent}
        existingStudents={existingStudents}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Edad/i), { target: { value: '31' } });
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    // Debe avanzar al Paso 2 sin marcar falso duplicado
    expect(screen.queryByText(/ya está registrado/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guardar Cambios/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0][1]).toEqual(editingStudent);
  });
});
