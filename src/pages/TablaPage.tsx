import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { addDays, formatNumberEs, getYearRange } from '../lib/date';
import { buildPivotTable, exportPivotToCsv } from '../lib/stats';

function downloadTextFile(filename: string, content: string, mimeType: string) {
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

export function TablaPage() {
  const { today, activeCategories, dailyTotals } = useApp();

  const [fromDate, setFromDate] = useState(() => addDays(today, -29));
  const [toDate, setToDate] = useState(today);
  const [groupFilter, setGroupFilter] = useState('all');
  const [hideEmptyDays, setHideEmptyDays] = useState(true);
  const [hideEmptyCats, setHideEmptyCats] = useState(false);

  const groups = useMemo(
    () => Array.from(new Set(activeCategories.map((c) => c.group_name))).sort((a, b) => a.localeCompare(b, 'es')),
    [activeCategories]
  );

  const pivot = useMemo(
    () =>
      buildPivotTable(dailyTotals, activeCategories, {
        fromDate,
        toDate,
        group: groupFilter,
        hideEmptyDays,
        hideEmptyCategories: hideEmptyCats,
      }),
    [dailyTotals, activeCategories, fromDate, toDate, groupFilter, hideEmptyDays, hideEmptyCats]
  );

  function handleExportCsv() {
    const csv = exportPivotToCsv(pivot);
    downloadTextFile(
      `todo-contado-pivote-${fromDate}_a_${toDate}.csv`,
      csv,
      'text/csv;charset=utf-8;'
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tabla pivote</h1>
          <p className="text-sm text-slate-500">
            Una fila por día y una columna por categoría, lista para exportar a CSV o Excel.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 shrink-0 shadow-xs"
        >
          <Download className="h-4 w-4" />
          <span>Exportar CSV</span>
        </button>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Desde</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => e.target.value && setFromDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Hasta</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => e.target.value && setToDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Grupo</label>
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">Todos los grupos</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFromDate(addDays(today, -6));
                setToDate(today);
              }}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Últimos 7 días
            </button>
            <button
              type="button"
              onClick={() => {
                setFromDate(addDays(today, -29));
                setToDate(today);
              }}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Últimos 30 días
            </button>
            <button
              type="button"
              onClick={() => {
                const yr = getYearRange(Number(today.slice(0, 4)));
                setFromDate(yr.from);
                setToDate(today);
              }}
              className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              Todo el año
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hideEmptyDays}
                onChange={(e) => setHideEmptyDays(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Ocultar días vacíos
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={hideEmptyCats}
                onChange={(e) => setHideEmptyCats(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Ocultar columnas vacías
            </label>
          </div>
        </div>
      </div>

      {/* Tabla */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        {pivot.categories.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No hay categorías para mostrar con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[65vh] thin-scroll">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 z-20 bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="sticky left-0 z-30 bg-slate-50 px-3 py-3 font-semibold text-slate-700 border-r border-slate-200 whitespace-nowrap">
                    Fecha
                  </th>
                  {pivot.categories.map((cat) => (
                    <th
                      key={cat.id}
                      className="px-3 py-2.5 font-semibold text-slate-700 whitespace-nowrap text-right border-r border-slate-100 last:border-r-0"
                    >
                      <div>{cat.name}</div>
                      <div className="text-[10px] font-normal text-slate-400">{cat.unit}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pivot.dates.length === 0 ? (
                  <tr>
                    <td
                      colSpan={pivot.categories.length + 1}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      No hay filas con datos en el rango seleccionado.
                    </td>
                  </tr>
                ) : (
                  pivot.dates.map((date) => {
                    const row = pivot.cells[date] ?? {};
                    return (
                      <tr key={date} className="hover:bg-slate-50">
                        <td className="sticky left-0 z-10 bg-white px-3 py-2 font-mono font-medium text-slate-800 border-r border-slate-200 whitespace-nowrap">
                          {date}
                        </td>
                        {pivot.categories.map((cat) => {
                          const cell = row[cat.id];
                          return (
                            <td
                              key={cat.id}
                              className={`px-3 py-2 text-right whitespace-nowrap border-r border-slate-50 last:border-r-0 ${
                                cell?.hasValue ? 'font-semibold text-slate-900 bg-indigo-50/35' : 'text-slate-300'
                              }`}
                            >
                              {cell?.display || '·'}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot className="bg-slate-50 border-t-2 border-slate-200 font-semibold">
                <tr>
                  <td className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-slate-900 border-r border-slate-200">
                    TOTAL
                  </td>
                  {pivot.categories.map((cat) => {
                    const ct = pivot.columnTotals[cat.id];
                    return (
                      <td
                        key={cat.id}
                        className="px-3 py-2.5 text-right text-slate-900 whitespace-nowrap border-r border-slate-100 last:border-r-0"
                      >
                        {cat.type === 'text'
                          ? `${ct?.daysWithValue ?? 0} d`
                          : formatNumberEs(ct?.totalQuantity ?? 0)}
                      </td>
                    );
                  })}
                </tr>
                <tr className="bg-slate-100/70">
                  <td className="sticky left-0 z-10 bg-slate-100/70 px-3 py-2 text-indigo-700 border-r border-slate-200 whitespace-nowrap">
                    Días &gt; 0
                  </td>
                  {pivot.categories.map((cat) => {
                    const ct = pivot.columnTotals[cat.id];
                    return (
                      <td
                        key={cat.id}
                        className="px-3 py-2 text-right text-indigo-700 whitespace-nowrap border-r border-slate-100 last:border-r-0"
                      >
                        {ct?.daysWithValue ?? 0}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
