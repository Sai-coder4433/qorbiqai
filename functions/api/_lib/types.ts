import type { VerifiedAuthUser } from './auth.ts';

export interface Env {
  BACKEND_SERVICE_URL?: string;
  APP_BASE_URL?: string;
  CASHFREE_APP_ID?: string;
  CASHFREE_SECRET_KEY?: string;
  CASHFREE_SANDBOX_APP_ID?: string;
  CASHFREE_SANDBOX_SECRET_KEY?: string;
  CASHFREE_SUBSCRIPTIONS_API_VERSION?: string;
  CASHFREE_ENV?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  ALLOWED_ORIGINS?: string;
  TURNSTILE_SECRET_KEY?: string;
  DAILY_SHOP_AI_CAP?: string;
  REQUIRE_ADMIN_MFA?: string;
  MANUAL_APPROVAL_THRESHOLD?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  CRON_SECRET?: string;
}

export type PagesFunction<T = Env> = (context: {
  request: Request;
  env: T;
  params: Record<string, string | string[]>;
  next?: () => Promise<Response>;
}) => Promise<Response>;

export interface ApiContext {
  request: Request;
  url: URL;
  env: Env;
  projectId: string;
  apiKey: string;
  authHeader: string;
  authUser?: VerifiedAuthUser;
}

export type Role = VerifiedAuthUser['role'];
