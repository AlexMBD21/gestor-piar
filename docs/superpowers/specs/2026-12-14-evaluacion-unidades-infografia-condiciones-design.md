# Diseño: Condiciones del Estudiante, Unidades Universitarias por Cortes + TCC, Infografía Adaptativa y Calificación 0.0–5.0

**Fecha:** 2026-12-14  
**Proyecto:** Gestor PIAR — Aula Adaptativa IA  
**Enfoque elegido:** Enfoque 1 — Evolución modular compatible con el esquema actual (`profile_data` + `localforage` + Gemini JSON).

---

## 1. Intención y Por Qué

Los docentes y estudiantes universitarios y escolares necesitan que el Aula Adaptativa IA refleje fielmente el flujo académico real:
1. **Diferenciación pedagógica explícita desde el registro del estudiante:** el sistema trabajará por defecto con las dos condiciones principales solicitadas (**Trastorno de discapacidad intelectual leve** y **Trastorno del espectro autista — TEA**), con opción de crear condiciones nuevas, además de información descriptiva del estudiante que el agente IA debe usar obligatoriamente como criterio al generar o buscar videos, materiales, infografía y evaluación.
2. **Estructura universitaria por cortes, 4 unidades y TCC:** en educación superior el docente no sube un único archivo, sino material por **Corte 1 (Unidad 1 y Unidad 2)**, **Corte 2 (Unidad 3 y Unidad 4)** y **Trabajo TCC**. Cuando se genera la evaluación, el agente recoge de forma integrada el contenido de todas las unidades suministradas por los docentes.
3. **Infografía adaptada:** el estudiante requiere una **infografía interactiva estructurada (HTML/SVG)** adaptada a su condición (Opción A), disponible como módulo del portal y como apoyo rápido en el examen.
4. **Calificación numérica real (0.0 a 5.0):** actualmente el examen muestra aciertos y porcentaje, pero el profesor necesita preguntas numeradas con su valor y una calificación oficial en escala `0.0` a `5.0`.

---

## 2. Objetivos, No-Objetivos y Anti-Objetivos

### Objetivos
- **G1 — Catálogo de condiciones y perfil del estudiante:** Selector desplegable en la creación/edición de estudiantes (`AulaStudentModal.jsx`, `UniversityStudentModal.jsx` y `NewStudentDrawer.jsx` si aplica a creación rápida) con:
  - `Trastorno de discapacidad intelectual leve`
  - `Trastorno del espectro autista (TEA)`
  - Opción `Crear nueva condición...` (persistida en catálogo reutilizable).
  - Campo visible de **Información y necesidades del estudiante** (contexto, intereses, estilo de comunicación, apoyos requeridos) que alimenta al agente IA.
- **G2 — Criterio del agente IA por condición y perfil:** `pedagogicalProfile.js` y `packageGenerator.js` leen `condicion` + `informacionEstudiante` + perfil DUA para adaptar explícitamente:
  - Diapositivas y lenguaje (ej. TEA: lenguaje literal, estructura predecible, sin metáforas ambiguas, pasos numerados; Discapacidad intelectual leve: frases cortas, una idea por bloque, ejemplos cotidianos concretos, apoyos visuales claros).
  - Búsqueda y curaduría de videos YouTube (`youtubeVideo.searchQuery`, `title`, `keyMoments`, `adaptationRationale`).
  - Infografía adaptativa (`pkg.infographic`).
  - Juegos y preguntas del examen.
- **G3 — Gestor universitario de materiales por 4 Unidades (Cortes) + TCC:**
  - Estructura fija por curso universitario:
    - **Corte 1:** `Unidad 1` (`u1`), `Unidad 2` (`u2`)
    - **Corte 2:** `Unidad 3` (`u3`), `Unidad 4` (`u4`)
    - **Trabajo TCC:** `Material Trabajo TCC` (`tcc`)
  - Cada ranura permite subir archivo (PDF, imagen, TXT/MD/CSV) o pegar apuntes, analizar pertinencia con IA, quitar/reemplazar individualmente y **bloquear/desbloquear (`unlocked: boolean`)** conforme avanza el semestre (por defecto `u1` inicia desbloqueada; `u2`, `u3`, `u4` y `tcc` inician bloqueadas).
  - Migración transparente: si existe un documento legado único en `courseDocsByKey[key]`, se muestra y preserva automáticamente en `u1` (desbloqueada) sin pérdida de datos.
  - Al generar el paquete / evaluación integradora, el agente consolida automáticamente el material de las **unidades desbloqueadas y cargadas** (`u1`–`u4` y `tcc` si están desbloqueadas), referenciando de qué unidad proviene cada tema y pregunta.
  - En el portal del estudiante (`StudentAdaptivePortal.jsx`), para cursos universitarios con unidades, se muestra la barra de avance de unidades con acceso al material de lectura de las **unidades desbloqueadas** e indicador visual de bloqueo para las pendientes.
