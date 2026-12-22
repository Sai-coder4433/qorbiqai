/**
 * Qorbiq AI Cloudflare Pages Modular Monolith Entrypoint
 * Dispatches /api/* traffic cleanly to domain modules with strict CORS allowlist,
 * security headers, rate limiting, schema validation, RBAC, and fault isolation.
 */

import {
  buildCorsPreflightHeaders,
  buildSecurityResponseHeaders,
  errorResponse,
  jsonResponse
} from './_lib/http.ts';
import {
  checkSlidingRateLimit,
  getHashedClientIp,
  verifyTurnstileIfConfigured
} from './_lib/rate-limit.ts';
import type { ApiContext, Env, PagesFunction } from './_lib/types.ts';
import { handleAdminRoutes } from './_modules/admin/index.ts';
import { handleAnalyticsRoutes } from './_modules/analytics/index.ts';
import { handleAuthRoutes } from './_modules/auth/index.ts';
import { handleBillingRoutes } from './_modules/billing/index.ts';
import { handleCrmRoutes } from './_modules/crm/index.ts';
import { handleQrRoutes } from './_modules/qr/index.ts';
import { handleReviewRoutes } from './_modules/reviews/index.ts';
import { handleShopRoutes } from './_modules/shops/index.ts';

async function tryExternalBackendProxy(request: Request, url: URL, env: Env): Promise<Response | null> {
  const configuredBackend = (env.BACKEND_SERVICE_URL || '').replace(/\/+$/, '');
  const isExternal = Boolean(
    configuredBackend &&
      !configuredBackend.includes('localhost') &&
      !configuredBackend.includes('127.0.0.1') &&
      (configuredBackend.startsWith('http://') || configuredBackend.startsWith('https://'))
  );
  if (!isExternal) return null;

  try {
    const upstreamUrl = new URL(configuredBackend);
    if (upstreamUrl.origin === url.origin) return null;

    const targetUrl = `${configuredBackend}${url.pathname}${url.search}`;
    const forwardHeaders = new Headers(request.headers);
    forwardHeaders.set('host', upstreamUrl.host);
    forwardHeaders.set('x-forwarded-host', url.host);
    forwardHeaders.set('x-forwarded-proto', url.protocol.replace(':', ''));
    forwardHeaders.delete('cf-connecting-ip');
    forwardHeaders.delete('cf-ray');
    forwardHeaders.delete('cf-visitor');
    forwardHeaders.delete('cf-ipcountry');
    forwardHeaders.delete('cf-worker');

    const requestInit: RequestInit = {
      method: request.method,
      headers: forwardHeaders,
      redirect: 'manual',
      signal: AbortSignal.timeout(8000)
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      requestInit.body = await request.arrayBuffer();
    }

    const backendResponse = await fetch(targetUrl, requestInit);
    const contentType = backendResponse.headers.get('content-type') || '';
    if (backendResponse.ok || contentType.includes('application/json')) {
      const responseHeaders = new Headers(backendResponse.headers);
      const secHeaders = buildSecurityResponseHeaders(request, env);
      for (const [k, v] of Object.entries(secHeaders)) {
        if (k !== 'Content-Type') responseHeaders.set(k, v);
      }
      return new Response(backendResponse.body, {
        status: backendResponse.status,
        statusText: backendResponse.statusText,
        headers: responseHeaders
      });
    }
    return null;
  } catch (err: unknown) {
    console.warn('[EdgeProxy] Upstream proxy skipped:', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

function withCorsAndSecurity(response: Response, request: Request, env: Env): Response {
  const secHeaders = buildSecurityResponseHeaders(request, env);
  const nextHeaders = new Headers(response.headers);
  for (const [k, v] of Object.entries(secHeaders)) {
    if (k === 'Content-Type' && nextHeaders.has('Content-Type')) continue;
    nextHeaders.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: nextHeaders
  });
}

async function applyPublicAbuseControls(
  request: Request,
  url: URL,
  env: Env
): Promise<Response | null> {
  if (url.pathname === '/api/ai/review-draft' && request.method === 'POST') {
    const turnstile = await verifyTurnstileIfConfigured({
      secretKey: env.TURNSTILE_SECRET_KEY,
      request
    });
    if (!turnstile.ok) {
      return errorResponse('TURNSTILE_FAILED', turnstile.error || 'Bot protection challenge failed.', 403);
    }
    const ipHash = await getHashedClientIp(request);
    const rl = checkSlidingRateLimit({ key: `ai_ip:${ipHash}`, limit: 30, windowMs: 60_000 });
    if (!rl.allowed) {
      return errorResponse(
        'RATE_LIMITED',
        'Too many AI review requests. Please wait a moment and try again.',
        429,
        undefined,
        { 'Retry-After': String(rl.retryAfterSeconds) }
      );
    }
  }

  if (
    (url.pathname === '/api/public/contact' || url.pathname === '/api/crm/inquiry') &&
    request.method === 'POST'
  ) {
    const turnstile = await verifyTurnstileIfConfigured({
      secretKey: env.TURNSTILE_SECRET_KEY,
      request
    });
    if (!turnstile.ok) {
      return errorResponse('TURNSTILE_FAILED', turnstile.error || 'Bot protection challenge failed.', 403);
    }
    const ipHash = await getHashedClientIp(request);
    const rl = checkSlidingRateLimit({ key: `contact_ip:${ipHash}`, limit: 10, windowMs: 300_000 });
    if (!rl.allowed) {
      return errorResponse(
        'RATE_LIMITED',
        'Too many contact submissions. Please wait a few minutes.',
        429,
        undefined,
        { 'Retry-After': String(rl.retryAfterSeconds) }
      );
    }
  }

  if (
    url.pathname.startsWith('/api/subscriptions/') &&
    request.method === 'POST'
  ) {
    const ipHash = await getHashedClientIp(request);
    const rl = checkSlidingRateLimit({ key: `billing_ip:${ipHash}`, limit: 40, windowMs: 60_000 });
    if (!rl.allowed) {
      return errorResponse(
        'RATE_LIMITED',
        'Too many billing requests. Please wait a minute and retry.',
        429,
        undefined,
        { 'Retry-After': String(rl.retryAfterSeconds) }
      );
    }
  }

  return null;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsPreflightHeaders(request, env) });
  }

  if (url.pathname === '/api/health' || url.pathname === '/health') {
    return withCorsAndSecurity(
      jsonResponse({
        status: 'healthy',
        app: 'Qorbiq AI Cloudflare Edge Modular Monolith',
        timestamp: new Date().toISOString()
      }),
      request,
      env
    );
  }

  const abuseBlock = await applyPublicAbuseControls(request, url, env);
  if (abuseBlock) {
    return withCorsAndSecurity(abuseBlock, request, env);
  }

  const proxied = await tryExternalBackendProxy(request, url, env);
  if (proxied) return proxied;

  const ctx: ApiContext = {
    request,
    url,
    env,
    projectId: env.FIREBASE_PROJECT_ID || 'localos-ai-prod-saas',
    apiKey: env.FIREBASE_API_KEY || 'AIzaSyAS99NZhb6Ia4fGZp-s5nrmxa7SHTLq7UQ',
    authHeader: request.headers.get('Authorization') || ''
  };

  const moduleHandlers = [
    handleAdminRoutes,
    handleAuthRoutes,
    handleBillingRoutes,
    handleShopRoutes,
    handleQrRoutes,
    handleReviewRoutes,
    handleAnalyticsRoutes,
    handleCrmRoutes
  ];

  try {
    for (const handler of moduleHandlers) {
      const res = await handler(ctx);
      if (res) return withCorsAndSecurity(res, request, env);
    }
  } catch (err: unknown) {
    console.error('[EdgeAPI] Unhandled route error:', err instanceof Error ? err.message : 'unknown');
    return withCorsAndSecurity(
      errorResponse(
        'INTERNAL_SERVER_ERROR',
        err instanceof Error ? err.message : 'Unexpected server error while processing API request.',
        500
      ),
      request,
      env
    );
  }

  return withCorsAndSecurity(
    errorResponse('NOT_FOUND', `Route ${url.pathname} not found on edge API.`, 404),
    request,
    env
  );
};
