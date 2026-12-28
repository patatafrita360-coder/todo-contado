import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, Trophy } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MONTH_NAMES_ES,
  formatDateShortEs,
  formatNumberEs,
} from '../lib/date';
import { computeCategoryStats } from '../lib/stats';
import { CategoryIcon } from '../components/CategoryIcon';

export function EstadisticasPage() {
  const { today, activeCategories, dailyTotals, events } = useApp();

  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));

  const [year, setYear] = useState(currentYear);
  const [month, setMonth] = useState(currentMonth);
  const [mode, setMode] = useState<'single' | 'overview'>('single');
  const [selectedCatId, setSelectedCatId] = useState<string>('');

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, 2027]);
    for (const d of dailyTotals) years.add(Number(d.entry_date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b - a);
  }, [dailyTotals, currentYear]);

  const selectedCategory = useMemo(() => {
    if (selectedCatId) {
      return activeCategories.find((c) => c.id === selectedCatId) ?? activeCategories[0] ?? null;
    }
    return activeCategories[0] ?? null;
  }, [activeCategories, selectedCatId]);

  const stats = useMemo(() => {
    if (!selectedCategory) return null;
    return computeCategoryStats(selectedCategory, dailyTotals, events, year, month, today);
  }, [selectedCategory, dailyTotals, events, year, month, today]);

  const overviewRows = useMemo(() => {
    return activeCategories
      .map((cat) => computeCategoryStats(cat, dailyTotals, events, year, month, today))
      .sort((a, b) => b.daysWithValueYear - a.daysWithValueYear || a.category.name.localeCompare(b.category.name, 'es'));
  }, [activeCategories, dailyTotals, events, year, month, today]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Estadísticas</h1>
          <p className="text-sm text-slate-500">
            Totales, días activos, rachas, medias y comparativa mensual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'single' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Por categoría
            </button>
            <button
              type="button"
              onClick={() => setMode('overview')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'overview' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Resumen anual
            </button>
          </div>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
          >
            {MONTH_NAMES_ES.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {mode === 'single' && selectedCategory && stats ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: `${selectedCategory.color}18` }}
            >
              <CategoryIcon name={selectedCategory.icon} className="h-5 w-5" color={selectedCategory.color} />
            </div>
            <div className="flex-1 min-w-0">
              <label className="block text-[11px] font-medium text-slate-500">Categoría seleccionada</label>
              <select
                value={selectedCategory.id}
                onChange={(e) => setSelectedCatId(e.target.value)}
                className="w-full sm:w-auto font-bold text-slate-900 bg-transparent focus:outline-none text-base"
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.group_name} · {c.name} ({c.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tarjetas KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Total {year}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {formatNumberEs(stats.yearTotal)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  {selectedCategory.type === 'text' ? 'días' : selectedCategory.unit}
                </span>
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">{MONTH_NAMES_ES[month - 1]}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {formatNumberEs(stats.monthTotal)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  {selectedCategory.type === 'text' ? 'días' : selectedCategory.unit}
                </span>
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Días con valor ({year})</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {stats.daysWithValueYear}{' '}
                <span className="text-sm font-medium text-slate-500">
                  ({stats.percentDaysYear}%)
                </span>
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Mes: {stats.daysWithValueMonth} días ({stats.percentDaysMonth}%)
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Rachas</p>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="inline-flex items-center gap-1 text-xl font-bold text-orange-600">
                  <Flame className="h-4 w-4" /> {stats.currentStreak}
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600">
                  <Trophy className="h-3.5 w-3.5 text-amber-500" /> Máx: {stats.bestStreak}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">Días consecutivos</p>
            </div>
          </div>

          {/* Medias y mejor día */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500">Media / día ({year})</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatNumberEs(stats.avgPerDayYear)}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500">Media / semana</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatNumberEs(stats.avgPerWeekYear)}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500">Media / mes</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatNumberEs(stats.avgPerMonthYear)}</p>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <p className="text-xs text-slate-500">Mejor día</p>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {stats.bestDay ? formatNumberEs(stats.bestDay.value) : '—'}
              </p>
              {stats.bestDay && (
                <p className="text-[11px] text-slate-400">{formatDateShortEs(stats.bestDay.date)}</p>
              )}
            </div>
          </div>

          {/* Gráfica comparativa mensual */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Comparativa entre meses ({year})
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.monthlySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(value: number) => [
                      `${formatNumberEs(value)} ${selectedCategory.type === 'text' ? 'días' : selectedCategory.unit}`,
                      selectedCategory.name,
                    ]}
                  />
                  <Bar
                    dataKey="total_quantity"
                    fill={selectedCategory.color}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Desglose de valores de texto (ej. color de ropa) */}
          {selectedCategory.type === 'text' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Valores más frecuentes ({year})
              </h2>
              {stats.textBreakdownYear.length === 0 ? (
                <p className="text-sm text-slate-500">Sin valores de texto registrados en {year}.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.textBreakdownYear.slice(0, 12)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                      <YAxis type="category" dataKey="value_text" width={90} tick={{ fontSize: 12, fill: '#334155' }} />
                      <Tooltip formatter={(value: number) => [`${value} veces`, 'Frecuencia']} />
                      <Bar dataKey="occurrences" fill={selectedCategory.color} radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Categoría</th>
                  <th className="px-4 py-3">Grupo</th>
                  <th className="px-4 py-3 text-right">Total {year}</th>
                  <th className="px-4 py-3 text-right">Total {MONTH_NAMES_ES[month - 1]}</th>
                  <th className="px-4 py-3 text-right">Días &gt; 0</th>
                  <th className="px-4 py-3 text-right">% días</th>
                  <th className="px-4 py-3 text-right">Mejor racha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overviewRows.map((row) => (
                  <tr
                    key={row.category.id}
                    onClick={() => {
                      setSelectedCatId(row.category.id);
                      setMode('single');
                    }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <CategoryIcon name={row.category.icon} className="h-4 w-4" color={row.category.color} />
                        <span>{row.category.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.category.group_name}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatNumberEs(row.yearTotal)}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        {row.category.type === 'text' ? 'días' : row.category.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">
                      {formatNumberEs(row.monthTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-indigo-600">
                      {row.daysWithValueYear}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{row.percentDaysYear}%</td>
                    <td className="px-4 py-3 text-right text-slate-600">{row.bestStreak} d</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