- **G4 — Infografía interactiva estructurada (Opción A):**
  - Nuevo componente `AdaptiveInfographicViewer.jsx` en HTML/SVG limpio, responsivo, modo claro y oscuro, con lectura en voz alta (`speechHelper.js`) y botón para imprimir/descargar la infografía.
  - Integrada como paso `03` en `StudentAdaptivePortal.jsx` (*01 Diapositivas → 02 Video YouTube → 03 Infografía → 04 Juegos → 05 Mi Examen*) y accesible desde un botón/panel rápido de apoyo visual dentro de `AdaptiveQuizMultiAttempt.jsx`.
  - Fallback determinista en `domainFallbacks.js` / `hydrateCoherentPackage` para que paquetes antiguos o modo sin conexión siempre rendericen una infografía válida y coherente.
- **G5 — Examen enumerado con calificación de 0.0 a 5.0:**
  - Helper centralizado en `aulaProgress.js`:
    - `computeGradeScale5(score, totalQuestions)`: devuelve número redondeado a 1 decimal (`0.0` a `5.0`), ej. `3/5 -> 3.0`, `4/5 -> 4.0`, `5/5 -> 5.0`.
    - `formatGradeScale5(grade)`: formatea siempre con 1 decimal (`"4.0"`, `"3.5"`).
    - `getQuestionPointValue(totalQuestions)`: calcula valor por pregunta sobre 5.0 (ej. `1.0 pts` para 5 preguntas, `0.5 pts` para 10 preguntas).
    - `getGradePerformanceLabel(grade)`: escala colombiana (`Superior` ≥ 4.6, `Alto` ≥ 4.0, `Básico` ≥ 3.0, `Bajo` < 3.0).
  - Cada pregunta del examen se muestra enumerada (`Pregunta 1 de 5 · Vale 1.0 / 5.0`).
  - La nota `0.0–5.0` se guarda en `attempt.gradeScale5` (y se calcula al vuelo si un intento antiguo no la tiene) y se muestra en:
    - Modal de revelación y tarjeta de resultados en `AdaptiveQuizMultiAttempt.jsx`.
    - Revisión pregunta a pregunta (mostrando `+1.0` o `0.0` por cada pregunta numerada).
    - Pestaña del portal (`StudentAdaptivePortal.jsx`).
    - Telemetría docente (`TeacherTelemetryAnalytics.jsx`).

### No-Objetivos
- No crear tablas nuevas ni buckets de Storage en Supabase en esta fase (Enfoque 1).
- No generar imágenes rasterizadas de infografía con modelos de imagen (se decidió Opción A: HTML/SVG estructurado).
- No modificar `src/components/PreviewTab.jsx` ni las clases de impresión del PIAR oficial (`.preview-document`, `.piar-official-table`, `.piar-official-header`).

### Anti-Objetivos
- Romper compatibilidad con estudiantes, PIARs, paquetes o intentos de examen ya guardados.
- Introducir errores o advertencias en `oxlint` o regresiones en pruebas de Vitest.
- Sobrecargar cognitivamente al estudiante TEA o con discapacidad leve (cumplir `feel-better-ux`, `emil-kowalski-craft`, `ui-design-pro`, `prefers-reduced-motion`).

---

## 3. Restricciones del Proyecto

- **Protección estricta:** `src/components/PreviewTab.jsx` NO se toca bajo ninguna circunstancia.
- **Calidad de código:** `0` errores y `0` advertencias en `npm run lint` (`oxlint`), pruebas Vitest pasando (`npm test`) y compilación limpia (`npm run build`).
- **Estética y UX:** Aplicar `ui-design-pro`, `emil-kowalski-craft` (`.aia-tabular` en notas y puntajes, curvas `cubic-bezier(0.22, 1, 0.36, 1)`), `transitions-dev` (`runViewTransition`), `gsap-motion` (`gsap.context()`) y `feel-better-ux` (calma cognitiva, soporte modo claro y oscuro).
- **Resiliencia:** Todos los campos nuevos deben tolerar `undefined`/`null` en registros legados tanto de Supabase como de `localforage`.

---

## 4. Enfoques Considerados

