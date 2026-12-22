/**
 * Typed Firestore REST repository with timeouts, bounded retry on 5xx/network errors,
 * and strict validation helpers.
 */

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

export interface FirestoreQueryRow {
  document?: FirestoreDocument;
  readTime?: string;
}

export function extractFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return val;
  const obj = val as Record<string, unknown>;
  if ('stringValue' in obj) return obj.stringValue;
  if ('integerValue' in obj) return parseInt(String(obj.integerValue), 10);
  if ('doubleValue' in obj) return Number(obj.doubleValue);
  if ('booleanValue' in obj) return obj.booleanValue;
  if ('timestampValue' in obj) return obj.timestampValue;
  if ('nullValue' in obj) return null;
  if ('arrayValue' in obj) {
    const arr = obj.arrayValue as { values?: unknown[] } | undefined;
    return Array.isArray(arr?.values) ? arr.values.map(extractFirestoreValue) : [];
  }
  if ('mapValue' in obj) {
    const mp = obj.mapValue as { fields?: Record<string, unknown> } | undefined;
    return mp?.fields ? parseFirestoreFields(mp.fields) : {};
  }
  return null;
}

export function parseFirestoreFields(fields: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    result[k] = extractFirestoreValue(v);
  }
  return result;
}

export function parseFirestoreDoc(doc: FirestoreDocument): Record<string, unknown> {
  const docId = doc.name ? doc.name.split('/').pop() || '' : '';
  const parsed = doc.fields ? parseFirestoreFields(doc.fields) : {};
  if (docId && !parsed.id) {
    parsed.id = docId;
  }
  return parsed;
}

export function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

async function fetchWithTimeoutRetry(
  url: string,
  init: RequestInit,
  timeoutMs = 5000,
  retries = 1
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (res.status >= 500 && attempt < retries) {
        continue;
      }
      return res;
    } catch (err: unknown) {
      lastError = err;
      if (attempt === retries) throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Firestore request failed');
}

