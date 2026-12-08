import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Anexo1Form from '../components/anexos/anexo1/Anexo1Form';
import Anexo1Hogar from '../components/anexos/anexo1/Anexo1Hogar';
import Anexo2Form from '../components/anexos/anexo2/Anexo2Form';
import Anexo3Form from '../components/anexos/anexo3/Anexo3Form';
import { PLantillasPIAR } from '../lib/piarTemplates';

const mockUsePiar = vi.fn();

vi.mock('../context/PiarContext', () => ({
  usePiar: () => mockUsePiar()
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', email: 'docente@uni.edu.co' }, profile: { full_name: 'Docente Test' } })
}));

vi.mock('../components/ui/CollaborativeSection', () => ({
  default: ({ children, className }) => <div className={className}>{children}</div>
}));

vi.mock('../components/ui/SignaturePad', () => ({
  default: ({ label }) => <div data-testid={`sig-${label}`}>{label}</div>
}));

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  scrollBelowQuickNav: () => () => {}
}));

function buildUniversityPiar(overrides = {}) {
  const baseData = structuredClone(PLantillasPIAR.blanco);
  baseData.estudianteNombre = 'Laura Méndez Rojas';
  baseData.grado = '6° Semestre · Ingeniería de Software';
  baseData.anexo1.estudiante.nombres = 'Laura';
  baseData.anexo1.estudiante.apellidos = 'Méndez Rojas';
  baseData.anexo1.estudiante.tipoIdentificacion = '';
  baseData.anexo1.estudiante.numeroIdentificacion = '1065890123';
  baseData.anexo1.estudiante.edad = '21';
  baseData.anexo1.estudiante.gradoAspirado = '6° Semestre · Ingeniería de Software';
  baseData.anexo1.institucion.nombreIE = 'Universidad Nacional';
  baseData.anexo1.institucion.sede = 'Facultad de Ingeniería';
  baseData.anexo2.general.institucion = 'Universidad Nacional';
  baseData.anexo2.general.sede = 'Facultad de Ingeniería';
  baseData.anexo2.general.jornada = 'Presencial';
  baseData.anexo2.ajustesRazonables = [
    {
      id: 'ar-uni-1',
      area: 'Cálculo Diferencial',
      asignatura: 'Núcleo Básico',
      docente: 'Prof. Andrés Silva',
      trimestres: [
        {
          id: 't-uni-1',
          trimestre: '1er Corte',
          objetivos: 'Dominar límites y derivadas',
          barreras: 'Sobrecarga visual en pizarra',
          ajustes: 'Guías digitales de alto contraste',
          evaluacion: 'Parcial con tiempo adicional'
        }
      ]
    }
  ];
  baseData.anexo2.pmiRecomendaciones = [
    {
      actor: 'ESTUDIANTE (Autonomía y autorregulación)',
      acciones: 'Organizar agenda semanal de entregas',
      estrategias: 'Uso de calendario digital con recordatorios'
    },
    { actor: 'DOCENTES', acciones: '', estrategias: '' },
    { actor: 'COORDINACIÓN DE PROGRAMA', acciones: '', estrategias: '' },
    { actor: 'BIENESTAR UNIVERSITARIO', acciones: '', estrategias: '' },
    { actor: 'PARES (Sus compañeros)', acciones: '', estrategias: '' }
  ];
  baseData.anexo3.compromisosAula = 'Entrega previa de diapositivas';
  baseData.anexo3.actividadesHogar = [
    {
      id: 'act-1',
      actividad: 'Tutoría semanal de cálculo',
      descripcion: 'Sesión de refuerzo con Bienestar Universitario',
      frecuencia: 'S'
    }
  ];

  return {
    id: 'piar-uni-1',
    student_id: 'stu-uni-1',
    piar_type: 'university',
    period_label: '2026-1 · 6° Semestre',
    status: 'active',
    nombre: 'Laura Méndez Rojas',
    grado: '6° Semestre · Ingeniería de Software',
    data: baseData,
    ...overrides
  };
}

