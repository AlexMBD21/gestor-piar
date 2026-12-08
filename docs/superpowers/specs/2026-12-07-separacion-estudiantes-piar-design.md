# Diseño Técnico: Separación de Estudiantes (Colegio / Universidad) e Historial de Expedientes PIAR

**Fecha:** 2026-12-07  
**Proyecto:** Gestor PIAR + Aula Adaptativa IA  
**Estado:** Listo para aprobación del usuario (verificado con builder-check)

---

## 1. Intención y el "Por qué"

Actualmente, el sistema acopla 1:1 la identidad del estudiante con el expediente PIAR dentro de una única tabla `public.piars`:
- Crear un PIAR de colegio crea un estudiante desde cero (sin validar si ya existe).
- Crear un estudiante universitario en Aula IA crea otra fila independiente en `public.piars` con `data.studentOrigin = 'university'`.
- Los paquetes, progreso y credenciales del portal del estudiante (`student_access_credentials`) están atados directamente a `piars.id` con `ON DELETE CASCADE`.

Esto genera tres problemas reales:
1. **Duplicación de personas** (un mismo estudiante aparece en Colegio y en Universidad sin vínculo, y además choca con `student_doc UNIQUE` en el portal del estudiante).
2. **Borrado destructivo**: eliminar un PIAR borra también al estudiante, sus credenciales del portal y sus materiales/telemetría de Aula IA.
3. **Imposibilidad de separar PIAR Colegio vs. PIAR Universitario y acumular historial**: los estudiantes universitarios no pueden tener PIAR y ningún estudiante puede acumular múltiples expedientes PIAR por año o semestre.

La nueva arquitectura desacopla **Estudiante (Persona + Aula IA + Acceso al Portal)** de **Expediente PIAR (Anexos 1, 2 y 3)** en una relación **1 a N**, separando por completo los ámbitos **Colegio** y **Universidad** tanto en Aula Adaptativa IA como en Gestor PIAR.

---

## 2. Objetivos, No-Objetivos y Anti-Objetivos

### Objetivos
- **Registro único de estudiantes por área en Aula IA:** Crear y gestionar estudiantes eligiendo explícitamente su área (`school` = Colegio, `university` = Universidad), completamente separados en vistas, KPIs, Estudio Docente, Espejo y Telemetría.
- **PIAR asociado a estudiante registrado:** En Gestor PIAR, al crear un PIAR se elige primero el área (`Colegio` o `Universidad`) y se selecciona un estudiante ya registrado de esa área.
- **PIAR Colegio y PIAR Universitario por separado:** Vistas, KPIs, buscadores, tarjetas y formularios (Anexos 1, 2 y 3) adaptados a cada ámbito.
- **Historial de PIAR (1 → N):** Un estudiante puede acumular múltiples registros de PIAR (por año escolar, semestre o periodo), con opción de iniciar desde datos base del estudiante o clonar desde el último PIAR.
- **Borrado seguro:** Eliminar un PIAR elimina únicamente ese expediente del historial; el estudiante, sus demás PIAR, sus credenciales del portal y sus materiales de Aula IA permanecen intactos.
- **Migración sin pérdida de datos:** Los estudiantes actuales de colegio y universidad se migran automáticamente a `public.students` preservando sus PIARs, materiales de Aula IA, actividad y credenciales.

### No-Objetivos
- Modificar `src/components/PreviewTab.jsx` ni las clases de impresión/exportación oficial (`.preview-document`, `.piar-official-table`, `.piar-official-header`). Eso queda estrictamente fuera de alcance hasta instrucción explícita posterior del usuario.
- Cambiar el sistema de autenticación de docentes (`auth.users` / `profiles` / roles `teacher` y `superadmin`).
- Reescribir el motor de generación de IA (`piarAiEngine.js`) más allá de adaptar la fuente del perfil pedagógico del estudiante.