export async function getFirestoreDoc(params: {
  projectId: string;
  apiKey: string;
  collectionPath: string;
  docId: string;
  authHeader?: string;
}): Promise<Record<string, unknown> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents/${params.collectionPath}/${encodeURIComponent(params.docId)}?key=${params.apiKey}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const res = await fetchWithTimeoutRetry(url, { method: 'GET', headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore GET ${params.collectionPath}/${params.docId} failed (${res.status})`);
  }
  const doc = (await res.json()) as FirestoreDocument;
  return parseFirestoreDoc(doc);
}

export async function runFirestoreQuery(params: {
  projectId: string;
  apiKey: string;
  collectionId: string;
  parentPath?: string;
  field?: string;
  value?: string;
  orderByDescField?: string;
  limit?: number;
  authHeader?: string;
}): Promise<Record<string, unknown>[]> {
  const parentPrefix = params.parentPath ? `/${params.parentPath.replace(/^\/+|\/+$/g, '')}` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents${parentPrefix}:runQuery?key=${params.apiKey}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: params.collectionId }]
  };
  if (params.field && params.value !== undefined) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: params.field },
        op: 'EQUAL',
        value: { stringValue: params.value }
      }
    };
  }
  if (params.orderByDescField) {
    structuredQuery.orderBy = [
      { field: { fieldPath: params.orderByDescField }, direction: 'DESCENDING' }
    ];
  }
  if (params.limit) {
    structuredQuery.limit = params.limit;
  }

  const res = await fetchWithTimeoutRetry(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ structuredQuery })
  });

  if (!res.ok) {
    throw new Error(`Firestore query on ${params.collectionId} failed (${res.status})`);
  }

  const rows = (await res.json()) as FirestoreQueryRow[];
  if (!Array.isArray(rows)) return [];
  const items: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (row.document) {
      items.push(parseFirestoreDoc(row.document));
    }
  }
  return items;
}

export async function createFirestoreDoc(params: {
  projectId: string;
  apiKey: string;
  collectionPath: string;
  data: Record<string, unknown>;
  docId?: string;
  authHeader?: string;
}): Promise<void> {
  const docQuery = params.docId ? `documentId=${encodeURIComponent(params.docId)}&` : '';
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents/${params.collectionPath}?${docQuery}key=${params.apiKey}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const res = await fetchWithTimeoutRetry(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ fields: toFirestoreFields(params.data) })
  });

  if (!res.ok) {
    throw new Error(`Firestore create on ${params.collectionPath} failed (${res.status})`);
  }
}

export async function patchFirestoreDoc(params: {
  projectId: string;
  apiKey: string;
  collectionPath: string;
  docId: string;
  data: Record<string, unknown>;
  authHeader?: string;
}): Promise<void> {
  const keys = Object.keys(params.data).filter((k) => params.data[k] !== undefined);
  const masks = keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents/${params.collectionPath}/${encodeURIComponent(params.docId)}?key=${params.apiKey}${masks ? `&${masks}` : ''}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const res = await fetchWithTimeoutRetry(url, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ fields: toFirestoreFields(params.data) })
  });

  if (!res.ok) {
    throw new Error(`Firestore patch on ${params.collectionPath}/${params.docId} failed (${res.status})`);
  }
}

export async function deleteFirestoreDoc(params: {
  projectId: string;
  apiKey: string;
  collectionPath: string;
  docId: string;
  authHeader?: string;
}): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents/${params.collectionPath}/${encodeURIComponent(params.docId)}?key=${params.apiKey}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const res = await fetchWithTimeoutRetry(url, { method: 'DELETE', headers });
  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(`Firestore DELETE ${params.collectionPath}/${params.docId} failed (${res.status})`);
  }
}

export function isValidGoogleReviewDestination(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'g.page' ||
      host.endsWith('.g.page') ||
      host === 'maps.app.goo.gl' ||
      host === 'search.google.com' ||
      host === 'www.google.com' ||
      host === 'google.com' ||
      host === 'maps.google.com' ||
      host.endsWith('.google.com')
    );
  } catch {
    return false;
  }
}

export class FirestoreConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FirestoreConflictError';
  }
}

export interface AtomicWriteOperation {
  collectionPath: string;
  docId: string;
  data: Record<string, unknown>;
  mustNotExist?: boolean;
}

/**
 * Executes an atomic Firestore `:commit` transaction with optional
 * `currentDocument.exists = false` preconditions. Throws `FirestoreConflictError`
 * on precondition failures / already-exists collisions (HTTP 409/400 FAILED_PRECONDITION).
 */
export async function commitFirestoreWrites(params: {
  projectId: string;
  apiKey: string;
  writes: AtomicWriteOperation[];
  authHeader?: string;
}): Promise<void> {
  if (params.writes.length === 0) return;
  const docBase = `projects/${params.projectId}/databases/(default)/documents`;
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents:commit?key=${params.apiKey}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const writes = params.writes.map((w) => {
    const writeObj: Record<string, unknown> = {
      update: {
        name: `${docBase}/${w.collectionPath}/${w.docId}`,
        fields: toFirestoreFields(w.data)
      }
    };
    if (w.mustNotExist) {
      writeObj.currentDocument = { exists: false };
    }
    return writeObj;
  });

  const res = await fetchWithTimeoutRetry(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ writes })
    },
    6000,
    0 // Never auto-retry an atomic commit with preconditions cleanly without caller awareness
  );

  if (res.status === 409) {
    throw new FirestoreConflictError('Fingerprint or review lock already exists (409 conflict).');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    if (
      res.status === 400 &&
      (errText.includes('ALREADY_EXISTS') || errText.includes('FAILED_PRECONDITION'))
    ) {
      throw new FirestoreConflictError('Atomic uniqueness lock precondition failed.');
    }
    throw new Error(`Firestore atomic commit failed (${res.status}): ${errText.slice(0, 200)}`);
  }
}

/**
 * Runs a structured Firestore query with an `IN` filter on up to 30 string values
 * and optional orderBy descending timestamp.
 */
export async function runFirestoreInQuery(params: {
  projectId: string;
  apiKey: string;
  collectionId: string;
  field: string;
  values: string[];
  limit?: number;
  authHeader?: string;
}): Promise<Record<string, unknown>[]> {
  if (params.values.length === 0) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents:runQuery?key=${params.apiKey}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId: params.collectionId }],
    where: {
      fieldFilter: {
        field: { fieldPath: params.field },
        op: 'IN',
        value: {
          arrayValue: {
            values: params.values.slice(0, 30).map((v) => ({ stringValue: v }))
          }
        }
      }
    },
    limit: params.limit ?? 100
  };

  const res = await fetchWithTimeoutRetry(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ structuredQuery })
  });

  if (!res.ok) {
    throw new Error(`Firestore IN query on ${params.collectionId} failed (${res.status})`);
  }

  const rows = (await res.json()) as FirestoreQueryRow[];
  if (!Array.isArray(rows)) return [];
  const items: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (row.document) {
      items.push(parseFirestoreDoc(row.document));
    }
  }
  return items;
}

/**
 * Atomically increments integer counters on a Firestore document via `:commit`
 * `fieldTransforms` (`increment`), ensuring concurrent workers never overwrite counts.
 */
export async function incrementFirestoreCounters(params: {
  projectId: string;
  apiKey: string;
  collectionPath: string;
  docId: string;
  increments: Record<string, number>;
  setFields?: Record<string, unknown>;
  authHeader?: string;
}): Promise<void> {
  const entries = Object.entries(params.increments).filter(([, delta]) => Number.isFinite(delta) && delta !== 0);
  if (entries.length === 0 && (!params.setFields || Object.keys(params.setFields).length === 0)) {
    return;
  }

  const docBase = `projects/${params.projectId}/databases/(default)/documents`;
  const docName = `${docBase}/${params.collectionPath}/${params.docId}`;
  const url = `https://firestore.googleapis.com/v1/projects/${params.projectId}/databases/(default)/documents:commit?key=${params.apiKey}`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authHeader) headers.Authorization = params.authHeader;

  const writes: Record<string, unknown>[] = [];
  if (params.setFields && Object.keys(params.setFields).length > 0) {
    const fieldPaths = Object.keys(params.setFields).filter((k) => params.setFields![k] !== undefined);
    if (fieldPaths.length > 0) {
      writes.push({
        update: {
          name: docName,
          fields: toFirestoreFields(params.setFields)
        },
        updateMask: { fieldPaths }
      });
    }
  }
  if (entries.length > 0) {
    writes.push({
      transform: {
        document: docName,
        fieldTransforms: entries.map(([fieldPath, delta]) => ({
          fieldPath,
          increment: { integerValue: String(Math.trunc(delta)) }
        }))
      }
    });
  }

  const res = await fetchWithTimeoutRetry(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ writes })
    },
    5000,
    1
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore counter increment failed (${res.status}): ${errText.slice(0, 160)}`);
  }
}
