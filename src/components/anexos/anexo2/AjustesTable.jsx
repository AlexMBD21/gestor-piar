import { useEffect, useState, useMemo, useRef } from 'react';
import gsap from 'gsap';
import CollaborativeSection from '../../ui/CollaborativeSection';
import CustomSelect from '../../ui/CustomSelect';
import ConfirmModal from '../../ui/ConfirmModal';
import AreaCatalogModal from './AreaCatalogModal';
import { prefersReducedMotion, scrollBelowQuickNav } from '../../../lib/motionCraft';

const SCHOOL_PERIOD_OPTIONS = [
  { value: 'Primer Cuatrimestre', label: '1er Trimestre' },
  { value: 'Segundo Cuatrimestre', label: '2do Trimestre' },
  { value: 'Tercer Cuatrimestre', label: '3er Trimestre' },
  { value: 'Transversal', label: 'Transversal' }
];

const UNIVERSITY_PERIOD_OPTIONS = [
  { value: '1er Corte', label: '1er Corte' },
  { value: '2do Corte', label: '2do Corte' },
  { value: '3er Corte', label: '3er Corte' },
  { value: 'Semestre Completo', label: 'Semestre Completo' }
];

const STORAGE_KEY_AREAS = 'piar_areas_catalog_v1';

const DEFAULT_AREAS_CATALOG = [
  {
    area: 'Matemáticas',
    asignaturas: ['Aritmética', 'Álgebra', 'Geometría', 'Estadística', 'Trigonometría', 'Cálculo']
  },
  {
    area: 'Ciencias Naturales',
    asignaturas: ['Biología', 'Química', 'Física', 'Educación Ambiental']
  },
  {
    area: 'Ciencias Sociales',
    asignaturas: ['Historia', 'Geografía', 'Constitución y Democracia', 'Cátedra de la Paz', 'Filosofía']
  },
  {
    area: 'Español y Literatura',
    asignaturas: ['Lengua Castellana', 'Literatura', 'Comprensión Lectora', 'Lectoescritura']
  },
  {
    area: 'Inglés (Idioma Extranjero)',
    asignaturas: []
  },
  {
    area: 'Educación Artística',
    asignaturas: ['Artes Plásticas', 'Música', 'Danza', 'Teatro']
  },
  {
    area: 'Educación Física',
    asignaturas: ['Educación Física', 'Recreación y Deporte']
  },
  {
    area: 'Tecnología e Informática',
    asignaturas: ['Informática', 'Tecnología']
  },
  {
    area: 'Educación Ética y Valores',
    asignaturas: []
  },
  {
    area: 'Educación Religiosa',
    asignaturas: []
  }
];

function loadSavedAreasCatalog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AREAS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default catalog
  }
  return DEFAULT_AREAS_CATALOG;
}

function normalizeTrimestre(val, isUniversityPiar = false) {
  if (!val) return '';
  const s = String(val).trim().toLowerCase();
  if (isUniversityPiar) {
    if (s.includes('semestre') || s.includes('transversal')) return 'Semestre Completo';
    if (s.includes('primer') || s.includes('1er') || s.includes('1°')) return '1er Corte';
    if (s.includes('segundo') || s.includes('2do') || s.includes('2°')) return '2do Corte';
    if (s.includes('tercer') || s.includes('3er') || s.includes('3°')) return '3er Corte';
    return val;
  }
  if (s.includes('primer') || s.includes('1er') || s.includes('1°')) return 'Primer Cuatrimestre';
  if (s.includes('segundo') || s.includes('2do') || s.includes('2°')) return 'Segundo Cuatrimestre';
  if (s.includes('tercer') || s.includes('3er') || s.includes('3°')) return 'Tercer Cuatrimestre';
  if (s.includes('transversal')) return 'Transversal';
  return val;
}

