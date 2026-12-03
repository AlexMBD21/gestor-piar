// Vercel Serverless Function: /api/aula-ia-generate
// Proxy seguro hacia Gemini Interactions API para el Aula Adaptativa IA.
// La clave GEMINI_API_KEY vive SOLO en las variables de entorno del servidor en Vercel.
import { createClient } from '@supabase/supabase-js';

const ALLOWED_ROLES = new Set(['teacher', 'superadmin']);
const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.6-flash'
];
const MODEL_TIMEOUT_MS = {
  'gemini-3.5-flash-lite': 24000,
  'gemini-3-flash-preview': 22000,
  'gemini-3.6-flash': 20000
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
// Presupuesto total por debajo de maxDuration (60s) para responder siempre en JSON sin 504 HTML de Vercel
const TOTAL_BUDGET_MS = 54000;
const MIN_REMAINING_FOR_MODEL_MS = 4000;
const TRANSIENT_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_PROMPT_CHARS = 60000;
const MAX_IMAGE_BASE64_CHARS = 8_000_000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAllowedAttachmentMime(mimeType) {
  return typeof mimeType === 'string' && (mimeType.startsWith('image/') || mimeType === 'application/pdf');
}

function extractGenerateContentText(result) {
  if (!result || typeof result !== 'object') return '';
  const parts = result.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const texts = parts
      .filter((p) => typeof p?.text === 'string' && !p.thought)
      .map((p) => p.text);
    if (texts.length > 0) return texts.join('\n').trim();
  }
  return '';
}

function parseJsonWithRepair(text) {
  try {
    return JSON.parse(text);
  } catch {
    return JSON.parse(text.replace(/,\s*([}\]])/g, '$1'));
  }
}

function parseJsonObject(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return parseJsonWithRepair(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first !== -1 && last > first) {
      return parseJsonWithRepair(cleaned.slice(first, last + 1));
    }
    throw new Error('JSON de respuesta incompleto.');
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (!geminiKey) {
    return res
      .status(503)
      .json({ error: 'GEMINI_API_KEY no está configurada en Vercel.' });
  }

  // 1. Verificar sesión docente en Supabase (si hay credenciales de Supabase disponibles)
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (supabaseUrl && supabaseAnonKey) {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (!authHeader || !String(authHeader).startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Sesión docente requerida.' });
    }
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: String(authHeader) } }
    });
    const {
      data: { user },
      error: userError
    } = await callerClient.auth.getUser();
    if (userError || !user) {
      return res.status(401).json({ error: 'Token de sesión inválido.' });
    }

    const { data: profile } = await callerClient
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (!ALLOWED_ROLES.has(profile?.role)) {
      return res.status(403).json({ error: 'Solo docentes pueden generar materiales con IA.' });
    }
  }

  // 2. Validar entrada
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const { prompt, image } = body;

  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'El prompt es obligatorio.' });
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    return res.status(413).json({ error: 'El prompt excede el tamaño permitido.' });
  }

  const startedAt = Date.now();
  const parts = [{ text: prompt }];
  if (image && typeof image.data === 'string' && typeof image.mimeType === 'string') {
    if (image.data.length > MAX_IMAGE_BASE64_CHARS || !isAllowedAttachmentMime(image.mimeType)) {
      return res.status(400).json({ error: 'Archivo adjunto de evidencia no válido (solo imagen o PDF).' });
    }
    parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
  }

  // 3. Llamar a Gemini generateContent API desde el servidor con rotación automática y 2ª oleada ante picos 503
  const attemptPlan = [
    ...CANDIDATE_MODELS.map((model) => ({ model, wave: 1 })),
    { model: 'gemini-3.5-flash-lite', wave: 2 },
    { model: 'gemini-3-flash-preview', wave: 2 }
  ];
  let sawHighDemand = false;
  let waitedForWave2 = false;
  let lastError = 'Sin respuesta del modelo.';
  for (const [stepIdx, { model, wave }] of attemptPlan.entries()) {
    if (wave === 2) {
      if (!sawHighDemand) break;
      if (!waitedForWave2) {
        waitedForWave2 = true;
        await sleep(1800);
      }
    }

    const remainingBudget = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remainingBudget < MIN_REMAINING_FOR_MODEL_MS) {
      lastError = `${lastError} (presupuesto de tiempo agotado antes de ${model})`;
      break;
    }

    const timeoutMs = Math.min(MODEL_TIMEOUT_MS[model] || 20000, remainingBudget);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: buildGenerationConfig(model)
          })
        }
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        lastError = `${model} (${response.status}): ${errText.slice(0, 180)}`;
        if (response.status === 503 || response.status === 429) {
          sawHighDemand = true;
        }
        if (TRANSIENT_STATUSES.has(response.status) && stepIdx < attemptPlan.length - 1) {
          await sleep(350);
        }
        continue;
      }

      const payload = await response.json();
      const finishReason = payload?.candidates?.[0]?.finishReason;
      const rawText = extractGenerateContentText(payload);
      if (!rawText) {
        lastError = `${model} devolvió respuesta vacía (${finishReason || 'sin detalle'}).`;
        continue;
      }

      const parsed = parseJsonObject(rawText);
      return res.status(200).json({ data: parsed, model });
    } catch (err) {
      lastError = err?.name === 'AbortError' ? `${model}: tiempo agotado` : String(err?.message || err);
    } finally {
      clearTimeout(timer);
    }
  }

  return res.status(502).json({ error: `Gemini no devolvió un resultado válido: ${lastError}` });
}

