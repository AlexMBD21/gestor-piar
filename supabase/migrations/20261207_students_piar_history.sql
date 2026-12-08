-- Migración: Separación de Estudiantes (Colegio / Universidad) e Historial 1→N de PIARs
-- Idempotente y segura para re-ejecución. Preserva students.id = piars.id en registros migrados.

-- ============================================================================
-- 1. NUEVA TABLA public.students + ÍNDICES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.students (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  area            TEXT NOT NULL CHECK (area IN ('school', 'university')),
  full_name       TEXT NOT NULL,
  document_number TEXT,
  academic_label  TEXT,
  profile_data    JSONB NOT NULL DEFAULT '{}'::jsonb,
  aula_data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_owner_area
  ON public.students (owner_id, area);

CREATE INDEX IF NOT EXISTS idx_students_document
  ON public.students (document_number)
  WHERE document_number IS NOT NULL AND trim(document_number) <> '';

-- ============================================================================
-- 2. ROW LEVEL SECURITY (RLS) EN public.students
-- (Políticas basadas directamente en public.profiles.role)
-- ============================================================================

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Docentes y superadmin leen estudiantes" ON public.students;
CREATE POLICY "Docentes y superadmin leen estudiantes"
  ON public.students
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  );

DROP POLICY IF EXISTS "Docentes y superadmin crean estudiantes" ON public.students;
CREATE POLICY "Docentes y superadmin crean estudiantes"
  ON public.students
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  );

DROP POLICY IF EXISTS "Docentes y superadmin actualizan estudiantes" ON public.students;
CREATE POLICY "Docentes y superadmin actualizan estudiantes"
  ON public.students
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  );

DROP POLICY IF EXISTS "Propietario o superadmin eliminan estudiantes" ON public.students;
CREATE POLICY "Propietario o superadmin eliminan estudiantes"
  ON public.students
  FOR DELETE
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role = 'superadmin'
    )
  );

-- ============================================================================
-- 3. ACTUALIZACIÓN DE public.piars PARA HISTORIAL 1→N
-- ============================================================================