### Anti-Objetivos (qué haría fallar el diseño aunque compile)
- Mezclar estudiantes de Colegio y Universidad en la misma lista o KPIs en Aula IA o en Gestor PIAR.
- Romper el acceso al portal del estudiante (`/aula-estudiante` con Documento + PIN) o perder el progreso/paquetes ya guardados.
- Causar crashes en `PreviewTab.jsx` al abrir un PIAR Universitario (debe garantizarse siempre la estructura base `anexo1`, `anexo2`, `anexo3`).
- Dejar que un guardado de Aula IA marque un PIAR como `diligenciado = true`.

---

## 3. Restricciones del Proyecto

1. **Protección estricta de `PreviewTab.jsx` (`AGENTS.md`):** No tocar `src/components/PreviewTab.jsx`. Todo registro en `public.piars` (sea Colegio o Universitario) debe garantizar las claves base `data.anexo1.{general, estudiante, salud, hogar, trayectoria, institucion, firmas}`, `data.anexo2.{general, caracteristicasEstudiante, ajustesRazonables, pmiRecomendaciones, firmas}` y `data.anexo3.{general, compromisosAula, actividadesHogar, firmas}`.
2. **Calidad y linter:** `oxlint` con **0 errores y 0 advertencias**.
3. **Resiliencia offline y Supabase:** Mantener compatibilidad con `localforage` (colas de guardado pendiente, caché local de Aula IA) y soporte de RLS en Supabase (`teacher` ve/gestiona los propios o compartidos según política actual; `superadmin` gestiona todo).
4. **Estándares UX/UI del proyecto:** Aplicar `feel-better-ux`, `ui-design-pro`, `emil-kowalski-craft`, `transitions-dev` y `gsap-motion` (soporte modo claro/oscuro y `prefers-reduced-motion`).

---

## 4. Enfoques Evaluados y Decisión

### Opción A — Tabla `public.students` separada + relación `1 → N` con `public.piars` *(SELECCIONADA)*
- Crea `public.students` como fuente única de verdad del estudiante y sus datos de Aula IA.
- Vincula `public.piars.student_id → public.students.id` y `public.student_access_credentials.student_id → public.students.id`.
- **Ventajas:** Permite historial ilimitado de PIARs por estudiante; borrado seguro sin efectos colaterales; elimina duplicación; separa completamente responsabilidades de Aula IA vs. PIAR.
- **Costo:** Requiere migración SQL en Supabase y actualización de los RPCs del portal estudiantil y contextos React.

### Opción B — Mantener todo en `public.piars` con banderas (`studentArea` + `hasPiar`) *(DESCARTADA)*
- Reutilizaba la tabla actual sin nueva tabla `students`.
- **Por qué se descartó:** El usuario confirmó que **un estudiante puede acumular múltiples registros de PIAR como historial**, lo cual es incompatible con un modelo 1:1 en una sola fila de `public.piars`.

---

## 5. Diseño de Base de Datos y Migración (Supabase)

Se creará una migración idempotente en `supabase/migrations/20261207_students_piar_history.sql`.

### 5.1 Nueva tabla `public.students`
```sql
CREATE TABLE IF NOT EXISTS public.students (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  area            TEXT NOT NULL CHECK (area IN ('school', 'university')),
  full_name       TEXT NOT NULL,
  document_number TEXT,
  academic_label  TEXT, -- Ej: "Grado 10" o "6° Semestre · Ingeniería de Software"
  profile_data    JSONB NOT NULL DEFAULT '{}'::jsonb, -- Datos estructurados según área (schoolProfile / universityProfile)
  aula_data       JSONB NOT NULL DEFAULT '{}'::jsonb, -- { aula_ia_packages: [], aula_ia_activity: {}, aula_ia_piar_analysis: null }
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_owner_area ON public.students (owner_id, area);
CREATE INDEX IF NOT EXISTS idx_students_document ON public.students (document_number) WHERE document_number IS NOT NULL AND trim(document_number) <> '';
```
*Nota de diseño (decisión del arquitecto):* `document_number` se indexa pero **no** se fuerza `UNIQUE` en la migración inicial porque existen registros históricos sin documento o duplicados previos (como *alex miguel bello doria* en colegio y universidad). En la UI de creación/edición de estudiantes se validará y advertirá si ya existe un estudiante con el mismo documento en la misma área.

