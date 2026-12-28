import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Mic,
  Minus,
  Pencil,
  Plus,
  PlusCircle,
  Trash2,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  addDays,
  formatDateLongEs,
  formatNumberEs,
  formatRelativeDayLabel,
} from '../lib/date';
import type { Category, EventRow } from '../types/domain';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventEditModal } from '../components/EventEditModal';

export function HoyPage() {
  const {
    today,
    categories,
    events,
    dailyTotals,
    addManualEntry,
    editEvent,
    deleteEvent,
    dataLoading,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(today);
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<EventRow | null>(null);
  const [dailyDrafts, setDailyDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const dayTotals = useMemo(
    () =>
      dailyTotals
        .filter((d) => d.entry_date === selectedDate)
        .sort((a, b) => a.group_name.localeCompare(b.group_name, 'es') || a.category_name.localeCompare(b.category_name, 'es')),
    [dailyTotals, selectedDate]
  );

  const dayEvents = useMemo(
    () =>
      events
        .filter((e) => e.entry_date === selectedDate && !e.deleted_at)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [events, selectedDate]
  );

  const museCount = dayEvents.filter((e) => e.source === 'muse_audio').length;
  const activeCatCount = dayTotals.filter((d) => d.has_value).length;

  async function handleQuickDelta(cat: Category, delta: number) {
    setBusyId(cat.id);
    try {
      await addManualEntry({
        category: cat,
        entryDate: selectedDate,
        quantity: delta,
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDailySet(cat: Category, currentValue: number | null) {
    const raw = dailyDrafts[cat.id] ?? (currentValue !== null ? String(currentValue) : '');
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;
    setBusyId(cat.id);
    try {
      await addManualEntry({
        category: cat,
        entryDate: selectedDate,
        quantity: parsed,
      });
      setDailyDrafts((prev) => {
        const next = { ...prev };
        delete next[cat.id];
        return next;
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabecera con selector de fecha */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 capitalize">
            {formatRelativeDayLabel(selectedDate, today)}
          </h1>
          <p className="text-sm text-slate-500 capitalize mt-0.5">
            {formatDateLongEs(selectedDate)}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, -1))}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Día anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDays(d, 1))}
            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Día siguiente"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              Hoy
            </button>
          )}
        </div>
      </div>

      {/* KPIs resumen del día */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Categorías activas</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{activeCatCount}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Entradas del día</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{dayEvents.length}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Vía Muse</p>
          <p className="mt-1 text-2xl font-bold text-indigo-600">{museCount}</p>
        </div>
        <Link
          to={`/anadir?fecha=${selectedDate}`}
          className="flex flex-col items-center justify-center rounded-2xl bg-indigo-600 text-white p-4 shadow-sm hover:bg-indigo-700 transition-colors"
        >
          <PlusCircle className="h-6 w-6 mb-1" />
          <span className="text-sm font-semibold">Añadir dato</span>
        </Link>
      </div>

      {/* Categorías registradas en el día */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Resumen por categoría</h2>
          <Link to={`/anadir?fecha=${selectedDate}`} className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
            Ver todas →
          </Link>
        </div>

        {dataLoading && dayTotals.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
            Cargando datos...
          </div>
        ) : dayTotals.length === 0 ? (
          <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              Aún no hay datos registrados para esta fecha.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mándale un audio a Muse o añade un registro manualmente.
            </p>
            <Link
              to={`/anadir?fecha=${selectedDate}`}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Añadir primer dato</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {dayTotals.map((item) => {
              const cat = catMap.get(item.category_id);
              if (!cat) return null;
              const isBusy = busyId === cat.id;

              return (
                <div
                  key={item.category_id}
                  className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${cat.color}18` }}
                      >
                        <CategoryIcon name={cat.icon} className="h-5 w-5" color={cat.color} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{cat.name}</p>
                        <p className="text-xs text-slate-500">{cat.group_name}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {cat.type === 'text' ? (
                        <span className="inline-block rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-800 max-w-[120px] truncate">
                          {item.text_summary || '—'}
                        </span>
                      ) : (
                        <>
                          <p className="text-xl font-bold text-slate-900">
                            {formatNumberEs(item.total_quantity ?? 0)}
                          </p>
                          <p className="text-[11px] text-slate-500">{cat.unit}</p>
                        </>
                      )}
                    </div>
                  </div>

                  {cat.type !== 'text' && cat.mode === 'increment' && (
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickDelta(cat, -1)}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Minus className="h-3.5 w-3.5" />
                        <span>1</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleQuickDelta(cat, 1)}
                        className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>1</span>
                      </button>
                    </div>
                  )}

                  {cat.type !== 'text' && cat.mode === 'daily_value' && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <input
                        type="number"
                        step="any"
                        placeholder={String(item.total_quantity ?? 0)}
                        value={dailyDrafts[cat.id] ?? ''}
                        onChange={(e) =>
                          setDailyDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(dailyDrafts[cat.id] ?? '').trim()}
                        onClick={() => void handleDailySet(cat, item.total_quantity)}
                        className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        Corregir
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Movimientos recientes del día */}
      {dayEvents.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Entradas detalladas</h2>
          <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-xs">
            {dayEvents.map((ev) => {
              const cat = catMap.get(ev.category_id);
              if (!cat) return null;
              return (
                <div key={ev.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl mt-0.5"
                      style={{ backgroundColor: `${cat.color}18` }}
                    >
                      <CategoryIcon name={cat.icon} className="h-4 w-4" color={cat.color} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">{cat.name}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">
                          {cat.type === 'text'
                            ? ev.value_text
                            : `${(ev.quantity ?? 0) > 0 && cat.mode === 'increment' ? '+' : ''}${formatNumberEs(ev.quantity ?? 0)} ${cat.unit}`}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            ev.source === 'muse_audio'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {ev.source === 'muse_audio' ? (
                            <>
                              <Mic className="h-3 w-3" /> Muse
                            </>
                          ) : (
                            <>
                              <User className="h-3 w-3" /> Manual
                            </>
                          )}
                        </span>
                      </div>
                      {ev.note && <p className="mt-1 text-xs text-slate-600">{ev.note}</p>}
                      {ev.raw_text && (
                        <p className="mt-1 text-xs text-slate-400 italic truncate max-w-xl">
                          «{ev.raw_text}»
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingEvent(ev)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEvent(ev)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      aria-label="Borrar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <EventEditModal
        event={editingEvent}
        category={editingEvent ? catMap.get(editingEvent.category_id) ?? null : null}
        onClose={() => setEditingEvent(null)}
        onSave={editEvent}
      />

      <ConfirmDialog
        open={Boolean(deletingEvent)}
        title="Borrar registro"
        message="¿Seguro que quieres borrar esta entrada? Podrás deshacerlo justo después si te equivocas."
        confirmLabel="Sí, borrar"
        onCancel={() => setDeletingEvent(null)}
        onConfirm={async () => {
          if (!deletingEvent) return;
          const target = deletingEvent;
          setDeletingEvent(null);
          await deleteEvent(target);
        }}
      />
    </div>
  );
}
