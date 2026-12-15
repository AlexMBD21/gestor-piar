# Plan: Catálogo Docente de Cursos y Materias por Semestre/Grado

**Goal:** Mover la creación de cursos/materias y la gestión de unidades por cortes (U1–U4 + TCC y desbloqueo progresivo) a un apartado dedicado **`Cursos y Materias`** en el sidebar de Aula Educativa, asociando cada materia a su **semestre** (universidad) o **grado** (colegio) para filtrarla automáticamente al registrar estudiantes y dejar **`Estudio Docente IA`** limpio y enfocado en la generación adaptativa con IA.

## Global Constraints
- NO tocar `src/components/PreviewTab.jsx` ni clases de impresión oficial.
- `npm run lint` (`oxlint`) con 0 errores y 0 advertencias.
- `npm test` (`vitest run`) y `npm run build` pasando al 100%.
- Compatibilidad retroactiva total: si un estudiante antiguo tiene materias sin `courseId`, la generación IA hace fallback al almacén previo por `(studentId, courseLabel)` o coincidencia por nombre + semestre.

## Tasks
- **Task A:** `src/lib/teacherCourseUtils.js` + `src/context/AulaIaContext.jsx` + `src/__tests__/teacherCourseUtils.test.js`
- **Task B:** `src/components/aula-ia/courses/TeacherCoursesManager.jsx` + `Sidebar.jsx` + `MobileBottomNav.jsx` + `AppPage.jsx` + `AulaAdaptativaSuite.jsx` + `src/__tests__/TeacherCoursesManager.test.jsx`
- **Task C:** Asociación de cursos filtrados por semestre/grado en `AulaStudentModal.jsx` y `UniversityStudentModal.jsx` + tests en `AulaStudentModal.test.jsx`
- **Task D:** Franja compacta vinculada en `StudioPiarCard.jsx` + resolución de materiales por curso en `AulaAdaptativaSuite.jsx` + CSS en `04-aula-ia.css` + verificación integral
