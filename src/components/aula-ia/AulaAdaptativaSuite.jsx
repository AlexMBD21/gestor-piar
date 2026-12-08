import { useState, useEffect, useRef, useMemo } from 'react';
import { usePiar } from '../../context/PiarContext';
import { useAulaIa } from '../../context/AulaIaContext';
import { supabase } from '../../lib/supabaseClient';
import {
  extractStudentPedagogicalProfile,
  computePiarAnalysisFingerprint
} from '../../lib/piarAiEngine';
import { getScoreTone, computePackageMetrics } from '../../lib/aulaProgress';
import StudentAdaptivePortal from './portal/StudentAdaptivePortal';
import TeacherTelemetryAnalytics from './studio/TeacherTelemetryAnalytics';
import StudentAccessModal from './shared/StudentAccessModal';
import StudioPiarCard from './studio/StudioPiarCard';
import PackageAccordionList from './studio/PackageAccordionList';
import SubjectDock from './studio/SubjectDock';
import ConfirmModal from '../ui/ConfirmModal';
import AulaStudentModal from './students/AulaStudentModal';
import AulaStudentsDashboard from './students/AulaStudentsDashboard';
import OriginFilterSwitch from './studio/OriginFilterSwitch';
import {
  AulaMirrorSkeleton,
  AulaAnalyticsSkeleton,
  AulaStudioSkeleton
} from './shared/AulaSkeletons';
import CustomSelect from '../ui/CustomSelect';
import { getStudentCredential } from '../../lib/studentAccessService';
import { runViewTransition, animateStaggerIn } from '../../lib/motionCraft';
import {
  STUDENT_AREAS,
  getStudentArea,
  buildStudentSelectOption
} from '../../lib/studentUtils';
import { buildCourseDocKey } from '../../lib/studyDocumentUtils';

const AULA_ACTIVE_AREA_STORAGE_KEY = 'aula_ia_active_area';

function loadInitialActiveArea() {
  try {
    const saved = window.sessionStorage.getItem(AULA_ACTIVE_AREA_STORAGE_KEY);
    if (saved === STUDENT_AREAS.UNIVERSITY || saved === STUDENT_AREAS.SCHOOL) {
      return saved;
    }
  } catch {
    // Ignorar restricciones de almacenamiento
  }
  return STUDENT_AREAS.SCHOOL;
}

function getLatestPiarForStudent(piarsList) {
  if (!Array.isArray(piarsList) || piarsList.length === 0) return null;
  const activeOnly = piarsList.filter((p) => (p.status || 'active') === 'active');
  const pool = activeOnly.length > 0 ? activeOnly : piarsList;
  return [...pool].sort((a, b) => {
    const tsA = Date.parse(a.updated_at || a.created_at || '') || 0;
    const tsB = Date.parse(b.updated_at || b.created_at || '') || 0;
    return tsB - tsA;
  })[0];
}

