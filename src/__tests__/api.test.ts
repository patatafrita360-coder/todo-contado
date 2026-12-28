import { describe, expect, it } from 'vitest';
import { handleIngestRequest } from '../../supabase/functions/_shared/ingestHandler';
import { handleQueryRequest } from '../../supabase/functions/_shared/queryHandler';
import {
  DEFAULT_ALLOWED_ORIGINS,
  evaluateCors,
  parseAllowedOrigins,
  type RateLimiter,
} from '../../supabase/functions/_shared/security';
import type {
  CategoryMode,
  CategoryType,
  DailyTotalSummary,
  IngestRepository,
  IngestResponse,
  InsertedEventSummary,
  NormalizedIngestRequest,
  QueryDailyItem,
  QueryParams,
  QueryResponse,
  QueryTotalItem,
} from '../../supabase/functions/_shared/types';

interface MemCategory {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  group_name: string;
  type: CategoryType;
  unit: string;
  mode: CategoryMode;
}

interface MemBatch {
  id: string;
  user_id: string;
  idempotency_key: string;
  raw_text: string | null;
  source: string;
  received_at: string;
}

interface MemEvent {
  id: string;
  user_id: string;
  category_id: string;
  entry_date: string;
  quantity: number | null;
  value_text: string | null;
  note: string | null;
  source: string;
  batch_id: string;
  raw_text: string | null;
  deleted_at: string | null;
}

class InMemoryIngestRepository implements IngestRepository {
  categories: MemCategory[] = [];
  batches: MemBatch[] = [];
  events: MemEvent[] = [];
  private seq = 1;

  private nextId(prefix: string): string {
    return `${prefix}-${this.seq++}`;
  }

