import { auth } from './firebase.ts';
import { fetchSingleShopFromFirestore } from './firestore-sync.ts';

export interface BusinessCategoryInfo {
  id: string;
  name: string;
  icon: string;
  placeholderPrompt: string;
  topics: Array<{ id: string; label: string; text: string }>;
}

export interface BusinessData {
  id: string;
  shopId?: string;
  ownerUid: string;
  businessName: string;
  shopName?: string;
  category: string;
  mainCategory?: string;
  subcategory?: string;
  customCategory?: string;
  description?: string;
  country: string;
  state: string;
  city: string;
  preferredLanguage: string;
  primaryLanguage?: string; // alias for preferredLanguage
  email?: string;
  logoUrl?: string;
  website?: string;
  phone?: string;
  location?: string;
  categoryDetails: Record<string, any>;
  customFields?: Array<{ key: string; value: string }>;
  verifiedFacts?: Array<{
    id: string;
    businessId?: string;
    type: 'service' | 'product' | 'highlight' | 'trade_policy';
    title: string;
    description: string;
    source: 'owner' | 'ai';
    verified: boolean;
    createdAt?: string;
    updatedAt?: string;
  }>;
  googleReviewUrl: string;
  googleReviewVerified?: boolean;
  googleReviewStatus?: 'not_configured' | 'pending_verification' | 'owner_confirmed' | 'failed' | 'rejected' | 'unverified';
  googleReviewVerifiedAt?: string;
  googlePlaceName?: string;
  googleProfileConnected?: boolean;
  customerHeading?: string;
  welcomeMessage?: string;
  brandAccentColor?: string;
  supportedLanguages?: string[];
  tonePreference?: 'natural' | 'simple' | 'warm' | 'professional' | 'conversational';
  visitQuestions?: string[];
  experienceCards?: Array<{ id: string; icon?: string; title: string; placeholder?: string; enabled?: boolean; }>;
  onboardingStatus?: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'REVIEW_URL_PENDING' | 'TOPICS_REVIEW' | 'QR_NFC_SETUP' | 'payment_required';
  onboardingCompleted: boolean;
  onboardingCompletedAt?: string;
  onboardingVersion?: string;
  businessProfileCompleted?: boolean;
  googleReviewConfigured?: boolean;
  aiTopicsGenerated?: boolean;
  nfcCardAssigned?: boolean;
  launchReady?: boolean;
  onboardingStep: number;
  status: 'active' | 'suspended';
  uniqueCode?: string;
  uniqueQrCode?: string;
  scanCount?: number;
  subscriptionId?: string;
  subscription?: SubscriptionData & { business?: any };
  createdAt: string;
  updatedAt: string;
}


export interface ReviewFlowAiAnalysisResult {
  businessType: string;
  summary: string;
  categoryMismatch?: boolean;
  mismatchWarning?: string;
  suggestedCategory?: string;
  likelyServices: Array<{ id: string; title: string; description: string; reason?: string }>;
  likelyProducts: Array<{ id: string; title: string; description: string; reason?: string }>;
  possibleHighlights: Array<{ id: string; title: string; description: string; reason?: string }>;
  customerExperienceTopics: Array<{ id: string; topic: string; description: string }>;
  followUpQuestions: string[];
  isVague?: boolean;
  confidence: 'high' | 'medium' | 'low';
}