export default function AulaAdaptativaSuite({
  activeSubTab = 'ia-studio',
  setActiveSubTab,
  showToast
}) {
  const {
    students,
    loading: studentsLoading,
    createStudent,
    updateStudent,
    deleteStudent,
    getPiarsForStudent
  } = usePiar();
  const {
    ready: aulaReady,
    aulaStudentId,
    setAulaStudentId,
    activeAulaStudent,
    packagesByStudent,
    activityByPackage,
    piarAnalysisByStudent,
    courseDocsByKey,
    saveCourseStudyDocument,
    removeCourseStudyDocument,
    analyzeCourseStudyDocument,
    hydrateFromPiarRecord,
    refreshActivityFromCloud,
    analyzeStudentPiar,
    createAdaptivePackage,
    togglePackagePublishStatus,
    deleteAdaptivePackage
  } = useAulaIa();

  const [activeArea, setActiveArea] = useState(loadInitialActiveArea);

  const schoolStudents = useMemo(
    () => students.filter((s) => getStudentArea(s) === STUDENT_AREAS.SCHOOL),
    [students]
  );
  const universityStudents = useMemo(
    () => students.filter((s) => getStudentArea(s) === STUDENT_AREAS.UNIVERSITY),
    [students]
  );
  const areaStudents = activeArea === STUDENT_AREAS.UNIVERSITY ? universityStudents : schoolStudents;
  const areaCounts = useMemo(
    () => ({
      school: schoolStudents.length,
      university: universityStudents.length
    }),
    [schoolStudents.length, universityStudents.length]
  );

  // Aislamiento estricto por área: solo expone el estudiante si pertenece al área activa
  const activeStudent = useMemo(() => {
    if (!activeAulaStudent) return null;
    return getStudentArea(activeAulaStudent) === activeArea ? activeAulaStudent : null;
  }, [activeAulaStudent, activeArea]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(AULA_ACTIVE_AREA_STORAGE_KEY, activeArea);
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [activeArea]);

  // Si el estudiante guardado ya no existe en la lista global de students, limpiar
  useEffect(() => {
    if (studentsLoading || !aulaStudentId) return;
    const existsInList = students.some((s) => s.id === aulaStudentId);
    if (!existsInList) {
      setAulaStudentId(null);
    }
  }, [studentsLoading, aulaStudentId, students, setAulaStudentId]);

  const studentPackages = activeStudent?.id ? packagesByStudent[activeStudent.id] || [] : [];
  const [selectedPkgId, setSelectedPkgId] = useState(() => {
    try {
      return sessionStorage.getItem('aula_ia_selected_pkg_id') || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (selectedPkgId) {
        sessionStorage.setItem('aula_ia_selected_pkg_id', String(selectedPkgId));
      } else {
        sessionStorage.removeItem('aula_ia_selected_pkg_id');
      }
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [selectedPkgId]);

  const [expandedPkgId, setExpandedPkgId] = useState(null);
  const [pendingDeletePkg, setPendingDeletePkg] = useState(null);
  const [pendingDeleteStudent, setPendingDeleteStudent] = useState(null);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [studentModalState, setStudentModalState] = useState({
    isOpen: false,
    initialArea: STUDENT_AREAS.SCHOOL,
    editingStudent: null,
    initialStep: 1
  });
  const [studentAccessMeta, setStudentAccessMeta] = useState(null);
  const [isLoadingAccess, setIsLoadingAccess] = useState(false);

  const studentSelectOptions = useMemo(
    () => areaStudents.map((s) => buildStudentSelectOption(s, { includeGroup: false })).filter(Boolean),
    [areaStudents]
  );

  const handleChangeActiveArea = (nextArea) => {
    const normalized =
      nextArea === STUDENT_AREAS.UNIVERSITY ? STUDENT_AREAS.UNIVERSITY : STUDENT_AREAS.SCHOOL;
    if (normalized === activeArea) return;

    runViewTransition(() => {
      setActiveArea(normalized);
      const nextList = normalized === STUDENT_AREAS.UNIVERSITY ? universityStudents : schoolStudents;
      if (nextList.length > 0) {
        if (!activeAulaStudent || getStudentArea(activeAulaStudent) !== normalized) {
          setAulaStudentId(nextList[0].id);
        }
      } else {
        setAulaStudentId(null);
      }
    });
  };

  const openCreateStudentModal = (areaForModal = activeArea) => {
    const resolvedArea =
      areaForModal === STUDENT_AREAS.UNIVERSITY ? STUDENT_AREAS.UNIVERSITY : STUDENT_AREAS.SCHOOL;
    setStudentModalState({
      isOpen: true,
      initialArea: resolvedArea,
      editingStudent: null,
      initialStep: 1
    });
  };

  const openEditStudentModal = (targetStudent = activeStudent, initialStep = 1) => {
    if (!targetStudent?.id) return;
    setStudentModalState({
      isOpen: true,
      initialArea: getStudentArea(targetStudent),
      editingStudent: targetStudent,
      initialStep
    });
  };

  const closeStudentModal = () => {
    setStudentModalState((prev) => ({
      ...prev,
      isOpen: false,
      editingStudent: null,
      initialStep: 1
    }));
  };

  const handleSaveStudent = async ({ area, formState }, editingRecord) => {
    if (editingRecord?.id) {
      const updated = await updateStudent(editingRecord.id, formState);
      if (updated?.error) return updated;
      if (showToast) {
        const label = updated?.full_name || `${formState.nombres} ${formState.apellidos}`.trim();
        showToast(`Perfil de ${label} actualizado correctamente.`);
      }
      return updated;
    }

    const created = await createStudent({ area, formState });
    if (created?.error) return created;
    if (created?.id) {
      const createdArea = getStudentArea(created);
      setActiveArea(createdArea);
      setAulaStudentId(created.id);
      if (showToast) {
        const areaText = createdArea === STUDENT_AREAS.UNIVERSITY ? 'Universidad' : 'Colegio';
        showToast(
          `Estudiante ${created.full_name} registrado en ${areaText} (Aula IA).`
        );
      }
    }
    return created;
  };

  const handleConfirmDeleteStudent = async () => {
    if (!pendingDeleteStudent?.id) return;
    const target = pendingDeleteStudent;
    setPendingDeleteStudent(null);
    const result = await deleteStudent(target.id);
    if (result?.ok === false) {
      if (showToast) {
        showToast(
          result.error ||
            'No tienes permiso para eliminar este estudiante (solo su creador o el SuperAdmin pueden eliminarlo).',
          'danger'
        );
      }
      return;
    }
    if (aulaStudentId === target.id) {
      setAulaStudentId(null);
    }
    if (showToast) {
      showToast(
        `Estudiante ${target.full_name || target.nombre} eliminado junto con sus datos asociados.`,
        'danger'
      );
    }
  };

  const handleOpenStudentInStudio = (student) => {
    if (!student?.id) return;
    const targetArea = getStudentArea(student);
    setActiveArea(targetArea);
    setAulaStudentId(student.id);
    if (setActiveSubTab) {
      runViewTransition(() => setActiveSubTab('ia-studio'));
    }
    if (showToast) {
      showToast(`Abriendo Estudio Docente IA de ${student.full_name || student.nombre}.`);
    }
  };

  const currentPkg =
    studentPackages.find((p) => p.id === selectedPkgId) || studentPackages[0] || null;
  const currentActivity = currentPkg?.id ? activityByPackage[currentPkg.id] : null;

  const linkedPiars = useMemo(
    () => (activeStudent?.id && getPiarsForStudent ? getPiarsForStudent(activeStudent.id) : []),
    [activeStudent?.id, getPiarsForStudent]
  );
  const latestLinkedPiar = useMemo(
    () => getLatestPiarForStudent(linkedPiars),
    [linkedPiars]
  );

  const hasDuaProfile = useMemo(() => {
    const pd = activeStudent?.profile_data;
    if (!pd || typeof pd !== 'object') return false;
    return Boolean(
      pd.estiloAprendizaje?.trim() ||
        pd.fortalezas?.trim() ||
        pd.necesidadesApoyo?.trim() ||
        pd.acuerdosAcompanamiento?.trim()
    );
  }, [activeStudent]);

  const profile = useMemo(
    () => (activeStudent ? extractStudentPedagogicalProfile(activeStudent, latestLinkedPiar) : null),
    [activeStudent, latestLinkedPiar]
  );

  const detectedAreas = useMemo(() => {
    if (profile?.ajustesPorArea?.length > 0) {
      const seenCounts = {};
      return profile.ajustesPorArea.map((a) => {
        const baseLabel =
          a.asignatura && a.asignatura !== a.area ? `${a.area} (${a.asignatura})` : a.area;
        seenCounts[baseLabel] = (seenCounts[baseLabel] || 0) + 1;
        const displayArea =
          seenCounts[baseLabel] > 1 ? `${baseLabel} #${seenCounts[baseLabel]}` : baseLabel;
        return {
          ...a,
          displayArea
        };
      });
    }
    return [
      {
        area: 'Matemáticas',
        displayArea: 'Matemáticas',
        asignatura: 'Pensamiento Numérico y Espacial',
        objetivos: 'Resolver problemas cotidianos paso a paso con apoyo visual.',
        barreras: 'Sobrecarga en memoria de trabajo ante instrucciones extensas sin apoyo gráfico.',
        ajustes: 'Fragmentación en micro-pasos visuales, audio-guía y retroalimentación formativa.',
        evaluacion: 'Evaluación por micro-retos con hasta 3 intentos y pistas de andamiaje.',
        carenciaDetectadaPorIa: 'Atención Sostenida y Secuenciación Ejecutiva',
        temaExtraidoPorIa: 'Resolución de Problemas Paso a Paso con Apoyo Visual'
      }
    ];
  }, [profile]);

  const [selectedAreaIndex, setSelectedAreaIndex] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState('');
  const [isAnalyzingPiar, setIsAnalyzingPiar] = useState(false);
  const [isAnalyzingCourseDoc, setIsAnalyzingCourseDoc] = useState(false);
  const studioFlowRef = useRef(null);
  const resultsSectionRef = useRef(null);

  const currentPiarFingerprint = useMemo(
    () =>
      activeStudent ? computePiarAnalysisFingerprint(activeStudent, latestLinkedPiar) : null,
    [activeStudent, latestLinkedPiar]
  );
  const studentAnalysis = activeStudent?.id ? piarAnalysisByStudent[activeStudent.id] || null : null;
  const isAnalysisStale = Boolean(
    studentAnalysis?.fingerprint &&
      currentPiarFingerprint &&
      studentAnalysis.fingerprint !== currentPiarFingerprint
  );

  useEffect(() => {
    setSelectedAreaIndex(0);
    setExpandedPkgId(null);
    setPendingDeletePkg(null);
    setShowAccessModal(false);
    let mounted = true;
    if (activeStudent) {
      hydrateFromPiarRecord(activeStudent);
      setIsLoadingAccess(true);
      getStudentCredential(activeStudent.id)
        .then((cred) => {
          if (mounted) setStudentAccessMeta(cred);
        })
        .finally(() => {
          if (mounted) setIsLoadingAccess(false);
        });
    } else {
      setStudentAccessMeta(null);
      setIsLoadingAccess(false);
    }
    return () => {
      mounted = false;
    };
  }, [activeStudent, hydrateFromPiarRecord]);

  useEffect(() => {
    if (activeSubTab !== 'ia-studio' || !studioFlowRef.current) return undefined;
    return animateStaggerIn(
      studioFlowRef.current,
      '.aia-studio-main-card, .aia-collapsible-pkg-card',
      {
        y: 8,
        duration: 0.32,
        stagger: 0.045
      }
    );
  }, [activeSubTab, activeStudent?.id]);

  // Sincronización automática de Telemetría e Intentos cuando el docente observa "Intentos y Telemetría"
  useEffect(() => {
    if (activeSubTab !== 'ia-analytics' || !activeStudent?.id) return undefined;

    const runSync = async () => {
      await refreshActivityFromCloud(activeStudent.id);
    };

    const runSyncIfVisible = () => {
      if (document.visibilityState === 'visible') runSync();
    };

    runSync();

    const intervalId = setInterval(runSyncIfVisible, 8000);
    document.addEventListener('visibilitychange', runSyncIfVisible);
    const channel = supabase
      .channel(`student-telemetry-${activeStudent.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'students',
          filter: `id=eq.${activeStudent.id}`
        },
        () => {
          runSync();
        }
      )
      .subscribe();

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', runSyncIfVisible);
      supabase.removeChannel(channel);
    };
  }, [activeSubTab, activeStudent?.id, refreshActivityFromCloud]);

  const handleConfirmDeletePackage = () => {
    if (!pendingDeletePkg || !activeStudent?.id) return;
    const deleted = pendingDeletePkg;
    deleteAdaptivePackage(activeStudent.id, deleted.id, activeStudent);
    if (selectedPkgId === deleted.id) setSelectedPkgId(null);
    if (expandedPkgId === deleted.id) setExpandedPkgId(null);
    setPendingDeletePkg(null);
    if (showToast) {
      showToast(`Material de ${deleted.subject} eliminado correctamente.`);
    }
  };

  if (studentsLoading && students.length === 0) {
    if (activeSubTab === 'ia-mirror') return <AulaMirrorSkeleton />;
    if (activeSubTab === 'ia-analytics') return <AulaAnalyticsSkeleton />;
    return <AulaStudioSkeleton />;
  }

  const pendingDeletePiarsCount =
    pendingDeleteStudent?.id && getPiarsForStudent
      ? getPiarsForStudent(pendingDeleteStudent.id).length
      : 0;
  const pendingDeletePackagesCount = pendingDeleteStudent?.id
    ? (packagesByStudent[pendingDeleteStudent.id] || []).length
    : 0;

  // SUB-VISTA 0: DIRECTORIO DE ESTUDIANTES (COLEGIO | UNIVERSIDAD)
  if (activeSubTab === 'ia-university') {
    return (
      <>
        <AulaStudentsDashboard
          activeArea={activeArea}
          onChangeArea={handleChangeActiveArea}
          students={areaStudents}
          areaCounts={areaCounts}
          activeStudentId={activeStudent?.id || null}
          packagesByStudent={packagesByStudent}
          getPiarsForStudent={getPiarsForStudent}
          onOpenCreate={openCreateStudentModal}
          onOpenEdit={(student, step = 1) => openEditStudentModal(student, step)}
          onRequestDelete={setPendingDeleteStudent}
          onSelectForStudio={handleOpenStudentInStudio}
        />

        <AulaStudentModal
          isOpen={studentModalState.isOpen}
          onClose={closeStudentModal}
          initialArea={studentModalState.initialArea}
          editingStudent={studentModalState.editingStudent}
          initialStep={studentModalState.initialStep}
          onSave={handleSaveStudent}
        />

        <ConfirmModal
          isOpen={Boolean(pendingDeleteStudent)}
          titleId="aia-delete-student-title"
          icon="person_remove"
          title="¿Eliminar estudiante?"
          cancelLabel="Cancelar"
          confirmLabel="Eliminar estudiante"
          confirmIcon="delete"
          confirmVariant="danger"
          onCancel={() => setPendingDeleteStudent(null)}
          onConfirm={handleConfirmDeleteStudent}
        >
          {pendingDeleteStudent && (
            <p>
              Se eliminará permanentemente a{' '}
              <strong>{pendingDeleteStudent.full_name || pendingDeleteStudent.nombre}</strong> junto
              con{' '}
              <strong className="aia-tabular">
                {pendingDeletePiarsCount}{' '}
                {pendingDeletePiarsCount === 1 ? 'expediente PIAR' : 'expedientes PIAR'}
              </strong>{' '}
              y{' '}
              <strong className="aia-tabular">
                {pendingDeletePackagesCount}{' '}
                {pendingDeletePackagesCount === 1
                  ? 'paquete de Aula IA'
                  : 'paquetes de Aula IA'}
              </strong>{' '}
              en cascada, además de su acceso al portal estudiantil y telemetría. Esta acción no se
              puede deshacer.
            </p>
          )}
        </ConfirmModal>
      </>
    );
  }

  const isUniversityArea = activeArea === STUDENT_AREAS.UNIVERSITY;
  const areaLabel = isUniversityArea ? 'Universidad' : 'Colegio';

  // Estado vacío estricto para el área activa (sin saltar automáticamente a la otra área)
  if (areaStudents.length === 0) {
    return (
      <div className="aia-suite-container">
        <div className="aia-top-control-bar">
          <div className="aia-student-context-selector">
            <div className={`aia-context-avatar ${isUniversityArea ? 'is-university' : ''}`}>
              <span className="material-symbols-outlined">
                {isUniversityArea ? 'school' : 'domain'}
              </span>
            </div>
            <div className="aia-context-fields">
              <span className="aia-context-eyebrow">
                AULA ADAPTATIVA IA · ÁREA {areaLabel.toUpperCase()}
              </span>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Sin estudiantes registrados en {areaLabel}
              </span>
            </div>
          </div>

          <OriginFilterSwitch
            value={activeArea}
            onChange={handleChangeActiveArea}
            counts={areaCounts}
          />
        </div>

        <div className="aia-bento-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: '42px', color: 'var(--primary)' }}
          >
            {isUniversityArea ? 'school' : 'domain'}
          </span>
          <h3 style={{ marginTop: '12px' }}>
            Aún no hay estudiantes de {areaLabel} en Aula IA
          </h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '520px', margin: '8px auto 22px' }}>
            Registra tu primer estudiante de <strong>{areaLabel}</strong> para generar diapositivas,
            cápsulas de audio, juegos interactivos y evaluaciones adaptativas con Gemini IA.
          </p>
          <div className="aia-empty-actions-row">
            <button
              type="button"
              className="aia-btn-primary"
              onClick={() => openCreateStudentModal(activeArea)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                person_add
              </span>
              <span>Registrar primer estudiante de {areaLabel}</span>
            </button>
          </div>
        </div>

        <AulaStudentModal
          isOpen={studentModalState.isOpen}
          onClose={closeStudentModal}
          initialArea={studentModalState.initialArea}
          editingStudent={studentModalState.editingStudent}
          initialStep={studentModalState.initialStep}
          onSave={handleSaveStudent}
        />
      </div>
    );
  }

  if (!activeStudent || !profile) {
    return (
      <div className="aia-suite-container">
        <div className="aia-top-control-bar">
          <div className="aia-student-context-selector">
            <div className={`aia-context-avatar ${isUniversityArea ? 'is-university' : ''}`}>
              <span className="material-symbols-outlined">
                {isUniversityArea ? 'school' : 'domain'}
              </span>
            </div>
            <div className="aia-context-fields">
              <label htmlFor="aia-student-select" className="aia-context-eyebrow">
                ESTUDIANTE EN AULA IA · {areaLabel.toUpperCase()}
              </label>
              <div className="aia-context-row">
                <CustomSelect
                  id="aia-student-select"
                  className="aia-student-custom-select"
                  value=""
                  onChange={(val) => setAulaStudentId(val || null)}
                  options={studentSelectOptions}
                  placeholder={`Seleccionar estudiante de ${areaLabel}...`}
                />
              </div>
            </div>
          </div>

          <OriginFilterSwitch
            value={activeArea}
            onChange={handleChangeActiveArea}
            counts={areaCounts}
          />
        </div>

        <div className="aia-bento-card" style={{ textAlign: 'center', padding: '44px 24px' }}>
          <span
            className="material-symbols-outlined"
            style={{ fontSize: '40px', color: 'var(--primary)' }}
          >
            {isUniversityArea ? 'school' : 'domain'}
          </span>
          <h3 style={{ marginTop: '12px', marginBottom: '6px' }}>
            Elige un estudiante de {areaLabel} para abrir su Aula IA
          </h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto' }}>
            Selecciona cualquier estudiante del listado superior o administra el directorio desde{' '}
            <strong>Estudiantes</strong> en el menú lateral.
          </p>
        </div>
      </div>
    );
  }

  const activeSubjectArea = detectedAreas[selectedAreaIndex] || detectedAreas[0];
  const activeCourseDocKey =
    activeStudent?.id && activeSubjectArea
      ? buildCourseDocKey(activeStudent.id, activeSubjectArea.displayArea || activeSubjectArea.area)
      : '';
  const activeCourseDoc = activeCourseDocKey ? courseDocsByKey[activeCourseDocKey] || null : null;

  const stepLower = String(generationStep || '').toLowerCase();
  const shortGenerationLabel =
    stepLower.includes('youtube') || stepLower.includes('video')
      ? 'Verificando video...'
      : stepLower.includes('validando')
        ? 'Validando material...'
        : stepLower.includes('leyendo')
          ? 'Analizando...'
          : 'Generando con IA...';

  const handleAnalyzePiar = async () => {
    if (!activeStudent || isAnalyzingPiar) return;
    setIsAnalyzingPiar(true);
    try {
      const result = await analyzeStudentPiar(activeStudent, latestLinkedPiar);
      if (showToast && result) {
        if (result.engineMode === 'gemini') {
          showToast(
            `Análisis psicopedagógico de ${profile.primerNombre} actualizado con Gemini IA.`
          );
        } else {
          showToast(
            `Gemini no respondió a tiempo; se generó un resumen local con los datos de ${profile.primerNombre}.`,
            'warning'
          );
        }
      }
    } finally {
      setIsAnalyzingPiar(false);
    }
  };

  const handleAnalyzeCourseDoc = async (docObj, areaObj = activeSubjectArea) => {
    if (!activeStudent || !areaObj || !docObj || isAnalyzingCourseDoc) return;
    const areaTitle = areaObj.displayArea || areaObj.area;
    setIsAnalyzingCourseDoc(true);
    try {
      const analysis = await analyzeCourseStudyDocument(activeStudent, areaObj, docObj);
      if (showToast && analysis) {
        if (analysis.perteneceAlCurso) {
          showToast(
            `Documento verificado para ${areaTitle} (${analysis.porcentajeCoherencia}% coherencia). Plan DUA listo.`
          );
        } else {
          showToast(
            `Alerta: el documento no parece corresponder a "${areaTitle}". Revisa el diagnóstico antes de generar.`,
            'danger'
          );
        }
      }
    } finally {
      setIsAnalyzingCourseDoc(false);
    }
  };

  const handleAutoGenerateFromPiar = async (areaToProcess = activeSubjectArea) => {
    if (!areaToProcess) return;
    const areaTitle = areaToProcess.displayArea || areaToProcess.area;
    const isUpdatingExisting = studentPackages.some((p) => p.subject === areaTitle);
    const docForCourse =
      courseDocsByKey[buildCourseDocKey(activeStudent.id, areaTitle)] || null;

    if (docForCourse?.analysis?.perteneceAlCurso === false) {
      if (showToast) {
        showToast(
          `El documento adjunto no corresponde a ${areaTitle}. Cámbialo o retíralo antes de generar.`,
          'danger'
        );
      }
      return;
    }

    setIsGenerating(true);
    setGenerationStep(
      docForCourse
        ? `Leyendo "${docForCourse.fileName}" para ${areaTitle}...`
        : `Leyendo criterios para ${areaTitle}...`
    );
    try {
      const created = await createAdaptivePackage({
        piar: activeStudent,
        latestPiar: latestLinkedPiar,
        subject: areaTitle,
        topic: areaToProcess.temaExtraidoPorIa || areaToProcess.objetivos,
        carenciaObservada: areaToProcess.carenciaDetectadaPorIa,
        teacherNotes: profile.isUniversity
          ? `Dificultad observada en el curso: "${areaToProcess.barreras}". Apoyo DUA sugerido: "${areaToProcess.ajustes}". Evaluación: "${areaToProcess.evaluacion}".`
          : `Barrera detectada: "${areaToProcess.barreras}". Ajuste Razonable / Apoyo DUA: "${areaToProcess.ajustes}". Evaluación: "${areaToProcess.evaluacion}".`,
        studyDocument: docForCourse,
        maxAttempts: 3,
        publishImmediately: false,
        onProgress: (msg) => setGenerationStep(msg)
      });
      setSelectedPkgId(created.id);
      setExpandedPkgId(created.id);
      if (showToast) {
        if (isUpdatingExisting) {
          if (created.engineMode === 'gemini') {
            showToast(`Material de ${areaTitle} actualizado correctamente con Gemini IA.`);
          } else {
            showToast(`Material de ${areaTitle} actualizado con respaldo local.`, 'warning');
          }
        } else if (created.engineMode === 'gemini') {
          showToast(
            `Gemini IA generó diapositivas, juegos y examen de ${areaTitle} para ${profile.primerNombre}.`
          );
        } else {
          showToast(
            `Gemini no respondió a tiempo; se creó un paquete de respaldo local para ${areaTitle}. Puedes volver a generar cuando desees.`,
            'warning'
          );
        }
      }
      setTimeout(() => {
        resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } finally {
      setIsGenerating(false);
      setGenerationStep('');
    }
  };

  const hasPackageForArea = (areaLabelStr) =>
    studentPackages.some((p) => p.subject === areaLabelStr);

  const activeAreaLabel = activeSubjectArea?.displayArea || activeSubjectArea?.area || '';
  const activeAreaPackage = activeAreaLabel
    ? studentPackages.find((p) => p.subject === activeAreaLabel) || null
    : null;

  const visiblePackages = studentPackages;

  return (
    <div className="aia-suite-container">
      {/* BARRA SUPERIOR DEL ESTUDIO / ESPEJO / TELEMETRÍA: Selector de Estudiante + Switch Colegio|Universidad */}
      <div className="aia-top-control-bar">
        <div className="aia-student-context-selector">
          <div className={`aia-context-avatar ${profile.isUniversity ? 'is-university' : ''}`}>
            <span className="material-symbols-outlined">
              {profile.isUniversity ? 'school' : 'domain'}
            </span>
          </div>
          <div className="aia-context-fields">
            <label htmlFor="aia-student-select" className="aia-context-eyebrow">
              {profile.isUniversity
                ? 'ESTUDIANTE ACTIVO · UNIVERSIDAD (AULA IA)'
                : 'ESTUDIANTE ACTIVO · COLEGIO (AULA IA)'}
            </label>
            <div className="aia-context-row">
              <CustomSelect
                id="aia-student-select"
                className="aia-student-custom-select"
                value={activeStudent.id}
                onChange={(val) => runViewTransition(() => setAulaStudentId(val || null))}
                options={studentSelectOptions}
                placeholder={`Seleccionar estudiante de ${areaLabel}...`}
              />

              {activeSubTab === 'ia-studio' &&
                (isLoadingAccess ? (
                  <span
                    className="aia-skel aia-skel-access-pill"
                    role="status"
                    aria-label="Cargando estado de acceso del estudiante"
                  />
                ) : (
                  <button
                    type="button"
                    className={`aia-credential-btn ${
                      studentAccessMeta?.isActive
                        ? 'is-active'
                        : studentAccessMeta
                          ? 'is-paused'
                          : 'is-unassigned'
                    }`}
                    onClick={() => setShowAccessModal(true)}
                    title={
                      studentAccessMeta?.studentDoc
                        ? `Gestionar acceso del estudiante (Doc: ${studentAccessMeta.studentDoc})`
                        : 'Abrir modal para asignar o gestionar el documento y PIN de acceso del estudiante'
                    }
                    aria-haspopup="dialog"
                  >
                    {studentAccessMeta?.isActive ? (
                      <span className="aia-credential-dot is-active" aria-hidden="true" />
                    ) : studentAccessMeta ? (
                      <span className="aia-credential-dot is-paused" aria-hidden="true" />
                    ) : (
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        key
                      </span>
                    )}
                    <span>
                      {studentAccessMeta?.isActive
                        ? 'Acceso Activo'
                        : studentAccessMeta
                          ? 'Acceso Pausado'
                          : 'Asignar Acceso'}
                    </span>
                    <span
                      className="material-symbols-outlined aia-credential-btn-launch"
                      aria-hidden="true"
                    >
                      open_in_new
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        <OriginFilterSwitch
          value={activeArea}
          onChange={handleChangeActiveArea}
          counts={areaCounts}
        />
      </div>

      {/* SUB-VISTA 1: ESTUDIO DOCENTE — 100% AUTOMATIZADO Y CONTRAÍBLE POR ÁREA */}
      {activeSubTab === 'ia-studio' && (
        <div ref={studioFlowRef} className="aia-studio-vertical-flow">
          <StudioPiarCard
            profile={profile}
            detectedAreas={detectedAreas}
            selectedAreaIndex={selectedAreaIndex}
            onSelectAreaIndex={setSelectedAreaIndex}
            hasPackageForArea={hasPackageForArea}
            activeArea={activeSubjectArea}
            activeAreaPackage={activeAreaPackage}
            isGenerating={isGenerating}
            shortGenerationLabel={shortGenerationLabel}
            onGenerate={handleAutoGenerateFromPiar}
            studentAnalysis={studentAnalysis}
            isAnalysisStale={isAnalysisStale}
            isAnalyzingPiar={isAnalyzingPiar}
            onAnalyzePiar={handleAnalyzePiar}
            activeCourseDoc={activeCourseDoc}
            isAnalyzingCourseDoc={isAnalyzingCourseDoc}
            onSaveCourseDoc={
              activeSubjectArea
                ? (doc) => {
                    const areaTitle = activeSubjectArea.displayArea || activeSubjectArea.area;
                    saveCourseStudyDocument(activeStudent.id, areaTitle, doc);
                    handleAnalyzeCourseDoc(doc, activeSubjectArea);
                  }
                : null
            }
            onRemoveCourseDoc={
              activeSubjectArea
                ? () => {
                    removeCourseStudyDocument(
                      activeStudent.id,
                      activeSubjectArea.displayArea || activeSubjectArea.area
                    );
                    if (showToast) {
                      showToast('Documento de estudio retirado.');
                    }
                  }
                : null
            }
            onEditStudent={() => openEditStudentModal(activeStudent, 2)}
            linkedPiarCount={linkedPiars.length}
            hasDuaProfile={hasDuaProfile}
          />

          <PackageAccordionList
            sectionRef={resultsSectionRef}
            packages={visiblePackages}
            expandedPkgId={expandedPkgId}
            profile={profile}
            isLoading={!aulaReady}
            isGenerating={isGenerating}
            generatingSubject={activeSubjectArea?.displayArea || activeSubjectArea?.area || ''}
            onToggleExpand={(pkgId) => {
              setSelectedPkgId(pkgId);
              setExpandedPkgId((prev) => (prev === pkgId ? null : pkgId));
            }}
            onSupervise={(pkgId) => {
              setSelectedPkgId(pkgId);
              if (setActiveSubTab) {
                runViewTransition(() => setActiveSubTab('ia-mirror'));
              }
            }}
            onTogglePublish={(pkg) => {
              togglePackagePublishStatus(activeStudent.id, pkg.id, activeStudent);
              if (showToast) {
                showToast(`${pkg.subject} fue despublicado y volvió a Supervisión Docente.`);
              }
            }}
            onRequestDelete={setPendingDeletePkg}
          />
        </div>
      )}

      {/* SUB-VISTA 2: MODO ESPEJO ("VER COMO ESTUDIANTE" PARA SUPERVISIÓN MULTI-ÁREA DEL PROFESOR) */}
      {activeSubTab === 'ia-mirror' &&
        (!aulaReady && studentPackages.length === 0 ? (
          <AulaMirrorSkeleton />
        ) : (
          <div className="aia-studio-vertical-flow">
            {studentPackages.length > 0 && currentPkg && (
              <SubjectDock
                eyebrow={`SUPERVISIÓN DOCENTE · ${profile.primerNombre.toUpperCase()}`}
                currentPkg={currentPkg}
                packages={studentPackages}
                onSelectPackage={setSelectedPkgId}
                countPillText={`${studentPackages.filter((p) => p.status === 'published').length}/${studentPackages.length} ${studentPackages.length === 1 ? 'materia publicada' : 'publicadas'}`}
                railAriaLabel="Asignaturas generadas para supervisar"
                actions={
                  <>
                    <button
                      type="button"
                      className={
                        currentPkg.status === 'published'
                          ? 'aia-btn-secondary aia-btn-sm'
                          : 'aia-btn-primary aia-btn-sm'
                      }
                      onClick={() => {
                        togglePackagePublishStatus(activeStudent.id, currentPkg.id, activeStudent);
                        if (showToast) {
                          showToast(
                            currentPkg.status === 'published'
                              ? `${currentPkg.subject} fue despublicado y volvió a Supervisión Docente.`
                              : `¡Supervisión aprobada! ${currentPkg.subject} publicado en el Aula de ${profile.primerNombre}.`
                          );
                        }
                      }}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        {currentPkg.status === 'published' ? 'visibility_off' : 'rocket_launch'}
                      </span>
                      <span>
                        {currentPkg.status === 'published' ? 'Despublicar' : 'Aprobar y Publicar'}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="aia-btn-danger-icon"
                      onClick={() => setPendingDeletePkg(currentPkg)}
                      title={`Eliminar material de ${currentPkg.subject}`}
                      aria-label={`Eliminar material de ${currentPkg.subject}`}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                        delete
                      </span>
                    </button>
                  </>
                }
              />
            )}

            <StudentAdaptivePortal
              pkg={currentPkg}
              activity={null}
              isMirrorPreview={true}
              studentProfile={profile}
            />
          </div>
        ))}

      {/* SUB-VISTA 3: ANALÍTICA DE INTENTOS Y VERIFICACIÓN EN TIEMPO REAL POR MATERIA */}
      {activeSubTab === 'ia-analytics' &&
        (!aulaReady && studentPackages.length === 0 ? (
          <AulaAnalyticsSkeleton />
        ) : (
          <div className="aia-studio-vertical-flow">
            {studentPackages.length > 0 && currentPkg ? (
              <>
                <SubjectDock
                  eyebrow={`TELEMETRÍA EN VIVO · ${profile.primerNombre.toUpperCase()}`}
                  currentPkg={currentPkg}
                  packages={studentPackages}
                  onSelectPackage={setSelectedPkgId}
                  countPillText={`${studentPackages.filter((p) => (activityByPackage[p.id]?.attempts?.length || 0) > 0).length}/${studentPackages.length} ${studentPackages.length === 1 ? 'materia evaluada' : 'evaluadas'}`}
                  railAriaLabel="Materias con estadísticas"
                  renderTabSuffix={(p) => {
                    const { bestQuizPct } = computePackageMetrics(p, activityByPackage[p.id]);
                    const scoreTone = getScoreTone(bestQuizPct, { allowEmpty: true });
                    return (
                      <span className={`aia-telemetry-rail-badge aia-tabular ${scoreTone}`}>
                        {bestQuizPct !== null ? `${bestQuizPct}%` : 'Sin int.'}
                      </span>
                    );
                  }}
                />

                <TeacherTelemetryAnalytics
                  pkg={currentPkg}
                  activity={currentActivity}
                  studentPiar={activeStudent}
                />
              </>
            ) : (
              <div className="aia-bento-card" style={{ textAlign: 'center', padding: '40px 24px' }}>
                <span
                  className="material-symbols-outlined"
                  style={{ fontSize: '40px', color: 'var(--primary)' }}
                >
                  bar_chart
                </span>
                <h3 style={{ marginTop: '10px' }}>
                  Aún no hay materias generadas para {profile.primerNombre}
                </h3>
                <p style={{ color: 'var(--text-muted)', maxWidth: '460px', margin: '8px auto 0' }}>
                  Genera al menos un material en <strong>Estudio Docente IA</strong> y publícalo
                  para comenzar a registrar estadísticas en tiempo real.
                </p>
              </div>
            )}
          </div>
        ))}

      {/* Modal de gestión de cuenta estudiantil (Documento + PIN) */}
      <StudentAccessModal
        isOpen={showAccessModal}
        onClose={() => setShowAccessModal(false)}
        studentPiar={activeStudent}
        profile={profile}
        onSaved={(cred) => {
          setStudentAccessMeta(cred);
          if (showToast) {
            showToast(
              cred.isActive
                ? `Acceso activado para ${profile.primerNombre} (Doc: ${cred.studentDoc} · PIN: ${cred.accessPin}).`
                : `Acceso pausado para ${profile.primerNombre}.`
            );
          }
        }}
      />

      {/* Modal de edición rápida de materias / cursos o perfil desde Estudio Docente */}
      <AulaStudentModal
        isOpen={studentModalState.isOpen}
        onClose={closeStudentModal}
        initialArea={studentModalState.initialArea}
        editingStudent={studentModalState.editingStudent}
        initialStep={studentModalState.initialStep}
        onSave={handleSaveStudent}
      />

      {/* Modal de confirmación antes de eliminar un material */}
      <ConfirmModal
        isOpen={Boolean(pendingDeletePkg)}
        titleId="aia-delete-pkg-title"
        icon="delete_forever"
        title="¿Eliminar este material?"
        cancelLabel="Cancelar"
        confirmLabel="Eliminar material"
        confirmIcon="delete"
        confirmVariant="danger"
        onCancel={() => setPendingDeletePkg(null)}
        onConfirm={handleConfirmDeletePackage}
      >
        {pendingDeletePkg && (
          <p>
            Se eliminará el paquete de <strong>{pendingDeletePkg.subject}</strong> (
            {pendingDeletePkg.topic}) junto con su progreso y telemetría local. Podrás volver a
            generarlo con el Agente IA cuando quieras.
          </p>
        )}
      </ConfirmModal>
    </div>
  );
}
