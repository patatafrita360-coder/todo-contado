import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleQueryRequest } from '../_shared/queryHandler.ts';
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
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function createSupabaseRepo(): IngestRepository {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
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
            headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
          }
        );
      }
    }
  }

  const env = {
    ingestKey: Deno.env.get('INGEST_API_KEY') ?? '',
    ownerUserId: Deno.env.get('OWNER_USER_ID') ?? '',
  };

  const result = await handleQueryRequest(
    { method: req.method, headers: req.headers, url: req.url, body },
    env,
    createSupabaseRepo()
  );

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
});