### 5.2 Cambios en `public.piars`
```sql
ALTER TABLE public.piars
  ADD COLUMN IF NOT EXISTS student_id   UUID REFERENCES public.students(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS piar_type    TEXT NOT NULL DEFAULT 'school' CHECK (piar_type IN ('school', 'university')),
  ADD COLUMN IF NOT EXISTS period_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'));

CREATE INDEX IF NOT EXISTS idx_piars_student_id ON public.piars (student_id);
CREATE INDEX IF NOT EXISTS idx_piars_type_status ON public.piars (piar_type, status);
```
- **Regla de borrado:**
  - `DELETE FROM public.piars WHERE id = ...` → borra **solo** ese expediente PIAR (y sus `piar_edit_logs` por cascada). El estudiante en `public.students`, sus credenciales y su `aula_data` quedan intactos.
  - `DELETE FROM public.students WHERE id = ...` → borra al estudiante y en cascada sus PIARs asociados y sus `student_access_credentials` (siempre tras confirmación explícita en la UI advirtiendo cuántos PIAR y materiales se eliminarán).

### 5.3 Actualización de `public.student_access_credentials`
- Añadir columna `student_id UUID UNIQUE REFERENCES public.students(id) ON DELETE CASCADE`.
- Migrar las credenciales existentes asignando `student_id` desde la migración de `piars` → `students`.
- Cambiar la clave primaria de `piar_id` a `student_id` (eliminando la dependencia FK hacia `piars.id`).
- *(Decisión técnica)*: Mantener `student_doc TEXT NOT NULL UNIQUE` a nivel global (`access_pin`, `is_active`, `last_login_at`). Si un docente intenta activar acceso para un estudiante cuyo documento ya está asignado a otro registro (por ejemplo, un egresado de colegio que pasa a universidad), `StudentAccessModal` detecta el conflicto `23505` y muestra un aviso claro indicando que el documento ya tiene acceso activo en otro estudiante/área.

### 5.4 Políticas RLS *(Decisión técnica)*
- **`public.students`:**
  - `SELECT`, `INSERT`, `UPDATE`: permitidos para cualquier usuario autenticado con rol `teacher` o `superadmin` en `public.profiles` (replicando el modelo colaborativo de `PiarContext.jsx` y `student_access_credentials`, sin depender de la existencia previa de `public.is_superadmin()`).
  - `DELETE`: restringido a `owner_id = auth.uid()` o usuarios con `role = 'superadmin'` en `public.profiles`, evitando que un docente elimine por accidente en cascada un estudiante y los PIARs creados por otro docente.

### 5.5 RPCs Actualizados
1. **`public.merge_student_data(p_student_id UUID, p_profile_data JSONB DEFAULT NULL, p_aula_data JSONB DEFAULT NULL, p_full_name TEXT DEFAULT NULL, p_academic_label TEXT DEFAULT NULL, p_document_number TEXT DEFAULT NULL)`**:
   - Fusiona `profile_data` y/o `aula_data` a nivel raíz sin tocar `public.piars` ni `diligenciado`.
2. **`public.merge_piar_data(p_piar_id UUID, p_data JSONB, p_nombre TEXT DEFAULT NULL, p_grado TEXT DEFAULT NULL, p_period_label TEXT DEFAULT NULL, p_status TEXT DEFAULT NULL)`**:
   - Sigue actualizando `public.piars` y marcando `diligenciado = true` **únicamente** cuando se guarda contenido del PIAR (nunca desde Aula IA).
