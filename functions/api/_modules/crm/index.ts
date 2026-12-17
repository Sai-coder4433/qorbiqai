import { createFirestoreDoc } from '../../_lib/firestore.repo.ts';
import { jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { PublicContactSchema } from '../../_lib/schemas.ts';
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
    const nowIso = new Date().toISOString();

    // Fault-isolated CRM persistence: failure must never disrupt website availability
    createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: 'crm_leads',
      docId: leadId,
      data: {
        id: leadId,
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone || '',
        businessName: parsed.data.businessName || '',
        category: parsed.data.category || 'General Inquiry',
        message: parsed.data.message,
        status: 'NEW',
        source: url.pathname,
        createdAt: nowIso
      }
    }).catch((err: unknown) => {
      console.warn('[crm] non-fatal lead save error:', err instanceof Error ? err.message : 'unknown');
    });

    return jsonResponse(
      {
        success: true,
        leadId,
        message: 'Your inquiry has been received. Our team will reach out shortly.'
      },
      201
    );
  }

  return null;
}
