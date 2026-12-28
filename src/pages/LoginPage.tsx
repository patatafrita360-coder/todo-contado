import React, { useState } from 'react';
import { Lock, Mail, Wrench } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LoginPage() {
  const { isConfigured, signIn } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión. Comprueba tu correo y contraseña.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl border border-slate-200/80">
        <div className="flex flex-col items-center text-center">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Todo Contado" className="h-16 w-16 rounded-2xl shadow-md mb-4" />
          <h1 className="text-2xl font-bold text-slate-900">Todo Contado</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Tu registro anual sincronizado en la nube con API para Muse.
          </p>
        </div>

        {!isConfigured ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <Wrench className="h-4 w-4 shrink-0" />
              <span>Falta configurar Supabase</span>
            </div>
            <p className="text-xs leading-relaxed text-amber-800">
              Crea un archivo <code className="rounded bg-amber-100 px-1 py-0.5">.env</code> en la raíz del proyecto
              copiando <code className="rounded bg-amber-100 px-1 py-0.5">.env.example</code> y rellena:
            </p>
            <ul className="list-disc list-inside text-xs space-y-1 text-amber-900 font-mono">
              <li>VITE_SUPABASE_URL</li>
              <li>VITE_SUPABASE_ANON_KEY</li>
            </ul>
            <p className="text-xs text-amber-800 pt-1">
              Consulta el archivo <strong>README.md</strong> para los pasos completos.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Entrando...' : 'Iniciar sesión'}
            </button>

            <p className="text-center text-xs text-slate-400 pt-1">
              Acceso personal privado · Zona horaria Europe/Madrid
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
