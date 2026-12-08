import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import localforage from 'localforage';
import { validatePiarData } from '../utils/schemaValidation';
import { purgeStudentAccessOnDelete } from '../lib/studentAccessService';
import {
  STUDENT_AREAS,
  buildStudentPayload,
  getStudentArea,
  buildDefaultPeriodLabel,
  findDuplicateStudent,
  normalizeStudentNameForCompare,
  normalizeStudentDocumentForCompare
} from '../lib/studentUtils';
import {
  createPiarFromStudent,
  clonePiarForNewPeriod,
  createBlankPiar
} from '../lib/piarTemplates';

const PiarContext = createContext(null);

const ACTIVE_STUDENT_STORAGE_KEY = 'piar_active_student_id';

export function PiarProvider({ children }) {
  const { user, profile } = useAuth();
  const [students, setStudents] = useState([]);
  const [piars, setPiars] = useState([]);
  const [editLogs, setEditLogs] = useState({}); // { [piarId]: [ { id, edited_at } ] }
  const [activeStudentId, setActiveStudentIdState] = useState(() => {
    try {
      return sessionStorage.getItem(ACTIVE_STUDENT_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const setActiveStudentId = useCallback((nextId) => {
    setActiveStudentIdState((prev) => {
      const resolved = typeof nextId === 'function' ? nextId(prev) : nextId;
      try {
        if (resolved && resolved !== 'blanco-temp') {
          sessionStorage.setItem(ACTIVE_STUDENT_STORAGE_KEY, String(resolved));
        } else if (!resolved) {
          sessionStorage.removeItem(ACTIVE_STUDENT_STORAGE_KEY);
        }
      } catch {
        // Ignorar si sessionStorage no está disponible
      }
      return resolved;
    });
  }, []);
  const [loading, setLoading] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const savedPiarsDataRef = useRef({});
  const studentsRef = useRef(students);
  const piarsRef = useRef(piars);

  useEffect(() => {
    studentsRef.current = students;
  }, [students]);

  useEffect(() => {
    piarsRef.current = piars;
  }, [piars]);

  const userId = user?.id;

  const loadPiars = useCallback(async () => {
    if (!userId) {
      setStudents([]);
      setPiars([]);
      setEditLogs({});
      return;
    }
    setLoading(true);

    // Cargar estudiantes y PIARs en paralelo (RLS en Supabase controla el acceso)
    let studentsData = null;
    let studentsError = null;
    try {
      const studentsRes = await supabase
        .from('students')
        .select('*')
        .order('created_at', { ascending: false });
      studentsData = studentsRes?.data || null;
      studentsError = studentsRes?.error || null;
    } catch (err) {
      studentsError = err;
    }

    let { data: piarsData, error } = await supabase
      .from('piars')
      .select('*')
      .order('created_at', { ascending: false });

    // Handle potential race condition immediately after login where JWT isn't fully propagated yet
    if (error || !piarsData) {
      console.warn('[PiarContext] Error fetching piars, retrying...', error);
      await new Promise((resolve) => setTimeout(resolve, 800));
      const retryResult = await supabase
        .from('piars')
        .select('*')
        .order('created_at', { ascending: false });
      piarsData = retryResult.data;
      error = retryResult.error;

      if (studentsError || !studentsData) {
        try {
          const retryStudents = await supabase
            .from('students')
            .select('*')
            .order('created_at', { ascending: false });
          studentsData = retryStudents?.data || null;
          studentsError = retryStudents?.error || null;
        } catch (err) {
          studentsError = err;
        }
      }
    }

    // Fetch teacher profiles to resolve owner name/email
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, full_name, email');

    const profilesMap = profiles
      ? profiles.reduce((acc, p) => {
          acc[p.id] = p;
          return acc;
        }, {})
      : {};

    if (!studentsError && Array.isArray(studentsData)) {
      const mappedStudents = studentsData.map((s) => ({
        ...s,
        area: getStudentArea(s),
        profile_data: s.profile_data && typeof s.profile_data === 'object' ? s.profile_data : {},
        aula_data: s.aula_data && typeof s.aula_data === 'object' ? s.aula_data : {},
        owner_name: profilesMap[s.owner_id]?.full_name || 'Profesor',
        owner_email: profilesMap[s.owner_id]?.email || 'Asignado'
      }));
      studentsRef.current = mappedStudents;
      setStudents(mappedStudents);
    }

    if (!error && piarsData) {
      const mappedPiars = piarsData
        .filter((p) => p?.id !== 'blanco-temp' && p?.data?.id !== 'blanco-temp')
        .map((p) => ({
          ...p,
          piar_type: p.piar_type || getStudentArea(p),
          period_label: p.period_label || '',
          status: p.status || 'active',
          owner_name: profilesMap[p.owner_id]?.full_name || 'Profesor',
          owner_email: profilesMap[p.owner_id]?.email || 'Asignado'
        }));

      const savedMap = {};
      mappedPiars.forEach((p) => {
        savedMap[p.id] = JSON.stringify(p.data || {});
      });
      savedPiarsDataRef.current = savedMap;

      setPiars((prev) => {
        const currentActiveId = activeStudentIdRef.current;
        const currentUnsaved = unsavedChangesRef.current;

        if (currentUnsaved && currentActiveId) {
          const localActivePiar = prev.find((p) => p.id === currentActiveId);
          if (localActivePiar) {
            const merged = mappedPiars.map((p) => {
              if (p.id === currentActiveId) {
                return {
                  ...p,
                  data: localActivePiar.data,
                  nombre: localActivePiar.nombre,
                  grado: localActivePiar.grado
                };
              }
              return p;
            });
            piarsRef.current = merged;
            return merged;
          }
        }
        piarsRef.current = mappedPiars;
        return mappedPiars;
      });

      // Load edit logs for all fetched PIARs (including editor_id)
      const piarIds = mappedPiars.map((p) => p.id);
      if (piarIds.length > 0) {
        const { data: logs } = await supabase
          .from('piar_edit_logs')
          .select('id, piar_id, editor_id, edited_at')
          .in('piar_id', piarIds)
          .order('edited_at', { ascending: false });
        if (logs) {
          const grouped = logs.reduce((acc, log) => {
            if (!acc[log.piar_id]) acc[log.piar_id] = [];
            acc[log.piar_id].push({
              ...log,
              editor_name: profilesMap[log.editor_id]?.full_name || 'Profesor',
              editor_email: profilesMap[log.editor_id]?.email || 'Docente'
            });
            return acc;
          }, {});
          setEditLogs(grouped);
        }
      }
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadPiars();
  }, [loadPiars]);

  // Offline Sync Mechanism
  useEffect(() => {
    const handleOnline = async () => {
      try {
        const pendingSaves = await localforage.getItem('piar_pending_saves');
        if (pendingSaves && pendingSaves.length > 0) {
          console.log('[PiarContext] Sincronizando datos guardados offline...');
          for (const save of pendingSaves) {
            await supabase.rpc('merge_piar_data', save.rpcArgs);
          }
          await localforage.removeItem('piar_pending_saves');
          console.log('[PiarContext] Sincronización offline completada.');
          loadPiars();
        }
      } catch (err) {
        console.error('[PiarContext] Error sincronizando datos offline:', err);
      }
    };

    window.addEventListener('online', handleOnline);
    if (navigator.onLine) handleOnline();

    return () => window.removeEventListener('online', handleOnline);
  }, [loadPiars]);

  // Refs para acceder a los valores más recientes dentro de los callbacks de realtime
  const activeStudentIdRef = useRef(activeStudentId);
  const unsavedChangesRef = useRef(unsavedChanges);

  useEffect(() => {
    activeStudentIdRef.current = activeStudentId;
  }, [activeStudentId]);

  useEffect(() => {
    unsavedChangesRef.current = unsavedChanges;
  }, [unsavedChanges]);

  // Real-time collaborative sync (piars + students)
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel('piars_realtime_collab')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'piars' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          setPiars((prev) =>
            prev.map((p) => {
              if (p.id === payload.new.id) {
                const currentActiveId = activeStudentIdRef.current;
                const currentUnsaved = unsavedChangesRef.current;

                if (currentUnsaved && p.id === currentActiveId) {
                  console.warn('[PiarContext] Ignorando actualización realtime porque hay cambios locales sin guardar.');
                  return p;
                }

                return {
                  ...p,
                  ...payload.new,
                  data: p.id === currentActiveId ? { ...payload.new.data, ...p.data } : payload.new.data
                };
              }
              return p;
            })
          );
        } else if (payload.eventType === 'INSERT') {
          if (payload.new?.id !== 'blanco-temp' && payload.new?.data?.id !== 'blanco-temp') {
            setPiars((prev) => (prev.some((p) => p.id === payload.new.id) ? prev : [payload.new, ...prev]));
          }
        } else if (payload.eventType === 'DELETE') {
          setPiars((prev) => prev.filter((p) => p.id !== payload.old.id));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
          setStudents((prev) =>
            prev.map((s) => (s.id === payload.new.id ? { ...s, ...payload.new } : s))
          );
        } else if (payload.eventType === 'INSERT') {
          setStudents((prev) => (prev.some((s) => s.id === payload.new.id) ? prev : [payload.new, ...prev]));
        } else if (payload.eventType === 'DELETE') {
          setStudents((prev) => prev.filter((s) => s.id !== payload.old.id));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // Permite gestionar tanto PIAR Colegio ('school') como PIAR Universitario ('university')
  const getActivePiar = useCallback(
    () => piars.find((p) => p.id === activeStudentId) ?? null,
    [piars, activeStudentId]
  );

  const getActiveStudent = getActivePiar;

  const getPiarsForStudent = useCallback(
    (studentId) => {
      if (!studentId) return [];
      return piars
        .map((p, idx) => ({ p, idx }))
        .filter(({ p }) => p.student_id === studentId)
        .sort((a, b) => {
          const tsA = Date.parse(a.p.created_at || '') || 0;
          const tsB = Date.parse(b.p.created_at || '') || 0;
          if (tsB !== tsA) return tsB - tsA;
          return b.idx - a.idx;
        })
        .map(({ p }) => p);
    },
    [piars]
  );

  const updateLocalPiarData = (piarId, updatedData) => {
    const savedStr = savedPiarsDataRef.current[piarId] || '{}';
    const currentStr = JSON.stringify(updatedData || {});
    const hasChanges = savedStr !== currentStr;

    setPiars((prev) =>
      prev.map((p) =>
        p.id === piarId
          ? { ...p, data: updatedData, nombre: updatedData.estudianteNombre || p.nombre, grado: updatedData.grado || p.grado }
          : p
      )
    );
    setUnsavedChanges(hasChanges);
  };

  const discardActiveStudentChanges = async () => {
    setLoading(true);
    setUnsavedChanges(false);
    unsavedChangesRef.current = false;
    await loadPiars();
    setLoading(false);
  };

  const saveActivePiar = async () => {
    const activeStudent = getActivePiar();
    if (!activeStudent || !unsavedChanges) return { success: true };

    // 1. Zod Validation
    const validation = validatePiarData(activeStudent.data);
    if (!validation.success) {
      console.warn('[PiarContext] Error de validación Zod:', validation.message);
      return { success: false, message: validation.message };
    }

    setLoading(true);

    // Fetch the ORIGINAL data from supabase to compare
    const { data: originalDataRes } = await supabase
      .from('piars')
      .select('data')
      .eq('id', activeStudent.id)
      .single();

    const originalData = originalDataRes?.data || {};
    const updatedData = { ...activeStudent.data };

    // 2. Diffing Engine: Detect which sections were changed
    const actionSummaryParts = [];
    const sections = ['anexo1', 'anexo2', 'anexo3'];

    sections.forEach((sec) => {
      const oldSecStr = JSON.stringify(originalData[sec] || {});
      const newSecStr = JSON.stringify(updatedData[sec] || {});

      if (oldSecStr !== newSecStr) {
        if (!originalData[sec] || oldSecStr.length < 50) {
          actionSummaryParts.push(`Aporte Nuevo en Anexo ${sec.replace('anexo', '')}`);
        } else {
          actionSummaryParts.push(`Actualizó Anexo ${sec.replace('anexo', '')}`);
        }
      }
    });

    const summaryString =
      actionSummaryParts.length > 0 ? actionSummaryParts.join(' | ') : 'Actualización general';

    // 3. Prepare partial data to merge
    const partialData = {};
    if (user) {
      partialData.sectionMetadata = { ...(originalData.sectionMetadata || {}) };
    }

    sections.forEach((sec) => {
      const oldSecStr = JSON.stringify(originalData[sec] || {});
      const newSecStr = JSON.stringify(updatedData[sec] || {});
      if (oldSecStr !== newSecStr) {
        partialData[sec] = updatedData[sec];
        if (user) {
          partialData.sectionMetadata[sec] = {
            editor_id: user.id,
            editor_name: profile?.full_name || user.email || 'Docente',
            saved_at: new Date().toISOString()
          };
        }
      }
    });

    // 4. Offline Detection & Save (preserva status actual, incluyendo 'archived')
    const preservedStatus = activeStudent.status || 'active';
    const rpcArgs = {
      p_piar_id: activeStudent.id,
      p_data: partialData,
      p_nombre: activeStudent.nombre,
      p_grado: activeStudent.grado,
      p_period_label: activeStudent.period_label ?? null,
      p_status: preservedStatus
    };

    if (!navigator.onLine) {
      console.log('[PiarContext] Sin conexión. Guardando localmente...');
      const pendingSaves = (await localforage.getItem('piar_pending_saves')) || [];
      pendingSaves.push({ id: activeStudent.id, rpcArgs });
      await localforage.setItem('piar_pending_saves', pendingSaves);

      setUnsavedChanges(false);
      setLoading(false);
      return { success: true, offline: true };
    }

    // 5. Save to DB using RPC for partial JSONB merge
    const { error } = await supabase.rpc('merge_piar_data', rpcArgs);

    if (error) {
      console.error('[PiarContext] Error saving PIAR:', error);
      setLoading(false);
      return { success: false, message: `DB Error: ${error.message || 'Error desconocido'}` };
    }

    setPiars((prev) =>
      prev.map((p) =>
        p.id === activeStudent.id
          ? { ...p, diligenciado: true, status: preservedStatus }
          : p
      )
    );

    // 6. Register edit log with action_summary
    if (user) {
      const { data: logEntry } = await supabase
        .from('piar_edit_logs')
        .insert({
          piar_id: activeStudent.id,
          editor_id: user.id,
          action_summary: summaryString
        })
        .select('id, piar_id, editor_id, edited_at, action_summary')
        .single();

      if (logEntry) {
        const mappedEntry = {
          ...logEntry,
          editor_name: profile?.full_name || 'Profesor',
          editor_email: profile?.email || user.email || 'Docente'
        };
        setEditLogs((prev) => ({
          ...prev,
          [activeStudent.id]: [mappedEntry, ...(prev[activeStudent.id] || [])]
        }));
      }
    }

    savedPiarsDataRef.current[activeStudent.id] = JSON.stringify(updatedData);
    setUnsavedChanges(false);
    setLoading(false);
    return { success: true };
  };

  const savePiar = async (piarId, updatedData, sectionKey = null) => {
    const targetPiar = piarsRef.current.find((p) => p.id === piarId) || getActivePiar();
    const preservedStatus = targetPiar?.status || 'active';

    if (sectionKey && user) {
      if (!updatedData.sectionMetadata) {
        updatedData.sectionMetadata = {};
      }
      updatedData.sectionMetadata[sectionKey] = {
        editor_id: user.id,
        editor_name: profile?.full_name || user.email || 'Docente',
        saved_at: new Date().toISOString()
      };
    }

    setPiars((prev) =>
      prev.map((p) =>
        p.id === piarId
          ? {
              ...p,
              data: updatedData,
              nombre: updatedData.estudianteNombre || p.nombre,
              grado: updatedData.grado || p.grado,
              diligenciado: true,
              status: p.status || preservedStatus
            }
          : p
      )
    );

    const partialData = {};
    if (sectionKey) {
      partialData[sectionKey] = updatedData[sectionKey];
      if (user) {
        partialData.sectionMetadata = {
          [sectionKey]: {
            editor_id: user.id,
            editor_name: profile?.full_name || user.email || 'Docente',
            saved_at: new Date().toISOString()
          }
        };
      }
    } else {
      Object.assign(partialData, updatedData);
    }

    await supabase.rpc('merge_piar_data', {
      p_piar_id: piarId,
      p_data: partialData,
      p_nombre: updatedData.estudianteNombre || targetPiar?.nombre,
      p_grado: updatedData.grado || targetPiar?.grado,
      p_period_label: targetPiar?.period_label ?? null,
      p_status: preservedStatus
    });
  };

  const releaseSectionLock = async (piarId, sectionKey) => {
    const activePiar = piars.find((p) => p.id === piarId);
    if (!activePiar) return;

    if (
      confirm(
        '¿Estás seguro de que deseas desbloquear y asumir la edición de esta sección? Se registrará tu nombre como el editor actual.'
      )
    ) {
      const updatedData = { ...activePiar.data };
      if (!updatedData.sectionMetadata) {
        updatedData.sectionMetadata = {};
      }
      updatedData.sectionMetadata[sectionKey] = {
        editor_id: user.id,
        editor_name: profile?.full_name || user.email || 'Docente',
        saved_at: new Date().toISOString()
      };

      await savePiar(piarId, updatedData);
    }
  };

  // === CRUD de Estudiantes (`public.students`) ===

  const createStudent = async ({ area, formState, profileData } = {}) => {
    if (!user?.id) {
      return { error: { message: 'Sesión de docente no disponible.' } };
    }
    const resolvedForm = formState || profileData || {};
    const resolvedArea = area || resolvedForm.area || STUDENT_AREAS.SCHOOL;
    const payload = buildStudentPayload(resolvedArea, resolvedForm);

    const duplicate = findDuplicateStudent(studentsRef.current, payload);
    if (duplicate) {
      return {
        error: {
          code: 'DUPLICATE_STUDENT',
          message: duplicate.message,
          existingStudent: duplicate.existing
        }
      };
    }

    const row = {
      owner_id: user.id,
      area: payload.area,
      full_name: payload.full_name,
      document_number: payload.document_number,
      academic_label: payload.academic_label,
      profile_data: payload.profile_data,
      aula_data: {}
    };

    const { data, error } = await supabase.from('students').insert(row).select().single();
    if (error) {
      console.error('[createStudent] Supabase error:', error);
      return { error };
    }
    if (data) {
      const enriched = {
        ...data,
        area: getStudentArea(data),
        profile_data: data.profile_data && typeof data.profile_data === 'object' ? data.profile_data : {},
        aula_data: data.aula_data && typeof data.aula_data === 'object' ? data.aula_data : {},
        owner_name: profile?.full_name || 'Profesor',
        owner_email: profile?.email || user.email || 'Docente'
      };
      setStudents((prev) => {
        const next = prev.some((s) => s.id === enriched.id) ? prev : [enriched, ...prev];
        studentsRef.current = next;
        return next;
      });
      return enriched;
    }
    return null;
  };

  // Actualiza SOLO public.students sin mutar ningún PIAR existente (Snapshot por periodo)
  const updateStudent = async (studentId, formState) => {
    if (!studentId || !formState) {
      return { error: { message: 'Datos incompletos para actualizar el estudiante.' } };
    }

    const existingStudent = studentsRef.current.find((s) => s.id === studentId) || null;
    const preservedArea = existingStudent ? getStudentArea(existingStudent) : getStudentArea(formState);
    const payload = buildStudentPayload(preservedArea, formState, existingStudent);

    const origDoc = existingStudent
      ? normalizeStudentDocumentForCompare(
          existingStudent.document_number ?? existingStudent.profile_data?.numeroIdentificacion ?? ''
        )
      : '';
    const origName = existingStudent
      ? normalizeStudentNameForCompare(existingStudent.full_name || existingStudent.nombre || '')
      : '';
    const nextDoc = normalizeStudentDocumentForCompare(payload.document_number);
    const nextName = normalizeStudentNameForCompare(payload.full_name);

    const duplicate = findDuplicateStudent(studentsRef.current, payload, {
      excludeId: studentId,
      checkDocument: nextDoc !== origDoc,
      checkName: nextName !== origName
    });
    if (duplicate) {
      return {
        error: {
          code: 'DUPLICATE_STUDENT',
          message: duplicate.message,
          existingStudent: duplicate.existing
        }
      };
    }

    const { error } = await supabase.rpc('merge_student_data', {
      p_student_id: studentId,
      p_profile_data: payload.profile_data,
      p_full_name: payload.full_name,
      p_academic_label: payload.academic_label,
      p_document_number: payload.document_number
    });

    if (error) {
      console.error('[updateStudent] Supabase error:', error);
      return { error };
    }

    let updatedRecord = null;
    setStudents((prev) => {
      const next = prev.map((s) => {
        if (s.id !== studentId) return s;
        updatedRecord = {
          ...s,
          full_name: payload.full_name,
          document_number: payload.document_number,
          academic_label: payload.academic_label,
          profile_data: {
            ...(s.profile_data || {}),
            ...payload.profile_data
          }
        };
        return updatedRecord;
      });
      studentsRef.current = next;
      return next;
    });

    return (
      updatedRecord || {
        id: studentId,
        area: preservedArea,
        full_name: payload.full_name,
        document_number: payload.document_number,
        academic_label: payload.academic_label,
        profile_data: payload.profile_data
      }
    );
  };

  const deleteStudent = async (studentId) => {
    if (!studentId) return { ok: false, error: 'ID de estudiante inválido.' };

    const deleteQuery = supabase.from('students').delete().eq('id', studentId);
    const deleteRes =
      typeof deleteQuery?.select === 'function'
        ? await deleteQuery.select('id')
        : await deleteQuery;

    if (deleteRes?.error) {
      console.error('[deleteStudent] Supabase error:', deleteRes.error);
      return {
        ok: false,
        error: deleteRes.error.message || 'No se pudo eliminar el estudiante.'
      };
    }

    if (Array.isArray(deleteRes?.data) && deleteRes.data.length === 0) {
      return {
        ok: false,
        error:
          'No tienes permiso para eliminar este estudiante (solo su creador o el SuperAdmin pueden eliminarlo).'
      };
    }

    const cascadedPiarIds = piarsRef.current
      .filter((p) => p.student_id === studentId)
      .map((p) => p.id);

    setStudents((prev) => {
      const next = prev.filter((s) => s.id !== studentId);
      studentsRef.current = next;
      return next;
    });

    setPiars((prev) => {
      const next = prev.filter((p) => p.student_id !== studentId);
      piarsRef.current = next;
      return next;
    });

    if (cascadedPiarIds.length > 0) {
      setEditLogs((prev) => {
        const next = { ...prev };
        cascadedPiarIds.forEach((id) => {
          delete next[id];
        });
        return next;
      });
    }

    if (activeStudentId === studentId || cascadedPiarIds.includes(activeStudentId)) {
      setActiveStudentId(null);
    }

    await purgeStudentAccessOnDelete(studentId);
    return { ok: true };
  };

  // === CRUD de PIARs (`public.piars`, relación 1 → N con `public.students`) ===

  const createPiarForStudent = async ({
    studentId,
    periodLabel,
    cloneFromPiarId = null,
    archivePrevious = false
  } = {}) => {
    if (!user?.id) {
      return { error: { message: 'Sesión de docente no disponible.' } };
    }
    const student = studentsRef.current.find((s) => s.id === studentId);
    if (!student) {
      return { error: { message: 'Estudiante no encontrado.' } };
    }

    const resolvedPeriodLabel =
      String(periodLabel || '').trim() || buildDefaultPeriodLabel(student);
    const sourcePiar = cloneFromPiarId
      ? piarsRef.current.find((p) => p.id === cloneFromPiarId) || null
      : null;

    const piarPayload = sourcePiar
      ? clonePiarForNewPeriod(sourcePiar, student, { periodLabel: resolvedPeriodLabel })
      : createPiarFromStudent(student, { periodLabel: resolvedPeriodLabel });

    const row = {
      owner_id: user.id,
      student_id: piarPayload.student_id,
      piar_type: piarPayload.piar_type,
      period_label: piarPayload.period_label,
      status: 'active',
      nombre: piarPayload.nombre,
      grado: piarPayload.grado,
      data: piarPayload.data,
      diligenciado: false
    };

    const { data, error } = await supabase.from('piars').insert(row).select().single();
    if (error) {
      console.error('[createPiarForStudent] Supabase error:', error);
      return { error };
    }

    if (data) {
      const priorActiveIds = archivePrevious
        ? piarsRef.current
            .filter(
              (p) =>
                p.student_id === studentId &&
                p.id !== data.id &&
                (p.status || 'active') === 'active'
            )
            .map((p) => p.id)
        : [];

      if (priorActiveIds.length > 0) {
        await supabase
          .from('piars')
          .update({ status: 'archived' })
          .in('id', priorActiveIds);
      }

      const enriched = {
        ...data,
        piar_type: data.piar_type || piarPayload.piar_type,
        period_label: data.period_label ?? piarPayload.period_label,
        status: data.status || 'active',
        owner_name: profile?.full_name || 'Profesor',
        owner_email: profile?.email || user.email || 'Docente'
      };

      savedPiarsDataRef.current[enriched.id] = JSON.stringify(enriched.data || {});

      setPiars((prev) => {
        const updatedPrev =
          priorActiveIds.length > 0
            ? prev.map((p) =>
                priorActiveIds.includes(p.id) ? { ...p, status: 'archived' } : p
              )
            : prev;
        const next = updatedPrev.some((p) => p.id === enriched.id)
          ? updatedPrev
          : [enriched, ...updatedPrev];
        piarsRef.current = next;
        return next;
      });

      return enriched;
    }
    return null;
  };

  const updatePiarStatus = async (piarId, status) => {
    if (!piarId || (status !== 'active' && status !== 'archived')) return;
    await supabase.from('piars').update({ status }).eq('id', piarId);
    setPiars((prev) => {
      const next = prev.map((p) => (p.id === piarId ? { ...p, status } : p));
      piarsRef.current = next;
      return next;
    });
  };

  // Elimina ÚNICAMENTE el expediente PIAR sin tocar `students` ni purgar credenciales del portal
  const deletePiar = async (piarId) => {
    await supabase.from('piars').delete().eq('id', piarId);
    setPiars((prev) => {
      const next = prev.filter((p) => p.id !== piarId);
      piarsRef.current = next;
      return next;
    });
    setEditLogs((prev) => {
      const next = { ...prev };
      delete next[piarId];
      return next;
    });
    if (activeStudentId === piarId) setActiveStudentId(null);
  };

  const createPiar = async (piarData) => {
    const safeData = piarData?.anexo1
      ? piarData
      : createBlankPiar(piarData?.estudianteNombre || 'Nuevo Estudiante', '', piarData?.grado || '');
    const row = {
      owner_id: user.id,
      nombre: safeData.estudianteNombre,
      grado: safeData.grado,
      piar_type: getStudentArea(safeData),
      status: 'active',
      data: safeData,
      diligenciado: false
    };
    const { data, error } = await supabase.from('piars').insert(row).select().single();
    if (error) {
      console.error('[createPiar] Supabase error:', error);
      return { error };
    }
    if (data) {
      setPiars((prev) => {
        const next = [data, ...prev];
        piarsRef.current = next;
        return next;
      });
      return data;
    }
    return null;
  };

  // Wrappers retrocompatibles mientras finaliza Task 5
  const createUniversityStudent = async (universityPayload) => {
    const formState = universityPayload?.universityProfile || universityPayload || {};
    return createStudent({ area: STUDENT_AREAS.UNIVERSITY, formState });
  };

  const updateUniversityStudent = async (studentId, universityPayload) => {
    const formState = universityPayload?.universityProfile || universityPayload || {};
    return updateStudent(studentId, formState);
  };

  const importPiar = async (piarData) => {
    const row = {
      owner_id: user.id,
      nombre: piarData.estudianteNombre,
      grado: piarData.grado,
      piar_type: getStudentArea(piarData),
      status: 'active',
      data: { ...piarData, id: 'import-' + Date.now() },
      diligenciado: false
    };
    const { data, error } = await supabase.from('piars').insert(row).select().single();
    if (!error && data) {
      setPiars((prev) => {
        const next = [data, ...prev];
        piarsRef.current = next;
        return next;
      });
      return data;
    }
    return null;
  };

  return (
    <PiarContext.Provider
      value={{
        students,
        piars,
        loading,
        activeStudentId,
        setActiveStudentId,
        editLogs,
        getActiveStudent,
        getActivePiar,
        getPiarsForStudent,
        createStudent,
        updateStudent,
        deleteStudent,
        createPiarForStudent,
        updatePiarStatus,
        savePiar,
        createPiar,
        createUniversityStudent,
        updateUniversityStudent,
        deletePiar,
        importPiar,
        loadPiars,
        releaseSectionLock,
        unsavedChanges,
        setUnsavedChanges,
        updateLocalPiarData,
        saveActivePiar,
        discardActiveStudentChanges
      }}
    >
      {children}
    </PiarContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export const usePiar = () => useContext(PiarContext);

