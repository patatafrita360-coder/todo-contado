-- =============================================================================
-- Todo Contado — Migración inicial completa (Postgres / Supabase)
-- Fecha: 2026-12-28
-- Uso: Copia y pega este archivo completo en Supabase > SQL Editor > Run,
--      o ejecútalo mediante `npx supabase db push`.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Tablas principales
-- -----------------------------------------------------------------------------

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) > 0),
  group_name text not null check (char_length(trim(group_name)) > 0),
  icon text not null default 'circle',
  color text not null default '#6366f1',
  type text not null check (type in ('count', 'quantity', 'boolean', 'duration', 'money', 'text')) default 'count',
  unit text not null default 'veces',
  mode text not null check (mode in ('increment', 'daily_value')) default 'increment',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_user_slug_unique unique (user_id, slug)
);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null check (char_length(trim(idempotency_key)) > 0),
  raw_text text,
  source text not null check (source in ('muse_audio', 'manual', 'other')) default 'muse_audio',
  received_at timestamptz not null default now(),
  constraint batches_user_idempotency_unique unique (user_id, idempotency_key)
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  entry_date date not null,
  quantity numeric,
  value_text text,
  note text,
  source text not null check (source in ('muse_audio', 'manual', 'other')) default 'manual',
  batch_id uuid references public.batches(id) on delete set null,
  raw_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint events_value_present check (quantity is not null or (value_text is not null and char_length(trim(value_text)) > 0))
);

-- Índices para consultas rápidas por día, categoría y lote
create index if not exists idx_categories_user_archived
  on public.categories (user_id, archived, group_name);

create index if not exists idx_events_user_date_active
  on public.events (user_id, entry_date desc)
  where deleted_at is null;

create index if not exists idx_events_user_category_date_active
  on public.events (user_id, category_id, entry_date desc)
  where deleted_at is null;

create index if not exists idx_events_batch_id
  on public.events (batch_id)
  where batch_id is not null;

-- Trigger para updated_at automático
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Row Level Security (RLS) — Solo el usuario autenticado ve/edita sus datos
-- -----------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.batches enable row level security;
alter table public.events enable row level security;

-- categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete to authenticated
  using (auth.uid() = user_id);

-- batches
drop policy if exists "batches_select_own" on public.batches;
create policy "batches_select_own" on public.batches
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "batches_insert_own" on public.batches;
create policy "batches_insert_own" on public.batches
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "batches_update_own" on public.batches;
create policy "batches_update_own" on public.batches
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "batches_delete_own" on public.batches;
create policy "batches_delete_own" on public.batches
  for delete to authenticated
  using (auth.uid() = user_id);

-- events
drop policy if exists "events_select_own" on public.events;
create policy "events_select_own" on public.events
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "events_insert_own" on public.events;
create policy "events_insert_own" on public.events
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "events_update_own" on public.events;
create policy "events_update_own" on public.events
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "events_delete_own" on public.events;
create policy "events_delete_own" on public.events
  for delete to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 3. Vistas analíticas (security_invoker = true para respetar RLS)
-- -----------------------------------------------------------------------------

create or replace view public.v_daily_category_totals
with (security_invoker = true) as
select
  e.user_id,
  e.entry_date,
  e.category_id,
  c.slug as category_slug,
  c.name as category_name,
  c.group_name,
  c.type as category_type,
  c.unit,
  c.mode,
  c.color,
  c.icon,
  case
    when c.type = 'text' then null::numeric
    else coalesce(sum(e.quantity), 0)
  end as total_quantity,
  count(e.id)::integer as events_count,
  array_remove(array_agg(distinct nullif(trim(e.value_text), '')), null) as text_values,
  string_agg(distinct nullif(trim(e.value_text), ''), ', ' order by nullif(trim(e.value_text), '')) as text_summary,
  case
    when c.type = 'text' then count(nullif(trim(e.value_text), '')) > 0
    else coalesce(sum(e.quantity), 0) > 0
  end as has_value
from public.events e
join public.categories c on c.id = e.category_id
where e.deleted_at is null
group by
  e.user_id, e.entry_date, e.category_id,
  c.slug, c.name, c.group_name, c.type, c.unit, c.mode, c.color, c.icon;

