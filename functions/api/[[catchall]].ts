/**
 * Qorbiq AI Cloudflare Pages Modular Monolith Entrypoint
 * Dispatches /api/* traffic cleanly to domain modules with centralized CORS,
 * schema validation, Firebase JWT RBAC, and fault isolation.
 */

import { CORS_PREFLIGHT_HEADERS, CORS_RESPONSE_HEADERS, errorResponse, jsonResponse } from './_lib/http.ts';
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
      for (const [k, v] of Object.entries(CORS_RESPONSE_HEADERS)) {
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

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_PREFLIGHT_HEADERS });
  }

  if (url.pathname === '/api/health' || url.pathname === '/health') {
    return jsonResponse({
      status: 'healthy',
      app: 'Qorbiq AI Cloudflare Edge Modular Monolith',
      timestamp: new Date().toISOString()
    });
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

  for (const handler of moduleHandlers) {
    const res = await handler(ctx);
    if (res) return res;
  }

  return errorResponse('NOT_FOUND', `Route ${url.pathname} not found on edge API.`, 404);
};
