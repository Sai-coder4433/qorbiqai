import { ZodSchema } from 'zod';

export const CORS_PREFLIGHT_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, x-webhook-signature, x-webhook-timestamp, x-client-id, x-client-secret, x-api-version, x-request-id',
  'Access-Control-Max-Age': '86400'
};

export const CORS_RESPONSE_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, x-webhook-signature, x-webhook-timestamp',
  'Content-Type': 'application/json'
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: CORS_RESPONSE_HEADERS
  });
}

export function errorResponse(
  code: string,
  message: string,
  status = 400,
  details?: unknown
): Response {
  const payload: Record<string, unknown> = { error: code, message };
  if (details !== undefined) {
    payload.details = details;
  }
  return jsonResponse(payload, status);
}

export async function parseValidatedBody<T>(
  request: Request,
  schema: ZodSchema<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let rawJson: unknown;
  try {
    rawJson = await request.json();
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