create or replace view public.v_monthly_category_totals
with (security_invoker = true) as
select
  d.user_id,
  extract(year from d.entry_date)::integer as year,
  extract(month from d.entry_date)::integer as month,
  d.category_id,
  d.category_slug,
  d.category_name,
  d.group_name,
  d.category_type,
  d.unit,
  d.mode,
  case
    when d.category_type = 'text' then null::numeric
    else coalesce(sum(d.total_quantity), 0)
  end as total_quantity,
  count(*) filter (where d.has_value)::integer as days_with_value,
  coalesce(sum(d.events_count), 0)::integer as events_count
from public.v_daily_category_totals d
group by
  d.user_id,
  extract(year from d.entry_date)::integer,
  extract(month from d.entry_date)::integer,
  d.category_id, d.category_slug, d.category_name,
  d.group_name, d.category_type, d.unit, d.mode;

create or replace view public.v_yearly_category_totals
with (security_invoker = true) as
select
  d.user_id,
  extract(year from d.entry_date)::integer as year,
  d.category_id,
  d.category_slug,
  d.category_name,
  d.group_name,
  d.category_type,
  d.unit,
  d.mode,
  case
    when d.category_type = 'text' then null::numeric
    else coalesce(sum(d.total_quantity), 0)
  end as total_quantity,
  count(*) filter (where d.has_value)::integer as days_with_value,
  coalesce(sum(d.events_count), 0)::integer as events_count,
  case
    when d.category_type = 'text' then null::numeric
    when count(*) filter (where d.has_value) = 0 then 0::numeric
    else round(coalesce(sum(d.total_quantity), 0) / count(*) filter (where d.has_value), 2)
  end as avg_per_active_day
from public.v_daily_category_totals d
group by
  d.user_id,
  extract(year from d.entry_date)::integer,
  d.category_id, d.category_slug, d.category_name,
  d.group_name, d.category_type, d.unit, d.mode;

create or replace view public.v_category_text_counts
with (security_invoker = true) as
select
  e.user_id,
  extract(year from e.entry_date)::integer as year,
  e.category_id,
  c.slug as category_slug,
  c.name as category_name,
  lower(trim(e.value_text)) as value_text,
  count(e.id)::integer as occurrences,
  count(distinct e.entry_date)::integer as days_with_value
from public.events e
join public.categories c on c.id = e.category_id
where e.deleted_at is null
  and e.value_text is not null
  and char_length(trim(e.value_text)) > 0
group by
  e.user_id,
  extract(year from e.entry_date)::integer,
  e.category_id,
  c.slug,
  c.name,
  lower(trim(e.value_text));

grant select on public.v_daily_category_totals to authenticated;
grant select on public.v_monthly_category_totals to authenticated;
grant select on public.v_yearly_category_totals to authenticated;
grant select on public.v_category_text_counts to authenticated;

-- -----------------------------------------------------------------------------
-- 4. RPC: seed_default_categories (37 categorías semilla en 9 grupos)
-- -----------------------------------------------------------------------------

