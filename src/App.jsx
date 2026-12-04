import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PiarProvider } from './context/PiarContext';
import { AulaIaProvider } from './context/AulaIaContext';
import { ToastProvider } from './context/ToastContext';
import ScrollToTop from './components/ui/ScrollToTop';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const AppPage = lazy(() => import('./pages/AppPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const StudentAulaPage = lazy(() => import('./pages/StudentAulaPage'));

function RouteLoadingFallback() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: 'var(--bg-app)'
      }}
    >
      <div className="login-spinner" style={{ width: 40, height: 40 }} />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, isStudent, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          background: 'var(--bg-app)'
        }}
      >
        <div className="login-spinner" style={{ width: 40, height: 40 }} />
      </div>
    );
  }

  // Si es Rol Estudiante, ingresa exclusivamente al Apartado 2 (Mi Aula Adaptativa), bloqueando el Apartado 1
  if (isStudent) {
    return <StudentAulaPage />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function PublicRoute({ children }) {
  const { user, isStudent, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          background: 'var(--bg-app)'
        }}
      >
        <div className="login-spinner" style={{ width: 40, height: 40 }} />
      </div>
    );
  }

  if (user || isStudent) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function AdminRoute({ children }) {
  const { user, loading, isSuperAdmin } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
          background: 'var(--bg-app)'
        }}
      >
        <div className="login-spinner" style={{ width: 40, height: 40 }} />
      </div>
    );
  }

  if (!user || !isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  return children;
}

function SignOutOverlay() {
  const { signingOut } = useAuth();
  if (!signingOut) return null;

  return (
    <div className="signout-overlay" role="status" aria-live="polite" aria-busy="true">
      <div className="signout-card">
        <div className="signout-spinner-well" aria-hidden="true">
          <div className="signout-spinner" />
        </div>
        <div className="signout-text">
          <strong className="signout-title">Cerrando sesión...</strong>
          <span className="signout-subtitle">Finalizando tu sesión de forma segura</span>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SignOutOverlay />
          <PiarProvider>
            <AulaIaProvider>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                  <Route
                    path="/login"
                    element={
                      <PublicRoute>
                        <LoginPage />
                      </PublicRoute>
                    }
                  />
                  <Route
                    path="/admin"
                    element={
                      <AdminRoute>
                        <AdminPage />
                      </AdminRoute>
                    }
                  />
                  <Route
                    path="/"
                    element={
                      <ProtectedRoute>
                        <AppPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              <ScrollToTop />
            </AulaIaProvider>
          </PiarProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