describe('Anexos 1, 2 y 3 en modo PIAR Universitario', () => {
  let updateLocalPiarData;

  beforeEach(() => {
    vi.clearAllMocks();
    updateLocalPiarData = vi.fn();
  });

  it('Anexo2Form en modo universitario muestra cabeceras universitarias, periodos por cortes y roles PMI universitarios', () => {
    const uniPiar = buildUniversityPiar();
    mockUsePiar.mockReturnValue({
      getActiveStudent: () => uniPiar,
      updateLocalPiarData
    });

    render(<Anexo2Form switchTab={vi.fn()} />);

    // Cabecera universitaria
    expect(screen.getByText(/Programa \/ Semestre/i)).toBeTruthy();
    expect(screen.getByLabelText(/Universidad \/ Institución de Educación Superior/i)).toBeTruthy();
    expect(screen.getByLabelText(/Facultad \/ Sede \/ Campus/i)).toBeTruthy();
    expect(screen.getByLabelText(/Modalidad/i)).toBeTruthy();

    // Expandir la tarjeta del curso para inspeccionar periodos y edición libre de curso
    const expandBtn = screen.getByRole('button', {
      name: /Cálculo Diferencial/i,
      expanded: false
    });
    fireEvent.click(expandBtn);

    // Opciones de periodos universitarios
    expect(screen.getByRole('option', { name: '1er Corte' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '2do Corte' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '3er Corte' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Semestre Completo' })).toBeTruthy();

    // Campo libre de curso/asignatura (sin forzar catálogo escolar)
    const courseInput = screen.getByDisplayValue('Cálculo Diferencial');
    expect(courseInput.tagName).toBe('INPUT');

    // Roles PMI universitarios y preservación de datos sembrados desde createPiarFromStudent
    expect(screen.getByText('ESTUDIANTE')).toBeTruthy();
    expect(screen.getByDisplayValue('Organizar agenda semanal de entregas')).toBeTruthy();
    expect(screen.getByText('COORDINACIÓN DE PROGRAMA')).toBeTruthy();
    expect(screen.getByText('BIENESTAR UNIVERSITARIO')).toBeTruthy();
    expect(screen.getByText('PARES (Compañeros de programa)')).toBeTruthy();
  });

  it('Anexo1Hogar en modo universitario muestra banner opcional de red de apoyo y mantiene inputs editables incluso si status === archived', () => {
    const archivedUniPiar = buildUniversityPiar({ status: 'archived' });
    mockUsePiar.mockReturnValue({
      getActiveStudent: () => archivedUniPiar,
      updateLocalPiarData
    });

    const handleChange = vi.fn();
    render(
      <Anexo1Hogar
        hogar={archivedUniPiar.data.anexo1.hogar}
        handleChange={handleChange}
      />
    );

    // Banner/subtítulo opcional para estudiante adulto
    expect(
      screen.getByText(/Red de apoyo \/ Contacto de emergencia \(opcional para estudiante adulto\)/i)
    ).toBeTruthy();

    // Desplegar la sección colapsable
    const toggleBtn = screen.getByRole('button', { expanded: false });
    fireEvent.click(toggleBtn);

    // Verificar que los inputs están habilitados y editables aunque el PIAR esté archivado
    const madreInput = screen.getByLabelText(/Nombre de la Madre/i);
    expect(madreInput.disabled).toBe(false);
    fireEvent.change(madreInput, { target: { value: 'María Rojas' } });
    expect(handleChange).toHaveBeenCalledWith('hogar', 'nombreMadre', 'María Rojas');
  });

  it('Anexo1Form en modo universitario usa CC por defecto, etiqueta Programa y Semestre y etiquetas de educación superior', () => {
    const uniPiar = buildUniversityPiar();
    mockUsePiar.mockReturnValue({
      getActiveStudent: () => uniPiar,
      updateLocalPiarData
    });

    render(<Anexo1Form switchTab={vi.fn()} />);

    // Default CC en tipo de identificación cuando está vacío
    expect(screen.getByText(/CC \(Cédula de Ciudadanía\)/i)).toBeTruthy();

    // Etiqueta Programa y Semestre escribiendo en gradoAspirado
    const programaInput = screen.getByLabelText(/^Programa y Semestre$/i);
    fireEvent.change(programaInput, { target: { value: '7° Semestre · Ingeniería de Software' } });
    expect(updateLocalPiarData).toHaveBeenCalled();
    const lastUpdatedData = updateLocalPiarData.mock.calls.at(-1)[1];
    expect(lastUpdatedData.anexo1.estudiante.gradoAspirado).toBe('7° Semestre · Ingeniería de Software');

    // Etiquetas universitarias en Entorno Educativo
    expect(screen.getByLabelText(/Universidad \/ Institución de Educación Superior/i)).toBeTruthy();
    expect(screen.getByLabelText(/Facultad \/ Sede \/ Campus/i)).toBeTruthy();
  });

  it('Anexo3Form en modo universitario adapta subtítulos y conserva el enlace con compromisosAula y actividadesHogar incluso si status === archived', () => {
    const archivedUniPiar = buildUniversityPiar({ status: 'archived' });
    mockUsePiar.mockReturnValue({
      getActiveStudent: () => archivedUniPiar,
      updateLocalPiarData
    });

    render(<Anexo3Form switchTab={vi.fn()} />);

    // Subtítulos universitarios
    expect(
      screen.getAllByText(/Compromisos Estudiante, Docentes y Bienestar Universitario/i).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: /Plan de trabajo autónomo y apoyos/i })
    ).toBeTruthy();

    // Preserva compromisosAula editable incluso en estado archived
    const compromisosTextarea = screen.getByLabelText(/Compromisos específicos/i);
    expect(compromisosTextarea.disabled).toBe(false);
    expect(compromisosTextarea.value).toBe('Entrega previa de diapositivas');

    fireEvent.change(compromisosTextarea, {
      target: { value: 'Grabación de clases y tutoría semanal' }
    });
    expect(updateLocalPiarData).toHaveBeenCalled();
    const updatedAfterCompromiso = updateLocalPiarData.mock.calls.at(-1)[1];
    expect(updatedAfterCompromiso.anexo3.compromisosAula).toBe(
      'Grabación de clases y tutoría semanal'
    );

    // Preserva actividadesHogar editable
    const actividadInput = screen.getByDisplayValue('Tutoría semanal de cálculo');
    expect(actividadInput.disabled).toBe(false);
    fireEvent.change(actividadInput, {
      target: { value: 'Sesión quincenal con Bienestar' }
    });
    const updatedAfterActividad = updateLocalPiarData.mock.calls.at(-1)[1];
    expect(updatedAfterActividad.anexo3.actividadesHogar[0].actividad).toBe(
      'Sesión quincenal con Bienestar'
    );
  });

  it('mantiene etiquetas escolares intactas cuando piar_type === school', () => {
    const schoolData = structuredClone(PLantillasPIAR.blanco);
    schoolData.anexo2.ajustesRazonables = [
      {
        id: 'ar-sch-1',
        area: 'Matemáticas',
        asignatura: 'Álgebra',
        docente: 'Prof. Juan',
        trimestres: [
          {
            id: 't-sch-1',
            trimestre: 'Primer Cuatrimestre',
            objetivos: '',
            barreras: '',
            ajustes: '',
            evaluacion: ''
          }
        ]
      }
    ];
    const schoolPiar = {
      id: 'piar-sch-1',
      piar_type: 'school',
      status: 'active',
      nombre: 'Mateo Gómez',
      grado: 'Grado 10°',
      data: schoolData
    };
    mockUsePiar.mockReturnValue({
      getActiveStudent: () => schoolPiar,
      updateLocalPiarData
    });

    const { unmount } = render(<Anexo2Form switchTab={vi.fn()} />);
    expect(screen.getByLabelText(/Institución Educativa/i)).toBeTruthy();
    const expandBtn = screen.getByRole('button', { name: /Matemáticas/i, expanded: false });
    fireEvent.click(expandBtn);
    expect(screen.getByRole('option', { name: '1er Trimestre' })).toBeTruthy();
    expect(screen.getByText('FAMILIA, CUIDADORES O CON QUIENES VIVE')).toBeTruthy();
    unmount();

    render(<Anexo3Form switchTab={vi.fn()} />);
    expect(screen.getByText(/Compromisos de Familia y Colegio/i)).toBeTruthy();
  });
});