create or replace function public.seed_default_categories(p_user_id uuid default auth.uid())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_inserted integer := 0;
begin
  v_user_id := coalesce(p_user_id, auth.uid());

  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  if auth.role() <> 'service_role' and auth.uid() is distinct from v_user_id then
    raise exception 'No autorizado para sembrar categorías de otro usuario';
  end if;

  insert into public.categories (user_id, slug, name, group_name, icon, color, type, unit, mode)
  values
    -- Comida (7)
    (v_user_id, 'verdura', 'Verdura', 'Comida', 'salad', '#16a34a', 'count', 'veces', 'increment'),
    (v_user_id, 'fruta', 'Fruta', 'Comida', 'apple', '#ea580c', 'count', 'piezas', 'increment'),
    (v_user_id, 'carne', 'Carne', 'Comida', 'beef', '#dc2626', 'count', 'veces', 'increment'),
    (v_user_id, 'pescado', 'Pescado', 'Comida', 'fish', '#0284c7', 'count', 'veces', 'increment'),
    (v_user_id, 'dulce', 'Dulce', 'Comida', 'cookie', '#d97706', 'count', 'veces', 'increment'),
    (v_user_id, 'cafe', 'Café', 'Comida', 'coffee', '#78350f', 'count', 'tazas', 'increment'),
    (v_user_id, 'agua', 'Agua', 'Comida', 'droplets', '#0ea5e9', 'quantity', 'vasos', 'increment'),

    -- Alcohol (3)
    (v_user_id, 'cerveza', 'Cerveza', 'Alcohol', 'beer', '#eab308', 'count', 'veces', 'increment'),
    (v_user_id, 'copas', 'Copas', 'Alcohol', 'martini', '#a855f7', 'count', 'copas', 'increment'),
    (v_user_id, 'vino', 'Vino', 'Alcohol', 'wine', '#9f1239', 'count', 'copas', 'increment'),

    -- Transporte (6)
    (v_user_id, 'metro', 'Metro', 'Transporte', 'train-front', '#2563eb', 'count', 'veces', 'increment'),
    (v_user_id, 'bus', 'Bus', 'Transporte', 'bus', '#0d9488', 'count', 'veces', 'increment'),
    (v_user_id, 'coche', 'Coche', 'Transporte', 'car', '#475569', 'count', 'veces', 'increment'),
    (v_user_id, 'bici', 'Bici', 'Transporte', 'bike', '#10b981', 'count', 'veces', 'increment'),
    (v_user_id, 'tren', 'Tren', 'Transporte', 'train-track', '#4f46e5', 'count', 'veces', 'increment'),
    (v_user_id, 'avion', 'Avión', 'Transporte', 'plane', '#0369a1', 'count', 'vuelos', 'increment'),

    -- Cuerpo (7)
    (v_user_id, 'pasos', 'Pasos', 'Cuerpo', 'footprints', '#14b8a6', 'quantity', 'pasos', 'daily_value'),
    (v_user_id, 'horas-sueno', 'Horas de sueño', 'Cuerpo', 'moon', '#6366f1', 'duration', 'horas', 'daily_value'),
    (v_user_id, 'siesta', 'Siesta', 'Cuerpo', 'bed-single', '#8b5cf6', 'count', 'veces', 'increment'),
    (v_user_id, 'ducha', 'Ducha', 'Cuerpo', 'shower-head', '#06b6d4', 'count', 'veces', 'increment'),
    (v_user_id, 'bano-pis', 'Baño (pis)', 'Cuerpo', 'droplet', '#38bdf8', 'count', 'veces', 'increment'),
    (v_user_id, 'bano-caca', 'Baño (caca)', 'Cuerpo', 'circle-dot', '#92400e', 'count', 'veces', 'increment'),
    (v_user_id, 'peso', 'Peso', 'Cuerpo', 'scale', '#64748b', 'quantity', 'kg', 'daily_value'),

    -- Deporte (4)
    (v_user_id, 'correr', 'Correr', 'Deporte', 'activity', '#f97316', 'quantity', 'km', 'increment'),
    (v_user_id, 'gimnasio', 'Gimnasio', 'Deporte', 'dumbbell', '#ef4444', 'count', 'sesiones', 'increment'),
    (v_user_id, 'futbol-sala', 'Fútbol sala', 'Deporte', 'trophy', '#22c55e', 'count', 'partidos', 'increment'),
    (v_user_id, 'padel', 'Pádel', 'Deporte', 'flame', '#f59e0b', 'count', 'partidos', 'increment'),

    -- Cultura (5)
    (v_user_id, 'paginas-leidas', 'Páginas leídas', 'Cultura', 'book-open', '#3b82f6', 'quantity', 'páginas', 'increment'),
    (v_user_id, 'libros-terminados', 'Libros terminados', 'Cultura', 'book-marked', '#1d4ed8', 'count', 'libros', 'increment'),
    (v_user_id, 'peliculas', 'Películas', 'Cultura', 'clapperboard', '#e11d48', 'count', 'películas', 'increment'),
    (v_user_id, 'capitulos-serie', 'Capítulos de serie', 'Cultura', 'tv', '#7c3aed', 'count', 'capítulos', 'increment'),
    (v_user_id, 'partidas-ajedrez', 'Partidas de ajedrez', 'Cultura', 'crown', '#334155', 'count', 'partidas', 'increment'),

    -- Dinero (2)
    (v_user_id, 'gasto', 'Gasto', 'Dinero', 'euro', '#059669', 'money', '€', 'increment'),
    (v_user_id, 'gasto-ocio', 'Gasto en ocio', 'Dinero', 'wallet', '#10b981', 'money', '€', 'increment'),

    -- Ropa (1)
    (v_user_id, 'color-ropa', 'Color de ropa', 'Ropa', 'shirt', '#ec4899', 'text', 'color', 'increment'),

    -- Estudio/trabajo (2)
    (v_user_id, 'horas-tfg', 'Horas de TFG', 'Estudio/trabajo', 'graduation-cap', '#4338ca', 'duration', 'horas', 'increment'),
    (v_user_id, 'horas-estudio', 'Horas de estudio', 'Estudio/trabajo', 'laptop', '#0891b2', 'duration', 'horas', 'increment')
  on conflict (user_id, slug) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.seed_default_categories(uuid) from public;
