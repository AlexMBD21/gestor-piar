import { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { useAulaIa } from '../../../context/AulaIaContext';
import {
  STUDENT_AREAS,
  UNIVERSITY_SEMESTERS,
  SCHOOL_GRADES,
  getStudentArea
} from '../../../lib/studentUtils';
import {
  countLoadedMaterialSlots,
  countUnlockedMaterialSlots,
  normalizeCourseMaterialsBucket,
  UNIVERSITY_MATERIAL_SLOTS
} from '../../../lib/studyDocumentUtils';
import {
  findMatchingTeacherCourse,
  normalizeCourseCompareText
} from '../../../lib/teacherCourseUtils';
import {
  runViewTransition,
  animateStaggerIn,
  animateDirectionalSwitch
} from '../../../lib/motionCraft';
import OriginFilterSwitch from '../studio/OriginFilterSwitch';
import TeacherCourseDetailView, { CourseCoverBackdrop } from './TeacherCourseDetailView';
import CustomSelect from '../../ui/CustomSelect';
import ConfirmModal from '../../ui/ConfirmModal';
import RightDrawer from '../../ui/RightDrawer';
import CatalogComboSelect from '../shared/CatalogComboSelect';
import {
  addUniversityCatalogEntry,
  getCourseNamesList,
  getFacultiesList,
  getProgramsList,
  removeUniversityCatalogEntry,
  renameUniversityCatalogEntry
} from '../../../lib/universityCatalog';

function formatGradeBadge(grado = '') {
  const clean = String(grado || '').trim();
  if (!clean) return 'Sin grado';
  if (/^grado\b|^transici[oó]n$/i.test(clean)) return clean;
  return `Grado ${clean}`;
}

function getStudentSubjects(student) {
  const pdMaterias = student?.profile_data?.materias;
  if (Array.isArray(pdMaterias) && pdMaterias.length > 0) return pdMaterias;
  const legacyUni = student?.data?.universityProfile?.materias;
  if (Array.isArray(legacyUni) && legacyUni.length > 0) return legacyUni;
  const anexo2 = student?.data?.anexo2?.ajustesPorArea;
  if (Array.isArray(anexo2) && anexo2.length > 0) return anexo2;
  return [];
}

function buildEmptyForm(area, defaultPeriod = '') {
  const isUni = area === STUDENT_AREAS.UNIVERSITY;
  return {
    nombre: '',
    semestre: isUni ? defaultPeriod || UNIVERSITY_SEMESTERS[0] : '',
    grado: !isUni ? defaultPeriod || SCHOOL_GRADES[0] : '',
    facultad: '',
    programaAcademico: '',
    objetivos: ''
  };
}

export default function TeacherCoursesManager({
  students = [],
  activeArea: controlledArea = null,
  onChangeArea = null,
  initialSelectedCourseId = null,
  onClearInitialCourse = null,
  showToast = null
}) {
  const {
    teacherCourses = [],
    createTeacherCourse,
    updateTeacherCourse,
    deleteTeacherCourse,
    saveTeacherCourseMaterial,
    removeTeacherCourseMaterial,
    toggleTeacherCourseUnitUnlock,
    setTeacherCourseCorteUnlock,
    analyzeTeacherCourseMaterial
  } = useAulaIa();

  const [internalArea, setInternalArea] = useState(
    () => controlledArea || STUDENT_AREAS.UNIVERSITY
  );
  const activeArea = controlledArea || internalArea;
  const isUniversity = activeArea === STUDENT_AREAS.UNIVERSITY;

  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [openedCourseId, setOpenedCourseId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [formState, setFormState] = useState(() => buildEmptyForm(activeArea));
  const [formError, setFormError] = useState('');
  const [pendingDeleteCourse, setPendingDeleteCourse] = useState(null);
  const [analyzingSlotId, setAnalyzingSlotId] = useState(null);
  const [catalogVersion, setCatalogVersion] = useState(0);
  const availableCourseNames =
    catalogVersion >= 0 ? getCourseNamesList(activeArea) : [];
  const availableFaculties = catalogVersion >= 0 ? getFacultiesList() : [];
  const availablePrograms =
    catalogVersion >= 0 ? getProgramsList(formState.facultad) : [];
  const refreshCatalog = () => setCatalogVersion((v) => v + 1);

  const dashboardRef = useRef(null);
  const cardsGridRef = useRef(null);
  const prevAreaRef = useRef(activeArea);
  const skipNextListStaggerRef = useRef(false);

  const handleAreaChange = (nextArea) => {
    const normalized =
      nextArea === STUDENT_AREAS.SCHOOL ? STUDENT_AREAS.SCHOOL : STUDENT_AREAS.UNIVERSITY;
    if (normalized === activeArea) return;
    if (onChangeArea) {
      onChangeArea(normalized);
    } else {
      setInternalArea(normalized);
    }
    setSearchQuery('');
    setPeriodFilter('all');
    setOpenedCourseId(null);
    setIsFormOpen(false);
    setEditingCourseId(null);
    setFormError('');
  };

  // Salto directo a un curso específico (ej. desde "Gestionar unidades →" en Estudio Docente IA)
  useEffect(() => {
    if (!initialSelectedCourseId) return;
    const target = teacherCourses.find((c) => c.id === initialSelectedCourseId);
    if (target) {
      if (target.area !== activeArea) {
        if (onChangeArea) onChangeArea(target.area);
        else setInternalArea(target.area);
      }
      setPeriodFilter('all');
      setOpenedCourseId(target.id);
    }
    onClearInitialCourse?.();
  }, [initialSelectedCourseId, teacherCourses, activeArea, onChangeArea, onClearInitialCourse]);

  const areaCounts = useMemo(() => {
    let school = 0;
    let university = 0;
    teacherCourses.forEach((c) => {
      if (c?.area === STUDENT_AREAS.SCHOOL) school += 1;
      else if (c?.area === STUDENT_AREAS.UNIVERSITY) university += 1;
    });
    return { school, university };
  }, [teacherCourses]);

  const areaCourses = useMemo(
    () => teacherCourses.filter((c) => c?.area === activeArea),
    [teacherCourses, activeArea]
  );

  const filteredCourses = useMemo(() => {
    const queryNorm = normalizeCourseCompareText(searchQuery);
    const periodNorm = periodFilter !== 'all' ? normalizeCourseCompareText(periodFilter) : '';

    return areaCourses.filter((c) => {
      if (periodNorm) {
        const value = isUniversity ? c.semestre : c.grado;
        if (normalizeCourseCompareText(value) !== periodNorm) return false;
      }
      if (queryNorm) {
        const haystack = normalizeCourseCompareText(
          `${c.nombre || ''} ${c.semestre || ''} ${c.grado || ''} ${c.programaAcademico || ''} ${c.objetivos || ''}`
        );
        if (!haystack.includes(queryNorm)) return false;
      }
      return true;
    });
  }, [areaCourses, periodFilter, searchQuery, isUniversity]);

  const openedCourse = useMemo(() => {
    if (!openedCourseId) return null;
    return teacherCourses.find((c) => c.id === openedCourseId) || null;
  }, [teacherCourses, openedCourseId]);

  const { studentsByCourseId, totalAssociatedStudents } = useMemo(() => {
    const map = {};
    areaCourses.forEach((course) => {
      map[course.id] = [];
    });
    if (!Array.isArray(students) || students.length === 0 || areaCourses.length === 0) {
      return { studentsByCourseId: map, totalAssociatedStudents: 0 };
    }

    let associatedStudentCount = 0;

    students.forEach((student) => {
      if (getStudentArea(student) !== activeArea) return;
      const subjects = getStudentSubjects(student);
      if (subjects.length === 0) return;

      const profile =
        (student?.profile_data && typeof student.profile_data === 'object'
          ? student.profile_data
          : null) ||
        student?.data?.universityProfile ||
        {};
      const matchedCourseIds = new Set();

      subjects.forEach((subj) => {
        const subjectName = subj?.asignatura || subj?.area || '';
        const matched = findMatchingTeacherCourse(areaCourses, {
          courseId: subj?.courseId || '',
          area: activeArea,
          subjectName,
          semestre: subj?.semestre || profile.semestre || '',
          grado: subj?.grado || profile.grado || student?.grado || ''
        });
        if (matched?.id) {
          matchedCourseIds.add(matched.id);
        }
      });

      if (matchedCourseIds.size > 0) {
        associatedStudentCount += 1;
      }

      matchedCourseIds.forEach((cid) => {
        if (!map[cid]) map[cid] = [];
        map[cid].push(student);
      });
    });

    return {
      studentsByCourseId: map,
      totalAssociatedStudents: associatedStudentCount
    };
  }, [areaCourses, students, activeArea]);

  const kpiStats = useMemo(() => {
    let loadedMaterials = 0;
    let unlockedUnits = 0;
    areaCourses.forEach((course) => {
      const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
      loadedMaterials += countLoadedMaterialSlots(bucket);
      unlockedUnits += countUnlockedMaterialSlots(bucket);
    });
    return {
      loadedMaterials,
      unlockedUnits
    };
  }, [areaCourses]);

  useLayoutEffect(() => {
    if (prevAreaRef.current === activeArea) return undefined;
    const direction = activeArea === STUDENT_AREAS.UNIVERSITY ? 1 : -1;
    prevAreaRef.current = activeArea;
    skipNextListStaggerRef.current = true;

    return animateDirectionalSwitch(
      dashboardRef.current,
      [
        {
          selector: '.aia-students-area-bar-sub',
          x: 16,
          duration: 0.24,
          at: 0
        },
        {
          selector: '.aia-uni-kpi-card',
          x: 28,
          y: 4,
          scale: 0.985,
          duration: 0.34,
          stagger: 0.045,
          directionalStagger: true,
          at: 0.02
        },
        {
          selector: '.md3-card-title-group',
          x: 18,
          duration: 0.26,
          at: 0.04
        },
        {
          selector: '.aia-lms-course-card, .aia-uni-dash-empty',
          x: 32,
          y: 4,
          duration: 0.36,
          stagger: 0.038,
          at: 0.06
        }
      ],
      direction
    );
  }, [activeArea]);

  useEffect(() => {
    if (openedCourse) return undefined;
    if (skipNextListStaggerRef.current) {
      skipNextListStaggerRef.current = false;
      return undefined;
    }
    if (!cardsGridRef.current || filteredCourses.length === 0) return undefined;
    return animateStaggerIn(cardsGridRef.current, '.aia-lms-course-card', {
      y: 8,
      duration: 0.28,
      stagger: 0.04
    });
  }, [activeArea, periodFilter, searchQuery, filteredCourses.length, openedCourse]);

  const handlePeriodFilterChange = (nextVal) => {
    if (nextVal === periodFilter) return;
    runViewTransition(() => setPeriodFilter(nextVal));
  };

  const hasMountedScrollRef = useRef(false);

  const scrollCoursesViewToTop = () => {
    if (typeof window === 'undefined') return;
    let node = dashboardRef.current?.parentElement || null;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.scrollTop > 0) {
        node.scrollTop = 0;
      }
      node = node.parentElement;
    }
    const mainScrollEl = document.querySelector('.main-content, .content-area, main');
    if (mainScrollEl && mainScrollEl.scrollTop > 0) {
      mainScrollEl.scrollTop = 0;
    }
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    if (
      typeof window.scrollTo === 'function' &&
      !/jsdom/i.test(window.navigator?.userAgent || '')
    ) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  };

  useEffect(() => {
    if (!hasMountedScrollRef.current) {
      hasMountedScrollRef.current = true;
      if (!openedCourseId) return undefined;
    }
    scrollCoursesViewToTop();
    const rafId = window.requestAnimationFrame(() => {
      scrollCoursesViewToTop();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [openedCourseId]);

  const handleOpenCourse = (courseId) => {
    if (!courseId) return;
    runViewTransition(() => setOpenedCourseId(courseId));
  };

  const handleCloseCourse = () => {
    runViewTransition(() => setOpenedCourseId(null));
  };

  const periodFilterOptions = useMemo(() => {
    if (isUniversity) {
      return [
        { value: 'all', label: 'Todos los semestres' },
        ...UNIVERSITY_SEMESTERS.map((s) => ({ value: s, label: s }))
      ];
    }
    return [
      { value: 'all', label: 'Todos los grados' },
      ...SCHOOL_GRADES.map((g) => ({ value: g, label: formatGradeBadge(g) }))
    ];
  }, [isUniversity]);

  const periodFieldOptions = useMemo(() => {
    if (isUniversity) {
      return UNIVERSITY_SEMESTERS.map((s) => ({ value: s, label: s }));
    }
    return SCHOOL_GRADES.map((g) => ({ value: g, label: formatGradeBadge(g) }));
  }, [isUniversity]);

  const openCreateForm = () => {
    const defaultPeriod = periodFilter !== 'all' ? periodFilter : '';
    setEditingCourseId(null);
    setFormState(buildEmptyForm(activeArea, defaultPeriod));
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (course) => {
    if (!course) return;
    setEditingCourseId(course.id);
    setFormState({
      nombre: course.nombre || '',
      semestre: course.semestre || UNIVERSITY_SEMESTERS[0],
      grado: course.grado || SCHOOL_GRADES[0],
      facultad: course.facultad || '',
      programaAcademico: course.programaAcademico || '',
      objetivos: course.objetivos || ''
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingCourseId(null);
    setFormError('');
  };

  const handleSubmitForm = (event) => {
    event.preventDefault();
    setFormError('');
    const cleanName = formState.nombre.trim();
    if (!cleanName) {
      setFormError('Ingresa el nombre del curso o materia.');
      return;
    }

    const payload = {
      area: activeArea,
      nombre: cleanName,
      semestre: isUniversity ? formState.semestre || UNIVERSITY_SEMESTERS[0] : '',
      grado: !isUniversity ? formState.grado || SCHOOL_GRADES[0] : '',
      facultad: isUniversity ? formState.facultad.trim() : '',
      programaAcademico: isUniversity ? formState.programaAcademico.trim() : '',
      objetivos: formState.objetivos.trim()
    };

    if (editingCourseId) {
      const result = updateTeacherCourse?.(editingCourseId, payload);
      if (result && result.ok === false) {
        setFormError(result.error || 'No fue posible actualizar el curso.');
        return;
      }
      setIsFormOpen(false);
      setEditingCourseId(null);
      showToast?.(`Curso "${cleanName}" actualizado correctamente.`);
      return;
    }

    const result = createTeacherCourse?.(payload);
    if (result && result.ok === false) {
      setFormError(result.error || 'No fue posible crear el curso.');
      return;
    }
    const assignedPeriod = isUniversity ? payload.semestre : payload.grado;
    if (
      periodFilter !== 'all' &&
      normalizeCourseCompareText(periodFilter) !== normalizeCourseCompareText(assignedPeriod)
    ) {
      setPeriodFilter('all');
    }
    setIsFormOpen(false);
    showToast?.(`Curso "${cleanName}" creado correctamente.`);
  };

  const handleConfirmDelete = () => {
    if (!pendingDeleteCourse?.id) return;
    const target = pendingDeleteCourse;
    setPendingDeleteCourse(null);
    deleteTeacherCourse?.(target.id);
    if (openedCourseId === target.id) {
      setOpenedCourseId(null);
    }
    showToast?.(`Curso "${target.nombre}" eliminado del catálogo.`, 'danger');
  };

  const handleSaveCourseDoc = async (courseId, docObj, slotId = 'u1') => {
    if (!courseId || !docObj) return;
    const targetCourse = teacherCourses.find((c) => c.id === courseId) || openedCourse;
    saveTeacherCourseMaterial?.(courseId, docObj, slotId);
    if (!analyzeTeacherCourseMaterial) return;
    setAnalyzingSlotId(slotId);
    try {
      const analysis = await analyzeTeacherCourseMaterial(courseId, docObj, { slotId });
      if (showToast && analysis) {
        const courseLabel = targetCourse?.nombre || 'el curso';
        if (analysis.perteneceAlCurso) {
          showToast(
            `Material verificado para ${courseLabel} (${analysis.porcentajeCoherencia}% coherencia).`
          );
        } else {
          showToast(
            `Alerta: el material no parece corresponder a "${courseLabel}". Revisa el diagnóstico.`,
            'danger'
          );
        }
      }
    } finally {
      setAnalyzingSlotId(null);
    }
  };

  const totalUniversitySlots = UNIVERSITY_MATERIAL_SLOTS.length;

  return (
    <div ref={dashboardRef} className="aia-suite-container aia-uni-dash aia-courses-manager">
      {openedCourse ? (
        <TeacherCourseDetailView
          key={openedCourse.id}
          course={openedCourse}
          associatedStudents={studentsByCourseId[openedCourse.id] || []}
          analyzingSlotId={analyzingSlotId}
          onBack={handleCloseCourse}
          onEditCourse={openEditForm}
          onSaveCourseDoc={handleSaveCourseDoc}
          onRemoveCourseDoc={(courseId, slotId) => {
            removeTeacherCourseMaterial?.(courseId, slotId);
            showToast?.('Material retirado del curso.');
          }}
          onToggleUnitUnlock={(courseId, slotId, unlocked) => {
            toggleTeacherCourseUnitUnlock?.(courseId, slotId, unlocked);
          }}
          onToggleCorteUnlock={(courseId, corteId, unlocked) => {
            setTeacherCourseCorteUnlock?.(courseId, corteId, unlocked);
          }}
        />
      ) : (
        <>
          {/* Barra superior con selector estricto Colegio | Universidad */}
          <div className="aia-students-area-bar">
            <div className="aia-students-area-bar-copy">
              <span className="aia-context-eyebrow">CATÁLOGO DE CURSOS Y MATERIAS · AULA IA</span>
              <p className="aia-students-area-bar-sub">
                {isUniversity
                  ? 'Gestiona tus cursos universitarios, sube sus cortes, unidades y Trabajo TCC para habilitarlos progresivamente.'
                  : 'Gestiona tus materias de colegio por grado y centraliza sus guías y material adaptativo DUA.'}
              </p>
            </div>
            <OriginFilterSwitch
              value={activeArea}
              onChange={handleAreaChange}
              counts={areaCounts}
              showEyebrow={false}
              ariaLabel="Filtrar cursos por área académica"
            />
          </div>

          {/* KPIs específicos del área activa */}
          <div className="aia-uni-kpi-grid">
            <div className="aia-bento-card aia-uni-kpi-card">
              <div className="aia-uni-kpi-icon is-primary">
                <span className="material-symbols-outlined">menu_book</span>
              </div>
              <div className="aia-uni-kpi-info">
                <span className="aia-uni-kpi-label">
                  {isUniversity ? 'Cursos Universitarios' : 'Materias de Colegio'}
                </span>
                <strong className="aia-uni-kpi-value aia-tabular">{areaCourses.length}</strong>
              </div>
            </div>

            <div className="aia-bento-card aia-uni-kpi-card">
              <div className="aia-uni-kpi-icon is-indigo">
                <span className="material-symbols-outlined">upload_file</span>
              </div>
              <div className="aia-uni-kpi-info">
                <span className="aia-uni-kpi-label">Materiales cargados</span>
                <strong className="aia-uni-kpi-value aia-tabular">
                  {kpiStats.loadedMaterials}
                </strong>
              </div>
            </div>

            <div className="aia-bento-card aia-uni-kpi-card">
              <div className="aia-uni-kpi-icon is-emerald">
                <span className="material-symbols-outlined">lock_open</span>
              </div>
              <div className="aia-uni-kpi-info">
                <span className="aia-uni-kpi-label">
                  {isUniversity ? 'Unidades habilitadas' : 'Estudiantes asociados'}
                </span>
                <strong className="aia-uni-kpi-value aia-tabular">
                  {isUniversity ? kpiStats.unlockedUnits : totalAssociatedStudents}
                </strong>
              </div>
            </div>
          </div>

          {/* Panel principal unificado */}
          <div className="md3-card">
            <div className="md3-card-header">
              <div className="md3-card-title-group">
                <span className="material-symbols-outlined text-primary">
                  {isUniversity ? 'menu_book' : 'auto_stories'}
                </span>
                <h3 className="font-headline-sm">
                  {isUniversity ? 'Cursos de Universidad' : 'Materias de Colegio'}
                </h3>
              </div>
              <div className="md3-card-actions">
                <button
                  type="button"
                  className="btn-md3-filled"
                  onClick={openCreateForm}
                  title={
                    isUniversity
                      ? 'Crear nuevo curso universitario'
                      : 'Crear nueva materia de colegio'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add
                  </span>
                  <span>Nuevo Curso / Materia</span>
                </button>
              </div>
            </div>

            {areaCourses.length > 0 && (
              <div className="dashboard-toolbar no-print">
                <div className="dashboard-search-box">
                  <span
                    className="material-symbols-outlined dashboard-search-icon"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="text"
                    className="dashboard-search-input"
                    placeholder={
                      isUniversity
                        ? 'Buscar por nombre, semestre o programa...'
                        : 'Buscar por nombre o grado...'
                    }
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label={
                      isUniversity ? 'Buscar cursos de universidad' : 'Buscar materias de colegio'
                    }
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="dashboard-search-clear"
                      onClick={() => setSearchQuery('')}
                      title="Limpiar búsqueda"
                      aria-label="Limpiar búsqueda"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                        close
                      </span>
                    </button>
                  )}
                </div>

                <div className="aia-courses-period-filter">
                  <CustomSelect
                    id="aia-courses-period-filter"
                    value={periodFilter}
                    onChange={handlePeriodFilterChange}
                    options={periodFilterOptions}
                    placeholder={isUniversity ? 'Todos los semestres' : 'Todos los grados'}
                  />
                </div>
              </div>
            )}

            {areaCourses.length === 0 ? (
              <div className="aia-uni-dash-empty">
                <div className="aia-uni-dash-empty-icon">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    {isUniversity ? 'menu_book' : 'auto_stories'}
                  </span>
                </div>
                <h4>
                  {isUniversity
                    ? 'Aún no has creado cursos universitarios'
                    : 'Aún no has creado materias de colegio'}
                </h4>
                <p>
                  {isUniversity
                    ? 'Crea tu primer curso aquí, sube sus cortes, unidades o Trabajo TCC y vincúlalo a los estudiantes del mismo semestre.'
                    : 'Crea tu primera materia aquí, carga sus guías de estudio y vincúlala a los estudiantes del mismo grado.'}
                </p>
                <button type="button" className="btn-md3-filled" onClick={openCreateForm}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add
                  </span>
                  <span>{isUniversity ? 'Crear primer curso' : 'Crear primera materia'}</span>
                </button>
              </div>
            ) : filteredCourses.length === 0 ? (
              <div className="aia-uni-dash-empty">
                <span
                  className="material-symbols-outlined"
                  aria-hidden="true"
                  style={{
                    fontSize: '32px',
                    color: 'var(--primary)',
                    opacity: 0.75,
                    marginBottom: '8px'
                  }}
                >
                  manage_search
                </span>
                <h4>No se encontraron coincidencias</h4>
                <p style={{ marginBottom: '12px' }}>
                  Prueba con otro término de búsqueda o cambia el filtro de{' '}
                  {isUniversity ? 'semestre' : 'grado'}.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSearchQuery('');
                    handlePeriodFilterChange('all');
                  }}
                >
                  Ver todos
                </button>
              </div>
            ) : (
              <div className="aia-lms-catalog-section">
                <div className="aia-courses-list-header">
                  <span className="aia-courses-list-count aia-tabular">
                    {filteredCourses.length}{' '}
                    {filteredCourses.length === 1
                      ? isUniversity
                        ? 'curso disponible'
                        : 'materia disponible'
                      : isUniversity
                        ? 'cursos disponibles'
                        : 'materias disponibles'}
                  </span>
                  {(periodFilter !== 'all' || searchQuery) && (
                    <button
                      type="button"
                      className="aia-courses-clear-filter"
                      onClick={() => {
                        setSearchQuery('');
                        handlePeriodFilterChange('all');
                      }}
                    >
                      Ver todos
                    </button>
                  )}
                </div>

                <div className="aia-course-cards-grid" ref={cardsGridRef}>
                  {filteredCourses.map((course, idx) => {
                    const bucket = normalizeCourseMaterialsBucket(course.materialsBucket);
                    const loadedCount = countLoadedMaterialSlots(bucket);
                    const unlockedCount = countUnlockedMaterialSlots(bucket);
                    const linkedStudents = (studentsByCourseId[course.id] || []).length;
                    const periodLabel = isUniversity
                      ? course.semestre || UNIVERSITY_SEMESTERS[0]
                      : formatGradeBadge(course.grado);
                    const programText =
                      course.programaAcademico ||
                      (isUniversity ? 'Educación Superior' : 'Educación Escolar');
                    const progressPct = isUniversity
                      ? Math.round((loadedCount / totalUniversitySlots) * 100)
                      : loadedCount > 0
                        ? 100
                        : 0;

                    return (
                      <article
                        key={course.id}
                        className="aia-lms-course-card"
                        onClick={() => handleOpenCourse(course.id)}
                      >
                        {/* Portada visual determinista */}
                        <CourseCoverBackdrop
                          courseName={course.nombre}
                          fallbackIndex={idx}
                          className="aia-lms-course-cover"
                        >
                          <div className="aia-lms-course-cover-scrim" aria-hidden="true" />

                          <div
                            className="aia-lms-cover-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="aia-lms-cover-icon-btn"
                              onClick={() => openEditForm(course)}
                              aria-label={`Editar ${course.nombre}`}
                              title="Editar curso"
                            >
                              <span
                                className="material-symbols-outlined aia-icon-16"
                                aria-hidden="true"
                              >
                                edit
                              </span>
                            </button>
                            <button
                              type="button"
                              className="aia-lms-cover-icon-btn is-danger"
                              onClick={() => setPendingDeleteCourse(course)}
                              aria-label={`Eliminar ${course.nombre}`}
                              title="Eliminar curso"
                            >
                              <span
                                className="material-symbols-outlined aia-icon-16"
                                aria-hidden="true"
                              >
                                delete
                              </span>
                            </button>
                          </div>

                          <span className="aia-lms-cover-badge aia-tabular">{periodLabel}</span>
                        </CourseCoverBackdrop>

                        {/* Cuerpo de la tarjeta */}
                        <div className="aia-lms-course-body">
                          <h4 className="aia-lms-course-title">{course.nombre}</h4>

                          <div className="aia-lms-course-meta">
                            <span className="aia-lms-course-program">{programText}</span>
                            <span className="aia-lms-course-meta-dot" aria-hidden="true">
                              ·
                            </span>
                            <span className="aia-lms-course-students aia-tabular">
                              {linkedStudents}{' '}
                              {linkedStudents === 1 ? 'estudiante' : 'estudiantes'}
                            </span>
                          </div>

                          <div className="aia-lms-progress-block">
                            <div className="aia-lms-progress-head">
                              <span className="aia-lms-progress-label aia-tabular">
                                {isUniversity
                                  ? `${loadedCount} de ${totalUniversitySlots} unidades cargadas`
                                  : loadedCount > 0
                                    ? 'Material cargado'
                                    : 'Sin material cargado'}
                              </span>
                              <span className="aia-lms-progress-pct aia-tabular">
                                {progressPct}%
                              </span>
                            </div>

                            <div
                              className="aia-lms-progress-track"
                              role="progressbar"
                              aria-valuenow={progressPct}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-label={`Progreso de materiales de ${course.nombre}`}
                            >
                              <div
                                className={`aia-lms-progress-fill ${
                                  progressPct === 100 ? 'is-complete' : ''
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>

                            <div className="aia-lms-progress-caption aia-tabular">
                              {isUniversity ? (
                                <>
                                  <span
                                    className="material-symbols-outlined aia-icon-13"
                                    aria-hidden="true"
                                  >
                                    lock_open
                                  </span>
                                  <span>
                                    {unlockedCount}{' '}
                                    {unlockedCount === 1 ? 'habilitada' : 'habilitadas'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span
                                    className="material-symbols-outlined aia-icon-13"
                                    aria-hidden="true"
                                  >
                                    auto_stories
                                  </span>
                                  <span>
                                    {loadedCount > 0
                                      ? 'Lista para Aula IA'
                                      : 'Pendiente de cargar guía'}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="aia-lms-course-footer">
                            <button
                              type="button"
                              className="aia-lms-open-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCourse(course.id);
                              }}
                            >
                              <span>Ver curso</span>
                              <span
                                className="material-symbols-outlined aia-icon-16"
                                aria-hidden="true"
                              >
                                arrow_forward
                              </span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal lateral derecho (RightDrawer) para crear / editar curso o materia */}
      <RightDrawer
        isOpen={isFormOpen}
        onClose={handleCloseForm}
        titleId="aia-course-drawer-title"
        eyebrow={
          isUniversity
            ? 'UNIVERSIDAD · CATÁLOGO DOCENTE'
            : 'COLEGIO · CATÁLOGO DOCENTE'
        }
        title={
          editingCourseId
            ? isUniversity
              ? 'Editar curso universitario'
              : 'Editar materia escolar'
            : isUniversity
              ? 'Nuevo curso universitario'
              : 'Nueva materia escolar'
        }
        icon="menu_book"
        width="520px"
        sheetClassName="aia-uni-drawer-sheet"
      >
        <form
          onSubmit={handleSubmitForm}
          className="student-drawer-form aia-uni-drawer-form"
          noValidate
        >
          <div className="student-drawer-body aia-uni-drawer-body">
            <div className="aia-uni-form-body">
              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Datos del curso / materia</span>
                <p className="aia-course-drawer-hint">
                  {isUniversity
                    ? 'Asigna el curso a un semestre para gestionar sus 2 cortes, 4 unidades y Trabajo TCC.'
                    : 'Asigna la materia a un grado escolar para centralizar su material de estudio.'}
                </p>

                <CatalogComboSelect
                  id="aia-course-name"
                  label="Nombre del curso o materia"
                  required
                  value={formState.nombre}
                  onChange={(val) => {
                    setFormState((prev) => ({ ...prev, nombre: val }));
                    if (formError) setFormError('');
                  }}
                  entries={availableCourseNames}
                  placeholder={
                    isUniversity
                      ? 'Seleccionar curso o agregar nuevo...'
                      : 'Seleccionar materia o agregar nueva...'
                  }
                  createOptionLabel={
                    isUniversity
                      ? '+ Agregar otro curso...'
                      : '+ Agregar otra materia...'
                  }
                  createPlaceholder={
                    isUniversity
                      ? 'Ej. Software project, Cálculo Multivariado...'
                      : 'Ej. Lectura Crítica, Emprendimiento...'
                  }
                  createAriaLabel="Nuevo nombre de curso o materia"
                  onCreateEntry={(raw) => {
                    const kind = isUniversity ? 'cursos_uni' : 'cursos_school';
                    const res = addUniversityCatalogEntry(kind, raw);
                    if (res.ok) refreshCatalog();
                    return res;
                  }}
                  onRenameEntry={(oldLabel, nextRaw) => {
                    const kind = isUniversity ? 'cursos_uni' : 'cursos_school';
                    const res = renameUniversityCatalogEntry(kind, oldLabel, nextRaw);
                    if (res.ok) refreshCatalog();
                    return res;
                  }}
                  onDeleteEntry={(label) => {
                    const kind = isUniversity ? 'cursos_uni' : 'cursos_school';
                    const res = removeUniversityCatalogEntry(kind, label);
                    refreshCatalog();
                    return res;
                  }}
                  isOpen={isFormOpen}
                />

                <div className="aia-uni-field">
                  <label id="aia-course-period-label" htmlFor="aia-course-period">
                    {isUniversity ? 'Semestre' : 'Grado'} <span className="required">*</span>
                  </label>
                  <CustomSelect
                    id="aia-course-period"
                    ariaLabelledBy="aia-course-period-label"
                    value={isUniversity ? formState.semestre : formState.grado}
                    onChange={(val) => {
                      setFormState((prev) =>
                        isUniversity ? { ...prev, semestre: val } : { ...prev, grado: val }
                      );
                      if (formError) setFormError('');
                    }}
                    options={periodFieldOptions}
                    placeholder={isUniversity ? 'Seleccionar semestre' : 'Seleccionar grado'}
                  />
                </div>
              </div>

              <div className="aia-uni-block">
                <span className="aia-uni-block-label">Objetivo y programa</span>

                {isUniversity && (
                  <>
                    <CatalogComboSelect
                      id="aia-course-faculty"
                      label="Facultad universitaria (opcional)"
                      value={formState.facultad}
                      onChange={(val) =>
                        setFormState((prev) => ({ ...prev, facultad: val }))
                      }
                      entries={availableFaculties}
                      placeholder="Seleccionar facultad (opcional)..."
                      emptyOptionLabel="Sin facultad específica"
                      createOptionLabel="+ Agregar otra facultad..."
                      createPlaceholder="Ej. Facultad de Artes y Humanidades"
                      createAriaLabel="Nueva facultad universitaria"
                      onCreateEntry={(raw) => {
                        const res = addUniversityCatalogEntry('facultades', raw);
                        if (res.ok) refreshCatalog();
                        return res;
                      }}
                      onRenameEntry={(oldLabel, nextRaw) => {
                        const res = renameUniversityCatalogEntry('facultades', oldLabel, nextRaw);
                        if (res.ok) refreshCatalog();
                        return res;
                      }}
                      onDeleteEntry={(label) => {
                        const res = removeUniversityCatalogEntry('facultades', label);
                        refreshCatalog();
                        return res;
                      }}
                      isOpen={isFormOpen}
                    />

                    <CatalogComboSelect
                      id="aia-course-program"
                      label="Programa académico (opcional)"
                      value={formState.programaAcademico}
                      onChange={(val) =>
                        setFormState((prev) => ({ ...prev, programaAcademico: val }))
                      }
                      entries={availablePrograms}
                      placeholder="Seleccionar programa (opcional)..."
                      emptyOptionLabel="Sin programa específico"
                      createOptionLabel="+ Agregar otro programa..."
                      createPlaceholder="Ej. Ingeniería Biomédica"
                      createAriaLabel="Nuevo programa académico"
                      onCreateEntry={(raw) => {
                        const res = addUniversityCatalogEntry('programas', raw, {
                          faculty: formState.facultad
                        });
                        if (res.ok) refreshCatalog();
                        return res;
                      }}
                      onRenameEntry={(oldLabel, nextRaw) => {
                        const res = renameUniversityCatalogEntry('programas', oldLabel, nextRaw);
                        if (res.ok) refreshCatalog();
                        return res;
                      }}
                      onDeleteEntry={(label) => {
                        const res = removeUniversityCatalogEntry('programas', label);
                        refreshCatalog();
                        return res;
                      }}
                      isOpen={isFormOpen}
                    />
                  </>
                )}

                <div className="aia-uni-field">
                  <label htmlFor="aia-course-objetivos">
                    Meta académica / Resultado de aprendizaje (opcional)
                  </label>
                  <textarea
                    id="aia-course-objetivos"
                    rows={3}
                    className="aia-uni-textarea"
                    placeholder="Ej. Diseñar e implementar proyectos colaborativos aplicando ingeniería ágil."
                    value={formState.objetivos}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, objetivos: e.target.value }))
                    }
                  />
                </div>
              </div>

              {formError && (
                <div className="aia-access-feedback error" role="alert">
                  {formError}
                </div>
              )}
            </div>
          </div>

          <div className="student-drawer-footer aia-uni-drawer-footer">
            <button
              type="button"
              className="aia-btn-secondary"
              onClick={handleCloseForm}
            >
              <span>Cancelar</span>
            </button>
            <button
              type="submit"
              className="aia-btn-success"
              style={{ flex: 1, justifyContent: 'center' }}
            >
              <span className="material-symbols-outlined aia-icon-18" aria-hidden="true">
                check
              </span>
              <span>{editingCourseId ? 'Guardar cambios' : 'Crear curso'}</span>
            </button>
          </div>
        </form>
      </RightDrawer>

      <ConfirmModal
        isOpen={Boolean(pendingDeleteCourse)}
        titleId="aia-delete-course-title"
        icon="delete_forever"
        title="¿Eliminar curso del catálogo?"
        cancelLabel="Cancelar"
        confirmLabel="Eliminar curso"
        confirmIcon="delete"
        confirmVariant="danger"
        onCancel={() => setPendingDeleteCourse(null)}
        onConfirm={handleConfirmDelete}
      >
        {pendingDeleteCourse && (
          <p>
            Se eliminará el curso <strong>{pendingDeleteCourse.nombre}</strong> junto con sus
            materiales y unidades cargadas. Los estudiantes ya registrados conservarán sus paquetes
            generados previamente.
          </p>
        )}
      </ConfirmModal>
    </div>
  );
}
