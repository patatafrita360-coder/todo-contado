-- =============================================================================
-- Todo Contado — Endurecimiento de seguridad y Rate Limiting persistente
-- Fecha: 2026-12-28
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Defensa en profundidad sobre RLS y privilegios de anon
-- -----------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.batches enable row level security;
alter table public.events enable row level security;

alter table public.categories force row level security;
alter table public.batches force row level security;
alter table public.events force row level security;

revoke all on table public.categories from anon;
revoke all on table public.batches from anon;
revoke all on table public.events from anon;

revoke all on table public.v_daily_category_totals from anon;
revoke all on table public.v_monthly_category_totals from anon;
revoke all on table public.v_yearly_category_totals from anon;
revoke all on table public.v_category_text_counts from anon;

revoke execute on function public.seed_default_categories(uuid) from public, anon;
revoke execute on function public.ingest_batch(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.query_totals(uuid, date, date, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.record_daily_value_event(uuid, date, numeric, text, text) from public, anon;
revoke execute on function public.merge_categories(uuid, uuid) from public, anon;

-- -----------------------------------------------------------------------------
-- 2. Tabla de rate limiting persistente (solo service_role)
-- -----------------------------------------------------------------------------

create table if not exists public.api_rate_limits (
  bucket_key text primary key,
  window_start timestamptz not null default now(),
  request_count integer not null default 0,
  blocked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.api_rate_limits enable row level security;
alter table public.api_rate_limits force row level security;

revoke all on table public.api_rate_limits from public, anon, authenticated;
grant all on table public.api_rate_limits to service_role;

-- -----------------------------------------------------------------------------
-- 3. RPC: peek_rate_limit_block (lectura sin extender bloqueo)
-- -----------------------------------------------------------------------------

create or replace function public.peek_rate_limit_block(p_bucket_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_blocked_until timestamptz;
  v_retry integer := 0;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Esta función solo puede ejecutarse desde el servidor (service_role)';
  end if;

  select blocked_until into v_blocked_until
  from public.api_rate_limits
  where bucket_key = p_bucket_key;

  if found and v_blocked_until is not null and v_blocked_until > now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - now())))::integer);
    return jsonb_build_object(
      'blocked', true,
      'retry_after_seconds', v_retry
    );
  end if;

  return jsonb_build_object(
    'blocked', false,
    'retry_after_seconds', 0
  );
end;
$$;

revoke all on function public.peek_rate_limit_block(text) from public, anon, authenticated;
grant execute on function public.peek_rate_limit_block(text) to service_role;

-- -----------------------------------------------------------------------------
-- 4. RPC: check_rate_limit (ventana fija atómica + bloqueo opcional)
-- -----------------------------------------------------------------------------

create or replace function public.check_rate_limit(
  p_bucket_key text,
  p_max_requests integer,
  p_window_seconds integer,
  p_block_seconds integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.api_rate_limits%rowtype;
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(1, p_window_seconds));
  v_remaining_window integer;
  v_block_secs integer;
  v_retry integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Esta función solo puede ejecutarse desde el servidor (service_role)';
  end if;

  if p_bucket_key is null or char_length(trim(p_bucket_key)) = 0 then
    raise exception 'p_bucket_key es obligatorio';
  end if;

  -- Serializa peticiones concurrentes sobre la misma clave
  perform pg_advisory_xact_lock(hashtextextended(p_bucket_key, 0));

  -- Limpieza oportunista de registros caducados (>24h)
  delete from public.api_rate_limits
  where updated_at < v_now - interval '24 hours';

  select * into v_row
  from public.api_rate_limits
  where bucket_key = p_bucket_key
  for update;

  -- Si está bloqueado actualmente, rechazar sin alargar indefinidamente
  if found and v_row.blocked_until is not null and v_row.blocked_until > v_now then
    v_retry := greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now())))::integer);
    return jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'limit', p_max_requests,
      'retry_after_seconds', v_retry
    );
  end if;

  -- Si no existe o la ventana expiró, reiniciar ventana
  if not found or (v_row.window_start + v_window) <= v_now then
    insert into public.api_rate_limits (bucket_key, window_start, request_count, blocked_until, updated_at)
    values (p_bucket_key, v_now, 1, null, v_now)
    on conflict (bucket_key) do update set
      window_start = v_now,
      request_count = 1,
      blocked_until = null,
      updated_at = v_now;

    return jsonb_build_object(
      'allowed', true,
      'remaining', greatest(0, p_max_requests - 1),
      'limit', p_max_requests,
      'retry_after_seconds', 0
    );
  end if;

  -- Incrementar contador dentro de la ventana actual
  v_row.request_count := v_row.request_count + 1;

  if v_row.request_count > p_max_requests then
    v_remaining_window := greatest(1, ceil(extract(epoch from ((v_row.window_start + v_window) - v_now)))::integer);
    v_block_secs := greatest(coalesce(p_block_seconds, 0), v_remaining_window);

    update public.api_rate_limits
    set
      request_count = v_row.request_count,
      blocked_until = v_now + make_interval(secs => v_block_secs),
      updated_at = v_now
    where bucket_key = p_bucket_key;

    return jsonb_build_object(
      'allowed', false,
      'remaining', 0,
      'limit', p_max_requests,
      'retry_after_seconds', v_block_secs
    );
  end if;

  update public.api_rate_limits
  set
    request_count = v_row.request_count,
    updated_at = v_now
  where bucket_key = p_bucket_key;

  return jsonb_build_object(
    'allowed', true,
    'remaining', greatest(0, p_max_requests - v_row.request_count),
    'limit', p_max_requests,
    'retry_after_seconds', 0
  );
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer, integer) to service_role;
