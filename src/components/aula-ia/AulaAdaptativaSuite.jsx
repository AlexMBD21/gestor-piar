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
import UniversityStudentModal from './university/UniversityStudentModal';
import UniversityDashboard from './university/UniversityDashboard';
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
  isUniversityStudent,
  buildAulaStudentSelectOption
} from '../../lib/universityStudentUtils';
import { buildCourseDocKey } from '../../lib/studyDocumentUtils';

export default function AulaAdaptativaSuite({
  activeSubTab = 'ia-studio',
  setActiveSubTab,
  showToast,
  onSwitchToPiarSuite
}) {
  const {
    piars,
    loading: piarsLoading,
    createUniversityStudent,
    updateUniversityStudent,
    deletePiar
  } = usePiar();
  const {
    ready: aulaReady,
    aulaStudentId,
    setAulaStudentId,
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

  const validPiars = useMemo(
    () => piars.filter((p) => p.data?.id !== 'blanco-temp'),
    [piars]
  );
  const activeStudent = useMemo(
    () => (aulaStudentId ? validPiars.find((p) => p.id === aulaStudentId) || null : null),
    [aulaStudentId, validPiars]
  );

  // Si el estudiante guardado en el Aula ya no existe en la lista (ej. fue eliminado), limpiar sin afectar al Gestor PIAR
  useEffect(() => {
    if (piarsLoading || !aulaStudentId) return;
    const existsInList = validPiars.some((p) => p.id === aulaStudentId);
    if (!existsInList) {
      setAulaStudentId(null);
    }
  }, [piarsLoading, aulaStudentId, validPiars, setAulaStudentId]);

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

  // Controla qué tarjeta de materia generada está desplegada (acordeón contraíble para no alargar la pantalla)
  const [expandedPkgId, setExpandedPkgId] = useState(null);
  const [pendingDeletePkg, setPendingDeletePkg] = useState(null);
  const [pendingDeleteStudent, setPendingDeleteStudent] = useState(null);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [universityModalState, setUniversityModalState] = useState({
    isOpen: false,
    editingStudent: null,
    initialStep: 1
  });
  const [studentAccessMeta, setStudentAccessMeta] = useState(null);
  const [isLoadingAccess, setIsLoadingAccess] = useState(false);
  const [originFilter, setOriginFilter] = useState('piar'); // 'piar' | 'university'

  const universityStudents = useMemo(
    () => validPiars.filter((p) => isUniversityStudent(p)),
    [validPiars]
  );
  const piarStudents = useMemo(
    () => validPiars.filter((p) => !isUniversityStudent(p)),
    [validPiars]
  );

  useEffect(() => {
    if (activeStudent) {
      const targetOrigin = isUniversityStudent(activeStudent) ? 'university' : 'piar';
      if (originFilter !== targetOrigin) setOriginFilter(targetOrigin);
      return;
    }
    if (originFilter === 'piar' && piarStudents.length === 0 && universityStudents.length > 0) {
      setOriginFilter('university');
    } else if (originFilter === 'university' && universityStudents.length === 0 && piarStudents.length > 0) {
      setOriginFilter('piar');
    }
  }, [activeStudent, originFilter, piarStudents.length, universityStudents.length]);

  const studentSelectOptions = useMemo(() => {
    const orderedList = originFilter === 'university' ? universityStudents : piarStudents;
    const opts = orderedList.map((p) => buildAulaStudentSelectOption(p, { includeGroup: false }));
    if (activeStudent && !orderedList.some((p) => p.id === activeStudent.id)) {
      return [buildAulaStudentSelectOption(activeStudent, { includeGroup: false }), ...opts];
    }
    return opts;
  }, [originFilter, universityStudents, piarStudents, activeStudent]);

  const handleChangeOriginFilter = (nextFilter) => {
    runViewTransition(() => {
      setOriginFilter(nextFilter);
      if (nextFilter === 'university' && universityStudents.length > 0) {
        if (!activeStudent || !isUniversityStudent(activeStudent)) {
          setAulaStudentId(universityStudents[0].id);
        }
      } else if (nextFilter === 'piar' && piarStudents.length > 0) {
        if (!activeStudent || isUniversityStudent(activeStudent)) {
          setAulaStudentId(piarStudents[0].id);
        }
      }
    });
  };

  const openCreateUniversityModal = () => {
    setUniversityModalState({ isOpen: true, editingStudent: null, initialStep: 1 });
  };

  const openEditUniversityModal = (targetStudent = activeStudent, initialStep = 1) => {
    if (!targetStudent || !isUniversityStudent(targetStudent)) return;
    setUniversityModalState({
      isOpen: true,
      editingStudent: targetStudent,
      initialStep
    });
  };

  const closeUniversityModal = () => {
    setUniversityModalState({ isOpen: false, editingStudent: null, initialStep: 1 });
  };

  const handleSaveUniversityStudent = async (payload, editingRecord) => {
    if (editingRecord?.id) {
      const updated = await updateUniversityStudent(editingRecord.id, payload);
      if (updated?.error) return updated;
      if (showToast) {
        showToast(`Perfil universitario de ${payload.estudianteNombre} actualizado.`);
      }
      return updated;
    }

    const created = await createUniversityStudent(payload);
    if (created?.error) return created;
    if (created?.id) {
      if (showToast) {
        showToast(`Estudiante universitario ${created.nombre} agendado en el Panel Universitario.`);
      }
    }
    return created;
  };

  const handleConfirmDeleteUniversity = async () => {
    if (!pendingDeleteStudent?.id) return;
    const target = pendingDeleteStudent;
    setPendingDeleteStudent(null);
    await deletePiar(target.id);
    if (aulaStudentId === target.id) {
      setAulaStudentId(null);
    }
    if (showToast) {
      showToast(`Estudiante universitario ${target.nombre} eliminado del Aula IA.`, 'danger');
    }
  };

  const handleOpenUniversityInStudio = (student) => {
    if (!student?.id) return;
    setOriginFilter('university');
    setAulaStudentId(student.id);
    if (setActiveSubTab) {
      runViewTransition(() => setActiveSubTab('ia-studio'));
    }
    if (showToast) {
      showToast(`Abriendo Aula IA de ${student.nombre}.`);
    }
  };

  const currentPkg =
    studentPackages.find((p) => p.id === selectedPkgId) || studentPackages[0] || null;
  const currentActivity = currentPkg?.id ? activityByPackage[currentPkg.id] : null;

  const profile = useMemo(
    () => (activeStudent ? extractStudentPedagogicalProfile(activeStudent) : null),
    [activeStudent]
  );

  // Áreas y carencias detectadas automáticamente por la IA al leer el Anexo 2 del PIAR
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
        carenciaDetectadaPorIa: 'Atención Sostenida y Secuenciación Ejecutiva (Detectada del PIAR)',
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
    () => (activeStudent ? computePiarAnalysisFingerprint(activeStudent) : null),
    [activeStudent]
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

    // El sondeo se pausa cuando la pestaña está oculta y se reanuda al volver
    const runSyncIfVisible = () => {
      if (document.visibilityState === 'visible') runSync();
    };

    runSync();

    // Sondeo ligero cada 8s + suscripción Realtime de Supabase para ver intentos sin recargar
    const intervalId = setInterval(runSyncIfVisible, 8000);
    document.addEventListener('visibilitychange', runSyncIfVisible);
    const channel = supabase
      .channel(`piar-telemetry-${activeStudent.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'piars',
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

  if (piarsLoading && validPiars.length === 0) {
    if (activeSubTab === 'ia-mirror') return <AulaMirrorSkeleton />;
    if (activeSubTab === 'ia-analytics') return <AulaAnalyticsSkeleton />;
    return <AulaStudioSkeleton />;
  }

  // SUB-VISTA 0: DASHBOARD DE ESTUDIANTES UNIVERSITARIOS (AGENDAMIENTO Y PROGRAMA ACADÉMICO)
  if (activeSubTab === 'ia-university') {
    return (
      <>
        <UniversityDashboard
          students={universityStudents}
          activeStudentId={activeStudent?.id || null}
          packagesByStudent={packagesByStudent}
          onOpenCreate={openCreateUniversityModal}
          onOpenEdit={(student, step = 1) => openEditUniversityModal(student, step)}
          onRequestDelete={setPendingDeleteStudent}
          onSelectForStudio={handleOpenUniversityInStudio}
        />

        <UniversityStudentModal
          isOpen={universityModalState.isOpen}
          onClose={closeUniversityModal}
          editingStudent={universityModalState.editingStudent}
          initialStep={universityModalState.initialStep}
          onSave={handleSaveUniversityStudent}
        />

        <ConfirmModal
          isOpen={Boolean(pendingDeleteStudent)}
          titleId="aia-delete-uni-title"
          icon="person_remove"
          title="¿Eliminar estudiante universitario?"
          cancelLabel="Cancelar"
          confirmLabel="Eliminar estudiante"
          confirmIcon="delete"
          confirmVariant="danger"
          onCancel={() => setPendingDeleteStudent(null)}
          onConfirm={handleConfirmDeleteUniversity}
        >
          {pendingDeleteStudent && (
            <p>
              Se eliminará a <strong>{pendingDeleteStudent.nombre}</strong> junto con sus
              materiales generados, acceso al portal estudiantil y telemetría. Esta acción no se
              puede deshacer.
            </p>
          )}
        </ConfirmModal>
      </>
    );
  }

  if (validPiars.length === 0) {
    return (
      <div className="aia-suite-container">
        <div className="aia-bento-card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <span className="material-symbols-outlined" style={{ fontSize: '42px', color: 'var(--primary)' }}>
            school
          </span>
          <h3 style={{ marginTop: '12px' }}>Comienza agregando un estudiante al Aula IA</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '540px', margin: '8px auto 22px' }}>
            Agenda estudiantes universitarios en el <strong>Panel Universitario</strong> o crea un expediente de secundaria en el <strong>Gestor PIAR</strong>.
          </p>
          <div className="aia-empty-actions-row">
            {setActiveSubTab && (
              <button
                type="button"
                className="aia-btn-primary"
                onClick={() => runViewTransition(() => setActiveSubTab('ia-university'))}
              >
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  groups
                </span>
                <span>Ir al Panel Universitario</span>
              </button>
            )}
            {onSwitchToPiarSuite && (
              <button type="button" className="aia-btn-secondary" onClick={onSwitchToPiarSuite}>
                <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                  assignment
                </span>
                <span>Ir al Gestor PIAR (Secundaria)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!activeStudent || !profile) {
    return (
      <div className="aia-suite-container">
        <div className="aia-top-control-bar">
          <div className="aia-student-context-selector">
            <div className="aia-context-avatar">
              <span className="material-symbols-outlined">psychology</span>
            </div>
            <div className="aia-context-fields">
              <label htmlFor="aia-student-select" className="aia-context-eyebrow">
                ESTUDIANTE EN AULA IA · SELECCIÓN INDEPENDIENTE
              </label>
              <div className="aia-context-row">
                <CustomSelect
                  id="aia-student-select"
                  className="aia-student-custom-select"
                  value=""
                  onChange={(val) => setAulaStudentId(val || null)}
                  options={studentSelectOptions}
                  placeholder="Seleccionar estudiante para trabajar en el Aula..."
                />
              </div>
            </div>
          </div>

          <OriginFilterSwitch
            value={originFilter}
            onChange={handleChangeOriginFilter}
            counts={{
              piar: piarStudents.length,
              university: universityStudents.length
            }}
          />
        </div>

        <div className="aia-bento-card" style={{ textAlign: 'center', padding: '44px 24px' }}>
          <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--primary)' }}>
            school
          </span>
          <h3 style={{ marginTop: '12px', marginBottom: '6px' }}>
            Elige un estudiante para abrir su Aula IA
          </h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '500px', margin: '0 auto' }}>
            Selecciona cualquier estudiante del listado superior (PIAR o Universitario). Para agendar nuevos universitarios usa el <strong>Panel Universitario</strong> en el menú lateral.
          </p>
        </div>
      </div>
    );
  }

  const activeArea = detectedAreas[selectedAreaIndex] || detectedAreas[0];
  const activeCourseDocKey =
    activeStudent?.id && activeArea
      ? buildCourseDocKey(activeStudent.id, activeArea.displayArea || activeArea.area)
      : '';
  const activeCourseDoc = activeCourseDocKey ? courseDocsByKey[activeCourseDocKey] || null : null;

  const stepLower = String(generationStep || '').toLowerCase();
  const shortGenerationLabel = stepLower.includes('youtube') || stepLower.includes('video')
    ? 'Verificando video...'
    : stepLower.includes('validando')
      ? 'Validando material...'
      : stepLower.includes('leyendo')
        ? 'Analizando...'
        : 'Generando con IA...';

  // Análisis bajo demanda del expediente PIAR (independiente de la generación de materiales)
  const handleAnalyzePiar = async () => {
    if (!activeStudent || isAnalyzingPiar) return;
    setIsAnalyzingPiar(true);
    try {
      const result = await analyzeStudentPiar(activeStudent);
      if (showToast && result) {
        if (result.engineMode === 'gemini') {
          showToast(`Análisis del expediente PIAR de ${profile.primerNombre} actualizado con Gemini IA.`);
        } else {
          showToast(
            `Gemini no respondió a tiempo; se generó un resumen local con los datos reales del PIAR de ${profile.primerNombre}.`,
            'warning'
          );
        }
      }
    } finally {
      setIsAnalyzingPiar(false);
    }
  };

  const handleAnalyzeCourseDoc = async (docObj, areaObj = activeArea) => {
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
            `Alerta: el documento no parece corresponder al curso "${areaTitle}". Revisa el diagnóstico antes de generar.`,
            'danger'
          );
        }
      }
    } finally {
      setIsAnalyzingCourseDoc(false);
    }
  };

  // Ejecución 100% automática: toma PIAR o Perfil Universitario + documento de estudio del curso y genera materiales en borrador
  const handleAutoGenerateFromPiar = async (areaToProcess = activeArea) => {
    if (!areaToProcess) return;
    const areaTitle = areaToProcess.displayArea || areaToProcess.area;
    const isUpdatingExisting = studentPackages.some((p) => p.subject === areaTitle);
    const docForCourse = profile.isUniversity
      ? courseDocsByKey[buildCourseDocKey(activeStudent.id, areaTitle)] || null
      : null;

    if (profile.isUniversity && docForCourse?.analysis?.perteneceAlCurso === false) {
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
      profile.isUniversity && docForCourse
        ? `Leyendo "${docForCourse.fileName}" para ${areaTitle}...`
        : `Leyendo criterios para ${areaTitle}...`
    );
    try {
      const created = await createAdaptivePackage({
        piar: activeStudent,
        subject: areaTitle,
        topic: areaToProcess.temaExtraidoPorIa || areaToProcess.objetivos,
        carenciaObservada: areaToProcess.carenciaDetectadaPorIa,
        teacherNotes: profile.isUniversity
          ? `Dificultad observada en el curso: "${areaToProcess.barreras}". Apoyo DUA sugerido: "${areaToProcess.ajustes}". Evaluación: "${areaToProcess.evaluacion}".`
          : `Barrera detectada automáticamente en el PIAR: "${areaToProcess.barreras}". Ajuste Razonable del PIAR: "${areaToProcess.ajustes}". Evaluación PIAR: "${areaToProcess.evaluacion}".`,
        studyDocument: docForCourse,
        maxAttempts: 3,
        publishImmediately: false, // Queda en supervisión para que el docente lo revise primero
        onProgress: (msg) => setGenerationStep(msg)
      });
      setSelectedPkgId(created.id);
      setExpandedPkgId(created.id); // Abre la nueva área generada y contrae automáticamente las anteriores
      if (showToast) {
        if (isUpdatingExisting) {
          if (created.engineMode === 'gemini') {
            showToast(
              `Material de ${areaTitle} actualizado correctamente con Gemini IA.`
            );
          } else {
            showToast(
              `Material de ${areaTitle} actualizado con respaldo local.`,
              'warning'
            );
          }
        } else if (created.engineMode === 'gemini') {
          showToast(
            `Gemini IA generó diapositivas, juegos y examen de ${areaTitle} alineados al PIAR de ${profile.primerNombre}.`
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

  // Verificar si un área del PIAR ya tiene paquete generado para mostrar un indicador en su chip
  const hasPackageForArea = (areaLabel) =>
    studentPackages.some((p) => p.subject === areaLabel);

  const activeAreaLabel = activeArea?.displayArea || activeArea?.area || '';
  const activeAreaPackage = activeAreaLabel
    ? studentPackages.find((p) => p.subject === activeAreaLabel) || null
    : null;

  const visiblePackages = studentPackages;

  return (
    <div className="aia-suite-container">
      {/* BARRA SUPERIOR DEL ESTUDIO DOCENTE: Selector limpio de Estudiante y Credencial de Acceso */}
      {activeSubTab === 'ia-studio' && (
        <div className="aia-top-control-bar">
        <div className="aia-student-context-selector">
          <div className={`aia-context-avatar ${profile.isUniversity ? 'is-university' : ''}`}>
            <span className="material-symbols-outlined">
              {profile.isUniversity ? 'school' : 'psychology'}
            </span>
          </div>
          <div className="aia-context-fields">
            <label htmlFor="aia-student-select" className="aia-context-eyebrow">
              {profile.isUniversity
                ? 'ESTUDIANTE ACTIVO · UNIVERSITARIO (AULA IA)'
                : 'ESTUDIANTE ACTIVO · PIAR (SOLO LECTURA)'}
            </label>
            <div className="aia-context-row">
              <CustomSelect
                id="aia-student-select"
                className="aia-student-custom-select"
                value={activeStudent.id}
                onChange={(val) => runViewTransition(() => setAulaStudentId(val || null))}
                options={studentSelectOptions}
                placeholder="Seleccionar estudiante..."
              />

              {isLoadingAccess ? (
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
                  <span className="material-symbols-outlined aia-credential-btn-launch" aria-hidden="true">
                    open_in_new
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        <OriginFilterSwitch
          value={originFilter}
          onChange={handleChangeOriginFilter}
          counts={{
            piar: piarStudents.length,
            university: universityStudents.length
          }}
        />
        </div>
      )}

      {/* SUB-VISTA 1: ESTUDIO DOCENTE — 100% AUTOMATIZADO Y CONTRAÍBLE POR ÁREA */}
      {activeSubTab === 'ia-studio' && (
        <div ref={studioFlowRef} className="aia-studio-vertical-flow">
          {/* BLOQUE 1 (ARRIBA): Resumen Controlado del PIAR (Agente IA) y Selector de Área */}
          <StudioPiarCard
            profile={profile}
            detectedAreas={detectedAreas}
            selectedAreaIndex={selectedAreaIndex}
            onSelectAreaIndex={setSelectedAreaIndex}
            hasPackageForArea={hasPackageForArea}
            activeArea={activeArea}
            activeAreaPackage={activeAreaPackage}
            isGenerating={isGenerating}
            shortGenerationLabel={shortGenerationLabel}
            onGenerate={handleAutoGenerateFromPiar}
            studentAnalysis={studentAnalysis}
            isAnalysisStale={isAnalysisStale}
            isAnalyzingPiar={isAnalyzingPiar}
            onAnalyzePiar={handleAnalyzePiar}
            activeCourseDoc={profile.isUniversity ? activeCourseDoc : null}
            isAnalyzingCourseDoc={isAnalyzingCourseDoc}
            onSaveCourseDoc={
              profile.isUniversity && activeArea
                ? (doc) => {
                    const areaTitle = activeArea.displayArea || activeArea.area;
                    saveCourseStudyDocument(activeStudent.id, areaTitle, doc);
                    handleAnalyzeCourseDoc(doc, activeArea);
                  }
                : null
            }
            onRemoveCourseDoc={
              profile.isUniversity && activeArea
                ? () => {
                    removeCourseStudyDocument(
                      activeStudent.id,
                      activeArea.displayArea || activeArea.area
                    );
                    if (showToast) {
                      showToast('Documento de estudio retirado del curso.');
                    }
                  }
                : null
            }
            onEditUniversity={
              profile.isUniversity
                ? () => openEditUniversityModal(activeStudent, 2)
                : null
            }
          />

          {/* BLOQUE 2 (DEBAJO DEL BOTÓN): Lista Acordeón de Paquetes por Materia / Área */}
          <PackageAccordionList
            sectionRef={resultsSectionRef}
            packages={visiblePackages}
            expandedPkgId={expandedPkgId}
            profile={profile}
            isLoading={!aulaReady}
            isGenerating={isGenerating}
            generatingSubject={activeArea?.displayArea || activeArea?.area || ''}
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
      {activeSubTab === 'ia-mirror' && (
        !aulaReady && studentPackages.length === 0 ? (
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
        )
      )}

      {/* SUB-VISTA 3: ANALÍTICA DE INTENTOS Y VERIFICACIÓN EN TIEMPO REAL POR MATERIA */}
      {activeSubTab === 'ia-analytics' && (
        !aulaReady && studentPackages.length === 0 ? (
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
              <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--primary)' }}>
                bar_chart
              </span>
              <h3 style={{ marginTop: '10px' }}>Aún no hay materias generadas para {profile.primerNombre}</h3>
              <p style={{ color: 'var(--text-muted)', maxWidth: '460px', margin: '8px auto 0' }}>
                Genera al menos un material en <strong>Estudio Docente IA</strong> y publícalo para comenzar a registrar estadísticas en tiempo real.
              </p>
            </div>
          )}
        </div>
        )
      )}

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

      {/* Modal de edición rápida de cursos / perfil universitario desde Estudio Docente */}
      <UniversityStudentModal
        isOpen={universityModalState.isOpen}
        onClose={closeUniversityModal}
        editingStudent={universityModalState.editingStudent}
        initialStep={universityModalState.initialStep}
        onSave={handleSaveUniversityStudent}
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