ALTER TABLE public.piars
  ADD COLUMN IF NOT EXISTS student_id   UUID REFERENCES public.students(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS piar_type    TEXT NOT NULL DEFAULT 'school' CHECK (piar_type IN ('school', 'university')),
  ADD COLUMN IF NOT EXISTS period_label TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived'));

CREATE INDEX IF NOT EXISTS idx_piars_student_id
  ON public.piars (student_id);

CREATE INDEX IF NOT EXISTS idx_piars_type_status
  ON public.piars (piar_type, status);

-- ============================================================================
-- 4. MIGRACIÓN DE DATOS EXISTENTES (COLEGIO Y UNIVERSIDAD, CERO PÉRDIDA)
-- ============================================================================

-- 4.1. Migrar filas universitarias actuales desde public.piars hacia public.students
-- Se conserva el mismo UUID (students.id = piars.id) para preservar student_access_credentials y caché local.
INSERT INTO public.students (
  id,
  owner_id,
  area,
  full_name,
  document_number,
  academic_label,
  profile_data,
  aula_data,
  created_at,
  updated_at
)
SELECT
  p.id,
  p.owner_id,
  'university',
  COALESCE(
    NULLIF(trim(p.nombre), ''),
    NULLIF(trim(CONCAT_WS(' ', p.data->'universityProfile'->>'nombres', p.data->'universityProfile'->>'apellidos')), ''),
    'Estudiante Universitario'
  ),
  NULLIF(regexp_replace(COALESCE(p.data->'universityProfile'->>'numeroIdentificacion', ''), '\s+', '', 'g'), ''),
  NULLIF(trim(COALESCE(p.grado, p.data->>'grado', '')), ''),
  CASE
    WHEN jsonb_typeof(p.data->'universityProfile') = 'object' THEN p.data->'universityProfile'
    ELSE '{}'::jsonb
  END,
  jsonb_build_object(
    'aula_ia_packages',
    CASE
      WHEN jsonb_typeof(p.data->'aula_ia_packages') = 'array' THEN p.data->'aula_ia_packages'
      ELSE '[]'::jsonb
    END,
    'aula_ia_activity',
    CASE
      WHEN jsonb_typeof(p.data->'aula_ia_activity') = 'object' THEN p.data->'aula_ia_activity'
      ELSE '{}'::jsonb
    END,
    'aula_ia_piar_analysis',
    COALESCE(p.data->'aula_ia_piar_analysis', 'null'::jsonb)
  ),
  COALESCE(p.created_at, NOW()),
  COALESCE(p.updated_at, NOW())
FROM public.piars p
WHERE COALESCE(p.data->>'studentOrigin', '') = 'university'
ON CONFLICT (id) DO NOTHING;

-- 4.2. Migrar filas de colegio actuales (excluyendo blanco-temp y registros ya vinculados)
INSERT INTO public.students (
  id,
  owner_id,
  area,
  full_name,
  document_number,
  academic_label,
  profile_data,
  aula_data,
  created_at,
  updated_at
)
SELECT
  p.id,
  p.owner_id,
  'school',
  COALESCE(
    NULLIF(trim(p.nombre), ''),
    NULLIF(trim(CONCAT_WS(' ', p.data->'anexo1'->'estudiante'->>'nombres', p.data->'anexo1'->'estudiante'->>'apellidos')), ''),
    'Estudiante'
  ),
  NULLIF(regexp_replace(COALESCE(p.data->'anexo1'->'estudiante'->>'numeroIdentificacion', ''), '\s+', '', 'g'), ''),
  NULLIF(
    trim(
      COALESCE(
        NULLIF(trim(p.grado), ''),
        p.data->'anexo1'->'estudiante'->>'gradoAspirado',
        p.data->'anexo2'->'general'->>'grado',
        ''
      )
    ),
    ''
  ),
  jsonb_build_object(
    'nombres', COALESCE(p.data->'anexo1'->'estudiante'->>'nombres', ''),
    'apellidos', COALESCE(p.data->'anexo1'->'estudiante'->>'apellidos', ''),
    'numeroIdentificacion', regexp_replace(COALESCE(p.data->'anexo1'->'estudiante'->>'numeroIdentificacion', ''), '\s+', '', 'g'),
    'edad', COALESCE(p.data->'anexo1'->'estudiante'->>'edad', ''),
    'institucion', COALESCE(NULLIF(trim(p.data->'anexo1'->'institucion'->>'nombreIE'), ''), p.data->'anexo2'->'general'->>'institucion', ''),
    'grado', COALESCE(NULLIF(trim(p.grado), ''), p.data->'anexo1'->'estudiante'->>'gradoAspirado', p.data->'anexo2'->'general'->>'grado', ''),
    'jornada', COALESCE(p.data->'anexo2'->'general'->>'jornada', ''),
    'materias', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', COALESCE(NULLIF(item->>'id', ''), 'mat-' || idx::text),
            'area', COALESCE(item->>'area', ''),
            'asignatura', COALESCE(NULLIF(trim(item->>'asignatura'), ''), NULLIF(trim(item->>'area'), ''), ''),
            'objetivos', COALESCE(
              NULLIF(trim(item->>'objetivos'), ''),
              (
                SELECT string_agg(NULLIF(trim(tr->>'objetivos'), ''), ' | ')
                FROM jsonb_array_elements(
                  CASE
                    WHEN jsonb_typeof(item->'trimestres') = 'array' THEN item->'trimestres'
                    ELSE '[]'::jsonb
                  END
                ) AS tr
              ),
              ''
            ),
            'barreras', COALESCE(
              NULLIF(trim(COALESCE(NULLIF(trim(item->>'barreras'), ''), item->>'bareras')), ''),
              (
                SELECT string_agg(NULLIF(trim(COALESCE(NULLIF(trim(tr->>'barreras'), ''), tr->>'bareras')), ''), ' | ')
                FROM jsonb_array_elements(
                  CASE
                    WHEN jsonb_typeof(item->'trimestres') = 'array' THEN item->'trimestres'
                    ELSE '[]'::jsonb
                  END
                ) AS tr
              ),
              ''
            ),
            'ajustes', COALESCE(
              NULLIF(trim(item->>'ajustes'), ''),
              (
                SELECT string_agg(NULLIF(trim(tr->>'ajustes'), ''), ' | ')
                FROM jsonb_array_elements(
                  CASE
                    WHEN jsonb_typeof(item->'trimestres') = 'array' THEN item->'trimestres'
                    ELSE '[]'::jsonb
                  END
                ) AS tr
              ),
              ''
            ),
            'evaluacion', COALESCE(
              NULLIF(trim(item->>'evaluacion'), ''),
              (
                SELECT string_agg(NULLIF(trim(tr->>'evaluacion'), ''), ' | ')
                FROM jsonb_array_elements(
                  CASE
                    WHEN jsonb_typeof(item->'trimestres') = 'array' THEN item->'trimestres'
                    ELSE '[]'::jsonb
                  END
                ) AS tr
              ),
              ''
            )
          )
        )
        FROM jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(p.data->'anexo2'->'ajustesRazonables') = 'array'
              THEN p.data->'anexo2'->'ajustesRazonables'
            ELSE '[]'::jsonb
          END
        ) WITH ORDINALITY AS t(item, idx)
        WHERE COALESCE(NULLIF(trim(item->>'asignatura'), ''), NULLIF(trim(item->>'area'), ''), '') <> ''
      ),
      '[]'::jsonb
    )
  ),
  jsonb_build_object(
    'aula_ia_packages',
    CASE
      WHEN jsonb_typeof(p.data->'aula_ia_packages') = 'array' THEN p.data->'aula_ia_packages'
      ELSE '[]'::jsonb
    END,
    'aula_ia_activity',
    CASE
      WHEN jsonb_typeof(p.data->'aula_ia_activity') = 'object' THEN p.data->'aula_ia_activity'
      ELSE '{}'::jsonb
    END,
    'aula_ia_piar_analysis',
    COALESCE(p.data->'aula_ia_piar_analysis', 'null'::jsonb)
  ),
  COALESCE(p.created_at, NOW()),
  COALESCE(p.updated_at, NOW())