| Enfoque | Descripción | Trade-offs | Decisión |
| :--- | :--- | :--- | :--- |
| **Enfoque 1** | Evolución modular compatible: condiciones en `profile_data` + catálogo local, unidades/TCC en `courseDocsByKey` (`localforage`), infografía HTML/SVG en `pkg.infographic`, nota `0.0–5.0` en `aulaProgress.js` y `attempt.gradeScale5`. | Archivos por unidad permanecen en `localforage` (sin sincronización binaria multi-dispositivo aún). Entrega rápida y cero migraciones SQL riesgosas. | **Elegido** |
| **Enfoque 2** | Nuevas tablas SQL y bucket Supabase Storage con políticas RLS para unidades/TCC y catálogo de condiciones. | Sincronización multi-equipo nativa, pero requiere migraciones manuales en producción, políticas RLS y mayor riesgo/tiempo. | Descartado para esta fase |

---

## 5. Diseño Detallado por Módulo

### 5.1 Condiciones del Estudiante y Perfil para el Agente
- **Catálogo base** (en `src/lib/studentConditions.js` — módulo nuevo y puro):
  - `BASE_STUDENT_CONDITIONS`:
    1. `{ id: 'discapacidad_intelectual_leve', label: 'Trastorno de discapacidad intelectual leve', aiDirectives: '...' }`
    2. `{ id: 'tea', label: 'Trastorno del espectro autista (TEA)', aiDirectives: '...' }`
  - Funciones puras:
    - `loadCustomConditions()` / `saveCustomCondition(label)` (persistido en `localStorage` bajo `piar_custom_student_conditions_v1`, con deduplicación case-insensitive).
    - `getAllStudentConditions()`: combina las 2 base + personalizadas.
    - `resolveConditionAdaptationGuide(conditionLabel, studentInfo)`: devuelve instrucciones pedagógicas concretas para el agente IA (tono, estructura visual de infografía, criterio de búsqueda de video YouTube, complejidad del examen).
- **Campos en `studentUtils.js` y `universityStudentUtils.js`:**
  - `condicionEstudiante`: string (valor del desplegable).
  - `informacionEstudiante`: string (información clave del estudiante: intereses, preferencias sensoriales, ritmo de aprendizaje, contexto útil para adaptar videos, infografía y evaluación).
  - Persistidos en `profile_data` y `universityProfile` (sin alterar columnas SQL).
- **UI en `AulaStudentModal.jsx` y `UniversityStudentModal.jsx`:**
  - En el Paso 1, bloque "Condición y perfil de apoyo para Aula IA":
    - Desplegable con las 2 condiciones base + condiciones personalizadas guardadas + opción `+ Crear nueva condición`.
    - Al elegir `+ Crear nueva condición`, aparece un campo inline para escribir el nombre y confirmar/agregar al catálogo.
    - Textarea compacto: **"Información del estudiante para adaptación IA"** (ej. intereses, cómo aprende mejor, qué evitar en videos o evaluaciones).

### 5.2 Materiales Universitarios por 4 Unidades (Cortes) + Trabajo TCC
- **Estructura de datos** (en `src/lib/studyDocumentUtils.js`):
  - Constante `UNIVERSITY_MATERIAL_SLOTS`:
    - `corte1`: `[{ id: 'u1', label: 'Unidad 1', corte: 'Corte 1' }, { id: 'u2', label: 'Unidad 2', corte: 'Corte 1' }]`
    - `corte2`: `[{ id: 'u3', label: 'Unidad 3', corte: 'Corte 2' }, { id: 'u4', label: 'Unidad 4', corte: 'Corte 2' }]`
    - `tcc`: `[{ id: 'tcc', label: 'Trabajo TCC', corte: 'TCC' }]`
  - Normalizador `normalizeCourseMaterialsBucket(rawEntry)`:
    - Si `rawEntry` es un documento legado único (tiene `fileName` o `textContent` en la raíz), lo envuelve como `{ slots: { u1: rawEntry }, updatedAt: rawEntry.uploadedAt }`.
    - Si ya tiene `slots`, lo normaliza garantizando claves válidas (`u1`, `u2`, `u3`, `u4`, `tcc`).
  - Agregador `buildAggregatedUnitsStudyPayload(bucket)`:
    - Recopila todas las unidades cargadas (`u1`..`u4` + `tcc`), construye un resumen estructurado con etiqueta por unidad (`[Corte 1 · Unidad 1]`, `[Corte 2 · Unidad 3]`, `[Trabajo TCC]`), respeta límite seguro de caracteres distribuyendo presupuesto equitativo entre las unidades cargadas, y recolecta adjuntos binarios / análisis previos.