  async ingestBatch(
    userId: string,
    payload: NormalizedIngestRequest
  ): Promise<IngestResponse> {
    const existing = this.batches.find(
      (b) => b.user_id === userId && b.idempotency_key === payload.idempotency_key
    );
    if (existing) {
      return {
        ok: true,
        duplicate: true,
        batch_id: existing.id,
        idempotency_key: existing.idempotency_key,
        received_at: existing.received_at,
        inserted_count: 0,
        replaced_count: 0,
        created_categories: [],
        inserted_events: [],
        daily_totals: [],
        message: 'Lote ya procesado previamente; no se han duplicado datos.',
      };
    }

    // Snapshot para simular rollback transaccional si falla cualquier regla de negocio
    const catsSnap = [...this.categories];
    const batchesSnap = [...this.batches];
    const eventsSnap = this.events.map((e) => ({ ...e }));

    try {
      const batch: MemBatch = {
        id: this.nextId('batch'),
        user_id: userId,
        idempotency_key: payload.idempotency_key,
        raw_text: payload.raw_text,
        source: payload.source,
        received_at: new Date().toISOString(),
      };
      this.batches.push(batch);

      const createdCategories: string[] = [];
      const insertedEvents: InsertedEventSummary[] = [];
      const affected = new Set<string>();
      let replacedCount = 0;

      for (const entry of payload.entries) {
        let cat = this.categories.find(
          (c) => c.user_id === userId && c.slug === entry.category_slug
        );
        if (!cat) {
          const entryType: CategoryType = entry.type ?? 'count';
          cat = {
            id: this.nextId('cat'),
            user_id: userId,
            slug: entry.category_slug,
            name: entry.category_name ?? entry.category_slug,
            group_name: entry.group ?? 'Otros',
            type: entryType,
            unit:
              entry.unit ??
              (entryType === 'text'
                ? 'texto'
                : entryType === 'money'
                  ? '€'
                  : entryType === 'duration'
                    ? 'horas'
                    : 'veces'),
            mode: entry.mode ?? 'increment',
          };
          this.categories.push(cat);
          createdCategories.push(cat.slug);
        }

        if (cat.type === 'text' && !entry.value_text) {
          throw new Error(`La categoría "${cat.slug}" requiere value_text`);
        }
        if (cat.type !== 'text' && entry.quantity === undefined) {
          throw new Error(`La categoría "${cat.slug}" requiere quantity`);
        }

        if (cat.mode === 'daily_value') {
          for (const ev of this.events) {
            if (
              ev.user_id === userId &&
              ev.category_id === cat.id &&
              ev.entry_date === entry.date &&
              ev.deleted_at === null
            ) {
              ev.deleted_at = new Date().toISOString();
              replacedCount += 1;
            }
          }
        }

        const newEv: MemEvent = {
          id: this.nextId('ev'),
          user_id: userId,
          category_id: cat.id,
          entry_date: entry.date,
          quantity: cat.type === 'text' ? null : (entry.quantity ?? null),
          value_text: entry.value_text ?? null,
          note: entry.note ?? null,
          source: payload.source,
          batch_id: batch.id,
          raw_text: payload.raw_text,
          deleted_at: null,
        };
        this.events.push(newEv);

        insertedEvents.push({
          event_id: newEv.id,
          date: newEv.entry_date,
          category_slug: cat.slug,
          category_name: cat.name,
          mode: cat.mode,
          type: cat.type,
          unit: cat.unit,
          quantity: newEv.quantity,
          value_text: newEv.value_text,
        });
        affected.add(`${entry.date}::${cat.id}`);
      }

      const dailyTotals: DailyTotalSummary[] = [];
      for (const key of affected) {
        const [date, catId] = key.split('::');
        const cat = this.categories.find((c) => c.id === catId)!;
        const active = this.events.filter(
          (e) =>
            e.user_id === userId &&
            e.category_id === catId &&
            e.entry_date === date &&
            e.deleted_at === null
        );
        const texts = Array.from(
          new Set(active.map((e) => e.value_text).filter((v): v is string => Boolean(v)))
        ).sort();
        dailyTotals.push({
          date,
          category_slug: cat.slug,
          category_name: cat.name,
          type: cat.type,
          unit: cat.unit,
          mode: cat.mode,
          total_quantity:
            cat.type === 'text'
              ? null
              : active.reduce((acc, e) => acc + (e.quantity ?? 0), 0),
          text_values: texts,
          events_count: active.length,
        });
      }

      dailyTotals.sort((a, b) =>
        a.date !== b.date
          ? a.date.localeCompare(b.date)
          : a.category_slug.localeCompare(b.category_slug)
      );

      return {
        ok: true,
        duplicate: false,
        batch_id: batch.id,
        idempotency_key: batch.idempotency_key,
        inserted_count: insertedEvents.length,
        replaced_count: replacedCount,
        created_categories: createdCategories,
        inserted_events: insertedEvents,
        daily_totals: dailyTotals,
        message: `Se han registrado ${insertedEvents.length} entradas correctamente.`,
      };
    } catch (err) {
      this.categories = catsSnap;
      this.batches = batchesSnap;
      this.events = eventsSnap;
      throw err;
    }
  }

  async queryTotals(userId: string, params: QueryParams): Promise<QueryResponse> {
    const totals: QueryTotalItem[] = [];
    const daily: QueryDailyItem[] = [];

    for (const cat of this.categories) {
      if (cat.user_id !== userId) continue;
      if (params.category && cat.slug !== params.category) continue;
      if (
        params.group &&
        cat.group_name.toLowerCase() !== params.group.toLowerCase()
      ) {
        continue;
      }

      const evs = this.events.filter(
        (e) =>
          e.user_id === userId &&
          e.category_id === cat.id &&
          e.deleted_at === null &&
          e.entry_date >= params.from &&
          e.entry_date <= params.to &&
          (!params.value_text ||
            (e.value_text ?? '').toLowerCase() === params.value_text.toLowerCase())
      );

      if (!params.category && evs.length === 0) continue;

      const byDate = new Map<string, MemEvent[]>();
      for (const ev of evs) {
        const list = byDate.get(ev.entry_date) ?? [];
        list.push(ev);
        byDate.set(ev.entry_date, list);
      }

      let totalQuantity = 0;
      let daysWithValue = 0;
      for (const [date, list] of byDate.entries()) {
        const sum = list.reduce((acc, e) => acc + (e.quantity ?? 0), 0);
        const texts = Array.from(
          new Set(list.map((e) => e.value_text).filter((v): v is string => Boolean(v)))
        );
        const hasValue = cat.type === 'text' ? texts.length > 0 : sum > 0;
        if (hasValue) daysWithValue += 1;
        totalQuantity += sum;
        if (params.include_daily) {
          daily.push({
            date,
            category_slug: cat.slug,
            category_name: cat.name,
            total_quantity: cat.type === 'text' ? null : sum,
            text_values: texts,
            events_count: list.length,
          });
        }
      }

      const breakdownMap = new Map<string, { count: number; days: Set<string> }>();
      for (const ev of evs) {
        if (!ev.value_text) continue;
        const k = ev.value_text.toLowerCase();
        const cur = breakdownMap.get(k) ?? { count: 0, days: new Set<string>() };
        cur.count += 1;
        cur.days.add(ev.entry_date);
        breakdownMap.set(k, cur);
      }

      totals.push({
        category_slug: cat.slug,
        category_name: cat.name,
        group: cat.group_name,
        type: cat.type,
        unit: cat.unit,
        mode: cat.mode,
        total_quantity: cat.type === 'text' ? null : totalQuantity,
        days_with_value: daysWithValue,
        events_count: evs.length,
        avg_per_active_day:
          cat.type === 'text'
            ? null
            : daysWithValue > 0
              ? Math.round((totalQuantity / daysWithValue) * 100) / 100
              : 0,
        value_breakdown: Array.from(breakdownMap.entries()).map(([value_text, v]) => ({
          value_text,
          occurrences: v.count,
          days_with_value: v.days.size,
        })),
      });
    }

    return {
      ok: true,
      from: params.from,
      to: params.to,
      filters: {
        category: params.category ?? null,
        group: params.group ?? null,
        value_text: params.value_text ?? null,
      },
      totals,
      daily,
    };
  }
}