3. **`public.student_login_by_doc(p_doc TEXT, p_pin TEXT)`**:
   - Lee `student_access_credentials` → `public.students` por `student_id`.
   - Extrae `published_packages` y `activity_map` desde `students.aula_data`.
   - Retorna el mismo shape JSON (`ok`, `student_id`, `piar_id` como alias retrocompatible de `student_id`, `student_doc`, `student_name`, `student_grade`, `student_area`, `published_packages`, `activity_map`) para no romper `StudentAulaPage.jsx`.
4. **`public.save_student_activity(p_doc TEXT, p_pin TEXT, p_package_id TEXT, p_activity JSONB)`**:
   - Actualiza `public.students.aula_data -> 'aula_ia_activity' -> p_package_id` por `v_cred.student_id`.

### 5.6 Migración de Datos Existentes (Cero pérdida)
En la misma migración SQL (ejecutada en transacción):
1. **Para cada fila universitaria actual en `public.piars`** (`data->>'studentOrigin' = 'university'`):
   - Inserta una fila en `public.students` conservando el **mismo UUID (`id`)** (esto preserva automáticamente los `piar_id` en `localforage` y `student_access_credentials`!), con:
     - `area = 'university'`
     - `full_name = piars.nombre`
     - `document_number = piars.data->'universityProfile'->>'numeroIdentificacion'`
     - `academic_label = piars.grado`
     - `profile_data = COALESCE(piars.data->'universityProfile', '{}'::jsonb)`
     - `aula_data = jsonb_build_object('aula_ia_packages', COALESCE(data->'aula_ia_packages','[]'), 'aula_ia_activity', COALESCE(data->'aula_ia_activity','{}'), 'aula_ia_piar_analysis', data->'aula_ia_piar_analysis')`
   - Migra su credencial en `student_access_credentials` (`student_id = id`).
   - Elimina esa fila pseudo-PIAR de `public.piars` (porque nunca tuvo Anexos 1–3; era solo un estudiante universitario).
2. **Para cada fila de colegio actual en `public.piars`** (`COALESCE(data->>'studentOrigin', '') <> 'university'` y `COALESCE(data->>'id', '') <> 'blanco-temp'`):
   - Inserta una fila en `public.students` con un nuevo UUID (o el mismo UUID si se prefiere mantener `localforage` de Aula IA — **decisión del arquitecto:** usar un nuevo `student.id` y migrar `student_access_credentials.student_id` apuntando a él, o bien conservar el mismo UUID en `students.id` para `student_access_credentials` y dejar `piars.student_id = piars.id` en la migración inicial; **conservar `students.id = piars.id` para los registros migrados** hace que todas las claves existentes en `localforage` (`packagesByStudent[id]`, `courseDocsByKey`) sigan funcionando sin migración de caché local).
   - Rellena `area = 'school'`, `full_name`, `document_number = data->'anexo1'->'estudiante'->>'numeroIdentificacion'`, `academic_label = grado`, `profile_data` (nombres, apellidos, edad, institución, grado, materias extraídas de `anexo2.ajustesRazonables`), y `aula_data` (movido desde `piars.data`).
   - Actualiza la fila existente de `public.piars` con `student_id = students.id`, `piar_type = 'school'`, `period_label = CONCAT(EXTRACT(YEAR FROM created_at)::TEXT, COALESCE(' · ' || NULLIF(grado, ''), ''))`, `status = 'active'`.

---

## 6. Arquitectura de Estado en Frontend

### 6.1 `PiarContext.jsx` (y gestión de `students` + `piars`)
- Cargar y mantener en estado tanto `students` (`public.students`) como `piars` (`public.piars`, enriquecidos con su `student` asociado para acceso rápido).
- **Regla de independencia (Snapshot por periodo — confirmado por el usuario):** Una vez creado un PIAR a partir de un estudiante, el expediente PIAR es una **foto fiel de ese periodo**. Editar los datos del estudiante en Aula IA (ej. subirlo de 10° a 11° o cambiar semestre/cursos) **no** sobreescribe automáticamente los PIAR ya creados (ni vigentes ni históricos), y editar Anexo 1 dentro de un PIAR **no** sobreescribe `public.students`.
- CRUD completo de estudiantes:
  - `createStudent({ area, profileData })`
  - `updateStudent(studentId, updates)` (sincroniza `full_name`, `document_number`, `academic_label` y `profile_data`)
  - `deleteStudent(studentId)` (borra estudiante + cascada de PIARs + purga credenciales locales y Realtime)