- **Contexto (`AulaIaContext.jsx`):**
  - `saveCourseStudyDocument(studentId, courseLabel, docObj, slotId = 'u1')`
  - `removeCourseStudyDocument(studentId, courseLabel, slotId = 'u1')`
  - `analyzeCourseStudyDocument(piar, courseArea, docObj, { slotId = 'u1', onProgress })`
  - Compatibilidad retroactiva: si alguien llama sin `slotId`, opera sobre `'u1'`.
- **UI (`CourseStudyDocPanel.jsx`):**
  - En modo universidad, muestra selector visual limpio agrupado por **Corte 1 (U1, U2)**, **Corte 2 (U3, U4)** y **Trabajo TCC**, con indicador de estado por ranura (cargado/verificado/vacío) y contador total (`ej. 3/5 materiales cargados · Evaluación integrará todas las unidades`).
  - Al seleccionar una ranura, permite subir archivo, arrastrar y soltar, o pegar apuntes para esa unidad/TCC específica y ver su análisis DUA individual.
  - En modo escolar (si se usa), mantiene vista simplificada de un documento.

### 5.3 Infografía Interactiva Adaptativa (Opción A)
- **Esquema en el paquete (`pkg.infographic`):**
  ```json
  {
    "title": "Título visual de la infografía",
    "subtitle": "Subtítulo adaptado al estudiante",
    "conditionBadge": "Adaptado para TEA | Discapacidad intelectual leve | ...",
    "layoutStyle": "structured_steps | visual_map | comparison_cards",
    "keyConcept": "Idea central en 1 frase clara",
    "sections": [
      {
        "number": 1,
        "unitRef": "Unidad 1",
        "icon": "lightbulb",
        "heading": "Título corto del bloque",
        "summary": "Explicación clara y adaptada",
        "bulletPoints": ["Punto 1", "Punto 2"],
        "visualCue": "Dato o ejemplo concreto"
      }
    ],
    "visualFlow": ["Paso 1", "Paso 2", "Paso 3", "Paso 4"],
    "takeaway": "Frase de cierre para recordar antes del examen"
  }
  ```
- **Generación y Fallback:**
  - `packageGenerator.js` incluye `"infographic"` en el JSON solicitado a Gemini, indicando explícitamente adaptar la estructura visual a la condición (`TEA` / `Discapacidad intelectual leve` / personalizada) y a `informacionEstudiante`, sintetizando las unidades cargadas.
  - `hydrateCoherentPackage` / `domainFallbacks.js` genera automáticamente `pkg.infographic` a partir de las diapositivas y temas del paquete si el paquete es antiguo o vino de fallback, asegurando 100% compatibilidad.
- **Componente `AdaptiveInfographicViewer.jsx`:**
  - Renderiza un lienzo infográfico visual limpio con cabecera, diagrama de flujo SVG/CSS horizontal o vertical (según viewport), tarjetas numeradas con iconos Material Symbols y etiqueta de unidad (`Unidad 1`, `Unidad 2`, etc.), síntesis final, botón **"Escuchar infografía"** (`speechHelper.js`), y botón **"Imprimir / Guardar PDF"** (abre vista de impresión limpia solo de la infografía sin tocar `PreviewTab.jsx`).
  - Marca progreso `infographicViewed` en `AulaIaContext.jsx` y `aulaProgress.js`.
- **Acceso desde el Portal y el Examen:**
  - `StudentAdaptivePortal.jsx` incluye 5 pasos: `01 Diapositivas`, `02 Video YouTube`, `03 Infografía`, `04 Juegos`, `05 Mi Examen`.
  - `AdaptiveQuizMultiAttempt.jsx` incluye un botón discreto **"Ver infografía de repaso"** que abre un panel colapsable/modal limpio con la infografía del tema (sin perder las respuestas seleccionadas del examen).

### 5.4 Examen Enumerado con Calificación de 0.0 a 5.0
- **Cálculos en `src/lib/aulaProgress.js`:**
  - `computeGradeScale5(score, totalQuestions)`: `totalQuestions > 0 ? Math.round((score / totalQuestions) * 50) / 10 : 0` (acotado `0.0` a `5.0`).
  - `formatGradeScale5(grade)`: devuelve `"X.X"` (ej. `"4.0"`, `"3.5"`).
  - `getQuestionPointValue(totalQuestions)`: `totalQuestions > 0 ? Math.round((5 / totalQuestions) * 100) / 100 : 0`.
  - `getGradePerformanceLabel(grade)`: `>= 4.6 ? 'Superior' : >= 4.0 ? 'Alto' : >= 3.0 ? 'Básico' : 'En proceso'`.
  - `computePackageMetrics(pkg, activity)` expone también `bestQuizGrade5` (mejor nota 0.0–5.0) e `infographicViewed` / `infographicPct`.
