import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/20261207_students_piar_history.sql'
);

describe('20261207_students_piar_history.sql contract', () => {
  it('exists at supabase/migrations/20261207_students_piar_history.sql', () => {
    expect(fs.existsSync(MIGRATION_PATH)).toBe(true);
  });

  it('defines public.students with area check, indexes, and RLS without public.is_superadmin()', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS\s+public\.students\b/i);
    expect(sql).toMatch(/area\s+TEXT\s+NOT NULL\s+CHECK\s*\(\s*area\s+IN\s*\(\s*'school'\s*,\s*'university'\s*\)\s*\)/i);
    expect(sql).toMatch(/idx_students_owner_area/i);
    expect(sql).toMatch(/idx_students_document/i);
    expect(sql).toMatch(/ENABLE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/FOR DELETE/i);
    expect(sql).not.toMatch(/public\.is_superadmin\s*\(/i);
  });

  it('alters public.piars for 1-to-N student history and migrates student_access_credentials to student_id', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toMatch(/ALTER TABLE\s+public\.piars\b/i);
    expect(sql).toMatch(/\bstudent_id\b/i);
    expect(sql).toMatch(/\bpiar_type\b/i);
    expect(sql).toMatch(/\bperiod_label\b/i);
    expect(sql).toMatch(/\bstatus\b/i);
    expect(sql).toMatch(/idx_piars_student_id/i);
    expect(sql).toMatch(/idx_piars_type_status/i);

    expect(sql).toMatch(/ALTER TABLE\s+public\.student_access_credentials\b/i);
    expect(sql).toMatch(/REFERENCES\s+public\.students\s*\(\s*id\s*\)\s+ON DELETE CASCADE/i);
    expect(sql).toMatch(/student_doc/i);
    expect(sql).toMatch(/DROP COLUMN IF EXISTS\s+piar_id/i);
  });

  it('defines merge_student_data, merge_piar_data, student_login_by_doc, save_student_activity and reloads schema', () => {
    const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');

    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.merge_student_data\s*\(/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.merge_piar_data\s*\(/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.student_login_by_doc\s*\(\s*p_doc\s+text\s*,\s*p_pin\s+text\s*\)/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.save_student_activity\s*\(\s*p_doc\s+text\s*,\s*p_pin\s+text\s*,\s*p_package_id\s+text\s*,\s*p_activity\s+jsonb\s*\)/i);

    expect(sql).toMatch(/student_area/i);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION\s+public\.student_login_by_doc\s*\(\s*text\s*,\s*text\s*\)\s+TO\s+anon\s*,\s*authenticated/i);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION\s+public\.save_student_activity\s*\(\s*text\s*,\s*text\s*,\s*text\s*,\s*jsonb\s*\)\s+TO\s+anon\s*,\s*authenticated/i);
    expect(sql).toMatch(/item->'trimestres'/i);
    expect(sql).toMatch(/pg_publication_tables/i);
    expect(sql).toMatch(/ALTER PUBLICATION\s+supabase_realtime\s+ADD TABLE\s+public\.students/i);
    expect(sql).toMatch(/NOTIFY\s+pgrst\s*,\s*'reload schema'\s*;/i);
  });
});