FROM public.piars p
WHERE COALESCE(p.data->>'studentOrigin', '') <> 'university'
  AND COALESCE(p.data->>'id', '') <> 'blanco-temp'
  AND p.student_id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Vincular cada PIAR escolar migrado a su fila en public.students
UPDATE public.piars p
SET
  student_id = p.id,
  piar_type = 'school',
  period_label = CASE
    WHEN NULLIF(trim(p.period_label), '') IS NOT NULL THEN p.period_label
    ELSE CONCAT(
      EXTRACT(YEAR FROM COALESCE(p.created_at, NOW()))::INT::TEXT,
      COALESCE(' · ' || NULLIF(trim(p.grado), ''), '')
    )
  END,
  status = COALESCE(NULLIF(p.status, ''), 'active')
WHERE COALESCE(p.data->>'studentOrigin', '') <> 'university'
  AND COALESCE(p.data->>'id', '') <> 'blanco-temp'
  AND p.student_id IS NULL
  AND EXISTS (
    SELECT 1 FROM public.students s WHERE s.id = p.id
  );

-- ============================================================================
-- 5. MIGRACIÓN DE public.student_access_credentials HACIA student_id
-- (Se ejecuta ANTES de borrar los pseudo-PIAR universitarios para evitar CASCADE)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.student_access_credentials (
  student_id    UUID PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  student_doc   TEXT NOT NULL UNIQUE,
  access_pin    TEXT NOT NULL CHECK (char_length(trim(access_pin)) BETWEEN 4 AND 6),
  is_active     BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  updated_by    UUID REFERENCES auth.users(id),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_access_doc
  ON public.student_access_credentials (student_doc);

ALTER TABLE public.student_access_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Docentes y superadmin gestionan credenciales estudiantiles"
  ON public.student_access_credentials;

CREATE POLICY "Docentes y superadmin gestionan credenciales estudiantiles"
  ON public.student_access_credentials
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles pr
      WHERE pr.id = auth.uid()
        AND pr.role IN ('teacher', 'superadmin')
    )
  );

