import { ZodSchema } from 'zod';
import type { Env } from './types.ts';

const MAX_JSON_BODY_BYTES = 65_536; // 64 KB hard limit on JSON payloads

const DEFAULT_ALLOWED_ORIGINS = new Set<string>([
  'https://qorbiqai.com',
  'https://www.qorbiqai.com',
  'https://qorbiqai.pages.dev',
  'https://staging.qorbiqai.com',
  'http://localhost:3000',
  'http://localhost:5173'
]);

export function resolveAllowedCorsOrigin(request?: Request, env?: Env): string {
  const origin = (request?.headers.get('Origin') || '').trim();
  if (!origin) return 'https://qorbiqai.com';

  if (DEFAULT_ALLOWED_ORIGINS.has(origin)) return origin;

  // Allow Cloudflare preview subdomains for qorbiqai.pages.dev
  if (/^https:\/\/[a-z0-9-]+\.qorbiqai\.pages\.dev$/i.test(origin)) {
    return origin;
  }

  if (env?.ALLOWED_ORIGINS) {
    const extras = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
    if (extras.includes(origin)) return origin;
  }

  return 'https://qorbiqai.com';
}

export function buildCorsPreflightHeaders(request?: Request, env?: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveAllowedCorsOrigin(request, env),
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, x-webhook-signature, x-webhook-timestamp, x-client-id, x-client-secret, x-api-version, x-request-id, cf-turnstile-response',
    'Access-Control-Max-Age': '86400'
  };
}

export function buildSecurityResponseHeaders(request?: Request, env?: Env): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveAllowedCorsOrigin(request, env),
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, x-webhook-signature, x-webhook-timestamp, cf-turnstile-response',
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Cache-Control': 'no-store'
  };
}

export const CORS_PREFLIGHT_HEADERS: Record<string, string> = buildCorsPreflightHeaders();
export const CORS_RESPONSE_HEADERS: Record<string, string> = buildSecurityResponseHeaders();

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: extraHeaders
      ? { ...CORS_RESPONSE_HEADERS, ...extraHeaders }
      : CORS_RESPONSE_HEADERS
  });
}

export function errorResponse(
  code: string,
  message: string,
  status = 400,
  details?: unknown,
  extraHeaders?: Record<string, string>
): Response {
  const payload: Record<string, unknown> = { error: code, message };
  if (details !== undefined) {
    payload.details = details;
  }
  return jsonResponse(payload, status, extraHeaders);
}

export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodSchema<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_JSON_BODY_BYTES) {
      return {
        ok: false,
        response: errorResponse(
          'PAYLOAD_TOO_LARGE',
          `Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit.`,
          413
        )
      };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: errorResponse('INVALID_BODY', 'Unable to read request body.', 400)
    };
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_JSON_BODY_BYTES) {
    return {
      ok: false,
      response: errorResponse(
        'PAYLOAD_TOO_LARGE',
        `Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit.`,
        413
      )
    };
  }

  let rawJson: unknown;
  try {
    rawJson = rawText ? JSON.parse(rawText) : {};
  } catch {
    return {
      ok: false,
      response: errorResponse('INVALID_JSON', 'Request body must be valid JSON.', 400)
    };
  }

  const parsed = schema.safeParse(rawJson);
  if (!parsed.success) {
    const fieldErrors = parsed.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message
    }));
    return {
      ok: false,
      response: errorResponse(
        'VALIDATION_ERROR',
        fieldErrors[0]?.message || 'Request validation failed.',
        400,
        fieldErrors
      )
    };
  }

  return { ok: true, data: parsed.data };
}
