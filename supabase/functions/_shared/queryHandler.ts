import type {
  HandlerEnv,
  HandlerRequest,
  HandlerResult,
  IngestRepository,
} from './types.ts';
import {
  AUTH_FAIL_LIMIT,
  GENERAL_LIMIT,
  extractClientIp,
  type RateLimiter,
} from './security.ts';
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
  now: Date = new Date(),
  rateLimiter?: RateLimiter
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

  const clientIp = extractClientIp(req.headers);
  const authFailBucket = `auth_fail:${clientIp}`;
  const reqBucket = `req:query:${clientIp}`;
  const rateHeaders: Record<string, string> = {};

  if (rateLimiter) {
    const blockStatus = await rateLimiter.peekBlock(authFailBucket);
    if (blockStatus.blocked) {
      return {
        status: 429,
        headers: {
          'Retry-After': String(blockStatus.retry_after_seconds),
        },
        body: {
          ok: false,
          error: 'Demasiados intentos fallidos. IP bloqueada temporalmente.',
          retry_after_seconds: blockStatus.retry_after_seconds,
        },
      };
    }

    const generalDecision = await rateLimiter.checkLimit(
      reqBucket,
      GENERAL_LIMIT.maxRequests,
      GENERAL_LIMIT.windowSeconds,
      GENERAL_LIMIT.blockSeconds
    );
    rateHeaders['X-RateLimit-Limit'] = String(generalDecision.limit);
    rateHeaders['X-RateLimit-Remaining'] = String(generalDecision.remaining);

    if (!generalDecision.allowed) {
      return {
        status: 429,
        headers: {
          ...rateHeaders,
          'Retry-After': String(generalDecision.retry_after_seconds),
        },
        body: {
          ok: false,
          error: 'Límite de peticiones excedido. Espera un momento antes de reintentar.',
          retry_after_seconds: generalDecision.retry_after_seconds,
        },
      };
    }
  }

  const providedKey = getHeader(req.headers, 'x-ingest-key') ?? '';
  if (!providedKey || !constantTimeEqual(providedKey, env.ingestKey)) {
    if (rateLimiter) {
      const failDecision = await rateLimiter.checkLimit(
        authFailBucket,
        AUTH_FAIL_LIMIT.maxRequests,
        AUTH_FAIL_LIMIT.windowSeconds,
        AUTH_FAIL_LIMIT.blockSeconds
      );
      if (!failDecision.allowed) {
        return {
          status: 429,
          headers: {
            ...rateHeaders,
            'Retry-After': String(failDecision.retry_after_seconds),
          },
          body: {
            ok: false,
            error: 'Demasiados intentos fallidos de autenticación. IP bloqueada temporalmente.',
            retry_after_seconds: failDecision.retry_after_seconds,
          },
        };
      }
    }

    return {
      status: 401,
      headers: rateHeaders,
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
      headers: rateHeaders,
      body: {
        ok: false,
        error: 'Parámetros de consulta inválidos.',
        details: validation.errors,
      },
    };
  }

  try {
    const result = await repo.queryTotals(env.ownerUserId, validation.data);
    return { status: 200, headers: rateHeaders, body: result };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al consultar totales.';
    return {
      status: 500,
      headers: rateHeaders,
      body: { ok: false, error: message },
    };
  }
}
