// Servicio de Gestión y Autenticación de Cuentas Estudiantiles (Documento + PIN)
import localforage from 'localforage';
import { supabase } from './supabaseClient';

export const LOCAL_CREDS_KEY = 'piar_student_creds_local_v1';
export const STUDENT_ACCESS_REVOKED_EVENT = 'piar-student-access-revoked';
const STORAGE_PACKAGES_KEY = 'piar_aula_ia_packages_v3';
const STORAGE_ACTIVITY_KEY = 'piar_aula_ia_activity_v3';

export const DUPLICATE_DOC_ERROR_MESSAGE =
  'Este número de documento ya tiene acceso activo en otro estudiante (posiblemente en otra área). Desactiva o cambia el documento anterior antes de asignarlo aquí.';

export function getStudentAccessChannelName(studentId) {
  return `student-access:${studentId}`;
}

/**
 * Envía una señal Broadcast por Supabase Realtime para que cualquier sesión abierta
 * del estudiante revalide o cierre su acceso al instante.
 */
function broadcastStudentAccessUpdate(studentId, payload) {
  if (!studentId) return;
  try {
    const channel = supabase.channel(getStudentAccessChannelName(studentId));
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      supabase.removeChannel(channel);
    };

    const timeoutId = setTimeout(cleanup, 4000);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        channel
          .send({
            type: 'broadcast',
            event: 'access_updated',
            payload
          })
          .finally(() => {
            clearTimeout(timeoutId);
            setTimeout(cleanup, 300);
          });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timeoutId);
        cleanup();
      }
    });
  } catch {
    // Fallback automático por polling en StudentAulaPage
  }
}

export function normalizeStudentDoc(raw = '') {
  return String(raw || '').replace(/\s+/g, '').trim();
}

export function normalizePin(raw = '') {
  return String(raw || '').replace(/\D+/g, '').slice(0, 6);
}

export function generateRandomPin(length = 4) {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(Math.floor(min + Math.random() * (max - min + 1)));
}

