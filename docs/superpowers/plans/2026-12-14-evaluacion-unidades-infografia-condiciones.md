# Plan de Implementación: Condiciones del Estudiante, Unidades Universitarias por Cortes + TCC, Infografía Adaptativa y Calificación 0.0–5.0

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar en Gestor PIAR / Aula Adaptativa IA el catálogo de condiciones del estudiante (TEA, discapacidad intelectual leve y crear nueva) con perfil descriptivo para el agente IA, carga universitaria por 4 unidades (Corte 1: U1–U2, Corte 2: U3–U4) + Trabajo TCC consolidada para evaluación, infografía interactiva HTML/SVG adaptada y calificación numérica 0.0–5.0 con preguntas numeradas.

**Architecture:** Evolución modular 100% compatible con `profile_data` (Supabase y `localforage`) y `courseDocsByKey` sin migraciones SQL destructivas. Cada unidad universitaria extrae y almacena su compendio al analizarse para consolidar múltiples PDFs/apuntes sin exceder el límite de payload (~4.5 MB), mientras el motor IA (`pedagogicalProfile.js` + `packageGenerator.js`) inyecta directivas obligatorias según la condición y perfil del estudiante para videos, diapositivas, infografía, juegos y examen.

**Tech Stack:** React 19, Vite 8, Vitest 5, Testing Library, Oxlint 1.75, LocalForage, GSAP, Web Speech API (`speechHelper.js`).

**Spec:** `docs/superpowers/specs/2026-12-14-evaluacion-unidades-infografia-condiciones-design.md`

## Global Constraints

- **Protección estricta:** NO modificar `src/components/PreviewTab.jsx` ni `.preview-document`, `.piar-official-table`, `.piar-official-header`.
- **Cero errores y cero advertencias:** `npm run lint` (`oxlint`) debe pasar con 0 warnings y 0 errors en cada tarea.
- **Pruebas y compilación:** `npm test` (`vitest run`) y `npm run build` deben pasar sin fallos.
- **Compatibilidad retroactiva:** Todos los campos nuevos (`condicionEstudiante`, `informacionEstudiante`, `slots`, `infographic`, `gradeScale5`, `infographicViewed`) deben tolerar `undefined`/`null` en registros legados.
- **UX y Craft:** Aplicar `.aia-tabular` en calificaciones/puntajes, `cubic-bezier(0.22, 1, 0.36, 1)`, `runViewTransition`, `gsap.context()` con `ctx.revert()`, soporte modo claro/oscuro y `prefers-reduced-motion`.

## Review Focus

- **Paquetes y registros legados sin `condicionEstudiante`, `infographic` o `gradeScale5`:** No deben lanzar errores ni bajar el progreso de paquetes ya completados (`100%` se mantiene si el paquete no trae `pkg.infographic` nativo).
- **Múltiples PDFs cargados simultáneamente en U1–U4 y TCC:** `buildAggregatedUnitsStudyPayload` debe consolidar los compendios textuales extraídos sin intentar enviar 5 binarios de 4 MB en una sola petición serverless.
- **Unidad incompatible (`perteneceAlCurso === false`) mezclada con unidades válidas:** Debe excluirse con aviso claro al docente y solo bloquear si *todas* las unidades cargadas son incompatibles.
- **Creación de condición nueva con espacios, mayúsculas o duplicados:** `saveCustomCondition` debe normalizar, recortar espacios y evitar duplicados (incluyendo duplicar las 2 condiciones base).
- **Examen con número variable de preguntas (0, 3, 5, 6, 10) o intentos antiguos sin `gradeScale5`:** `computeGradeScale5` nunca debe devolver `NaN`, `Infinity` ni valores fuera de `[0.0, 5.0]`.

---

### Task 1: Catálogo de Condiciones del Estudiante y Perfil en Utilidades

