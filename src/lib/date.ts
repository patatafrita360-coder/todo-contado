export const APP_TIMEZONE = 'Europe/Madrid';

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const MONTH_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export const WEEKDAYS_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function getTodayMadrid(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getYesterdayMadrid(now: Date = new Date()): string {
  return addDays(getTodayMadrid(now), -1);
}

export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, delta: number): string {
  const dt = parseIsoDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return toIsoDateUtc(dt);
}

export function daysBetweenInclusive(fromDate: string, toDate: string): string[] {
  if (fromDate > toDate) return [];
  const dates: string[] = [];
  let cursor = fromDate;
  while (cursor <= toDate) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getMonthRange(year: number, month: number): { from: string; to: string } {
  const m = String(month).padStart(2, '0');
  const last = String(getDaysInMonth(year, month)).padStart(2, '0');
  return {
    from: `${year}-${m}-01`,
    to: `${year}-${m}-${last}`,
  };
}

export function getYearRange(year: number): { from: string; to: string } {
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
  };
}

/**
 * Devuelve una matriz de semanas (Lun..Dom) para el calendario mensual.
 * Cada celda es YYYY-MM-DD o null para huecos fuera del mes.
 */
export function getMonthMatrix(year: number, month: number): Array<Array<string | null>> {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const totalDays = getDaysInMonth(year, month);
  // getUTCDay: 0=Dom..6=Sáb -> convertir a 0=Lun..6=Dom
  const startOffset = (firstDay.getUTCDay() + 6) % 7;

  const weeks: Array<Array<string | null>> = [];
  let week: Array<string | null> = Array(startOffset).fill(null);

  for (let day = 1; day <= totalDays; day++) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    week.push(iso);
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }

  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }

  return weeks;
}

export function formatDateLongEs(dateStr: string): string {
  const dt = parseIsoDate(dateStr);
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatDateShortEs(dateStr: string): string {
  const dt = parseIsoDate(dateStr);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatRelativeDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Hoy';
  if (dateStr === addDays(todayStr, -1)) return 'Ayer';
  if (dateStr === addDays(todayStr, 1)) return 'Mañana';
  return formatDateShortEs(dateStr);
}

export function formatNumberEs(value: number, maxDecimals = 2): string {
  return new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function slugifyName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