export interface NfcCardData {
  id: string;
  businessId: string;
  businessName?: string;
  ownerUid: string;
  uniqueCode: string;
  dynamicUrl: string;
  status: 'ACTIVE' | 'INACTIVE';
  totalTaps: number;
  lastTapAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface QrCodeData {
  id: string;
  businessId: string;
  ownerUid: string;
  label: string;
  uniqueCode: string;
  destinationUrl: string;
  status: 'ACTIVE' | 'PAUSED';
  scanCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionData {
  id: string;
  ownerUid: string;
  userId?: string;
  businessId?: string; // isolated per-business subscription link
  planId: 'starter' | 'reviewflow_pro' | 'reviewflow_unlimited' | string;
  planName: string;
  status:
    | 'active'
    | 'trialing'
    | 'expired'
    | 'EXPIRED'
    | 'suspended'
    | 'ACTIVE'
    | 'SUSPENDED'
    | 'pending'
    | 'authorization_pending'
    | 'payment_failed'
    | 'past_due'
    | 'cancellation_pending'
    | 'cancelled'
    | 'PAST_DUE'
    | 'CANCELLED';
  createdAt?: string;
  updatedAt?: string;
  price?: number;
  amount?: number;
  durationDays?: number;
  entitlementStartDate?: string;
  entitlementExpiryDate?: string;
  billingType?: string;
  renewal?: string;
  orderId?: string;
  paymentId?: string;
  priceMonthly: number;
  billingInterval?: 'monthly' | 'yearly';
  billingModel?: 'ONE_TIME' | 'SUBSCRIPTION';
  purchaseType?: 'MONTHLY_PAY_ONCE' | 'MONTHLY_SUBSCRIPTION' | 'YEARLY_PAY_ONCE' | 'YEARLY_SUBSCRIPTION';
  currency: string;
  currentPeriodStart?: string;
  currentPeriodEnd: string;
  renewalDate?: string;
  nextRenewalDate?: string | null;
  autoRenew?: boolean;
  renewalCount?: number;
  cancellationDetails?: {
    cancelledAt: string;
    reason?: string;
    cancelledBy?: string;
  };
  cashfreeSubscriptionId?: string;
  cashfreeOrderId?: string;
  cashfreePaymentId?: string;
  provider?: string;
  aiGenerationsUsedThisMonth: number;
  maxQrCodes: number;
  maxAiMonthly: number;
  maxBusinesses?: number;
  businessLimit?: number;
  nfcCardLimit?: number;
  paymentStatus?: 'paid' | 'test_paid' | 'pending';
  error?: string;
}

export interface QorbiqPlanItem {
  id: 'qorbiq_6_months' | 'qorbiq_12_months';
  name: string;
  price: number;
  currency: string;
  durationDays: number;
  billingType: 'One-Time Payment';
  autoRenew: false;
  renewal: 'Manual';
  description: string;
  tagline: string;
  features: string[];
  discount?: number;
}

export interface RecurringPlanItem {
  id: string;
  code: string;
  name: string;
  description: string;
  tagline: string;
  price: number;
  currency: 'INR';
  intervalUnit: 'MONTH' | 'YEAR';
  intervalCount: number;
  durationDays: number;
  autoPay: boolean;
  qrIncluded: boolean;
  nfcIncluded: boolean;
  gstInclusive: boolean;
  gstRatePct: number;
  maxCycles: number;
  hardwareEligibilityRule: 'AFTER_ACTIVATION' | 'AFTER_SECOND_RECURRING_DEBIT';
  visibility: 'PUBLIC' | 'HIDDEN';
  featured: boolean;
  archived: boolean;
  currentVersion: number;
  cashfreePlanId: string;
  features: string[];
}

export interface PlanDefinition {
  id: string;
  name: string;
  priceMonthly: number;
  currency: string;
  description: string;
  tagline?: string;
  maxQrCodes: number;
  maxAiMonthly: number;
  maxBusinesses?: number;
  features: string[];
  badge?: string;
  launchReady?: boolean;
}

export interface AnalyticsData {
  totalScans: number;
  scansToday: number;
  scansThisWeek: number;
  scansThisMonth: number;
  activeQrCodes: number;
  totalQrCodes: number;
  eventsBreakdown: {
    qrScans: number;
    assistancePageViews: number;
    aiDraftsGenerated: number;
    reviewsCopied: number;
    googleReviewClicks: number;
  };
  chartData: Array<{ date: string; scans: number; aiDrafts?: number; googleClicks?: number }>;
  qrBreakdown: Array<{
    id: string;
    label: string;
    uniqueCode: string;
    status: 'ACTIVE' | 'PAUSED';
    scans?: number;
    totalScans?: number;
    aiDrafts?: number;
    googleClicks?: number;
  }>;
  recentActivity: Array<any>;
}

export interface CreditTransaction {
  id: string;
  clientId: string;
  businessId?: string;
  businessName?: string;
  type: 'PLAN_ALLOCATION' | 'PURCHASE' | 'REVIEW_GENERATION' | 'REVIEW_REGENERATION' | 'REFUND' | 'ADMIN_ADJUSTMENT';
  credits: number;
  amount?: number;
  currency?: string;
  status: 'COMPLETED' | 'PENDING' | 'REFUNDED' | 'FAILED';
  createdAt: string;
  note?: string;
}

export interface CreditPackage {
  id: string;
  name: string;
  credits: number;
  price: number;
  currency: string;
  badge?: string;
  active: boolean;
}

export interface CreditsOverview {
  creditsAllocated: number;
  creditsUsed: number;
  creditsRemaining: number;
  transactions: CreditTransaction[];
  packages: CreditPackage[];
}

export interface CustomerQrLookup {
  id?: string;
  businessId?: string;
  uniqueCode: string;
  qrLabel: string;
  businessName: string;
  category: string;
  mainCategory?: string;
  subcategory?: string;
  logoUrl?: string;
  googleReviewUrl: string;
  location?: string;
  customerHeading?: string;
  welcomeMessage?: string;
  brandAccentColor?: string;
  supportedLanguages?: string[];
  tonePreference?: string;
  experienceCards?: Array<{
    id: string;
    icon: string;
    title: string;
    placeholder?: string;
    enabled?: boolean;
  }>;
}

export interface PaginatedClientsResult {
  clients: Array<{
    uid: string;
    clientName: string;
    email: string;
    businessId?: string;
    businessName: string;
    category: string;
    planName: string;
    planId: string;
    accountStatus: 'active' | 'suspended';
    subscriptionStatus: 'active' | 'trialing' | 'expired' | 'suspended';
    onboardingStatus: string;
    onboardingCompleted: boolean;
    qrCount: number;
    activeQrCount: number;
    totalScans: number;
    aiUsage: number;
    maxAiMonthly: number;
    googleReviewUrlStatus: 'Verified' | 'Configured' | 'Missing';
    googleReviewUrl: string;
    lastActivity: string;
    createdAt: string;
  }>;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasPrev: boolean;
    hasNext: boolean;
  };
}

export const BUSINESS_CATEGORIES: BusinessCategoryInfo[] = [
  {
    id: 'jewellery',
    name: 'Jewellery & Gold',
    icon: '💎',
    placeholderPrompt: 'Describe staff assistance, purity, designs shown, or purchase experience...',
    topics: [
      { id: 'designs', label: 'Designs & Collection', text: 'Impressed by the wide variety of modern and traditional designs.' },
      { id: 'staff', label: 'Helpful Staff', text: 'The staff patiently showed multiple items and explained purity.' },
      { id: 'pricing', label: 'Transparent Pricing', text: 'Clear billing, genuine hallmark certification, and honest making charges.' }
    ]
  },
  {
    id: 'restaurant_cafe',
    name: 'Restaurant & Café',
    icon: '🍽️',
    placeholderPrompt: 'Mention dishes ordered, taste, table service, ambience, or drink options...',
    topics: [
      { id: 'taste', label: 'Delicious Food', text: 'Food was freshly prepared, full of flavor, and well presented.' },
      { id: 'service', label: 'Prompt Service', text: 'The table service was courteous, quick, and attentive.' },
      { id: 'ambience', label: 'Welcoming Ambience', text: 'Clean seating, pleasant music, and wonderful atmosphere.' }
    ]
  },
  {
    id: 'salon_beauty',
    name: 'Salon & Spa',
    icon: '💇',
    placeholderPrompt: 'Mention stylist name, service done (haircut, facial, spa), hygiene...',
    topics: [
      { id: 'styling', label: 'Skilled Stylist', text: 'The stylist understood exactly what I wanted and gave great styling.' },
      { id: 'hygiene', label: 'Hygiene & Cleanliness', text: 'Sanitized tools, clean towels, and premium products used.' },
      { id: 'relaxation', label: 'Relaxing Experience', text: 'Calm setting and courteous service from start to finish.' }
    ]
  },
  {
    id: 'garage_auto',
    name: 'Automotive & Garage',
    icon: '🚗',
    placeholderPrompt: 'Describe vehicle service, repair quality, delivery time, pricing...',
    topics: [
      { id: 'repair', label: 'Thorough Service', text: 'Diagnosed the problem accurately and resolved it completely.' },
      { id: 'ontime', label: 'On-Time Delivery', text: 'Vehicle was serviced and handed over right at the promised time.' },
      { id: 'honest', label: 'Honest Billing', text: 'Genuine spare parts used with transparent estimate and billing.' }
    ]
  },
  {
    id: 'clothing_retail',
    name: 'Clothing & Boutique',
    icon: '👗',
    placeholderPrompt: 'Mention fabric quality, trial room experience, fitting, collection...',
    topics: [
      { id: 'collection', label: 'Trendy Collection', text: 'Great selection of stylish outfits for all occasions.' },
      { id: 'fabric', label: 'Premium Fabric', text: 'The fabric quality, stitching, and fitting were exceptional.' },
      { id: 'hospitality', label: 'Helpful Staff', text: 'Staff assisted with sizes and matching combinations.' }
    ]
  },
  {
    id: 'electronics',
    name: 'Electronics & Mobile',
    icon: '📱',
    placeholderPrompt: 'Mention product purchased, demo explanation, warranty, exchange...',
    topics: [
      { id: 'demo', label: 'Clear Demo', text: 'Staff explained the device features and helped with setup.' },
      { id: 'deal', label: 'Competitive Pricing', text: 'Got an authentic product with warranty and genuine pricing.' },
      { id: 'quick', label: 'Fast Billing', text: 'Quick payment, easy invoice generation, and supportive staff.' }
    ]
  },
  {
    id: 'medical_wellness',
    name: 'Clinic & Wellness',
    icon: '🩺',
    placeholderPrompt: 'Describe doctor consultation, wait time, clinic hygiene, care...',
    topics: [
      { id: 'consultation', label: 'Attentive Doctor', text: 'Doctor listened carefully, explained diagnosis, and prescribed right care.' },
      { id: 'clinic', label: 'Clean Clinic', text: 'Well-maintained waiting area and minimal delay for appointment.' },
      { id: 'staff', label: 'Supportive Team', text: 'Staff at reception and nursing were polite and caring.' }
    ]
  },
  {
    id: 'other',
    name: 'Other Local Business',
    icon: '🏢',
    placeholderPrompt: 'Share what you appreciated about your visit or interaction...',
    topics: [
      { id: 'quality', label: 'High Quality', text: 'High standard of service and attention to customer needs.' },
      { id: 'professional', label: 'Professional Team', text: 'Prompt communication, courteous behavior, and dependable service.' },
      { id: 'recommended', label: 'Recommended', text: 'Pleasant experience and would gladly recommend to others.' }
    ]
  }
];

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  try {
    if (auth && auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      headers['x-user-uid'] = auth.currentUser.uid;
      if (auth.currentUser.email) headers['x-user-email'] = auth.currentUser.email;
    }
  } catch {
    // Unauthenticated callers omit Bearer token and fail closed with 401 on protected routes
  }