**Files:**
- Create: `src/lib/studentConditions.js`
- Modify: `src/lib/studentUtils.js`
- Modify: `src/lib/universityStudentUtils.js`
- Test: `src/__tests__/studentConditions.test.js`

**Interfaces:**
- Consumes: `window.localStorage` (con fallback seguro si no existe en entorno de prueba).
- Produces:
  - `BASE_STUDENT_CONDITIONS`: array con `{ id: 'discapacidad_intelectual_leve', label: 'Trastorno de discapacidad intelectual leve', ... }` y `{ id: 'tea', label: 'Trastorno del espectro autista (TEA)', ... }`.
  - `CREATE_NEW_CONDITION_VALUE = '__create_new_condition__'`
  - `loadCustomConditions() -> string[]`
  - `saveCustomCondition(rawLabel: string) -> { ok: boolean, label?: string, conditions: string[], error?: string }`
  - `getAllStudentConditions() -> Array<{ id: string, label: string, isBase: boolean }>`
  - `resolveConditionAdaptationGuide(conditionLabel: string, studentInfo?: string) -> { conditionLabel: string, isBase: boolean, summaryDirective: string, videoDirective: string, infographicDirective: string, quizDirective: string }`
  - Campos `condicionEstudiante` e `informacionEstudiante` en `createInitialStudentFormState`, `extractStudentFormState`, `buildStudentProfilePayload` (`studentUtils.js`), y en `createInitialUniversityFormState`, `buildUniversityRecordPayload`, `extractUniversityFormState` (`universityStudentUtils.js`).

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/studentConditions.test.js` testing:
1. `BASE_STUDENT_CONDITIONS` exposes exactly the 2 required labels (`Trastorno de discapacidad intelectual leve` and `Trastorno del espectro autista (TEA)`).
2. `saveCustomCondition('  TDAH combinado  ')` trims, persists to `localStorage`, appears in `getAllStudentConditions()`, and rejects empty strings or case-insensitive duplicates (including duplicates of base conditions).
3. `resolveConditionAdaptationGuide('Trastorno del espectro autista (TEA)', 'Le gustan los diagramas y le molesta el ruido visual')` returns TEA-specific directives for video, infographic, and quiz incorporating `studentInfo`.
4. `buildUniversityRecordPayload` and `extractUniversityFormState` round-trip `condicionEstudiante` and `informacionEstudiante`, while legacy records without those fields extract empty strings cleanly.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/studentConditions.test.js`
Expected: FAIL with module not found (`../lib/studentConditions`).

- [ ] **Step 3: Implement `src/lib/studentConditions.js` and update `src/lib/studentUtils.js` & `src/lib/universityStudentUtils.js`**

- Create `src/lib/studentConditions.js` with `BASE_STUDENT_CONDITIONS`, `CREATE_NEW_CONDITION_VALUE`, `loadCustomConditions`, `saveCustomCondition`, `getAllStudentConditions`, and `resolveConditionAdaptationGuide`.
- Add `condicionEstudiante: ''` and `informacionEstudiante: ''` to form initializers, extractors, and payload builders in `src/lib/studentUtils.js` and `src/lib/universityStudentUtils.js`.

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/studentConditions.test.js src/__tests__/universityStudent.test.js`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/studentConditions.js src/lib/studentUtils.js src/lib/universityStudentUtils.js src/__tests__/studentConditions.test.js
git commit -m "feat: add student condition catalog and profile fields"
```

---

### Task 2: Selector Desplegable de Condición (+ Crear Nueva) e Información del Estudiante en Modales

**Files:**
- Modify: `src/components/aula-ia/students/AulaStudentModal.jsx`
- Modify: `src/components/aula-ia/university/UniversityStudentModal.jsx`
- Modify: `src/styles/04-aula-ia.css`
- Test: `src/__tests__/AulaStudentModal.test.jsx`

