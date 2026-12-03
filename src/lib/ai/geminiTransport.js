import { supabase } from '../supabaseClient';
import { isCompleteGeneratedPackage } from './pedagogicalProfile';

const CANDIDATE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.6-flash'
];
// Tiempo máximo por modelo antes de pasar al siguiente (3 modelos rápidos y verificados)
const MODEL_TIMEOUT_MS = {
  'gemini-3.5-flash-lite': 35000,
  'gemini-3-flash-preview': 32000,
  'gemini-3.6-flash': 28000
};
const LOW_THINKING_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.6-flash'
]);

function buildGenerationConfig(model) {
  const config = {
    responseMimeType: 'application/json',
    temperature: 0.4
  };
  if (LOW_THINKING_MODELS.has(model)) {
    config.thinkingConfig = { thinkingLevel: 'low' };
  }
  return config;
}
const TRANSIENT_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const VERCEL_RETRY_DELAY_MS = 1000;
const DIRECT_RETRY_DELAY_MS = 450;
const HIGH_DEMAND_WAVE_BACKOFF_MS = 2200;

function isLocalDevWithDirectKey() {
  try {
    if (!import.meta.env?.DEV || import.meta.env?.MODE === 'test') return false;
    const hasKey = Boolean(import.meta.env?.VITE_GEMINI_API_KEY?.trim());
    if (!hasKey || typeof window === 'undefined') return false;
    const host = window.location?.hostname || '';
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

// Si los endpoints de servidor no existen en este entorno (404/405 o SPA HTML 200), no reintentarlos en cada clic
let vercelApiUnavailable = false;
let secureFunctionUnavailable = false;

export function resetTransportAvailabilityForTests() {
  vercelApiUnavailable = false;
  secureFunctionUnavailable = false;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractInteractionText(result) {
  if (!result || typeof result !== 'object') return '';
  if (typeof result.output_text === 'string' && result.output_text.trim()) {
    return result.output_text.trim();
  }
  if (Array.isArray(result.steps)) {
    const modelSteps = result.steps.filter((s) => s?.type === 'model_output' && Array.isArray(s.content));
    const lastStep = modelSteps[modelSteps.length - 1];
    if (lastStep) {
      const texts = lastStep.content
        .filter((part) => part?.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text);
      if (texts.length > 0) return texts.join('\n').trim();
    }
  }
  if (Array.isArray(result.outputs)) {
    const texts = result.outputs
      .filter((out) => out?.type === 'text' && typeof out.text === 'string')
      .map((out) => out.text);
    if (texts.length > 0) return texts.join('\n').trim();
  }
  return '';
}

function parseJsonWithRepair(text) {
  try {
    return JSON.parse(text);
  } catch {
    // Reparación segura de comas finales antes de } o ]
    const repaired = text.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired);
  }
}

export function extractJsonObjectFromText(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return parseJsonWithRepair(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return parseJsonWithRepair(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('JSON de respuesta incompleto.');
  }
}

function parseAttachmentDataUrl(evidenceImageBase64) {
  if (!evidenceImageBase64 || !String(evidenceImageBase64).includes('base64,')) {
    return null;
  }
  const [meta, base64Data] = String(evidenceImageBase64).split('base64,');
  const mimeMatch = meta.match(/data:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  if (!base64Data) return null;
  if (!mimeType.startsWith('image/') && mimeType !== 'application/pdf') return null;
  return { data: base64Data, mimeType };
}

async function getSupabaseAccessToken({ forceRefresh = false } = {}) {
  try {
    if (!supabase?.auth) return null;
    if (forceRefresh && typeof supabase.auth.refreshSession === 'function') {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed?.session?.access_token) {
        return refreshed.session.access_token;
      }
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData?.session;
    if (!session?.access_token) return null;

    // Si el token expira en menos de 45 segundos, refrescarlo preventivamente antes de llamar a la API
    const expiresAtMs = Number(session.expires_at || 0) * 1000;
    if (
      expiresAtMs > 0 &&
      expiresAtMs - Date.now() < 45000 &&
      typeof supabase.auth.refreshSession === 'function'
    ) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      if (refreshed?.session?.access_token) {
        return refreshed.session.access_token;
      }
    }
    return session.access_token;
  } catch {
    return null;
  }
}

/**
 * Respaldo directo hacia Gemini API usando `VITE_GEMINI_API_KEY`
 * cuando los endpoints de servidor no están disponibles.
 */
export async function invokeDirectGeminiFallback(
  promptText,
  evidenceImageBase64,
  onProgress,
  validator = isCompleteGeneratedPackage
) {
  const apiKey = import.meta.env?.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const parts = [{ text: promptText }];
  const attachment = parseAttachmentDataUrl(evidenceImageBase64);
  if (attachment) {
    parts.push({ inline_data: { mime_type: attachment.mimeType, data: attachment.data } });
  }

  const attemptSequence = [
    ...CANDIDATE_GEMINI_MODELS.map((model, idx) => ({ model, wave: 1, isFirst: idx === 0 })),
    // Segunda oleada breve sobre los 2 modelos principales si hubo pico global 503
    { model: 'gemini-3.5-flash-lite', wave: 2, isFirst: false },
    { model: 'gemini-3-flash-preview', wave: 2, isFirst: false }
  ];

  let sawTransient503 = false;
  let waitedForWave2 = false;

  for (const [stepIdx, step] of attemptSequence.entries()) {
    const { model, wave } = step;
    if (wave === 2) {
      if (!sawTransient503) break;
      if (!waitedForWave2) {
        waitedForWave2 = true;
        onProgress?.('Servidores de Gemini con alta demanda; reintentando automáticamente...');
        await sleep(HIGH_DEMAND_WAVE_BACKOFF_MS);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS[model] || 25000);
    try {
      onProgress?.(
        step.isFirst
          ? 'El Agente IA está procesando la solicitud con Gemini...'
          : wave === 2
            ? 'Reintentando con Gemini tras pico momentáneo de demanda...'
            : 'El primer modelo está saturado; reintentando con un modelo alterno de Gemini...'
      );
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: buildGenerationConfig(model)
          })
        }
      );
      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn(`[piarAiEngine] Gemini REST (${model}) respondió ${response.status}:`, errBody.slice(0, 200));
        if (response.status === 503 || response.status === 429) {
          sawTransient503 = true;
        }
        if (TRANSIENT_HTTP_STATUSES.has(response.status) && stepIdx < attemptSequence.length - 1) {
          await sleep(DIRECT_RETRY_DELAY_MS);
        }
        continue;
      }
      const payload = await response.json();
      const rawText =
        payload?.candidates?.[0]?.content?.parts
          ?.filter((p) => typeof p?.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('\n')
          .trim() || extractInteractionText(payload);
      if (!rawText) continue;
      const parsed = extractJsonObjectFromText(rawText);
      if (validator(parsed)) {
        return { data: parsed, model };
      }
      console.warn(`[piarAiEngine] Gemini (${model}) devolvió respuesta incompleta; probando siguiente modelo.`);
    } catch (err) {
      console.warn(`[piarAiEngine] Error en respaldo directo Gemini (${model}):`, err?.name === 'AbortError' ? 'tiempo agotado' : err);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Invoca la ruta serverless segura de Vercel `/api/aula-ia-generate`
 * (la clave GEMINI_API_KEY vive solo en Vercel, nunca en el navegador).
 * Incluye refresco automático de token si expiró (401) y 1 reintento breve ante picos transitorios (502/503/504/429).
 */
export async function invokeVercelGeminiApi(
  promptText,
  evidenceImageBase64,
  onProgress,
  validator = isCompleteGeneratedPackage
) {
  if (vercelApiUnavailable || isLocalDevWithDirectKey() || typeof fetch !== 'function') return null;

  const image = parseAttachmentDataUrl(evidenceImageBase64);
  const maxAttempts = 2;
  let forceRefreshToken = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      onProgress?.(
        attempt === 1
          ? 'Conectando con el Agente IA en servidor seguro...'
          : 'Gemini tardó en responder; reintentando automáticamente...'
      );

      const headers = { 'Content-Type': 'application/json' };
      const token = await getSupabaseAccessToken({ forceRefresh: forceRefreshToken });
      if (token) headers.Authorization = `Bearer ${token}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 65000);
      let response;
      try {
        response = await fetch('/api/aula-ia-generate', {
          method: 'POST',
          signal: controller.signal,
          headers,
          body: JSON.stringify({ prompt: promptText, image })
        });
      } finally {
        clearTimeout(timer);
      }

      if (response.status === 404 || response.status === 405) {
        vercelApiUnavailable = true;
        return null;
      }

      // Si el token de sesión expiró justo antes de la llamada, refrescarlo y reintentar 1 vez
      if (response.status === 401 && attempt < maxAttempts) {
        forceRefreshToken = true;
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Solo marcar como no disponible si el servidor devolvió 200 HTML (SPA fallback en Vite dev local).
        // Un 502/504 HTML de Vercel es un fallo transitorio y NO debe deshabilitar el endpoint.
        if (response.ok) {
          vercelApiUnavailable = true;
          return null;
        }
        if (TRANSIENT_HTTP_STATUSES.has(response.status) && attempt < maxAttempts) {
          await sleep(VERCEL_RETRY_DELAY_MS);
          continue;
        }
        console.warn(`[piarAiEngine] /api/aula-ia-generate respondió ${response.status} sin JSON.`);
        return null;
      }

      const payload = await response.json();
      if (!response.ok || !payload?.data || !validator(payload.data)) {
        console.warn('[piarAiEngine] /api/aula-ia-generate no devolvió resultado válido:', payload?.error || response.status);
        if (TRANSIENT_HTTP_STATUSES.has(response.status) && attempt < maxAttempts) {
          await sleep(VERCEL_RETRY_DELAY_MS);
          continue;
        }
        return null;
      }
      return payload;
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      console.warn('[piarAiEngine] /api/aula-ia-generate no disponible:', isTimeout ? 'tiempo agotado' : err);
      if (attempt < maxAttempts) {
        await sleep(VERCEL_RETRY_DELAY_MS);
        continue;
      }
      return null;
    }
  }

  return null;
}

/**
 * Invoca la Edge Function segura `aula-ia-generate` (la clave de Gemini vive solo en Supabase).
 * Devuelve `{ data, model }` o `null` si el servicio no está disponible.
 */
export async function invokeSecureGeminiFunction(
  promptText,
  evidenceImageBase64,
  validator = isCompleteGeneratedPackage
) {
  if (secureFunctionUnavailable || isLocalDevWithDirectKey()) return null;
  try {
    if (!supabase?.functions) return null;

    const image = parseAttachmentDataUrl(evidenceImageBase64);

    const { data, error } = await supabase.functions.invoke('aula-ia-generate', {
      body: { prompt: promptText, image }
    });

    if (error || !data?.data || !validator(data.data)) {
      // Deshabilitar en esta sesión si la Edge Function no está desplegada (404) o falla el preflight CORS (FunctionsFetchError)
      const status = error?.context?.status;
      if (status === 404 || error?.name === 'FunctionsFetchError') {
        secureFunctionUnavailable = true;
      }
      console.warn('[piarAiEngine] Edge Function aula-ia-generate no disponible:', error || data?.error);
      return null;
    }
    return data;
  } catch (err) {
    if (err?.name === 'FunctionsFetchError' || err?.name === 'TypeError') {
      secureFunctionUnavailable = true;
    }
    console.warn('[piarAiEngine] Error invocando aula-ia-generate:', err);
    return null;
  }
}
