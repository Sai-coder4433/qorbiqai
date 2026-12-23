/**
 * Master Super Admin Exclusive Employee & Section-Level Access Control API.
 * Strictly guarded so ONLY Master Super Admin (role === 'SUPER_ADMIN') can manage employees.
 */

import { ALL_ADMIN_SECTIONS, sanitizeEmployeeSections } from '../../_lib/admin-sections.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  createFirestoreDoc,
  deleteFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { AdminEmployeeCreateSchema, AdminEmployeeUpdateSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';

async function ensureEmployeeFirebaseAccount(params: {
  projectId: string;
  adminAuthHeader: string;
  email: string;
  displayName: string;
  password?: string;
}): Promise<{ ok: true; uid: string; existed: boolean; inviteSent: boolean } | { ok: false; message: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const baseIdp = `https://identitytoolkit.googleapis.com/v1/projects/${params.projectId}`;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: params.adminAuthHeader
  };

  let uid = '';
  let existed = false;

  try {
    const lookupRes = await fetch(`${baseIdp}/accounts:lookup`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: [cleanEmail] }),
      signal: AbortSignal.timeout(6000)
    });
    if (lookupRes.ok) {
      const json = (await lookupRes.json()) as { users?: Array<{ localId?: string }> };
      if (json.users?.[0]?.localId) {
        uid = json.users[0].localId;
        existed = true;
      }
    }
  } catch (err: unknown) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to lookup employee Firebase account.'
    };
  }

  if (!uid) {
    const createPayload: Record<string, unknown> = {
      email: cleanEmail,
      displayName: params.displayName,
      emailVerified: false
    };
    if (params.password && params.password.trim().length >= 8) {
      createPayload.password = params.password.trim();
    }

    const createRes = await fetch(`${baseIdp}/accounts`, {
      method: 'POST',
      headers,
      body: JSON.stringify(createPayload),
      signal: AbortSignal.timeout(6000)
    });
    if (!createRes.ok) {
      const errJson = (await createRes.json().catch(() => ({}))) as { error?: { message?: string } };
      return {
        ok: false,
        message: errJson?.error?.message || `Failed to create Firebase login for employee (${createRes.status}).`
      };
    }
    const created = (await createRes.json()) as { localId?: string };
    uid = created.localId || '';
  }

  if (!uid) {
    return { ok: false, message: 'Firebase account UID was not returned for employee.' };
  }

  // Send password setup link if no password was specified on creation
  let inviteSent = false;
  if (!existed && (!params.password || params.password.trim().length < 8)) {
    try {
      const oobRes = await fetch(`${baseIdp}/accounts:sendOobCode`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ requestType: 'PASSWORD_RESET', email: cleanEmail }),
        signal: AbortSignal.timeout(6000)
      });
      inviteSent = oobRes.ok;
    } catch {
      inviteSent = false;
    }
  }

  return { ok: true, uid, existed, inviteSent };
}

function sanitizeEmployeeOutput(doc: Record<string, unknown>) {
  const allowedSections = sanitizeEmployeeSections(doc.allowedSections ?? doc.permissions);
  return {
    uid: String(doc.uid || doc.id || ''),
    name: String(doc.name || ''),
    email: String(doc.email || ''),
    phone: String(doc.phone || ''),
    role: String(doc.role || 'STAFF'),
    department: String(doc.department || 'Operations'),
    status: doc.status === 'suspended' ? 'suspended' : 'active',
    portalAccess: doc.portalAccess !== false && allowedSections.length > 0,
    allowedSections,
    permissions: allowedSections,
    createdBy: String(doc.createdBy || ''),
    createdAt: String(doc.createdAt || ''),
    updatedAt: String(doc.updatedAt || '')
  };
}