- CRUD completo de PIARs:
  - `createPiarForStudent({ studentId, periodLabel, cloneFromPiarId })`:
    - Genera la plantilla base con `createBlankPiar(...)` garantizando `anexo1`, `anexo2`, `anexo3`.
    - Precarga datos desde `student.profile_data` (si es universitario: nombres, apellidos, documento, edad, universidad, facultad, programa, semestre, modalidad, y precarga `materias` como filas iniciales de `anexo2.ajustesRazonables`).
    - Si `cloneFromPiarId` está presente, clona `anexo1`, `anexo2`, `anexo3` del PIAR previo y actualiza fecha/periodo y metadatos de sección.
    - Opcionalmente marca el PIAR anterior del mismo estudiante como `status: 'archived'` si el usuario lo elige (o permite mantener múltiples activos/archivados).
  - `updatePiarStatus(piarId, 'active' | 'archived')`
  - `deletePiar(piarId)`: elimina **únicamente** la fila en `public.piars` (sin tocar `students`, sin purgar credenciales del portal ni `AulaIaContext`).
- `getActiveStudent()` / `getActivePiar()`: deja de excluir universitarios; permite gestionar tanto `piar_type === 'school'` como `piar_type === 'university'`.

### 6.2 `AulaIaContext.jsx` y `pedagogicalProfile.js`
- `AulaIaContext` opera exclusivamente sobre **`students`** (indexado por `student.id`), leyendo y escribiendo en `students.aula_data` vía `merge_student_data`.
- `extractStudentPedagogicalProfile(student, latestPiar)` recibe el `student` (y opcionalmente su último PIAR activo si existe):
  - Para `area === 'university'`: usa `student.profile_data` (facultad, programa, semestre, cursos, perfil DUA) y, si además tiene un PIAR Universitario, puede enriquecer el contexto IA con observaciones/ajustes del PIAR.
  - Para `area === 'school'`: usa `student.profile_data` (colegio, grado, jornada, materias, perfil DUA) y, si tiene un PIAR de Colegio asociado, enriquece el perfil con el resumen de Anexos 1–3.

---

## 7. Diseño de Comportamiento y UX/UI

### 7.1 Aula Adaptativa IA — Separación Total `Colegio` vs `Universidad`
- **Selector de Área global dentro de Aula (`Colegio` | `Universidad`):**
  - Reemplaza el antiguo `OriginFilterSwitch` (`PIAR` vs `Univ.`) y el título fijo *"Panel Universitario"*.
  - En el Sidebar y MobileBottomNav, *"Panel Universitario"* pasa a llamarse **"Estudiantes"** (o **"Directorio Estudiantes"**).
  - Al seleccionar **Colegio** o **Universidad**, todas las sub-vistas de Aula (`Estudiantes`, `Estudio Docente IA`, `Ver como Estudiante`, `Intentos y Telemetría`) filtran estrictamente a esa área:
    - KPIs propios del área (Colegio: *Estudiantes*, *Grados*, *Con material IA*; Universidad: *Universitarios*, *Programas Académicos*, *Cursos del Programa*).
    - Si un área no tiene estudiantes, muestra un estado vacío limpio con CTA directo *"Registrar primer estudiante de [Colegio/Universidad]"* (sin saltar automáticamente a la otra área).