- **Registro de intentos en `AulaIaContext.jsx`:**
  - `submitQuizAttempt` guarda en `newAttempt`:
    - `gradeScale5: computeGradeScale5(score, totalQuestions)`
    - `pointsPerQuestion: getQuestionPointValue(totalQuestions)`
- **Visualización en `AdaptiveQuizMultiAttempt.jsx`:**
  - Encabezado de cada pregunta: `Pregunta #1 de 5` + insignia `.aia-tabular`: `Valor: 1.0 / 5.0` (y referencia de unidad si existe `q.unitRef`).
  - Modal de revelación y tarjeta de resultados: muestra **Calificación: 4.0 / 5.0** en grande (`.aia-tabular`) junto con `4 de 5 correctas (80%)` y nivel de desempeño (`Alto`).
  - Revisión detallada por pregunta: cada ítem numerado (`#1`, `#2`, ...) muestra su puntaje obtenido (`+1.0 pts` o `0.0 pts`).
- **Visualización en `TeacherTelemetryAnalytics.jsx`:**
  - Muestra la nota `0.0–5.0` en la tarjeta KPI del examen, en el selector de intentos (`Intento 1 · 4.0 / 5.0`) y el desglose por pregunta numerada.

---

## 6. Decisiones Arquitectónicas Resueltas (Revisión Técnica)

Para evitar bloqueos técnicos en implementación y preservar 100% compatibilidad retroactiva, se fijan las siguientes decisiones:

1. **Consolidación de múltiples PDFs/imágenes entre Unidades 1–4 y TCC (límite de payload ~4.5 MB en serverless):**
   - Cada vez que el docente sube un PDF o imagen en una unidad (`u1`, `u2`, `u3`, `u4` o `tcc`), `analyzeUniversityStudyDocumentWithGemini` analiza ese archivo individualmente (dentro del límite seguro) y guarda además un compendio estructurado de contenido (`resumenContenidoUnidad` + `conceptosEvaluables` + `temasClaveExtraidos`).
   - Al generar el paquete o evaluación integradora, `buildAggregatedUnitsStudyPayload` consolida el texto completo de los slots de texto/apuntes junto con los compendios extraídos de los PDFs/imágenes de cada unidad (y si solo hay un único binario sin compendio previo, lo adjunta directo).
   - **Manejo de incompatibilidad:** Si una unidad tiene `perteneceAlCurso === false`, se excluye automáticamente de la generación con un aviso visible al docente; solo se bloquea la generación si *todas* las unidades cargadas son incompatibles.
2. **Convivencia de `condicionEstudiante` + `informacionEstudiante` con `necesidadesApoyo` existente:**
   - `condicionEstudiante` es un campo desplegable en el Paso 1 con las 2 condiciones principales (**Trastorno de discapacidad intelectual leve**, **Trastorno del espectro autista (TEA)**) y **+ Crear nueva condición**, con opción por defecto vacía/opcional para no forzar etiquetas incorrectas en estudiantes antiguos al editarlos.
   - `informacionEstudiante` (Paso 1) centraliza contexto, intereses y criterios para el agente IA. Si un estudiante antiguo no tiene `informacionEstudiante`, `pedagogicalProfile.js` lee automáticamente `necesidadesApoyo` y `caracteristicasEstudiante` como respaldo.
3. **Progreso de Infografía (`infographicViewed`) sin regresiones:**
   - Abrir la pestaña `03 Infografía` registra automáticamente `infographicViewed = true` (sin requerir un botón manual extra).
   - Para no degradar paquetes antiguos que ya estaban en `100% Completada`, `computePackageMetrics` incluye `infographicViewed` en el cálculo de `overallPct` (`/ 5`) únicamente cuando el paquete trae `pkg.infographic` generado nativamente; en paquetes legados mantiene la métrica original (`/ 4`) mostrando igual la infografía por fallback.

## 7. Decisiones Delegadas al Implementador

- Nombres exactos de clases CSS dentro de `src/styles/04-aula-ia.css` y `src/styles/05-tactile-craft.css` (respetando variables de tema claro/oscuro existentes).
- Animaciones sutiles con `gsap.context()` y `runViewTransition` respetando `prefers-reduced-motion`.
- Distribución exacta del presupuesto de texto por unidad cuando un docente cargue las 5 ranuras simultáneamente (ej. `MAX_STUDY_TEXT_CHARS / loadedSlotsCount`, con mínimo de 3000 caracteres por unidad si hay texto).
