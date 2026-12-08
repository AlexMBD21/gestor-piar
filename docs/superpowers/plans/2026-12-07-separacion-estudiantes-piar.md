# Separación de Estudiantes (Colegio / Universidad) e Historial de Expedientes PIAR — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Desacoplar el registro único de estudiantes (`Colegio` | `Universidad`) en Aula Adaptativa IA de la gestión de expedientes PIAR (`1 → N` con historial) en Gestor PIAR, permitiendo crear y gestionar PIAR Colegio y PIAR Universitario por separado sin duplicar estudiantes ni perder datos al borrar un PIAR.

**Architecture:** Se introduce la tabla `public.students` como fuente única de verdad del estudiante, sus credenciales del portal y su `aula_data` (paquetes, actividad y análisis IA). `public.piars` pasa a referenciar `student_id` con `piar_type` (`'school' | 'university'`), `period_label` y `status` (`'active' | 'archived'`), comportándose como snapshot independiente de su periodo. En el frontend, `PiarContext` gestiona `students` y `piars`, `AulaIaContext` opera sobre `students`, Aula IA separa por completo Colegio y Universidad, y Gestor PIAR separa PIAR Colegio y PIAR Universitario con historial editable.

**Tech Stack:** React 19, Vite 8, Supabase (PostgreSQL + RLS + RPCs + Realtime), `localforage`, Vitest 5 + Testing Library, `oxlint`, CSS custom tokens (`01`–`05`).

