// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { createElement } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { supabase } from '../lib/supabaseClient';
import localforage from 'localforage';
import {
  LOCAL_CREDS_KEY,
  getStudentAccessChannelName,
  getStudentCredential,
  saveStudentCredential,
  authenticateStudent,
  purgeStudentAccessOnDelete
} from '../lib/studentAccessService';
import StudentAccessModal from '../components/aula-ia/shared/StudentAccessModal';

const { channelMock, localforageStore } = vi.hoisted(() => {
  const sendMock = vi.fn().mockResolvedValue('ok');
  const chMock = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn((cb) => {
      if (typeof cb === 'function') cb('SUBSCRIBED');
      return chMock;
    }),
    send: sendMock
  };
  return {
    channelMock: chMock,
    localforageStore: new Map()
  };
});

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'teacher-1' } } })
    },
    from: vi.fn(),
    rpc: vi.fn(),
    channel: vi.fn(() => channelMock),
    removeChannel: vi.fn()
  }
}));

vi.mock('localforage', () => ({
  default: {
    getItem: vi.fn(async (key) => localforageStore.get(key) ?? null),
    setItem: vi.fn(async (key, val) => {
      localforageStore.set(key, val);
      return val;
    })
  }
}));

describe('Task 3: studentAccessService (student_id, 23505 conflict, auth, purge) & StudentAccessModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    localforageStore.clear();
  });

  it('saveStudentCredential upserts with student_id and onConflict: "student_id" and broadcasts on student-access:<id>', async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    supabase.from.mockReturnValue({ upsert: upsertMock });

    const res = await saveStudentCredential({
      studentId: 'stu-uuid-100',
      studentDoc: ' 1065 890 123 ',
      accessPin: '4829',
      isActive: true,
      updatedBy: 'teacher-custom'
    });

    expect(res.ok).toBe(true);
    expect(res.syncedCloud).toBe(true);
    expect(res.credential.studentId).toBe('stu-uuid-100');
    expect(res.credential.piarId).toBe('stu-uuid-100');

    expect(supabase.from).toHaveBeenCalledWith('student_access_credentials');
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        student_id: 'stu-uuid-100',
        student_doc: '1065890123',
        access_pin: '4829',
        is_active: true,
        updated_by: 'teacher-custom'
      }),
      { onConflict: 'student_id' }
    );
    expect(supabase.channel).toHaveBeenCalledWith(getStudentAccessChannelName('stu-uuid-100'));
    expect(supabase.channel).toHaveBeenCalledWith('student-access:stu-uuid-100');
  });

  it('saveStudentCredential accepts legacy piarId alias and maps to student_id', async () => {
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    supabase.from.mockReturnValue({ upsert: upsertMock });

    const res = await saveStudentCredential({
      piarId: 'stu-legacy-alias',
      studentDoc: '10203040',
      accessPin: '1234',
      isActive: true
    });

    expect(res.ok).toBe(true);
    expect(upsertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        student_id: 'stu-legacy-alias',
        updated_by: 'teacher-1'
      }),
      { onConflict: 'student_id' }
    );
  });

  it('returns DUPLICATE_DOC with clear Spanish error on Postgres 23505 duplicate document conflict', async () => {
    const upsertMock = vi.fn().mockResolvedValue({
      error: {
        code: '23505',
        message: 'duplicate key value violates unique constraint "student_access_credentials_student_doc_key"'
      }
    });
    supabase.from.mockReturnValue({ upsert: upsertMock });

    const res = await saveStudentCredential({
      studentId: 'stu-uni-2',
      studentDoc: '1065890123',
      accessPin: '5678',
      isActive: true
    });

    expect(res).toEqual({
      ok: false,
      code: 'DUPLICATE_DOC',
      error:
        'Este número de documento ya tiene acceso activo en otro estudiante (posiblemente en otra área). Desactiva o cambia el documento anterior antes de asignarlo aquí.'
    });
    expect(window.localStorage.getItem(LOCAL_CREDS_KEY)).toBeNull();
    expect(supabase.channel).not.toHaveBeenCalled();
  });

  it('getStudentCredential queries Supabase by student_id and returns studentId + piarId', async () => {
    const maybeSingleMock = vi.fn().mockResolvedValue({
      data: {
        student_id: 'stu-uuid-200',
        student_doc: '99887766',
        access_pin: '4321',
        is_active: true,
        last_login_at: '2026-12-01T10:00:00Z',
        updated_at: '2026-12-01T09:00:00Z'
      },
      error: null
    });
    const eqMock = vi.fn().mockReturnValue({ maybeSingle: maybeSingleMock });
    const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
    supabase.from.mockReturnValue({ select: selectMock });

    const cred = await getStudentCredential('stu-uuid-200');

    expect(supabase.from).toHaveBeenCalledWith('student_access_credentials');
    expect(eqMock).toHaveBeenCalledWith('student_id', 'stu-uuid-200');
    expect(cred).toMatchObject({
      studentId: 'stu-uuid-200',
      piarId: 'stu-uuid-200',
      studentDoc: '99887766',
      accessPin: '4321',
      isActive: true,
      syncedCloud: true
    });
  });

  it('authenticateStudent returns student_id and backwards-compatible piar_id + student_area', async () => {
    supabase.rpc.mockResolvedValue({
      data: {
        ok: true,
        student_id: 'stu-uni-99',
        piar_id: 'stu-uni-99',
        student_area: 'university',
        student_doc: '1002345678',
        student_name: 'Carlos Ruiz',
        student_grade: '6° Semestre · Psicología',
        published_packages: [{ id: 'pkg-1', status: 'published' }],
        activity_map: { 'pkg-1': { completed: true } }
      },
      error: null
    });

    const resTuple = await authenticateStudent('1002345678', '9182');
    expect(supabase.rpc).toHaveBeenCalledWith('student_login_by_doc', {
      p_doc: '1002345678',
      p_pin: '9182'
    });
    expect(resTuple.error).toBeNull();
    expect(resTuple.data).toMatchObject({
      role: 'student',
      student_id: 'stu-uni-99',
      piar_id: 'stu-uni-99',
      student_area: 'university',
      studentId: 'stu-uni-99',
      piarId: 'stu-uni-99',
      studentArea: 'university',
      studentName: 'Carlos Ruiz',
      studentGrade: '6° Semestre · Psicología',
      studentDoc: '1002345678',
      source: 'supabase'
    });

    const resObj = await authenticateStudent({
      documentNumber: '1002345678',
      accessPin: '9182'
    });
    expect(resObj.error).toBeNull();
    expect(resObj.data.student_id).toBe('stu-uni-99');
    expect(resObj.data.piar_id).toBe('stu-uni-99');
    expect(resObj.data.student_area).toBe('university');
  });

  it('purgeStudentAccessOnDelete cleans local credentials, localforage data, and broadcasts revocation on student-access:<studentId>', async () => {
    window.localStorage.setItem(
      LOCAL_CREDS_KEY,
      JSON.stringify({
        'stu-del-1': { studentId: 'stu-del-1', studentDoc: '11223344', accessPin: '1111' },
        'stu-keep-2': { studentId: 'stu-keep-2', studentDoc: '55667788', accessPin: '2222' }
      })
    );
    await localforage.setItem('piar_aula_ia_packages_v3', {
      'stu-del-1': [{ id: 'pkg-del-1' }],
      'stu-keep-2': [{ id: 'pkg-keep-2' }]
    });
    await localforage.setItem('piar_aula_ia_activity_v3', {
      'pkg-del-1': { score: 10 },
      'pkg-keep-2': { score: 20 }
    });

    await purgeStudentAccessOnDelete('stu-del-1');

    const nextCreds = JSON.parse(window.localStorage.getItem(LOCAL_CREDS_KEY));
    expect(nextCreds['stu-del-1']).toBeUndefined();
    expect(nextCreds['stu-keep-2']).toBeDefined();

    const nextPackages = await localforage.getItem('piar_aula_ia_packages_v3');
    expect(nextPackages['stu-del-1']).toBeUndefined();
    expect(nextPackages['stu-keep-2']).toHaveLength(1);

    const nextActivity = await localforage.getItem('piar_aula_ia_activity_v3');
    expect(nextActivity['pkg-del-1']).toBeUndefined();
    expect(nextActivity['pkg-keep-2']).toEqual({ score: 20 });

    expect(supabase.channel).toHaveBeenCalledWith('student-access:stu-del-1');
    expect(channelMock.send).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'access_updated',
        payload: expect.objectContaining({ isActive: false, deleted: true })
      })
    );
  });

  it('StudentAccessModal accepts public.students shape, saves by student.id, and surfaces DUPLICATE_DOC error', async () => {
    const eqMock = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
    });
    const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
    const upsertMock = vi.fn().mockResolvedValue({
      error: { code: '23505', message: 'duplicate key value violates unique constraint' }
    });
    supabase.from.mockReturnValue({ select: selectMock, upsert: upsertMock });

    const student = {
      id: 'stu-new-shape-1',
      area: 'university',
      full_name: 'Laura Sofía Méndez',
      document_number: '1065890123',
      academic_label: '4° Semestre · Ingeniería de Sistemas',
      profile_data: {
        nombres: 'Laura Sofía',
        apellidos: 'Méndez',
        numeroIdentificacion: '1065890123',
        semestre: '4° Semestre',
        programaAcademico: 'Ingeniería de Sistemas'
      }
    };

    render(
      createElement(StudentAccessModal, {
        isOpen: true,
        onClose: vi.fn(),
        student,
        onSaved: vi.fn()
      })
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Documento del estudiante/i)).toBeInTheDocument();
    });

    expect(eqMock).toHaveBeenCalledWith('student_id', 'stu-new-shape-1');
    expect(screen.getByLabelText(/Documento del estudiante/i)).toHaveValue('1065890123');
    expect(screen.getByText('Laura Sofía Méndez')).toBeInTheDocument();

    const submitBtn = screen.getByRole('button', { name: /Activar|Guardar/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Este número de documento ya tiene acceso activo en otro estudiante (posiblemente en otra área). Desactiva o cambia el documento anterior antes de asignarlo aquí.'
      );
    });
  });

  it('StudentAccessModal preserves backwards compatibility with legacy studentPiar prop', async () => {
    const eqMock = vi.fn().mockReturnValue({
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
    });
    const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    supabase.from.mockReturnValue({ select: selectMock, upsert: upsertMock });

    const legacyPiar = {
      id: 'legacy-piar-1',
      nombre: 'Mateo Díaz',
      grado: '10°',
      data: {
        anexo1: {
          estudiante: { numeroIdentificacion: '1099112233' }
        }
      }
    };

    const onSaved = vi.fn();
    render(
      createElement(StudentAccessModal, {
        isOpen: true,
        onClose: vi.fn(),
        studentPiar: legacyPiar,
        onSaved
      })
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Documento del estudiante/i)).toHaveValue('1099112233');
    });

    expect(eqMock).toHaveBeenCalledWith('student_id', 'legacy-piar-1');
    expect(screen.getByText('Mateo Díaz')).toBeInTheDocument();
    expect(screen.getByText('Grado 10°')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Activar|Guardar/i }));

    await waitFor(() => {
      expect(upsertMock).toHaveBeenCalledWith(
        expect.objectContaining({
          student_id: 'legacy-piar-1',
          student_doc: '1099112233'
        }),
        { onConflict: 'student_id' }
      );
      expect(onSaved).toHaveBeenCalled();
    });
  });
});
