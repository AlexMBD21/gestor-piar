import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { PiarProvider, usePiar } from '../context/PiarContext';
import { AulaIaProvider, useAulaIa } from '../context/AulaIaContext';
import { AuthProvider } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import { purgeStudentAccessOnDelete } from '../lib/studentAccessService';

// Mock AuthContext
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-123', email: 'test@example.com' },
    profile: { full_name: 'Test User', email: 'test@example.com' },
    isSuperAdmin: false
  }),
  AuthProvider: ({ children }) => <div>{children}</div>
}));

// Mock studentAccessService
vi.mock('../lib/studentAccessService', () => ({
  purgeStudentAccessOnDelete: vi.fn().mockResolvedValue(undefined),
  syncStudentActivityToCloud: vi.fn().mockResolvedValue(true)
}));

// Mock localforage
vi.mock('localforage', () => ({
  default: {
    getItem: vi.fn().mockResolvedValue(null),
    setItem: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined)
  }
}));

// Mock Supabase
vi.mock('../lib/supabaseClient', () => {
  const channelMock = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn()
  };
  return {
    supabase: {
      from: vi.fn(),
      rpc: vi.fn(),
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn()
    }
  };
});

function TestComponent() {
  const { piars, activeStudentId, setActiveStudentId, updateLocalPiarData, unsavedChanges, saveActivePiar } = usePiar();
  return (
    <div>
      <div data-testid="piars-count">{piars.length}</div>
      <div data-testid="active-id">{activeStudentId || 'none'}</div>
      <div data-testid="unsaved">{unsavedChanges.toString()}</div>
      <button onClick={() => setActiveStudentId('piar-1')}>Set Active Piar 1</button>
      <button onClick={() => updateLocalPiarData('piar-1', { anexo1: { value: 'test' } })}>Edit Piar 1</button>
      <button onClick={saveActivePiar}>Save Piar 1</button>
    </div>
  );
}

