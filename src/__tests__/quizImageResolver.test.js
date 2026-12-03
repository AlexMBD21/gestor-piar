import { afterEach, describe, expect, it, vi } from 'vitest';

const mockVercelApi = vi.fn();
vi.mock('../lib/ai/geminiTransport', () => ({
  invokeVercelGeminiApi: (...args) => mockVercelApi(...args),
  invokeSecureGeminiFunction: vi.fn().mockResolvedValue(null),
  invokeDirectGeminiFallback: vi.fn().mockResolvedValue(null)
}));

import {
  buildQuestionImageQueries,
  enrichQuizQuestionsWithImages,
  isAcceptableEducationalImageUrl
} from '../lib/quizImageResolver';

describe('quizImageResolver', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('filtra URLs no educativas o logos de Wikimedia y acepta diagramas válidos', () => {
    expect(
      isAcceptableEducationalImageUrl(
        'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Heart_diagram.png/640px-Heart_diagram.png',
        640,
        480
      )
    ).toBe(true);

    expect(
      isAcceptableEducationalImageUrl(
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Circulatory_System_es.svg/960px-Circulatory_System_es.svg.png?utm_source=es.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
        640,
        900
      )
    ).toBe(true);

    expect(
      isAcceptableEducationalImageUrl(
        'https://upload.wikimedia.org/wikipedia/commons/Commons-logo.svg',
        400,
        400
      )
    ).toBe(false);

    expect(isAcceptableEducationalImageUrl('https://example.com/foto.jpg', 640, 480)).toBe(false);
    expect(
      isAcceptableEducationalImageUrl(
        'https://upload.wikimedia.org/wikipedia/commons/tiny.png',
        40,
        40
      )
    ).toBe(false);
  });

  it('construye consultas priorizando imageQuery y skillTag del enunciado', () => {
    const queries = buildQuestionImageQueries(
      {
        imageQuery: 'corazón sistema circulatorio diagrama',
        skillTag: 'Sistema Circulatorio',
        question: '¿Cuál es la función principal del corazón en el sistema circulatorio?'
      },
      'Ciencias Naturales',
      'Sistemas del cuerpo humano'
    );

    expect(queries[0]).toBe('corazón sistema circulatorio diagrama');
    expect(queries.some((q) => q.includes('Sistema Circulatorio'))).toBe(true);
  });

  it('asigna imágenes distintas a cada pregunta sin repetir la misma URL', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          query: {
            pages: {
              1: {
                index: 1,
                title: 'Corazón humano',
                thumbnail: {
                  source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/1/11/Corazon.png/640px-Corazon.png',
                  width: 640,
                  height: 480
                }
              },
              2: {
                index: 2,
                title: 'Sistema circulatorio',
                thumbnail: {
                  source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Circulatorio.png/640px-Circulatorio.png',
                  width: 640,
                  height: 480
                }
              }
            }
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    );

    const enriched = await enrichQuizQuestionsWithImages(
      [
        { id: 'q1', imageQuery: 'corazón humano', question: '¿Qué hace el corazón?' },
        { id: 'q2', imageQuery: 'corazón humano', question: '¿Cómo circula la sangre?' }
      ],
      { subject: 'Ciencias Naturales', topic: 'Cuerpo humano' }
    );

    expect(enriched[0].imageUrl).toContain('Corazon.png');
    expect(enriched[1].imageUrl).toContain('Circulatorio.png');
    expect(enriched[0].imageUrl).not.toBe(enriched[1].imageUrl);
  });

  it('rechaza imágenes irrelevantes con IA y re-busca en 2ª ronda hasta aprobar una imagen pertinente', async () => {
    mockVercelApi.mockReset();

    globalThis.fetch = vi.fn().mockImplementation((url) => {
      const urlStr = String(url);
      if (urlStr.includes('mapa+mental') || urlStr.includes('mapa%20mental')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              query: {
                pages: {
                  10: {
                    index: 1,
                    title: 'Mapa mental',
                    extract: 'Diagrama usado para representar palabras e ideas ligadas a un concepto.',
                    thumbnail: {
                      source:
                        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/MindMap.png/640px-MindMap.png?utm_source=es.wikipedia.org',
                      width: 640,
                      height: 420
                    }
                  }
                }
              }
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            query: {
              pages: {
                1: {
                  index: 1,
                  title: 'La Llorona',
                  extract: 'Leyenda folclórica latinoamericana.',
                  thumbnail: {
                    source:
                      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Llorona.jpg/640px-Llorona.jpg?utm_source=es.wikipedia.org',
                    width: 400,
                    height: 600
                  }
                }
              }
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );
    });

    // Ronda 1: la IA rechaza "La Llorona" y sugiere buscar "mapa mental"
    mockVercelApi.mockResolvedValueOnce({
      data: {
        decisions: [
          {
            qIdx: 0,
            approved: false,
            selectedIndex: -1,
            caption: '',
            refinedQuery: 'mapa mental'
          }
        ]
      },
      model: 'gemini-3.5-flash-lite'
    });

    // Ronda 2: la IA aprueba "Mapa mental"
    mockVercelApi.mockResolvedValueOnce({
      data: {
        decisions: [
          {
            qIdx: 0,
            approved: true,
            selectedIndex: 0,
            caption: 'Esquema de ideas clave',
            refinedQuery: ''
          }
        ]
      },
      model: 'gemini-3.5-flash-lite'
    });

    const enriched = await enrichQuizQuestionsWithImages(
      [
        {
          id: 'q1',
          skillTag: 'Planificación visual',
          question: '¿Cuál es el primer paso recomendado antes de empezar a escribir un texto largo?'
        }
      ],
      { subject: 'Español y Literatura', topic: 'Producción textual', verifyWithAi: true }
    );

    expect(mockVercelApi).toHaveBeenCalledTimes(2);
    expect(enriched[0].imageUrl).toContain('MindMap.png');
    expect(enriched[0].imageAlt).toBe('Esquema de ideas clave');
    expect(enriched[0].imageVerifiedByAi).toBe(true);
  });
});
