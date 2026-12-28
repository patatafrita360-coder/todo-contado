import type {
  BackupPayload,
  BatchRow,
  Category,
  CategoryInput,
  EventRow,
} from '../types/domain';
import { slugifyName } from './date';
import { supabase } from './supabase';

export interface DailyValueResult {
  event_id: string;
  replaced_event_ids: string[];
}

export interface MergeCategoriesResult {
  ok: boolean;
  moved_events: number;
  deduplicated_daily_events: number;
  archived_source_id: string;
  target_id: string;
}

export interface ImportSummary {
  categoriesUpserted: number;
  batchesUpserted: number;
  eventsUpserted: number;
}

function getClient() {
  if (!supabase) {
    throw new Error('Supabase no está configurado. Revisa tu archivo .env.');
  }
  return supabase;
}

export async function fetchCategories(userId: string): Promise<Category[]> {
  const client = getClient();
  const { data, error } = await client
    .from('categories')
    .select('*')
    .eq('user_id', userId)
    .order('group_name', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as Category[];
}

export async function seedDefaultCategories(userId: string): Promise<number> {
  const client = getClient();
  const { data, error } = await client.rpc('seed_default_categories', {
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}

export async function createCategory(
  userId: string,
  input: CategoryInput
): Promise<Category> {
  const client = getClient();
  const slug = input.slug?.trim() ? slugifyName(input.slug) : slugifyName(input.name);
  if (!slug) {
    throw new Error('El nombre de la categoría no genera un slug válido.');
  }

  const { data, error } = await client
    .from('categories')
    .insert({
      user_id: userId,
      slug,
      name: input.name.trim(),
      group_name: input.group_name.trim() || 'Otros',
      icon: input.icon || 'circle',
      color: input.color || '#6366f1',
      type: input.type,
      unit: input.unit.trim() || (input.type === 'text' ? 'texto' : 'veces'),
      mode: input.mode,
      archived: false,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Category;
}

export async function updateCategory(
  categoryId: string,
  patch: Partial<Pick<Category, 'name' | 'group_name' | 'icon' | 'color' | 'type' | 'unit' | 'mode' | 'archived'>>
): Promise<Category> {
  const client = getClient();
  const { data, error } = await client
    .from('categories')
    .update(patch)
    .eq('id', categoryId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Category;
}

export async function mergeCategories(
  sourceCategoryId: string,
  targetCategoryId: string
): Promise<MergeCategoriesResult> {
  const client = getClient();
  const { data, error } = await client.rpc('merge_categories', {
    p_source_category_id: sourceCategoryId,
    p_target_category_id: targetCategoryId,
  });
  if (error) throw new Error(error.message);
  return data as MergeCategoriesResult;
}

export async function fetchEvents(
  userId: string,
  includeDeleted = false
): Promise<EventRow[]> {
  const client = getClient();
  const pageSize = 1000;
  let from = 0;
  const all: EventRow[] = [];

  while (true) {
    let query = client
      .from('events')
      .select('*')
      .eq('user_id', userId)
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);

    if (!includeDeleted) {
      query = query.is('deleted_at', null);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const chunk = (data ?? []) as EventRow[];
    all.push(...chunk.map((r) => ({ ...r, quantity: r.quantity === null ? null : Number(r.quantity) })));
    if (chunk.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

export async function fetchBatches(userId: string): Promise<BatchRow[]> {
  const client = getClient();
  const { data, error } = await client
    .from('batches')
    .select('*')
    .eq('user_id', userId)
    .order('received_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []) as BatchRow[];
}

export async function insertEvent(params: {
  userId: string;
  categoryId: string;
  entryDate: string;
  quantity: number | null;
  valueText?: string | null;
  note?: string | null;
}): Promise<EventRow> {
  const client = getClient();
  const { data, error } = await client
    .from('events')
    .insert({
      user_id: params.userId,
      category_id: params.categoryId,
      entry_date: params.entryDate,
      quantity: params.quantity,
      value_text: params.valueText?.trim() || null,
      note: params.note?.trim() || null,
      source: 'manual',
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  const row = data as EventRow;
  return { ...row, quantity: row.quantity === null ? null : Number(row.quantity) };
}

export async function recordDailyValue(params: {
  categoryId: string;
  entryDate: string;
  quantity: number | null;
  valueText?: string | null;
  note?: string | null;
}): Promise<DailyValueResult> {
  const client = getClient();
  const { data, error } = await client.rpc('record_daily_value_event', {
    p_category_id: params.categoryId,
    p_entry_date: params.entryDate,
    p_quantity: params.quantity,
    p_value_text: params.valueText?.trim() || null,
    p_note: params.note?.trim() || null,
  });

  if (error) throw new Error(error.message);
  return data as DailyValueResult;
}

export async function updateEventRow(
  eventId: string,
  patch: Partial<Pick<EventRow, 'entry_date' | 'quantity' | 'value_text' | 'note' | 'deleted_at'>>
): Promise<EventRow> {
  const client = getClient();
  const { data, error } = await client
    .from('events')
    .update(patch)
    .eq('id', eventId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  const row = data as EventRow;
  return { ...row, quantity: row.quantity === null ? null : Number(row.quantity) };
}

export async function softDeleteEvent(eventId: string): Promise<void> {
  const client = getClient();
  const { error } = await client
    .from('events')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', eventId);

  if (error) throw new Error(error.message);
}

export async function restoreDeletedEvents(eventIds: string[]): Promise<void> {
  if (eventIds.length === 0) return;
  const client = getClient();
  const { error } = await client
    .from('events')
    .update({ deleted_at: null })
    .in('id', eventIds);

  if (error) throw new Error(error.message);
}

export async function exportFullBackup(userId: string): Promise<BackupPayload> {
  const [categories, batches, events] = await Promise.all([
    fetchCategories(userId),
    fetchBatches(userId),
    fetchEvents(userId, true),
  ]);

  return {
    version: 1,
    exported_at: new Date().toISOString(),
    timezone: 'Europe/Madrid',
    categories,
    batches,
    events,
  };
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('El archivo no contiene un objeto JSON válido.');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.categories) || !Array.isArray(obj.events)) {
    throw new Error('El respaldo debe incluir los arrays "categories" y "events".');
  }
  return {
    version: 1,
    exported_at: typeof obj.exported_at === 'string' ? obj.exported_at : new Date().toISOString(),
    timezone: 'Europe/Madrid',
    categories: obj.categories as Category[],
    batches: Array.isArray(obj.batches) ? (obj.batches as BatchRow[]) : [],
    events: obj.events as EventRow[],
  };
}

export async function importFullBackup(
  userId: string,
  payload: BackupPayload
): Promise<ImportSummary> {
  const client = getClient();

  const existingCategories = await fetchCategories(userId);
  const slugToId = new Map(existingCategories.map((c) => [c.slug, c.id]));
  const oldCatIdToNewId = new Map<string, string>();

  let categoriesUpserted = 0;
  for (const cat of payload.categories) {
    const slug = slugifyName(cat.slug || cat.name);
    if (!slug) continue;

    const existingId = slugToId.get(slug);
    if (existingId) {
      oldCatIdToNewId.set(cat.id, existingId);
      continue;
    }

    const { data, error } = await client
      .from('categories')
      .upsert(
        {
          id: cat.id,
          user_id: userId,
          slug,
          name: cat.name,
          group_name: cat.group_name || 'Otros',
          icon: cat.icon || 'circle',
          color: cat.color || '#6366f1',
          type: cat.type,
          unit: cat.unit || 'veces',
          mode: cat.mode || 'increment',
          archived: Boolean(cat.archived),
        },
        { onConflict: 'user_id,slug' }
      )
      .select('id, slug')
      .single();

    if (error) throw new Error(`Error importando categoría "${cat.name}": ${error.message}`);
    slugToId.set(data.slug, data.id);
    oldCatIdToNewId.set(cat.id, data.id);
    categoriesUpserted += 1;
  }

  let batchesUpserted = 0;
  const oldBatchIdToNewId = new Map<string, string>();
  const existingBatches = await fetchBatches(userId);
  const keyToBatchId = new Map(existingBatches.map((b) => [b.idempotency_key, b.id]));

  for (const batch of payload.batches) {
    const existingBatchId = keyToBatchId.get(batch.idempotency_key);
    if (existingBatchId) {
      oldBatchIdToNewId.set(batch.id, existingBatchId);
      continue;
    }
    const { data, error } = await client
      .from('batches')
      .upsert(
        {
          id: batch.id,
          user_id: userId,
          idempotency_key: batch.idempotency_key,
          raw_text: batch.raw_text,
          source: batch.source || 'other',
          received_at: batch.received_at,
        },
        { onConflict: 'user_id,idempotency_key' }
      )
      .select('id, idempotency_key')
      .single();

    if (error) throw new Error(`Error importando lote: ${error.message}`);
    keyToBatchId.set(data.idempotency_key, data.id);
    oldBatchIdToNewId.set(batch.id, data.id);
    batchesUpserted += 1;
  }

  let eventsUpserted = 0;
  const eventRows = payload.events
    .map((ev) => {
      const mappedCategoryId = oldCatIdToNewId.get(ev.category_id);
      if (!mappedCategoryId) return null;
      return {
        id: ev.id,
        user_id: userId,
        category_id: mappedCategoryId,
        entry_date: ev.entry_date,
        quantity: ev.quantity,
        value_text: ev.value_text,
        note: ev.note,
        source: ev.source || 'other',
        batch_id: ev.batch_id ? oldBatchIdToNewId.get(ev.batch_id) ?? null : null,
        raw_text: ev.raw_text,
        deleted_at: ev.deleted_at ?? null,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  for (let i = 0; i < eventRows.length; i += 200) {
    const chunk = eventRows.slice(i, i + 200);
    const { error } = await client
      .from('events')
      .upsert(chunk, { onConflict: 'id' });
    if (error) throw new Error(`Error importando eventos: ${error.message}`);
    eventsUpserted += chunk.length;
  }

  return { categoriesUpserted, batchesUpserted, eventsUpserted };
}