**Interfaces:**
- Consumes: `getAllStudentConditions`, `saveCustomCondition`, `CREATE_NEW_CONDITION_VALUE` from `src/lib/studentConditions.js`.
- Produces: UI desplegable en Paso 1 de `AulaStudentModal` y `UniversityStudentModal` con las 2 condiciones base + personalizadas + opción `+ Crear nueva condición`, input inline para agregarla y textarea `Información del estudiante para adaptación IA` conectado a `form.informacionEstudiante`.

- [ ] **Step 1: Write the failing test**

Extend `src/__tests__/AulaStudentModal.test.jsx` with tests verifying:
1. Step 1 renders the condition dropdown containing `"Trastorno de discapacidad intelectual leve"`, `"Trastorno del espectro autista (TEA)"`, and `"+ Crear nueva condición"`.
2. Choosing `"+ Crear nueva condición"`, typing `"Dislexia fonológica"`, and clicking `"Guardar condición"` adds it to the dropdown and selects it automatically.
3. Filling `informacionEstudiante` and submitting passes both `condicionEstudiante` and `informacionEstudiante` in the `onSave` payload.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/AulaStudentModal.test.jsx`
Expected: FAIL because condition selector and `informacionEstudiante` field do not exist yet.

- [ ] **Step 3: Implement condition dropdown + inline creator + student info textarea in `AulaStudentModal.jsx` and `UniversityStudentModal.jsx`**

- Use `CustomSelect` with options from `getAllStudentConditions()` + `{ value: CREATE_NEW_CONDITION_VALUE, label: '+ Crear nueva condición...' }`.
- When `CREATE_NEW_CONDITION_VALUE` is chosen, reveal a clean inline creation row (`input` + `"Agregar"` / `"Cancelar"`) that calls `saveCustomCondition` and immediately selects the new condition.
- Include `condicionEstudiante` and `informacionEstudiante` in `buildTrimmedFormState` (`AulaStudentModal.jsx`).
- Style the inline creation row cleanly in `src/styles/04-aula-ia.css` (light + dark mode).

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/AulaStudentModal.test.jsx`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/aula-ia/students/AulaStudentModal.jsx src/components/aula-ia/university/UniversityStudentModal.jsx src/styles/04-aula-ia.css src/__tests__/AulaStudentModal.test.jsx
git commit -m "feat: add student condition selector and AI profile notes to student modals"
```

---

### Task 3: Materiales Universitarios por 4 Unidades (Cortes 1 y 2) + Trabajo TCC y Consolidación IA

**Files:**
- Modify: `src/lib/studyDocumentUtils.js`
- Modify: `src/lib/ai/studyDocumentAnalyzer.js`
- Modify: `src/context/AulaIaContext.jsx`
- Test: `src/__tests__/universityUnitsMaterials.test.js`

**Interfaces:**
- Consumes: `MAX_STUDY_TEXT_CHARS`, `buildCourseDocKey` from `src/lib/studyDocumentUtils.js`.
- Produces:
  - `UNIVERSITY_MATERIAL_SLOTS`: `[{ id: 'u1', label: 'Unidad 1', corte: 'Corte 1' }, { id: 'u2', label: 'Unidad 2', corte: 'Corte 1' }, { id: 'u3', label: 'Unidad 3', corte: 'Corte 2' }, { id: 'u4', label: 'Unidad 4', corte: 'Corte 2' }, { id: 'tcc', label: 'Trabajo TCC', corte: 'Trabajo TCC' }]`
  - `normalizeCourseMaterialsBucket(rawEntry) -> { slots: Record<'u1'|'u2'|'u3'|'u4'|'tcc', object|null>, unlockedSlots: Record<'u1'|'u2'|'u3'|'u4'|'tcc', boolean>, updatedAt: string|null }` (por defecto `unlockedSlots: { u1: true, u2: false, u3: false, u4: false, tcc: false }`).
  - `countLoadedMaterialSlots(bucket) -> number` y `countUnlockedMaterialSlots(bucket) -> number`.
  - `buildAggregatedUnitsStudyPayload(rawEntry, { onlyUnlocked = true } = {}) -> { hasMaterials: boolean, loadedSlots: Array<...>, lockedWithMaterialSlots: Array<...>, excludedMismatchSlots: Array<...>, allMismatched: boolean, aggregatedTextContent: string, primaryBinaryAttachment: string|null, unitLabels: string[], aggregatedTopics: string[], fileName: string, unitReadings: Array<{ slotId: string, label: string, corte: string, fileName: string, summary: string, textPreview: string, unlocked: boolean }> } | null`
  - `analyzeUniversityStudyDocumentWithGemini` returns enriched `resumenContenidoUnidad: string` and `conceptosEvaluables: string[]` in its analysis JSON + local fallback.
  - `AulaIaContext`: `saveCourseStudyDocument(studentId, courseLabel, docObj, slotId = 'u1')`, `removeCourseStudyDocument(studentId, courseLabel, slotId = 'u1')`, `toggleCourseUnitUnlock(studentId, courseLabel, slotId, unlocked)`, `setCorteUnitsUnlock(studentId, courseLabel, corteId, unlocked)`, `analyzeCourseStudyDocument(piar, courseArea, docObj, { slotId = 'u1', onProgress })`, `getCourseMaterialsBucket(studentId, courseLabel)`.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/universityUnitsMaterials.test.js` testing:
