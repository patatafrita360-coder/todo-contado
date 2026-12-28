import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { handleQueryRequest } from '../_shared/queryHandler.ts';
import {
  evaluateCors,
  parseAllowedOrigins,
  type RateLimitBlockStatus,
  type RateLimitDecision,
  type RateLimiter,
} from '../_shared/security.ts';
import type {
  IngestRepository,
  IngestResponse,
  NormalizedIngestRequest,
  QueryParams,
  QueryResponse,
} from '../_shared/types.ts';

function createSupabaseClient() {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createSupabaseRepo(supabase: SupabaseClient): IngestRepository {
  return {
    async ingestBatch(
      _userId: string,
      _payload: NormalizedIngestRequest
    ): Promise<IngestResponse> {
      throw new Error('Usa el endpoint /functions/v1/ingest para insertar lotes.');
    },

    async queryTotals(
      userId: string,
      params: QueryParams
    ): Promise<QueryResponse> {
      const { data, error } = await supabase.rpc('query_totals', {
        p_user_id: userId,
        p_from_date: params.from,
        p_to_date: params.to,
        p_category_slug: params.category ?? null,
        p_group: params.group ?? null,
        p_value_text: params.value_text ?? null,
        p_include_daily: params.include_daily,
      });

      if (error) {
        throw new Error(error.message);
      }

      return data as QueryResponse;
    },
  };
}

function createSupabaseRateLimiter(supabase: SupabaseClient): RateLimiter {
  return {
    async checkLimit(bucketKey, maxRequests, windowSeconds, blockSeconds = 0) {
      const { data, error } = await supabase.rpc('check_rate_limit', {
        p_bucket_key: bucketKey,
        p_max_requests: maxRequests,
        p_window_seconds: windowSeconds,
        p_block_seconds: blockSeconds,
      });
      if (error) throw new Error(error.message);
      return data as RateLimitDecision;
    },
    async peekBlock(bucketKey) {
      const { data, error } = await supabase.rpc('peek_rate_limit_block', {
        p_bucket_key: bucketKey,
      });
      if (error) throw new Error(error.message);
      return data as RateLimitBlockStatus;
    },
  };
}

Deno.serve(async (req: Request) => {
  const allowedOrigins = parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS'));
  const cors = evaluateCors(
    req.headers.get('origin') ?? undefined,
    allowedOrigins,
    'GET, POST, OPTIONS'
  );

  if (!cors.allowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Origen no permitido por la política CORS.',
      }),
      {
        status: 403,
        headers: { ...cors.headers, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors.headers });
  }

  let body: unknown = undefined;
  if (req.method === 'POST') {
    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      try {
        body = await req.json();
      } catch {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'El cuerpo de la petición no es un JSON válido.',
          }),
          {
            status: 400,
            headers: { ...cors.headers, 'Content-Type': 'application/json; charset=utf-8' },
          }
        );
      }
    }
  }

  const env = {
    ingestKey: Deno.env.get('INGEST_API_KEY') ?? '',
    ownerUserId: Deno.env.get('OWNER_USER_ID') ?? '',
  };

  const supabase = createSupabaseClient();
  const result = await handleQueryRequest(
    { method: req.method, headers: req.headers, url: req.url, body },
    env,
    createSupabaseRepo(supabase),
    new Date(),
    createSupabaseRateLimiter(supabase)
  );

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: {
      ...cors.headers,
      ...(result.headers ?? {}),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
});
