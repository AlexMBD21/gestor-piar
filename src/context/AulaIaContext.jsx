import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import localforage from 'localforage';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import { usePiar } from './PiarContext';
import {
  generateAdaptivePackageWithGemini,
  analyzeStudentPiarWithGemini,
  analyzeUniversityStudyDocumentWithGemini,
  extractYoutubeVideoId
} from '../lib/piarAiEngine';
import { syncStudentActivityToCloud } from '../lib/studentAccessService';
import { ensureVerifiedPackageYoutube } from '../lib/youtubeVerifier';
import {
  buildCourseDocKey,
  normalizeCourseMaterialsBucket,
  UNIVERSITY_CORTES,
  UNIVERSITY_MATERIAL_SLOTS
} from '../lib/studyDocumentUtils';
import { computeGradeScale5, getQuestionPointValue } from '../lib/aulaProgress';
import { getStudentArea } from '../lib/studentUtils';
import {
  STORAGE_TEACHER_COURSES_KEY,
  createTeacherCourseRecord,
  normalizeTeacherCourse,
  findMatchingTeacherCourse,
  findDuplicateTeacherCourse,
  serializeCourseForSupabase,
  deserializeCourseFromSupabase
} from '../lib/teacherCourseUtils';

const VALID_MATERIAL_SLOT_IDS = new Set(UNIVERSITY_MATERIAL_SLOTS.map((s) => s.id));
function resolveMaterialSlotId(slotId = 'u1') {
  return VALID_MATERIAL_SLOT_IDS.has(slotId) ? slotId : 'u1';
}

const AulaIaContext = createContext(null);

function resolveStudentId(recordOrId) {
  if (!recordOrId) return null;
  if (typeof recordOrId === 'string') return recordOrId;
  return recordOrId.student_id || recordOrId.id || null;
}

function isPersistedStudentId(studentId) {
  return Boolean(
    studentId &&
      studentId !== 'blanco-temp' &&
      !String(studentId).startsWith('demo-') &&
      !String(studentId).startsWith('student-')
  );
}

const STORAGE_PACKAGES_KEY = 'piar_aula_ia_packages_v3';
const STORAGE_ACTIVITY_KEY = 'piar_aula_ia_activity_v3';
const STORAGE_ANALYSIS_KEY = 'piar_aula_ia_analysis_v1';
const STORAGE_COURSE_DOCS_KEY = 'piar_aula_ia_course_docs_v1';
const STUDENT_SESSION_KEY = 'piar_student_session_v1';
const AULA_ACTIVE_STUDENT_STORAGE_KEY = 'aula_ia_active_student_id';

function readActiveStudentCredentials() {
  try {
    const raw = window.localStorage.getItem(STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.role === 'student' && parsed?.studentDoc && parsed?.accessPin) {
      return { studentDoc: parsed.studentDoc, accessPin: parsed.accessPin };
    }
  } catch {
    // Ignorar
  }
  return null;
}

function createInitialActivityState() {
  return {
    slidesViewed: [1],
    slidesTimeSec: 12,
    audioPlayCount: 0,
    audioMaxPercent: 0,
    audioCompleted: false,
    audioListeningSec: 0,
    videoPlayCount: 0,
    videoMaxPercent: 0,
    videoScenesViewed: [],
    videoCompleted: false,
    videoWatchSec: 0,
    infographicViewed: false,
    gamesCompleted: [],
    gamesPlayCount: 0,
    gamesMaxPercent: 0,
    gamesTimeSec: 0,
    attempts: [],
    lastInteractionAt: new Date().toISOString()
  };
}

