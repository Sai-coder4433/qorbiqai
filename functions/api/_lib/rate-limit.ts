/**
 * Privacy-preserving sliding-window rate limiter, daily AI spend cap, and Turnstile verifier.
 * Never stores or logs raw full IP addresses (hashes IPs using WebCrypto SHA-256).
 */

interface WindowBucket {
  count: number;
  resetAtMs: number;
}

const rateBuckets = new Map<string, WindowBucket>();
const dailyShopCounters = new Map<string, { dayKey: string; count: number }>();

const MAX_BUCKET_ENTRIES = 5000;

function pruneExpiredBuckets(nowMs: number): void {
  if (rateBuckets.size < MAX_BUCKET_ENTRIES) return;
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAtMs <= nowMs) {
      rateBuckets.delete(key);
    }
  }
}

export async function getHashedClientIp(request: Request): Promise<string> {
  const rawIp =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawIp.trim()));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 8; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function checkSlidingRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const nowMs = Date.now();
  pruneExpiredBuckets(nowMs);

  const existing = rateBuckets.get(params.key);
  if (!existing || existing.resetAtMs <= nowMs) {
    rateBuckets.set(params.key, { count: 1, resetAtMs: nowMs + params.windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSeconds: Math.ceil(params.windowMs / 1000)
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
  if (existing.count > params.limit) {
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSeconds
  };
}

export function checkAndIncrementDailyShopAiCap(params: {
  shopId: string;
  configuredCap?: string;
}): { allowed: boolean; cap: number; used: number } {
  const parsedCap = Number.parseInt(params.configuredCap || '', 10);
  const cap = Number.isFinite(parsedCap) && parsedCap > 0 ? parsedCap : 200;
  const dayKey = new Date().toISOString().slice(0, 10);
  const key = `${params.shopId}:${dayKey}`;

  const current = dailyShopCounters.get(key);
  if (!current || current.dayKey !== dayKey) {
    dailyShopCounters.set(key, { dayKey, count: 1 });
    return { allowed: true, cap, used: 1 };
  }

  if (current.count >= cap) {
    return { allowed: false, cap, used: current.count };
  }

  current.count += 1;
  return { allowed: true, cap, used: current.count };
}

export async function verifyTurnstileIfConfigured(params: {
  secretKey?: string;
  request: Request;
}): Promise<{ ok: boolean; error?: string }> {
  const secret = (params.secretKey || '').trim();
  if (!secret) return { ok: true };

  const token = (params.request.headers.get('cf-turnstile-response') || '').trim();
  if (!token) {
    return { ok: false, error: 'Human verification challenge (Turnstile) is required.' };
  }

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token
      }).toString(),
      signal: AbortSignal.timeout(5000)
    });
    if (!res.ok) {
      return { ok: false, error: `Turnstile verification failed (${res.status}).` };
    }
    const json = (await res.json()) as { success?: boolean };
    if (!json.success) {
      return { ok: false, error: 'Turnstile challenge validation failed.' };
    }
    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Turnstile verification service error.'
    };
  }
}

export function resetRateLimitsForTests(): void {
  rateBuckets.clear();
  dailyShopCounters.clear();
}
