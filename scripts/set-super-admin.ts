/**
 * One-time server-side script to assign Firebase Custom Claims (`role: 'SUPER_ADMIN'`, `admin: true`)
 * to an existing Firebase Authentication administrator account.
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json npx tsx scripts/set-super-admin.ts --email admin@example.com
 *   # or by UID:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json npx tsx scripts/set-super-admin.ts --uid <FIREBASE_UID>
 */

import crypto from 'node:crypto';
import fs from 'node:fs';

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

interface LookupUserResponse {
  users?: Array<{
    localId: string;
    email?: string;
    customAttributes?: string;
  }>;
  error?: { message?: string };
}

function getArg(flag: string): string {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1].trim();
  }
  return '';
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getIdentityToolkitToken(sa: ServiceAccountJson): Promise<string> {
  const clientEmail = (sa.client_email || '').trim();
  const privateKey = (sa.private_key || '').replace(/\\n/g, '\n').trim();
  if (!clientEmail || !privateKey) {
    throw new Error('Service account JSON must contain client_email and private_key.');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600
    })
  );
  const unsigned = `${header}.${payload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), privateKey);
  const assertion = `${unsigned}.${base64Url(signature)}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    }).toString()
  });

  if (!res.ok) {
    throw new Error(`OAuth2 token exchange failed (${res.status})`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('OAuth2 response did not contain access_token');
  }
  return data.access_token;
}

async function main() {
  const targetEmail = getArg('--email').toLowerCase();
  const targetUid = getArg('--uid');
  if (!targetEmail && !targetUid) {
    console.error('Error: Provide --email <admin-email> or --uid <firebase-uid>');
    process.exit(1);
  }

  const credPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  let sa: ServiceAccountJson;
  if (credPath) {
    if (!fs.existsSync(credPath)) {
      console.error(`Error: Service account file not found at GOOGLE_APPLICATION_CREDENTIALS=${credPath}`);
      process.exit(1);
    }
    sa = JSON.parse(fs.readFileSync(credPath, 'utf8')) as ServiceAccountJson;
  } else {
    sa = {
      project_id: process.env.FIREBASE_PROJECT_ID,
      client_email: process.env.FIREBASE_CLIENT_EMAIL,
      private_key: process.env.FIREBASE_PRIVATE_KEY
    };
  }

  const projectId = (sa.project_id || process.env.FIREBASE_PROJECT_ID || '').trim();
  if (!projectId) {
    console.error('Error: Missing project_id. Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID.');
    process.exit(1);
  }

  const accessToken = await getIdentityToolkitToken(sa);
  const baseUrl = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}`;

  const lookupBody = targetUid ? { localId: [targetUid] } : { email: [targetEmail] };
  const lookupRes = await fetch(`${baseUrl}/accounts:lookup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(lookupBody)
  });

  const lookupJson = (await lookupRes.json()) as LookupUserResponse;
  if (!lookupRes.ok || !lookupJson.users || lookupJson.users.length === 0) {
    console.error('Error: Firebase user not found.', lookupJson.error?.message || '');
    process.exit(1);
  }

  const user = lookupJson.users[0];
  let existingClaims: Record<string, unknown> = {};
  if (user.customAttributes) {
    try {
      existingClaims = JSON.parse(user.customAttributes) as Record<string, unknown>;
    } catch {
      existingClaims = {};
    }
  }

  const updatedClaims = {
    ...existingClaims,
    role: 'SUPER_ADMIN',
    admin: true
  };

  const updateRes = await fetch(`${baseUrl}/accounts:update`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      localId: user.localId,
      customAttributes: JSON.stringify(updatedClaims)
    })
  });

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    console.error(`Error updating custom claims (${updateRes.status}):`, errText);
    process.exit(1);
  }

  console.log(
    JSON.stringify({
      success: true,
      projectId,
      uid: user.localId,
      email: user.email || targetEmail,
      claims: { role: 'SUPER_ADMIN', admin: true }
    })
  );
}

main().catch((err: unknown) => {
  console.error('Failed:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