function readLocalCredentialsMap() {
  try {
    const raw = window.localStorage.getItem(LOCAL_CREDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCredentialsMap(map) {
  try {
    window.localStorage.setItem(LOCAL_CREDS_KEY, JSON.stringify(map));
  } catch {
    // Ignorar cuota de almacenamiento
  }
}

function isSupabaseMissingRelationOrRpc(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the function') ||
    msg.includes('schema cache')
  );
}

function isDuplicateDocError(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  const details = String(error?.details || '').toLowerCase();
  return (
    code === '23505' ||
    msg.includes('duplicate key') ||
    msg.includes('23505') ||
    details.includes('already exists')
  );
}

/**
 * Obtiene la credencial de acceso actual de un estudiante por `student_id` (Supabase con respaldo local).
 */
export async function getStudentCredential(studentId) {
  if (!studentId) return null;
  const localMap = readLocalCredentialsMap();

  try {
    const { data, error } = await supabase
      .from('student_access_credentials')
      .select('*')
      .eq('student_id', studentId)
      .maybeSingle();

    if (!error && data) {
      const resolvedId = data.student_id || data.piar_id || studentId;
      const normalized = {
        studentId: resolvedId,
        piarId: resolvedId,
        studentDoc: data.student_doc,
        accessPin: data.access_pin,
        isActive: Boolean(data.is_active),
        lastLoginAt: data.last_login_at || null,
        updatedAt: data.updated_at || null,
        syncedCloud: true
      };
      writeLocalCredentialsMap({ ...localMap, [studentId]: normalized });
      return normalized;
    }
  } catch {
    // Usar respaldo local
  }

  const localEntry = localMap[studentId];
  if (!localEntry) return null;
  const resolvedLocalId = localEntry.studentId || localEntry.piarId || studentId;
  return {
    ...localEntry,
    studentId: resolvedLocalId,
    piarId: resolvedLocalId
  };
}

/**
 * Crea o actualiza el acceso de un estudiante (Documento + PIN + estado activo) indexado por `student_id`.
 * Acepta `studentId` o el alias retrocompatible `piarId`.
 */
export async function saveStudentCredential({
  studentId,
  piarId,
  studentDoc,
  accessPin,
  isActive = true,
  studentName = 'Estudiante',
  studentGrade = '',
  studentArea = '',
  updatedBy = null
}) {
  const targetId = studentId || piarId;
  const cleanDoc = normalizeStudentDoc(studentDoc);
  const cleanPin = normalizePin(accessPin);

  if (!targetId) {
    return { ok: false, error: 'No se encontró el registro del estudiante.' };
  }
  if (cleanDoc.length < 4) {
    return { ok: false, error: 'El número de documento debe tener al menos 4 caracteres.' };
  }
  if (cleanPin.length < 4 || cleanPin.length > 6) {
    return { ok: false, error: 'El PIN debe tener entre 4 y 6 dígitos numéricos.' };
  }

  const nowIso = new Date().toISOString();
  let syncedCloud = false;
  let cloudWarning = null;

  try {
    let resolvedUpdatedBy = updatedBy || null;
    if (!resolvedUpdatedBy && supabase.auth?.getUser) {
      const { data: userData } = await supabase.auth.getUser();
      resolvedUpdatedBy = userData?.user?.id || null;
    }

    const { error } = await supabase.from('student_access_credentials').upsert(
      {
        student_id: targetId,
        student_doc: cleanDoc,
        access_pin: cleanPin,
        is_active: Boolean(isActive),
        updated_by: resolvedUpdatedBy,
        updated_at: nowIso
      },
      { onConflict: 'student_id' }
    );

    if (!error) {
      syncedCloud = true;
    } else if (isDuplicateDocError(error)) {
      return {
        ok: false,
        code: 'DUPLICATE_DOC',
        error: DUPLICATE_DOC_ERROR_MESSAGE
      };
    } else if (isSupabaseMissingRelationOrRpc(error)) {
      cloudWarning =
        'Guardado en este equipo. Ejecuta la migración SQL de acceso estudiantil en Supabase para habilitar el ingreso desde otros dispositivos.';
    } else {
      cloudWarning = error.message || 'Guardado localmente (sincronización en nube pendiente).';
    }
  } catch {
    cloudWarning = 'Sin conexión a la nube; acceso guardado localmente en este dispositivo.';
  }

  const localMap = readLocalCredentialsMap();
  const record = {
    studentId: targetId,
    piarId: targetId,
    studentDoc: cleanDoc,
    accessPin: cleanPin,
    isActive: Boolean(isActive),
    studentName,
    studentGrade,
    studentArea: studentArea || localMap[targetId]?.studentArea || 'school',
    lastLoginAt: localMap[targetId]?.lastLoginAt || null,
    updatedAt: nowIso,
    syncedCloud
  };
  writeLocalCredentialsMap({ ...localMap, [targetId]: record });

  // Notificar en tiempo real a cualquier sesión abierta del estudiante (cierre inmediato si se pausó o cambió PIN)
  broadcastStudentAccessUpdate(targetId, {
    isActive: Boolean(isActive),
    studentDoc: cleanDoc,
    updatedAt: nowIso
  });

  return { ok: true, credential: record, syncedCloud, warning: cloudWarning };
}

/**
 * Autentica al estudiante por Documento + PIN y retorna sus paquetes publicados y actividad real.
 * Soporta tanto `authenticateStudent({ documentNumber, accessPin })` como `authenticateStudent(doc, pin)`.
 */
export async function authenticateStudent(docOrParams, maybePin) {
  const isObjectArg = docOrParams !== null && typeof docOrParams === 'object';
  const rawDoc = isObjectArg
    ? docOrParams.documentNumber ?? docOrParams.doc ?? ''
    : docOrParams;
  const rawPin = isObjectArg
    ? docOrParams.accessPin ?? docOrParams.pin ?? ''
    : maybePin;

  const cleanDoc = normalizeStudentDoc(rawDoc);
  const cleanPin = normalizePin(rawPin);

  if (!cleanDoc) {
    return { data: null, error: { message: 'Ingresa tu número de documento de identidad.' } };
  }
  if (cleanPin.length < 4) {
    return { data: null, error: { message: 'Ingresa tu PIN de 4 a 6 dígitos.' } };
  }

  // 1. Intentar autenticación segura vía RPC en Supabase
  try {
    const { data, error } = await supabase.rpc('student_login_by_doc', {
      p_doc: cleanDoc,
      p_pin: cleanPin
    });

    if (!error && data && typeof data === 'object') {
      if (data.ok) {
        const resolvedStudentId = data.student_id || data.piar_id || null;
        const resolvedArea = data.student_area || 'school';
        return {
          data: {
            role: 'student',
            student_id: resolvedStudentId,
            piar_id: resolvedStudentId,
            student_area: resolvedArea,
            studentId: resolvedStudentId,
            piarId: resolvedStudentId,
            studentArea: resolvedArea,
            studentName: data.student_name || 'Estudiante',
            studentGrade: data.student_grade || '',
            studentDoc: data.student_doc || cleanDoc,
            accessPin: cleanPin,
            publishedPackages: Array.isArray(data.published_packages)
              ? data.published_packages
              : [],
            activityMap:
              data.activity_map && typeof data.activity_map === 'object'
                ? data.activity_map
                : {},
            source: 'supabase'
          },
          error: null
        };
      }

      // Respuesta explícita del servidor (PIN incorrecto, desactivado o no encontrado)
      return {
        data: null,
        error: {
          code: data.code,
          message: data.message || 'No fue posible validar tu acceso.'
        }
      };
    }

    if (error && !isSupabaseMissingRelationOrRpc(error)) {
      // Continuar a respaldo local solo si hay falla de red/offline
    }
  } catch {
    // Continuar a respaldo local si está offline o RPC no existe aún
  }

  // 2. Respaldo local estricto (solo contra credenciales realmente creadas por el docente en este equipo)
  const localMap = readLocalCredentialsMap();
  const matchedCred = Object.values(localMap).find(
    (c) => normalizeStudentDoc(c?.studentDoc) === cleanDoc
  );

  if (!matchedCred) {
    return {
      data: null,
      error: {
        code: 'NOT_FOUND',
        message:
          'No encontramos una cuenta asignada a ese número de documento. Pídele a tu profesor que active tu acceso y te comparta tu PIN.'
      }
    };
  }

  if (!matchedCred.isActive) {
    return {
      data: null,
      error: {
        code: 'INACTIVE',
        message:
          'Tu acceso al Aula Adaptativa está desactivado temporalmente. Consulta con tu profesor.'
      }
    };
  }

  if (normalizePin(matchedCred.accessPin) !== cleanPin) {
    return {
      data: null,
      error: {
        code: 'INVALID_PIN',
        message: 'El PIN ingresado no es correcto. Verifica los dígitos con tu profesor.'
      }
    };
  }

  const resolvedLocalId = matchedCred.studentId || matchedCred.piarId || null;
  const resolvedLocalArea = matchedCred.studentArea || 'school';

  // Cargar paquetes publicados y actividad real desde localforage
  let publishedPackages = [];
  let activityMap = {};
  try {
    const storedPackages = (await localforage.getItem(STORAGE_PACKAGES_KEY)) || {};
    const storedActivity = (await localforage.getItem(STORAGE_ACTIVITY_KEY)) || {};
    const studentPkgs = Array.isArray(storedPackages[resolvedLocalId])
      ? storedPackages[resolvedLocalId]
      : [];
    publishedPackages = studentPkgs.filter((p) => p?.status === 'published');
    publishedPackages.forEach((p) => {
      if (storedActivity[p.id]) {
        activityMap[p.id] = storedActivity[p.id];
      }
    });
  } catch {
    // Ignorar error de lectura local
  }

  return {
    data: {
      role: 'student',
      student_id: resolvedLocalId,
      piar_id: resolvedLocalId,
      student_area: resolvedLocalArea,
      studentId: resolvedLocalId,
      piarId: resolvedLocalId,
      studentArea: resolvedLocalArea,
      studentName: matchedCred.studentName || 'Estudiante',
      studentGrade: matchedCred.studentGrade || '',
      studentDoc: cleanDoc,
      accessPin: cleanPin,
      publishedPackages,
      activityMap,
      source: 'local'
    },
    error: null
  };
}

/**
 * Sincroniza el progreso/intentos del estudiante hacia Supabase (si el RPC está activo).
 */
export async function syncStudentActivityToCloud({ studentDoc, accessPin, packageId, activity }) {
  if (!studentDoc || !accessPin || !packageId || !activity) return false;
  try {
    const { data, error } = await supabase.rpc('save_student_activity', {
      p_doc: normalizeStudentDoc(studentDoc),
      p_pin: normalizePin(accessPin),
      p_package_id: packageId,
      p_activity: activity
    });
    if (!error && data?.code === 'UNAUTHORIZED' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STUDENT_ACCESS_REVOKED_EVENT));
    }
    return !error && Boolean(data?.ok);
  } catch {
    return false;
  }
}

