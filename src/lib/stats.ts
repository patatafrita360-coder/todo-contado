import type {
  Category,
  CategoryStats,
  DailyCategoryTotal,
  EventRow,
  MonthlyPoint,
  PivotTableData,
  PivotTableOptions,
  TextBreakdownItem,
} from '../types/domain';
import {
  MONTH_SHORT_ES,
  addDays,
  daysBetweenInclusive,
  formatNumberEs,
  getDaysInMonth,
  getMonthRange,
  getYearRange,
} from './date';

export function computeDailyTotals(
  events: EventRow[],
  categories: Category[]
): DailyCategoryTotal[] {
  const catMap = new Map<string, Category>();
  for (const c of categories) catMap.set(c.id, c);

  const buckets = new Map<
    string,
    {
      entry_date: string;
      category: Category;
      sum: number;
      hasNumeric: boolean;
      textSet: Set<string>;
      events_count: number;
    }
  >();

  for (const ev of events) {
    if (ev.deleted_at) continue;
    const category = catMap.get(ev.category_id);
    if (!category) continue;

    const key = `${ev.entry_date}::${ev.category_id}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        entry_date: ev.entry_date,
        category,
        sum: 0,
        hasNumeric: false,
        textSet: new Set<string>(),
        events_count: 0,
      };
      buckets.set(key, bucket);
    }

    bucket.events_count += 1;
    if (ev.quantity !== null && ev.quantity !== undefined && Number.isFinite(Number(ev.quantity))) {
      bucket.sum += Number(ev.quantity);
      bucket.hasNumeric = true;
    }
    if (ev.value_text && ev.value_text.trim()) {
      bucket.textSet.add(ev.value_text.trim());
    }
  }

  const results: DailyCategoryTotal[] = [];
  for (const b of buckets.values()) {
    const textValues = Array.from(b.textSet).sort((a, bVal) => a.localeCompare(bVal, 'es'));
    const isText = b.category.type === 'text';
    const totalQuantity = isText ? null : Math.round(b.sum * 10000) / 10000;
    const hasValue = isText ? textValues.length > 0 : (totalQuantity ?? 0) > 0;

    results.push({
      entry_date: b.entry_date,
      category_id: b.category.id,
      category_slug: b.category.slug,
      category_name: b.category.name,
      group_name: b.category.group_name,
      type: b.category.type,
      unit: b.category.unit,
      mode: b.category.mode,
      color: b.category.color,
      icon: b.category.icon,
      total_quantity: totalQuantity,
      text_values: textValues,
      text_summary: textValues.join(', '),
      events_count: b.events_count,
      has_value: hasValue,
    });
  }

  return results.sort((a, b) => {
    if (a.entry_date !== b.entry_date) return b.entry_date.localeCompare(a.entry_date);
    return a.category_name.localeCompare(b.category_name, 'es');
  });
}

function computeTextBreakdown(
  events: EventRow[],
  categoryId: string,
  fromDate: string,
  toDate: string
): TextBreakdownItem[] {
  const map = new Map<string, { label: string; occurrences: number; days: Set<string> }>();
  for (const ev of events) {
    if (ev.deleted_at) continue;
    if (ev.category_id !== categoryId) continue;
    if (ev.entry_date < fromDate || ev.entry_date > toDate) continue;
    const trimmed = ev.value_text?.trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    let entry = map.get(norm);
    if (!entry) {
      entry = { label: norm, occurrences: 0, days: new Set() };
      map.set(norm, entry);
    }
    entry.occurrences += 1;
    entry.days.add(ev.entry_date);
  }
  return Array.from(map.values())
    .map((v) => ({
      value_text: v.label,
      occurrences: v.occurrences,
      days_with_value: v.days.size,
    }))
    .sort((a, b) => b.occurrences - a.occurrences || a.value_text.localeCompare(b.value_text, 'es'));
}

export function computeCategoryStats(
  category: Category,
  dailyTotals: DailyCategoryTotal[],
  events: EventRow[],
  year: number,
  month: number,
  referenceDate: string
): CategoryStats {
  const { from: yearFrom, to: yearTo } = getYearRange(year);
  const { from: monthFrom, to: monthTo } = getMonthRange(year, month);

  const catYearDays = dailyTotals.filter(
    (d) =>
      d.category_id === category.id &&
      d.entry_date >= yearFrom &&
      d.entry_date <= yearTo
  );
  const catMonthDays = catYearDays.filter(
    (d) => d.entry_date >= monthFrom && d.entry_date <= monthTo
  );

  const activeYearDates = catYearDays
    .filter((d) => d.has_value)
    .map((d) => d.entry_date)
    .sort();
  const activeDateSet = new Set(activeYearDates);

  const daysWithValueYear = activeDateSet.size;
  const daysWithValueMonth = catMonthDays.filter((d) => d.has_value).length;

  const yearTotal =
    category.type === 'text'
      ? daysWithValueYear
      : Math.round(
          catYearDays.reduce((acc, d) => acc + (d.total_quantity ?? 0), 0) * 100
        ) / 100;

  const monthTotal =
    category.type === 'text'
      ? daysWithValueMonth
      : Math.round(
          catMonthDays.reduce((acc, d) => acc + (d.total_quantity ?? 0), 0) * 100
        ) / 100;

  const totalDaysInYear = getDaysInMonth(year, 2) === 29 ? 366 : 365;
  const refYear = Number(referenceDate.slice(0, 4));
  const refMonth = Number(referenceDate.slice(5, 7));

  let elapsedDaysYear = totalDaysInYear;
  if (year === refYear) {
    elapsedDaysYear = Math.max(1, daysBetweenInclusive(yearFrom, referenceDate).length);
  } else if (year > refYear) {
    elapsedDaysYear = 0;
  }

  const totalDaysInMonth = getDaysInMonth(year, month);
  let elapsedDaysMonth = totalDaysInMonth;
  if (year === refYear && month === refMonth) {
    elapsedDaysMonth = Math.max(1, daysBetweenInclusive(monthFrom, referenceDate).length);
  } else if (year > refYear || (year === refYear && month > refMonth)) {
    elapsedDaysMonth = 0;
  }

  const percentDaysYear =
    elapsedDaysYear > 0 ? Math.round((daysWithValueYear / elapsedDaysYear) * 1000) / 10 : 0;
  const percentDaysMonth =
    elapsedDaysMonth > 0 ? Math.round((daysWithValueMonth / elapsedDaysMonth) * 1000) / 10 : 0;

  const avgPerDayYear =
    elapsedDaysYear > 0 ? Math.round((yearTotal / elapsedDaysYear) * 100) / 100 : 0;
  const avgPerActiveDayYear =
    daysWithValueYear > 0 ? Math.round((yearTotal / daysWithValueYear) * 100) / 100 : 0;
  const avgPerWeekYear =
    elapsedDaysYear > 0 ? Math.round((yearTotal / (elapsedDaysYear / 7)) * 100) / 100 : 0;
  const elapsedMonths =
    year === refYear ? Math.max(1, refMonth) : year > refYear ? 0 : 12;
  const avgPerMonthYear =
    elapsedMonths > 0 ? Math.round((yearTotal / elapsedMonths) * 100) / 100 : 0;

  // Mejor racha del año
  let bestStreak = 0;
  let running = 0;
  let prev: string | null = null;
  for (const dateStr of activeYearDates) {
    if (prev && addDays(prev, 1) === dateStr) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > bestStreak) bestStreak = running;
    prev = dateStr;
  }

  // Racha actual (hasta referenceDate si es del mismo año, o último día del año)
  let currentStreak = 0;
  const streakAnchor = year === refYear ? referenceDate : year < refYear ? yearTo : '';
  if (streakAnchor) {
    let cursor = activeDateSet.has(streakAnchor)
      ? streakAnchor
      : addDays(streakAnchor, -1);
    while (cursor >= yearFrom && activeDateSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }
  }

  // Mejor día
  let bestDay: { date: string; value: number } | null = null;
  if (category.type !== 'text') {
    for (const d of catYearDays) {
      const val = d.total_quantity ?? 0;
      if (val <= 0) continue;
      if (!bestDay || val > bestDay.value || (val === bestDay.value && d.entry_date > bestDay.date)) {
        bestDay = { date: d.entry_date, value: val };
      }
    }
  }

  // Serie mensual (12 meses)
  const monthlySeries: MonthlyPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const { from: mFrom, to: mTo } = getMonthRange(year, m);
    const items = catYearDays.filter((d) => d.entry_date >= mFrom && d.entry_date <= mTo);
    const active = items.filter((d) => d.has_value).length;
    const total =
      category.type === 'text'
        ? active
        : Math.round(items.reduce((acc, d) => acc + (d.total_quantity ?? 0), 0) * 100) / 100;
    return {
      month: m,
      label: MONTH_SHORT_ES[idx],
      total_quantity: total,
      days_with_value: active,
    };
  });

  const textBreakdownYear =
    category.type === 'text'
      ? computeTextBreakdown(events, category.id, yearFrom, yearTo)
      : [];
  const textBreakdownMonth =
    category.type === 'text'
      ? computeTextBreakdown(events, category.id, monthFrom, monthTo)
      : [];

  return {
    category,
    year,
    month,
    yearTotal,
    monthTotal,
    daysWithValueYear,
    daysWithValueMonth,
    elapsedDaysYear,
    elapsedDaysMonth,
    percentDaysYear,
    percentDaysMonth,
    avgPerDayYear,
    avgPerActiveDayYear,
    avgPerWeekYear,
    avgPerMonthYear,
    currentStreak,
    bestStreak,
    bestDay,
    monthlySeries,
    textBreakdownYear,
    textBreakdownMonth,
  };
}

export function buildPivotTable(
  dailyTotals: DailyCategoryTotal[],
  categories: Category[],
  options: PivotTableOptions
): PivotTableData {
  const filteredCats = categories
    .filter((c) => !c.archived)
    .filter((c) => !options.group || options.group === 'all' || c.group_name === options.group)
    .sort((a, b) => {
      if (a.group_name !== b.group_name) return a.group_name.localeCompare(b.group_name, 'es');
      return a.name.localeCompare(b.name, 'es');
    });

  const allDates = daysBetweenInclusive(options.fromDate, options.toDate).reverse();
  const lookup = new Map<string, DailyCategoryTotal>();
  for (const d of dailyTotals) {
    if (d.entry_date >= options.fromDate && d.entry_date <= options.toDate) {
      lookup.set(`${d.entry_date}::${d.category_id}`, d);
    }
  }

  const columnTotals: PivotTableData['columnTotals'] = {};
  for (const cat of filteredCats) {
    let sum = 0;
    let daysWithValue = 0;
    for (const date of allDates) {
      const entry = lookup.get(`${date}::${cat.id}`);
      if (!entry) continue;
      if (entry.has_value) daysWithValue += 1;
      if (cat.type !== 'text' && entry.total_quantity !== null) {
        sum += entry.total_quantity;
      }
    }
    columnTotals[cat.id] = {
      totalQuantity: cat.type === 'text' ? null : Math.round(sum * 100) / 100,
      daysWithValue,
    };
  }

  const visibleCats = options.hideEmptyCategories
    ? filteredCats.filter((c) => columnTotals[c.id].daysWithValue > 0)
    : filteredCats;

  const cells: PivotTableData['cells'] = {};
  const visibleDates: string[] = [];

  for (const date of allDates) {
    let hasAny = false;
    const row: PivotTableData['cells'][string] = {};
    for (const cat of visibleCats) {
      const entry = lookup.get(`${date}::${cat.id}`);
      if (entry) {
        if (entry.has_value) hasAny = true;
        row[cat.id] = {
          display:
            cat.type === 'text'
              ? entry.text_summary
              : entry.total_quantity !== null
                ? String(entry.total_quantity)
                : '',
          numeric: entry.total_quantity,
          hasValue: entry.has_value,
        };
      } else {
        row[cat.id] = { display: '', numeric: null, hasValue: false };
      }
    }

    if (!options.hideEmptyDays || hasAny) {
      visibleDates.push(date);
      cells[date] = row;
    }
  }

  return {
    dates: visibleDates,
    categories: visibleCats,
    cells,
    columnTotals,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportPivotToCsv(pivot: PivotTableData): string {
  const headers = [
    'fecha',
    ...pivot.categories.map((c) => `${c.name} (${c.unit})`),
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const date of pivot.dates) {
    const row = pivot.cells[date] ?? {};
    const values = [
      date,
      ...pivot.categories.map((c) => row[c.id]?.display ?? ''),
    ];
    lines.push(values.map(escapeCsvCell).join(','));
  }

  // Fila de totales
  const totalRow = [
    'TOTAL',
    ...pivot.categories.map((c) => {
      const ct = pivot.columnTotals[c.id];
      if (!ct) return '';
      return c.type === 'text' ? `${ct.daysWithValue} días` : ct.totalQuantity ?? 0;
    }),
  ];
  lines.push(totalRow.map(escapeCsvCell).join(','));

  // Fila de días con valor > 0
  const daysRow = [
    'DIAS_CON_VALOR',
    ...pivot.categories.map((c) => pivot.columnTotals[c.id]?.daysWithValue ?? 0),
  ];
  lines.push(daysRow.map(escapeCsvCell).join(','));

  return '\uFEFF' + lines.join('\r\n');
}

export function exportEventsToCsv(events: EventRow[], categories: Category[]): string {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const headers = [
    'id',
    'entry_date',
    'category_slug',
    'category_name',
    'group_name',
    'type',
    'unit',
    'mode',
    'quantity',
    'value_text',
    'note',
    'source',
    'raw_text',
    'created_at',
    'updated_at',
    'deleted_at',
  ];

  const lines = [headers.join(',')];
  const sorted = [...events].sort((a, b) => b.entry_date.localeCompare(a.entry_date));

  for (const ev of sorted) {
    const cat = catMap.get(ev.category_id);
    const values = [
      ev.id,
      ev.entry_date,
      cat?.slug ?? '',
      cat?.name ?? '',
      cat?.group_name ?? '',
      cat?.type ?? '',
      cat?.unit ?? '',
      cat?.mode ?? '',
      ev.quantity,
      ev.value_text,
      ev.note,
      ev.source,
      ev.raw_text,
      ev.created_at,
      ev.updated_at,
      ev.deleted_at,
    ];
    lines.push(values.map(escapeCsvCell).join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function formatCategoryValue(value: number | null, category: Category): string {
  if (value === null) return '—';
  if (category.type === 'money') return `${formatNumberEs(value, 2)} €`;
  if (category.type === 'duration') return `${formatNumberEs(value, 2)} ${category.unit}`;
  if (category.type === 'boolean') return value > 0 ? 'Sí' : 'No';
  return `${formatNumberEs(value, 2)} ${category.unit}`;
}
