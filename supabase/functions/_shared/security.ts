import { getHeader } from './validation.ts';

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://patatafrita360-coder.github.io',
];

export const GENERAL_LIMIT = {
  maxRequests: 60,
  windowSeconds: 60,
  blockSeconds: 60,
} as const;

export const AUTH_FAIL_LIMIT = {
  maxRequests: 5,
  windowSeconds: 900, // 15 min
  blockSeconds: 900,  // 15 min lockout
} as const;

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  limit: number;
  retry_after_seconds: number;
}

export interface RateLimitBlockStatus {
  blocked: boolean;
  retry_after_seconds: number;
}

export interface RateLimiter {
  checkLimit(
    bucketKey: string,
    maxRequests: number,
    windowSeconds: number,
    blockSeconds?: number
  ): Promise<RateLimitDecision>;
  peekBlock(bucketKey: string): Promise<RateLimitBlockStatus>;
}

export function parseAllowedOrigins(envValue?: string): string[] {
  if (!envValue || !envValue.trim()) {
    return [...DEFAULT_ALLOWED_ORIGINS];
  }
  const origins = envValue
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => item.length > 0 && item !== '*');

  return origins.length > 0 ? origins : [...DEFAULT_ALLOWED_ORIGINS];
}

export function evaluateCors(
  origin: string | undefined,
  allowedOrigins: string[],
  methods: string
): { allowed: boolean; headers: Record<string, string> } {
  const normalizedOrigin = origin?.trim().replace(/\/+$/, '');

  // Peticiones servidor-a-servidor (Muse, curl, etc.) no envían cabecera Origin
  if (!normalizedOrigin) {
    return {
      allowed: true,
      headers: {
        'Access-Control-Allow-Origin': allowedOrigins[0] ?? DEFAULT_ALLOWED_ORIGINS[0],
        'Access-Control-Allow-Headers': 'content-type, x-ingest-key',
        'Access-Control-Allow-Methods': methods,
        Vary: 'Origin',
      },
    };
  }

  if (allowedOrigins.includes(normalizedOrigin)) {
    return {
      allowed: true,
      headers: {
        'Access-Control-Allow-Origin': normalizedOrigin,
        'Access-Control-Allow-Headers': 'content-type, x-ingest-key',
        'Access-Control-Allow-Methods': methods,
        Vary: 'Origin',
      },
    };
  }

  return {
    allowed: false,
    headers: {
      Vary: 'Origin',
    },
  };
}

export function extractClientIp(
  headers: Headers | Record<string, string | undefined>
): string {
  const cfIp = getHeader(headers, 'cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;

  const forwarded = getHeader(headers, 'x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;

  const realIp = getHeader(headers, 'x-real-ip')?.trim();
  if (realIp) return realIp;

  return 'unknown';
}
