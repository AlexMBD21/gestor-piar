-- ============================================================================
-- Migración: Catálogo de Cursos y Materias del Docente (teacher_courses)
-- Fecha: 2026-12-16
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.teacher_courses (
  id TEXT PRIMARY KEY,
  teacher_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  area TEXT NOT NULL DEFAULT 'university',
  nombre TEXT NOT NULL,
  semestre TEXT NOT NULL DEFAULT '',
  grado TEXT NOT NULL DEFAULT '',
  facultad TEXT NOT NULL DEFAULT '',
  programa_academico TEXT NOT NULL DEFAULT '',
  objetivos TEXT NOT NULL DEFAULT '',
  materials_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teacher_courses_teacher_area
  ON public.teacher_courses (teacher_id, area);

ALTER TABLE public.teacher_courses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Docentes ven sus propios cursos" ON public.teacher_courses;
CREATE POLICY "Docentes ven sus propios cursos"
  ON public.teacher_courses
  FOR SELECT
  USING (auth.uid() = teacher_id);

DROP POLICY IF EXISTS "Docentes crean sus propios cursos" ON public.teacher_courses;
CREATE POLICY "Docentes crean sus propios cursos"
  ON public.teacher_courses
  FOR INSERT
  WITH CHECK (auth.uid() = teacher_id);

DROP POLICY IF EXISTS "Docentes actualizan sus propios cursos" ON public.teacher_courses;
CREATE POLICY "Docentes actualizan sus propios cursos"
  ON public.teacher_courses
  FOR UPDATE
  USING (auth.uid() = teacher_id)
  WITH CHECK (auth.uid() = teacher_id);

DROP POLICY IF EXISTS "Docentes eliminan sus propios cursos" ON public.teacher_courses;
CREATE POLICY "Docentes eliminan sus propios cursos"
  ON public.teacher_courses
  FOR DELETE
  USING (auth.uid() = teacher_id);
