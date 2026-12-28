import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  exportFullBackup,
  fetchEvents,
  importFullBackup,
  validateBackupPayload,
} from '../lib/repository';
import { buildPivotTable, exportEventsToCsv, exportPivotToCsv } from '../lib/stats';
import { supabaseBaseUrl } from '../lib/supabase';
import type { BackupPayload } from '../types/domain';
import { ConfirmDialog } from '../components/ConfirmDialog';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function AjustesPage() {
  const { user, today, categories, activeCategories, dailyTotals, signOut, refreshData } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [busyExport, setBusyExport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [importing, setImporting] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  const ingestUrl = supabaseBaseUrl ? `${supabaseBaseUrl}/functions/v1/ingest` : '';
  const queryUrl = supabaseBaseUrl ? `${supabaseBaseUrl}/functions/v1/query` : '';

  async function handleExportJson() {
    if (!user?.id) return;
    setBusyExport(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const backup = await exportFullBackup(user.id);
      triggerDownload(
        `todo-contado-backup-${today}.json`,
        JSON.stringify(backup, null, 2),
        'application/json;charset=utf-8;'
      );
      setStatusMessage(
        `Copia JSON descargada (${backup.categories.length} categorías, ${backup.events.length} eventos).`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error exportando JSON.');
    } finally {
      setBusyExport(false);
    }
  }

  async function handleExportEventsCsv() {
    if (!user?.id) return;
    setBusyExport(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const allEvents = await fetchEvents(user.id, true);
      const csv = exportEventsToCsv(allEvents, categories);
      triggerDownload(
        `todo-contado-eventos-${today}.csv`,
        csv,
        'text/csv;charset=utf-8;'
      );
      setStatusMessage(`CSV de eventos descargado (${allEvents.length} registros).`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error exportando CSV.');
    } finally {
      setBusyExport(false);
    }
  }

  function handleExportPivotCsv() {
    const year = today.slice(0, 4);
    const pivot = buildPivotTable(dailyTotals, activeCategories, {
      fromDate: `${year}-01-01`,
      toDate: today,
      hideEmptyDays: false,
    });
    const csv = exportPivotToCsv(pivot);
    triggerDownload(
      `todo-contado-pivote-${year}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
    setStatusMessage(`Tabla pivote CSV de ${year} descargada.`);
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const validated = validateBackupPayload(parsed);
      setPendingBackup(validated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `Archivo inválido: ${err.message}` : 'No se pudo leer el archivo JSON.'
      );
    }
  }

  async function handleConfirmImport() {
    if (!user?.id || !pendingBackup) return;
    setImporting(true);
    setErrorMessage(null);
    try {
      const res = await importFullBackup(user.id, pendingBackup);
      await refreshData();
      setPendingBackup(null);
      setStatusMessage(
        `Importación completada: ${res.categoriesUpserted} categorías nuevas, ${res.batchesUpserted} lotes nuevos, ${res.eventsUpserted} eventos procesados.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Error importando la copia.');
    } finally {
      setImporting(false);
    }
  }

  function copyText(text: string) {
    void navigator.clipboard.writeText(text);
    setStatusMessage('URL copiada al portapapeles.');
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Ajustes</h1>
        <p className="text-sm text-slate-500">
          Copias de seguridad completas, conexión para Muse y sesión.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Exportación e importación */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Tus datos son tuyos</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Descarga una copia completa en cualquier momento o restaura un respaldo JSON sin duplicar.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={busyExport}
            onClick={() => void handleExportJson()}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 p-4 text-left hover:border-indigo-300 hover:bg-indigo-50/40 transition-colors disabled:opacity-50"
          >
            <FileJson className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Copia JSON</p>
              <p className="text-[11px] text-slate-500">Categorías, lotes y eventos</p>
            </div>
          </button>

          <button
            type="button"
            disabled={busyExport}
            onClick={() => void handleExportEventsCsv()}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 p-4 text-left hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors disabled:opacity-50"
          >
            <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Eventos CSV</p>
              <p className="text-[11px] text-slate-500">Registro histórico completo</p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleExportPivotCsv}
            className="flex flex-col items-start gap-2 rounded-xl border border-slate-200 p-4 text-left hover:border-emerald-300 hover:bg-emerald-50/40 transition-colors"
          >
            <Download className="h-5 w-5 text-teal-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Pivote CSV</p>
              <p className="text-[11px] text-slate-500">Días × categorías del año</p>
            </div>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900">Importar copia de seguridad</p>
            <p className="text-xs text-slate-500">Acepta archivos JSON exportados desde Todo Contado.</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>Seleccionar JSON</span>
          </button>
        </div>
      </section>

      {/* Endpoints API para Muse (sin ninguna clave secreta) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">API para Muse</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              La clave secreta (<code className="rounded bg-slate-100 px-1">x-ingest-key</code>) nunca se guarda en la web; vive únicamente en los secretos de Supabase.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-semibold text-slate-600 uppercase">
                POST Ingesta de lotes
              </span>
              {ingestUrl && (
                <button
                  type="button"
                  onClick={() => copyText(ingestUrl)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  <Copy className="h-3 w-3" /> Copiar
                </button>
              )}
            </div>
            <code className="block text-xs text-slate-800 break-all">
              {ingestUrl || 'https://<tu-proyecto>.supabase.co/functions/v1/ingest'}
            </code>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-semibold text-slate-600 uppercase">
                GET / POST Consulta de totales
              </span>
              {queryUrl && (
                <button
                  type="button"
                  onClick={() => copyText(queryUrl)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700"
                >
                  <Copy className="h-3 w-3" /> Copiar
                </button>
              )}
            </div>
            <code className="block text-xs text-slate-800 break-all">
              {queryUrl || 'https://<tu-proyecto>.supabase.co/functions/v1/query'}
            </code>
          </div>
        </div>
      </section>

      {/* Cuenta y sesión */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Sesión actual</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {user?.email ?? '—'} · Zona horaria: Europe/Madrid
          </p>
        </div>

        <button
          type="button"
          onClick={() => setLogoutConfirm(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesión</span>
        </button>
      </section>

      <ConfirmDialog
        open={Boolean(pendingBackup)}
        title="Confirmar importación"
        message={
          pendingBackup
            ? `Se importarán ${pendingBackup.categories.length} categorías, ${pendingBackup.batches.length} lotes y ${pendingBackup.events.length} eventos. Los registros existentes con el mismo ID no se duplicarán.`
            : ''
        }
        confirmLabel="Importar copia"
        danger={false}
        loading={importing}
        onCancel={() => setPendingBackup(null)}
        onConfirm={() => void handleConfirmImport()}
      />

      <ConfirmDialog
        open={logoutConfirm}
        title="Cerrar sesión"
        message="¿Seguro que quieres cerrar sesión en este dispositivo?"
        confirmLabel="Cerrar sesión"
        danger={false}
        onCancel={() => setLogoutConfirm(false)}
        onConfirm={async () => {
          setLogoutConfirm(false);
          await signOut();
        }}
      />
    </div>
  );
}