export default function AjustesTable({
  list,
  studentData,
  onUpdate,
  docentesElaboran = '',
  isUniversityPiar = false
}) {
  const periodOptions = isUniversityPiar ? UNIVERSITY_PERIOD_OPTIONS : SCHOOL_PERIOD_OPTIONS;
  const defaultPeriodValue = periodOptions[0].value;
  const rawAjustes = useMemo(
    () => list || studentData?.anexo2?.ajustesRazonables || [],
    [list, studentData?.anexo2?.ajustesRazonables]
  );

  const effectiveDocentesElaboran = docentesElaboran || studentData?.anexo2?.general?.docentesElaboran || '';

  const suggestedDocentes = useMemo(() => {
    if (!effectiveDocentesElaboran || typeof effectiveDocentesElaboran !== 'string') return [];
    const set = new Set();
    effectiveDocentesElaboran.split(',').forEach(entry => {
      const trimmed = entry.trim();
      if (!trimmed) return;
      set.add(trimmed);
      const cleanName = trimmed.replace(/\s*\([^)]*\)/g, '').trim();
      if (cleanName && cleanName !== trimmed) {
        set.add(cleanName);
      }
    });
    return Array.from(set);
  }, [effectiveDocentesElaboran]);

  // Migración y normalización al vuelo para compatibilidad con la estructura anterior y datos de BD
  const ajustes = rawAjustes.map(item => {
    const rawTrimestres = item.trimestres || [
      {
        id: item.id + '-t1',
        trimestre: item.trimestre || '',
        objetivos: item.objetivos || '',
        barreras: item.barreras || item.bareras || '',
        ajustes: item.ajustes || '',
        evaluacion: item.evaluacion || ''
      }
    ];

    return {
      ...item,
      trimestres: rawTrimestres.map(t => ({
        ...t,
        trimestre: normalizeTrimestre(t.trimestre, isUniversityPiar)
      }))
    };
  });

  const [areasCatalog, setAreasCatalog] = useState(loadSavedAreasCatalog);
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAsignaturaInput, setNewAsignaturaInput] = useState('');
  const [tempAsignaturas, setTempAsignaturas] = useState([]);
  const [editingAreaOriginalName, setEditingAreaOriginalName] = useState(null);
  const [targetRowIdForNewArea, setTargetRowIdForNewArea] = useState(null);
  const areaModalBodyRef = useRef(null);
  const areaNameInputRef = useRef(null);

  const [deleteModalAjuste, setDeleteModalAjuste] = useState(null);
  const [deleteModalTrimestre, setDeleteModalTrimestre] = useState(null); // { areaId, trimestreId, label }
  const [activeTabs, setActiveTabs] = useState({}); // { [areaId]: tabIndex }
  const [customDocenteIds, setCustomDocenteIds] = useState({}); // { [areaId]: true/false }
  const [expandedAreaIds, setExpandedAreaIds] = useState({}); // Todas contraídas por defecto
  const [justAddedAreaId, setJustAddedAreaId] = useState(null);
  const pendingFocusAreaIdRef = useRef(null);
  const areaCardRefs = useRef({});
  const areaBodyWrapRefs = useRef({});
  const collapseMountedRef = useRef(false);

  const toggleAreaExpanded = (areaId) => {
    setExpandedAreaIds(prev => ({ ...prev, [areaId]: !prev[areaId] }));
  };

  const allAreasExpanded =
    ajustes.length > 0 && ajustes.every(item => Boolean(expandedAreaIds[item.id]));

  const handleToggleAllAreas = () => {
    if (allAreasExpanded) {
      setExpandedAreaIds({});
    } else {
      const next = {};
      ajustes.forEach(item => {
        next[item.id] = true;
      });
      setExpandedAreaIds(next);
    }
  };

  // Animación fluida GSAP (desplegar y contraer) 100% inmune a StrictMode + overflow visible al abrir
  useEffect(() => {
    const tweens = [];
    const reduced = prefersReducedMotion();
    const isInitial = !collapseMountedRef.current;

    ajustes.forEach(item => {
      const wrapEl = areaBodyWrapRefs.current[item.id];
      const cardEl = areaCardRefs.current[item.id];
      if (!wrapEl) return;

      const isOpen = Boolean(expandedAreaIds[item.id]);

      if (isInitial || reduced) {
        gsap.killTweensOf(wrapEl);
        gsap.set(wrapEl, {
          height: isOpen ? 'auto' : 0,
          opacity: isOpen ? 1 : 0,
          overflow: isOpen ? 'visible' : 'hidden'
        });
        return;
      }

      const currentH = wrapEl.offsetHeight;

      if (isOpen && currentH <= 1) {
        gsap.killTweensOf(wrapEl);
        gsap.set(wrapEl, { height: 'auto', overflow: 'hidden' });
        const targetH = wrapEl.scrollHeight;
        gsap.set(wrapEl, { height: 0, opacity: 0, overflow: 'hidden' });

        tweens.push(
          gsap.to(wrapEl, {
            height: targetH,
            opacity: 1,
            duration: 0.44,
            ease: 'back.out(1.16)',
            onComplete: () => {
              gsap.set(wrapEl, { height: 'auto', overflow: 'visible' });
            }
          })
        );

        if (cardEl) {
          tweens.push(
            gsap.fromTo(
              cardEl,
              { scaleX: 1.006, scaleY: 0.986, transformOrigin: 'center top' },
              {
                scaleX: 1,
                scaleY: 1,
                duration: 0.52,
                ease: 'elastic.out(1.05, 0.5)',
                clearProps: 'transform'
              }
            )
          );
        }
      } else if (!isOpen && currentH > 1) {
        gsap.killTweensOf(wrapEl);
        gsap.set(wrapEl, { height: currentH, overflow: 'hidden' });

        tweens.push(
          gsap.to(wrapEl, {
            height: 0,
            opacity: 0,
            duration: 0.32,
            ease: 'power3.inOut',
            onComplete: () => {
              if (cardEl) {
                const bounce = gsap.fromTo(
                  cardEl,
                  { scaleX: 1.006, scaleY: 0.985, transformOrigin: 'center top' },
                  {
                    scaleX: 1,
                    scaleY: 1,
                    duration: 0.44,
                    ease: 'elastic.out(1.05, 0.48)',
                    clearProps: 'transform'
                  }
                );
                tweens.push(bounce);
              }
            }
          })
        );
      } else if (!isOpen) {
        gsap.set(wrapEl, { height: 0, opacity: 0, overflow: 'hidden' });
      }
    });

    collapseMountedRef.current = true;

    return () => {
      tweens.forEach(tw => tw.kill());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandedAreaIds, ajustes.length]);

  useEffect(() => {
    const targetId = pendingFocusAreaIdRef.current;
    if (!targetId) return undefined;
    const cardEl = areaCardRefs.current[targetId];
    if (!cardEl) return undefined;

    pendingFocusAreaIdRef.current = null;
    const stopScroll = scrollBelowQuickNav(cardEl, {
      minClearance: 140,
      extraTop: 28,
      viewportRatio: 0.28
    });

    const firstControl = cardEl.querySelector(
      '.ajuste-toolbar-field--area .custom-select-trigger, .ajuste-toolbar-field--area input'
    );
    const focusTimer = window.setTimeout(() => {
      if (firstControl && typeof firstControl.focus === 'function') {
        firstControl.focus({ preventScroll: true });
      }
    }, prefersReducedMotion() ? 40 : 420);

    const highlightTimer = window.setTimeout(() => {
      setJustAddedAreaId((curr) => (curr === targetId ? null : curr));
    }, 1900);

    return () => {
      stopScroll();
      window.clearTimeout(focusTimer);
      window.clearTimeout(highlightTimer);
    };
  }, [ajustes.length]);

  // Combinar el catálogo guardado con cualquier área/asignatura que ya venga en el PIAR actual
  const effectiveAreasCatalog = useMemo(() => {
    const next = areasCatalog.map(c => ({ ...c, asignaturas: [...(c.asignaturas || [])] }));

    rawAjustes.forEach(item => {
      const areaName = (item.area || '').trim();
      if (!areaName || areaName.toLowerCase().includes('otras')) return;

      const existingIdx = next.findIndex(c => c.area.toLowerCase() === areaName.toLowerCase());
      const asigName = (item.asignatura || '').trim();

      if (existingIdx === -1) {
        next.push({
          area: areaName,
          asignaturas: asigName ? [asigName] : []
        });
      } else if (asigName) {
        const hasAsig = next[existingIdx].asignaturas.some(a => a.toLowerCase() === asigName.toLowerCase());
        if (!hasAsig) {
          next[existingIdx].asignaturas.push(asigName);
        }
      }
    });

    return next;
  }, [areasCatalog, rawAjustes]);

  const saveCatalog = (updatedCatalog) => {
    setAreasCatalog(updatedCatalog);
    try {
      localStorage.setItem(STORAGE_KEY_AREAS, JSON.stringify(updatedCatalog));
    } catch {
      // ignore storage errors
    }
  };

  const handleOpenAreaModal = (areaToEdit = null, targetRowId = null) => {
    setTargetRowIdForNewArea(targetRowId);
    if (areaToEdit) {
      setEditingAreaOriginalName(areaToEdit.area);
      setNewAreaName(areaToEdit.area);
      setTempAsignaturas([...(areaToEdit.asignaturas || [])]);
    } else {
      setEditingAreaOriginalName(null);
      setNewAreaName('');
      setTempAsignaturas([]);
    }
    setNewAsignaturaInput('');
    setIsAreaModalOpen(true);

    // Al editar una creada o abrir el modal, subir suavemente hasta el formulario superior
    window.requestAnimationFrame(() => {
      if (areaModalBodyRef.current) {
        areaModalBodyRef.current.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth'
        });
      }
      if (areaToEdit && areaNameInputRef.current) {
        areaNameInputRef.current.focus({ preventScroll: true });
      }
    });
  };

  const handleCloseAreaModal = () => {
    setIsAreaModalOpen(false);
    setEditingAreaOriginalName(null);
    setNewAreaName('');
    setTempAsignaturas([]);
    setNewAsignaturaInput('');
    setTargetRowIdForNewArea(null);
  };

  const handleAddTempAsignatura = () => {
    const trimmed = newAsignaturaInput.trim();
    if (!trimmed) return;
    if (!tempAsignaturas.some(a => a.toLowerCase() === trimmed.toLowerCase())) {
      setTempAsignaturas(prev => [...prev, trimmed]);
    }
    setNewAsignaturaInput('');
  };

  const handleRemoveTempAsignatura = (asigToRemove) => {
    setTempAsignaturas(prev => prev.filter(a => a !== asigToRemove));
  };

  const handleSaveAreaModal = () => {
    const trimmedArea = newAreaName.trim();
    if (!trimmedArea) return;

    // Si quedó texto escrito en el input de asignatura, agregarlo automáticamente al guardar
    const pendingAsig = newAsignaturaInput.trim();
    const finalAsignaturas = [...tempAsignaturas];
    if (pendingAsig && !finalAsignaturas.some(a => a.toLowerCase() === pendingAsig.toLowerCase())) {
      finalAsignaturas.push(pendingAsig);
    }

    let updatedCatalog;
    if (editingAreaOriginalName) {
      updatedCatalog = effectiveAreasCatalog.map(item =>
        item.area.toLowerCase() === editingAreaOriginalName.toLowerCase()
          ? { area: trimmedArea, asignaturas: finalAsignaturas }
          : item
      );
    } else {
      const existingIndex = effectiveAreasCatalog.findIndex(item => item.area.toLowerCase() === trimmedArea.toLowerCase());
      if (existingIndex !== -1) {
        const mergedAsigs = Array.from(new Set([...effectiveAreasCatalog[existingIndex].asignaturas, ...finalAsignaturas]));
        updatedCatalog = effectiveAreasCatalog.map((item, idx) =>
          idx === existingIndex ? { area: trimmedArea, asignaturas: mergedAsigs } : item
        );
      } else {
        updatedCatalog = [...effectiveAreasCatalog, { area: trimmedArea, asignaturas: finalAsignaturas }];
      }
    }

    saveCatalog(updatedCatalog);

    // Si se abrió desde una fila en particular o se renombró un área existente, actualizar las filas correspondientes
    if (targetRowIdForNewArea) {
      const updatedAjustes = ajustes.map(item =>
        item.id === targetRowIdForNewArea
          ? { ...item, area: trimmedArea, asignatura: finalAsignaturas[0] || '' }
          : item
      );
      handleUpdate(updatedAjustes);
      handleCloseAreaModal();
    } else if (editingAreaOriginalName && editingAreaOriginalName !== trimmedArea) {
      const updatedAjustes = ajustes.map(item =>
        (item.area || '').toLowerCase() === editingAreaOriginalName.toLowerCase()
          ? { ...item, area: trimmedArea }
          : item
      );
      handleUpdate(updatedAjustes);
    } else if (!editingAreaOriginalName && !targetRowIdForNewArea) {
      // Si se crea una nueva área desde el botón principal, agregarla directamente al inicio (arriba) de la tabla
      const newAreaId = 'ar-' + Date.now();
      const newAjuste = {
        id: newAreaId,
        area: trimmedArea,
        asignatura: finalAsignaturas[0] || '',
        docente: suggestedDocentes.length === 1 ? suggestedDocentes[0] : '',
        trimestres: [
          {
            id: 't-' + Date.now(),
            trimestre: defaultPeriodValue,
            objetivos: '',
            barreras: '',
            ajustes: '',
            evaluacion: ''
          }
        ]
      };
      pendingFocusAreaIdRef.current = newAreaId;
      setExpandedAreaIds(prev => ({ ...prev, [newAreaId]: true }));
      setJustAddedAreaId(newAreaId);
      handleUpdate([newAjuste, ...ajustes]);
      handleCloseAreaModal();
    }

    setEditingAreaOriginalName(null);
    setNewAreaName('');
    setTempAsignaturas([]);
    setNewAsignaturaInput('');
  };

  const handleDeleteAreaFromCatalog = (areaName) => {
    const updatedCatalog = effectiveAreasCatalog.filter(item => item.area.toLowerCase() !== areaName.toLowerCase());
    saveCatalog(updatedCatalog);
    if (editingAreaOriginalName && editingAreaOriginalName.toLowerCase() === areaName.toLowerCase()) {
      setEditingAreaOriginalName(null);
      setNewAreaName('');
      setTempAsignaturas([]);
    }
  };

  const handleUpdate = (updated) => {
    if (typeof onUpdate === 'function') {
      if (onUpdate.length >= 3) {
        onUpdate('anexo2', 'ajustesRazonables', updated);
      } else {
        onUpdate(updated);
      }
    }
  };

  const handleAddField = () => {
    const newAreaId = 'ar-' + Date.now();
    const newAjuste = {
      id: newAreaId,
      area: '',
      asignatura: '',
      docente: suggestedDocentes.length === 1 ? suggestedDocentes[0] : '',
      trimestres: [
        {
          id: 't-' + Date.now(),
          trimestre: defaultPeriodValue,
          objetivos: '',
          barreras: '',
          ajustes: '',
          evaluacion: ''
        }
      ]
    };

    // Insertar arriba (al inicio), expandirla automáticamente y señalarla con scroll suave
    pendingFocusAreaIdRef.current = newAreaId;
    setExpandedAreaIds(prev => ({ ...prev, [newAreaId]: true }));
    setJustAddedAreaId(newAreaId);
    const updated = [newAjuste, ...ajustes];
    handleUpdate(updated);
  };

  const handleAddTrimestre = (areaId) => {
    const updated = ajustes.map(item => {
      if (item.id === areaId) {
        const usedValues = item.trimestres.map(t => t.trimestre);
        const nextOption = periodOptions.find(opt => !usedValues.includes(opt.value));
        const autoPeriod = nextOption ? nextOption.value : '';

        const newTrimestre = {
          id: 't-' + Date.now(),
          trimestre: autoPeriod,
          objetivos: '',
          barreras: '',
          ajustes: '',
          evaluacion: ''
        };
        const newTrimestres = [...item.trimestres, newTrimestre];
        setActiveTabs(prev => ({ ...prev, [areaId]: newTrimestres.length - 1 }));
        return { ...item, trimestres: newTrimestres };
      }
      return item;
    });
    handleUpdate(updated);
  };

  const handleRequestRemoveTrimestre = (areaId, trimestre, trimestreId) => {
    const label = trimestre
      ? trimestre
          .replace('Primer Cuatrimestre', '1er Trimestre')
          .replace('Segundo Cuatrimestre', '2do Trimestre')
          .replace('Tercer Cuatrimestre', '3er Trimestre')
          .replace('Primer ', '1er ')
          .replace('Segundo ', '2do ')
          .replace('Tercer ', '3er ')
      : isUniversityPiar
        ? 'este corte'
        : 'este trimestre';
    setDeleteModalTrimestre({ areaId, trimestreId, label });
  };

  const handleCloseDeleteTrimestreModal = () => {
    setDeleteModalTrimestre(null);
  };

  const handleConfirmDeleteTrimestre = () => {
    if (deleteModalTrimestre) {
      handleRemoveTrimestre(deleteModalTrimestre.areaId, deleteModalTrimestre.trimestreId);
      setDeleteModalTrimestre(null);
    }
  };

  const handleRemoveTrimestre = (areaId, trimestreId) => {
    const updated = ajustes.map(item => {
      if (item.id === areaId) {
        const newTrimestres = item.trimestres.filter(t => t.id !== trimestreId);
        const currentTab = activeTabs[areaId] || 0;
        if (currentTab >= newTrimestres.length) {
          setActiveTabs(prev => ({ ...prev, [areaId]: Math.max(0, newTrimestres.length - 1) }));
        }
        return { ...item, trimestres: newTrimestres };
      }
      return item;
    });
    handleUpdate(updated);
  };

  const handleChangeArea = (id, field, value) => {
    const updated = ajustes.map(item => {
      if (item.id !== id) return item;
      if (field === 'area' && !isUniversityPiar) {
        // Al cambiar de Área en el desplegable escolar, reiniciamos la asignatura para que elija una de la nueva área
        return { ...item, area: value, asignatura: '' };
      }
      return { ...item, [field]: value };
    });
    handleUpdate(updated);
  };

  const handleChangeTrimestre = (areaId, trimestreId, field, value) => {
    const updated = ajustes.map(item => {
      if (item.id === areaId) {
        const newTrimestres = item.trimestres.map(t => t.id === trimestreId ? { ...t, [field]: value } : t);
        return { ...item, trimestres: newTrimestres };
      }
      return item;
    });
    handleUpdate(updated);
  };

  const handleDeleteRequest = (id) => {
    setDeleteModalAjuste(id);
  };

  const handleCloseDeleteModal = () => {
    setDeleteModalAjuste(null);
  };

  const handleConfirmDelete = () => {
    if (deleteModalAjuste) {
      const removedId = deleteModalAjuste;
      const updated = ajustes.filter(item => item.id !== removedId);
      setExpandedAreaIds(prev => {
        if (!prev[removedId]) return prev;
        const next = { ...prev };
        delete next[removedId];
        return next;
      });
      handleUpdate(updated);
      setDeleteModalAjuste(null);
    }
  };

  return (
    <CollaborativeSection sectionKey="anexo2-ajustes" className="print-page">
      <div className="card-title-container" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <h3 className="card-title">
          6. Ajustes Razonables
          {ajustes.length > 0 && (
            <span className="aia-materials-count-pill aia-tabular">{ajustes.length}</span>
          )}
        </h3>
        <div className="no-print" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {ajustes.length >= 2 && (
            <button
              type="button"
              className="btn-md3-outlined btn-sm"
              onClick={handleToggleAllAreas}
              title={allAreasExpanded ? 'Contraer todas las áreas' : 'Expandir todas las áreas'}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>
                {allAreasExpanded ? 'unfold_less' : 'unfold_more'}
              </span>
              <span>{allAreasExpanded ? 'Contraer' : 'Expandir'}</span>
            </button>
          )}
          {!isUniversityPiar && (
            <button
              type="button"
              className="btn-md3-outlined btn-sm"
              onClick={() => handleOpenAreaModal(null, null)}
              title="Crear nueva área o asociar asignaturas"
            >
              <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>category</span>
              <span>Catálogo</span>
            </button>
          )}
          <button
            type="button"
            id="btn-add-ajuste"
            className="btn-md3-filled btn-sm"
            onClick={handleAddField}
            title={isUniversityPiar ? 'Agregar nuevo curso o asignatura al PIAR' : 'Agregar nueva área al PIAR'}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '17px' }}>add</span>
            <span>{isUniversityPiar ? 'Nuevo curso' : 'Nueva área'}</span>
          </button>
        </div>
      </div>

      <div className="ajustes-areas-container" id="tabla-ajustes-razonables">
        {ajustes.length === 0 ? (
          <div className="ajuste-area-card" style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '28px', color: 'var(--primary)', opacity: 0.8 }}>playlist_add</span>
              <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.92rem' }}>Sin ajustes razonables registrados</span>
              <span style={{ fontSize: '0.82rem' }}>
                {isUniversityPiar ? (
                  <>Haz clic en <strong>&ldquo;Nuevo curso&rdquo;</strong> para registrar la primera asignatura del programa.</>
                ) : (
                  <>Haz clic en <strong>&ldquo;Agregar Área al PIAR&rdquo;</strong> para registrar la primera área o asignatura.</>
                )}
              </span>
            </div>
          </div>
        ) : (
          [
            ...ajustes.filter(item => !(item.area && item.area.toLowerCase().includes('otras'))),
            ...ajustes.filter(item => item.area && item.area.toLowerCase().includes('otras'))
          ].map(item => {
            const activeTab = activeTabs[item.id] || 0;
            const canAddMoreTrimestre = item.trimestres.length < periodOptions.length;
            const isOtrasRow = Boolean(item.area && item.area.toLowerCase().includes('otras'));

            // Buscar el área seleccionada en el catálogo para saber si tiene asignaturas asociadas
            const matchedAreaObj = effectiveAreasCatalog.find(
              c => c.area.toLowerCase() === (item.area || '').trim().toLowerCase()
            );
            const associatedAsignaturas = matchedAreaObj?.asignaturas || [];
            const hasAssociatedAsignaturas = associatedAsignaturas.length > 0;

            const areaSelectOptions = [
              ...effectiveAreasCatalog.map(c => ({
                value: c.area,
                label: c.area
              })),
              { value: '__create_new_area__', label: '➕ Crear nueva área / asociar asignaturas...' }
            ];

            const asignaturaSelectOptions = [
              { value: '', label: 'Solo el área (General)' },
              ...associatedAsignaturas.map(asig => ({ value: asig, label: asig })),
              { value: '__manage_asignaturas__', label: '⚙️ Asociar otra asignatura a esta área...' }
            ];

            const currentTrimestre = item.trimestres[activeTab] || item.trimestres[0] || {
              id: 't-' + Date.now(),
              trimestre: defaultPeriodValue,
              objetivos: '',
              barreras: '',
              ajustes: '',
              evaluacion: ''
            };

            const isExpanded = Boolean(expandedAreaIds[item.id]);
            const filledFieldsCount = [
              currentTrimestre.objetivos,
              currentTrimestre.barreras,
              currentTrimestre.ajustes,
              currentTrimestre.evaluacion
            ].filter(v => String(v || '').trim().length > 0).length;
            const summaryTitle = item.area
              ? item.asignatura
                ? `${item.area} · ${item.asignatura}`
                : item.area
              : isUniversityPiar
                ? 'Nuevo curso (sin nombre)'
                : 'Nueva área (sin seleccionar)';

            return (
              <div
                key={item.id}
                ref={(el) => {
                  if (el) areaCardRefs.current[item.id] = el;
                  else delete areaCardRefs.current[item.id];
                }}
                className={`ajuste-area-card ${isExpanded ? 'is-expanded' : 'is-collapsed'} ${justAddedAreaId === item.id ? 'anexo-card-just-added' : ''}`}
              >
                {/* Cabecera compacta contraíble (1 línea escaneable en 2 segundos) */}
                <div className="ajuste-area-summary-bar no-print">
                  <button
                    type="button"
                    className="ajuste-area-summary-trigger"
                    onClick={() => toggleAreaExpanded(item.id)}
                    aria-expanded={isExpanded}
                    title={isExpanded ? `Contraer ${summaryTitle}` : `Expandir y editar ${summaryTitle}`}
                  >
                    <span className="ajuste-summary-chevron-box" aria-hidden="true">
                      <span className={`material-symbols-outlined aia-chevron-rotatable ${isExpanded ? 'is-open' : ''}`}>
                        expand_more
                      </span>
                    </span>
                    <div className="ajuste-summary-main">
                      <strong className={`ajuste-summary-title ${!item.area ? 'is-empty' : ''}`}>
                        {summaryTitle}
                      </strong>
                      {item.docente && (
                        <span className="ajuste-summary-docente">
                          <span className="material-symbols-outlined" aria-hidden="true">person</span>
                          <span>{item.docente}</span>
                        </span>
                      )}
                    </div>
                    <div className="ajuste-summary-badges">
                      <span className="ajuste-summary-pill aia-tabular">
                        {item.trimestres.length}{' '}
                        {isUniversityPiar
                          ? item.trimestres.length === 1
                            ? 'corte'
                            : 'cortes'
                          : item.trimestres.length === 1
                            ? 'trim.'
                            : 'trims.'}
                      </span>
                      <span
                        className={`ajuste-summary-pill aia-tabular ${
                          filledFieldsCount === 4 ? 'is-complete' : filledFieldsCount > 0 ? 'is-partial' : 'is-empty'
                        }`}
                        title={`${filledFieldsCount} de 4 campos diligenciados en el periodo activo`}
                      >
                        {filledFieldsCount === 4 ? '✓ 4/4' : `${filledFieldsCount}/4`}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="btn-delete-area-card"
                    onClick={() => handleDeleteRequest(item.id)}
                    title="Eliminar esta área del PIAR"
                    aria-label={`Eliminar ${summaryTitle}`}
                  >
                    <span className="material-symbols-outlined">delete</span>
                  </button>
                </div>

                {/* Cuerpo desplegable con selectores, periodos y 4 campos */}
                <div
                  ref={(el) => {
                    if (el) areaBodyWrapRefs.current[item.id] = el;
                    else delete areaBodyWrapRefs.current[item.id];
                  }}
                  className={`ajuste-area-collapse-wrap ${isExpanded ? 'is-open' : 'is-collapsed'}`}
                  aria-hidden={!isExpanded}
                >
                  {/* Barra horizontal superior de datos del Área, Docente y Trimestres */}
                  <div className="ajuste-area-toolbar no-print">
                  <div className="ajuste-toolbar-left">
                    {/* Área o Curso Universitario */}
                    <div className="ajuste-toolbar-field ajuste-toolbar-field--area">
                      <label className="ajuste-toolbar-label" htmlFor={`area-input-${item.id}`}>
                        <span className="material-symbols-outlined">
                          {isUniversityPiar ? 'menu_book' : 'category'}
                        </span>
                        {isUniversityPiar ? 'Curso / Asignatura' : 'Área'}
                      </label>
                      {isUniversityPiar || isOtrasRow ? (
                        <input
                          type="text"
                          id={`area-input-${item.id}`}
                          className="table-input ajuste-docente-input-compact"
                          value={item.area || ''}
                          onChange={e => handleChangeArea(item.id, 'area', e.target.value)}
                          placeholder={
                            isUniversityPiar
                              ? 'Ej. Cálculo Diferencial, Programación Web...'
                              : ''
                          }
                          style={{ fontWeight: 600 }}
                        />
                      ) : (
                        <CustomSelect
                          value={item.area || ''}
                          onChange={val => {
                            if (val === '__create_new_area__') {
                              handleOpenAreaModal(null, item.id);
                            } else {
                              handleChangeArea(item.id, 'area', val);
                            }
                          }}
                          options={areaSelectOptions}
                          placeholder="Seleccionar Área..."
                        />
                      )}
                    </div>

                    {/* Asignatura (escolar) o Componente / Código (universitario) */}
                    {isUniversityPiar ? (
                      <div className="ajuste-toolbar-field ajuste-toolbar-field--asig">
                        <label className="ajuste-toolbar-label" htmlFor={`asig-input-${item.id}`}>
                          <span className="material-symbols-outlined">tag</span>
                          Componente / Código
                        </label>
                        <input
                          type="text"
                          id={`asig-input-${item.id}`}
                          className="table-input ajuste-docente-input-compact"
                          value={item.asignatura || ''}
                          onChange={e => handleChangeArea(item.id, 'asignatura', e.target.value)}
                          placeholder="Opcional (Ej. Núcleo básico)"
                        />
                      </div>
                    ) : (
                      item.area && hasAssociatedAsignaturas && (
                        <div className="ajuste-toolbar-field ajuste-toolbar-field--asig">
                          <label className="ajuste-toolbar-label">
                            <span className="material-symbols-outlined">menu_book</span>
                            Asignatura
                          </label>
                          <CustomSelect
                            value={item.asignatura || ''}
                            onChange={val => {
                              if (val === '__manage_asignaturas__') {
                                handleOpenAreaModal(matchedAreaObj || { area: item.area, asignaturas: [] }, item.id);
                              } else {
                                handleChangeArea(item.id, 'asignatura', val);
                              }
                            }}
                            options={asignaturaSelectOptions}
                            placeholder="Solo el área..."
                          />
                        </div>
                      )
                    )}

                    {/* Docente como DESPLEGABLE con los docentes que elaboran */}
                    <div className="ajuste-toolbar-field ajuste-toolbar-field--docente">
                      <label className="ajuste-toolbar-label" htmlFor={`docente-input-${item.id}`}>
                        <span className="material-symbols-outlined">person</span>
                        Docente
                      </label>
                      {customDocenteIds[item.id] ? (
                        <div className="ajuste-docente-custom-wrap">
                          <input
                            type="text"
                            id={`docente-input-${item.id}`}
                            className="ajuste-docente-input-compact"
                            value={item.docente || ''}
                            onChange={e => handleChangeArea(item.id, 'docente', e.target.value)}
                            placeholder="Nombre del docente..."
                            autoFocus
                          />
                          {suggestedDocentes.length > 0 && (
                            <button
                              type="button"
                              className="btn-switch-docente-mode"
                              onClick={() => setCustomDocenteIds(prev => ({ ...prev, [item.id]: false }))}
                              title="Volver al desplegable de docentes"
                            >
                              <span className="material-symbols-outlined">format_list_bulleted</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <CustomSelect
                          value={item.docente || ''}
                          onChange={val => {
                            if (val === '__custom_docente__') {
                              setCustomDocenteIds(prev => ({ ...prev, [item.id]: true }));
                            } else {
                              handleChangeArea(item.id, 'docente', val);
                            }
                          }}
                          options={
                            suggestedDocentes.length > 0
                              ? [
                                  ...suggestedDocentes.map(doc => ({ value: doc, label: doc })),
                                  ...(item.docente && !suggestedDocentes.includes(item.docente)
                                    ? [{ value: item.docente, label: item.docente }]
                                    : []),
                                  { value: '__custom_docente__', label: '✏️ Escribir otro docente...' }
                                ]
                              : [
                                  ...(item.docente ? [{ value: item.docente, label: item.docente }] : []),
                                  { value: '__custom_docente__', label: '✏️ Escribir docente...' }
                                ]
                          }
                          placeholder={suggestedDocentes.length > 0 ? "Seleccionar Docente..." : "Escribir docente..."}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Fila 2: Trimestres Debajo (Barra horizontal dedicada con libertad de elección) */}
                <div className="ajuste-area-trimestres-bar no-print">
                  <div className="trimestres-tabs-horizontal">
                    <span className="ajuste-trimestres-bar-label">
                      <span className="material-symbols-outlined" style={{ fontSize: '15px', color: 'var(--primary)' }}>calendar_month</span>
                      Periodos:
                    </span>
                    {item.trimestres.map((t, index) => {
                      const rawLabel = t.trimestre || periodOptions[index]?.value || (isUniversityPiar ? `Corte ${index + 1}` : `Trimestre ${index + 1}`);
                      const pillLabel = isUniversityPiar
                        ? rawLabel
                        : rawLabel
                            .replace('Primer Cuatrimestre', '1er Trimestre')
                            .replace('Segundo Cuatrimestre', '2do Trimestre')
                            .replace('Tercer Cuatrimestre', '3er Trimestre')
                            .replace('Primer ', '1er ')
                            .replace('Segundo ', '2do ')
                            .replace('Tercer ', '3er ');

                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`trimestre-tab-pill ${activeTab === index ? 'active' : ''}`}
                          onClick={() => setActiveTabs(prev => ({ ...prev, [item.id]: index }))}
                        >
                          <span>{pillLabel}</span>
                          {item.trimestres.length > 1 && (
                            <span
                              className="material-symbols-outlined trimestre-tab-remove"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRequestRemoveTrimestre(item.id, t.trimestre, t.id);
                              }}
                              title="Eliminar periodo"
                              style={{ fontSize: '14px', marginLeft: '4px' }}
                            >
                              close
                            </span>
                          )}
                        </button>
                      );
                    })}

                    <select
                      aria-label={isUniversityPiar ? 'Corte académico activo' : 'Periodo activo'}
                      className="form-control"
                      style={{
                        width: 'auto',
                        minWidth: '148px',
                        padding: '4px 10px',
                        fontSize: '0.8rem',
                        height: '30px'
                      }}
                      value={currentTrimestre.trimestre || defaultPeriodValue}
                      onChange={e =>
                        handleChangeTrimestre(item.id, currentTrimestre.id, 'trimestre', e.target.value)
                      }
                    >
                      {periodOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="btn-add-trimestre-compact"
                      onClick={() => handleAddTrimestre(item.id)}
                      disabled={!canAddMoreTrimestre}
                      title={canAddMoreTrimestre ? 'Agregar otro periodo' : 'Todos los periodos han sido agregados'}
                    >
                      <span className="material-symbols-outlined">add</span>
                      <span>{isUniversityPiar ? 'Corte' : 'Periodo'}</span>
                    </button>
                  </div>
                </div>

                {/* Grid de 4 columnas para los campos de este periodo */}
                <div className="ajuste-area-fields-grid no-print">
                  <div className="ajuste-column">
                    <div className="ajuste-column-header">
                      {isUniversityPiar
                        ? 'Objetivos / Resultados de Aprendizaje'
                        : 'Objetivos / Propósitos (Grado - DBA)'}
                    </div>
                    <textarea
                      className="table-textarea"
                      value={currentTrimestre.objetivos || ''}
                      onChange={e => handleChangeTrimestre(item.id, currentTrimestre.id, 'objetivos', e.target.value)}
                      placeholder="Objetivos o propósitos planteados para este periodo..."
                      rows={4}
                    />
                  </div>
                  <div className="ajuste-column">
                    <div className="ajuste-column-header">Barreras Evidenciadas</div>
                    <textarea
                      className="table-textarea"
                      value={currentTrimestre.barreras || ''}
                      onChange={e => handleChangeTrimestre(item.id, currentTrimestre.id, 'barreras', e.target.value)}
                      placeholder={
                        isUniversityPiar
                          ? 'Barreras que se evidencian en el contexto universitario...'
                          : 'Barreras que se evidencian en el contexto escolar...'
                      }
                      rows={4}
                    />
                  </div>
                  <div className="ajuste-column">
                    <div className="ajuste-column-header">Ajustes Razonables (Apoyos/Estrategias)</div>
                    <textarea
                      className="table-textarea"
                      value={currentTrimestre.ajustes || ''}
                      onChange={e => handleChangeTrimestre(item.id, currentTrimestre.id, 'ajustes', e.target.value)}
                      placeholder="Estrategias, metodologías, apoyos o materiales requeridos..."
                      rows={4}
                    />
                  </div>
                  <div className="ajuste-column">
                    <div className="ajuste-column-header">Evaluación de los Ajustes</div>
                    <textarea
                      className="table-textarea"
                      value={currentTrimestre.evaluacion || ''}
                      onChange={e => handleChangeTrimestre(item.id, currentTrimestre.id, 'evaluacion', e.target.value)}
                      placeholder="Observaciones o seguimiento a los ajustes aplicados..."
                      rows={4}
                    />
                  </div>
                </div>
                </div>

                {/* Vista de Impresión Oficial: Preservada */}
                <div className="trimestre-print-view print-only">
                  {item.trimestres
                    .filter(t => Boolean(t.trimestre))
                    .map((t, index, array) => (
                      <div key={t.id} className="print-trimestre-block" style={{ display: 'flex', width: '100%', borderBottom: index < array.length - 1 ? '1px dashed #ccc' : 'none' }}>
                        <div style={{ flex: '1 1 30%', padding: '6px', borderRight: '1px solid var(--border-color)' }}>
                          <strong style={{ fontSize: '0.75rem', display: 'block', marginBottom: '4px' }}>{t.trimestre}</strong>
                          <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{t.objetivos}</div>
                        </div>
                        <div style={{ flex: '1 1 30%', padding: '6px', borderRight: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{t.barreras}</div>
                        </div>
                        <div style={{ flex: '1 1 25%', padding: '6px', borderRight: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{t.ajustes}</div>
                        </div>
                        <div style={{ flex: '1 1 15%', padding: '6px' }}>
                          <div style={{ fontSize: '0.85rem', whiteSpace: 'pre-wrap' }}>{t.evaluacion}</div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Compacto para Crear Área y Asociar Asignaturas */}
      <AreaCatalogModal
        isOpen={isAreaModalOpen}
        editingAreaOriginalName={editingAreaOriginalName}
        newAreaName={newAreaName}
        onChangeNewAreaName={setNewAreaName}
        newAsignaturaInput={newAsignaturaInput}
        onChangeNewAsignaturaInput={setNewAsignaturaInput}
        tempAsignaturas={tempAsignaturas}
        effectiveAreasCatalog={effectiveAreasCatalog}
        targetRowIdForNewArea={targetRowIdForNewArea}
        areaModalBodyRef={areaModalBodyRef}
        areaNameInputRef={areaNameInputRef}
        onClose={handleCloseAreaModal}
        onAddTempAsignatura={handleAddTempAsignatura}
        onRemoveTempAsignatura={handleRemoveTempAsignatura}
        onCancelEdit={() => {
          setEditingAreaOriginalName(null);
          setNewAreaName('');
          setTempAsignaturas([]);
          setNewAsignaturaInput('');
        }}
        onSave={handleSaveAreaModal}
        onEditCatalogItem={handleOpenAreaModal}
        onDeleteCatalogItem={handleDeleteAreaFromCatalog}
      />

      {/* Modal de Confirmación para Eliminar Ajuste */}
      <ConfirmModal
        isOpen={Boolean(deleteModalAjuste)}
        titleId="modal-delete-ajuste-title"
        icon="delete_forever"
        title={isUniversityPiar ? '¿Eliminar curso?' : '¿Eliminar área?'}
        confirmLabel={isUniversityPiar ? 'Eliminar curso' : 'Eliminar área'}
        confirmIcon="delete_forever"
        confirmVariant="danger"
        onCancel={handleCloseDeleteModal}
        onConfirm={handleConfirmDelete}
      >
        <p>
          {isUniversityPiar
            ? 'Se eliminará este curso del PIAR junto con todos sus cortes. Esta acción no se puede deshacer.'
            : 'Se eliminará esta área del PIAR junto con todos sus trimestres. Esta acción no se puede deshacer.'}
        </p>
      </ConfirmModal>

      {/* Modal de Confirmación para Eliminar Trimestre */}
      <ConfirmModal
        isOpen={Boolean(deleteModalTrimestre)}
        titleId="modal-delete-trimestre-title"
        icon="delete_forever"
        title={isUniversityPiar ? '¿Eliminar corte?' : '¿Eliminar trimestre?'}
        confirmLabel={isUniversityPiar ? 'Eliminar corte' : 'Eliminar trimestre'}
        confirmIcon="delete_forever"
        confirmVariant="danger"
        onCancel={handleCloseDeleteTrimestreModal}
        onConfirm={handleConfirmDeleteTrimestre}
      >
        <p>
          Se eliminará <strong>{deleteModalTrimestre?.label}</strong> y se perderá la información
          ingresada en este periodo. Esta acción no se puede deshacer.
        </p>
      </ConfirmModal>
    </CollaborativeSection>
  );
}
