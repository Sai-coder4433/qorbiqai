/**
 * Cryptographic Cashfree Webhook HMAC-SHA256 verification using WebCrypto.
 * Matches Cashfree PG 2023-08-01 webhook signature scheme:
 * base64(HMAC_SHA256(secretKey, timestamp + rawBody))
 */

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function verifyCashfreeWebhookSignature(params: {
  secretKey: string | undefined;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { secretKey, timestamp, signature, rawBody } = params;

  if (!secretKey || secretKey.trim().length === 0) {
    return { ok: false, error: 'Webhook secret not configured.' };
  }
  if (!timestamp || !signature) {
    return { ok: false, error: 'Missing webhook signature headers.' };
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secretKey.trim()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const payloadBytes = encoder.encode(`${timestamp}${rawBody}`);
  const macBuffer = await crypto.subtle.sign('HMAC', key, payloadBytes);
  const macBytes = new Uint8Array(macBuffer);

  let binary = '';
  for (let i = 0; i < macBytes.length; i++) {
    binary += String.fromCharCode(macBytes[i]);
  }
  const expectedBase64 = btoa(binary);

  if (!timingSafeEqual(expectedBase64, signature.trim())) {
    return { ok: false, error: 'Invalid Cashfree webhook signature.' };
  }

  return { ok: true };
}
