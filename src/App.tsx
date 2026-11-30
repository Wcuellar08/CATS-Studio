import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import Login from './pages/Login';
const Home = lazy(() => import('./pages/Home'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Sales = lazy(() => import('./pages/Sales'));
const Quotes = lazy(() => import('./pages/Quotes'));
const Bakery = lazy(() => import('./pages/Bakery'));
const Clients = lazy(() => import('./pages/Clients'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));

function Protected({ children, ownerOnly }: { children: ReactNode; ownerOnly?: boolean }) {
  const { user, ready, isOwner } = useAuth();
  if (!ready) return <div className="splash">Cargando…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (ownerOnly && !isOwner) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function LoginRoute() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="splash">Cargando…</div>;
  return user ? <Navigate to="/" replace /> : <Login />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <HashRouter>
          <Routes>
            <Route path="/login" element={<LoginRoute />} />
            <Route
              element={
                <Protected>
                  <Suspense fallback={<div className="splash">Cargando…</div>}>
                    <Layout />
                  </Suspense>
                </Protected>
              }
            >
              <Route index element={<Home />} />
              <Route path="venta" element={<Sales />} />
              <Route path="inventario" element={<Inventory />} />
              <Route path="cotizaciones" element={<Quotes />} />
              <Route path="reposteria" element={<Bakery />} />
              <Route path="clientes" element={<Clients />} />
              <Route
                path="reportes"
                element={
                  <Protected ownerOnly>
                    <Reports />
                  </Protected>
                }
              />
              <Route path="ajustes" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </HashRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