const ENV = {
  ingestKey: 'super-secret-muse-key-2027',
  ownerUserId: '00000000-0000-0000-0000-000000000001',
};

describe('API de Muse — ingest y query', () => {
  it('rechaza peticiones sin x-ingest-key o con clave incorrecta (401)', async () => {
    const repo = new InMemoryIngestRepository();

    const missing = await handleIngestRequest(
      { method: 'POST', headers: {}, body: {} },
      ENV,
      repo
    );
    expect(missing.status).toBe(401);

    const wrong = await handleIngestRequest(
      { method: 'POST', headers: { 'x-ingest-key': 'clave-falsa' }, body: {} },
      ENV,
      repo
    );
    expect(wrong.status).toBe(401);

    const queryWrong = await handleQueryRequest(
      {
        method: 'GET',
        headers: { 'x-ingest-key': 'mal' },
        url: 'https://example.supabase.co/functions/v1/query?from=2027-01-01&to=2027-01-31',
      },
      ENV,
      repo
    );
    expect(queryWrong.status).toBe(401);
  });

  it('inserta un lote JSON completo por API y devuelve totales del día (201)', async () => {
    const repo = new InMemoryIngestRepository();
    const res = await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'audio-2027-01-03-001',
          source: 'muse_audio',
          raw_text: 'Ayer cogí el metro dos veces, anduve 10000 pasos y vestí de rojo',
          entries: [
            {
              date: '2027-01-02',
              category_slug: 'metro',
              category_name: 'Metro',
              group: 'Transporte',
              type: 'count',
              unit: 'veces',
              mode: 'increment',
              quantity: 2,
            },
            {
              date: '2027-01-02',
              category_slug: 'pasos',
              category_name: 'Pasos',
              group: 'Cuerpo',
              type: 'quantity',
              unit: 'pasos',
              mode: 'daily_value',
              quantity: 10000,
            },
            {
              date: '2027-01-02',
              category_slug: 'color-ropa',
              category_name: 'Color de ropa',
              group: 'Ropa',
              type: 'text',
              value_text: 'rojo',
            },
          ],
        },
      },
      ENV,
      repo
    );

    expect(res.status).toBe(201);
    const body = res.body as IngestResponse;
    expect(body.ok).toBe(true);
    expect(body.duplicate).toBe(false);
    expect(body.inserted_count).toBe(3);
    expect(body.created_categories).toEqual(['metro', 'pasos', 'color-ropa']);
    expect(body.daily_totals).toHaveLength(3);

    const pasosTotal = body.daily_totals.find((d) => d.category_slug === 'pasos');
    expect(pasosTotal?.total_quantity).toBe(10000);
    const metroTotal = body.daily_totals.find((d) => d.category_slug === 'metro');
    expect(metroTotal?.total_quantity).toBe(2);
    const ropaTotal = body.daily_totals.find((d) => d.category_slug === 'color-ropa');
    expect(ropaTotal?.text_values).toEqual(['rojo']);
  });

  it('no duplica datos si se repite la misma idempotency_key (200)', async () => {
    const repo = new InMemoryIngestRepository();
    const payload = {
      idempotency_key: 'audio-2027-01-04-dup',
      source: 'muse_audio',
      raw_text: 'Dos cervezas',
      entries: [
        {
          date: '2027-01-04',
          category_slug: 'cerveza',
          category_name: 'Cerveza',
          group: 'Alcohol',
          type: 'count',
          unit: 'veces',
          mode: 'increment',
          quantity: 2,
        },
      ],
    };

    const first = await handleIngestRequest(
      { method: 'POST', headers: { 'x-ingest-key': ENV.ingestKey }, body: payload },
      ENV,
      repo
    );
    const second = await handleIngestRequest(
      { method: 'POST', headers: { 'x-ingest-key': ENV.ingestKey }, body: payload },
      ENV,
      repo
    );

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect((second.body as IngestResponse).duplicate).toBe(true);
    expect((second.body as IngestResponse).inserted_count).toBe(0);
    expect(repo.events.filter((e) => e.deleted_at === null)).toHaveLength(1);
    expect(repo.batches).toHaveLength(1);
  });

  it('crea automáticamente una categoría nueva desde la API', async () => {
    const repo = new InMemoryIngestRepository();
    const res = await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'audio-new-cat-001',
          entries: [
            {
              date: '2027-01-05',
              category_slug: 'sauna',
              category_name: 'Sauna',
              group: 'Cuerpo',
              type: 'duration',
              unit: 'min',
              mode: 'increment',
              quantity: 20,
            },
          ],
        },
      },
      ENV,
      repo
    );

    expect(res.status).toBe(201);
    const body = res.body as IngestResponse;
    expect(body.created_categories).toEqual(['sauna']);
    expect(repo.categories.find((c) => c.slug === 'sauna')).toMatchObject({
      name: 'Sauna',
      group_name: 'Cuerpo',
      type: 'duration',
      unit: 'min',
    });
  });

  it('corrige un daily_value en vez de sumarlo cuando llega un nuevo lote el mismo día', async () => {
    const repo = new InMemoryIngestRepository();

    await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'pasos-1',
          entries: [
            {
              date: '2027-01-10',
              category_slug: 'pasos',
              category_name: 'Pasos',
              group: 'Cuerpo',
              type: 'quantity',
              unit: 'pasos',
              mode: 'daily_value',
              quantity: 10000,
            },
          ],
        },
      },
      ENV,
      repo
    );

    const corrected = await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'pasos-2',
          entries: [
            {
              date: '2027-01-10',
              category_slug: 'pasos',
              quantity: 12500,
            },
          ],
        },
      },
      ENV,
      repo
    );

    expect(corrected.status).toBe(201);
    const body = corrected.body as IngestResponse;
    expect(body.replaced_count).toBe(1);
    expect(body.daily_totals[0].total_quantity).toBe(12500);
    expect(repo.events.filter((e) => e.deleted_at === null)).toHaveLength(1);
    expect(repo.events.filter((e) => e.deleted_at !== null)).toHaveLength(1);
  });

  it('rechaza todo el lote si alguna entrada es inválida (sin insertar medio lote)', async () => {
    const repo = new InMemoryIngestRepository();

    const res = await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'bad-batch-001',
          entries: [
            {
              date: '2027-01-10',
              category_slug: 'metro',
              type: 'count',
              quantity: 2,
            },
            {
              date: '2027-02-30', // fecha inexistente
              category_slug: 'cerveza',
              type: 'count',
              quantity: 1,
            },
          ],
        },
      },
      ENV,
      repo
    );

    expect(res.status).toBe(400);
    expect(repo.batches).toHaveLength(0);
    expect(repo.events).toHaveLength(0);
    expect(repo.categories).toHaveLength(0);
  });

  it('permite consultar totales por categoría y rango de fechas (GET y POST)', async () => {
    const repo = new InMemoryIngestRepository();

    await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        body: {
          idempotency_key: 'q-seed-1',
          entries: [
            { date: '2027-01-01', category_slug: 'cerveza', category_name: 'Cerveza', group: 'Alcohol', type: 'count', unit: 'veces', quantity: 2 },
            { date: '2027-01-03', category_slug: 'cerveza', quantity: 3 },
            { date: '2027-01-02', category_slug: 'verdura', category_name: 'Verdura', group: 'Comida', type: 'count', unit: 'veces', quantity: 2 },
            { date: '2027-01-03', category_slug: 'verdura', quantity: 1 },
            { date: '2027-01-02', category_slug: 'color-ropa', category_name: 'Color de ropa', group: 'Ropa', type: 'text', value_text: 'rojo' },
            { date: '2027-01-05', category_slug: 'color-ropa', value_text: 'rojo' },
            { date: '2027-01-06', category_slug: 'color-ropa', value_text: 'azul' },
          ],
        },
      },
      ENV,
      repo
    );

    // GET cervezas en 2027
    const beerRes = await handleQueryRequest(
      {
        method: 'GET',
        headers: { 'x-ingest-key': ENV.ingestKey },
        url: 'https://example.supabase.co/functions/v1/query?category=cerveza&from=2027-01-01&to=2027-12-31&include_daily=true',
      },
      ENV,
      repo
    );
    expect(beerRes.status).toBe(200);
    const beerBody = beerRes.body as QueryResponse;
    expect(beerBody.totals[0].total_quantity).toBe(5);
    expect(beerBody.totals[0].days_with_value).toBe(2);
    expect(beerBody.daily).toHaveLength(2);

    // POST color de ropa filtrado por rojo
    const colorRes = await handleQueryRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': ENV.ingestKey },
        url: 'https://example.supabase.co/functions/v1/query',
        body: {
          category: 'color-ropa',
          from: '2027-01-01',
          to: '2027-12-31',
          value_text: 'rojo',
        },
      },
      ENV,
      repo
    );
    expect(colorRes.status).toBe(200);
    const colorBody = colorRes.body as QueryResponse;
    expect(colorBody.totals[0].days_with_value).toBe(2);
    expect(colorBody.totals[0].value_breakdown).toEqual([
      { value_text: 'rojo', occurrences: 2, days_with_value: 2 },
    ]);
  });
});