DO $$
DECLARE
  v_constraint RECORD;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'student_access_credentials'
      AND column_name = 'piar_id'
  ) THEN
    ALTER TABLE public.student_access_credentials
      ADD COLUMN IF NOT EXISTS student_id UUID;

    UPDATE public.student_access_credentials sac
    SET student_id = sac.piar_id
    WHERE sac.student_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.students s WHERE s.id = sac.piar_id
      );

    DELETE FROM public.student_access_credentials
    WHERE student_id IS NULL;

    -- Eliminar FKs y PK antigua sobre piar_id
    FOR v_constraint IN
      SELECT tc.constraint_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'student_access_credentials'
        AND tc.constraint_type IN ('FOREIGN KEY', 'PRIMARY KEY')
        AND kcu.column_name = 'piar_id'
    LOOP
      EXECUTE format(
        'ALTER TABLE public.student_access_credentials DROP CONSTRAINT IF EXISTS %I',
        v_constraint.constraint_name
      );
    END LOOP;

    ALTER TABLE public.student_access_credentials
      ALTER COLUMN student_id SET NOT NULL;

    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.table_constraints
      WHERE table_schema = 'public'
        AND table_name = 'student_access_credentials'
        AND constraint_type = 'PRIMARY KEY'
    ) THEN
      ALTER TABLE public.student_access_credentials
        ADD PRIMARY KEY (student_id);
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
       AND tc.table_schema = kcu.table_schema
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'student_access_credentials'
        AND tc.constraint_type = 'FOREIGN KEY'
        AND kcu.column_name = 'student_id'
    ) THEN
      ALTER TABLE public.student_access_credentials
        ADD CONSTRAINT student_access_credentials_student_id_fkey
        FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE CASCADE;
    END IF;

    ALTER TABLE public.student_access_credentials
      DROP COLUMN IF EXISTS piar_id;
  END IF;
END
$$;

-- Ahora sí, eliminar filas pseudo-PIAR universitarias ya migradas de public.piars
DELETE FROM public.piars p
WHERE COALESCE(p.data->>'studentOrigin', '') = 'university'
  AND EXISTS (
    SELECT 1
    FROM public.students s
    WHERE s.id = p.id
      AND s.area = 'university'
  );

