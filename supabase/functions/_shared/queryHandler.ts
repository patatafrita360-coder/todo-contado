import type {
  HandlerEnv,
  HandlerRequest,
  HandlerResult,
  IngestRepository,
} from './types.ts';
import {
  constantTimeEqual,
  getHeader,
  validateQueryParams,
} from './validation.ts';

function extractRawParams(req: HandlerRequest): Record<string, string | undefined> {
  const params: Record<string, string | undefined> = {};

  if (req.url) {
    const parsed = new URL(req.url);
    parsed.searchParams.forEach((value, key) => {
      params[key] = value;
    });
  }

  if (req.method === 'POST' && req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    const body = req.body as Record<string, unknown>;
    const mapping: Record<string, string> = {
      from: 'from',
      to: 'to',
      category: 'category',
      category_slug: 'category',
      group: 'group',
      value_text: 'value_text',
      include_daily: 'include_daily',
    };
    for (const [bodyKey, paramKey] of Object.entries(mapping)) {
      const val = body[bodyKey];
      if (val !== undefined && val !== null) {
        params[paramKey] = String(val);
      }
    }
  }

  return params;
}

export async function handleQueryRequest(
  req: HandlerRequest,
  env: HandlerEnv,
  repo: IngestRepository,
  now: Date = new Date()
): Promise<HandlerResult> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return {
      status: 405,
      body: { ok: false, error: 'Método no permitido. Usa GET o POST.' },
    };
  }

  if (!env.ingestKey || !env.ownerUserId) {
    return {
      status: 500,
      body: {
        ok: false,
        error:
          'Configuración incompleta en el servidor (faltan INGEST_API_KEY u OWNER_USER_ID).',
      },
    };
  }

  const providedKey = getHeader(req.headers, 'x-ingest-key') ?? '';
  if (!providedKey || !constantTimeEqual(providedKey, env.ingestKey)) {
    return {
      status: 401,
      body: {
        ok: false,
        error: 'No autorizado. Cabecera x-ingest-key ausente o inválida.',
      },
    };
  }

  const rawParams = extractRawParams(req);
  const validation = validateQueryParams(rawParams, now);
  if (!validation.ok) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'Parámetros de consulta inválidos.',
        details: validation.errors,
      },
    };
  }

  try {
    const result = await repo.queryTotals(env.ownerUserId, validation.data);
    return { status: 200, body: result };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al consultar totales.';
    return {
      status: 500,
      body: { ok: false, error: message },
    };
  }
}