class InMemoryRateLimiter implements RateLimiter {
  private buckets = new Map<
    string,
    { windowStart: number; count: number; blockedUntil: number }
  >();
  private nowMs = Date.now();

  advance(ms: number) {
    this.nowMs += ms;
  }

  async peekBlock(bucketKey: string) {
    const row = this.buckets.get(bucketKey);
    if (row && row.blockedUntil > this.nowMs) {
      return {
        blocked: true,
        retry_after_seconds: Math.ceil((row.blockedUntil - this.nowMs) / 1000),
      };
    }
    return { blocked: false, retry_after_seconds: 0 };
  }

  async checkLimit(
    bucketKey: string,
    maxRequests: number,
    windowSeconds: number,
    blockSeconds = 0
  ) {
    const existing = this.buckets.get(bucketKey);
    if (existing && existing.blockedUntil > this.nowMs) {
      return {
        allowed: false,
        remaining: 0,
        limit: maxRequests,
        retry_after_seconds: Math.ceil((existing.blockedUntil - this.nowMs) / 1000),
      };
    }

    if (!existing || existing.windowStart + windowSeconds * 1000 <= this.nowMs) {
      this.buckets.set(bucketKey, {
        windowStart: this.nowMs,
        count: 1,
        blockedUntil: 0,
      });
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - 1),
        limit: maxRequests,
        retry_after_seconds: 0,
      };
    }

    existing.count += 1;
    if (existing.count > maxRequests) {
      const rem = Math.ceil(
        (existing.windowStart + windowSeconds * 1000 - this.nowMs) / 1000
      );
      const block = Math.max(blockSeconds, rem);
      existing.blockedUntil = this.nowMs + block * 1000;
      return {
        allowed: false,
        remaining: 0,
        limit: maxRequests,
        retry_after_seconds: block,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - existing.count),
      limit: maxRequests,
      retry_after_seconds: 0,
    };
  }
}