**Spec:** [2026-12-07-separacion-estudiantes-piar-design.md](file:///c:/Users/Usuario/Desktop/gestor-piar/docs/superpowers/specs/2026-12-07-separacion-estudiantes-piar-design.md)

## Global Constraints

- **Protección estricta de `PreviewTab.jsx`:** NO modificar `src/components/PreviewTab.jsx` ni las clases `.preview-document`, `.piar-official-table`, `.piar-official-header`. Todo PIAR (Colegio o Universitario) debe garantizar las claves base `data.anexo1.{general, estudiante, salud, hogar, trayectoria, institucion, firmas}`, `data.anexo2.{general, caracteristicasEstudiante, ajustesRazonables, pmiRecomendaciones, firmas}` y `data.anexo3.{general, compromisosAula, actividadesHogar, firmas}`.
- **Linter cero errores y cero advertencias:** `npm run lint` (`oxlint`) debe terminar con 0 errores y 0 advertencias al final de cada tarea.
- **Snapshot por periodo:** Editar un estudiante en Aula IA nunca sobreescribe PIARs ya creados; editar Anexo 1 en un PIAR nunca sobreescribe `public.students`.
- **PIAR históricos siempre editables:** Los PIAR con `status === 'archived'` se abren y guardan en Anexos 1–3 igual que los `active`.
- **Borrado seguro:** Eliminar un PIAR solo elimina la fila de `public.piars` (nunca toca `public.students`, `student_access_credentials` ni `aula_data`). Eliminar un estudiante en Aula IA exige confirmación explícita indicando cuántos PIAR y paquetes se borrarán en cascada.
- **RLS colaborativo + delete protegido:** En `public.students`, `SELECT`/`INSERT`/`UPDATE` permitidos a roles `teacher` y `superadmin` (verificando `public.profiles.role`, sin asumir `public.is_superadmin()`); `DELETE` solo a `owner_id = auth.uid()` o `role = 'superadmin'`.
- **Estándares UX/UI:** Respetar modo claro/oscuro, `prefers-reduced-motion`, `.aia-tabular`, curvas `cubic-bezier(0.22, 1, 0.36, 1)` y limpieza de `gsap.context()`.

## Review Focus

- **Migración con registros universitarios y de colegio sin documento o con datos incompletos:** `20261207_students_piar_history.sql` y las utilidades de mapeo deben tolerar `numeroIdentificacion` vacío/null, `anexo2.ajustesRazonables` vacío y `universityProfile` parcial sin fallar ni generar `undefined` en nombres o etiquetas (cubierto en Task 1 y Task 2).
- **PIAR Universitario abierto en `PreviewTab.jsx`:** Abrir un PIAR recién creado para un universitario sin editar nada más no debe lanzar `TypeError` al leer `s.anexo1.*`, `s.anexo2.general`, `s.anexo3.general` (cubierto en Task 2 y Task 7).
- **Eliminación de un PIAR de un estudiante que tiene credenciales del portal y paquetes de Aula IA:** `deletePiar(piarId)` no debe llamar `purgeStudentAccessOnDelete` ni borrar `packagesByStudent[studentId]` (cubierto en Task 4).
- **Conflicto `23505` (`student_doc UNIQUE`) al activar acceso en el portal:** Si un docente activa acceso con un documento ya asignado a otro estudiante (ej. en la otra área), `saveStudentCredential` debe retornar un error claro y amigable en vez de un error crudo de Postgres (cubierto en Task 3).
- **Edición de un estudiante en Aula IA y edición de un PIAR archivado:** Actualizar grado/semestre en `updateStudent` debe dejar intactos los PIARs existentes, y guardar cambios sobre un PIAR con `status: 'archived'` debe persistir sin cambiar su `status` ni fallar (cubierto en Task 4 y Task 7).

---

## Mapa de Archivos

| Acción | Archivo | Responsabilidad |
|---|---|---|
| Create | `supabase/migrations/20261207_students_piar_history.sql` | Tabla `students`, columnas en `piars`, migración de `student_access_credentials`, RLS, RPCs (`merge_student_data`, `merge_piar_data`, `student_login_by_doc`, `save_student_activity`) y migración de datos existentes. |
| Create | `src/lib/studentUtils.js` | Constantes de área (`school`/`university`), constructores y normalizadores de `profile_data`, etiquetas académicas, detección de área y opciones de `CustomSelect`. |
| Modify | `src/lib/universityStudentUtils.js` | Re-exportar y adaptar helpers hacia `studentUtils.js` manteniendo compatibilidad hacia atrás con tests existentes. |
| Modify | `src/lib/piarTemplates.js` | Añadir `createPiarFromStudent(student, { periodLabel })` y `clonePiarForNewPeriod(sourcePiar, { periodLabel })` garantizando estructura completa `anexo1/2/3`. |
| Modify | `src/lib/ai/pedagogicalProfile.js` | Aceptar `(student, latestPiar)` soportando `area: 'school'` y `area: 'university'` con enriquecimiento opcional desde PIAR. |
| Modify | `src/lib/studentAccessService.js` | Operar con `student_id` (alias retrocompatible `piar_id`), manejar conflicto `23505` con mensaje claro de área/documento duplicado. |
| Modify | `src/components/aula-ia/shared/StudentAccessModal.jsx` | Usar `student.id` y mostrar feedback claro ante documento ya activo en otro estudiante. |
| Modify | `src/context/PiarContext.jsx` | Estado y CRUD de `students` y `piars` (`1 → N`), snapshot independiente, `deletePiar` seguro, `deleteStudent` con limpieza de acceso, `activePiar` para ambos tipos. |
| Modify | `src/context/AulaIaContext.jsx` | Indexar paquetes/actividad/análisis por `student.id` y sincronizar con `merge_student_data` en `public.students.aula_data`. |
| Create | `src/components/aula-ia/students/AulaStudentModal.jsx` | Drawer de creación/edición con selector de Área (`Colegio` \| `Universidad`) al crear y solo lectura al editar. |
| Create | `src/components/aula-ia/students/AulaStudentsDashboard.jsx` | Panel de estudiantes en Aula IA separado por área (`Colegio` \| `Universidad`), KPIs por área, badge de PIARs y confirmación de borrado en cascada. |
| Modify | `src/components/aula-ia/studio/OriginFilterSwitch.jsx` | Evolucionar a selector estricto de área `Colegio` \| `Universidad` sin deshabilitar áreas vacías. |
| Modify | `src/components/aula-ia/studio/StudioPiarCard.jsx` | Soportar `Colegio (Aula IA)` (editable) y `Universidad (Aula IA)` (editable), mostrando resumen PIAR solo cuando el estudiante tiene PIAR vinculado. |
| Modify | `src/components/aula-ia/AulaAdaptativaSuite.jsx` | Estado `activeArea` (`'school' \| 'university'`) aislando Dashboard, Estudio, Espejo y Telemetría. |
| Create | `src/components/layout/CreatePiarDrawer.jsx` | Flujo en 3 pasos: Área → Seleccionar estudiante registrado (+ acceso rápido a registrar) → Periodo / Clonar último PIAR / Archivar anterior. |
| Create | `src/components/layout/StudentPiarHistoryDrawer.jsx` | `RightDrawer` con línea de tiempo resumida de todos los PIAR de un estudiante para abrir cualquiera. |
| Modify | `src/components/layout/Dashboard.jsx` | Pestañas `PIAR Colegio` \| `PIAR Universitario`, filtros `Vigentes`/`Historial`/`Todos`, pill `Historial (N)`, borrado seguro y fix del botón vacío L272. |
| Modify | `src/components/layout/Sidebar.jsx`, `src/components/layout/MobileBottomNav.jsx`, `src/pages/AppPage.jsx` | Etiquetas actualizadas (`Estudiantes` en Aula IA), badge `PIAR Colegio`/`PIAR Universitario` + `period_label` en Sidebar. |
| Modify | `src/components/anexos/anexo1/*`, `src/components/anexos/anexo2/*`, `src/components/anexos/anexo3/*` | Adaptación de etiquetas, periodos (`Corte/Semestre`), cursos del programa y sección Hogar opcional cuando `piar_type === 'university'`. |
| Create/Modify | `src/__tests__/studentPiarHistory.test.js`, `src/__tests__/PiarContext.test.jsx`, `src/__tests__/universityStudent.test.js` | Tests unitarios y de integración cubriendo todas las tareas y los 5 puntos de Review Focus. |

---

### Task 1: Migración SQL de Supabase (`students`, `piars` 1→N, credenciales y RPCs)

**Files:**
- Create: `supabase/migrations/20261207_students_piar_history.sql`
- Test: `src/__tests__/migrationSqlContract.test.js`

**Interfaces:**
- Consumes: esquema actual en `supabase_schema.sql` y `supabase/migrations/20261120_student_access_portal.sql`.
- Produces:
  - Tabla `public.students(id, owner_id, area, full_name, document_number, academic_label, profile_data, aula_data, created_at, updated_at)`
  - Columnas en `public.piars`: `student_id`, `piar_type`, `period_label`, `status`
  - `public.student_access_credentials` con PK `student_id` (FK `public.students(id) ON DELETE CASCADE`) y `student_doc UNIQUE`
  - RPCs: `public.merge_student_data(...)`, `public.merge_piar_data(...)`, `public.student_login_by_doc(p_doc, p_pin)`, `public.save_student_activity(p_doc, p_pin, p_package_id, p_activity)`

- [ ] **Step 1: Write the failing test**

```javascript
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('20261207_students_piar_history.sql contract', () => {
  const migrationPath = resolve('supabase/migrations/20261207_students_piar_history.sql');

  it('defines public.students, alters public.piars, updates credentials and RPCs safely', () => {
    expect(existsSync(migrationPath)).toBe(true);
    const sql = readFileSync(migrationPath, 'utf8');

    expect(sql).toMatch(/create table if not exists public\.students/i);
    expect(sql).toMatch(/area\s+text\s+not null\s+check\s*\(\s*area in \('school',\s*'university'\)\s*\)/i);
    expect(sql).toMatch(/alter table public\.piars/i);
    expect(sql).toMatch(/add column if not exists student_id\s+uuid/i);
    expect(sql).toMatch(/add column if not exists piar_type\s+text/i);
    expect(sql).toMatch(/add column if not exists period_label\s+text/i);
    expect(sql).toMatch(/add column if not exists status\s+text/i);
    expect(sql).toMatch(/create or replace function public\.merge_student_data/i);
    expect(sql).toMatch(/create or replace function public\.merge_piar_data/i);
    expect(sql).toMatch(/create or replace function public\.student_login_by_doc/i);
    expect(sql).toMatch(/create or replace function public\.save_student_activity/i);
    // RLS must check profiles.role directly, not rely on is_superadmin()
    expect(sql).not.toMatch(/public\.is_superadmin\(\)/i);
    // DELETE policy restricted to owner or superadmin
    expect(sql).toMatch(/for delete/i);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/migrationSqlContract.test.js`  
Expected: FAIL (`expected false to be true` — migration file does not exist).

- [ ] **Step 3: Create `supabase/migrations/20261207_students_piar_history.sql`**

Escribir la migración idempotente en transacción cubriendo exactamente las secciones 5.1 a 5.6 del spec:
1. Crear `public.students` + índices (`idx_students_owner_area`, índice parcial `idx_students_document`).
2. `ALTER TABLE public.piars` agregando `student_id`, `piar_type`, `period_label`, `status` + índices.
3. Migración de datos existentes (conservando `students.id = piars.id` para no invalidar claves existentes en `localforage`):
   - Universitarios (`data->>'studentOrigin' = 'university'`): migrar a `public.students` (`area = 'university'`) con `COALESCE` seguro para campos opcionales/vacíos y luego eliminar esas filas pseudo-PIAR de `public.piars` (después de migrar `student_access_credentials`).
   - Colegio (resto de filas válidas, excluyendo `blanco-temp`): migrar a `public.students` (`area = 'school'`) extrayendo `document_number`, `profile_data` (incluyendo materias de `anexo2.ajustesRazonables` si existen) y `aula_data`, y actualizar `public.piars` con `student_id = id`, `piar_type = 'school'`, `period_label` y `status = 'active'`.
4. Migrar `public.student_access_credentials`: añadir `student_id`, poblar `student_id = piar_id` para registros migrados, pasar PK a `student_id` con FK `REFERENCES public.students(id) ON DELETE CASCADE`, eliminar columna `piar_id` (solo después de migrar), mantener `student_doc UNIQUE`.
5. RLS en `public.students`: `SELECT`/`INSERT`/`UPDATE` para `profiles.role IN ('teacher', 'superadmin')`; `DELETE` solo para `owner_id = auth.uid()` o `profiles.role = 'superadmin'`.
6. RPCs `merge_student_data`, `merge_piar_data` (soportando `p_period_label` y `p_status` opcionales sin sobreescribir `status` si es `NULL`), `student_login_by_doc` (leyendo de `public.students` y retornando `student_id`, `piar_id` como alias retrocompatible, y `student_area`), y `save_student_activity` (actualizando `public.students.aula_data`). Finalizar con `NOTIFY pgrst, 'reload schema';`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/__tests__/migrationSqlContract.test.js`  
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add supabase/migrations/20261207_students_piar_history.sql src/__tests__/migrationSqlContract.test.js
git commit -m "feat(db): add students table, 1-to-N piar history columns, RLS and updated RPCs"
```

---

### Task 2: Utilidades de Estudiantes (`school` | `university`), Plantillas PIAR y Perfil Pedagógico

**Files:**
- Create: `src/lib/studentUtils.js`
- Modify: `src/lib/universityStudentUtils.js`
- Modify: `src/lib/piarTemplates.js`
- Modify: `src/lib/ai/pedagogicalProfile.js`
- Test: `src/__tests__/studentPiarHistory.test.js`

**Interfaces:**
- Consumes: `PLantillasPIAR` y `createBlankPiar` de `src/lib/piarTemplates.js`.
- Produces:
  - `STUDENT_AREAS = { SCHOOL: 'school', UNIVERSITY: 'university' }`
  - `SCHOOL_GRADES`, `SCHOOL_SHIFTS`
  - `getStudentArea(record) -> 'school' | 'university'`
  - `isUniversityRecord(record) -> boolean`
  - `buildStudentPayload(area, formState, existingStudent?) -> { area, full_name, document_number, academic_label, profile_data }`
  - `extractStudentFormState(student) -> FormState`
  - `buildDefaultPeriodLabel(student, year?) -> string`
  - `createPiarFromStudent(student, { periodLabel }) -> { nombre, grado, piar_type, period_label, status, student_id, data }`
  - `clonePiarForNewPeriod(sourcePiar, student, { periodLabel }) -> { nombre, grado, piar_type, period_label, status, student_id, data }`
  - `extractStudentPedagogicalProfile(student, latestPiar?) -> PedagogicalProfile`

- [ ] **Step 1: Write the failing tests**

Crear `src/__tests__/studentPiarHistory.test.js` probando:
1. `buildStudentPayload('school', ...)` y `buildStudentPayload('university', ...)` normalizan documento, generan `academic_label` y toleran campos vacíos/opcionales.
2. `extractStudentFormState(student)` hace round-trip limpio para ambos tipos (`school` y `university`).
3. `createPiarFromStudent(uniStudent, { periodLabel: '2026-2 · 6° Semestre' })` retorna `piar_type: 'university'`, `status: 'active'`, precarga datos personales/académicos, precarga `materias` en `data.anexo2.ajustesRazonables`, y garantiza que todas las ramas que consume `PreviewTab.jsx` (`anexo1.{general, estudiante, salud, hogar, trayectoria, institucion, firmas}`, `anexo2.{general, caracteristicasEstudiante, ajustesRazonables, pmiRecomendaciones, firmas}`, `anexo3.{general, compromisosAula, actividadesHogar, firmas}`) existen como objetos/arrays válidos.
4. `clonePiarForNewPeriod(prevPiar, student, { periodLabel: '2027 · Grado 11' })` copia anexos 1–3 sin mutar el PIAR fuente, reinicia `sectionMetadata` y actualiza fecha/periodo.
5. `extractStudentPedagogicalProfile(schoolStudent, latestPiar)` y `extractStudentPedagogicalProfile(uniStudent, null)` retornan perfiles válidos con `area`, `isUniversity` y `ajustesPorArea`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/studentPiarHistory.test.js`  
Expected: FAIL (módulo `src/lib/studentUtils.js` no existe).

- [ ] **Step 3: Implement `studentUtils.js`, `piarTemplates.js`, `universityStudentUtils.js` y `pedagogicalProfile.js`**

- Crear `src/lib/studentUtils.js` con las firmas definidas en `Interfaces`.
- Actualizar `src/lib/universityStudentUtils.js` para mantener compatibilidad total con `src/__tests__/universityStudent.test.js` (`isUniversityStudent` reconoce tanto `record.area === 'university'` como el formato legacy `record.data?.studentOrigin === 'university'`).
- Añadir `createPiarFromStudent` y `clonePiarForNewPeriod` en `src/lib/piarTemplates.js` (construyendo siempre sobre `createBlankPiar` para garantizar compatibilidad con `PreviewTab.jsx`).
- Actualizar `src/lib/ai/pedagogicalProfile.js` para aceptar objetos de `public.students` (`student.area`, `student.profile_data`) con parámetro opcional `latestPiar`, manteniendo soporte a la firma legacy de 1 argumento para los tests existentes.

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/studentPiarHistory.test.js src/__tests__/universityStudent.test.js src/__tests__/piarAiEngine.test.js` y `npm run lint`  
Expected: Todos los tests PASS y `oxlint` 0 errores / 0 advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/studentUtils.js src/lib/universityStudentUtils.js src/lib/piarTemplates.js src/lib/ai/pedagogicalProfile.js src/__tests__/studentPiarHistory.test.js
git commit -m "feat(domain): add unified student utils, student-to-piar templates and pedagogical profile support"
```

---

### Task 3: Servicio de Acceso Estudiantil por `student_id` y Manejo de Conflictos

**Files:**
- Modify: `src/lib/studentAccessService.js`
- Modify: `src/components/aula-ia/shared/StudentAccessModal.jsx`
- Test: `src/__tests__/studentAccessService.test.js`

**Interfaces:**
- Consumes: `public.student_access_credentials` (PK `student_id`) y RPCs `student_login_by_doc`, `save_student_activity` de Task 1.
- Produces:
  - `getStudentCredential(studentId)`
  - `saveStudentCredential({ studentId, studentDoc, accessPin, isActive, updatedBy }) -> { ok, error?, code? }` (maneja código Postgres `23505` retornando `{ ok: false, code: 'DUPLICATE_DOC', error: 'Este número de documento ya tiene acceso activo en otro estudiante...' }`)
  - `purgeStudentAccessOnDelete(studentId)`
  - `authenticateStudent(doc, pin)` retornando `student_id` (y alias `piar_id`).

- [ ] **Step 1: Write the failing test**

Crear `src/__tests__/studentAccessService.test.js` mockeando `supabase` para verificar:
1. `saveStudentCredential` hace `upsert` usando `student_id` (`onConflict: 'student_id'`).
2. Ante un error Postgres `23505` en `student_doc`, retorna `{ ok: false, code: 'DUPLICATE_DOC' }` con mensaje amigable en español (no el error técnico crudo).
3. `authenticateStudent` propaga `student_id` y mantiene `piar_id` como alias retrocompatible para `StudentAulaPage.jsx`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/studentAccessService.test.js`  
Expected: FAIL.

- [ ] **Step 3: Update `studentAccessService.js` y `StudentAccessModal.jsx`**

- Actualizar `src/lib/studentAccessService.js` para usar `student_id` en lecturas, `upsert`, borrados y canal Realtime `student-access:${studentId}`, aceptando `studentId || piarId` en la transición para no romper llamadas intermedias.
- Capturar error `23505` al guardar credenciales y retornar mensaje claro en `StudentAccessModal.jsx`.
- Actualizar `src/components/aula-ia/shared/StudentAccessModal.jsx` para recibir `student` (de `public.students`) y extraer `numeroIdentificacion` desde `student.document_number || student.profile_data?.numeroIdentificacion`.

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/studentAccessService.test.js` y `npm run lint`  
Expected: PASS y 0 errores/advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/studentAccessService.js src/components/aula-ia/shared/StudentAccessModal.jsx src/__tests__/studentAccessService.test.js
git commit -m "feat(portal): migrate student access credentials to student_id with duplicate doc handling"
```

---

### Task 4: Estado y Persistencia (`PiarContext.jsx` y `AulaIaContext.jsx`)

**Files:**
- Modify: `src/context/PiarContext.jsx`
- Modify: `src/context/AulaIaContext.jsx`
- Test: `src/__tests__/PiarContext.test.jsx`

**Interfaces:**
- Consumes: `studentUtils.js`, `piarTemplates.js`, `studentAccessService.js`, RPCs `merge_student_data` y `merge_piar_data`.
- Produces (desde `usePiar()`):
  - `students`, `piars`, `activeStudentId` (ID del PIAR activo en Gestor PIAR), `getActivePiar()` / `getActiveStudent()`
  - `createStudent({ area, formState }) -> Promise<Student>`
  - `updateStudent(studentId, formState) -> Promise<Student>` (NO modifica PIARs existentes)
  - `deleteStudent(studentId) -> Promise<void>` (borra en cascada + llama `purgeStudentAccessOnDelete(studentId)`)
  - `createPiarForStudent({ studentId, periodLabel, cloneFromPiarId?, archivePrevious? }) -> Promise<Piar>`
  - `updatePiarStatus(piarId, 'active' | 'archived') -> Promise<void>`
  - `deletePiar(piarId) -> Promise<void>` (borra SOLO de `public.piars`, NO toca `students` ni llama `purgeStudentAccessOnDelete`)
  - `getPiarsForStudent(studentId) -> Piar[]`
- Produces (desde `useAulaIa()`):
  - `aulaStudentId`, `activeAulaStudent`, `packagesByStudent`, `activityByPackage`, `piarAnalysisByStudent` indexados por `student.id` y sincronizados vía `merge_student_data`.

- [ ] **Step 1: Write the failing tests**

Ampliar `src/__tests__/PiarContext.test.jsx` con casos que cubran:
1. `createPiarForStudent` crea un PIAR vinculado a `student.id` (tanto `school` como `university`) y `getPiarsForStudent(studentId)` acumula múltiples PIARs en orden descendente.
2. `deletePiar(piarId)` elimina el PIAR del estado y de `public.piars` pero **mantiene intacto** al estudiante en `students` y **no** invoca `purgeStudentAccessOnDelete`.
3. `updateStudent(studentId, ...)` actualiza `students` sin alterar `nombre`, `grado` ni `data` de ningún PIAR ya existente del estudiante (snapshot por periodo).
4. Guardar cambios en un PIAR con `status === 'archived'` persiste los anexos y conserva `status === 'archived'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/PiarContext.test.jsx`  
Expected: FAIL.

- [ ] **Step 3: Refactor `PiarContext.jsx` y `AulaIaContext.jsx`**

- En `src/context/PiarContext.jsx`:
  - Cargar `public.students` y `public.piars` en paralelo al iniciar sesión (con fallback offline seguro).
  - Implementar `createStudent`, `updateStudent`, `deleteStudent`, `createPiarForStudent`, `updatePiarStatus`, `deletePiar` (seguro) y `getPiarsForStudent`.
  - Permitir que `getActiveStudent()` / `getActivePiar()` seleccione tanto `piar_type === 'school'` como `piar_type === 'university'`.
  - Asegurar que `saveActivePiar()` use `merge_piar_data` preservando `status` y `period_label`.
- En `src/context/AulaIaContext.jsx`:
  - Leer `students` desde `usePiar()` en lugar de `piars`.
  - Hidratar `packagesByStudent`, `activityByPackage` y `piarAnalysisByStudent` desde `student.aula_data` + `localforage`.
  - Reemplazar las llamadas a `merge_piar_data` dentro de `AulaIaContext` por `merge_student_data` sobre `public.students.aula_data` (nunca tocar `piars.diligenciado`).

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/PiarContext.test.jsx` y `npm run lint`  
Expected: PASS y 0 errores/advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/context/PiarContext.jsx src/context/AulaIaContext.jsx src/__tests__/PiarContext.test.jsx
git commit -m "feat(state): decouple students and 1-to-N piars in PiarContext and AulaIaContext"
```

---

### Task 5: Aula Adaptativa IA — Separación Total `Colegio` vs `Universidad` y `AulaStudentModal`

**Files:**
- Create: `src/components/aula-ia/students/AulaStudentModal.jsx`
- Create: `src/components/aula-ia/students/AulaStudentsDashboard.jsx`
- Modify: `src/components/aula-ia/studio/OriginFilterSwitch.jsx`
- Modify: `src/components/aula-ia/studio/StudioPiarCard.jsx`
- Modify: `src/components/aula-ia/AulaAdaptativaSuite.jsx`
- Modify: `src/components/layout/Sidebar.jsx`
- Modify: `src/components/layout/MobileBottomNav.jsx`
- Modify: `src/pages/AppPage.jsx`
- Modify: `src/styles/04-aula-ia.css`

**Interfaces:**
- Consumes: `usePiar()` (`students`, `createStudent`, `updateStudent`, `deleteStudent`, `getPiarsForStudent`), `useAulaIa()`, `studentUtils.js`.
- Produces:
  - `AulaStudentModal({ open, onClose, initialArea, editingStudent, initialStep, onSaved })` (reutilizable también desde `CreatePiarDrawer` en Task 6).
  - Separación estricta `activeArea` (`'school' | 'university'`) en todo Aula Adaptativa IA.

- [ ] **Step 1: Write the failing test**

Crear `src/__tests__/AulaStudentModal.test.jsx` verificando:
1. En modo creación permite elegir entre **Colegio** y **Universidad** y renderiza los campos específicos de cada área (Grado/Colegio vs Programa/Semestre/Facultad).
2. En modo edición muestra el área como solo lectura (no permite cambiar de Colegio a Universidad).
3. Al enviar en modo Colegio llama a `onSave` con `area: 'school'` y el payload limpio.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/AulaStudentModal.test.jsx`  
Expected: FAIL.

- [ ] **Step 3: Implement `AulaStudentModal`, `AulaStudentsDashboard` y actualizar Aula IA + Navegación**

- Crear `src/components/aula-ia/students/AulaStudentModal.jsx` (basado en `UniversityStudentModal.jsx`, con selector de área en Paso 1 y formularios adaptados para Colegio y Universidad, siguiendo `feel-better-ux` y `emil-kowalski-craft`).
- Crear `src/components/aula-ia/students/AulaStudentsDashboard.jsx` (basado en `UniversityDashboard.jsx`, con switch de área `Colegio` | `Universidad`, KPIs específicos por área, badge informativo de PIARs vinculados y `ConfirmModal` advirtiendo cuántos PIARs y paquetes se borrarán en cascada al eliminar un estudiante).
- Actualizar `OriginFilterSwitch.jsx` a selector estricto `Colegio` | `Universidad` (con contadores, siempre clickeable aunque tenga 0 para mostrar empty state con CTA de registro).
- Actualizar `StudioPiarCard.jsx` para soportar estudiantes de Colegio creados en Aula (editable) y Universitarios (editable), mostrando el resumen psicopedagógico IA cuando exista un PIAR vinculado o perfil DUA.
- Actualizar `AulaAdaptativaSuite.jsx` para mantener `activeArea` (`'school' | 'university'`) aislando `ia-university` (renombrado visualmente a **Estudiantes**), `ia-studio`, `ia-mirror` y `ia-analytics`.
- Actualizar etiquetas en `Sidebar.jsx`, `MobileBottomNav.jsx` y `AppPage.jsx` (`Panel Universitario` → `Estudiantes`).

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/AulaStudentModal.test.jsx` y `npm run lint`  
Expected: PASS y 0 errores/advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/components/aula-ia/ src/components/layout/Sidebar.jsx src/components/layout/MobileBottomNav.jsx src/pages/AppPage.jsx src/styles/04-aula-ia.css src/__tests__/AulaStudentModal.test.jsx
git commit -m "feat(aula-ia): separate school and university student management with AulaStudentModal"
```

---

### Task 6: Gestor PIAR — Dashboard Separado (`PIAR Colegio` | `PIAR Universitario`), `CreatePiarDrawer` e Historial

**Files:**
- Create: `src/components/layout/CreatePiarDrawer.jsx`
- Create: `src/components/layout/StudentPiarHistoryDrawer.jsx`
- Modify: `src/components/layout/Dashboard.jsx`
- Modify: `src/components/layout/Sidebar.jsx`
- Test: `src/__tests__/CreatePiarDrawer.test.jsx`

**Interfaces:**
- Consumes: `usePiar()` (`students`, `piars`, `createPiarForStudent`, `updatePiarStatus`, `deletePiar`, `getPiarsForStudent`), `AulaStudentModal` de Task 5.
- Produces:
  - `CreatePiarDrawer({ open, onClose, initialArea, onCreated })`
  - `StudentPiarHistoryDrawer({ open, onClose, student, piars, activePiarId, onSelectPiar })`

- [ ] **Step 1: Write the failing test**

Crear `src/__tests__/CreatePiarDrawer.test.jsx` verificando:
1. Filtrado de estudiantes registrados según el área elegida (**Colegio** vs **Universidad**).
2. Al seleccionar un estudiante sin PIAR previo, muestra el periodo precargado y crea el PIAR llamando `createPiarForStudent({ studentId, periodLabel, cloneFromPiarId: null, archivePrevious: false })`.
3. Al seleccionar un estudiante con al menos 1 PIAR previo, ofrece la opción **"Clonar desde el último PIAR"** y checkbox **"Marcar el PIAR anterior como Histórico"**.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/CreatePiarDrawer.test.jsx`  
Expected: FAIL.

- [ ] **Step 3: Implement `CreatePiarDrawer`, `StudentPiarHistoryDrawer` y actualizar `Dashboard.jsx` y `Sidebar.jsx`**

- Crear `src/components/layout/CreatePiarDrawer.jsx` (flujo en 3 pasos + botón rápido *"Registrar nuevo estudiante"* que abre `AulaStudentModal` preconfigurado en el área activa y auto-selecciona el estudiante recién creado).
- Crear `src/components/layout/StudentPiarHistoryDrawer.jsx` mostrando la línea de tiempo resumida de los PIAR del estudiante (periodo, estado, diligenciado, última edición) con botón directo para abrir cualquiera.
- Actualizar `src/components/layout/Dashboard.jsx`:
  - Pestañas superiores **`PIAR Colegio`** | **`PIAR Universitario`** con contadores.
  - KPIs (`Total PIAR`, `Diligenciados`, `Pendientes`) calculados para el ámbito activo.
  - Filtros de estado (`Todos`, `Vigentes`, `Historial`, `Diligenciados`, `Pendientes`) y buscador adaptado por ámbito.
  - Tarjetas mostrando badge de `period_label`, `Vigente`/`Histórico`, pill `Historial (N)` (si tiene >1 PIAR), acción `Archivar / Reactivar PIAR`, y `ConfirmModal` de borrado aclarando que el estudiante y Aula IA permanecen intactos.
  - Corregir el bug preexistente en el botón de estado vacío (`onClick={() => setShowCreateDrawer(true)}`).
- Actualizar `src/components/layout/Sidebar.jsx` para mostrar en la tarjeta del expediente activo el badge `PIAR Colegio` o `PIAR Universitario` junto al `period_label`.

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/CreatePiarDrawer.test.jsx` y `npm run lint`  
Expected: PASS y 0 errores/advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/components/layout/CreatePiarDrawer.jsx src/components/layout/StudentPiarHistoryDrawer.jsx src/components/layout/Dashboard.jsx src/components/layout/Sidebar.jsx src/__tests__/CreatePiarDrawer.test.jsx
git commit -m "feat(piar): add separated school/university PIAR dashboard, CreatePiarDrawer and history drawer"
```

---

### Task 7: Adaptación de Anexos 1, 2 y 3 para PIAR Universitario (protegiendo `PreviewTab.jsx`)

**Files:**
- Modify: `src/components/anexos/anexo1/Anexo1DatosPersonales.jsx`
- Modify: `src/components/anexos/anexo1/Anexo1Hogar.jsx`
- Modify: `src/components/anexos/anexo1/Anexo1Educativo.jsx`
- Modify: `src/components/anexos/anexo2/Anexo2Form.jsx`
- Modify: `src/components/anexos/anexo2/AjustesTable.jsx`
- Modify: `src/components/anexos/anexo2/PmiTable.jsx`
- Modify: `src/components/anexos/anexo3/Anexo3Form.jsx`
- Test: `src/__tests__/AnexosUniversityMode.test.jsx`

**Interfaces:**
- Consumes: `activeStudent` (el PIAR activo con `piar_type: 'school' | 'university'` y `status: 'active' | 'archived'`) desde `usePiar()`.
- Produces: Formularios adaptados a Educación Superior cuando `piar_type === 'university'`, preservando todas las claves JSONB que consume `PreviewTab.jsx` y permitiendo edición directa también en PIARs con `status === 'archived'`.

- [ ] **Step 1: Write the failing test**

Crear `src/__tests__/AnexosUniversityMode.test.jsx` verificando:
1. `Anexo2Form` en modo `piar_type === 'university'` muestra opciones de periodo universitarias (`1er Corte`, `2do Corte`, `3er Corte`, `Semestre Completo`) y etiquetas de Programa/Semestre.
2. `Anexo1Hogar` en modo `piar_type === 'university'` muestra la sección como opcional (*Red de apoyo / Contacto de emergencia*) y sigue siendo editable incluso cuando `status === 'archived'`.
3. `Anexo3Form` en modo `piar_type === 'university'` adapta los subtítulos a contexto universitario manteniendo las claves `compromisosAula` y `actividadesHogar`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/AnexosUniversityMode.test.jsx`  
Expected: FAIL.

- [ ] **Step 3: Adapt Anexos 1, 2 y 3**

- `Anexo1DatosPersonales.jsx`: cuando `isUniversityPiar`, default `CC`, etiqueta *Programa y Semestre* (escribiendo en `gradoAspirado` para compatibilidad con `PreviewTab.jsx`) y roles universitarios.
- `Anexo1Hogar.jsx`: cuando `isUniversityPiar`, cabecera colapsable opcional *"Red de apoyo / Contacto de emergencia (opcional para estudiante adulto)"*.
- `Anexo1Educativo.jsx`: cuando `isUniversityPiar`, etiquetas Universidad, Facultad, Programa, Semestre y Modalidad (mapeando `institucion.nombreIE` para `PreviewTab.jsx`).
- `Anexo2Form.jsx`, `AjustesTable.jsx`, `PmiTable.jsx`: cuando `isUniversityPiar`, cabecera universitaria, periodos por Corte/Semestre, botón libre de agregar cursos del programa (sin forzar catálogo escolar) y roles PMI universitarios.
- `Anexo3Form.jsx`: cuando `isUniversityPiar`, subtítulo y etiquetas adaptadas a *Estudiante, Docentes y Bienestar Universitario* y *Plan de trabajo autónomo y apoyos*.
- Verificar que ningún formulario deshabilite inputs cuando `status === 'archived'`.

- [ ] **Step 4: Run tests and lint**

Run: `npx vitest run src/__tests__/AnexosUniversityMode.test.jsx` y `npm run lint`  
Expected: PASS y 0 errores/advertencias.

- [ ] **Step 5: Commit**

```powershell
git add src/components/anexos/ src/__tests__/AnexosUniversityMode.test.jsx
git commit -m "feat(anexos): adapt Anexos 1-3 for university PIARs while preserving PreviewTab schema"
```

---

### Task 8: Verificación Integral, Build y Auditoría de Protección de `PreviewTab.jsx`

**Files:**
- Modify: (solo correcciones menores si el lint/build detecta algo; `PreviewTab.jsx` intacto)

**Interfaces:**
- Consumes: Todos los cambios de Tasks 1–7.
- Produces: Suite completa verde, 0 errores/advertencias en `oxlint`, build de producción limpio y verificación de integridad de `PreviewTab.jsx`.

- [ ] **Step 1: Run full unit test suite**

Run: `npm run test`  
Expected: 100% tests PASS.

- [ ] **Step 2: Run linter**

Run: `npm run lint`  
Expected: 0 warnings, 0 errors.

- [ ] **Step 3: Run production build**

Run: `npm run build`  
Expected: Exit code 0, bundle generado sin errores.

- [ ] **Step 4: Verify `PreviewTab.jsx` was never modified**

Run: `git diff -- src/components/PreviewTab.jsx`  
Expected: Salida completamente vacía.

- [ ] **Step 5: Final verification commit (if any cleanup needed)**

```powershell
git status
```
