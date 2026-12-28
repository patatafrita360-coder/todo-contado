import type {
  HandlerEnv,
  HandlerRequest,
  HandlerResult,
  IngestRepository,
} from './types.ts';
import {
  constantTimeEqual,
  getHeader,
  validateIngestPayload,
} from './validation.ts';

export async function handleIngestRequest(
  req: HandlerRequest,
  env: HandlerEnv,
  repo: IngestRepository
): Promise<HandlerResult> {
  if (req.method !== 'POST') {
    return {
      status: 405,
      body: { ok: false, error: 'Método no permitido. Usa POST.' },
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

  const validation = validateIngestPayload(req.body);
  if (!validation.ok) {
    return {
      status: 400,
      body: {
        ok: false,
        error: 'El lote contiene errores de validación. No se ha insertado ninguna entrada.',
        details: validation.errors,
      },
    };
  }

  try {
    const result = await repo.ingestBatch(env.ownerUserId, validation.data);
    return {
      status: result.duplicate ? 200 : 201,
      body: result,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno al procesar el lote.';
    const isClientError =
      message.includes('entries[') ||
      message.includes('inválido') ||
      message.includes('obligatorio') ||
      message.includes('requiere');

    return {
      status: isClientError ? 400 : 500,
      body: {
        ok: false,
        error: message,
      },
    };
  }
}