describe('Seguridad — CORS y Rate Limiting', () => {
  it('permite solo el dominio de la app y peticiones servidor-a-servidor sin Origin', () => {
    const allowed = parseAllowedOrigins('https://patatafrita360-coder.github.io/');
    expect(allowed).toEqual(DEFAULT_ALLOWED_ORIGINS);
    // Nunca permite wildcard *
    expect(parseAllowedOrigins('*')).toEqual(DEFAULT_ALLOWED_ORIGINS);

    const okOrigin = evaluateCors(
      'https://patatafrita360-coder.github.io',
      allowed,
      'POST, OPTIONS'
    );
    expect(okOrigin.allowed).toBe(true);
    expect(okOrigin.headers['Access-Control-Allow-Origin']).toBe(
      'https://patatafrita360-coder.github.io'
    );

    const evilOrigin = evaluateCors('https://evil.example', allowed, 'POST, OPTIONS');
    expect(evilOrigin.allowed).toBe(false);
    expect(evilOrigin.headers['Access-Control-Allow-Origin']).toBeUndefined();

    const serverToServer = evaluateCors(undefined, allowed, 'POST, OPTIONS');
    expect(serverToServer.allowed).toBe(true);
  });

  it('bloquea fuerza bruta con 429 y Retry-After tras 5 intentos fallidos', async () => {
    const repo = new InMemoryIngestRepository();
    const limiter = new InMemoryRateLimiter();

    for (let i = 0; i < 5; i++) {
      const res = await handleIngestRequest(
        {
          method: 'POST',
          headers: { 'x-ingest-key': 'bad-key', 'x-forwarded-for': '203.0.113.10' },
          body: {},
        },
        ENV,
        repo,
        limiter
      );
      expect(res.status).toBe(401);
    }

    // 6.º intento fallido dispara bloqueo 429
    const blocked = await handleIngestRequest(
      {
        method: 'POST',
        headers: { 'x-ingest-key': 'bad-key', 'x-forwarded-for': '203.0.113.10' },
        body: {},
      },
      ENV,
      repo,
      limiter
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers?.['Retry-After'])).toBeGreaterThan(0);

    // Mientras dura el bloqueo, incluso con clave válida devuelve 429
    const blockedValid = await handleQueryRequest(
      {
        method: 'GET',
        headers: { 'x-ingest-key': ENV.ingestKey, 'x-forwarded-for': '203.0.113.10' },
        url: 'https://example.supabase.co/functions/v1/query?from=2027-01-01&to=2027-01-31',
      },
      ENV,
      repo,
      new Date(),
      limiter
    );
    expect(blockedValid.status).toBe(429);

    // Otra IP no se ve afectada
    const otherIp = await handleQueryRequest(
      {
        method: 'GET',
        headers: { 'x-ingest-key': ENV.ingestKey, 'x-forwarded-for': '198.51.100.5' },
        url: 'https://example.supabase.co/functions/v1/query?from=2027-01-01&to=2027-01-31',
      },
      ENV,
      repo,
      new Date(),
      limiter
    );
    expect(otherIp.status).toBe(200);
  });

  it('aplica límite general de 60 peticiones por minuto por IP y endpoint', async () => {
    const repo = new InMemoryIngestRepository();
    const limiter = new InMemoryRateLimiter();

    for (let i = 0; i < 60; i++) {
      const res = await handleQueryRequest(
        {
          method: 'GET',
          headers: { 'x-ingest-key': ENV.ingestKey, 'x-forwarded-for': '198.51.100.99' },
          url: 'https://example.supabase.co/functions/v1/query?from=2027-01-01&to=2027-01-31',
        },
        ENV,
        repo,
        new Date(),
        limiter
      );
      expect(res.status).toBe(200);
    }

    const overflow = await handleQueryRequest(
      {
        method: 'GET',
        headers: { 'x-ingest-key': ENV.ingestKey, 'x-forwarded-for': '198.51.100.99' },
        url: 'https://example.supabase.co/functions/v1/query?from=2027-01-01&to=2027-01-31',
      },
      ENV,
      repo,
      new Date(),
      limiter
    );
    expect(overflow.status).toBe(429);
    expect(Number(overflow.headers?.['Retry-After'])).toBeGreaterThan(0);
  });
});