1. `normalizeCourseMaterialsBucket` migrates a legacy single doc `{ fileName: 'guia.pdf', textContent: 'Contenido...' }` into `{ slots: { u1: legacyDoc, u2: null, u3: null, u4: null, tcc: null } }`.
2. `buildAggregatedUnitsStudyPayload` combines `u1`, `u2`, `u3`, `u4`, and `tcc` into labeled sections (`[Corte 1 · Unidad 1]`, ..., `[Trabajo TCC]`), respects `MAX_STUDY_TEXT_CHARS`, and uses `analysis.resumenContenidoUnidad` for binary PDFs so `primaryBinaryAttachment` is `null` when multiple units exist.
3. If `u2` has `analysis.perteneceAlCurso === false` while `u1` and `u3` are valid, `u2` is excluded (`excludedMismatchSlots` has `u2`, `allMismatched === false`, `loadedSlots` has `u1` and `u3`). If *all* uploaded slots are mismatched, `allMismatched === true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/universityUnitsMaterials.test.js`
Expected: FAIL because `UNIVERSITY_MATERIAL_SLOTS`, `normalizeCourseMaterialsBucket`, and `buildAggregatedUnitsStudyPayload` are not exported yet.

- [ ] **Step 3: Implement unit slots, rich analysis digest, and `AulaIaContext` slot actions**