/**
 * Purga el caché local (credenciales, paquetes y actividad) y expulsa en tiempo real
 * cualquier sesión abierta del estudiante cuando se elimina su registro.
 */
export async function purgeStudentAccessOnDelete(studentId) {
  if (!studentId) return;

  // 1. Limpiar respaldo local de credenciales
  const localMap = readLocalCredentialsMap();
  if (localMap[studentId]) {
    const nextMap = { ...localMap };
    delete nextMap[studentId];
    writeLocalCredentialsMap(nextMap);
  }

  // 2. Limpiar paquetes y actividad cacheados en localforage
  try {
    const storedPackages = (await localforage.getItem(STORAGE_PACKAGES_KEY)) || {};
    const studentPkgs = Array.isArray(storedPackages[studentId]) ? storedPackages[studentId] : [];
    if (storedPackages[studentId]) {
      const nextPackages = { ...storedPackages };
      delete nextPackages[studentId];
      await localforage.setItem(STORAGE_PACKAGES_KEY, nextPackages);
    }

    if (studentPkgs.length > 0) {
      const storedActivity = (await localforage.getItem(STORAGE_ACTIVITY_KEY)) || {};
      const nextActivity = { ...storedActivity };
      let changed = false;
      studentPkgs.forEach((pkg) => {
        if (pkg?.id && nextActivity[pkg.id]) {
          delete nextActivity[pkg.id];
          changed = true;
        }
      });
      if (changed) {
        await localforage.setItem(STORAGE_ACTIVITY_KEY, nextActivity);
      }
    }
  } catch {
    // Ignorar errores de almacenamiento local
  }

  // 3. Notificar en tiempo real a cualquier sesión abierta del estudiante para expulsión inmediata
  broadcastStudentAccessUpdate(studentId, {
    isActive: false,
    deleted: true,
    updatedAt: new Date().toISOString()
  });
}
