import { describe, it, expect } from 'vitest';
import {
  GAME_TYPES,
  normalizeCrosswordChar,
  buildCrosswordLayout,
  normalizeGames,
  deriveGamesFromPackage,
  getPackageGames
} from '../lib/aulaGames';

describe('aulaGames - Crucigrama (crossword)', () => {
  it('replaces classify with crossword in GAME_TYPES', () => {
    expect(GAME_TYPES.crossword).toBeDefined();
    expect(GAME_TYPES.crossword.label).toBe('Crucigrama');
    expect(GAME_TYPES.classify).toBeUndefined();
  });

  it('normalizes Spanish characters removing accents while preserving Ñ', () => {
    expect(normalizeCrosswordChar('fotosíntesis')).toBe('FOTOSINTESIS');
    expect(normalizeCrosswordChar('niñez')).toBe('NIÑEZ');
    expect(normalizeCrosswordChar('célula!')).toBe('CELULA');
  });

  it('builds a valid intersecting crossword grid without letter conflicts', () => {
    const layout = buildCrosswordLayout([
      { answer: 'Célula', clue: 'Unidad básica de los seres vivos' },
      { answer: 'Núcleo', clue: 'Centro de control con el ADN' },
      { answer: 'Planta', clue: 'Organismo que realiza fotosíntesis' },
      { answer: 'Agua', clue: 'Líquido esencial para la vida' }
    ]);

    expect(layout).not.toBeNull();
    expect(layout.words.length).toBe(4);
    expect(layout.rows).toBeGreaterThan(0);
    expect(layout.cols).toBeGreaterThan(0);

    // Verify no cell conflict between intersecting words
    const cellMap = new Map();
    for (const w of layout.words) {
      const dr = w.dir === 'down' ? 1 : 0;
      const dc = w.dir === 'across' ? 1 : 0;
      for (let i = 0; i < w.answer.length; i += 1) {
        const key = `${w.row + dr * i},${w.col + dc * i}`;
        const existing = cellMap.get(key);
        if (existing) {
          expect(existing).toBe(w.answer[i]);
        } else {
          cellMap.set(key, w.answer[i]);
        }
      }
    }

    // At least one across and one down word should exist
    expect(layout.words.some((w) => w.dir === 'across')).toBe(true);
    expect(layout.words.some((w) => w.dir === 'down')).toBe(true);
  });

  it('normalizes AI-generated crossword games and ignores legacy classify games', () => {
    const games = normalizeGames([
      {
        type: 'crossword',
        title: 'Crucigrama Científico',
        instructions: 'Completa las palabras clave.',
        entries: [
          { answer: 'Célula', clue: 'Unidad básica de vida' },
          { answer: 'Núcleo', clue: 'Controla las funciones celulares' },
          { answer: 'Energía', clue: 'Capacidad para realizar trabajo' }
        ]
      },
      {
        type: 'classify',
        title: 'Legacy Classify',
        categories: ['A', 'B'],
        items: [
          { text: '1', category: 'A' },
          { text: '2', category: 'B' },
          { text: '3', category: 'A' },
          { text: '4', category: 'B' }
        ]
      }
    ]);

    expect(games).toHaveLength(1);
    expect(games[0].type).toBe('crossword');
    expect(games[0].layout.words).toHaveLength(3);
  });

  it('derives crossword for packages and upgrades legacy packages that only had classify', () => {
    const mockPkg = {
      slides: [
        { badge: 'Célula', title: 'La célula', keyTakeaway: 'La célula es la unidad fundamental de vida.' },
        { badge: 'Núcleo', title: 'El núcleo', keyTakeaway: 'El núcleo protege el material genético.' },
        { badge: 'Membrana', title: 'Membrana', keyTakeaway: 'La membrana regula lo que entra y sale.' },
        { badge: 'Energía', title: 'Energía', keyTakeaway: 'Las mitocondrias producen energía celular.' }
      ],
      videoGuide: {
        scenes: [
          { scaffoldingStep: 'Observa el diagrama' },
          { scaffoldingStep: 'Identifica el núcleo' },
          { scaffoldingStep: 'Reconoce la membrana' }
        ]
      },
      quizQuestions: [],
      games: [
        {
          type: 'memory',
          title: 'Memoria',
          pairs: [
            { term: 'Célula', match: 'Unidad de vida' },
            { term: 'Núcleo', match: 'Control celular' },
            { term: 'Membrana', match: 'Capa protectora' }
          ]
        },
        {
          type: 'order',
          title: 'Orden',
          steps: ['Paso 1', 'Paso 2', 'Paso 3']
        },
        {
          type: 'classify',
          title: 'Viejo clasificar',
          categories: ['A', 'B'],
          items: [
            { text: '1', category: 'A' },
            { text: '2', category: 'B' },
            { text: '3', category: 'A' },
            { text: '4', category: 'B' }
          ]
        },
        {
          type: 'fill',
          title: 'Completar',
          sentences: [
            { text: 'La ___ es la unidad básica.', answer: 'célula', options: ['célula', 'piedra'] },
            { text: 'El ___ dirige la célula.', answer: 'núcleo', options: ['núcleo', 'agua'] }
          ]
        }
      ]
    };

    const derived = deriveGamesFromPackage(mockPkg);
    expect(derived.some((g) => g.type === 'crossword')).toBe(true);
    expect(derived.some((g) => g.type === 'classify')).toBe(false);

    const upgraded = getPackageGames(mockPkg);
    expect(upgraded.map((g) => g.type)).toEqual(['memory', 'order', 'crossword', 'fill']);
  });
});
