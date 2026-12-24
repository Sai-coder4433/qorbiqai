/**
 * Ultra-lightweight Customer QR / AI Review API client.
 * Intentionally has ZERO Firebase SDK / Recharts / Admin imports so /r/:code
 * loads with minimal initial JS (< 80 KB gzip target) over 4G mobile networks.
 */

export interface CustomerQrLookup {
  id: string;
  businessName: string;
  category: string;
  location: string;
  logoUrl?: string;
  googleReviewUrl: string;
  brandAccentColor?: string;
  supportedLanguages?: string[];
  qrLabel?: string;
  welcomeMessage?: string;
  experienceCards: Array<{ id: string; title: string; icon?: string; description?: string }>;
}

export interface CustomerDraftParams {
  customerFeedback?: string;
  customerExperience?: string;
  customerText?: string;
  selectedExperienceCards?: string[];
  selectedTopics?: string[];
  language?: string;
  businessName?: string;
  businessId?: string;
  uniqueCode?: string;
  sessionId?: string;
  iteration?: number;
  generationNumber?: number;
  requestId?: string;
  rating?: number;
  reviewLength?: 'short' | 'medium' | 'long';
}

export interface CustomerDraftResult {
  draft: string;
  iteration: number;
  sessionId?: string;
  requestId?: string;
  wordCount?: number;
  sentenceCount?: number;
  reviewId?: string;
  reviewLength?: 'short' | 'medium' | 'long';
  model?: string;
}

export function sanitizeReviewText(generatedText: string): string {
  if (!generatedText) return '';
  return generatedText
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[.,;:!?।॥"'“”‘’`()[\]{}<>\-–—_/\\|~@#$%^&*+=•·…]|\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function parsePublicJson(res: Response, fallbackMsg: string): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text || !text.trim()) {
    if (!res.ok) throw new Error(`${fallbackMsg} (Status ${res.status})`);
    return {};
  }
  const data = JSON.parse(text) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg = typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : fallbackMsg;
    throw new Error(errMsg);
  }
  return data;
}

export const customerApi = {
  async lookupQr(code: string): Promise<CustomerQrLookup> {
    const res = await fetch(`/api/public/qr-lookup/${encodeURIComponent(code)}`);
    const data = await parsePublicJson(res, 'QR code not found or inactive');
    return {
      id: String(data.businessId || data.id || ''),
      businessName: String(data.businessName || ''),
      category: String(data.category || ''),
      location: String(data.location || ''),
      logoUrl: typeof data.logoUrl === 'string' ? data.logoUrl : undefined,
      googleReviewUrl: String(data.googleReviewUrl || ''),
      brandAccentColor: typeof data.brandAccentColor === 'string' ? data.brandAccentColor : undefined,
      supportedLanguages: Array.isArray(data.supportedLanguages)
        ? data.supportedLanguages.map(String)
        : ['English', 'मराठी', 'हिंदी'],
      qrLabel: typeof data.qrLabel === 'string' ? data.qrLabel : undefined,
      welcomeMessage: typeof data.welcomeMessage === 'string' ? data.welcomeMessage : undefined,
      experienceCards: Array.isArray(data.experienceCards)
        ? (data.experienceCards as CustomerQrLookup['experienceCards'])
        : []
    };
  },

  async recordEvent(
    uniqueCode: string,
    eventType: 'PAGE_VIEW' | 'QR_SCAN' | 'CARD_SELECTED' | 'AI_DRAFT_GENERATED' | 'REVIEW_REGENERATED' | 'REVIEW_COPIED' | 'GOOGLE_REVIEW_CLICKED',
    metadata?: Record<string, unknown>
  ): Promise<void> {
    try {
      await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrCode: uniqueCode, eventType, metadata })
      });
    } catch {
      // Fault-isolated telemetry never blocks customer review experience
    }
  },

  async generateAiDraft(params: CustomerDraftParams): Promise<CustomerDraftResult> {
    const payload = {
      ...params,
      topics: params.selectedTopics || params.selectedExperienceCards || [],
      requestId:
        params.requestId ||
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`)
    };
    const res = await fetch('/api/ai/review-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await parsePublicJson(res, 'Failed to generate AI review draft');
    const cleanDraft = sanitizeReviewText(typeof data.draft === 'string' ? data.draft : '');
    return {
      draft: cleanDraft,
      iteration: Number(data.iteration || data.generationNumber || params.iteration || 1),
      sessionId: typeof data.sessionId === 'string' ? data.sessionId : params.sessionId,
      requestId: typeof data.requestId === 'string' ? data.requestId : payload.requestId,
      wordCount: typeof data.wordCount === 'number' ? data.wordCount : undefined,
      sentenceCount: typeof data.sentenceCount === 'number' ? data.sentenceCount : undefined,
      reviewId: typeof data.reviewId === 'string' ? data.reviewId : undefined,
      reviewLength: (data.reviewLength as CustomerDraftResult['reviewLength']) || params.reviewLength || 'short',
      model: typeof data.model === 'string' ? data.model : undefined
    };
  }
};