  return headers;
}

/**
 * Cleans stray markdown/wrapping quotes, punctuation, brackets, hyphens, emojis,
 * and zero-width characters while strictly preserving words and numeric digits.
 */
export function sanitizeReviewText(generatedText: string): string {
  if (!generatedText) return '';
  return generatedText
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[.,;:!?।॥"'“”‘’`()[\]{}<>\-–—_/\\|~@#$%^&*+=•·…]|\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function parseJsonResponse(res: Response, defaultError: string) {
  const text = await res.text();
  if (!text || !text.trim()) {
    if (!res.ok) {
      throw new Error(`${defaultError} (Status ${res.status})`);
    }
    return {};
  }
  try {
    const data = JSON.parse(text);
    if (!res.ok) throw new Error(data.message || data.error || defaultError);
    return data;
  } catch (err: any) {
    if (err.message && !err.message.includes('JSON')) throw err;
    if (!res.ok) {
      if (res.status === 530) {
        throw new Error('Connection or origin DNS error (HTTP 530). Please try again in a moment.');
      }
      if (res.status === 502 || res.status === 503) {
        throw new Error('Service is temporarily unavailable. Please try again shortly.');
      }
      if (res.status === 403) {
        throw new Error('Access denied (HTTP 403). Please verify your account credentials or permissions.');
      }
      if (res.status === 401) {
        throw new Error('Authentication failed (HTTP 401). Invalid email or password.');
      }
      throw new Error(`${defaultError} (Status ${res.status}: ${res.statusText || 'Request failed'})`);
    }
    throw new Error('Server returned an unexpected format. Please refresh the page.');
  }
}

export const freshTestApi = {
  // Client Authentication (Signup, Login, Forgot Password, Reset Password)
  async clientSignup(params: {
    uid?: string;
    email: string;
    password: string;
    name: string;
    businessName?: string;
    phone?: string;
    termsAccepted?: boolean;
    emailVerified?: boolean;
    role?: string;
  }): Promise<{ user: any; subscription?: any; business?: any; message: string }> {
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Signup failed');
  },

  async clientLogin(params: {
    uid?: string;
    email: string;
    password: string;
  }): Promise<{ user: any; subscription?: any; business?: any; message: string }> {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Sign in failed');
  },

  async requestPasswordReset(email: string): Promise<{ success: boolean; message: string; resetCode?: string; resetToken?: string }> {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    return await parseJsonResponse(res, 'Password recovery request failed');
  },

  async resetPassword(params: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Password reset failed');
  },

  async verifyEmail(): Promise<{ success: boolean; user: any; message: string }> {
    const res = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Email verification failed');
  },

  async devReset(): Promise<{ success: boolean; message: string }> {
    const res = await fetch('/api/dev/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    return await parseJsonResponse(res, 'Development reset failed');
  },

  // Plans & Subscriptions
  async getPlans(): Promise<{ mainPlan: PlanDefinition; comingSoon: any[] }> {
    const res = await fetch('/api/plans');
    const data = await parseJsonResponse(res, 'Failed to load plans');
    return {
      mainPlan: data.mainPlan,
      comingSoon: data.comingSoon || []
    };
  },

  async getSubscription(): Promise<{ subscription: SubscriptionData; plan: PlanDefinition; usage: any }> {
    const res = await fetch('/api/subscription', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load subscription');
  },

  /** Get all subscriptions for the current user (one per business) */
  async getSubscriptions(): Promise<{ subscriptions: Array<SubscriptionData & { business: any }> }> {
    const res = await fetch('/api/subscriptions', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load subscriptions');
  },

  async getRazorpayConfig(): Promise<{ keyId: string }> {
    const res = await fetch('/api/config/razorpay');
    return await parseJsonResponse(res, 'Failed to load payment gateway config');
  },

  /** Load current plan configuration and dynamic prices from backend */
  async getPlanConfig(): Promise<{
    success: boolean;
    plan: {
      id: string;
      name: string;
      tagline: string;
      monthlyPrice: number;
      yearlyPrice: number;
      currency: string;
      features: string[];
      currentVersion: number;
      discount: number;
    };
  }> {
    const res = await fetch('/api/plans/reviewflow_unlimited');
    return await parseJsonResponse(res, 'Failed to load plan configuration');
  },

  /** Get payment gateway public configuration */
  async getPaymentGatewayConfig(): Promise<{
    activeGateway: 'CASHFREE' | 'RAZORPAY';
    cashfree: {
      appId: string;
      environment: 'sandbox' | 'production';
      apiVersion: string;
      isConfigured: boolean;
    };
    razorpay: {
      keyId: string;
      merchantName: string;
      currency: string;
      isConfigured: boolean;
    };
  }> {
    const res = await fetch('/api/config/payment-gateway');
    return await parseJsonResponse(res, 'Failed to load gateway configuration');
  },

  /** Get all official Qorbiq AI One-Time payment plans */
  async getOfficialPlans(): Promise<{ plans: QorbiqPlanItem[]; mainPlan: any }> {
    const res = await fetch('/api/plans', { cache: 'no-store' });
    const data = await parseJsonResponse(res, 'Failed to load official plans');
    return {
      plans: data.plans || [],
      mainPlan: data.mainPlan
    };
  },

  /** Create server-side pending subscription/payment intent */
  async createPaymentIntent(params: {
    planId: string;
    amount?: number;
    durationDays?: number;
    billingInterval?: 'monthly' | 'yearly';
    idempotencyKey?: string;
    gateway?: 'CASHFREE' | 'RAZORPAY';
    billingModel?: 'ONE_TIME' | 'SUBSCRIPTION' | 'ORDER';
    purchaseType?: 'MONTHLY_PAY_ONCE' | 'MONTHLY_SUBSCRIPTION' | 'YEARLY_PAY_ONCE' | 'YEARLY_SUBSCRIPTION';
    autoRenew?: boolean;
    shopId?: string;
    businessId?: string;
    customerName?: string;
    customerEmail?: string;
  }): Promise<{
    provider?: 'CASHFREE' | 'RAZORPAY';
    paymentId: string;
    orderId?: string;
    subscriptionId?: string;
    paymentSessionId?: string;
    subscriptionSessionId?: string;
    authLink?: string;
    environment?: 'sandbox' | 'production';
    amount: number;
    currency: string;
    keyId: string;
    planId: string;
    planName?: string;
    durationDays?: number;
    billingType?: string;
    renewal?: string;
    billingInterval?: 'monthly' | 'yearly';
    billingModel?: 'ONE_TIME' | 'SUBSCRIPTION';
    purchaseType?: 'MONTHLY_PAY_ONCE' | 'MONTHLY_SUBSCRIPTION' | 'YEARLY_PAY_ONCE' | 'YEARLY_SUBSCRIPTION';
    autoRenew?: boolean;
    businessName: string;
    description: string;
  }> {
    const res = await fetch('/api/subscriptions/intent', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to initialize checkout session');
  },

  /** Verify Cashfree or Razorpay payment and provision new business shell */
  async verifyPayment(params: {
    paymentId: string;
    gateway?: string;
    razorpay_payment_id?: string;
    razorpay_order_id?: string;
    razorpay_subscription_id?: string;
    razorpay_signature?: string;
    cfPaymentId?: string;
    cfOrderId?: string;
    cfSubscriptionId?: string;
    order_id?: string;
    payment_id?: string;
    subscription_id?: string;
    businessId?: string;
    shopId?: string;
  }): Promise<{
    success: boolean;
    businessId: string;
    subscriptionId: string;
    business: BusinessData;
    subscription: SubscriptionData;
  }> {
    const res = await fetch('/api/subscriptions/verify-payment', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Payment verification failed');
  },

  /** Get customer billing history & past invoices */
  async getBillingHistory(): Promise<{ success: boolean; invoices: any[] }> {
    const res = await fetch('/api/billing/history', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load billing history');
  },

  /** Cancel recurring subscription through the application (Requirement 1, 3, 5) */
  async cancelSubscription(params?: {
    subscriptionId?: string;
    reason?: string;
  }): Promise<{
    success: boolean;
    message: string;
    subscription: SubscriptionData;
  }> {
    const res = await fetch('/api/subscriptions/cancel', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params || {})
    });
    return await parseJsonResponse(res, 'Failed to cancel subscription');
  },

  // Experience Topics API
  async getBusinessTopics(businessId: string): Promise<{ topics: Array<{ id: string; title: string; description: string; sortOrder: number }> }> {
    const res = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/topics`, {
      cache: 'no-store',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to load experience topics');
  },

  async generateBusinessTopics(
    businessId: string,
    options?: boolean | {
      forceFresh?: boolean;
      businessName?: string;
      category?: string;
      subcategory?: string;
      description?: string;
      city?: string;
      excludeTitles?: string[];
    }
  ): Promise<{ success: boolean; source?: string; modelUsed?: string; topics: Array<{ id: string; title: string; description: string; sortOrder: number }> }> {
    const payload =
      typeof options === 'boolean'
        ? { forceFresh: options }
        : {
            forceFresh: Boolean(options?.forceFresh),
            ...(options?.businessName ? { businessName: options.businessName } : {}),
            ...(options?.category ? { category: options.category } : {}),
            ...(options?.subcategory ? { subcategory: options.subcategory } : {}),
            ...(options?.description ? { description: options.description } : {}),
            ...(options?.city ? { city: options.city } : {}),
            ...(options?.excludeTitles && options.excludeTitles.length > 0 ? { excludeTitles: options.excludeTitles } : {})
          };
    const res = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/generate-topics`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return await parseJsonResponse(res, 'Failed to generate experience topics');
  },

  async saveBusinessTopics(businessId: string, topics: Array<{ topicId?: string; title: string; description: string; sortOrder?: number }>): Promise<{ success: boolean; topics: any[] }> {
    const res = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/topics`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ topics })
    });
    return await parseJsonResponse(res, 'Failed to save experience topics');
  },

  async completeBusinessOnboarding(businessId: string): Promise<{ success: boolean; business: BusinessData }> {
    const res = await fetch(`/api/businesses/${encodeURIComponent(businessId)}/complete-onboarding`, {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to complete onboarding setup');
  },

  async checkoutReviewFlowPro(paymentMethod: string = 'Test Checkout'): Promise<{ subscription: SubscriptionData }> {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ paymentMethod })
    });
    return await parseJsonResponse(res, 'Checkout failed');
  },

  // Business Profile & Google URL Verification
  async getBusiness(businessId?: string): Promise<BusinessData | null> {
    const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    let apiBiz: any = null;
    try {
      const res = await fetch(`/api/business${query}`, {
        cache: 'no-store',
        headers: await getAuthHeaders()
      });
      if (res.ok) {
        const data = await parseJsonResponse(res, 'Failed to load business details');
        apiBiz = data.business || null;
      }
    } catch {}

    // If API returned a valid business with confirmed completion, return it
    if (apiBiz && apiBiz.businessName && (apiBiz.onboardingCompleted || apiBiz.onboardingStatus === 'COMPLETED')) {
      return apiBiz;
    }

    // Direct Firestore fallback: Check genuine Firestore document (fresh API fields take precedence over legacy fields)
    if (businessId && auth && auth.currentUser) {
      try {
        const fsBiz = await fetchSingleShopFromFirestore(businessId, auth.currentUser.uid);
        if (fsBiz) {
          return {
            ...fsBiz,
            ...apiBiz,
            id: fsBiz.id || businessId,
            shopId: fsBiz.shopId || fsBiz.id || businessId
          };
        }
      } catch (fsErr) {
        console.warn('[freshTestApi] Firestore direct getBusiness fallback notice:', fsErr);
      }
    }

    return apiBiz || null;
  },

  async saveBusiness(input: Partial<BusinessData>, businessId?: string): Promise<BusinessData> {
    const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    const res = await fetch(`/api/business${query}`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(input)
    });
    const data = await parseJsonResponse(res, 'Failed to save business settings');
    return data.business;
  },

  async getBusinesses(): Promise<{ businesses: BusinessData[]; activeBusinessId: string }> {
    const res = await fetch('/api/businesses', {
      cache: 'no-store',
      headers: await getAuthHeaders()
    });
    const data = await parseJsonResponse(res, 'Failed to load businesses');
    return {
      businesses: data.businesses || [],
      activeBusinessId: data.activeBusinessId || ''
    };
  },

  async getBusinessById(id: string): Promise<BusinessData> {
    const res = await fetch(`/api/businesses/${id}`, {
      cache: 'no-store',
      headers: await getAuthHeaders()
    });
    const data = await parseJsonResponse(res, 'Failed to load business');
    return data.business;
  },

  async createBusiness(input: Partial<BusinessData>): Promise<BusinessData> {
    const res = await fetch('/api/businesses', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(input)
    });
    const data = await parseJsonResponse(res, 'Failed to create business');
    return data.business;
  },

  async updateBusiness(id: string, input: Partial<BusinessData>): Promise<BusinessData> {
    const res = await fetch(`/api/businesses/${id}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(input)
    });
    const data = await parseJsonResponse(res, 'Failed to update business');
    return data.business;
  },

  async deleteBusiness(id: string): Promise<void> {
    const res = await fetch(`/api/businesses/${id}`, {
      method: 'DELETE',
      headers: await getAuthHeaders()
    });
    await parseJsonResponse(res, 'Failed to delete business');
  },

  async setActiveBusiness(id: string): Promise<{ success: boolean; activeBusinessId: string }> {
    const res = await fetch(`/api/businesses/${id}/activate`, {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to activate business');
  },

  async getCredits(): Promise<CreditsOverview> {
    const res = await fetch('/api/credits', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load credits');
    return {
      creditsAllocated: data.creditsAllocated || 100,
      creditsUsed: data.creditsUsed || 0,
      creditsRemaining: data.creditsRemaining ?? 100,
      transactions: data.transactions || [],
      packages: data.packages || []
    };
  },

  /** Alias for getCredits — used by BusinessContext for per-business isolation */
  async getCreditsOverview(): Promise<CreditsOverview> {
    return this.getCredits();
  },

  async purchaseCredits(packageId: string): Promise<{ success: boolean; creditsRemaining: number; message: string }> {
    const res = await fetch('/api/credits/purchase', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ packageId })
    });
    return await parseJsonResponse(res, 'Failed to purchase credits');
  },

  async testGoogleUrl(url: string, confirmVerified: boolean = false): Promise<any> {
    const res = await fetch('/api/business/test-google-url', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ url, googleReviewUrl: url, confirmVerified })
    });
    return await parseJsonResponse(res, 'Validation failed');
  },

  // Primary NFC Card & Dynamic QR System
  async getNfcCard(): Promise<NfcCardData | null> {
    const res = await fetch('/api/nfc-card', { headers: await getAuthHeaders() });
    if (res.status === 404) return null;
    const data = await parseJsonResponse(res, 'Failed to load primary NFC card');
    return data.nfcCard || null;
  },

  async getQrCodes(businessId?: string): Promise<QrCodeData[]> {
    const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    const res = await fetch(`/api/qr-codes${query}`, {
      cache: 'no-store',
      headers: await getAuthHeaders()
    });
    const data = await parseJsonResponse(res, 'Failed to load QR codes');
    return data.qrCodes || [];
  },

  async getQrCode(): Promise<QrCodeData | null> {
    const list = await this.getQrCodes();
    return list.length > 0 ? list[0] : null;
  },

  async generateQrCode(
    label: string = 'Billing Counter',
    businessId?: string,
    destinationUrl?: string,
    businessName?: string,
    claimCleanSlug?: boolean
  ): Promise<QrCodeData> {
    return this.createQrCode(label, businessId, destinationUrl, businessName, claimCleanSlug);
  },

  async createQrCode(
    label: string = 'Billing Counter',
    businessId?: string,
    destinationUrl?: string,
    businessName?: string,
    claimCleanSlug?: boolean
  ): Promise<QrCodeData> {
    const res = await fetch('/api/qr-codes', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({
        label,
        regenerate: true,
        ...(businessId ? { businessId } : {}),
        ...(destinationUrl ? { destinationUrl } : {}),
        ...(businessName ? { businessName } : {}),
        ...(claimCleanSlug ? { claimCleanSlug: true } : {})
      })
    });
    const data = await parseJsonResponse(res, 'Failed to generate QR code');
    return data.qrCode;
  },

  async updateQrCode(id: string, updates: { label?: string; status?: 'ACTIVE' | 'PAUSED' }): Promise<QrCodeData> {
    const res = await fetch(`/api/qr-codes/${id}`, {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    const data = await parseJsonResponse(res, 'Failed to update QR code');
    return data.qrCode;
  },

  async deleteQrCode(id: string): Promise<void> {
    const res = await fetch(`/api/qr-codes/${id}`, {
      method: 'DELETE',
      headers: await getAuthHeaders()
    });
    await parseJsonResponse(res, 'Failed to delete QR code');
  },

  async upgradeSubscription(planId: string): Promise<any> {
    return this.checkoutReviewFlowPro(planId);
  },

  // Analytics
  async getAnalytics(days: number = 30, businessId?: string): Promise<AnalyticsData> {
    const bizQuery = businessId ? `&businessId=${encodeURIComponent(businessId)}` : '';
    const res = await fetch(`/api/analytics?days=${days}${bizQuery}`, {
      cache: 'no-store',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to load analytics');
  },

  // Public Customer Review Flow
  async lookupQr(code: string): Promise<CustomerQrLookup> {
    const res = await fetch(`/api/public/qr-lookup/${encodeURIComponent(code)}`);
    return await parseJsonResponse(res, 'QR code not found or inactive');
  },

  async recordEvent(
    uniqueCode: string,
    eventType: 'PAGE_VIEW' | 'QR_SCAN' | 'CARD_SELECTED' | 'AI_DRAFT_GENERATED' | 'REVIEW_REGENERATED' | 'REVIEW_COPIED' | 'GOOGLE_REVIEW_CLICKED',
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uniqueCode, eventType, metadata })
      });
    } catch {
      // Non-blocking telemetry
    }
  },

  async generateAiDraft(params: {
    customerFeedback?: string;
    customerExperience?: string;
    customerText?: string;
    selectedExperienceCards?: string[];
    selectedCards?: string[];
    selectedTopics?: string[];
    language?: string;
    businessName?: string;
    businessId?: string;
    category?: string;
    tone?: string;
    uniqueCode?: string;
    sessionId?: string;
    iteration?: number;
    generationNumber?: number;
    requestId?: string;
    ownerId?: string;
    rating?: number;
    recentReviews?: string[];
    reviewLength?: 'short' | 'medium' | 'long';
  }): Promise<{
    draft: string;
    iteration: number;
    generationNumber?: number;
    sessionId?: string;
    generationId?: string;
    requestId?: string;
    wordCount?: number;
    sentenceCount?: number;
    reviewId?: string;
    duplicateCheckStatus?: string;
    similarityScore?: number;
    model?: string;
    reviewLength?: 'short' | 'medium' | 'long';
  }> {
    const payload = {
      ...params,
      topics: params.selectedTopics || params.selectedExperienceCards || (params as any).topics || [],
      requestId: params.requestId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'req_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8))
    };
    const res = await fetch('/api/ai/review-draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await parseJsonResponse(res, 'Failed to generate AI review draft');
    const cleanDraft = sanitizeReviewText(data.draft || '');
    return {
      draft: cleanDraft,
      iteration: data.iteration || data.generationNumber || params.iteration || params.generationNumber || 1,
      generationNumber: data.generationNumber || data.iteration || 1,
      sessionId: data.sessionId,
      generationId: data.generationId,
      requestId: data.requestId || payload.requestId,
      reviewLength: data.reviewLength || params.reviewLength || 'short',
      wordCount: data.wordCount || (cleanDraft ? cleanDraft.split(/\s+/).filter(Boolean).length : 0),
      sentenceCount: data.sentenceCount,
      reviewId: data.reviewId,
      duplicateCheckStatus: data.duplicateCheckStatus || 'passed',
      similarityScore: data.similarityScore,
      model: data.model
    };
  },

  async getBusinessReviewHistory(businessId: string): Promise<Array<{
    reviewId: string;
    businessId: string;
    text: string;
    language: string;
    reviewLength: string;
    createdAt: string;
    similarityScore?: number;
  }>> {
    if (!businessId) return [];
    try {
      const res = await fetch(`/api/ai/review-history?businessId=${encodeURIComponent(businessId)}`, {
        headers: await getAuthHeaders()
      });
      if (res.ok) {
        const data: any = await res.json();
        if (data.reviews && Array.isArray(data.reviews)) {
          return data.reviews;
        }
      }
    } catch {
      // Fallback
    }
    return [];
  },

  async getAiObservabilityMetrics(): Promise<any> {
    const res = await fetch('/api/admin/ai/observability', {
      headers: await getAuthHeaders()
    });
    const data = await parseJsonResponse(res, 'Failed to load AI observability metrics');
    return data.metrics;
  },

  async analyzeBusiness(params: {
    businessName: string;
    mainCategory: string;
    subcategory?: string;
    businessDescription: string;
    city?: string;
    state?: string;
    preferredLanguage?: string;
    website?: string;
    ownerProvidedServices?: string[];
    ownerProvidedProducts?: string[];
  }): Promise<ReviewFlowAiAnalysisResult> {
    const res = await fetch('/api/ai/analyze-business', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to analyze business information');
  },

  async detectCategory(description: string): Promise<{ suggestedCategory: string | null; suggestedSubcategory: string | null; label?: string; confidence: string }> {
    try {
      const res = await fetch('/api/ai/detect-category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description })
      });
      return await parseJsonResponse(res, 'Failed to detect category');
    } catch {
      return { suggestedCategory: null, suggestedSubcategory: null, confidence: 'low' };
    }
  },

  async suggestCustomFields(params: {
    businessName: string;
    category: string;
    description: string;
    city?: string;
  }): Promise<Array<{ id: string; title: string; description: string; category?: string; reason?: string; verified?: boolean; source?: string }>> {
    try {
      const res = await fetch('/api/ai/suggest-custom-fields', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      });
      const data = await parseJsonResponse(res, 'Failed to suggest custom trade highlights');
      return (data.suggestions || []).map((s: any) => ({
        id: s.id || Math.random().toString(),
        title: s.title || s.key || 'Highlight',
        description: s.description || s.value || '',
        category: s.category || 'service',
        reason: s.reason || 'AI Suggestion — Verify',
        verified: Boolean(s.verified),
        source: s.source || 'ai'
      }));
    } catch (err: any) {
      console.warn('suggestCustomFields error:', err.message);
      return [];
    }
  },

  async getGeminiStatus(): Promise<{ configured: boolean; provider: string; model: string; status: string; lastCheckedAt?: string }> {
    const res = await fetch('/api/admin/gemini-status', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load Gemini status');
  },

  async testGeminiConnection(): Promise<{ success: boolean; status: string; model: string; latencyMs: number; error?: string; timestamp: string }> {
    const res = await fetch('/api/admin/test-gemini', {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Gemini connection test failed');
  },

  // Super Admin Endpoints (Section 5, 6, 8, 9, 10)
  async adminLogin(idToken?: string): Promise<{
    success: boolean;
    user: {
      uid: string;
      email: string;
      role: string;
      displayName?: string;
      isMasterAdmin?: boolean;
      allowedSections?: string[];
    };
  }> {
    const headers: Record<string, string> = idToken
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }
      : { 'Content-Type': 'application/json', ...(await getAuthHeaders()) };

    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers,
      body: JSON.stringify({})
    });
    return await parseJsonResponse(res, 'Admin authentication failed');
  },

  async getAdminOverview() {
    const res = await fetch('/api/admin/overview', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load admin overview');
  },

  async getAdminClients(options?: { search?: string; filter?: string; page?: number; pageSize?: number }): Promise<PaginatedClientsResult> {
    const params = new URLSearchParams();
    if (options?.search) params.set('search', options.search);
    if (options?.filter) params.set('filter', options.filter);
    if (options?.page) params.set('page', String(options.page));
    if (options?.pageSize) params.set('pageSize', String(options.pageSize));

    const res = await fetch(`/api/admin/clients?${params.toString()}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load clients');
  },

  async getAdminClientDetail(clientId: string) {
    const res = await fetch(`/api/admin/clients/${clientId}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load client details');
  },

  async updateClientLimits(clientId: string, limits: { maxAiMonthly?: number; maxQrCodes?: number; status?: string }) {
    const res = await fetch(`/api/admin/clients/${clientId}/limits`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(limits)
    });
    return await parseJsonResponse(res, 'Failed to update plan limits');
  },

  async getAdminBusinesses() {
    const res = await fetch('/api/admin/businesses', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load businesses');
    return data.businesses || [];
  },

  async getAdminSubscriptions() {
    const res = await fetch('/api/admin/subscriptions', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load subscriptions');
  },

  async getAdminSystem() {
    const res = await fetch('/api/admin/system', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load system settings');
  },

  async updateAdminSystem(updates: any) {
    const res = await fetch('/api/admin/system', {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    return await parseJsonResponse(res, 'Failed to update system settings');
  },

  async getFirebaseSyncStatus(): Promise<any> {
    const res = await fetch('/api/admin/firebase-sync/status', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load Firebase sync status');
  },

  async syncFirebaseDatabase(mode: 'push' | 'pull' = 'push'): Promise<any> {
    const res = await fetch('/api/admin/firebase-sync', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ mode })
    });
    return await parseJsonResponse(res, 'Failed to execute Firebase synchronization');
  },

  async getAdminAuditLogs(limit: number = 100) {
    const res = await fetch(`/api/admin/audit-logs?limit=${limit}`, { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load audit logs');
    return data.logs || [];
  },

  async getAdminUsers() {
    const res = await this.getAdminClients({ pageSize: 100 });
    return res.clients || [];
  },

  async getAdminSettings() {
    const res = await this.getAdminSystem();
    const logs = await this.getAdminAuditLogs(20);
    return { settings: res.settings, auditLogs: logs };
  },

  async getAdminBusinessDetail(id: string) {
    return this.getAdminClientDetail(id);
  },

  async updateBusinessStatus(id: string, status: 'active' | 'suspended') {
    if (status === 'suspended') return this.suspendBusiness(id);
    return this.reactivateBusiness(id);
  },

  async updateClientPlan(id: string, planId: string) {
    return this.updateClientLimits(id, { status: planId ? 'ACTIVE' : undefined });
  },

  async updateUserStatus(uid: string, status: 'active' | 'suspended') {
    if (status === 'suspended') return this.suspendClient(uid);
    return this.reactivateClient(uid);
  },

  // Super Admin Team & Employee Management
  async getAdminEmployees() {
    const res = await fetch('/api/admin/employees', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load employees');
    return data.employees || [];
  },

  async createAdminEmployee(params: {
    name: string;
    email: string;
    phone: string;
    password?: string;
    role?: string;
    department?: string;
    allowedSections: string[];
    permissions?: string[];
  }) {
    const res = await fetch('/api/admin/employees', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to create employee');
  },

  async updateAdminEmployee(uid: string, updates: any) {
    const res = await fetch(`/api/admin/employees/${uid}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    return await parseJsonResponse(res, 'Failed to update employee');
  },

  async deleteAdminEmployee(uid: string) {
    const res = await fetch(`/api/admin/employees/${uid}`, {
      method: 'DELETE',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to remove employee');
  },

  // -------------------------------------------------------------
  // CRM API (Section 8-17)
  // -------------------------------------------------------------
  async submitLandingInquiry(params: {
    name: string;
    businessName: string;
    phone: string;
    email: string;
    category?: string;
    city?: string;
    googleBusinessUrl?: string;
    message?: string;
  }) {
    const res = await fetch('/api/crm/inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to submit inquiry');
  },

  async crmLogin(email: string, password: string) {
    const res = await fetch('/api/crm/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await parseJsonResponse(res, 'Sales login failed');
    if (data.user) {
      localStorage.setItem('rf_sales_user', JSON.stringify(data.user));
    }
    return data;
  },

  async getCrmMetrics() {
    const res = await fetch('/api/crm/metrics', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load CRM metrics');
    return data.metrics;
  },

  async getCrmLeads(filters?: { status?: string; search?: string; assignedSalesId?: string }) {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.assignedSalesId) params.set('assignedSalesId', filters.assignedSalesId);

    const res = await fetch(`/api/crm/leads?${params.toString()}`, { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load CRM leads');
    return data.leads || [];
  },

  async getCrmLeadById(id: string) {
    const res = await fetch(`/api/crm/leads/${id}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load lead details');
  },

  async createCrmLead(params: any) {
    const res = await fetch('/api/crm/leads', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to create lead');
  },

  async updateCrmLead(id: string, updates: any) {
    const res = await fetch(`/api/crm/leads/${id}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    return await parseJsonResponse(res, 'Failed to update lead');
  },

  async convertLeadToClient(id: string) {
    const res = await fetch(`/api/crm/leads/${id}/convert`, {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Failed to convert lead');
  },

  async addCrmNote(params: { leadId?: string; clientId?: string; text: string }) {
    const res = await fetch('/api/crm/notes', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to add note');
  },

  async logCrmCall(params: {
    leadId?: string;
    clientId?: string;
    phone: string;
    outcome: string;
    notes?: string;
    nextFollowUpAt?: string;
  }) {
    const res = await fetch('/api/crm/calls', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to log call');
  },

  async getCrmFollowUps(assignedUserId?: string, status?: string) {
    const params = new URLSearchParams();
    if (assignedUserId) params.set('assignedUserId', assignedUserId);
    if (status) params.set('status', status);

    const res = await fetch(`/api/crm/follow-ups?${params.toString()}`, { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load follow-ups');
    return data.tasks || [];
  },

  async createCrmFollowUp(params: any) {
    const res = await fetch('/api/crm/follow-ups', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to schedule follow-up');
  },

  async updateCrmFollowUp(id: string, updates: any) {
    const res = await fetch(`/api/crm/follow-ups/${id}`, {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(updates)
    });
    return await parseJsonResponse(res, 'Failed to update follow-up');
  },

  async getCrmExpiringSubscriptions(days: number = 7) {
    const res = await fetch(`/api/crm/expiring-subscriptions?days=${days}`, { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load expiring subscriptions');
    return data.subscriptions || [];
  },

  async getSalesUsers() {
    const res = await fetch('/api/crm/sales-users', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load sales users');
    return data.users || [];
  },

  // Invoices (Module 2)
  async getAdminInvoices(params?: { search?: string; status?: string; page?: number; pageSize?: number }) {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const res = await fetch(`/api/admin/invoices?${q.toString()}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load invoices');
  },

  async getAdminInvoice(id: string) {
    const res = await fetch(`/api/admin/invoices/${id}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load invoice');
  },

  async updateAdminInvoiceStatus(id: string, status: string, reason?: string) {
    const res = await fetch(`/api/admin/invoices/${id}/status`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ status, reason })
    });
    return await parseJsonResponse(res, 'Failed to update invoice status');
  },

  async getMyInvoices(params?: { page?: number; pageSize?: number }) {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const res = await fetch(`/api/invoices?${q.toString()}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load invoices');
  },

  async getMyInvoice(id: string) {
    const res = await fetch(`/api/invoices/${id}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load invoice');
  },

  // Products Catalogue (Module 5)
  async getProducts() {
    const res = await fetch('/api/products');
    const data = await parseJsonResponse(res, 'Failed to load products');
    return data.products || [];
  },

  async getProduct(id: string) {
    const res = await fetch(`/api/products/${id}`);
    const data = await parseJsonResponse(res, 'Failed to load product');
    return data.product;
  },

  // Standee Orders (Module 5)
  async createStandeeOrder(orderData: any) {
    const res = await fetch('/api/orders/standee', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(orderData)
    });
    return await parseJsonResponse(res, 'Failed to place standee order');
  },

  async verifyStandeeOrder(orderId: string, cashfreePaymentId: string, cashfreeOrderId?: string) {
    const res = await fetch(`/api/orders/standee/${orderId}/verify`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ cashfreePaymentId, cashfreeOrderId })
    });
    return await parseJsonResponse(res, 'Failed to verify standee order payment');
  },

  async getMyStandeeOrders(params?: { page?: number; pageSize?: number }) {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const res = await fetch(`/api/orders/standee?${q.toString()}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load standee orders');
  },

  async getAdminOrders(params?: { search?: string; status?: string; paymentStatus?: string; page?: number; pageSize?: number }) {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    if (params?.paymentStatus) q.set('paymentStatus', params.paymentStatus);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const res = await fetch(`/api/admin/orders?${q.toString()}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load orders');
  },

  async getAdminOrder(orderId: string) {
    const res = await fetch(`/api/admin/orders/${orderId}`, { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to load order');
  },

  async updateAdminOrderStatus(orderId: string, status: string, note?: string) {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ status, note })
    });
    return await parseJsonResponse(res, 'Failed to update order status');
  },

  async assignCourierTracking(orderId: string, trackingData: any) {
    const res = await fetch(`/api/admin/orders/${orderId}/tracking`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(trackingData)
    });
    return await parseJsonResponse(res, 'Failed to assign tracking');
  },

  async cancelAdminOrder(orderId: string, reason?: string) {
    const res = await fetch(`/api/admin/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to cancel order');
  },

  // Activations (Module 6)
  async getAdminActivations(businessId?: string) {
    const q = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
    const res = await fetch(`/api/admin/activations${q}`, { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load activations');
    return data.activations || [];
  },

  async updateActivationChecklist(id: string, checklist: any) {
    const res = await fetch(`/api/admin/activations/${id}/checklist`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(checklist)
    });
    return await parseJsonResponse(res, 'Failed to update activation checklist');
  },

  async recordReprint(id: string, reason: string) {
    const res = await fetch(`/api/admin/activations/${id}/reprint`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to record reprint request');
  },

  // Seller Profile (Module 7)
  async getSellerSettings() {
    const res = await fetch('/api/admin/settings/seller', { headers: await getAuthHeaders() });
    const data = await parseJsonResponse(res, 'Failed to load seller settings');
    return data.sellerDetails;
  },

  async updateSellerSettings(sellerDetails: any) {
    const res = await fetch('/api/admin/settings/seller', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(sellerDetails)
    });
    return await parseJsonResponse(res, 'Failed to update seller settings');
  },

  // Client/Business suspension with reason (Module 1)
  async suspendClient(clientId: string, reason?: string) {
    const res = await fetch(`/api/admin/clients/${clientId}/suspend`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to suspend client');
  },

  async reactivateClient(clientId: string, reason?: string) {
    const res = await fetch(`/api/admin/clients/${clientId}/reactivate`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to reactivate client');
  },

  async suspendBusiness(businessId: string, reason?: string) {
    const res = await fetch(`/api/admin/businesses/${businessId}/suspend`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to suspend business');
  },

  async reactivateBusiness(businessId: string, reason?: string) {
    const res = await fetch(`/api/admin/businesses/${businessId}/reactivate`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to reactivate business');
  },

  // Public Compliance & Contact
  async getPublicComplianceSettings() {
    const res = await fetch('/api/public/compliance-settings');
    return await parseJsonResponse(res, 'Failed to fetch compliance settings');
  },

  async submitContactForm(data: {
    name: string;
    email: string;
    phone?: string;
    businessName?: string;
    category?: string;
    message: string;
    honeypot?: string;
  }) {
    const res = await fetch('/api/public/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    return await parseJsonResponse(res, 'Failed to submit contact message');
  },

  // Super Admin Compliance & Cashfree Readiness
  async getAdminComplianceSettings() {
    const res = await fetch('/api/admin/compliance-settings', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to fetch admin compliance settings');
  },

  async updateAdminComplianceSettings(settings: any) {
    const res = await fetch('/api/admin/compliance-settings', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(settings)
    });
    return await parseJsonResponse(res, 'Failed to update compliance settings');
  },

  async getAdminCashfreeReadinessChecklist() {
    const res = await fetch('/api/admin/cashfree-readiness-checklist', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to fetch Cashfree checklist');
  },

  async getSystemHealth() {
    const res = await fetch('/api/admin/system-health', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to fetch system health telemetry');
  },

  async exportMyData() {
    const res = await fetch('/api/auth/export-data', { headers: await getAuthHeaders() });
    return await parseJsonResponse(res, 'Failed to export owner data');
  },

  async requestAccountDeletion(reason: string) {
    const res = await fetch('/api/auth/delete-request', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ reason })
    });
    return await parseJsonResponse(res, 'Failed to submit deletion request');
  },

  // PART D: Recurring AutoPay Subscriptions & Hardware
  async getRecurringPlans(): Promise<{
    plans: RecurringPlanItem[];
    termsVersion: string;
    environment: 'sandbox' | 'production';
    gracePeriodDays: number;
    taxRegistered: boolean;
  }> {
    const res = await fetch('/api/recurring-plans', { cache: 'no-store' });
    return await parseJsonResponse(res, 'Failed to load subscription plans');
  },

  async createRecurringSubscription(payload: {
    planId: string;
    businessId?: string;
    shopId?: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    idempotencyKey?: string;
    autopayConsentAccepted: true;
    consentTermsVersion?: string;
    shippingAddress?: Record<string, unknown>;
  }) {
    const res = await fetch('/api/subscriptions/create', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return await parseJsonResponse(res, 'Failed to initiate AutoPay subscription');
  },

  async verifyRecurringSubscription(subscriptionId: string) {
    const res = await fetch('/api/subscriptions/verify', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ subscriptionId })
    });
    return await parseJsonResponse(res, 'Failed to verify subscription status');
  },

  async cancelAutopaySubscription(subscriptionId: string, reason?: string) {
    const res = await fetch('/api/subscriptions/cancel', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ subscriptionId, reason })
    });
    return await parseJsonResponse(res, 'Failed to cancel AutoPay subscription');
  },

  async changeSubscriptionPlan(params: {
    subscriptionId: string;
    targetPlanId: string;
    customerApproved: boolean;
    approvalNote?: string;
  }) {
    const res = await fetch('/api/subscriptions/change-plan', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(params)
    });
    return await parseJsonResponse(res, 'Failed to change subscription plan');
  },

  async getMySubscriptionFull() {
    const res = await fetch('/api/my-subscription', { headers: await getAuthHeaders(), cache: 'no-store' });
    return await parseJsonResponse(res, 'Failed to fetch my subscription details');
  },

  async saveHardwareShippingAddress(subscriptionId: string, address: Record<string, string>) {
    const res = await fetch('/api/hardware-orders/address', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify({ subscriptionId, address })
    });
    return await parseJsonResponse(res, 'Failed to save shipping address');
  },

  async adminGetSubscriptions(params?: { q?: string; status?: string; source?: string; page?: number }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.status) qs.set('status', params.status);
    if (params?.source) qs.set('source', params.source);
    if (params?.page) qs.set('page', String(params.page));
    const res = await fetch(`/api/admin/subscriptions?${qs.toString()}`, {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return await parseJsonResponse(res, 'Failed to fetch subscriptions');
  },

  async adminGetSubscriptionDetail(subId: string) {
    const res = await fetch(`/api/admin/subscriptions/${encodeURIComponent(subId)}`, {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return await parseJsonResponse(res, 'Failed to fetch subscription detail');
  },

  async adminRunSubscriptionAction(subId: string, payload: Record<string, unknown>) {
    const res = await fetch(`/api/admin/subscriptions/${encodeURIComponent(subId)}/action`, {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return await parseJsonResponse(res, 'Failed to run admin subscription action');
  },

  async adminReconcileSubscriptions() {
    const res = await fetch('/api/admin/subscriptions/reconcile', {
      method: 'POST',
      headers: await getAuthHeaders()
    });
    return await parseJsonResponse(res, 'Reconciliation failed');
  },

  async adminGetRecurringPlans() {
    const res = await fetch('/api/admin/recurring-plans', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return await parseJsonResponse(res, 'Failed to load recurring plans');
  },

  async adminSaveRecurringPlan(plan: Record<string, unknown>) {
    const res = await fetch('/api/admin/recurring-plans', {
      method: 'POST',
      headers: await getAuthHeaders(),
      body: JSON.stringify(plan)
    });
    return await parseJsonResponse(res, 'Failed to save recurring plan');
  },

  async adminGetBillingSettings() {
    const res = await fetch('/api/admin/billing-settings', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return await parseJsonResponse(res, 'Failed to load billing settings');
  },

  async adminSaveBillingSettings(settings: Record<string, unknown>) {
    const res = await fetch('/api/admin/billing-settings', {
      method: 'PUT',
      headers: await getAuthHeaders(),
      body: JSON.stringify(settings)
    });
    return await parseJsonResponse(res, 'Failed to save billing settings');
  },

  async adminGetHardwareOrders() {
    const res = await fetch('/api/admin/hardware-orders', {
      headers: await getAuthHeaders(),
      cache: 'no-store'
    });
    return await parseJsonResponse(res, 'Failed to load hardware orders');
  },

  async adminUpdateHardwareOrder(orderId: string, payload: Record<string, unknown>) {
    const res = await fetch(`/api/admin/hardware-orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: await getAuthHeaders(),
      body: JSON.stringify(payload)
    });
    return await parseJsonResponse(res, 'Failed to update hardware order');
  }
};