- **Drawer de Creación/Edición (`AulaStudentModal.jsx`, evolución de `UniversityStudentModal.jsx`):**
  - **Al crear (`+ Nuevo`):**
    - Selector de Área en la parte superior del Paso 1 (**Colegio** | **Universidad**), preseleccionado según el área activa en el panel.
    - **Campos Colegio:**
      - Paso 1: Nombres (*), Apellidos (*), Documento, Edad, Colegio/Institución, Grado (*) (`Transición`–`11°`), Jornada/Modalidad (`Mañana` | `Tarde` | `Única` | `Virtual`).
      - Paso 2: Áreas/Asignaturas de estudio (opcional o sugeridas) + acordeón opcional de perfil DUA (`estiloAprendizaje`, `fortalezas`, `necesidadesApoyo`, `acuerdosAcompanamiento`).
    - **Campos Universidad:** Mantiene exactamente los campos actuales de `UniversityStudentModal.jsx` (Universidad, Facultad, Programa Académico (*), Semestre (*), Modalidad, Cursos del programa (*) + acordeón DUA).
  - **Al editar:** El campo `area` se muestra como badge informativo de solo lectura (no editable) para mantener la integridad de sus PIARs e historial.
  - **Indicador de PIAR en tarjeta de estudiante:** Badge informativo sutil (ej. `2 PIAR` o `Sin PIAR`) sin mezclar acciones de edición de PIAR dentro de Aula.
  - **Al eliminar un estudiante en Aula:** `ConfirmModal` muestra explícitamente cuántos PIAR y paquetes de Aula IA se eliminarán en cascada si confirma.

### 7.2 Gestor PIAR — `PIAR Colegio` y `PIAR Universitario` + Historial
- **Panel de Control (`Dashboard.jsx`):**
  - **Selector de Ámbito superior:** **`PIAR Colegio`** | **`PIAR Universitario`** (con contador de expedientes por ámbito).
  - **KPIs por ámbito:** `Total PIAR`, `Diligenciados`, `Pendientes`.
  - **Filtros rápidos:** `Todos`, `Vigentes`, `Historial` (archivados), `Diligenciados`, `Pendientes` + buscador adaptado (Colegio: nombre/documento/grado/periodo/docente; Universidad: nombre/documento/programa/semestre/periodo/docente).
  - **Tarjetas de PIAR:**
    - Muestran nombre del estudiante, badge de **Periodo** (ej. `2026 · Grado 10` o `2026-2 · 6° Semestre`), badge académico (`Grado` o `Programa`), documento, docente, estado (`Vigente`/`Histórico`, `Diligenciado`/`Pendiente`), y si el estudiante tiene más de 1 PIAR, un botón/pill `Historial (N)` que abre un `RightDrawer` con la línea de tiempo resumida de todos sus PIARs (periodo, estado, diligenciado y última edición) para abrir cualquiera directamente *(decisión técnica: lista resumida, sin vista diff lado a lado)*.
    - **Editabilidad de PIAR históricos (confirmado por el usuario):** Los PIAR marcados como `Histórico` (`status = 'archived'`) permanecen **siempre editables directamente** al abrirlos en Anexos 1–3, igual que un PIAR vigente.
    - Menú de acciones (`ActionMenu`): `Gestionar`, `Ver Historial de Ediciones`, `Archivar / Reactivar PIAR`, `Eliminar PIAR` (con mensaje claro: *"Solo se eliminará este expediente PIAR. El estudiante y sus materiales de Aula IA permanecerán intactos"*).
