import type {
  CategoryMode,
  CategoryType,
  EventSource,
  NormalizedIngestEntry,
  NormalizedIngestRequest,
  QueryParams,
} from './types.ts';

export const VALID_TYPES: ReadonlySet<CategoryType> = new Set([
  'count',
  'quantity',
  'boolean',
  'duration',
  'money',
  'text',
]);

export const VALID_MODES: ReadonlySet<CategoryMode> = new Set([
  'increment',
  'daily_value',
]);

export const VALID_SOURCES: ReadonlySet<EventSource> = new Set([
  'muse_audio',
  'manual',
  'other',
]);

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Comparación en tiempo constante para evitar ataques de temporización sobre x-ingest-key.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

export function getHeader(
  headers: Headers | Record<string, string | undefined>,
  name: string
): string | undefined {
  if (headers instanceof Headers) {
    return headers.get(name) ?? undefined;
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

/**
 * Convierte un texto libre en español a un slug seguro en minúsculas con guiones.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Valida estrictamente una fecha ISO YYYY-MM-DD verificando que sea real en el calendario.
 */
export function isValidIsoDate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Devuelve la fecha actual en la zona horaria Europe/Madrid como YYYY-MM-DD.
 */
export function getTodayInMadrid(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: string[] };

export function validateIngestPayload(
  body: unknown
): ValidationResult<NormalizedIngestRequest> {
  const errors: string[] = [];

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      ok: false,
      errors: ['El cuerpo de la petición debe ser un objeto JSON válido.'],
    };
  }

  const obj = body as Record<string, unknown>;

  const rawKey =
    typeof obj.idempotency_key === 'string' ? obj.idempotency_key.trim() : '';
  if (!rawKey) {
    errors.push('idempotency_key es obligatorio y debe ser una cadena no vacía.');
  } else if (rawKey.length > 200) {
    errors.push('idempotency_key no puede superar los 200 caracteres.');
  }

  const rawSource =
    obj.source === undefined || obj.source === null || obj.source === ''
      ? 'muse_audio'
      : String(obj.source).trim();
  if (!VALID_SOURCES.has(rawSource as EventSource)) {
    errors.push(
      `source inválido ("${rawSource}"). Valores permitidos: muse_audio, manual, other.`
    );
  }

  let rawText: string | null = null;
  if (obj.raw_text !== undefined && obj.raw_text !== null) {
    if (typeof obj.raw_text !== 'string') {
      errors.push('raw_text debe ser una cadena de texto.');
    } else {
      rawText = obj.raw_text.trim() || null;
    }
  }

  if (!Array.isArray(obj.entries) || obj.entries.length === 0) {
    errors.push('entries debe ser un array JSON con al menos un elemento.');
    return { ok: false, errors };
  }

  if (obj.entries.length > 200) {
    errors.push('Un lote no puede contener más de 200 entradas.');
  }

  const normalizedEntries: NormalizedIngestEntry[] = [];

  obj.entries.forEach((rawEntry, index) => {
    const prefix = `entries[${index}]`;
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      errors.push(`${prefix} debe ser un objeto JSON.`);
      return;
    }

    const e = rawEntry as Record<string, unknown>;
    const date = typeof e.date === 'string' ? e.date.trim() : '';
    if (!isValidIsoDate(date)) {
      errors.push(
        `${prefix}.date inválida ("${date}"). Debe ser una fecha real en formato YYYY-MM-DD.`
      );
    }

    const rawSlug =
      typeof e.category_slug === 'string' ? e.category_slug.trim().toLowerCase() : '';
    const slug = SLUG_REGEX.test(rawSlug) ? rawSlug : '';
    if (!slug) {
      errors.push(
        `${prefix}.category_slug inválido ("${rawSlug}"). Usa minúsculas, números y guiones (ej. "horas-sueno").`
      );
    }

    let type: CategoryType | undefined;
    if (e.type !== undefined && e.type !== null && e.type !== '') {
      const t = String(e.type).trim().toLowerCase() as CategoryType;
      if (!VALID_TYPES.has(t)) {
        errors.push(
          `${prefix}.type inválido ("${String(e.type)}"). Valores permitidos: count, quantity, boolean, duration, money, text.`
        );
      } else {
        type = t;
      }
    }

    let mode: CategoryMode | undefined;
    if (e.mode !== undefined && e.mode !== null && e.mode !== '') {
      const m = String(e.mode).trim().toLowerCase() as CategoryMode;
      if (!VALID_MODES.has(m)) {
        errors.push(
          `${prefix}.mode inválido ("${String(e.mode)}"). Valores permitidos: increment, daily_value.`
        );
      } else {
        mode = m;
      }
    }

    const effectiveType: CategoryType = type ?? (e.value_text && e.quantity === undefined ? 'text' : 'count');

    let quantity: number | undefined;
    let valueText: string | undefined;

    if (e.value_text !== undefined && e.value_text !== null) {
      if (typeof e.value_text !== 'string') {
        errors.push(`${prefix}.value_text debe ser una cadena de texto.`);
      } else {
        const trimmed = e.value_text.trim();
        if (trimmed) valueText = trimmed;
      }
    }

    if (effectiveType === 'text') {
      if (!valueText) {
        errors.push(`${prefix}.value_text es obligatorio cuando type="text".`);
      }
    } else {
      if (typeof e.quantity !== 'number' || !Number.isFinite(e.quantity)) {
        errors.push(
          `${prefix}.quantity es obligatorio y debe ser un número finito para type="${effectiveType}".`
        );
      } else if (effectiveType === 'boolean' && e.quantity !== 0 && e.quantity !== 1) {
        errors.push(
          `${prefix}.quantity debe ser 0 o 1 cuando type="boolean".`
        );
      } else {
        quantity = e.quantity;
      }
    }

    const categoryName =
      typeof e.category_name === 'string' && e.category_name.trim()
        ? e.category_name.trim()
        : undefined;
    const group =
      typeof e.group === 'string' && e.group.trim()
        ? e.group.trim()
        : undefined;
    const unit =
      typeof e.unit === 'string' && e.unit.trim() ? e.unit.trim() : undefined;
    const icon =
      typeof e.icon === 'string' && e.icon.trim() ? e.icon.trim() : undefined;
    const color =
      typeof e.color === 'string' && e.color.trim() ? e.color.trim() : undefined;
    const note =
      typeof e.note === 'string' && e.note.trim() ? e.note.trim() : undefined;

    normalizedEntries.push({
      date,
      category_slug: slug,
      ...(categoryName ? { category_name: categoryName } : {}),
      ...(group ? { group } : {}),
      ...(type ? { type } : {}),
      ...(unit ? { unit } : {}),
      ...(mode ? { mode } : {}),
      ...(icon ? { icon } : {}),
      ...(color ? { color } : {}),
      ...(quantity !== undefined ? { quantity } : {}),
      ...(valueText !== undefined ? { value_text: valueText } : {}),
      ...(note ? { note } : {}),
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      idempotency_key: rawKey,
      source: rawSource as EventSource,
      raw_text: rawText,
      entries: normalizedEntries,
    },
  };
}

export function validateQueryParams(
  raw: Record<string, string | undefined>,
  now: Date = new Date()
): ValidationResult<QueryParams> {
  const errors: string[] = [];
  const todayMadrid = getTodayInMadrid(now);
  const currentYear = todayMadrid.slice(0, 4);

  const from = raw.from?.trim() || `${currentYear}-01-01`;
  const to = raw.to?.trim() || todayMadrid;

  if (!isValidIsoDate(from)) {
    errors.push(`from inválido ("${from}"). Usa formato YYYY-MM-DD.`);
  }
  if (!isValidIsoDate(to)) {
    errors.push(`to inválido ("${to}"). Usa formato YYYY-MM-DD.`);
  }
  if (isValidIsoDate(from) && isValidIsoDate(to) && from > to) {
    errors.push(`from (${from}) no puede ser posterior a to (${to}).`);
  }

  const category = raw.category?.trim().toLowerCase() || undefined;
  if (category && !SLUG_REGEX.test(category)) {
    errors.push(`category inválido ("${category}"). Usa un slug en minúsculas con guiones.`);
  }

  const group = raw.group?.trim() || undefined;
  const valueText = raw.value_text?.trim() || undefined;
  const includeDailyRaw = raw.include_daily?.trim().toLowerCase();
  const includeDaily =
    includeDailyRaw === 'true' || includeDailyRaw === '1' || includeDailyRaw === 'yes';

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      from,
      to,
      category,
      group,
      value_text: valueText,
      include_daily: includeDaily,
    },
  };
}
