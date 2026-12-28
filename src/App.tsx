import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { HoyPage } from './pages/HoyPage';
import { AnadirPage } from './pages/AnadirPage';
import { CalendarioPage } from './pages/CalendarioPage';
import { EstadisticasPage } from './pages/EstadisticasPage';
import { TablaPage } from './pages/TablaPage';
import { CategoriasPage } from './pages/CategoriasPage';
import { AjustesPage } from './pages/AjustesPage';

function AppRoutes() {
  const { authLoading, session, isConfigured } = useApp();

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-3">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Todo Contado" className="h-12 w-12 mx-auto rounded-xl animate-pulse" />
          <p className="text-sm font-medium text-slate-500">Cargando Todo Contado...</p>
        </div>
      </div>
    );
  }

  if (!isConfigured || !session) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HoyPage />} />
        <Route path="/anadir" element={<AnadirPage />} />
        <Route path="/calendario" element={<CalendarioPage />} />
        <Route path="/estadisticas" element={<EstadisticasPage />} />
        <Route path="/tabla" element={<TablaPage />} />
        <Route path="/categorias" element={<CategoriasPage />} />
        <Route path="/ajustes" element={<AjustesPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <AppProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AppProvider>
  );
}

export default App;
