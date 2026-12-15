import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CourseStudyDocPanel from '../components/aula-ia/studio/CourseStudyDocPanel';

vi.mock('../lib/motionCraft', () => ({
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb()
}));

const sampleArea = {
  area: 'Cálculo Diferencial',
  displayArea: 'Cálculo Diferencial',
  asignatura: 'Cálculo Diferencial'
};

describe('CourseStudyDocPanel (University Cortes & Progressive Unlocking)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders Corte 1 (Unidad 1, Unidad 2), Corte 2 (Unidad 3, Unidad 4), and Trabajo TCC in university mode', () => {
    render(
      <CourseStudyDocPanel
        activeArea={sampleArea}
        courseMaterialsBucket={null}
        isUniversity={true}
        onSaveCourseDoc={vi.fn()}
        onRemoveCourseDoc={vi.fn()}
        onToggleUnitUnlock={vi.fn()}
        onToggleCorteUnlock={vi.fn()}
      />
    );

    expect(screen.getAllByText('Corte 1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Corte 2')).toBeInTheDocument();
    expect(screen.getAllByText('Trabajo TCC').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByRole('tab', { name: /Unidad 1/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 2/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 3/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Unidad 4/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Trabajo TCC/i })).toBeInTheDocument();

    expect(screen.getByText(/0\/5 materiales cargados/i)).toBeInTheDocument();
    expect(
      screen.getByText(/1 unidad habilitada para lectura y evaluación IA/i)
    ).toBeInTheDocument();
  });

  it('switches to Unidad 3 and calls onSaveCourseDoc(doc, "u3") when pasting study notes', () => {
    const onSaveCourseDoc = vi.fn();
    render(
      <CourseStudyDocPanel
        activeArea={sampleArea}
        courseMaterialsBucket={null}
        isUniversity={true}
        onSaveCourseDoc={onSaveCourseDoc}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Unidad 3/i }));
    fireEvent.click(screen.getByRole('button', { name: /Pegar texto/i }));

    const titleInput = screen.getByPlaceholderText(/Título del material/i);
    const notesArea = screen.getByPlaceholderText(/Pega aquí el contenido/i);

    fireEvent.change(titleInput, { target: { value: 'Guía Unidad 3 - Derivadas' } });
    fireEvent.change(notesArea, {
      target: {
        value:
          'Reglas de derivación, regla de la cadena y aplicaciones a problemas de optimización.'
      }
    });

    fireEvent.click(screen.getByRole('button', { name: /Adjuntar y verificar/i }));

    expect(onSaveCourseDoc).toHaveBeenCalledTimes(1);
    const [savedDoc, savedSlotId] = onSaveCourseDoc.mock.calls[0];
    expect(savedSlotId).toBe('u3');
    expect(savedDoc.fileName).toBe('Guía Unidad 3 - Derivadas');
    expect(savedDoc.textContent).toContain('Reglas de derivación');
  });

  it('calls onToggleUnitUnlock("u3", true) when clicking the unlock toggle on locked Unidad 3, and onToggleCorteUnlock for Corte 2', () => {
    const onToggleUnitUnlock = vi.fn();
    const onToggleCorteUnlock = vi.fn();
    render(
      <CourseStudyDocPanel
        activeArea={sampleArea}
        courseMaterialsBucket={null}
        isUniversity={true}
        onToggleUnitUnlock={onToggleUnitUnlock}
        onToggleCorteUnlock={onToggleCorteUnlock}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Unidad 3/i }));

    const unlockUnitBtn = screen.getByRole('button', {
      name: /Desbloquear unidad para el estudiante/i
    });
    fireEvent.click(unlockUnitBtn);
    expect(onToggleUnitUnlock).toHaveBeenCalledWith('u3', true);

    const unlockCorte2Btn = screen.getByRole('button', {
      name: /Desbloquear Corte 2/i
    });
    fireEvent.click(unlockCorte2Btn);
    expect(onToggleCorteUnlock).toHaveBeenCalledWith('corte2', true);
  });

  it('displays loaded counter (2/5 materiales cargados), mismatch notice when perteneceAlCurso is false, and locked-with-material hint', () => {
    const bucket = {
      slots: {
        u1: {
          fileName: 'Recetas_Cocina.pdf',
          sourceType: 'file_pdf',
          sizeBytes: 20480,
          analysis: {
            perteneceAlCurso: false,
            porcentajeCoherencia: 12,
            temaDetectadoEnDocumento: 'Gastronomía',
            justificacionPertinencia: 'El documento trata sobre cocina y no sobre Cálculo.'
          }
        },
        u2: {
          fileName: 'Limites_Continuidad.txt',
          sourceType: 'file_text',
          sizeBytes: 4096,
          textContent: 'Definición formal de límites y continuidad en funciones reales.',
          analysis: {
            perteneceAlCurso: true,
            porcentajeCoherencia: 95,
            temaDetectadoEnDocumento: 'Límites y continuidad',
            planTratamientoDua: 'Usar gráficas paso a paso.'
          }
        },
        u3: null,
        u4: null,
        tcc: null
      },
      unlockedSlots: {
        u1: true,
        u2: false,
        u3: false,
        u4: false,
        tcc: false
      }
    };

    render(
      <CourseStudyDocPanel
        activeArea={sampleArea}
        courseMaterialsBucket={bucket}
        isUniversity={true}
        onSaveCourseDoc={vi.fn()}
        onRemoveCourseDoc={vi.fn()}
        onToggleUnitUnlock={vi.fn()}
        onToggleCorteUnlock={vi.fn()}
      />
    );

    expect(screen.getByText(/2\/5 materiales cargados/i)).toBeInTheDocument();
    expect(screen.getByText(/No corresponde al curso/i)).toBeInTheDocument();
    expect(screen.getByText(/excluidas de la evaluación/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Hay 1 unidad con material guardado pero bloqueada/i)
    ).toBeInTheDocument();
  });

  it('disables upload/paste actions and shows waiting hint when another slot is currently analyzing', () => {
    render(
      <CourseStudyDocPanel
        activeArea={sampleArea}
        courseMaterialsBucket={null}
        isUniversity={true}
        analyzingSlotId="u1"
        onSaveCourseDoc={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Unidad 2/i }));

    expect(
      screen.getByText(/Esperando a que termine la verificación de otra unidad/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Subir documento/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Pegar texto/i })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /Adjuntar y verificar/i, hidden: true })
    ).toBeDisabled();
  });

  it('keeps single-document layout without cortes strip when isUniversity is false', () => {
    render(
      <CourseStudyDocPanel
        activeArea={{ area: 'Matemáticas', displayArea: 'Matemáticas' }}
        activeCourseDoc={null}
        isUniversity={false}
        onSaveCourseDoc={vi.fn()}
      />
    );

    expect(screen.queryByText('Corte 1')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Unidad 1/i })).not.toBeInTheDocument();
    expect(screen.getByText(/Material de estudio · Matemáticas/i)).toBeInTheDocument();
  });
});
