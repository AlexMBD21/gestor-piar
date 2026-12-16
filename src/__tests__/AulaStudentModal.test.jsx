import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AulaStudentModal from '../components/aula-ia/students/AulaStudentModal';
import UniversityStudentModal from '../components/aula-ia/university/UniversityStudentModal';
import { CUSTOM_CONDITIONS_STORAGE_KEY } from '../lib/studentConditions';
import { UNIVERSITY_CATALOG_STORAGE_KEY } from '../lib/universityCatalog';
import { findDuplicateStudent } from '../lib/studentUtils';

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb()
}));

describe('AulaStudentModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.removeItem(CUSTOM_CONDITIONS_STORAGE_KEY);
    window.localStorage.removeItem(UNIVERSITY_CATALOG_STORAGE_KEY);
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
    expect(screen.getByLabelText(/Programa académico/i)).toHaveTextContent('Ingeniería de Software');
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
    fireEvent.click(screen.getByLabelText(/Colegio \/ Institución Educativa/i));
    fireEvent.click(screen.getByRole('option', { name: '+ Agregar otra institución...' }));
    fireEvent.change(screen.getByLabelText('Nueva institución educativa'), {
      target: { value: '  I.E. San José  ' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    // Seleccionar grado en CustomSelect
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar grado/i }));
    fireEvent.click(screen.getByRole('option', { name: '10°' }));

    // Ir al Paso 2 (Perfil de Aprendizaje DUA — sin asignaturas ni campo duplicado de condición)
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    expect(screen.queryByLabelText(/Área o asignatura/i)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Condición, discapacidad o barreras/i)
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Estilo de aprendizaje/i), {
      target: { value: '  Visual y práctico  ' }
    });
    fireEvent.change(screen.getByLabelText(/Apoyos y acuerdos de acompañamiento/i), {
      target: { value: '  Tiempo adicional y guías visuales  ' }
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
      acuerdosAcompanamiento: 'Tiempo adicional y guías visuales'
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

  it('renderiza en el Paso 1 el bloque de condición con las opciones base y "+ Crear nueva condición..."', () => {
    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={vi.fn()}
      />
    );

    expect(screen.getByText(/Condición y perfil de apoyo para Aula IA/i)).toBeInTheDocument();
    const conditionTrigger = screen.getByRole('button', {
      name: /Seleccionar condición \(opcional\)\.\.\./i
    });
    fireEvent.click(conditionTrigger);

    expect(
      screen.getByRole('option', { name: 'Trastorno de discapacidad intelectual leve' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Trastorno del espectro autista (TEA)' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: '+ Crear nueva condición...' })
    ).toBeInTheDocument();
  });

  it('permite crear una nueva condición en línea, seleccionarla y persistirla', () => {
    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Seleccionar condición \(opcional\)\.\.\./i })
    );
    fireEvent.click(screen.getByRole('option', { name: '+ Crear nueva condición...' }));

    const newInput = screen.getByLabelText('Nueva condición del estudiante');
    fireEvent.change(newInput, { target: { value: 'Dislexia fonológica' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar condición' }));

    expect(screen.queryByLabelText('Nueva condición del estudiante')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Dislexia fonológica/i })
    ).toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem(CUSTOM_CONDITIONS_STORAGE_KEY) || '[]'
    );
    expect(stored).toContain('Dislexia fonológica');
  });

  it('envía condicionEstudiante e informacionEstudiante en onSave al registrar en AulaStudentModal', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-cond-1', area: 'school' });

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Mateo' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Ríos' } });
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar grado/i }));
    fireEvent.click(screen.getByRole('option', { name: '8°' }));

    fireEvent.click(
      screen.getByRole('button', { name: /Seleccionar condición \(opcional\)\.\.\./i })
    );
    fireEvent.click(
      screen.getByRole('option', { name: 'Trastorno del espectro autista (TEA)' })
    );

    fireEvent.change(screen.getByLabelText(/Información del estudiante para adaptación IA/i), {
      target: {
        value: '  Le gustan los trenes y necesita instrucciones literales sin metáforas.  '
      }
    });

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole('button', { name: /Registrar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave.mock.calls[0][0].formState).toMatchObject({
      condicionEstudiante: 'Trastorno del espectro autista (TEA)',
      informacionEstudiante:
        'Le gustan los trenes y necesita instrucciones literales sin metáforas.'
    });
  });

  it('conserva la condición personalizada del estudiante al editar aunque no esté en localStorage', () => {
    const editingStudent = {
      id: 'stu-edit-cond',
      area: 'school',
      full_name: 'Ana Pérez',
      profile_data: {
        nombres: 'Ana',
        apellidos: 'Pérez',
        grado: '7°',
        jornada: 'Mañana',
        condicionEstudiante: 'Hipoacusia bilateral moderada',
        informacionEstudiante: 'Requiere apoyo visual continuo.'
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

    expect(
      screen.getByRole('button', { name: /Hipoacusia bilateral moderada/i })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Información del estudiante para adaptación IA/i)
    ).toHaveValue('Requiere apoyo visual continuo.');
  });

  it('UniversityStudentModal también incluye el selector de condición e información IA y los envía en onSave', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'uni-1' });

    render(
      <UniversityStudentModal
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Camila' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Díaz' } });
    fireEvent.click(screen.getByLabelText(/Programa académico/i));
    fireEvent.click(screen.getByRole('option', { name: 'Psicología' }));

    fireEvent.click(
      screen.getByRole('button', { name: /Seleccionar condición \(opcional\)\.\.\./i })
    );
    fireEvent.click(
      screen.getByRole('option', { name: 'Trastorno de discapacidad intelectual leve' })
    );
    fireEvent.change(screen.getByLabelText(/Información del estudiante para adaptación IA/i), {
      target: { value: 'Ejemplos cotidianos y pasos cortos.' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Siguiente: Cursos/i }));
    fireEvent.change(screen.getByLabelText(/Curso o materia del programa/i), {
      target: { value: 'Neuropsicología' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Agendar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave.mock.calls[0][0].universityProfile).toMatchObject({
      condicionEstudiante: 'Trastorno de discapacidad intelectual leve',
      informacionEstudiante: 'Ejemplos cotidianos y pasos cortos.'
    });
  });

  it('muestra error de validación si la nueva condición es muy corta y Cancelar mantiene la selección previa', () => {
    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Seleccionar condición \(opcional\)\.\.\./i })
    );
    fireEvent.click(
      screen.getByRole('option', { name: 'Trastorno del espectro autista (TEA)' })
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Trastorno del espectro autista \(TEA\)/i })
    );
    fireEvent.click(screen.getByRole('option', { name: '+ Crear nueva condición...' }));

    const newInput = screen.getByLabelText('Nueva condición del estudiante');
    fireEvent.change(newInput, { target: { value: 'ab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar condición' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/al menos 3 caracteres/i);
    expect(screen.getByLabelText('Nueva condición del estudiante')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Nueva condición del estudiante')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Trastorno del espectro autista \(TEA\)/i })
    ).toBeInTheDocument();
  });

  it('filtra teacherCourses por semestre en el Paso 2 de Universidad y asocia curso del catálogo en onSave', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-uni-cat-1', area: 'university' });
    const teacherCourses = [
      {
        id: 'tc-soft-5',
        area: 'university',
        nombre: 'Software project',
        semestre: '5° Semestre',
        objetivos: 'Gestionar un proyecto de software ágil de inicio a fin',
        materialsBucket: {
          slots: { u1: { fileName: 'u1.pdf' }, u2: { fileName: 'u2.pdf' }, u3: null, u4: null, tcc: null },
          unlockedSlots: { u1: true, u2: true, u3: false, u4: false, tcc: false }
        }
      },
      {
        id: 'tc-calc-1',
        area: 'university',
        nombre: 'Cálculo I',
        semestre: '1° Semestre',
        objetivos: 'Límites y derivadas',
        materialsBucket: {
          slots: { u1: null, u2: null, u3: null, u4: null, tcc: null },
          unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }
        }
      }
    ];

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        teacherCourses={teacherCourses}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Andrés' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Castro' } });
    fireEvent.click(screen.getByLabelText(/Programa académico/i));
    fireEvent.click(screen.getByRole('option', { name: 'Ingeniería de Software' }));

    // Seleccionar 5° Semestre en CustomSelect
    fireEvent.click(screen.getByLabelText(/Semestre/i));
    fireEvent.click(screen.getByRole('option', { name: '5° Semestre' }));

    // Ir al Paso 2
    fireEvent.click(screen.getByRole('button', { name: /Siguiente: Cursos/i }));

    // No debe mostrar campo duplicado de condición/discapacidad en el Paso 2
    expect(
      screen.queryByLabelText(/Condición, discapacidad o barreras de aprendizaje/i)
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Apoyos DUA adicionales \(opcional\)/i })
    ).toHaveAttribute('aria-expanded', 'false');

    // Abrir desplegable de "Curso o materia del programa" filtrado por 5° Semestre
    const courseSelectTrigger = screen.getByRole('button', {
      name: /Seleccionar curso de 5° Semestre/i
    });
    fireEvent.click(courseSelectTrigger);

    // Lista "Software project (2/5 unid.)" y NO "Cálculo I"
    const softOption = screen.getByRole('option', { name: /Software project \(2\/5 unid\.\)/i });
    expect(softOption).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Cálculo I/i })).not.toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /\+ Escribir otro curso manualmente/i })
    ).toBeInTheDocument();

    // Seleccionar curso del catálogo
    fireEvent.click(softOption);
    expect(screen.getByText(/Vinculado al catálogo/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Software project \(2\/5 unid\.\)/i })
    ).toBeInTheDocument();
    expect(
      screen.getByDisplayValue('Gestionar un proyecto de software ágil de inicio a fin')
    ).toBeInTheDocument();

    // Guardar
    fireEvent.click(screen.getByRole('button', { name: /Registrar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave.mock.calls[0][0].formState.materias).toHaveLength(1);
    expect(onSave.mock.calls[0][0].formState.materias[0]).toMatchObject({
      courseId: 'tc-soft-5',
      asignatura: 'Software project',
      semestre: '5° Semestre',
      objetivos: 'Gestionar un proyecto de software ágil de inicio a fin'
    });
  });

  it('muestra nota informativa cuando no hay cursos en el catálogo para el semestre y permite crear curso manual', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-uni-manual-1', area: 'university' });
    const teacherCourses = [
      {
        id: 'tc-calc-1',
        area: 'university',
        nombre: 'Cálculo I',
        semestre: '1° Semestre',
        objetivos: 'Límites y derivadas'
      }
    ];

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        teacherCourses={teacherCourses}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Valeria' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Salazar' } });
    fireEvent.click(screen.getByLabelText(/Programa académico/i));
    fireEvent.click(screen.getByRole('option', { name: 'Derecho' }));
    fireEvent.click(screen.getByLabelText(/Semestre/i));
    fireEvent.click(screen.getByRole('option', { name: '4° Semestre' }));

    fireEvent.click(screen.getByRole('button', { name: /Siguiente: Cursos/i }));

    expect(
      screen.getByText(/No hay cursos en 'Cursos y Materias' para 4° Semestre/i)
    ).toBeInTheDocument();

    // Permite agregar manualmente sin bloquear
    fireEvent.change(screen.getByLabelText(/Curso o materia del programa/i), {
      target: { value: 'Derecho Constitucional' }
    });
    fireEvent.click(screen.getByRole('button', { name: /Registrar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0][0].formState.materias[0]).toMatchObject({
      asignatura: 'Derecho Constitucional'
    });
  });

  it('UniversityStudentModal filtra teacherCourses por semestre en el desplegable y envía courseId al asociar', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'uni-cat-1' });
    const teacherCourses = [
      {
        id: 'tc-soft-5',
        area: 'university',
        nombre: 'Software project',
        semestre: '5° Semestre',
        objetivos: 'Metodologías ágiles'
      },
      {
        id: 'tc-calc-1',
        area: 'university',
        nombre: 'Cálculo I',
        semestre: '1° Semestre',
        objetivos: 'Derivadas'
      }
    ];

    render(
      <UniversityStudentModal
        isOpen={true}
        onClose={vi.fn()}
        teacherCourses={teacherCourses}
        onSave={onSave}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombres/i), { target: { value: 'Diego' } });
    fireEvent.change(screen.getByLabelText(/Apellidos/i), { target: { value: 'Pardo' } });
    fireEvent.click(screen.getByLabelText(/Programa académico/i));
    fireEvent.click(screen.getByRole('option', { name: 'Ingeniería de Sistemas' }));
    fireEvent.click(screen.getByLabelText(/Semestre/i));
    fireEvent.click(screen.getByRole('option', { name: '5° Semestre' }));

    fireEvent.click(screen.getByRole('button', { name: /Siguiente: Cursos/i }));

    expect(
      screen.queryByLabelText(/Condición, discapacidad o barreras de aprendizaje/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Necesidades de apoyo o barreras/i)
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Seleccionar curso de 5° Semestre/i })
    );
    expect(
      screen.getByRole('option', { name: /Software project \(0\/5 unid\.\)/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Cálculo I/i })).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('option', { name: /Software project \(0\/5 unid\.\)/i })
    );
    fireEvent.click(screen.getByRole('button', { name: /Agendar/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave.mock.calls[0][0].universityProfile.materias[0]).toMatchObject({
      courseId: 'tc-soft-5',
      asignatura: 'Software project',
      semestre: '5° Semestre',
      objetivos: 'Metodologías ágiles'
    });
  });

  it('permite agregar y renombrar una universidad personalizada y recuerda la última universidad seleccionada', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-uni-cat-new', area: 'university' });

    const { rerender } = render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        onSave={onSave}
      />
    );

    // Agregar universidad personalizada en vivo
    fireEvent.click(screen.getByLabelText(/Universidad \/ Institución/i));
    fireEvent.click(screen.getByRole('option', { name: '+ Agregar otra universidad...' }));
    fireEvent.change(screen.getByLabelText('Nueva universidad o institución'), {
      target: { value: 'Universidad del Sinú' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(screen.getByLabelText(/Universidad \/ Institución/i)).toHaveTextContent(
      'Universidad del Sinú'
    );

    // Renombrar la entrada personalizada recién creada
    fireEvent.click(screen.getByRole('button', { name: /Renombrar/i }));
    fireEvent.change(screen.getByLabelText('Renombrar Universidad / Institución'), {
      target: { value: 'Universidad del Sinú Sede Montería' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(screen.getByLabelText(/Universidad \/ Institución/i)).toHaveTextContent(
      'Universidad del Sinú Sede Montería'
    );

    // Al abrir otro registro nuevo se recuerda la última universidad usada
    rerender(
      <AulaStudentModal
        isOpen={false}
        onClose={vi.fn()}
        initialArea="university"
        onSave={onSave}
      />
    );
    rerender(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="university"
        onSave={onSave}
      />
    );

    expect(screen.getByLabelText(/Universidad \/ Institución/i)).toHaveTextContent(
      'Universidad del Sinú Sede Montería'
    );
  });

  it('conserva valores previos de universidad/facultad/programa al editar y permite corregirlos desde la lista', async () => {
    const onSave = vi.fn().mockResolvedValue({ id: 'stu-legacy-edit', area: 'university' });
    const editingStudent = {
      id: 'stu-legacy-edit',
      area: 'university',
      full_name: 'Alex Bello',
      profile_data: {
        nombres: 'Alex',
        apellidos: 'Bello',
        universidad: 'cartagaena',
        facultad: 'ingeniera',
        programaAcademico: 'ingenieria de software',
        semestre: '6° Semestre',
        materias: [{ id: 'm1', asignatura: 'Software', objetivos: '' }]
      }
    };

    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        editingStudent={editingStudent}
        onSave={onSave}
      />
    );

    expect(screen.getByLabelText(/Universidad \/ Institución/i)).toHaveTextContent('cartagaena');
    expect(screen.getByLabelText(/Facultad universitaria/i)).toHaveTextContent('ingeniera');
    expect(screen.getByLabelText(/Programa académico/i)).toHaveTextContent(
      'ingenieria de software'
    );

    // Corregir con 1 clic desde la lista predeterminada
    fireEvent.click(screen.getByLabelText(/Universidad \/ Institución/i));
    fireEvent.click(screen.getByRole('option', { name: 'Universidad de Cartagena' }));
    fireEvent.click(screen.getByLabelText(/Facultad universitaria/i));
    fireEvent.click(screen.getByRole('option', { name: 'Facultad de Ingeniería' }));
    fireEvent.click(screen.getByLabelText(/Programa académico/i));
    fireEvent.click(screen.getByRole('option', { name: 'Ingeniería de Software' }));

    fireEvent.click(screen.getByRole('button', { name: /Siguiente: Cursos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    expect(onSave.mock.calls[0][0].formState).toMatchObject({
      universidad: 'Universidad de Cartagena',
      facultad: 'Facultad de Ingeniería',
      programaAcademico: 'Ingeniería de Software'
    });
  });

  it('mantiene la alerta de validación fuera de .student-drawer-body (fija sobre el footer) y enfoca #aula-nombres al fallar campos requeridos', () => {
    render(
      <AulaStudentModal
        isOpen={true}
        onClose={vi.fn()}
        initialArea="school"
        onSave={vi.fn()}
      />
    );

    const apellidosInput = document.getElementById('aula-apellidos');
    apellidosInput.focus();
    expect(document.activeElement).toBe(apellidosInput);

    fireEvent.click(screen.getByRole('button', { name: /Siguiente/i }));

    const alertEl = screen.getByRole('alert');
    expect(alertEl).toHaveTextContent(/Ingresa los nombres y apellidos del estudiante\./i);
    expect(alertEl).toHaveClass('aia-drawer-sticky-error');

    const drawerBody = document.querySelector('.student-drawer-body');
    expect(drawerBody).not.toBeNull();
    expect(drawerBody.contains(alertEl)).toBe(false);
    expect(alertEl.nextElementSibling).toHaveClass('student-drawer-footer');

    const nombresInput = document.getElementById('aula-nombres');
    expect(document.activeElement).toBe(nombresInput);
  });
});