export async function handleAdminEmployeeRoutes(
  ctx: ApiContext,
  recordAudit: (
    ctx: ApiContext,
    action: string,
    targetCollection: string,
    targetId: string,
    metadata?: Record<string, unknown>
  ) => Promise<void>
): Promise<Response | null> {
  const { url, request, env } = ctx;

  if (!url.pathname.startsWith('/api/admin/employees')) {
    return null;
  }

  // Only Master Super Admin may manage employees & grant/revoke Super Admin section access
  if (!ctx.authUser?.isMasterAdmin) {
    return errorResponse(
      'MASTER_ADMIN_REQUIRED',
      'Only Master Super Admin can manage employee access and section permissions.',
      403
    );
  }

  const adminHeader = await getFirebaseAdminAuthHeader({
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: env.FIREBASE_PRIVATE_KEY
  }).catch(() => null);
  const auth = adminHeader || ctx.authHeader;

  // GET /api/admin/employees
  if (url.pathname === '/api/admin/employees' && request.method === 'GET') {
    const docs = await runFirestoreQuery({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionId: 'employees',
      limit: 200,
      authHeader: auth
    }).catch(() => []);

    const employees = docs
      .map(sanitizeEmployeeOutput)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return jsonResponse({
      employees,
      availableSections: ALL_ADMIN_SECTIONS.filter((s) => s !== 'employees')
    });
  }

  // POST /api/admin/employees
  if (url.pathname === '/api/admin/employees' && request.method === 'POST') {
    const parsed = await parseValidatedBody(request, AdminEmployeeCreateSchema);
    if (!parsed.ok) return parsed.response;

    if (!adminHeader) {
      return errorResponse(
        'ADMIN_SERVICE_UNAVAILABLE',
        'Firebase Admin credentials are required to provision employee access.',
        503
      );
    }

    const cleanEmail = parsed.data.email.trim().toLowerCase();
    if (cleanEmail === (ctx.authUser?.email || '').toLowerCase()) {
      return errorResponse('INVALID_EMPLOYEE_EMAIL', 'Cannot add Master Super Admin as a restricted employee.', 400);
    }

    const allowedSections = sanitizeEmployeeSections(parsed.data.allowedSections);
    if (allowedSections.length === 0) {
      return errorResponse(
        'SECTIONS_REQUIRED',
        'Select at least one valid Super Admin section for the employee.',
        400
      );
    }

    const fbRes = await ensureEmployeeFirebaseAccount({
      projectId: ctx.projectId,
      adminAuthHeader: adminHeader,
      email: cleanEmail,
      displayName: parsed.data.name.trim(),
      password: parsed.data.password
    });

    if (!fbRes.ok) {
      return errorResponse('EMPLOYEE_AUTH_PROVISION_FAILED', fbRes.message, 422);
    }

    const nowIso = new Date().toISOString();
    const record = {
      uid: fbRes.uid,
      name: parsed.data.name.trim(),
      email: cleanEmail,
      phone: parsed.data.phone.trim(),
      role: parsed.data.role,
      department: (parsed.data.department || 'Operations').trim(),
      status: 'active',
      portalAccess: true,
      allowedSections,
      permissions: allowedSections,
      createdBy: ctx.authUser.email,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    const existing = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'employees',
      docId: fbRes.uid,
      authHeader: auth
    }).catch(() => null);

    if (existing) {
      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'employees',
        docId: fbRes.uid,
        data: { ...record, createdAt: existing.createdAt || nowIso },
        authHeader: auth
      });
    } else {
      await createFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'employees',
        docId: fbRes.uid,
        data: record,
        authHeader: auth
      });
    }

    await recordAudit(ctx, 'EMPLOYEE_ACCESS_GRANTED', 'employees', fbRes.uid, {
      email: cleanEmail,
      role: parsed.data.role,
      allowedSections
    });

    return jsonResponse(
      {
        success: true,
        employee: sanitizeEmployeeOutput(record),
        existed: fbRes.existed,
        inviteSent: fbRes.inviteSent
      },
      201
    );
  }

  // PUT/DELETE /api/admin/employees/:uid
  const empMatch = url.pathname.match(/^\/api\/admin\/employees\/([^/]+)$/);
  if (empMatch) {
    const uid = decodeURIComponent(empMatch[1]).trim();
    const existing = await getFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'employees',
      docId: uid,
      authHeader: auth
    }).catch(() => null);

    if (!existing) {
      return errorResponse('EMPLOYEE_NOT_FOUND', 'Employee record not found.', 404);
    }

    if (request.method === 'PUT') {
      const parsed = await parseValidatedBody(request, AdminEmployeeUpdateSchema);
      if (!parsed.ok) return parsed.response;

      const d = parsed.data;
      if (d.password && d.password.trim().length >= 8 && adminHeader) {
        await fetch(
          `https://identitytoolkit.googleapis.com/v1/projects/${ctx.projectId}/accounts:update`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: adminHeader
            },
            body: JSON.stringify({ localId: uid, password: d.password.trim() }),
            signal: AbortSignal.timeout(6000)
          }
        ).catch(() => undefined);
      }

      const nextSections =
        d.allowedSections !== undefined
          ? sanitizeEmployeeSections(d.allowedSections)
          : sanitizeEmployeeSections(existing.allowedSections ?? existing.permissions);

      const updates: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
        allowedSections: nextSections,
        permissions: nextSections,
        portalAccess: d.portalAccess !== undefined ? d.portalAccess : nextSections.length > 0
      };
      if (d.name) updates.name = d.name.trim();
      if (d.phone) updates.phone = d.phone.trim();
      if (d.role) updates.role = d.role;
      if (d.department !== undefined) updates.department = d.department.trim() || 'Operations';
      if (d.status) updates.status = d.status;

      await patchFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'employees',
        docId: uid,
        data: updates,
        authHeader: auth
      });

      await recordAudit(ctx, 'EMPLOYEE_ACCESS_UPDATED', 'employees', uid, {
        status: updates.status || existing.status,
        allowedSections: nextSections
      });

      return jsonResponse({
        success: true,
        employee: sanitizeEmployeeOutput({ ...existing, ...updates })
      });
    }

    if (request.method === 'DELETE') {
      await deleteFirestoreDoc({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionPath: 'employees',
        docId: uid,
        authHeader: auth
      });

      await recordAudit(ctx, 'EMPLOYEE_ACCESS_REVOKED', 'employees', uid, {
        email: existing.email
      });

      return jsonResponse({ success: true, uid });
    }
  }

  return null;
}
