import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  Home,
  MoreHorizontal,
  PlusCircle,
  RefreshCw,
  Settings,
  Table2,
  Tags,
  Undo2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

const ALL_NAV_ITEMS = [
  { to: '/', label: 'Hoy', icon: Home, exact: true },
  { to: '/anadir', label: 'Añadir', icon: PlusCircle },
  { to: '/calendario', label: 'Calendario', icon: CalendarDays },
  { to: '/estadisticas', label: 'Estadísticas', icon: BarChart3 },
  { to: '/tabla', label: 'Tabla', icon: Table2 },
  { to: '/categorias', label: 'Categorías', icon: Tags },
  { to: '/ajustes', label: 'Ajustes', icon: Settings },
];

const MOBILE_PRIMARY = ALL_NAV_ITEMS.slice(0, 4);

export function Layout() {
  const { lastUndo, performUndo, toast, clearToast, refreshData, dataLoading, user } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  const currentItem = ALL_NAV_ITEMS.find((item) =>
    item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );
  const isMoreRouteActive = ['/tabla', '/categorias', '/ajustes'].some((p) =>
    location.pathname.startsWith(p)
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Sidebar escritorio */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-100">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Todo Contado" className="h-9 w-9 rounded-xl shadow-xs" />
          <div>
            <p className="font-bold text-slate-900 leading-tight">Todo Contado</p>
            <p className="text-xs text-slate-500">Europe/Madrid</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          {lastUndo && (
            <button
              type="button"
              onClick={() => void performUndo()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
            >
              <Undo2 className="h-4 w-4" />
              <span className="truncate">{lastUndo.description}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={dataLoading}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            <span>Sincronizar</span>
          </button>
          {user?.email && (
            <p className="px-2 text-[11px] text-slate-400 truncate text-center" title={user.email}>
              {user.email}
            </p>
          )}
        </div>
      </aside>

      {/* Cabecera móvil */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3 safe-pt">
        <div className="flex items-center gap-2.5">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Todo Contado" className="h-7 w-7 rounded-lg" />
          <span className="font-bold text-slate-900 text-base">
            {currentItem?.label ?? 'Todo Contado'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {lastUndo && (
            <button
              type="button"
              onClick={() => void performUndo()}
              className="flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-800"
              title={lastUndo.description}
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Deshacer</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={dataLoading}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Sincronizar"
          >
            <RefreshCw className={`h-4 w-4 ${dataLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>

      {/* Toast flotante con opción Deshacer */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-lg border text-sm font-medium ${
              toast.tone === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : toast.tone === 'info'
                  ? 'bg-slate-900 text-white border-slate-800'
                  : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            <span className="truncate">{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.canUndo && lastUndo && (
                <button
                  type="button"
                  onClick={() => void performUndo()}
                  className="rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-300"
                >
                  Deshacer
                </button>
              )}
              <button
                type="button"
                onClick={clearToast}
                className="rounded-lg p-1 text-white/70 hover:text-white"
                aria-label="Cerrar notificación"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Menú "Más" móvil */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-4 pb-8 shadow-2xl space-y-2 safe-pb"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-100">
              <span className="text-sm font-semibold text-slate-900">Más secciones</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {ALL_NAV_ITEMS.slice(4).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
                      isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      )}

      {/* Barra de navegación inferior móvil */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 safe-pb">
        <div className="grid grid-cols-5 h-16">
          {MOBILE_PRIMARY.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                    isActive ? 'text-indigo-600' : 'text-slate-500'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
              isMoreRouteActive ? 'text-indigo-600' : 'text-slate-500'
            }`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>Más</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