- **Flujo `+ Nuevo PIAR` (evolución de `NewStudentDrawer.jsx` → `CreatePiarDrawer.jsx`):**
  1. **Paso 1 — Área del PIAR:** Elegir **Colegio** o **Universidad** (preseleccionado según la pestaña activa en Dashboard).
  2. **Paso 2 — Seleccionar Estudiante Registrado:**
     - Buscador en tiempo real sobre `students` filtrados por el área elegida.
     - Cada ítem muestra: Nombre, Documento, Grado o Programa/Semestre, y cantidad de PIARs previos (`Sin PIAR` o `N PIAR previos`).
     - Enlace/botón secundario *"Registrar nuevo estudiante"* que abre `AulaStudentModal` (preconfigurado en esa área) y al guardar lo deja seleccionado automáticamente para crearle el PIAR.
  3. **Paso 3 — Configurar Periodo e Historial:**
     - Campo **Periodo / Vigencia** (precargado automáticamente, ej. `2026 · Grado 10` o `2026-2 · 6° Semestre`, editable).
     - Si el estudiante **ya tiene al menos 1 PIAR previo**: selector entre:
       - *"Iniciar con datos base del estudiante"* (nuevo expediente limpio con perfil precargado).
       - *"Clonar desde el último PIAR ([periodo anterior])"* (copia Anexos 1–3 y actualiza fecha/periodo).
       - Checkbox opcional (activo por defecto): *"Marcar el PIAR anterior como Histórico (Archivado)"*.
  4. Al confirmar: crea el PIAR en `public.piars`, selecciona ese PIAR como activo y navega a `tab-anexo1`.

### 7.3 Adaptación de Anexos 1, 2 y 3 para PIAR Universitario
Los tres formularios leen `activePiar.piar_type === 'university'`:
- **Anexo 1 (`Anexo1Form`, `Anexo1DatosPersonales`, `Anexo1Hogar`, `Anexo1Educativo`):**
  - *Datos personales:* default `tipoIdentificacion: 'CC'`, rol institucional adaptado (*Docente / Bienestar Universitario / Consejería*), muestra Programa y Semestre en lugar de `Grado aspirado` (mapeando `gradoAspirado` internamente para compatibilidad con `PreviewTab.jsx`).
  - *Salud:* 100% reutilizado tal cual.
  - *Hogar:* colapsable/opcional con subtítulo *"Red de apoyo / Contacto de emergencia (opcional para estudiante adulto)"*.
  - *Educativo:* muestra Universidad, Facultad, Programa Académico, Semestre, Modalidad y Sede/Campus (mapeando `institucion.nombreIE` internamente para compatibilidad con `PreviewTab.jsx`).
- **Anexo 2 (`Anexo2Form`, `AjustesTable`, `PmiTable`):**
  - Cabecera muestra Universidad, Facultad/Programa, Semestre y Modalidad.
  - Periodos cambian de `1er/2do/3er Trimestre` a **`1er Corte`, `2do Corte`, `3er Corte`, `Semestre Completo`**.
  - Filas de ajustes se precargan con los **cursos del programa** registrados en `student.profile_data.materias` (permitiendo agregar/editar cursos sin limitarse al catálogo escolar).
  - Actores PMI sugieren roles universitarios (*Estudiante, Docentes, Coordinación de Programa, Bienestar Universitario, Pares*).
- **Anexo 3 (`Anexo3Form`, `ActividadesTable`):**
  - Etiquetas adaptadas a *Compromisos Estudiante, Docentes y Bienestar Universitario* y *Plan de trabajo autónomo y apoyos* (conservando las claves `compromisosAula`, `actividadesHogar`, `firmas` para no romper `PreviewTab.jsx`).
- **Sidebar (`Sidebar.jsx`):**
  - La tarjeta del estudiante activo en Gestor PIAR muestra badge claro `PIAR Colegio` o `PIAR Universitario` + el `period_label` activo.

---

## 8. Qué queda a criterio del implementador

- Nombres exactos de clases CSS y tokens visuales (siguiendo `04-aula-ia.css`, `05-tactile-craft.css`, `emil-kowalski-craft`, `transitions-dev` y `gsap-motion`).
- Estrategia de paginación/ordenamiento interno en los selectores de estudiantes dentro de `CreatePiarDrawer.jsx`.
- Diseño de pruebas unitarias (Vitest) para utilidades de migración/mapeo, `PiarContext`, `pedagogicalProfile` y `universityStudent` / `aulaStudent`.
- Corrección del bug preexistente en `Dashboard.jsx` (L272: `onClick={onNewStudent}` en el estado vacío).