grant execute on function public.seed_default_categories(uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. RPC: ingest_batch (atómica e idempotente — solo service_role)
-- -----------------------------------------------------------------------------

create or replace function public.ingest_batch(
  p_user_id uuid,
  p_idempotency_key text,
  p_source text,
  p_raw_text text,
  p_entries jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing_batch public.batches%rowtype;
  v_batch_id uuid;
  v_entry jsonb;
  v_idx integer := 0;
  v_slug text;
  v_name text;
  v_group text;
  v_type text;
  v_unit text;
  v_mode text;
  v_icon text;
  v_color text;
  v_date_str text;
  v_entry_date date;
  v_quantity numeric;
  v_value_text text;
  v_note text;
  v_category public.categories%rowtype;
  v_created_categories text[] := '{}';
  v_inserted_events jsonb := '[]'::jsonb;
  v_affected_keys jsonb := '[]'::jsonb;
  v_daily_totals jsonb := '[]'::jsonb;
  v_replaced_count integer := 0;
  v_tmp_count integer := 0;
  v_event_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Esta función solo puede ejecutarse desde el servidor (service_role)';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id es obligatorio';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) = 0 then
    raise exception 'idempotency_key es obligatorio';
  end if;

  if p_source not in ('muse_audio', 'manual', 'other') then
    raise exception 'source inválido: %', p_source;
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) = 0 then
    raise exception 'entries debe ser un array no vacío';
  end if;

  -- Serializa peticiones concurrentes con la misma idempotency_key del mismo usuario
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || trim(p_idempotency_key), 0));

  -- Comprobación de idempotencia
  select * into v_existing_batch
  from public.batches
  where user_id = p_user_id
    and idempotency_key = trim(p_idempotency_key);

  if found then
    return jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'batch_id', v_existing_batch.id,
      'idempotency_key', v_existing_batch.idempotency_key,
      'received_at', v_existing_batch.received_at,
      'inserted_count', 0,
      'replaced_count', 0,
      'created_categories', '[]'::jsonb,
      'inserted_events', '[]'::jsonb,
      'daily_totals', '[]'::jsonb,
      'message', 'Lote ya procesado previamente; no se han duplicado datos.'
    );
  end if;

  -- Fase 1: validación completa previa (todo o nada)
  for v_entry in select value from jsonb_array_elements(p_entries)
  loop
    if jsonb_typeof(v_entry) <> 'object' then
      raise exception 'entries[%] debe ser un objeto JSON', v_idx;
    end if;

    v_date_str := trim(coalesce(v_entry->>'date', ''));
    if v_date_str !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'entries[%].date inválida: % (usa YYYY-MM-DD)', v_idx, v_date_str;
    end if;

    begin
      v_entry_date := v_date_str::date;
    exception when others then
      raise exception 'entries[%].date no es una fecha real: %', v_idx, v_date_str;
    end;

    if to_char(v_entry_date, 'YYYY-MM-DD') <> v_date_str then
      raise exception 'entries[%].date no es una fecha real: %', v_idx, v_date_str;
    end if;

    v_slug := lower(trim(coalesce(v_entry->>'category_slug', '')));
    if v_slug = '' or v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
      raise exception 'entries[%].category_slug inválido: %', v_idx, v_slug;
    end if;

    v_type := lower(trim(coalesce(nullif(v_entry->>'type', ''), 'count')));
    if v_type not in ('count', 'quantity', 'boolean', 'duration', 'money', 'text') then
      raise exception 'entries[%].type inválido: %', v_idx, v_type;
    end if;

    v_mode := lower(trim(coalesce(nullif(v_entry->>'mode', ''), 'increment')));
    if v_mode not in ('increment', 'daily_value') then
      raise exception 'entries[%].mode inválido: %', v_idx, v_mode;
    end if;

    if v_type = 'text' then
      v_value_text := trim(coalesce(v_entry->>'value_text', ''));
      if v_value_text = '' then
        raise exception 'entries[%].value_text es obligatorio cuando type="text"', v_idx;
      end if;
    else
      if not (v_entry ? 'quantity') or v_entry->'quantity' is null or jsonb_typeof(v_entry->'quantity') <> 'number' then
        raise exception 'entries[%].quantity debe ser un número válido', v_idx;
      end if;
      v_quantity := (v_entry->>'quantity')::numeric;
      if v_type = 'boolean' and v_quantity not in (0, 1) then
        raise exception 'entries[%].quantity debe ser 0 o 1 cuando type="boolean"', v_idx;
      end if;
    end if;

    v_idx := v_idx + 1;
  end loop;

  -- Fase 2: crear lote
  insert into public.batches (user_id, idempotency_key, raw_text, source)
  values (p_user_id, trim(p_idempotency_key), p_raw_text, p_source)
  returning id into v_batch_id;

  -- Fase 3: crear categorías si no existen e insertar eventos
  for v_entry in select value from jsonb_array_elements(p_entries)
  loop
    v_slug := lower(trim(v_entry->>'category_slug'));
    v_name := trim(coalesce(nullif(v_entry->>'category_name', ''), initcap(replace(v_slug, '-', ' '))));
    v_group := trim(coalesce(nullif(v_entry->>'group', ''), 'Otros'));
    v_type := lower(trim(coalesce(nullif(v_entry->>'type', ''), 'count')));
    v_unit := trim(coalesce(nullif(v_entry->>'unit', ''), case when v_type = 'text' then 'texto' when v_type = 'money' then '€' when v_type = 'duration' then 'horas' else 'veces' end));
    v_mode := lower(trim(coalesce(nullif(v_entry->>'mode', ''), 'increment')));
    v_icon := trim(coalesce(nullif(v_entry->>'icon', ''), 'circle'));
    v_color := trim(coalesce(nullif(v_entry->>'color', ''), '#6366f1'));
    v_entry_date := (v_entry->>'date')::date;
    v_note := nullif(trim(coalesce(v_entry->>'note', '')), '');

    select * into v_category
    from public.categories
    where user_id = p_user_id and slug = v_slug;

    if not found then
      insert into public.categories (user_id, slug, name, group_name, icon, color, type, unit, mode)
      values (p_user_id, v_slug, v_name, v_group, v_icon, v_color, v_type, v_unit, v_mode)
      returning * into v_category;

      v_created_categories := array_append(v_created_categories, v_slug);
    end if;

    -- Determinar valores según el tipo real de la categoría
    if v_category.type = 'text' then
      v_value_text := nullif(trim(coalesce(v_entry->>'value_text', '')), '');
      if v_value_text is null then
        raise exception 'La categoría "%" es de tipo texto y requiere value_text', v_category.slug;
      end if;
      v_quantity := null;
    else
      if not (v_entry ? 'quantity') or v_entry->'quantity' is null or jsonb_typeof(v_entry->'quantity') <> 'number' then
        raise exception 'La categoría "%" requiere una cantidad numérica (quantity)', v_category.slug;
      end if;
      v_quantity := (v_entry->>'quantity')::numeric;
      v_value_text := nullif(trim(coalesce(v_entry->>'value_text', '')), '');
    end if;

    -- Si la categoría es daily_value, borrado suave de valores previos del mismo día
    if v_category.mode = 'daily_value' then
      update public.events
      set deleted_at = now()
      where user_id = p_user_id
        and category_id = v_category.id
        and entry_date = v_entry_date
        and deleted_at is null;

      get diagnostics v_tmp_count = row_count;
      v_replaced_count := v_replaced_count + v_tmp_count;
    end if;

    insert into public.events (
      user_id, category_id, entry_date, quantity, value_text, note, source, batch_id, raw_text
    )
    values (
      p_user_id, v_category.id, v_entry_date, v_quantity, v_value_text, v_note, p_source, v_batch_id, p_raw_text
    )
    returning id into v_event_id;

    v_inserted_events := v_inserted_events || jsonb_build_object(
      'event_id', v_event_id,
      'date', to_char(v_entry_date, 'YYYY-MM-DD'),
      'category_slug', v_category.slug,
      'category_name', v_category.name,
      'mode', v_category.mode,
      'type', v_category.type,
      'unit', v_category.unit,
      'quantity', v_quantity,
      'value_text', v_value_text
    );

    v_affected_keys := v_affected_keys || jsonb_build_object(
      'date', to_char(v_entry_date, 'YYYY-MM-DD'),
      'category_id', v_category.id,
      'category_slug', v_category.slug
    );
  end loop;

  -- Fase 4: calcular totales resultantes de cada (fecha, categoría) afectada
  select coalesce(jsonb_agg(row_json order by row_json->>'date', row_json->>'category_slug'), '[]'::jsonb)
  into v_daily_totals
  from (
    select distinct on (a.date_val, a.cat_id)
      jsonb_build_object(
        'date', to_char(a.date_val, 'YYYY-MM-DD'),
        'category_slug', c.slug,
        'category_name', c.name,
        'type', c.type,
        'unit', c.unit,
        'mode', c.mode,
        'total_quantity', case when c.type = 'text' then null else coalesce(sum(e.quantity), 0) end,
        'text_values', coalesce(array_remove(array_agg(distinct nullif(trim(e.value_text), '')), null), '{}'),
        'events_count', count(e.id)::integer
      ) as row_json
    from (
      select distinct (x->>'date')::date as date_val, (x->>'category_id')::uuid as cat_id
      from jsonb_array_elements(v_affected_keys) x
    ) a
    join public.categories c on c.id = a.cat_id
    left join public.events e
      on e.user_id = p_user_id
      and e.category_id = a.cat_id
      and e.entry_date = a.date_val
      and e.deleted_at is null
    group by a.date_val, a.cat_id, c.slug, c.name, c.type, c.unit, c.mode
  ) sub;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'batch_id', v_batch_id,
    'idempotency_key', trim(p_idempotency_key),
    'inserted_count', jsonb_array_length(v_inserted_events),
    'replaced_count', v_replaced_count,
    'created_categories', to_jsonb(v_created_categories),
    'inserted_events', v_inserted_events,
    'daily_totals', v_daily_totals,
    'message', format('Se han registrado %s entradas correctamente.', jsonb_array_length(v_inserted_events))
  );
