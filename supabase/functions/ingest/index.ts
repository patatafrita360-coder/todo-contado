import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { handleIngestRequest } from '../_shared/ingestHandler.ts';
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
      userId: string,
      payload: NormalizedIngestRequest
    ): Promise<IngestResponse> {
      const { data, error } = await supabase.rpc('ingest_batch', {
        p_user_id: userId,
        p_idempotency_key: payload.idempotency_key,
        p_source: payload.source,
        p_raw_text: payload.raw_text,
        p_entries: payload.entries,
      });

      if (error) {
        throw new Error(error.message);
      }

      return data as IngestResponse;
    },

    async queryTotals(
      _userId: string,
      _params: QueryParams
    ): Promise<QueryResponse> {
      throw new Error('Usa el endpoint /functions/v1/query para consultas.');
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
    'POST, OPTIONS'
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

  const env = {
    ingestKey: Deno.env.get('INGEST_API_KEY') ?? '',
    ownerUserId: Deno.env.get('OWNER_USER_ID') ?? '',
  };

  const supabase = createSupabaseClient();
  const result = await handleIngestRequest(
    { method: req.method, headers: req.headers, url: req.url, body },
    env,
    createSupabaseRepo(supabase),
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
