import { requireAdminAccess } from '../../_lib/auth.ts';
import { getFirebaseAdminAuthHeader } from '../../_lib/firebase-admin.ts';
import {
  createFirestoreDoc,
  getFirestoreDoc,
  patchFirestoreDoc,
  runFirestoreQuery
} from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { CrmLeadUpdateSchema, CrmNoteCreateSchema, PublicContactSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';

export async function handleCrmRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request } = ctx;

  // GET /api/public/compliance-settings
  if (url.pathname === '/api/public/compliance-settings' && request.method === 'GET') {
    return jsonResponse({
      companyName: 'Qorbiq AI',
      registeredEntity: 'SAI ANIL CHAKANKAR',
      country: 'India',
      supportEmail: 'chakankarsai@gmail.com',
      contactPhone: '+919876543210'
    });
  }

  // POST /api/public/contact or POST /api/crm/inquiry
  if (
    (url.pathname === '/api/public/contact' || url.pathname === '/api/crm/inquiry') &&
    request.method === 'POST'
  ) {
    const parsed = await parseValidatedBody(request, PublicContactSchema);
    if (!parsed.ok) return parsed.response;

    // Silent honeypot filter for automated bot submissions
    if (parsed.data.honeypot && parsed.data.honeypot.trim().length > 0) {
      return jsonResponse({
        success: true,
        leadId: `lead_${crypto.randomUUID().replace(/-/g, '').substring(0, 10)}`,
        message: 'Thank you for contacting Qorbiq AI.'
      });
    }

    const leadId = `lead_${crypto.randomUUID().replace(/-/g, '').substring(0, 12)}`;
    const notifId = `notif_${Date.now()}_${leadId.slice(-6)}`;
    const nowIso = new Date().toISOString();

    // Fault-isolated CRM persistence + admin notification + owner email alert
    (async () => {
      try {
        const adminHeader = await getFirebaseAdminAuthHeader({
          clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
          privateKey: ctx.env.FIREBASE_PRIVATE_KEY
        }).catch(() => null);

        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_leads',
          docId: leadId,
          authHeader: adminHeader || undefined,
          data: {
            id: leadId,
            name: parsed.data.name,
            email: parsed.data.email,
            phone: parsed.data.phone || '',
            businessName: parsed.data.businessName || '',
            category: parsed.data.category || 'General Inquiry',
            city: parsed.data.city || '',
            googleBusinessUrl: parsed.data.googleBusinessUrl || '',
            message: parsed.data.message || '',
            status: 'NEW',
            source: url.pathname,
            createdAt: nowIso,
            updatedAt: nowIso
          }
        });

        if (adminHeader) {
          await createFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'admin_notifications',
            docId: notifId,
            authHeader: adminHeader,
            data: {
              id: notifId,
              type: 'CONTACT_LEAD',
              title: `New Contact Inquiry: ${parsed.data.name}`,
              message: `${parsed.data.businessName ? `${parsed.data.businessName} · ` : ''}${parsed.data.phone || parsed.data.email}${parsed.data.message ? ` — ${parsed.data.message.slice(0, 100)}` : ''}`,
              leadId,
              read: false,
              link: '/super-admin/leads',
              createdAt: nowIso
            }
          }).catch(() => undefined);
        }

        const resendKey = (ctx.env.RESEND_API_KEY || '').trim();
        if (resendKey) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${resendKey}`
            },
            body: JSON.stringify({
              from: ctx.env.RESEND_FROM_EMAIL || 'Qorbiq AI Alerts <noreply@qorbiqai.com>',
              to: ['chakankarsai@gmail.com'],
              subject: `[Qorbiq AI Lead] ${parsed.data.name}${parsed.data.businessName ? ` (${parsed.data.businessName})` : ''}`,
              html: `
                <h2>New Contact Us Inquiry</h2>
                <p><strong>Name:</strong> ${parsed.data.name}</p>
                <p><strong>Email:</strong> ${parsed.data.email}</p>
                <p><strong>Phone:</strong> ${parsed.data.phone || '—'}</p>
                <p><strong>Business:</strong> ${parsed.data.businessName || '—'}</p>
                <p><strong>City:</strong> ${parsed.data.city || '—'}</p>
                <p><strong>Message:</strong> ${parsed.data.message || '—'}</p>
                <p><a href="https://qorbiqai.com/super-admin/leads">Open Contact Leads in Super Admin</a></p>
              `
            }),
            signal: AbortSignal.timeout(5000)
          }).catch(() => undefined);
        }
      } catch (err: unknown) {
        console.warn('[crm] non-fatal lead save error:', err instanceof Error ? err.message : 'unknown');
      }
    })();

    return jsonResponse(
      {
        success: true,
        leadId,
        message: 'Your inquiry has been received. Our team will reach out shortly.'
      },
      201
    );
  }

  // Admin Notifications (Master Super Admin or Employee with 'leads' section)
  if (url.pathname === '/api/crm/notifications' && request.method === 'GET') {
    const adminErr = await requireAdminAccess(ctx, 'leads');
    if (adminErr) return adminErr;
    const adminHeader = !ctx.authUser?.isMasterAdmin
      ? await getFirebaseAdminAuthHeader({
          clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
          privateKey: ctx.env.FIREBASE_PRIVATE_KEY
        }).catch(() => null)
      : null;
    const readAuth = adminHeader || ctx.authHeader;

    try {
      const [notifs, leads] = await Promise.all([
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'admin_notifications',
          orderByDescField: 'createdAt',
          limit: 30,
          authHeader: readAuth
        }).catch(() => []),
        runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'crm_leads',
          orderByDescField: 'createdAt',
          limit: 20,
          authHeader: readAuth
        }).catch(() => [])
      ]);

      const combined = notifs.length > 0
        ? notifs
        : leads.map((l) => ({
            id: `lead_notif_${String(l.id || '')}`,
            type: 'CONTACT_LEAD',
            title: `Contact Inquiry: ${String(l.name || 'Customer')}`,
            message: `${l.businessName ? `${String(l.businessName)} · ` : ''}${String(l.phone || l.email || '')}`,
            read: String(l.status || 'NEW').toUpperCase() !== 'NEW',
            link: '/super-admin/leads',
            createdAt: String(l.createdAt || new Date().toISOString())
          }));

      return jsonResponse({ notifications: combined });
    } catch {
      return jsonResponse({ notifications: [] });
    }
  }

  if (url.pathname === '/api/crm/notifications/read' && request.method === 'POST') {
    const adminErr = await requireAdminAccess(ctx, 'leads');
    if (adminErr) return adminErr;
    const adminHeader = await getFirebaseAdminAuthHeader({
      clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
      privateKey: ctx.env.FIREBASE_PRIVATE_KEY
    }).catch(() => null);
    const writeAuth = adminHeader || ctx.authHeader;
    try {
      const notifs = await runFirestoreQuery({
        projectId: ctx.projectId,
        apiKey: ctx.apiKey,
        collectionId: 'admin_notifications',
        limit: 30,
        authHeader: writeAuth
      }).catch(() => []);
      for (const n of notifs) {
        if (!n.read && n.id) {
          await patchFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'admin_notifications',
            docId: String(n.id),
            data: { read: true },
            authHeader: writeAuth
          }).catch(() => undefined);
        }
      }
    } catch {
      // ignore
    }
    return jsonResponse({ success: true });
  }

  // Admin CRM Lead Management Routes (Master Super Admin or Employee with 'leads' section enabled)
  if (url.pathname.startsWith('/api/crm/')) {
    const adminErr = await requireAdminAccess(ctx, 'leads');
    if (adminErr) return adminErr;
    const adminHeader = !ctx.authUser?.isMasterAdmin
      ? await getFirebaseAdminAuthHeader({
          clientEmail: ctx.env.FIREBASE_CLIENT_EMAIL,
          privateKey: ctx.env.FIREBASE_PRIVATE_KEY
        }).catch(() => null)
      : null;
    const readAuth = adminHeader || ctx.authHeader;

    if (url.pathname === '/api/crm/leads' && request.method === 'GET') {
      try {
        const leads = await runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'crm_leads',
          limit: 200,
          authHeader: readAuth
        });
        return jsonResponse({ leads });
      } catch (err: unknown) {
        console.warn('[crm] leads query unavailable:', err instanceof Error ? err.message : 'unknown');
        return jsonResponse({ leads: [] });
      }
    }

    const leadConvertMatch = url.pathname.match(/^\/api\/crm\/leads\/([^/]+)\/convert$/);
    if (leadConvertMatch && request.method === 'POST') {
      const leadId = decodeURIComponent(leadConvertMatch[1]).trim();
      try {
        const existing = await getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_leads',
          docId: leadId,
          authHeader: readAuth
        });
        if (!existing) {
          return errorResponse('LEAD_NOT_FOUND', 'Inquiry lead not found.', 404);
        }
        const nowIso = new Date().toISOString();
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_leads',
          docId: leadId,
          data: { status: 'CONVERTED', updatedAt: nowIso },
          authHeader: readAuth
        });
        return jsonResponse({ success: true, leadId, status: 'CONVERTED' });
      } catch (err: unknown) {
        return errorResponse(
          'CRM_CONVERT_FAILED',
          err instanceof Error ? err.message : 'Unable to convert lead.',
          502
        );
      }
    }

    const leadMatch = url.pathname.match(/^\/api\/crm\/leads\/([^/]+)$/);
    if (leadMatch && request.method === 'GET') {
      const leadId = decodeURIComponent(leadMatch[1]).trim();
      try {
        const [lead, notes] = await Promise.all([
          getFirestoreDoc({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionPath: 'crm_leads',
            docId: leadId,
            authHeader: readAuth
          }),
          runFirestoreQuery({
            projectId: ctx.projectId,
            apiKey: ctx.apiKey,
            collectionId: 'crm_notes',
            field: 'leadId',
            value: leadId,
            limit: 50,
            authHeader: readAuth
          }).catch(() => [])
        ]);
        if (!lead) {
          return errorResponse('LEAD_NOT_FOUND', 'Inquiry lead not found.', 404);
        }
        return jsonResponse({ lead, notes });
      } catch (err: unknown) {
        return errorResponse(
          'CRM_FETCH_FAILED',
          err instanceof Error ? err.message : 'Unable to load lead details.',
          502
        );
      }
    }

    if (leadMatch && (request.method === 'PATCH' || request.method === 'PUT')) {
      const leadId = decodeURIComponent(leadMatch[1]).trim();
      const parsed = await parseValidatedBody(request, CrmLeadUpdateSchema);
      if (!parsed.ok) return parsed.response;

      try {
        const existing = await getFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_leads',
          docId: leadId,
          authHeader: readAuth
        });
        if (!existing) {
          return errorResponse('LEAD_NOT_FOUND', 'Inquiry lead not found.', 404);
        }
        const updateData = { ...parsed.data, updatedAt: new Date().toISOString() };
        await patchFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_leads',
          docId: leadId,
          data: updateData,
          authHeader: readAuth
        });
        return jsonResponse({ success: true, lead: { ...existing, ...updateData } });
      } catch (err: unknown) {
        return errorResponse(
          'CRM_UPDATE_FAILED',
          err instanceof Error ? err.message : 'Unable to update lead.',
          502
        );
      }
    }

    if (url.pathname === '/api/crm/expiring-subscriptions' && request.method === 'GET') {
      const daysWindow = Math.max(1, Math.min(90, Number(url.searchParams.get('days') || 14)));
      try {
        const subs = await runFirestoreQuery({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionId: 'subscriptions',
          limit: 300,
          authHeader: readAuth
        });
        const nowMs = Date.now();
        const horizonMs = nowMs + daysWindow * 86_400_000;
        const expiring = subs
          .map((s) => {
            const validEnd = String(s.paidThroughDate || s.currentPeriodEnd || s.validUntil || '');
            const endMs = validEnd ? Date.parse(validEnd) : NaN;
            return {
              subscriptionId: String(s.id || s.subscriptionId || ''),
              businessId: String(s.businessId || s.shopId || ''),
              businessName: String(s.businessName || ''),
              planName: String(s.planName || ''),
              paymentSource: String(s.paymentSource || 'legacy_one_time'),
              subscriptionStatus: String(s.subscriptionStatus || s.status || ''),
              accessStatus: String(s.accessStatus || ''),
              paidThroughDate: validEnd,
              daysLeft: Number.isFinite(endMs) ? Math.ceil((endMs - nowMs) / 86_400_000) : null
            };
          })
          .filter((item) => {
            const endMs = item.paidThroughDate ? Date.parse(item.paidThroughDate) : NaN;
            const inDunning = item.subscriptionStatus === 'PAYMENT_FAILED' || item.subscriptionStatus === 'PAST_DUE';
            const expiringSoon = Number.isFinite(endMs) && endMs <= horizonMs;
            return inDunning || expiringSoon;
          });

        return jsonResponse({ subscriptions: expiring, expiringSubscriptions: expiring, daysWindow });
      } catch (err: unknown) {
        console.warn('[crm] expiring subscriptions query unavailable:', err instanceof Error ? err.message : 'unknown');
        return jsonResponse({ expiringSubscriptions: [], daysWindow });
      }
    }

    if (url.pathname === '/api/crm/notes' && request.method === 'POST') {
      const parsed = await parseValidatedBody(request, CrmNoteCreateSchema);
      if (!parsed.ok) return parsed.response;

      const noteId = `note_${crypto.randomUUID().replace(/-/g, '').substring(0, 12)}`;
      const note = {
        id: noteId,
        leadId: parsed.data.leadId,
        text: parsed.data.text,
        authorUid: ctx.authUser!.uid,
        authorEmail: ctx.authUser!.email || '',
        createdAt: new Date().toISOString()
      };
      try {
        await createFirestoreDoc({
          projectId: ctx.projectId,
          apiKey: ctx.apiKey,
          collectionPath: 'crm_notes',
          docId: noteId,
          data: note,
          authHeader: readAuth
        });
        return jsonResponse({ success: true, note }, 201);
      } catch (err: unknown) {
        return errorResponse(
          'CRM_NOTE_FAILED',
          err instanceof Error ? err.message : 'Unable to add note.',
          502
        );
      }
    }
  }

  return null;
}