export function AulaIaProvider({ children }) {
  const authContext = useAuth();
  const teacherId = authContext?.user?.id || null;
  const piarContext = usePiar();
  const students = useMemo(() => piarContext?.students || [], [piarContext?.students]);
  const [packagesByStudent, setPackagesByStudent] = useState({});
  const [activityByPackage, setActivityByPackage] = useState({});
  const [piarAnalysisByStudent, setPiarAnalysisByStudent] = useState({});
  const [courseDocsByKey, setCourseDocsByKey] = useState({});
  const [teacherCourses, setTeacherCourses] = useState([]);
  const teacherCoursesRef = useRef([]);
  const [aulaStudentId, setAulaStudentIdState] = useState(() => {
    try {
      return window.sessionStorage.getItem(AULA_ACTIVE_STUDENT_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const setAulaStudentId = useCallback((nextId) => {
    setAulaStudentIdState((prev) => {
      const resolved = typeof nextId === 'function' ? nextId(prev) : nextId;
      try {
        if (resolved && resolved !== 'blanco-temp') {
          window.sessionStorage.setItem(AULA_ACTIVE_STUDENT_STORAGE_KEY, String(resolved));
        } else {
          window.sessionStorage.removeItem(AULA_ACTIVE_STUDENT_STORAGE_KEY);
        }
      } catch {
        // Ignorar si sessionStorage no está disponible
      }
      return resolved || null;
    });
  }, []);
  const activeAulaStudent = useMemo(
    () => students.find((s) => s.id === aulaStudentId) ?? null,
    [students, aulaStudentId]
  );
  const [ready, setReady] = useState(false);
  const deletedPackageIdsRef = useRef(new Set());

  // Cargar datos persistidos en localforage / localStorage al iniciar
  useEffect(() => {
    let mounted = true;
    async function loadStoredData() {
      try {
        const storedPackages = await localforage.getItem(STORAGE_PACKAGES_KEY);
        const storedActivity = await localforage.getItem(STORAGE_ACTIVITY_KEY);
        const storedAnalysis = await localforage.getItem(STORAGE_ANALYSIS_KEY);
        const storedCourseDocs = await localforage.getItem(STORAGE_COURSE_DOCS_KEY);
        const storedTeacherCourses = await localforage.getItem(STORAGE_TEACHER_COURSES_KEY);
        if (mounted) {
          if (storedPackages && typeof storedPackages === 'object') {
            setPackagesByStudent(storedPackages);
          } else {
            setPackagesByStudent({});
          }
          if (storedActivity && typeof storedActivity === 'object') {
            setActivityByPackage(storedActivity);
          } else {
            setActivityByPackage({});
          }
          if (storedAnalysis && typeof storedAnalysis === 'object') {
            setPiarAnalysisByStudent(storedAnalysis);
          } else {
            setPiarAnalysisByStudent({});
          }
          if (storedCourseDocs && typeof storedCourseDocs === 'object') {
            setCourseDocsByKey(storedCourseDocs);
          } else {
            setCourseDocsByKey({});
          }
          if (Array.isArray(storedTeacherCourses)) {
            const normalizedCourses = storedTeacherCourses
              .map((item) => normalizeTeacherCourse(item))
              .filter(Boolean);
            teacherCoursesRef.current = normalizedCourses;
            setTeacherCourses(normalizedCourses);
          } else {
            teacherCoursesRef.current = [];
            setTeacherCourses([]);
          }
          setReady(true);
        }
      } catch (err) {
        console.warn('[AulaIaContext] Error cargando almacenamiento local:', err);
        if (mounted) setReady(true);
      }
    }
    loadStoredData();
    return () => {
      mounted = false;
    };
  }, []);

  const persistPackages = useCallback(async (nextPackages) => {
    try {
      await localforage.setItem(STORAGE_PACKAGES_KEY, nextPackages);
    } catch (err) {
      console.warn('[AulaIaContext] Error guardando paquetes:', err);
    }
  }, []);

  const persistActivity = useCallback(async (nextActivity) => {
    try {
      await localforage.setItem(STORAGE_ACTIVITY_KEY, nextActivity);
    } catch (err) {
      console.warn('[AulaIaContext] Error guardando telemetría:', err);
    }
  }, []);

  const persistAnalysis = useCallback(async (nextAnalysis) => {
    try {
      await localforage.setItem(STORAGE_ANALYSIS_KEY, nextAnalysis);
    } catch (err) {
      console.warn('[AulaIaContext] Error guardando análisis del PIAR:', err);
    }
  }, []);

  const persistCourseDocs = useCallback(async (nextDocs) => {
    try {
      await localforage.setItem(STORAGE_COURSE_DOCS_KEY, nextDocs);
    } catch (err) {
      console.warn('[AulaIaContext] Error guardando documentos de estudio:', err);
    }
  }, []);

  const persistTeacherCourses = useCallback(async (nextCourses) => {
    try {
      await localforage.setItem(STORAGE_TEACHER_COURSES_KEY, nextCourses);
    } catch (err) {
      console.warn('[AulaIaContext] Error guardando catálogo de cursos del docente:', err);
    }
  }, []);

  const syncCourseToSupabase = useCallback(
    async (course) => {
      if (!teacherId || !course?.id) return;
      const row = serializeCourseForSupabase(course, teacherId);
      if (!row) return;
      try {
        await supabase.from('teacher_courses').upsert(row, { onConflict: 'id' });
      } catch (err) {
        console.warn('[AulaIaContext] Sincronización de curso en espera:', err);
      }
    },
    [teacherId]
  );

  const deleteCourseFromSupabase = useCallback(
    async (courseId) => {
      if (!teacherId || !courseId) return;
      try {
        await supabase
          .from('teacher_courses')
          .delete()
          .eq('id', courseId)
          .eq('teacher_id', teacherId);
      } catch (err) {
        console.warn('[AulaIaContext] Eliminación remota de curso en espera:', err);
      }
    },
    [teacherId]
  );

  // Hidrata cursos del docente desde Supabase cuando hay sesión activa
  useEffect(() => {
    if (!teacherId) return undefined;
    let active = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('teacher_courses')
          .select('*')
          .eq('teacher_id', teacherId)
          .order('created_at', { ascending: false });

        if (!active || error || !Array.isArray(data)) return;

        const localById = new Map(
          (teacherCoursesRef.current || []).map((c) => [c.id, c])
        );
        const remoteCourses = data
          .map((row) => deserializeCourseFromSupabase(row, localById.get(row.id) || null))
          .filter(Boolean);

        const remoteIds = new Set(remoteCourses.map((c) => c.id));
        const localOnly = (teacherCoursesRef.current || []).filter((c) => !remoteIds.has(c.id));
        const merged = [...remoteCourses, ...localOnly];

        teacherCoursesRef.current = merged;
        setTeacherCourses(merged);
        persistTeacherCourses(merged);
      } catch (err) {
        console.warn('[AulaIaContext] Carga remota de cursos en espera:', err);
      }
    })();
    return () => {
      active = false;
    };
  }, [teacherId, persistTeacherCourses]);

  const createTeacherCourse = useCallback(
    (courseInput = {}) => {
      const cleanName = String(courseInput?.nombre || '').trim();
      if (!cleanName) {
        return { ok: false, error: 'Ingresa el nombre del curso o materia.' };
      }
      const draft = createTeacherCourseRecord({ ...courseInput, nombre: cleanName });
      const duplicate = findDuplicateTeacherCourse(teacherCoursesRef.current, {
        area: draft.area,
        nombre: draft.nombre,
        semestre: draft.semestre,
        grado: draft.grado
      });
      if (duplicate) {
        const periodHint = draft.area === 'university' ? draft.semestre : `Grado ${draft.grado || 'actual'}`;
        return {
          ok: false,
          error: `Ya existe el curso "${duplicate.nombre}" en ${periodHint}.`
        };
      }
      const next = [draft, ...teacherCoursesRef.current];
      teacherCoursesRef.current = next;
      setTeacherCourses(next);
      persistTeacherCourses(next);
      syncCourseToSupabase(draft);
      return { ok: true, course: draft };
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const updateTeacherCourse = useCallback(
    (courseId, patch = {}) => {
      if (!courseId) {
        return { ok: false, error: 'Curso no encontrado.' };
      }
      const existing = teacherCoursesRef.current.find((c) => c.id === courseId);
      if (!existing) {
        return { ok: false, error: 'Curso no encontrado.' };
      }
      const mergedRaw = {
        ...existing,
        ...patch,
        id: existing.id,
        materialsBucket: patch?.materialsBucket ?? existing.materialsBucket,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString()
      };
      const normalized = normalizeTeacherCourse(mergedRaw);
      if (!normalized) {
        return { ok: false, error: 'Ingresa el nombre del curso o materia.' };
      }
      const duplicate = findDuplicateTeacherCourse(teacherCoursesRef.current, {
        area: normalized.area,
        nombre: normalized.nombre,
        semestre: normalized.semestre,
        grado: normalized.grado,
        excludeId: existing.id
      });
      if (duplicate) {
        const periodHint =
          normalized.area === 'university' ? normalized.semestre : `Grado ${normalized.grado || 'actual'}`;
        return {
          ok: false,
          error: `Ya existe el curso "${duplicate.nombre}" en ${periodHint}.`
        };
      }
      const next = teacherCoursesRef.current.map((c) => (c.id === courseId ? normalized : c));
      teacherCoursesRef.current = next;
      setTeacherCourses(next);
      persistTeacherCourses(next);
      syncCourseToSupabase(normalized);
      return { ok: true, course: normalized };
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const deleteTeacherCourse = useCallback(
    (courseId) => {
      if (!courseId) return;
      setTeacherCourses((prev) => {
        const next = prev.filter((c) => c.id !== courseId);
        if (next.length === prev.length) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        return next;
      });
      deleteCourseFromSupabase(courseId);
    },
    [persistTeacherCourses, deleteCourseFromSupabase]
  );

  const saveTeacherCourseMaterial = useCallback(
    (courseId, docObj, slotId = 'u1') => {
      if (!courseId || !docObj) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setTeacherCourses((prev) => {
        let changed = false;
        const nowIso = new Date().toISOString();
        const next = prev.map((course) => {
          if (course.id !== courseId) return course;
          changed = true;
          const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
          return {
            ...course,
            materialsBucket: {
              ...bucket,
              slots: {
                ...bucket.slots,
                [safeSlotId]: { ...docObj, courseId, slotId: safeSlotId }
              },
              updatedAt: nowIso
            },
            updatedAt: nowIso
          };
        });
        if (!changed) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        const updatedCourse = next.find((c) => c.id === courseId);
        if (updatedCourse) syncCourseToSupabase(updatedCourse);
        return next;
      });
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const removeTeacherCourseMaterial = useCallback(
    (courseId, slotId = 'u1') => {
      if (!courseId) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setTeacherCourses((prev) => {
        let changed = false;
        const nowIso = new Date().toISOString();
        const next = prev.map((course) => {
          if (course.id !== courseId) return course;
          changed = true;
          const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
          return {
            ...course,
            materialsBucket: {
              ...bucket,
              slots: {
                ...bucket.slots,
                [safeSlotId]: null
              },
              updatedAt: nowIso
            },
            updatedAt: nowIso
          };
        });
        if (!changed) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        const updatedCourse = next.find((c) => c.id === courseId);
        if (updatedCourse) syncCourseToSupabase(updatedCourse);
        return next;
      });
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const toggleTeacherCourseUnitUnlock = useCallback(
    (courseId, slotId, unlocked) => {
      if (!courseId) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setTeacherCourses((prev) => {
        let changed = false;
        const nowIso = new Date().toISOString();
        const next = prev.map((course) => {
          if (course.id !== courseId) return course;
          changed = true;
          const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
          return {
            ...course,
            materialsBucket: {
              ...bucket,
              unlockedSlots: {
                ...bucket.unlockedSlots,
                [safeSlotId]: Boolean(unlocked)
              },
              updatedAt: nowIso
            },
            updatedAt: nowIso
          };
        });
        if (!changed) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        const updatedCourse = next.find((c) => c.id === courseId);
        if (updatedCourse) syncCourseToSupabase(updatedCourse);
        return next;
      });
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const setTeacherCourseCorteUnlock = useCallback(
    (courseId, corteId, unlocked) => {
      const corte = UNIVERSITY_CORTES.find((c) => c.id === corteId);
      if (!courseId || !corte) return;
      const nextFlag = Boolean(unlocked);
      setTeacherCourses((prev) => {
        let changed = false;
        const nowIso = new Date().toISOString();
        const next = prev.map((course) => {
          if (course.id !== courseId) return course;
          changed = true;
          const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
          const nextUnlocked = { ...bucket.unlockedSlots };
          corte.slotIds.forEach((sid) => {
            nextUnlocked[sid] = nextFlag;
          });
          return {
            ...course,
            materialsBucket: {
              ...bucket,
              unlockedSlots: nextUnlocked,
              updatedAt: nowIso
            },
            updatedAt: nowIso
          };
        });
        if (!changed) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        const updatedCourse = next.find((c) => c.id === courseId);
        if (updatedCourse) syncCourseToSupabase(updatedCourse);
        return next;
      });
    },
    [persistTeacherCourses, syncCourseToSupabase]
  );

  const analyzeTeacherCourseMaterial = useCallback(
    async (courseId, docObj, { slotId = 'u1', onProgress = null } = {}) => {
      const course = teacherCoursesRef.current.find((c) => c.id === courseId);
      if (!course || !docObj) return null;
      const safeSlotId = resolveMaterialSlotId(slotId);
      const syntheticCourseArea = {
        displayArea: course.nombre,
        asignatura: course.nombre,
        area: course.nombre,
        objetivos: course.objetivos || ''
      };
      const courseContext = {
        data: {
          studentOrigin: course.area,
          universityProfile: {
            programaAcademico: course.programaAcademico || '',
            semestre: course.semestre || ''
          }
        }
      };

      const analysis = await analyzeUniversityStudyDocumentWithGemini({
        piar: courseContext,
        courseArea: syntheticCourseArea,
        studyDocument: docObj,
        onProgress
      });

      setTeacherCourses((prev) => {
        let changed = false;
        const nowIso = new Date().toISOString();
        const next = prev.map((item) => {
          if (item.id !== courseId) return item;
          changed = true;
          const bucket = normalizeCourseMaterialsBucket(item.materialsBucket);
          const currentSlotDoc = bucket.slots[safeSlotId] || docObj;
          return {
            ...item,
            materialsBucket: {
              ...bucket,
              slots: {
                ...bucket.slots,
                [safeSlotId]: {
                  ...currentSlotDoc,
                  analysis,
                  courseId,
                  slotId: safeSlotId
                }
              },
              updatedAt: nowIso
            },
            updatedAt: nowIso
          };
        });
        if (!changed) return prev;
        teacherCoursesRef.current = next;
        persistTeacherCourses(next);
        return next;
      });

      return analysis;
    },
    [persistTeacherCourses]
  );

  const saveCourseStudyDocument = useCallback(
    (studentId, courseLabel, docObj, slotId = 'u1') => {
      const key = buildCourseDocKey(studentId, courseLabel);
      if (!key || !docObj) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setCourseDocsByKey((prev) => {
        const bucket = normalizeCourseMaterialsBucket(prev[key]);
        const nextBucket = {
          ...bucket,
          slots: {
            ...bucket.slots,
            [safeSlotId]: { ...docObj, courseKey: key, slotId: safeSlotId }
          },
          updatedAt: new Date().toISOString()
        };
        const next = { ...prev, [key]: nextBucket };
        persistCourseDocs(next);
        return next;
      });
    },
    [persistCourseDocs]
  );

  const removeCourseStudyDocument = useCallback(
    (studentId, courseLabel, slotId = 'u1') => {
      const key = buildCourseDocKey(studentId, courseLabel);
      if (!key) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setCourseDocsByKey((prev) => {
        if (!prev[key]) return prev;
        const bucket = normalizeCourseMaterialsBucket(prev[key]);
        const nextBucket = {
          ...bucket,
          slots: {
            ...bucket.slots,
            [safeSlotId]: null
          },
          updatedAt: new Date().toISOString()
        };
        const next = { ...prev, [key]: nextBucket };
        persistCourseDocs(next);
        return next;
      });
    },
    [persistCourseDocs]
  );

  const toggleCourseUnitUnlock = useCallback(
    (studentId, courseLabel, slotId, unlocked) => {
      const key = buildCourseDocKey(studentId, courseLabel);
      if (!key) return;
      const safeSlotId = resolveMaterialSlotId(slotId);
      setCourseDocsByKey((prev) => {
        const bucket = normalizeCourseMaterialsBucket(prev[key]);
        const nextBucket = {
          ...bucket,
          unlockedSlots: {
            ...bucket.unlockedSlots,
            [safeSlotId]: Boolean(unlocked)
          },
          updatedAt: new Date().toISOString()
        };
        const next = { ...prev, [key]: nextBucket };
        persistCourseDocs(next);
        return next;
      });
    },
    [persistCourseDocs]
  );

  const setCorteUnitsUnlock = useCallback(
    (studentId, courseLabel, corteId, unlocked) => {
      const key = buildCourseDocKey(studentId, courseLabel);
      const corte = UNIVERSITY_CORTES.find((c) => c.id === corteId);
      if (!key || !corte) return;
      const nextFlag = Boolean(unlocked);
      setCourseDocsByKey((prev) => {
        const bucket = normalizeCourseMaterialsBucket(prev[key]);
        const nextUnlocked = { ...bucket.unlockedSlots };
        corte.slotIds.forEach((sid) => {
          nextUnlocked[sid] = nextFlag;
        });
        const nextBucket = {
          ...bucket,
          unlockedSlots: nextUnlocked,
          updatedAt: new Date().toISOString()
        };
        const next = { ...prev, [key]: nextBucket };
        persistCourseDocs(next);
        return next;
      });
    },
    [persistCourseDocs]
  );

  const analyzeCourseStudyDocument = useCallback(
    async (piar, courseArea, docObj, { slotId = 'u1', onProgress = null } = {}) => {
      const courseLabel = courseArea?.displayArea || courseArea?.asignatura || courseArea?.area || '';
      const key = buildCourseDocKey(piar?.id, courseLabel);
      if (!key || !docObj) return null;
      const safeSlotId = resolveMaterialSlotId(slotId);
      const analysis = await analyzeUniversityStudyDocumentWithGemini({
        piar,
        courseArea,
        studyDocument: docObj,
        onProgress
      });
      setCourseDocsByKey((prev) => {
        const bucket = normalizeCourseMaterialsBucket(prev[key]);
        const currentSlotDoc = bucket.slots[safeSlotId] || docObj;
        const nextBucket = {
          ...bucket,
          slots: {
            ...bucket.slots,
            [safeSlotId]: {
              ...currentSlotDoc,
              analysis,
              courseKey: key,
              slotId: safeSlotId
            }
          },
          updatedAt: new Date().toISOString()
        };
        const next = { ...prev, [key]: nextBucket };
        persistCourseDocs(next);
        return next;
      });
      return analysis;
    },
    [persistCourseDocs]
  );

  const getCourseMaterialsBucket = useCallback(
    (studentId, courseLabel) => {
      const key = buildCourseDocKey(studentId, courseLabel);
      return normalizeCourseMaterialsBucket(key ? courseDocsByKey[key] : null);
    },
    [courseDocsByKey]
  );

  const resolveStudentCourseMaterials = useCallback(
    (student, areaObj) => {
      const areaTitle = areaObj?.displayArea || areaObj?.asignatura || areaObj?.area || '';
      const studentArea = getStudentArea(student);
      const profile =
        (student?.profile_data && typeof student.profile_data === 'object' ? student.profile_data : null) ||
        (student?.data?.universityProfile && typeof student.data.universityProfile === 'object'
          ? student.data.universityProfile
          : null) ||
        {};
      const semestre = areaObj?.semestre || profile.semestre || '';
      const grado = areaObj?.grado || profile.grado || student?.grado || '';
      const courseId = areaObj?.courseId || '';

      const matchedCourse = findMatchingTeacherCourse(teacherCourses, {
        courseId,
        area: studentArea,
        subjectName: areaTitle,
        semestre,
        grado
      });

      if (matchedCourse) {
        return {
          course: matchedCourse,
          bucket: normalizeCourseMaterialsBucket(matchedCourse.materialsBucket)
        };
      }

      return {
        course: null,
        bucket: getCourseMaterialsBucket(student?.id, areaTitle)
      };
    },
    [teacherCourses, getCourseMaterialsBucket]
  );

  const syncActivityIfStudent = useCallback((packageId, updatedActivity) => {
    const creds = readActiveStudentCredentials();
    if (!creds || !packageId || !updatedActivity) return;
    syncStudentActivityToCloud({
      studentDoc: creds.studentDoc,
      accessPin: creds.accessPin,
      packageId,
      activity: updatedActivity
    });
  }, []);

  // Sincroniza los paquetes del estudiante en public.students.aula_data (NUNCA llama merge_piar_data)
  const syncStudentPackagesToDatabase = useCallback(async (studentOrRecord, studentPackagesList) => {
    const studentId = resolveStudentId(studentOrRecord);
    if (!isPersistedStudentId(studentId)) {
      return;
    }
    try {
      await supabase.rpc('merge_student_data', {
        p_student_id: studentId,
        p_aula_data: {
          aula_ia_packages: studentPackagesList
        }
      });
    } catch (err) {
      console.warn('[AulaIaContext] Sincronización con Supabase en espera:', err);
    }
  }, []);

  // Sincroniza el análisis psicopedagógico en public.students.aula_data (NUNCA llama merge_piar_data)
  const syncStudentAnalysisToDatabase = useCallback(async (studentOrRecord, analysisObj) => {
    const studentId = resolveStudentId(studentOrRecord);
    if (!isPersistedStudentId(studentId)) {
      return;
    }
    try {
      await supabase.rpc('merge_student_data', {
        p_student_id: studentId,
        p_aula_data: {
          aula_ia_piar_analysis: analysisObj
        }
      });
    } catch (err) {
      console.warn('[AulaIaContext] Sincronización de análisis en espera:', err);
    }
  }, []);

  // Hidrata paquetes, telemetría y análisis desde public.students.aula_data (con respaldo retrocompatible en .data)
  const hydrateFromStudentRecord = useCallback(
    (studentOrRecord) => {
      const studentId = resolveStudentId(studentOrRecord);
      if (!studentId) return;
      const sourceAula =
        (studentOrRecord?.aula_data && typeof studentOrRecord.aula_data === 'object'
          ? studentOrRecord.aula_data
          : null) ||
        (studentOrRecord?.data && typeof studentOrRecord.data === 'object'
          ? studentOrRecord.data
          : {});

      const dbPackages = sourceAula?.aula_ia_packages;
      if (Array.isArray(dbPackages) && dbPackages.length > 0) {
        const filteredDb = dbPackages.filter((p) => !deletedPackageIdsRef.current.has(p?.id));
        if (filteredDb.length > 0) {
          setPackagesByStudent((prev) => {
            const localList = prev[studentId] || [];
            if (localList.length >= filteredDb.length) return prev;
            const next = { ...prev, [studentId]: filteredDb };
            persistPackages(next);
            return next;
          });
        }
      }

      const dbAnalysis = sourceAula?.aula_ia_piar_analysis;
      if (dbAnalysis && typeof dbAnalysis === 'object' && dbAnalysis.resumenEjecutivo) {
        setPiarAnalysisByStudent((prev) => {
          const localAnalysis = prev[studentId];
          const remoteTs = Date.parse(dbAnalysis.analyzedAt || '') || 0;
          const localTs = Date.parse(localAnalysis?.analyzedAt || '') || 0;
          if (localAnalysis && localTs >= remoteTs) return prev;
          const next = { ...prev, [studentId]: dbAnalysis };
          persistAnalysis(next);
          return next;
        });
      }

      const dbActivity = sourceAula?.aula_ia_activity;
      if (dbActivity && typeof dbActivity === 'object') {
        setActivityByPackage((prev) => {
          let changed = false;
          const next = { ...prev };
          Object.entries(dbActivity).forEach(([pkgId, remoteAct]) => {
            if (!remoteAct || typeof remoteAct !== 'object') return;
            const localAct = prev[pkgId];
            const remoteAttempts = remoteAct.attempts?.length || 0;
            const localAttempts = localAct?.attempts?.length || 0;
            const remoteArchived = remoteAct.archivedAttempts?.length || 0;
            const localArchived = localAct?.archivedAttempts?.length || 0;
            const remoteTs = Date.parse(remoteAct.lastInteractionAt || '') || 0;
            const localTs = Date.parse(localAct?.lastInteractionAt || '') || 0;
            const remoteWasReset = remoteArchived > localArchived;
            const remoteIsRicherOrNewer =
              remoteAttempts > localAttempts ||
              (remoteAttempts === localAttempts && remoteTs > localTs);
            if (!localAct || remoteWasReset || remoteIsRicherOrNewer) {
              next[pkgId] = remoteAct;
              changed = true;
            }
          });
          if (changed) persistActivity(next);
          return changed ? next : prev;
        });
      }
    },
    [persistPackages, persistActivity, persistAnalysis]
  );

  // Alias retrocompatible para consumidores en transición
  const hydrateFromPiarRecord = hydrateFromStudentRecord;

  // Hidratar automáticamente desde public.students cada vez que cambie la lista de estudiantes
  useEffect(() => {
    if (!Array.isArray(students) || students.length === 0) return;
    students.forEach((student) => {
      if (student?.id && student?.aula_data && Object.keys(student.aula_data).length > 0) {
        hydrateFromStudentRecord(student);
      }
    });
  }, [students, hydrateFromStudentRecord]);

  // Analiza bajo demanda el perfil/expediente del estudiante con el Agente IA y guarda en students.aula_data
  const analyzeStudentPiar = useCallback(
    async (studentOrPiar, latestLinkedPiar = null, { onProgress = null } = {}) => {
      const studentId = resolveStudentId(studentOrPiar);
      if (!studentId) return null;
      const analysis = await analyzeStudentPiarWithGemini(studentOrPiar, latestLinkedPiar, {
        onProgress
      });
      setPiarAnalysisByStudent((prev) => {
        const next = { ...prev, [studentId]: analysis };
        persistAnalysis(next);
        return next;
      });
      syncStudentAnalysisToDatabase(studentId, analysis);
      return analysis;
    },
    [persistAnalysis, syncStudentAnalysisToDatabase]
  );

  // Consulta fresca directa desde public.students para ver actividad e intentos en tiempo real sin recargar la página
  const refreshActivityFromCloud = useCallback(
    async (studentId) => {
      if (!isPersistedStudentId(studentId)) {
        return false;
      }
      try {
        const { data, error } = await supabase
          .from('students')
          .select('aula_ia_activity:aula_data->aula_ia_activity')
          .eq('id', studentId)
          .single();

        if (error || !data) return false;

        const dbActivity = data.aula_ia_activity;
        if (dbActivity && typeof dbActivity === 'object') {
          setActivityByPackage((prev) => {
            const next = { ...prev };
            let changed = false;
            Object.entries(dbActivity).forEach(([pkgId, remoteAct]) => {
              if (!remoteAct || typeof remoteAct !== 'object') return;
              const prevJson = JSON.stringify(prev[pkgId] || null);
              const nextJson = JSON.stringify(remoteAct);
              if (prevJson !== nextJson) {
                next[pkgId] = remoteAct;
                changed = true;
              }
            });
            if (changed) persistActivity(next);
            return changed ? next : prev;
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    [persistActivity]
  );

  // Hidrata paquetes publicados y actividad directamente desde el inicio de sesión del estudiante
  const hydrateFromStudentLogin = useCallback(
    ({ studentId, piarId, publishedPackages = [], activityMap = {} }) => {
      const targetId = studentId || piarId;
      if (!targetId) return;
      if (Array.isArray(publishedPackages)) {
        setPackagesByStudent((prev) => {
          const next = { ...prev, [targetId]: publishedPackages };
          persistPackages(next);
          return next;
        });
      }
      if (activityMap && typeof activityMap === 'object') {
        setActivityByPackage((prev) => {
          const next = { ...prev };
          let changed = false;
          Object.entries(activityMap).forEach(([pkgId, remoteAct]) => {
            if (!remoteAct || typeof remoteAct !== 'object') return;
            const localAct = prev[pkgId];
            const remoteAttempts = remoteAct.attempts?.length || 0;
            const localAttempts = localAct?.attempts?.length || 0;
            const remoteArchived = remoteAct.archivedAttempts?.length || 0;
            const localArchived = localAct?.archivedAttempts?.length || 0;
            const remoteTs = Date.parse(remoteAct.lastInteractionAt || '') || 0;
            const localTs = Date.parse(localAct?.lastInteractionAt || '') || 0;
            const remoteWasReset = remoteArchived > localArchived;
            const remoteIsRicherOrNewer =
              remoteAttempts > localAttempts ||
              (remoteAttempts === localAttempts && remoteTs > localTs);
            if (!localAct || remoteWasReset || remoteIsRicherOrNewer) {
              next[pkgId] = remoteAct;
              changed = true;
            }
          });
          if (changed) persistActivity(next);
          return changed ? next : prev;
        });
      }
    },
    [persistPackages, persistActivity]
  );

  // Purgar cualquier paquete semilla antiguo que haya quedado en memoria antes de este flujo
  useEffect(() => {
    setPackagesByStudent((prev) => {
      let changed = false;
      const next = {};
      Object.entries(prev).forEach(([studentId, list]) => {
        const filtered = (Array.isArray(list) ? list : []).filter(
          (p) => p.topic !== 'Tablas de Frecuencia e Interpretación de Datos'
        );
        if (filtered.length !== (Array.isArray(list) ? list.length : 0)) {
          changed = true;
        }
        if (filtered.length > 0) {
          next[studentId] = filtered;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  // Crear un nuevo paquete adaptativo con Gemini API para un estudiante (en borrador hasta que el docente lo supervise y publique)
  const createAdaptivePackage = useCallback(
    async ({
      piar,
      latestPiar = null,
      subject,
      topic,
      carenciaObservada,
      teacherNotes,
      evidenceImageBase64,
      studyDocument = null,
      maxAttempts,
      publishImmediately = false,
      onProgress = null
    }) => {
      const newPkg = await generateAdaptivePackageWithGemini({
        piar,
        latestPiar,
        subject,
        topic,
        carenciaObservada,
        teacherNotes,
        evidenceImageBase64,
        studyDocument,
        maxAttempts,
        onProgress
      });
      newPkg.status = publishImmediately ? 'published' : 'draft';
      // Verificar en YouTube que el video asignado realmente funcione antes de entregarlo
      onProgress?.('Verificando video reproducible en YouTube para el estudiante...');
      newPkg.youtubeVideo = await ensureVerifiedPackageYoutube(
        newPkg.youtubeVideo,
        newPkg.subject || subject,
        newPkg.topic || topic,
        onProgress
      );

      const targetStudentId = resolveStudentId(piar);
      const initialAct = createInitialActivityState();

      setPackagesByStudent((prev) => {
        const list = (prev[targetStudentId] || []).filter((p) => p.subject !== newPkg.subject);
        const updatedList = [newPkg, ...list];
        const next = { ...prev, [targetStudentId]: updatedList };
        persistPackages(next);
        syncStudentPackagesToDatabase(targetStudentId, updatedList);
        return next;
      });

      setActivityByPackage((prev) => {
        const next = { ...prev, [newPkg.id]: initialAct };
        persistActivity(next);
        return next;
      });

      return newPkg;
    },
    [persistPackages, persistActivity, syncStudentPackagesToDatabase]
  );

  const togglePackagePublishStatus = useCallback(
    (studentId, packageId, studentObj = null) => {
      const targetId = resolveStudentId(studentObj) || studentId;
      if (!targetId) return;
      setPackagesByStudent((prev) => {
        const list = prev[targetId] || [];
        const updated = list.map((pkg) => {
          if (pkg.id !== packageId) return pkg;
          const nextStatus = pkg.status === 'published' ? 'draft' : 'published';
          return {
            ...pkg,
            status: nextStatus,
            publishedAt: nextStatus === 'published' ? new Date().toISOString() : pkg.publishedAt
          };
        });
        const next = { ...prev, [targetId]: updated };
        persistPackages(next);
        syncStudentPackagesToDatabase(targetId, updated);
        return next;
      });
    },
    [persistPackages, syncStudentPackagesToDatabase]
  );

  const deleteAdaptivePackage = useCallback(
    (studentId, packageId, studentObj = null) => {
      const targetId = resolveStudentId(studentObj) || studentId;
      if (!targetId || !packageId) return;
      deletedPackageIdsRef.current.add(packageId);

      setPackagesByStudent((prev) => {
        const list = prev[targetId] || [];
        const updated = list.filter((pkg) => pkg.id !== packageId);
        const next = { ...prev, [targetId]: updated };
        persistPackages(next);
        syncStudentPackagesToDatabase(targetId, updated);
        return next;
      });

      setActivityByPackage((prev) => {
        if (!prev[packageId]) return prev;
        const next = { ...prev };
        delete next[packageId];
        persistActivity(next);
        return next;
      });

      try {
        window.localStorage.removeItem(`piar_slide_mastery_${packageId}`);
        window.localStorage.removeItem(`piar_slide_embed_${packageId}`);
      } catch {
        // Ignorar restricciones de almacenamiento
      }
    },
    [persistPackages, persistActivity, syncStudentPackagesToDatabase]
  );

  // Actualizar enlace de video YouTube en un paquete existente (sin alojar video en el servidor)
  const updatePackageYoutubeVideo = useCallback(
    (studentId, packageId, youtubeUrl, customTitle = '', studentObj = null) => {
      const videoId = extractYoutubeVideoId(youtubeUrl);
      const targetId = resolveStudentId(studentObj) || studentId;
      if (!targetId || !packageId || !videoId) return false;

      setPackagesByStudent((prev) => {
        const list = prev[targetId] || [];
        const updated = list.map((pkg) => {
          if (pkg.id !== packageId) return pkg;
          const prevYt = pkg.youtubeVideo || {};
          return {
            ...pkg,
            youtubeVideo: {
              ...prevYt,
              videoId,
              title: customTitle?.trim() || prevYt.title || `Video de Apoyo · ${pkg.subject}`,
              channelTitle: customTitle?.trim() ? 'Enlace verificado por el docente' : (prevYt.channelTitle || 'YouTube Educativo'),
              customUrl: youtubeUrl?.trim() || `https://www.youtube.com/watch?v=${videoId}`,
              updatedAt: new Date().toISOString()
            }
          };
        });
        const next = { ...prev, [targetId]: updated };
        persistPackages(next);
        syncStudentPackagesToDatabase(targetId, updated);
        return next;
      });

      return true;
    },
    [persistPackages, syncStudentPackagesToDatabase]
  );

  // Telemetría 1: Diapositivas
  const recordSlideTelemetry = useCallback(
    (packageId, slideStep, addedSeconds = 4) => {
      if (!packageId) return;
      setActivityByPackage((prev) => {
        const current = prev[packageId] || createInitialActivityState();
        const viewedSet = new Set(current.slidesViewed || []);
        viewedSet.add(slideStep);
        const updated = {
          ...current,
          slidesViewed: Array.from(viewedSet).sort((a, b) => a - b),
          slidesTimeSec: (current.slidesTimeSec || 0) + addedSeconds,
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        syncActivityIfStudent(packageId, updated);
        return next;
      });
    },
    [persistActivity, syncActivityIfStudent]
  );

  // Telemetría 2: Cápsula de Audio
  const recordAudioTelemetry = useCallback(
    (packageId, { incrementPlay = false, progressPercent = 0, addedSeconds = 0, completed = false }) => {
      if (!packageId) return;
      setActivityByPackage((prev) => {
        const current = prev[packageId] || createInitialActivityState();
        const maxPct = Math.min(100, Math.max(current.audioMaxPercent || 0, Math.round(progressPercent)));
        const updated = {
          ...current,
          audioPlayCount: (current.audioPlayCount || 0) + (incrementPlay ? 1 : 0),
          audioMaxPercent: completed ? 100 : maxPct,
          audioCompleted: Boolean(current.audioCompleted || completed || maxPct >= 95),
          audioListeningSec: (current.audioListeningSec || 0) + addedSeconds,
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        syncActivityIfStudent(packageId, updated);
        return next;
      });
    },
    [persistActivity, syncActivityIfStudent]
  );

  // Telemetría 3: Video / Guía Paso a Paso
  const recordVideoTelemetry = useCallback(
    (packageId, { incrementPlay = false, sceneNumber = null, totalScenes = 4, addedSeconds = 0, completed = false }) => {
      if (!packageId) return;
      setActivityByPackage((prev) => {
        const current = prev[packageId] || createInitialActivityState();
        const scenesSet = new Set(current.videoScenesViewed || []);
        if (sceneNumber) scenesSet.add(sceneNumber);
        const scenesArr = Array.from(scenesSet).sort((a, b) => a - b);
        const calculatedPct = Math.min(100, Math.round((scenesArr.length / Math.max(1, totalScenes)) * 100));
        const maxPct = Math.max(current.videoMaxPercent || 0, calculatedPct);

        const updated = {
          ...current,
          videoPlayCount: (current.videoPlayCount || 0) + (incrementPlay ? 1 : 0),
          videoScenesViewed: scenesArr,
          videoMaxPercent: completed ? 100 : maxPct,
          videoCompleted: Boolean(current.videoCompleted || completed || maxPct >= 100),
          videoWatchSec: (current.videoWatchSec || 0) + addedSeconds,
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        syncActivityIfStudent(packageId, updated);
        return next;
      });
    },
    [persistActivity, syncActivityIfStudent]
  );

  // Telemetría 3.5: Infografía Nativa Interactiva
  const markInfographicViewed = useCallback(
    (packageId) => {
      if (!packageId) return;
      setActivityByPackage((prev) => {
        const current = prev[packageId] || createInitialActivityState();
        if (current.infographicViewed) return prev;
        const updated = {
          ...current,
          infographicViewed: true,
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        syncActivityIfStudent(packageId, updated);
        return next;
      });
    },
    [persistActivity, syncActivityIfStudent]
  );

  // Telemetría 4: Juegos Didácticos Interactivos (realización + calificación por juego para el docente)
  const recordGameTelemetry = useCallback(
    (
      packageId,
      {
        gameId = null,
        gameLabel = '',
        totalGames = 4,
        addedSeconds = 5,
        completed = false,
        score = null,
        total = null
      } = {}
    ) => {
      if (!packageId) return;
      setActivityByPackage((prev) => {
        const current = prev[packageId] || createInitialActivityState();
        const completedSet = new Set(current.gamesCompleted || []);
        if (completed && gameId) completedSet.add(gameId);
        const completedArr = Array.from(completedSet);
        const calculatedPct = Math.min(
          100,
          Math.round((completedArr.length / Math.max(1, totalGames)) * 100)
        );
        const maxPct = Math.max(current.gamesMaxPercent || 0, calculatedPct);

        const nextScores = { ...(current.gamesScores || {}) };
        if (gameId && typeof score === 'number' && typeof total === 'number' && total > 0) {
          nextScores[gameId] = {
            label: gameLabel || nextScores[gameId]?.label || gameId,
            score,
            total,
            percentage: Math.min(100, Math.max(0, Math.round((score / total) * 100))),
            updatedAt: new Date().toISOString()
          };
        }

        const updated = {
          ...current,
          gamesCompleted: completedArr,
          gamesScores: nextScores,
          gamesPlayCount: (current.gamesPlayCount || 0) + 1,
          gamesMaxPercent: maxPct,
          gamesTimeSec: (current.gamesTimeSec || 0) + addedSeconds,
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        syncActivityIfStudent(packageId, updated);
        return next;
      });
    },
    [persistActivity, syncActivityIfStudent]
  );

  // Evaluación Multi-Intento: Registrar un nuevo intento del estudiante
  const submitQuizAttempt = useCallback(
    (pkg, selectedAnswers, durationSec = 45) => {
      if (!pkg?.id) return null;
      const questions = pkg.quizQuestions || [];
      const totalQuestions = questions.length || 1;
      let score = 0;
      const failedQuestionIds = [];
      const failedSkills = [];

      questions.forEach((q, idx) => {
        const chosen = selectedAnswers[idx];
        if (chosen === q.correctIndex) {
          score += 1;
        } else {
          failedQuestionIds.push(q.id || `q${idx + 1}`);
          failedSkills.push(q.skillTag || `Pregunta ${idx + 1}`);
        }
      });

      const percentage = Math.round((score / totalQuestions) * 100);
      const gradeScale5 = computeGradeScale5(score, totalQuestions);
      const pointsPerQuestion = getQuestionPointValue(totalQuestions);
      const currentAct = activityByPackage[pkg.id] || createInitialActivityState();
      const totalSlides = pkg.slides?.length || 5;
      const slidesPercent = Math.min(
        100,
        Math.round(((currentAct.slidesViewed?.length || 0) / totalSlides) * 100)
      );

      const newAttempt = {
        attemptNumber: (currentAct.attempts?.length || 0) + 1,
        timestamp: new Date().toISOString(),
        durationSec,
        score,
        totalQuestions,
        percentage,
        gradeScale5,
        pointsPerQuestion,
        answers: { ...selectedAnswers },
        failedQuestionIds,
        failedSkills,
        mediaSnapshot: {
          slidesPercent,
          audioPercent: currentAct.audioMaxPercent || 0,
          audioPlayCount: currentAct.audioPlayCount || 0,
          videoPercent: currentAct.videoMaxPercent || 0,
          videoPlayCount: currentAct.videoPlayCount || 0,
          gamesPercent: currentAct.gamesMaxPercent || 0
        }
      };

      setActivityByPackage((prev) => {
        const curr = prev[pkg.id] || createInitialActivityState();
        const updated = {
          ...curr,
          attempts: [...(curr.attempts || []), newAttempt],
          lastInteractionAt: new Date().toISOString()
        };
        const next = { ...prev, [pkg.id]: updated };
        persistActivity(next);
        syncActivityIfStudent(pkg.id, updated);
        return next;
      });

      return newAttempt;
    },
    [activityByPackage, persistActivity, syncActivityIfStudent]
  );

  const grantExtraAttemptForPackage = useCallback(
    async (studentId, packageId, studentObj = null) => {
      const targetId = resolveStudentId(studentObj) || studentId;
      if (!targetId || !packageId) return;
      let updatedList = null;

      setPackagesByStudent((prev) => {
        const list = prev[targetId] || [];
        updatedList = list.map((pkg) => {
          if (pkg.id !== packageId) return pkg;
          return {
            ...pkg,
            maxAttempts: (Number(pkg.maxAttempts) || 3) + 1
          };
        });
        const next = { ...prev, [targetId]: updatedList };
        persistPackages(next);
        return next;
      });

      if (Array.isArray(updatedList)) {
        await syncStudentPackagesToDatabase(targetId, updatedList);
      }
    },
    [persistPackages, syncStudentPackagesToDatabase]
  );

  const resetAttemptsForPackage = useCallback(
    async (packageId, studentObj = null) => {
      if (!packageId) return;
      const existing = activityByPackage[packageId] || createInitialActivityState();
      const nowIso = new Date().toISOString();
      // Archivar los intentos actuales como historial antes de devolver los intentos al estudiante
      const archived = [
        ...(Array.isArray(existing.archivedAttempts) ? existing.archivedAttempts : []),
        ...(Array.isArray(existing.attempts) ? existing.attempts : []).map((a) => ({
          ...a,
          archivedAt: nowIso
        }))
      ].slice(-30);
      const updated = {
        ...existing,
        archivedAttempts: archived,
        attempts: [],
        lastInteractionAt: nowIso
      };

      setActivityByPackage((prev) => {
        const next = { ...prev, [packageId]: updated };
        persistActivity(next);
        return next;
      });

      const targetStudentId = resolveStudentId(studentObj);
      if (isPersistedStudentId(targetStudentId)) {
        try {
          // Construir el mapa completo de actividad del estudiante para no sobreescribir otros paquetes al hacer merge top-level en aula_data
          const studentPkgs = packagesByStudent[targetStudentId] || [];
          const studentActivityMap = {};
          studentPkgs.forEach((p) => {
            if (p?.id && activityByPackage[p.id]) {
              studentActivityMap[p.id] = activityByPackage[p.id];
            }
          });
          studentActivityMap[packageId] = updated;

          await supabase.rpc('merge_student_data', {
            p_student_id: targetStudentId,
            p_aula_data: {
              aula_ia_activity: studentActivityMap
            }
          });
        } catch (err) {
          console.warn('[AulaIaContext] Error sincronizando reinicio de intentos:', err);
        }
      }
    },
    [activityByPackage, packagesByStudent, persistActivity]
  );

  return (
    <AulaIaContext.Provider
      value={{
        ready,
        aulaStudentId,
        setAulaStudentId,
        activeAulaStudent,
        packagesByStudent,
        activityByPackage,
        piarAnalysisByStudent,
        courseDocsByKey,
        teacherCourses,
        createTeacherCourse,
        updateTeacherCourse,
        deleteTeacherCourse,
        saveTeacherCourseMaterial,
        removeTeacherCourseMaterial,
        toggleTeacherCourseUnitUnlock,
        setTeacherCourseCorteUnlock,
        analyzeTeacherCourseMaterial,
        resolveStudentCourseMaterials,
        saveCourseStudyDocument,
        removeCourseStudyDocument,
        toggleCourseUnitUnlock,
        setCorteUnitsUnlock,
        analyzeCourseStudyDocument,
        getCourseMaterialsBucket,
        hydrateFromStudentRecord,
        hydrateFromPiarRecord,
        hydrateFromStudentLogin,
        refreshActivityFromCloud,
        analyzeStudentPiar,
        createAdaptivePackage,
        togglePackagePublishStatus,
        deleteAdaptivePackage,
        updatePackageYoutubeVideo,
        recordSlideTelemetry,
        recordAudioTelemetry,
        recordVideoTelemetry,
        markInfographicViewed,
        recordGameTelemetry,
        submitQuizAttempt,
        grantExtraAttemptForPackage,
        resetAttemptsForPackage
      }}
    >
      {children}
    </AulaIaContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export const useAulaIa = () => useContext(AulaIaContext);

