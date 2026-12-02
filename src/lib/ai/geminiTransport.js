import { supabase } from '../supabaseClient';
import { isCompleteGeneratedPackage } from './pedagogicalProfile';

const CANDIDATE_GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
// Tiempo máximo por modelo antes de pasar al siguiente (evita esperas infinitas en el aula)
const MODEL_TIMEOUT_MS = {
  'gemini-3.1-flash-lite': 30000,
  'gemini-3.5-flash-lite': 25000,
  'gemini-3.8-flash': 25000
};
// Si los endpoints de servidor no están disponibles en este entorno, no reintentarlos en cada clic
let vercelApiUnavailable = false;
let secureFunctionUnavailable = false;

/**
 * Sanea las preguntas del examen generadas por la IA: descarta las que no tengan
 * enunciado, al menos 2 opciones o un índice correcto válido.
 */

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

export function extractJsonObjectFromText(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('JSON de respuesta incompleto.');
  }
}

/**
 * Respaldo directo hacia Gemini Interactions API usando `VITE_GEMINI_API_KEY`
 * cuando la Edge Function segura de Supabase no ha sido desplegada aún.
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
  if (evidenceImageBase64 && evidenceImageBase64.includes('base64,')) {
    const [meta, base64Data] = evidenceImageBase64.split('base64,');
    const mimeMatch = meta.match(/data:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    if (base64Data && (mimeType.startsWith('image/') || mimeType === 'application/pdf')) {
      parts.push({ inline_data: { mime_type: mimeType, data: base64Data } });
    }
  }

  for (const [modelIdx, model] of CANDIDATE_GEMINI_MODELS.entries()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS[model] || 25000);
    try {
      onProgress?.(
        modelIdx === 0
          ? 'El Agente IA está procesando la solicitud con Gemini...'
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
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.4
            }
          })
        }
      );
      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn(`[piarAiEngine] Gemini REST (${model}) respondió ${response.status}:`, errBody.slice(0, 200));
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
 */
export async function invokeVercelGeminiApi(
  promptText,
  evidenceImageBase64,
  onProgress,
  validator = isCompleteGeneratedPackage
) {
  if (vercelApiUnavailable || typeof fetch !== 'function') return null;
  try {
    onProgress?.('Conectando con el Agente IA en servidor seguro (Vercel)...');
    let image = null;
    if (evidenceImageBase64 && evidenceImageBase64.includes('base64,')) {
      const [meta, base64Data] = evidenceImageBase64.split('base64,');
      const mimeMatch = meta.match(/data:(.*?);/);
      image = { data: base64Data, mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg' };
    }

    const headers = { 'Content-Type': 'application/json' };
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // Continuar sin token si no hay sesión Supabase activa
    }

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

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      vercelApiUnavailable = true;
      return null;
    }

    const payload = await response.json();
    if (!response.ok || !payload?.data || !validator(payload.data)) {
      console.warn('[piarAiEngine] /api/aula-ia-generate no devolvió resultado válido:', payload?.error || response.status);
      return null;
    }
    return payload;
  } catch (err) {
    console.warn('[piarAiEngine] /api/aula-ia-generate no disponible:', err?.name === 'AbortError' ? 'tiempo agotado' : err);
    return null;
  }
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
  if (secureFunctionUnavailable) return null;
  try {
    if (!supabase?.functions) return null;

    let image = null;
    if (evidenceImageBase64 && evidenceImageBase64.includes('base64,')) {
      const [meta, base64Data] = evidenceImageBase64.split('base64,');
      const mimeMatch = meta.match(/data:(.*?);/);
      image = { data: base64Data, mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg' };
    }

    const { data, error } = await supabase.functions.invoke('aula-ia-generate', {
      body: { prompt: promptText, image }
    });

    if (error || !data?.data || !validator(data.data)) {
      // No desplegada (404) o sin permisos: no reintentar en cada generación
      const status = error?.context?.status;
      if (status === 404 || status === 401 || status === 403 || status === 503) {
        secureFunctionUnavailable = true;
      }
      console.warn('[piarAiEngine] Edge Function aula-ia-generate no disponible:', error || data?.error);
      return null;
    }
    return data;
  } catch (err) {
    secureFunctionUnavailable = true;
    console.warn('[piarAiEngine] Error invocando aula-ia-generate:', err);
    return null;
  }
}
