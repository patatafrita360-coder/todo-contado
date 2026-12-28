import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Minus, Plus, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNumberEs, getYesterdayMadrid } from '../lib/date';
import type { Category } from '../types/domain';
import { CategoryIcon } from '../components/CategoryIcon';
import { CategoryModal } from '../components/CategoryModal';

export function AnadirPage() {
  const {
    today,
    activeCategories,
    events,
    dailyTotals,
    addManualEntry,
    createNewCategory,
  } = useApp();

  const [searchParams] = useSearchParams();
  const initialDate = searchParams.get('fecha') || today;

  const [entryDate, setEntryDate] = useState(initialDate);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const yesterday = useMemo(() => getYesterdayMadrid(), []);

  const groups = useMemo(
    () => Array.from(new Set(activeCategories.map((c) => c.group_name))).sort((a, b) => a.localeCompare(b, 'es')),
    [activeCategories]
  );

  const dayMap = useMemo(() => {
    const map = new Map<string, { total: number | null; text: string }>();
    for (const d of dailyTotals) {
      if (d.entry_date === entryDate) {
        map.set(d.category_id, { total: d.total_quantity, text: d.text_summary });
      }
    }
    return map;
  }, [dailyTotals, entryDate]);

  // Sugerencias rápidas para categorías de texto
  const textSuggestions = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ev of events) {
      if (ev.deleted_at || !ev.value_text?.trim()) continue;
      const val = ev.value_text.trim().toLowerCase();
      const arr = map.get(ev.category_id) ?? [];
      if (!arr.includes(val) && arr.length < 6) {
        arr.push(val);
        map.set(ev.category_id, arr);
      }
    }
    return map;
  }, [events]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeCategories.filter((c) => {
      if (groupFilter !== 'all' && c.group_name !== groupFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        c.group_name.toLowerCase().includes(q)
      );
    });
  }, [activeCategories, groupFilter, query]);

  const hasExactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return activeCategories.some((c) => c.name.toLowerCase() === q);
  }, [activeCategories, query]);

  async function submitNumeric(cat: Category, qty: number) {
    setBusyId(cat.id);
    try {
      await addManualEntry({
        category: cat,
        entryDate,
        quantity: qty,
        note: notes[cat.id]?.trim() || null,
      });
      setCustomValues((prev) => ({ ...prev, [cat.id]: '' }));
      setNotes((prev) => ({ ...prev, [cat.id]: '' }));
    } finally {
      setBusyId(null);
    }
  }

  async function submitText(cat: Category, value: string) {
    const trimmed = value.trim();
    if (!trimmed) return;
    setBusyId(cat.id);
    try {
      await addManualEntry({
        category: cat,
        entryDate,
        quantity: null,
        valueText: trimmed,
        note: notes[cat.id]?.trim() || null,
      });
      setCustomValues((prev) => ({ ...prev, [cat.id]: '' }));
      setNotes((prev) => ({ ...prev, [cat.id]: '' }));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Añadir datos</h1>
          <p className="text-sm text-slate-500">
            Respaldo manual rápido: suma, resta, corrige valores diarios o crea categorías al vuelo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva categoría</span>
        </button>
      </div>

      {/* Controles de fecha y búsqueda */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar categoría (ej. cerveza, pasos, metro, color...)"
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEntryDate(yesterday)}
              className={`rounded-xl px-3 py-2.5 text-xs font-semibold border transition-colors ${
                entryDate === yesterday
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Ayer
            </button>
            <button
              type="button"
              onClick={() => setEntryDate(today)}
              className={`rounded-xl px-3 py-2.5 text-xs font-semibold border transition-colors ${
                entryDate === today
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Hoy
            </button>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => e.target.value && setEntryDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700"
            />
          </div>
        </div>

        {/* Filtros por grupo */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 thin-scroll">
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              groupFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todos ({activeCategories.length})
          </button>
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                groupFilter === g
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* CTA para crear categoría si no existe */}
      {query.trim() && !hasExactMatch && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 flex items-center justify-between gap-3">
          <p className="text-sm text-indigo-900">
            ¿Quieres crear la categoría <strong>«{query.trim()}»</strong> sobre la marcha?
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Crear «{query.trim()}»
          </button>
        </div>
      )}

      {/* Tarjetas de categorías */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((cat) => {
          const current = dayMap.get(cat.id);
          const isBusy = busyId === cat.id;
          const draft = customValues[cat.id] ?? '';
          const suggestions = textSuggestions.get(cat.id) ?? [];

          return (
            <div
              key={cat.id}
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
                    <h3 className="font-semibold text-slate-900 truncate">{cat.name}</h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span>{cat.group_name}</span>
                      <span>·</span>
                      <span>{cat.unit}</span>
                      {cat.mode === 'daily_value' && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Valor diario
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">Ese día</p>
                  <p className="text-sm font-bold text-slate-900">
                    {cat.type === 'text'
                      ? current?.text || '—'
                      : current?.total !== null && current?.total !== undefined
                        ? formatNumberEs(current.total)
                        : '0'}
                  </p>
                </div>
              </div>

              {cat.type === 'text' ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setCustomValues((prev) => ({ ...prev, [cat.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draft.trim()) {
                          void submitText(cat, draft);
                        }
                      }}
                      placeholder="Ej. rojo, azul, negro..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !draft.trim()}
                      onClick={() => void submitText(cat, draft)}
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                    >
                      Guardar
                    </button>
                  </div>
                  {suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void submitText(cat, s)}
                          className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : cat.type === 'boolean' ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void submitNumeric(cat, 1)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" /> Sí (1)
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void submitNumeric(cat, 0)}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    No (0)
                  </button>
                </div>
              ) : cat.mode === 'daily_value' ? (
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="any"
                    value={draft}
                    onChange={(e) =>
                      setCustomValues((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      const val = Number(draft.replace(',', '.'));
                      if (e.key === 'Enter' && Number.isFinite(val)) {
                        void submitNumeric(cat, val);
                      }
                    }}
                    placeholder={`Total del día (${cat.unit})`}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !draft.trim() || !Number.isFinite(Number(draft.replace(',', '.')))}
                    onClick={() => void submitNumeric(cat, Number(draft.replace(',', '.')))}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    Fijar
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void submitNumeric(cat, -1)}
                      className="flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Minus className="h-3.5 w-3.5" /> 1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void submitNumeric(cat, 1)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> 1
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void submitNumeric(cat, 5)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-indigo-50 border border-indigo-200 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> 5
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      value={draft}
                      onChange={(e) =>
                        setCustomValues((prev) => ({ ...prev, [cat.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        const val = Number(draft.replace(',', '.'));
                        if (e.key === 'Enter' && draft.trim() && Number.isFinite(val)) {
                          void submitNumeric(cat, val);
                        }
                      }}
                      placeholder={`Cantidad (${cat.unit})`}
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !draft.trim() || !Number.isFinite(Number(draft.replace(',', '.')))}
                      onClick={() => void submitNumeric(cat, Number(draft.replace(',', '.')))}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                    >
                      Añadir
                    </button>
                  </div>
                </div>
              )}

              <input
                type="text"
                value={notes[cat.id] ?? ''}
                onChange={(e) => setNotes((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                placeholder="Nota opcional..."
                className="w-full rounded-lg border border-transparent bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 focus:border-slate-300 focus:bg-white focus:outline-none"
              />
            </div>
          );
        })}
      </div>

      <CategoryModal
        open={modalOpen}
        initialName={query.trim()}
        existingGroups={groups}
        onClose={() => setModalOpen(false)}
        onSave={async (input) => {
          await createNewCategory(input);
          setQuery('');
        }}
      />
    </div>
  );
}
