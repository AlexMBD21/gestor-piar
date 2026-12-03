import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetSession = vi.fn();
const mockRefreshSession = vi.fn();

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: (...args) => mockGetSession(...args),
      refreshSession: (...args) => mockRefreshSession(...args)
    },
    functions: {
      invoke: vi.fn()
    }
  }
}));

import {
  extractJsonObjectFromText,
  invokeVercelGeminiApi,
  resetTransportAvailabilityForTests
} from '../lib/ai/geminiTransport';

describe('geminiTransport resilience', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetTransportAvailabilityForTests();
    mockGetSession.mockReset();
    mockRefreshSession.mockReset();
    mockGetSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'valid-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600
        }
      }
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('extrae JSON incluso con bloques markdown y comas finales', () => {
    const raw = '```json\n{"resumenEjecutivo": "Resumen válido del estudiante.", "fortalezas": ["A",],}\n```';
    const parsed = extractJsonObjectFromText(raw);
    expect(parsed.resumenEjecutivo).toBe('Resumen válido del estudiante.');
    expect(parsed.fortalezas).toEqual(['A']);
  });

  it('refresca el token automáticamente ante un 401 y reintenta con éxito', async () => {
    mockRefreshSession.mockResolvedValue({
      data: { session: { access_token: 'refreshed-token' } }
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Token inválido' }), {
          status: 401,
          headers: { 'content-type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ok: true }, model: 'gemini-3.1-flash-lite' }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      );

    globalThis.fetch = fetchMock;

    const result = await invokeVercelGeminiApi('prompt de prueba', null, null, (d) => Boolean(d?.ok));

    expect(result).toEqual({ data: { ok: true }, model: 'gemini-3.1-flash-lite' });
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer refreshed-token');
  });

  it('no deshabilita /api/aula-ia-generate ante un 504 HTML transitorio y reintenta automáticamente', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('<html>504 Gateway Timeout</html>', {
          status: 504,
          headers: { 'content-type': 'text/html' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { ok: true }, model: 'gemini-3.5-flash-lite' }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      );

    globalThis.fetch = fetchMock;

    const result = await invokeVercelGeminiApi('prompt', null, null, (d) => Boolean(d?.ok));

    expect(result).toEqual({ data: { ok: true }, model: 'gemini-3.5-flash-lite' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('marca /api/aula-ia-generate como no disponible ante 404 para no reintentar en vano', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('Not Found', {
        status: 404,
        headers: { 'content-type': 'text/plain' }
      })
    );

    globalThis.fetch = fetchMock;

    const first = await invokeVercelGeminiApi('prompt', null, null, () => true);
    const second = await invokeVercelGeminiApi('prompt', null, null, () => true);

    expect(first).toBeNull();
    expect(second).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