end;
$$;

revoke all on function public.ingest_batch(uuid, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ingest_batch(uuid, text, text, text, jsonb) to service_role;

-- -----------------------------------------------------------------------------
-- 6. RPC: query_totals (consulta para Muse — solo service_role)
-- -----------------------------------------------------------------------------

create or replace function public.query_totals(
  p_user_id uuid,
  p_from_date date,
  p_to_date date,
  p_category_slug text default null,
  p_group text default null,
  p_value_text text default null,
  p_include_daily boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_totals jsonb := '[]'::jsonb;
  v_daily jsonb := '[]'::jsonb;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Esta función solo puede ejecutarse desde el servidor (service_role)';
  end if;

  if p_from_date > p_to_date then
    raise exception 'from no puede ser posterior a to';
  end if;

  select coalesce(jsonb_agg(item order by item->>'group', item->>'category_name'), '[]'::jsonb)
  into v_totals
  from (
    select jsonb_build_object(
      'category_slug', c.slug,
      'category_name', c.name,
      'group', c.group_name,
      'type', c.type,
      'unit', c.unit,
      'mode', c.mode,
      'total_quantity', case
        when c.type = 'text' then null
        else coalesce(sum(d.total_quantity), 0)
      end,
      'days_with_value', coalesce(count(d.entry_date) filter (where d.has_value), 0)::integer,
      'events_count', coalesce(sum(d.events_count), 0)::integer,
      'avg_per_active_day', case
        when c.type = 'text' then null
        when coalesce(count(d.entry_date) filter (where d.has_value), 0) = 0 then 0
        else round(coalesce(sum(d.total_quantity), 0) / count(d.entry_date) filter (where d.has_value), 2)
      end,
      'value_breakdown', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'value_text', tb.val,
            'occurrences', tb.occ,
            'days_with_value', tb.days_cnt
          )
          order by tb.occ desc, tb.val asc
        )
        from (
          select
            lower(trim(e2.value_text)) as val,
            count(e2.id)::integer as occ,
            count(distinct e2.entry_date)::integer as days_cnt
          from public.events e2
          where e2.user_id = p_user_id
            and e2.category_id = c.id
            and e2.deleted_at is null
            and e2.entry_date between p_from_date and p_to_date
            and e2.value_text is not null
            and char_length(trim(e2.value_text)) > 0
            and (p_value_text is null or lower(trim(e2.value_text)) = lower(trim(p_value_text)))
          group by lower(trim(e2.value_text))
        ) tb
      ), '[]'::jsonb)
    ) as item
    from public.categories c
    left join lateral (
      select
        e.entry_date,
        case when c.type = 'text' then null else coalesce(sum(e.quantity), 0) end as total_quantity,
        count(e.id)::integer as events_count,
        case
          when c.type = 'text' then count(nullif(trim(e.value_text), '')) > 0
          else coalesce(sum(e.quantity), 0) > 0
        end as has_value
      from public.events e
      where e.user_id = p_user_id
        and e.category_id = c.id
        and e.deleted_at is null
        and e.entry_date between p_from_date and p_to_date
        and (p_value_text is null or lower(trim(coalesce(e.value_text, ''))) = lower(trim(p_value_text)))
      group by e.entry_date
    ) d on true
    where c.user_id = p_user_id
      and (p_category_slug is null or c.slug = lower(trim(p_category_slug)))
      and (p_group is null or lower(trim(c.group_name)) = lower(trim(p_group)))
      and (
        p_category_slug is not null
        or d.entry_date is not null
      )
    group by c.id, c.slug, c.name, c.group_name, c.type, c.unit, c.mode
  ) sub;

  if p_include_daily then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'date', to_char(e.entry_date, 'YYYY-MM-DD'),
        'category_slug', c.slug,
        'category_name', c.name,
        'total_quantity', case when c.type = 'text' then null else coalesce(sum(e.quantity), 0) end,
        'text_values', coalesce(array_remove(array_agg(distinct nullif(trim(e.value_text), '')), null), '{}'),
        'events_count', count(e.id)::integer
      )
      order by e.entry_date desc, c.name asc
    ), '[]'::jsonb)
    into v_daily
    from public.events e
    join public.categories c on c.id = e.category_id
    where e.user_id = p_user_id
      and e.deleted_at is null
      and e.entry_date between p_from_date and p_to_date
      and (p_category_slug is null or c.slug = lower(trim(p_category_slug)))
      and (p_group is null or lower(trim(c.group_name)) = lower(trim(p_group)))
      and (p_value_text is null or lower(trim(coalesce(e.value_text, ''))) = lower(trim(p_value_text)))
    group by e.entry_date, c.slug, c.name, c.type;
  end if;

  return jsonb_build_object(
    'ok', true,
    'from', to_char(p_from_date, 'YYYY-MM-DD'),
    'to', to_char(p_to_date, 'YYYY-MM-DD'),
    'filters', jsonb_build_object(
      'category', p_category_slug,
      'group', p_group,
      'value_text', p_value_text
    ),
    'totals', v_totals,
    'daily', case when p_include_daily then v_daily else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.query_totals(uuid, date, date, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.query_totals(uuid, date, date, text, text, text, boolean) to service_role;

-- -----------------------------------------------------------------------------
-- 7. RPC: record_daily_value_event (para la web — soporta Deshacer atómico)
-- -----------------------------------------------------------------------------

create or replace function public.record_daily_value_event(
  p_category_id uuid,
  p_entry_date date,
  p_quantity numeric,
  p_value_text text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_cat public.categories%rowtype;
  v_replaced_ids uuid[] := '{}';
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  select * into v_cat
  from public.categories
  where id = p_category_id and user_id = v_user_id;

  if not found then
    raise exception 'Categoría no encontrada';
  end if;

  with updated as (
    update public.events
    set deleted_at = now()
    where user_id = v_user_id
      and category_id = p_category_id
      and entry_date = p_entry_date
      and deleted_at is null
    returning id
  )
  select coalesce(array_agg(id), '{}') into v_replaced_ids from updated;

  insert into public.events (
    user_id, category_id, entry_date, quantity, value_text, note, source
  )
  values (
    v_user_id,
    p_category_id,
    p_entry_date,
    case when v_cat.type = 'text' then null else p_quantity end,
    nullif(trim(coalesce(p_value_text, '')), ''),
    nullif(trim(coalesce(p_note, '')), ''),
    'manual'
  )
  returning id into v_event_id;

  return jsonb_build_object(
    'event_id', v_event_id,
    'replaced_event_ids', to_jsonb(v_replaced_ids)
  );
end;
$$;

revoke all on function public.record_daily_value_event(uuid, date, numeric, text, text) from public;
grant execute on function public.record_daily_value_event(uuid, date, numeric, text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. RPC: merge_categories (fusionar categoría duplicada y archivar origen)
-- -----------------------------------------------------------------------------

create or replace function public.merge_categories(
  p_source_category_id uuid,
  p_target_category_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_source public.categories%rowtype;
  v_target public.categories%rowtype;
  v_moved integer := 0;
  v_deduped integer := 0;
begin
  if v_user_id is null then
    raise exception 'Usuario no autenticado';
  end if;

  if p_source_category_id = p_target_category_id then
    raise exception 'La categoría origen y destino deben ser distintas';
  end if;

  select * into v_source
  from public.categories
  where id = p_source_category_id and user_id = v_user_id;

  select * into v_target
  from public.categories
  where id = p_target_category_id and user_id = v_user_id;

  if v_source.id is null or v_target.id is null then
    raise exception 'No se encontraron ambas categorías para el usuario actual';
  end if;

  -- Mover eventos (incluyendo borrados suaves para conservar trazabilidad)
  update public.events
  set category_id = v_target.id
  where user_id = v_user_id
    and category_id = v_source.id;

  get diagnostics v_moved = row_count;

  -- Si el destino es daily_value, conservar únicamente el evento más reciente por día
  if v_target.mode = 'daily_value' then
    with ranked as (
      select
        id,
        row_number() over (
          partition by entry_date
          order by updated_at desc, created_at desc, id desc
        ) as rn
      from public.events
      where user_id = v_user_id
        and category_id = v_target.id
        and deleted_at is null
    )
    update public.events e
    set deleted_at = now()
    from ranked r
    where e.id = r.id and r.rn > 1;

    get diagnostics v_deduped = row_count;
  end if;

  -- Archivar la categoría origen
  update public.categories
  set archived = true
  where id = v_source.id and user_id = v_user_id;

  return jsonb_build_object(
    'ok', true,
    'moved_events', v_moved,
    'deduplicated_daily_events', v_deduped,
    'archived_source_id', v_source.id,
    'target_id', v_target.id
  );
end;
$$;

revoke all on function public.merge_categories(uuid, uuid) from public;
grant execute on function public.merge_categories(uuid, uuid) to authenticated;
