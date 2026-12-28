import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleIngestRequest } from '../_shared/ingestHandler.ts';
import type {
  IngestRepository,
  IngestResponse,
  NormalizedIngestRequest,
  QueryParams,
  QueryResponse,
} from '../_shared/types.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-ingest-key, authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function createSupabaseRepo(): IngestRepository {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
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
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }
  }

  const env = {
    ingestKey: Deno.env.get('INGEST_API_KEY') ?? '',
    ownerUserId: Deno.env.get('OWNER_USER_ID') ?? '',
  };

  const result = await handleIngestRequest(
    { method: req.method, headers: req.headers, url: req.url, body },
    env,
    createSupabaseRepo()
  );

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