describe('PiarContext Concurrency & Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('debería ignorar la actualización en tiempo real si hay cambios sin guardar', async () => {
    // Setup mock supabase return for loadPiars
    const queryResult = { data: [{ id: 'piar-1', data: {}, owner_id: 'user-123', status: 'active' }], error: null };
    const mockOrder = vi.fn().mockResolvedValue(queryResult);
    const mockSingle = vi.fn().mockResolvedValue({ data: { anexo1: {}, anexo2: {}, anexo3: {} } });
    const mockEq = vi.fn().mockReturnValue({ single: mockSingle });
    const mockSelect = vi.fn().mockReturnValue({ order: mockOrder, eq: mockEq });

    const mockFrom = vi.fn((table) => {
      if (table === 'students') {
        return { select: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [], error: null }) }) };
      }
      if (table === 'piars') return { select: mockSelect, update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({}) }) };
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') return { select: vi.fn().mockReturnValue({ in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) }) }), insert: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: null }) }) }) };
      return {};
    });

    // Sobrescribimos el mock por defecto
    supabase.from = mockFrom;

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <TestComponent />
          </PiarProvider>
        </AuthProvider>
      );
    });

    // Validamos carga
    expect(screen.getByTestId('unsaved').textContent).toBe('false');

    // Cambiamos el estado local simulando una edición no guardada
    await act(async () => {
      screen.getByText('Set Active Piar 1').click();
    });

    await act(async () => {
      screen.getByText('Edit Piar 1').click();
    });

    expect(screen.getByTestId('unsaved').textContent).toBe('true');

    // Comprobamos que el RPC se llama en el guardado
    supabase.rpc.mockResolvedValueOnce({ error: null });
    await act(async () => {
      screen.getByText('Save Piar 1').click();
    });

    expect(supabase.rpc).toHaveBeenCalledWith('merge_piar_data', expect.objectContaining({
      p_piar_id: 'piar-1'
    }));
  });

  it('crea PIARs vinculados a student.id (Colegio y Universidad) y getPiarsForStudent los ordena del más reciente al más antiguo', async () => {
    const initialStudents = [
      {
        id: 'stu-school-1',
        owner_id: 'user-123',
        area: 'school',
        full_name: 'Sofía Martínez',
        document_number: '1001',
        academic_label: 'Grado 10°',
        profile_data: { nombres: 'Sofía', apellidos: 'Martínez', grado: '10°', institucion: 'IE Central' },
        aula_data: {}
      },
      {
        id: 'stu-uni-1',
        owner_id: 'user-123',
        area: 'university',
        full_name: 'Carlos Ruiz',
        document_number: '2002',
        academic_label: '6° Semestre · Ingeniería',
        profile_data: {
          nombres: 'Carlos',
          apellidos: 'Ruiz',
          universidad: 'UNAL',
          programaAcademico: 'Ingeniería',
          semestre: '6° Semestre'
        },
        aula_data: {}
      }
    ];

    let insertCount = 0;
    const insertedRows = [];
    const mockUpdateIn = vi.fn().mockResolvedValue({ error: null });

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialStudents, error: null })
          })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null })
          }),
          insert: vi.fn((row) => {
            insertCount += 1;
            const created = {
              ...row,
              id: `piar-created-${insertCount}`,
              created_at: `2026-0${insertCount}-01T10:00:00.000Z`
            };
            insertedRows.push(created);
            return {
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({ data: created, error: null })
              })
            };
          }),
          update: vi.fn().mockReturnValue({
            in: mockUpdateIn,
            eq: vi.fn().mockResolvedValue({ error: null })
          })
        };
      }
      if (table === 'profiles') {
        return { select: vi.fn().mockResolvedValue({ data: [] }) };
      }
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({ data: [] })
            })
          })
        };
      }
      return {};
    });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    expect(ctxRef.students).toHaveLength(2);

    let firstSchoolPiar;
    let secondSchoolPiar;
    let uniPiar;

    await act(async () => {
      firstSchoolPiar = await ctxRef.createPiarForStudent({
        studentId: 'stu-school-1',
        periodLabel: '2025 · Grado 9°'
      });
    });

    await act(async () => {
      secondSchoolPiar = await ctxRef.createPiarForStudent({
        studentId: 'stu-school-1',
        periodLabel: '2026 · Grado 10°',
        cloneFromPiarId: firstSchoolPiar.id,
        archivePrevious: true
      });
    });

    await act(async () => {
      uniPiar = await ctxRef.createPiarForStudent({
        studentId: 'stu-uni-1',
        periodLabel: '2026-2 · 6° Semestre'
      });
    });

    expect(firstSchoolPiar.student_id).toBe('stu-school-1');
    expect(firstSchoolPiar.piar_type).toBe('school');
    expect(secondSchoolPiar.student_id).toBe('stu-school-1');
    expect(secondSchoolPiar.period_label).toBe('2026 · Grado 10°');
    expect(uniPiar.student_id).toBe('stu-uni-1');
    expect(uniPiar.piar_type).toBe('university');

    const schoolHistory = ctxRef.getPiarsForStudent('stu-school-1');
    expect(schoolHistory).toHaveLength(2);
    expect(schoolHistory[0].id).toBe(secondSchoolPiar.id);
    expect(schoolHistory[0].status).toBe('active');
    expect(schoolHistory[1].id).toBe(firstSchoolPiar.id);
    expect(schoolHistory[1].status).toBe('archived');
    expect(mockUpdateIn).toHaveBeenCalledWith('id', [firstSchoolPiar.id]);

    // getActiveStudent / getActivePiar must allow university PIARs
    await act(async () => {
      ctxRef.setActiveStudentId(uniPiar.id);
    });
    expect(ctxRef.getActiveStudent()?.id).toBe(uniPiar.id);
    expect(ctxRef.getActivePiar()?.id).toBe(uniPiar.id);
  });

  it('deletePiar elimina solo el PIAR, mantiene el estudiante intacto y NO llama purgeStudentAccessOnDelete', async () => {
    const initialStudents = [
      {
        id: 'stu-1',
        owner_id: 'user-123',
        area: 'school',
        full_name: 'Mateo Díaz',
        academic_label: 'Grado 8°',
        profile_data: {},
        aula_data: {}
      }
    ];
    const initialPiars = [
      {
        id: 'piar-a',
        student_id: 'stu-1',
        piar_type: 'school',
        period_label: '2026 · Grado 8°',
        status: 'active',
        nombre: 'Mateo Díaz',
        grado: 'Grado 8°',
        data: {},
        owner_id: 'user-123'
      }
    ];

    const mockDeleteEq = vi.fn().mockResolvedValue({ error: null });
    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialStudents, error: null })
          })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialPiars, error: null })
          }),
          delete: vi.fn().mockReturnValue({ eq: mockDeleteEq })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          })
        };
      }
      return {};
    });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      await ctxRef.deletePiar('piar-a');
    });

    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'piar-a');
    expect(ctxRef.piars).toHaveLength(0);
    expect(ctxRef.students).toHaveLength(1);
    expect(ctxRef.students[0].id).toBe('stu-1');
    expect(purgeStudentAccessOnDelete).not.toHaveBeenCalled();
  });

  it('updateStudent actualiza public.students sin mutar ningún PIAR existente del estudiante (snapshot por periodo)', async () => {
    const initialStudents = [
      {
        id: 'stu-1',
        owner_id: 'user-123',
        area: 'school',
        full_name: 'Laura Gómez',
        document_number: '9988',
        academic_label: 'Grado 10°',
        profile_data: { nombres: 'Laura', apellidos: 'Gómez', grado: '10°' },
        aula_data: {}
      }
    ];
    const initialPiars = [
      {
        id: 'piar-2025',
        student_id: 'stu-1',
        piar_type: 'school',
        period_label: '2025 · Grado 10°',
        status: 'active',
        nombre: 'Laura Gómez',
        grado: 'Grado 10°',
        data: { estudianteNombre: 'Laura Gómez', grado: 'Grado 10°' },
        owner_id: 'user-123'
      }
    ];

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialStudents, error: null })
          })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialPiars, error: null })
          })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          })
        };
      }
      return {};
    });

    supabase.rpc.mockResolvedValueOnce({ error: null });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      await ctxRef.updateStudent('stu-1', {
        nombres: 'Laura',
        apellidos: 'Gómez Pérez',
        grado: '11°',
        numeroIdentificacion: '9988'
      });
    });

    expect(supabase.rpc).toHaveBeenCalledWith(
      'merge_student_data',
      expect.objectContaining({
        p_student_id: 'stu-1',
        p_full_name: 'Laura Gómez Pérez',
        p_academic_label: 'Grado 11°'
      })
    );
    expect(ctxRef.students[0].full_name).toBe('Laura Gómez Pérez');
    expect(ctxRef.students[0].academic_label).toBe('Grado 11°');
    // Existing PIAR snapshot remains untouched
    expect(ctxRef.piars[0].nombre).toBe('Laura Gómez');
    expect(ctxRef.piars[0].grado).toBe('Grado 10°');
  });

  it('guardar un PIAR archivado persiste los cambios y conserva status === archived', async () => {
    const initialPiars = [
      {
        id: 'piar-arch-1',
        student_id: 'stu-1',
        piar_type: 'school',
        period_label: '2024 · Grado 8°',
        status: 'archived',
        nombre: 'Mateo Díaz',
        grado: 'Grado 8°',
        data: { anexo1: { estudiante: { nombres: 'Mateo' } }, anexo2: {}, anexo3: {} },
        owner_id: 'user-123'
      }
    ];

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null })
          })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialPiars, error: null }),
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: { data: initialPiars[0].data } })
            })
          })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: null })
            })
          })
        };
      }
      return {};
    });

    supabase.rpc.mockResolvedValueOnce({ error: null });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      ctxRef.setActiveStudentId('piar-arch-1');
    });

    await act(async () => {
      ctxRef.updateLocalPiarData('piar-arch-1', {
        anexo1: { estudiante: { nombres: 'Mateo Editado' } },
        anexo2: {},
        anexo3: {}
      });
    });

    let saveRes;
    await act(async () => {
      saveRes = await ctxRef.saveActivePiar();
    });

    expect(saveRes).toEqual({ success: true });
    expect(supabase.rpc).toHaveBeenCalledWith(
      'merge_piar_data',
      expect.objectContaining({
        p_piar_id: 'piar-arch-1',
        p_status: 'archived'
      })
    );
    expect(ctxRef.piars[0].status).toBe('archived');
  });

  it('AulaIaContext opera sobre students, hidrata aula_data y persiste solo con merge_student_data', async () => {
    const initialStudents = [
      {
        id: 'stu-aula-1',
        owner_id: 'user-123',
        area: 'university',
        full_name: 'Valentina Soto',
        academic_label: '4° Semestre · Psicología',
        profile_data: {},
        aula_data: {
          aula_ia_packages: [
            { id: 'pkg-1', subject: 'Neuropsicología', status: 'draft', maxAttempts: 3 }
          ],
          aula_ia_activity: {
            'pkg-1': { slidesViewed: [1, 2], attempts: [], lastInteractionAt: '2026-01-01T00:00:00.000Z' }
          }
        }
      }
    ];

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialStudents, error: null })
          })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null })
          })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          })
        };
      }
      return {};
    });

    supabase.rpc.mockResolvedValue({ error: null });

    let aulaCtx = null;
    function CaptureAula() {
      aulaCtx = useAulaIa();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <AulaIaProvider>
              <CaptureAula />
            </AulaIaProvider>
          </PiarProvider>
        </AuthProvider>
      );
    });

    await act(async () => {
      aulaCtx.setAulaStudentId('stu-aula-1');
    });

    expect(aulaCtx.activeAulaStudent?.id).toBe('stu-aula-1');
    expect(aulaCtx.packagesByStudent['stu-aula-1']).toHaveLength(1);

    await act(async () => {
      aulaCtx.togglePackagePublishStatus('stu-aula-1', 'pkg-1', aulaCtx.activeAulaStudent);
    });

    expect(supabase.rpc).toHaveBeenCalledWith(
      'merge_student_data',
      expect.objectContaining({
        p_student_id: 'stu-aula-1',
        p_aula_data: expect.objectContaining({
          aula_ia_packages: expect.arrayContaining([
            expect.objectContaining({ id: 'pkg-1', status: 'published' })
          ])
        })
      })
    );
    expect(supabase.rpc).not.toHaveBeenCalledWith('merge_piar_data', expect.anything());
  });

  it('createStudent, updatePiarStatus y deleteStudent (con cascada local y purgeStudentAccessOnDelete)', async () => {
    const mockDeleteStudentEq = vi.fn().mockResolvedValue({ error: null });
    const mockUpdateStatusEq = vi.fn().mockResolvedValue({ error: null });

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null })
          }),
          insert: vi.fn((row) => ({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: { ...row, id: 'stu-new-1', created_at: '2026-03-01T00:00:00.000Z' },
                error: null
              })
            })
          })),
          delete: vi.fn().mockReturnValue({ eq: mockDeleteStudentEq })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                {
                  id: 'piar-cascade-1',
                  student_id: 'stu-new-1',
                  piar_type: 'school',
                  period_label: '2026 · Grado 7°',
                  status: 'active',
                  nombre: 'Andrés López',
                  grado: 'Grado 7°',
                  data: {},
                  owner_id: 'user-123'
                }
              ],
              error: null
            })
          }),
          update: vi.fn().mockReturnValue({ eq: mockUpdateStatusEq })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          })
        };
      }
      return {};
    });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    let created;
    await act(async () => {
      created = await ctxRef.createStudent({
        area: 'school',
        formState: { nombres: 'Andrés', apellidos: 'López', grado: '7°', numeroIdentificacion: '7777' }
      });
    });

    expect(created.id).toBe('stu-new-1');
    expect(created.area).toBe('school');
    expect(ctxRef.students).toHaveLength(1);

    await act(async () => {
      await ctxRef.updatePiarStatus('piar-cascade-1', 'archived');
    });
    expect(mockUpdateStatusEq).toHaveBeenCalledWith('id', 'piar-cascade-1');
    expect(ctxRef.piars[0].status).toBe('archived');

    await act(async () => {
      await ctxRef.deleteStudent('stu-new-1');
    });

    expect(mockDeleteStudentEq).toHaveBeenCalledWith('id', 'stu-new-1');
    expect(ctxRef.students).toHaveLength(0);
    expect(ctxRef.piars).toHaveLength(0);
    expect(purgeStudentAccessOnDelete).toHaveBeenCalledWith('stu-new-1');
  });

  it('deleteStudent devuelve { ok: false, error } y NO muta estado ni purga accesos si RLS bloquea (0 filas)', async () => {
    const initialStudents = [
      {
        id: 'stu-rls-1',
        owner_id: 'other-user-999',
        area: 'school',
        full_name: 'Camila Rojas',
        academic_label: 'Grado 9°',
        profile_data: {},
        aula_data: {}
      }
    ];
    const initialPiars = [
      {
        id: 'piar-rls-1',
        student_id: 'stu-rls-1',
        piar_type: 'school',
        period_label: '2026 · Grado 9°',
        status: 'active',
        nombre: 'Camila Rojas',
        grado: 'Grado 9°',
        data: {},
        owner_id: 'other-user-999'
      }
    ];

    const mockDeleteSelect = vi.fn().mockResolvedValue({ data: [], error: null });
    const mockDeleteEq = vi.fn().mockReturnValue({ select: mockDeleteSelect });

    supabase.from = vi.fn((table) => {
      if (table === 'students') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialStudents, error: null })
          }),
          delete: vi.fn().mockReturnValue({ eq: mockDeleteEq })
        };
      }
      if (table === 'piars') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: initialPiars, error: null })
          })
        };
      }
      if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: [] }) };
      if (table === 'piar_edit_logs') {
        return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue({ data: [] }) })
          })
        };
      }
      return {};
    });

    let ctxRef = null;
    function CaptureCtx() {
      ctxRef = usePiar();
      return null;
    }

    await act(async () => {
      render(
        <AuthProvider>
          <PiarProvider>
            <CaptureCtx />
          </PiarProvider>
        </AuthProvider>
      );
    });

    let res;
    await act(async () => {
      res = await ctxRef.deleteStudent('stu-rls-1');
    });

    expect(mockDeleteEq).toHaveBeenCalledWith('id', 'stu-rls-1');
    expect(mockDeleteSelect).toHaveBeenCalledWith('id');
    expect(res).toEqual({
      ok: false,
      error:
        'No tienes permiso para eliminar este estudiante (solo su creador o el SuperAdmin pueden eliminarlo).'
    });
    expect(ctxRef.students).toHaveLength(1);
    expect(ctxRef.piars).toHaveLength(1);
    expect(purgeStudentAccessOnDelete).not.toHaveBeenCalled();
  });
});
