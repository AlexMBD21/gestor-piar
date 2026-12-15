import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AdaptiveInfographicViewer from '../components/aula-ia/portal/AdaptiveInfographicViewer';

const mockMarkInfographicViewed = vi.fn();

vi.mock('../context/AulaIaContext', () => ({
  useAulaIa: () => ({
    markInfographicViewed: mockMarkInfographicViewed
  })
}));

vi.mock('../lib/speechHelper', () => ({
  speakTextSequence: vi.fn((_parts, opts) => {
    opts?.onStart?.();
  }),
  stopSpeaking: vi.fn()
}));

vi.mock('../lib/motionCraft', () => ({
  animateStaggerIn: vi.fn(() => () => {}),
  prefersReducedMotion: () => true,
  runViewTransition: (cb) => cb()
}));

const nativeInfographicPkg = {
  id: 'pkg-info-1',
  subject: 'Cálculo Diferencial',
  topic: 'Límites y Derivadas',
  hasNativeInfographic: true,
  infographic: {
    title: 'Mapa Visual: Límites y Derivadas',
    subtitle: 'Guía paso a paso para comprender la tasa de cambio',
    conditionBadge: 'Adaptado para Trastorno del espectro autista (TEA)',
    layoutStyle: 'structured_steps',
    keyConcept: 'La derivada mide cómo cambia una función en un punto exacto.',
    visualFlow: ['Observar la función', 'Calcular el límite', 'Interpretar la pendiente'],
    sections: [
      {
        number: 1,
        unitRef: 'Unidad 1',
        icon: 'functions',
        heading: 'Noción de límite',
        summary: 'Analiza el comportamiento de f(x) al acercarse a un valor.',
        bulletPoints: ['Evalúa por la izquierda y la derecha', 'Verifica continuidad'],
        visualCue: 'Flechas convergentes hacia el punto a'
      },
      {
        number: 2,
        unitRef: 'Unidad 2',
        icon: 'trending_up',
        heading: 'Reglas de derivación',
        summary: 'Aplica reglas directas para hallar la función derivada.',
        bulletPoints: ['Regla de la potencia', 'Regla de la cadena'],
        visualCue: 'Tabla de derivadas básicas'
      },
      {
        number: 3,
        unitRef: 'Trabajo TCC',
        icon: 'verified',
        heading: 'Aplicación práctica',
        summary: 'Usa la derivada para resolver problemas de optimización.',
        bulletPoints: ['Identifica máximos y mínimos', 'Interpreta el resultado'],
        visualCue: 'Gráfica con punto crítico marcado'
      }
    ],
    takeaway: 'Domina primero el límite y luego aplica las reglas de derivación con calma.'
  }
};

const legacyPkgWithoutInfographic = {
  id: 'pkg-legacy-1',
  subject: 'Ciencias Naturales',
  topic: 'El ciclo del agua',
  slides: [
    {
      step: 1,
      title: 'Evaporación',
      content: 'El sol calienta el agua de ríos y mares convirtiéndola en vapor.'
    },
    {
      step: 2,
      title: 'Condensación',
      content: 'El vapor sube, se enfría y forma las nubes en el cielo.'
    },
    {
      step: 3,
      title: 'Precipitación',
      content: 'Las gotas caen como lluvia y regresan a la tierra.'
    }
  ]
};

describe('AdaptiveInfographicViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders title, conditionBadge, keyConcept, numbered sections with unitRef badges, visualFlow steps, and takeaway', () => {
    const onStartQuiz = vi.fn();
    render(
      <AdaptiveInfographicViewer
        pkg={nativeInfographicPkg}
        isMirrorPreview={false}
        onStartQuiz={onStartQuiz}
      />
    );

    expect(screen.getByText('Mapa Visual: Límites y Derivadas')).toBeInTheDocument();
    expect(
      screen.getByText('Adaptado para Trastorno del espectro autista (TEA)')
    ).toBeInTheDocument();
    expect(
      screen.getByText('La derivada mide cómo cambia una función en un punto exacto.')
    ).toBeInTheDocument();

    // Visual flow steps
    expect(screen.getByText('Observar la función')).toBeInTheDocument();
    expect(screen.getByText('Calcular el límite')).toBeInTheDocument();
    expect(screen.getByText('Interpretar la pendiente')).toBeInTheDocument();

    // Numbered sections + unitRef badges
    expect(screen.getByText('Noción de límite')).toBeInTheDocument();
    expect(screen.getByText('Reglas de derivación')).toBeInTheDocument();
    expect(screen.getByText('Aplicación práctica')).toBeInTheDocument();
    expect(screen.getByText('Unidad 1')).toBeInTheDocument();
    expect(screen.getByText('Unidad 2')).toBeInTheDocument();
    expect(screen.getByText('Trabajo TCC')).toBeInTheDocument();

    // Takeaway
    expect(
      screen.getByText('Domina primero el límite y luego aplica las reglas de derivación con calma.')
    ).toBeInTheDocument();

    // Marks infographic viewed on mount in normal full mode
    expect(mockMarkInfographicViewed).toHaveBeenCalledWith('pkg-info-1');

    // Start quiz button works
    const quizBtn = screen.getByRole('button', { name: /Ir a Mi Examen/i });
    fireEvent.click(quizBtn);
    expect(onStartQuiz).toHaveBeenCalledTimes(1);
  });

  it('renders cleanly using fallback infographic when given a legacy package without native pkg.infographic', () => {
    render(<AdaptiveInfographicViewer pkg={legacyPkgWithoutInfographic} isMirrorPreview={true} />);

    expect(screen.getByRole('heading', { name: /El ciclo del agua/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Evaporación' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Condensación' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Precipitación' })).toBeInTheDocument();
    // Should NOT record telemetry in mirror preview
    expect(mockMarkInfographicViewed).not.toHaveBeenCalled();
  });

  it('renders accessible "Escuchar infografía" and "Imprimir infografía" buttons', () => {
    render(<AdaptiveInfographicViewer pkg={nativeInfographicPkg} compact={true} />);

    const listenBtn = screen.getByRole('button', { name: /Escuchar infografía/i });
    const printBtn = screen.getByRole('button', { name: /Imprimir infografía/i });

    expect(listenBtn).toBeInTheDocument();
    expect(printBtn).toBeInTheDocument();

    // Compact mode (e.g. inside quiz drawer) should NOT mark full portal infographic viewed
    expect(mockMarkInfographicViewed).not.toHaveBeenCalled();

    // Clicking listen toggles to "Detener audio"
    fireEvent.click(listenBtn);
    expect(screen.getByRole('button', { name: /Detener audio/i })).toBeInTheDocument();
  });
});
