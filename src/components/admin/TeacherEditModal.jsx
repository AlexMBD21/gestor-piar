import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import RightDrawer from '../ui/RightDrawer';

export default function TeacherEditModal({ teacher, onClose, onSuccess }) {
  const { user } = useAuth();
  const [email, setEmail] = useState(teacher?.email || '');
  const [name, setName] = useState(teacher?.full_name || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminConfirmPassword, setShowAdminConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const nameInputRef = useRef(null);

  useEffect(() => {
    if (!teacher) return;
    setEmail(teacher.email || '');
    setName(teacher.full_name || '');
    setPassword('');
    setShowPassword(false);
    setAdminConfirmPassword('');
    setShowAdminConfirmPassword(false);
    setErrorMsg('');
  }, [teacher]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!teacher) return;
    setErrorMsg('');
    if (!email.trim() || !name.trim()) {
      setErrorMsg('El nombre y el correo son requeridos.');
      return;
    }

    if (password.trim() && !adminConfirmPassword.trim()) {
      setErrorMsg('Por favor ingresa tu contraseña de administrador para confirmar el cambio.');
      return;
    }

    setLoading(true);

    // Si se especificó nueva contraseña, validar primero la contraseña del administrador actual
    if (password.trim()) {
      const adminEmail = user?.email;
      if (adminEmail) {
        const { error: authErr } = await supabase.auth.signInWithPassword({
          email: adminEmail,
          password: adminConfirmPassword.trim()
        });

        if (authErr) {
          setLoading(false);
          setErrorMsg('Tu contraseña de administrador es incorrecta. Por favor verifícala.');
          return;
        }
      }
    }

    // Actualizar nombre y email via RPC
    const { error: profileError } = await supabase.rpc('admin_update_teacher', {
      teacher_id: teacher.id,
      new_email: email.trim(),
      new_password: null, // contraseña se maneja por separado
      new_name: name.trim()
    });

    if (profileError) {
      setLoading(false);
      setErrorMsg(profileError.message || 'Error al actualizar el profesor.');
      return;
    }

    // Si se proporcionó nueva contraseña, actualizarla via Edge Function
    if (password.trim()) {
      const { data: pwData, error: pwError } = await supabase.functions.invoke(
        'update-teacher-password',
        {
          body: { teacher_id: teacher.id, new_password: password.trim() }
        }
      );
      if (pwError || pwData?.error) {
        setLoading(false);
        setErrorMsg(
          pwData?.error || pwError?.message || 'Error al actualizar la contraseña del profesor.'
        );
        return;
      }
    }

    setLoading(false);
    onSuccess();
  };

  return (
    <RightDrawer
      isOpen={Boolean(teacher)}
      onClose={onClose}
      titleId="drawer-edit-teacher-title"
      eyebrow="GESTIÓN DOCENTE"
      title="Editar Profesor"
      icon="manage_accounts"
      busy={loading}
      onAfterOpen={() => nameInputRef.current?.focus()}
    >
      <form className="student-drawer-form" onSubmit={handleSubmit}>
        <div className="student-drawer-body">
          {errorMsg && (
            <div className="login-error" style={{ marginBottom: 4 }}>
              {errorMsg}
            </div>
          )}

          <div className="student-drawer-fields-group">
            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 0 }}>
              <label htmlFor="drawer-edit-teacher-name">
                Nombre Completo <span className="required">*</span>
              </label>
              <div className="student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">badge</span>
                <input
                  ref={nameInputRef}
                  id="drawer-edit-teacher-name"
                  type="text"
                  className="form-control"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 1 }}>
              <label htmlFor="drawer-edit-teacher-email">
                Correo Electrónico <span className="required">*</span>
              </label>
              <div className="student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">mail</span>
                <input
                  id="drawer-edit-teacher-email"
                  type="email"
                  className="form-control"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="student-drawer-field student-drawer-stagger" style={{ '--stagger-i': 2 }}>
              <label htmlFor="drawer-edit-teacher-password">Nueva Contraseña (Opcional)</label>
              <div className="password-input-wrapper student-drawer-input-wrap">
                <span className="material-symbols-outlined student-drawer-input-icon">lock</span>
                <input
                  id="drawer-edit-teacher-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  placeholder="Dejar en blanco para conservar actual"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {password.trim().length > 0 && (
              <div className="student-drawer-field">
                <label
                  htmlFor="drawer-edit-admin-confirm"
                  style={{ color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                    shield
                  </span>
                  Tu Contraseña de Administrador
                </label>
                <div className="password-input-wrapper student-drawer-input-wrap">
                  <span className="material-symbols-outlined student-drawer-input-icon">key</span>
                  <input
                    id="drawer-edit-admin-confirm"
                    type={showAdminConfirmPassword ? 'text' : 'password'}
                    className="form-control"
                    placeholder="Ingresa tu contraseña para autorizar"
                    value={adminConfirmPassword}
                    onChange={(e) => setAdminConfirmPassword(e.target.value)}
                    required
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowAdminConfirmPassword((v) => !v)}
                    aria-label={
                      showAdminConfirmPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'
                    }
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: '20px' }}>
                      {showAdminConfirmPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <small style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Por seguridad, confirma tu contraseña para autorizar el cambio.
                </small>
              </div>
            )}
          </div>
        </div>

        <div className="student-drawer-footer">
          <button
            type="submit"
            className="btn-md3-success student-drawer-submit-btn"
            disabled={loading || !name.trim() || !email.trim()}
            aria-busy={loading}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              {loading ? 'hourglass_top' : 'check'}
            </span>
            <span>{loading ? 'Guardando...' : 'Guardar'}</span>
          </button>
        </div>
      </form>
    </RightDrawer>
  );
}