-- ============================================================================
-- 6. RPCs ACTUALIZADOS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.merge_student_data(
  p_student_id UUID,
  p_profile_data JSONB DEFAULT NULL,
  p_aula_data JSONB DEFAULT NULL,
  p_full_name TEXT DEFAULT NULL,
  p_academic_label TEXT DEFAULT NULL,
  p_document_number TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  UPDATE public.students
  SET
    profile_data = CASE
      WHEN p_profile_data IS NULL THEN profile_data
      ELSE COALESCE(profile_data, '{}'::jsonb) || p_profile_data
    END,
    aula_data = CASE
      WHEN p_aula_data IS NULL THEN aula_data
      ELSE COALESCE(aula_data, '{}'::jsonb) || p_aula_data
    END,
    full_name = COALESCE(p_full_name, full_name),
    academic_label = COALESCE(p_academic_label, academic_label),
    document_number = COALESCE(p_document_number, document_number),
    updated_at = NOW()
  WHERE id = p_student_id;
END;
$$;

-- Eliminar firma antigua (4 args) para evitar ambigüedad de sobrecarga en PostgREST
DROP FUNCTION IF EXISTS public.merge_piar_data(UUID, JSONB, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.merge_piar_data(
  p_piar_id UUID,
  p_data JSONB,
  p_nombre TEXT DEFAULT NULL,
  p_grado TEXT DEFAULT NULL,
  p_period_label TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  UPDATE public.piars
  SET
    data = COALESCE(data, '{}'::jsonb) || COALESCE(p_data, '{}'::jsonb),
    nombre = COALESCE(p_nombre, nombre),
    grado = COALESCE(p_grado, grado),
    period_label = COALESCE(p_period_label, period_label),
    status = COALESCE(p_status, status),
    diligenciado = true,
    updated_at = NOW()
  WHERE id = p_piar_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.student_login_by_doc(p_doc text, p_pin text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc text := trim(coalesce(p_doc, ''));
  v_pin text := trim(coalesce(p_pin, ''));
  v_cred public.student_access_credentials%rowtype;
  v_student public.students%rowtype;
  v_published jsonb := '[]'::jsonb;
  v_activity jsonb := '{}'::jsonb;
BEGIN
  IF v_doc = '' OR v_pin = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'MISSING_FIELDS',
      'message', 'Ingresa tu número de documento y tu PIN de acceso.'
    );
  END IF;

  SELECT *
    INTO v_cred
    FROM public.student_access_credentials
   WHERE student_doc = v_doc
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'message', 'No encontramos una cuenta asignada a ese número de documento. Pídele a tu profesor que active tu acceso.'
    );
  END IF;

  IF NOT v_cred.is_active THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'DISABLED',
      'message', 'Tu acceso al Aula Adaptativa está desactivado temporalmente. Consulta con tu profesor.'
    );
  END IF;

  IF v_cred.access_pin <> v_pin THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_PIN',
      'message', 'El PIN ingresado no es correcto. Verifica los dígitos con tu profesor.'
    );
  END IF;

  SELECT *
    INTO v_student
    FROM public.students
   WHERE id = v_cred.student_id
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'code', 'PIAR_NOT_FOUND',
      'message', 'No se encontró el expediente del estudiante asociado a esta cuenta.'
    );
  END IF;

  UPDATE public.student_access_credentials
     SET last_login_at = NOW()
   WHERE student_id = v_cred.student_id;

  SELECT COALESCE(jsonb_agg(pkg), '[]'::jsonb)
    INTO v_published
    FROM jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(v_student.aula_data->'aula_ia_packages') = 'array'
          THEN v_student.aula_data->'aula_ia_packages'
        ELSE '[]'::jsonb
      END
    ) AS pkg
   WHERE COALESCE(pkg->>'status', '') = 'published';

  v_activity := CASE
    WHEN jsonb_typeof(v_student.aula_data->'aula_ia_activity') = 'object'
      THEN v_student.aula_data->'aula_ia_activity'
    ELSE '{}'::jsonb
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'student_id', v_student.id,
    'piar_id', v_student.id,
    'student_area', v_student.area,
    'student_doc', v_cred.student_doc,
    'student_name', COALESCE(NULLIF(v_student.full_name, ''), 'Estudiante'),
    'student_grade', COALESCE(
      NULLIF(v_student.academic_label, ''),
      CASE WHEN v_student.area = 'university' THEN 'Educación Superior' ELSE 'Secundaria' END
    ),
    'published_packages', v_published,
    'activity_map', v_activity
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.save_student_activity(
  p_doc text,
  p_pin text,
  p_package_id text,
  p_activity jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc text := trim(coalesce(p_doc, ''));
  v_pin text := trim(coalesce(p_pin, ''));
  v_cred public.student_access_credentials%rowtype;
BEGIN
  IF v_doc = '' OR v_pin = '' OR trim(coalesce(p_package_id, '')) = '' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  END IF;

  SELECT *
    INTO v_cred
    FROM public.student_access_credentials
   WHERE student_doc = v_doc
     and access_pin = v_pin
     and is_active = true
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED');
  END IF;

  UPDATE public.students
     SET aula_data = jsonb_set(
           jsonb_set(
             CASE
               WHEN jsonb_typeof(aula_data) = 'object' THEN aula_data
               ELSE '{}'::jsonb
             END,
             '{aula_ia_activity}',
             CASE
               WHEN jsonb_typeof(aula_data->'aula_ia_activity') = 'object'
                 THEN aula_data->'aula_ia_activity'
               ELSE '{}'::jsonb
             END,
             true
           ),
           ARRAY['aula_ia_activity', p_package_id],
           COALESCE(p_activity, '{}'::jsonb),
           true
         ),
         updated_at = NOW()
   WHERE id = v_cred.student_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_student_data(UUID, JSONB, JSONB, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_piar_data(UUID, JSONB, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.student_login_by_doc(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_student_activity(text, text, text, jsonb) TO anon, authenticated;

-- ============================================================================
-- 7. PUBLICACIÓN REALTIME PARA public.students
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_publication
    WHERE pubname = 'supabase_realtime'
  ) AND NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'students'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
  END IF;
END
$$;

-- Refrescar la caché de la API de PostgREST
NOTIFY pgrst, 'reload schema';