- Update `src/lib/studyDocumentUtils.js` with `UNIVERSITY_MATERIAL_SLOTS`, `UNIVERSITY_CORTES`, `normalizeCourseMaterialsBucket`, `countLoadedMaterialSlots`, and `buildAggregatedUnitsStudyPayload`.
- Update `src/lib/ai/studyDocumentAnalyzer.js` prompt & normalizer to include `resumenContenidoUnidad` (concise synthesis of the unit's core concepts for multi-unit evaluation) and `conceptosEvaluables` (array of 3–6 evaluable points).
- Update `src/context/AulaIaContext.jsx` so `saveCourseStudyDocument`, `removeCourseStudyDocument`, and `analyzeCourseStudyDocument` store/update per `slotId` (default `'u1'`) inside the normalized bucket, preserving full backward compatibility.

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/universityUnitsMaterials.test.js src/__tests__/universityStudent.test.js`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/studyDocumentUtils.js src/lib/ai/studyDocumentAnalyzer.js src/context/AulaIaContext.jsx src/__tests__/universityUnitsMaterials.test.js
git commit -m "feat: support 4 university units by corte plus TCC with multi-unit aggregation"
```

---

### Task 4: Panel Docente Universitario por Cortes (Unidad 1–2, Unidad 3–4 y TCC)

**Files:**
- Modify: `src/components/aula-ia/studio/CourseStudyDocPanel.jsx`
- Modify: `src/components/aula-ia/AulaAdaptativaSuite.jsx`
- Modify: `src/styles/04-aula-ia.css`
- Test: `src/__tests__/CourseStudyDocPanel.test.jsx`

**Interfaces:**
- Consumes: `UNIVERSITY_MATERIAL_SLOTS`, `normalizeCourseMaterialsBucket`, `countLoadedMaterialSlots`, `buildAggregatedUnitsStudyPayload` from `src/lib/studyDocumentUtils.js`.
- Produces: UI por cortes (**Corte 1: Unidad 1, Unidad 2** · **Corte 2: Unidad 3, Unidad 4** · **Trabajo TCC**) en `CourseStudyDocPanel` con indicador de estado por ranura, **interruptor de desbloqueo/bloqueo por unidad y por corte**, carga individual (archivo o apuntes), análisis individual y aviso si alguna unidad fue excluida por incompatibilidad o sigue bloqueada; `AulaAdaptativaSuite` pasa el bucket consolidado (solo unidades desbloqueadas) al generar el paquete/evaluación.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/CourseStudyDocPanel.test.jsx` verifying:
1. In university mode (`isUniversity={true}`), renders Corte 1 (`Unidad 1`, `Unidad 2`), Corte 2 (`Unidad 3`, `Unidad 4`), and `Trabajo TCC` slot buttons.
2. Switching to `Unidad 3` and pasting study notes invokes `onSaveCourseDoc(doc, 'u3')`.
3. Displays loaded counter (`2/5 materiales cargados`) and shows warning badge when a slot has `perteneceAlCurso === false`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/CourseStudyDocPanel.test.jsx`
Expected: FAIL because `CourseStudyDocPanel` currently handles only a single document without unit/corte tabs.

- [ ] **Step 3: Implement cortes/unidades UI in `CourseStudyDocPanel.jsx` and wire `AulaAdaptativaSuite.jsx`**

- Refactor `CourseStudyDocPanel.jsx` to accept `courseMaterialsBucket` (or legacy `activeCourseDoc`), `isUniversity`, `analyzingSlotId`, `onSaveCourseDoc(doc, slotId)`, and `onRemoveCourseDoc(slotId)`.
- Use `runViewTransition` when switching between slots (`u1`, `u2`, `u3`, `u4`, `tcc`) and show clear visual status dots (empty, verified, mismatch, checking).
- Update `AulaAdaptativaSuite.jsx` to pass the student's course bucket to `CourseStudyDocPanel`, pass `slotId` to `saveCourseStudyDocument` / `removeCourseStudyDocument` / `analyzeCourseStudyDocument`, and pass `buildAggregatedUnitsStudyPayload(courseBucket)` as `studyDocument` when generating the adaptive package/evaluation (blocking only if `allMismatched === true`).
- Add clean compact styles for the Corte 1 / Corte 2 / TCC selector strip in `src/styles/04-aula-ia.css`.

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/CourseStudyDocPanel.test.jsx`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/aula-ia/studio/CourseStudyDocPanel.jsx src/components/aula-ia/AulaAdaptativaSuite.jsx src/styles/04-aula-ia.css src/__tests__/CourseStudyDocPanel.test.jsx
git commit -m "feat: add Corte 1, Corte 2, and TCC unit material manager UI"
```

---

### Task 5: Motor IA Adaptativo (Criterio por Condición, Videos, Infografía y Evaluación Integradora)

**Files:**
- Modify: `src/lib/ai/pedagogicalProfile.js`
- Modify: `src/lib/ai/domainFallbacks.js`
- Modify: `src/lib/ai/packageGenerator.js`
- Test: `src/__tests__/piarAiEngine.test.js`

**Interfaces:**
- Consumes: `resolveConditionAdaptationGuide` from `src/lib/studentConditions.js`, `buildAggregatedUnitsStudyPayload` shape from `src/lib/studyDocumentUtils.js`.
- Produces:
  - `extractStudentPedagogicalProfile` includes `condicionEstudiante`, `informacionEstudiante`, and `conditionGuide` (falling back to `necesidadesApoyo` / `caracteristicas` if `informacionEstudiante` is empty).
  - `buildFallbackInfographic({ profile, subject, topic, slides, unitLabels }) -> InfographicObject`.
  - `sanitizeInfographic(rawInfographic, fallback) -> InfographicObject` with `{ title, subtitle, conditionBadge, layoutStyle, keyConcept, sections, visualFlow, takeaway }`.
  - `packageGenerator.js` prompt explicitly injects `conditionGuide` (for slides, YouTube search/curation, infographic, and exam) and aggregated multi-unit content (`unitRef` per question and infographic section).
  - `hydrateCoherentPackage(pkg)` guarantees every package (new or legacy) has a valid `pkg.infographic` and preserves `pkg.hasNativeInfographic`.

- [ ] **Step 1: Write the failing test**

Extend `src/__tests__/piarAiEngine.test.js` with tests verifying:
1. `extractStudentPedagogicalProfile` extracts `condicionEstudiante`, `informacionEstudiante`, and `conditionGuide` for TEA and Mild Intellectual Disability, and falls back to `necesidadesApoyo` for legacy records.
2. `hydrateCoherentPackage` produces a valid `infographic` object (with `title`, `sections.length >= 3`, `visualFlow.length >= 3`, `takeaway`) even for a legacy package that has no `infographic` field, and sets `hasNativeInfographic: false`.
3. `buildDefaultYoutubeVideo` / fallback package generation incorporates student condition adaptation cues into `searchQuery` / `infographic.conditionBadge`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/piarAiEngine.test.js`
Expected: FAIL because `condicionEstudiante`, `conditionGuide`, and `infographic` hydration are not implemented yet.

- [ ] **Step 3: Implement condition-aware profile, infographic schema/fallback, and multi-unit prompt**

- Update `src/lib/ai/pedagogicalProfile.js` to extract `condicionEstudiante` + `informacionEstudiante`, call `resolveConditionAdaptationGuide`, and export `sanitizeInfographic`.
- Update `src/lib/ai/domainFallbacks.js` to export `buildFallbackInfographic` derived cleanly from `slides`, `topic`, `subject`, `profile.conditionGuide`, and `unitLabels`.
- Update `src/lib/ai/packageGenerator.js`:
  - Inject the `PERFIL DE CONDICIÓN Y CRITERIO OBLIGATORIO DE ADAPTACIÓN` block into `buildGeminiPrompt` covering videos (`youtubeVideo.searchQuery`, `adaptationRationale`), `infographic`, slides, games, and `quizQuestions` (with optional `unitRef` linking back to Unidad 1–4 / TCC).
  - Support aggregated multi-unit `studyDocument` (`aggregatedTextContent`, `unitLabels`).
  - Include `infographic` in the JSON contract, `buildCompletePackageObject`, and `hydrateCoherentPackage`.

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/piarAiEngine.test.js`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ai/pedagogicalProfile.js src/lib/ai/domainFallbacks.js src/lib/ai/packageGenerator.js src/__tests__/piarAiEngine.test.js
git commit -m "feat: adapt AI video, infographic, and multi-unit exam generation to student condition"
```

---

### Task 6: Calificación 0.0–5.0, Preguntas Numeradas y Telemetría Docente

**Files:**
- Modify: `src/lib/aulaProgress.js`
- Modify: `src/context/AulaIaContext.jsx`
- Modify: `src/components/aula-ia/portal/AdaptiveQuizMultiAttempt.jsx`
- Modify: `src/components/aula-ia/studio/TeacherTelemetryAnalytics.jsx`
- Test: `src/__tests__/aulaProgressGrade.test.js`

**Interfaces:**
- Consumes: `attempt` objects in `activity.attempts`.
- Produces:
  - `computeGradeScale5(score: number, totalQuestions: number) -> number` (0.0–5.0, 1 decimal).
  - `formatGradeScale5(grade: number|null|undefined) -> string` (`"4.0"`, `"0.0"`).
  - `getQuestionPointValue(totalQuestions: number) -> number` (e.g. `1.0` for 5 questions).
  - `getGradePerformanceLabel(grade: number) -> 'Superior' | 'Alto' | 'Básico' | 'En proceso'`.
  - `computePackageMetrics` returns `bestQuizGrade5`, `infographicViewed`, `infographicPct`, and keeps legacy `/ 4` weighting when `!pkg?.hasNativeInfographic`.
  - `submitQuizAttempt` stores `gradeScale5` and `pointsPerQuestion` on each new attempt, and `markInfographicViewed(pkgId)` marks `activity.infographicViewed = true`.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/aulaProgressGrade.test.js` testing:
1. `computeGradeScale5(5, 5) === 5`, `computeGradeScale5(4, 5) === 4`, `computeGradeScale5(3, 5) === 3`, `computeGradeScale5(0, 5) === 0`, `computeGradeScale5(2, 3) === 3.3`, and `computeGradeScale5(0, 0) === 0` (never `NaN`).
2. `formatGradeScale5(4) === '4.0'`, `formatGradeScale5(3.3) === '3.3'`.
3. `getQuestionPointValue(5) === 1`, `getQuestionPointValue(10) === 0.5`, `getQuestionPointValue(0) === 0`.
4. `computePackageMetrics` computes `bestQuizGrade5` even for legacy attempts that only have `score` & `totalQuestions` (or `percentage`), and does NOT drop `overallPct` from `100` to `80` for legacy packages without `hasNativeInfographic`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/aulaProgressGrade.test.js`
Expected: FAIL because `computeGradeScale5`, `formatGradeScale5`, and `getQuestionPointValue` do not exist yet.

- [ ] **Step 3: Implement 0.0–5.0 grading in `aulaProgress.js`, `AulaIaContext.jsx`, `AdaptiveQuizMultiAttempt.jsx`, and `TeacherTelemetryAnalytics.jsx`**

- Add the pure grading helpers and backward-compatible `infographicViewed` metrics to `src/lib/aulaProgress.js`.
- Update `submitQuizAttempt` in `src/context/AulaIaContext.jsx` to persist `gradeScale5` and `pointsPerQuestion`, and expose `markInfographicViewed(pkgId)`.
- Update `AdaptiveQuizMultiAttempt.jsx`:
  - Show numbered question header (`Pregunta #1 de 5`) + `.aia-tabular` point badge (`Valor: 1.0 / 5.0`) + optional `unitRef` chip.
  - Show prominent `Nota: 4.0 / 5.0` + performance label (`Alto`) in both the reveal modal and the results summary card.
  - Show `+1.0` / `0.0` earned points per numbered question in the review list.
- Update `TeacherTelemetryAnalytics.jsx` to show `Nota 0.0–5.0` alongside percentage in KPI card, attempt tabs, and numbered question breakdown.

- [ ] **Step 4: Run tests and linter**

Run: `npx vitest run src/__tests__/aulaProgressGrade.test.js`
Expected: PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/aulaProgress.js src/context/AulaIaContext.jsx src/components/aula-ia/portal/AdaptiveQuizMultiAttempt.jsx src/components/aula-ia/studio/TeacherTelemetryAnalytics.jsx src/__tests__/aulaProgressGrade.test.js
git commit -m "feat: add 0.0-5.0 numeric grading and numbered question weights to exam and telemetry"
```

---

### Task 7: Infografía Interactiva Adaptativa (Módulo del Portal + Apoyo Rápido en Examen)

**Files:**
- Create: `src/components/aula-ia/portal/AdaptiveInfographicViewer.jsx`
- Modify: `src/components/aula-ia/portal/StudentAdaptivePortal.jsx`
- Modify: `src/components/aula-ia/portal/AdaptiveQuizMultiAttempt.jsx`
- Modify: `src/styles/04-aula-ia.css`
- Test: `src/__tests__/AdaptiveInfographicViewer.test.jsx`

**Interfaces:**
- Consumes: `pkg.infographic`, `speakTextSequence` / `stopSpeaking` (`speechHelper.js`), `markInfographicViewed` (`AulaIaContext.jsx`), `prefersReducedMotion` / `animateStaggerIn` (`motionCraft.js`).
- Produces:
  - `AdaptiveInfographicViewer({ pkg, isMirrorPreview, compact = false, fullscreenButton = null, onStartQuiz = null })`
  - 5-step navigation in `StudentAdaptivePortal.jsx`: `01 Diapositivas` → `02 Video YouTube` → `03 Infografía` → `04 Juegos` → `05 Mi Examen` (with exam metric showing `Nota X.X / 5.0` when completed), plus a compact **Unidades y Material de Lectura** strip for university packages showing unlocked units (clickable to read their content/summary) and locked units (`Bloqueada por docente`).
  - Quick toggle button `"Ver infografía de apoyo"` in `AdaptiveQuizMultiAttempt.jsx` that opens a clean collapsible/drawer preview of `AdaptiveInfographicViewer` (`compact={true}`) without resetting current quiz answers.

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/AdaptiveInfographicViewer.test.jsx` testing:
1. Renders infographic title, `conditionBadge`, `keyConcept`, all numbered sections with `unitRef` badges, `visualFlow` steps, and `takeaway`.
2. Renders cleanly with a fallback infographic when given a legacy package without native `pkg.infographic`.
3. Has accessible `"Escuchar infografía"` and `"Imprimir infografía"` action buttons.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/AdaptiveInfographicViewer.test.jsx`
Expected: FAIL with module not found (`AdaptiveInfographicViewer`).

- [ ] **Step 3: Implement `AdaptiveInfographicViewer.jsx`, integrate into `StudentAdaptivePortal.jsx` and `AdaptiveQuizMultiAttempt.jsx`, and add CSS**

- Build `AdaptiveInfographicViewer.jsx` with clean HTML/SVG visual flow diagram, numbered concept cards, condition adaptation badge, TTS read-aloud toggle, and safe isolated print handler (opening a clean print window for the infographic only — never touching `PreviewTab.jsx`).
- Wire `infographic` as Step `03` in `StudentAdaptivePortal.jsx` (updating `VALID_STUDENT_MODULES` to include `'infographic'`), calling `markInfographicViewed(pkg.id)` when viewed outside mirror preview.
- Add the `"Ver infografía de apoyo"` toggle panel inside `AdaptiveQuizMultiAttempt.jsx`.
- Add light/dark responsive styles for `.aia-infographic-*` in `src/styles/04-aula-ia.css`.

- [ ] **Step 4: Run full verification suite**

Run: `npm test`
Expected: All test suites PASS.
Run: `npm run lint`
Expected: 0 warnings, 0 errors.
Run: `npm run build`
Expected: Clean production build with exit code 0.
Run: `git diff --name-only src/components/PreviewTab.jsx`
Expected: Empty output (confirming `PreviewTab.jsx` was never touched).

- [ ] **Step 5: Commit**

```bash
git add src/components/aula-ia/portal/AdaptiveInfographicViewer.jsx src/components/aula-ia/portal/StudentAdaptivePortal.jsx src/components/aula-ia/portal/AdaptiveQuizMultiAttempt.jsx src/styles/04-aula-ia.css src/__tests__/AdaptiveInfographicViewer.test.jsx
git commit -m "feat: add adaptive interactive infographic viewer in portal and exam"
```
