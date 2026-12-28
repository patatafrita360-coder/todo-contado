import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MONTH_NAMES_ES,
  WEEKDAYS_SHORT_ES,
  formatDateLongEs,
  formatNumberEs,
  getMonthMatrix,
} from '../lib/date';
import type { EventRow } from '../types/domain';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EventEditModal } from '../components/EventEditModal';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(79, 70, 229, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function CalendarioPage() {
  const { today, activeCategories, categories, dailyTotals, events, editEvent, deleteEvent } = useApp();

  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [month, setMonth] = useState(() => Number(today.slice(5, 7)));
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [showAllCatsInDay, setShowAllCatsInDay] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<EventRow | null>(null);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activeCategory = useMemo(() => {
    if (selectedCatId) return catMap.get(selectedCatId) ?? activeCategories[0] ?? null;
    return activeCategories[0] ?? null;
  }, [selectedCatId, catMap, activeCategories]);

  const matrix = useMemo(() => getMonthMatrix(year, month), [year, month]);

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}-`;

  const dayValueMap = useMemo(() => {
    const map = new Map<string, { numeric: number | null; text: string; hasValue: boolean }>();
    if (!activeCategory) return map;
    for (const d of dailyTotals) {
      if (d.category_id === activeCategory.id && d.entry_date.startsWith(monthPrefix)) {
        map.set(d.entry_date, {
          numeric: d.total_quantity,
          text: d.text_summary,
          hasValue: d.has_value,
        });
      }
    }
    return map;
  }, [dailyTotals, activeCategory, monthPrefix]);

  const maxNumeric = useMemo(() => {
    let max = 0;
    for (const v of dayValueMap.values()) {
      if (v.numeric !== null && v.numeric > max) max = v.numeric;
    }
    return max;
  }, [dayValueMap]);

  const dayEvents = useMemo(() => {
    return events
      .filter((e) => !e.deleted_at && e.entry_date === selectedDate)
      .filter((e) => showAllCatsInDay || !activeCategory || e.category_id === activeCategory.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [events, selectedDate, showAllCatsInDay, activeCategory]);

  const daysWithValueCount = useMemo(() => {
    let count = 0;
    for (const v of dayValueMap.values()) if (v.hasValue) count += 1;
    return count;
  }, [dayValueMap]);

  function prevMonth() {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Calendario</h1>
          <p className="text-sm text-slate-500">
            Mapa de calor mensual por categoría y detalle de cada día.
          </p>
        </div>

        <select
          value={activeCategory?.id ?? ''}
          onChange={(e) => setSelectedCatId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 shadow-xs"
        >
          {activeCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.group_name} · {c.name} ({c.unit})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Mapa de calor */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-center">
              <h2 className="text-lg font-bold text-slate-900">
                {MONTH_NAMES_ES[month - 1]} {year}
              </h2>
              {activeCategory && (
                <p className="text-xs text-slate-500">
                  {daysWithValueCount} días con dato en {activeCategory.name}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-slate-400">
            {WEEKDAYS_SHORT_ES.map((wd) => (
              <div key={wd} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {matrix.flat().map((dateStr, idx) => {
              if (!dateStr) return <div key={`empty-${idx}`} className="aspect-square" />;

              const val = dayValueMap.get(dateStr);
              const dayNum = Number(dateStr.slice(8, 10));
              const isSelected = dateStr === selectedDate;
              const isToday = dateStr === today;

              let bg = '#f8fafc';
              let textClass = 'text-slate-600';
              if (activeCategory && val?.hasValue) {
                if (activeCategory.type === 'text') {
                  bg = hexToRgba(activeCategory.color, 0.72);
                  textClass = 'text-white font-bold';
                } else {
                  const ratio = maxNumeric > 0 ? (val.numeric ?? 0) / maxNumeric : 0;
                  const alpha = 0.22 + Math.min(1, ratio) * 0.73;
                  bg = hexToRgba(activeCategory.color, alpha);
                  textClass = alpha > 0.55 ? 'text-white font-bold' : 'text-slate-900 font-semibold';
                }
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  style={{ backgroundColor: bg }}
                  className={`aspect-square rounded-xl p-1 flex flex-col items-center justify-center transition-all border ${
                    isSelected
                      ? 'border-slate-900 ring-2 ring-slate-900/20 scale-[1.03]'
                      : isToday
                        ? 'border-indigo-500'
                        : 'border-slate-200/70 hover:border-slate-400'
                  }`}
                >
                  <span className={`text-xs sm:text-sm leading-none ${textClass}`}>{dayNum}</span>
                  {val?.hasValue && (
                    <span
                      className={`mt-1 text-[9px] sm:text-[10px] leading-none truncate max-w-full ${
                        textClass.includes('text-white') ? 'text-white/95' : 'text-slate-700'
                      }`}
                    >
                      {activeCategory?.type === 'text'
                        ? val.text.slice(0, 6)
                        : formatNumberEs(val.numeric ?? 0, 1)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Leyenda de intensidad */}
          {activeCategory && (
            <div className="flex items-center justify-end gap-2 pt-2 text-[11px] text-slate-500">
              <span>Menos</span>
              {[0.12, 0.35, 0.58, 0.78, 0.95].map((alpha) => (
                <span
                  key={alpha}
                  className="h-3.5 w-3.5 rounded"
                  style={{ backgroundColor: hexToRgba(activeCategory.color, alpha) }}
                />
              ))}
              <span>Más</span>
            </div>
          )}
        </div>

        {/* Detalle del día seleccionado */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-600 uppercase tracking-wide">
              Detalle del día
            </p>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 capitalize">
              {formatDateLongEs(selectedDate)}
            </h3>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showAllCatsInDay}
                onChange={(e) => setShowAllCatsInDay(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Ver todas las categorías
            </label>
            <Link
              to={`/anadir?fecha=${selectedDate}`}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" /> Añadir
            </Link>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto max-h-96">
            {dayEvents.length === 0 ? (
              <p className="text-xs text-slate-500 rounded-xl bg-slate-50 p-4 text-center">
                Sin registros para este filtro en {selectedDate}.
              </p>
            ) : (
              dayEvents.map((ev) => {
                const cat = catMap.get(ev.category_id);
                if (!cat) return null;
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex items-start justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CategoryIcon name={cat.icon} className="h-4 w-4 mt-0.5 shrink-0" color={cat.color} />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{cat.name}</p>
                        <p className="text-sm font-bold text-slate-800">
                          {cat.type === 'text'
                            ? ev.value_text
                            : `${formatNumberEs(ev.quantity ?? 0)} ${cat.unit}`}
                        </p>
                        {ev.note && <p className="text-[11px] text-slate-500 mt-0.5">{ev.note}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingEvent(ev)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingEvent(ev)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <EventEditModal
        event={editingEvent}
        category={editingEvent ? catMap.get(editingEvent.category_id) ?? null : null}
        onClose={() => setEditingEvent(null)}
        onSave={editEvent}
      />

      <ConfirmDialog
        open={Boolean(deletingEvent)}
        title="Borrar registro"
        message="¿Seguro que quieres borrar este registro?"
        confirmLabel="Borrar"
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
