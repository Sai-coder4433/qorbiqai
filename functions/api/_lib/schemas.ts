import { z } from 'zod';

// Shared primitive validators
const safeShortString = (max = 120) => z.string().trim().min(1).max(max);
const safeOptionalString = (max = 500) => z.string().trim().max(max).optional();

export const AuthSignupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  businessName: safeOptionalString(140),
  phone: safeOptionalString(24),
  termsAccepted: z.boolean().optional()
});

export const AuthSyncSchema = z.object({
  displayName: safeOptionalString(120)
});

const safeLogoUrl = z
  .string()
  .trim()
  .max(250_000, 'Logo image is too large (max ~180KB encoded)')
  .refine(
    (v) =>
      v === '' ||
      v.startsWith('https://') ||
      v.startsWith('http://') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(v),
    { message: 'Logo must be a valid image URL or PNG/JPEG/WEBP gallery upload.' }
  )
  .optional();

export const SaveBusinessSchema = z.object({
  id: safeOptionalString(100),
  shopId: safeOptionalString(100),
  businessName: z.string().trim().min(2, 'Business name must be at least 2 characters').max(140),
  shopName: safeOptionalString(140),
  category: safeOptionalString(80),
  subcategory: safeOptionalString(80),
  description: safeOptionalString(1500),
  ownerName: safeOptionalString(120),
  email: z.string().trim().email().optional().or(z.literal('')),
  phone: safeOptionalString(24),
  address: safeOptionalString(300),
  location: safeOptionalString(160),
  city: safeOptionalString(80),
  state: safeOptionalString(80),
  pincode: safeOptionalString(12),
  country: safeOptionalString(60),
  preferredLanguage: safeOptionalString(40),
  primaryLanguage: safeOptionalString(40),
  website: safeOptionalString(300),
  logoUrl: safeLogoUrl,
  googleReviewUrl: safeOptionalString(500),
  uniqueQrCode: safeOptionalString(80),
  customerHeading: safeOptionalString(160),
  welcomeMessage: safeOptionalString(400),
  brandAccentColor: safeOptionalString(32),
  supportedLanguages: z.array(z.string().trim().max(40)).max(10).optional()
});

export const UpdateBusinessSchema = SaveBusinessSchema.partial();

export const TopicItemSchema = z.object({
  id: safeOptionalString(60),
  topicId: safeOptionalString(60),
  title: z.string().trim().min(1).max(80),
  topic: safeOptionalString(80),
  description: safeOptionalString(250),
  sortOrder: z.number().int().min(0).max(100).optional()
});

export const SaveTopicsSchema = z.object({
  topics: z.array(TopicItemSchema).min(1).max(12)
});

export const GenerateTopicsSchema = z.object({
  forceFresh: z.boolean().optional(),
  businessName: safeOptionalString(140),
  category: safeOptionalString(80),
  subcategory: safeOptionalString(80),
  description: safeOptionalString(2000),
  city: safeOptionalString(80),
  excludeTitles: z.array(z.string().trim().min(1).max(100)).max(20).optional()
});

export const AnalyzeBusinessSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required').max(140),
  category: z.string().trim().min(1).max(80),
  subcategory: safeOptionalString(80),
  description: z.string().trim().min(3, 'Business description is required').max(2000),
  city: safeOptionalString(80),
  state: safeOptionalString(80),
  website: safeOptionalString(300)
});

export const TestGoogleUrlSchema = z
  .object({
    googleReviewUrl: safeOptionalString(500),
    url: safeOptionalString(500),
    confirmVerified: z.boolean().optional()
  })
  .refine((d) => ((d.googleReviewUrl || d.url || '').trim().length >= 8), {
    message: 'Google Review URL is required'
  });

export const DetectCategorySchema = z.object({
  description: z.string().trim().min(3, 'Business description is required').max(2000)
});

export const SuggestCustomFieldsSchema = z.object({
  businessName: z.string().trim().min(1).max(140),
  category: z.string().trim().min(1).max(80),
  description: z.string().trim().max(2000).optional(),
  city: safeOptionalString(80)
});

export const CreateQrSchema = z.object({
  businessId: safeOptionalString(100),
  businessName: safeOptionalString(140),
  label: safeOptionalString(80),
  name: safeOptionalString(80),
  destinationUrl: safeOptionalString(500),
  regenerate: z.boolean().optional(),
  claimCleanSlug: z.boolean().optional()
});

export const UpdateQrSchema = z.object({
  label: safeOptionalString(80),
  status: z.enum(['ACTIVE', 'PAUSED']).optional()
});

export const ReviewDraftSchema = z
  .object({
    businessName: safeShortString(140),
    businessId: safeOptionalString(100),
    shopId: safeOptionalString(100),
    uniqueCode: safeOptionalString(80),
    ownerId: safeOptionalString(100),
    language: z.string().trim().max(40).optional(),
    rating: z.number().int().min(1).max(5).optional(),
    reviewLength: z.enum(['short', 'medium', 'long']).optional(),
    customerText: z.string().trim().max(2000).optional(),
    customerFeedback: z.string().trim().max(2000).optional(),
    customerExperience: z.string().trim().max(2000).optional(),
    selectedTopics: z.union([z.array(z.string().trim().max(100)).max(12), z.string().max(300)]).optional(),
    topics: z.union([z.array(z.string().trim().max(100)).max(12), z.string().max(300)]).optional(),
    cardTitles: z.array(z.string().trim().max(100)).max(12).optional(),
    selectedExperienceCards: z.array(z.string().trim().max(100)).max(12).optional(),
    recentReviews: z.array(z.string().max(2000)).max(50).optional(),
    iteration: z.number().int().min(1).max(100).optional(),
    generationNumber: z.number().int().min(1).max(100).optional(),
    requestId: safeOptionalString(100),
    sessionId: safeOptionalString(100),
    tone: safeOptionalString(40)
  })
  .refine(
    (d) => {
      const text = (d.customerText || d.customerFeedback || d.customerExperience || '').trim();
      const rawTopics = d.selectedTopics ?? d.topics ?? d.cardTitles ?? d.selectedExperienceCards ?? [];
      const topicCount = Array.isArray(rawTopics)
        ? rawTopics.filter((t) => typeof t === 'string' && t.trim().length > 0).length
        : typeof rawTopics === 'string'
          ? rawTopics.split(',').map((t) => t.trim()).filter(Boolean).length
          : 0;
      return text.length >= 3 || topicCount >= 1;
    },
    { message: 'Please select at least 1 topic box or describe your visit (at least 3 characters) to draft a review.' }
  );

export const CreatePaymentIntentSchema = z.object({
  planId: z.enum(['qorbiq_6_months', 'qorbiq_12_months']),
  shopId: safeOptionalString(100),
  businessId: safeOptionalString(100),
  customerName: safeOptionalString(120),
  customerEmail: z.string().trim().email().optional(),
  gateway: z.enum(['CASHFREE']).optional(),
  billingModel: z.enum(['ONE_TIME', 'ORDER']).optional()
});

export const VerifyPaymentSchema = z.object({
  order_id: safeOptionalString(100),
  cfOrderId: safeOptionalString(100),
  orderId: safeOptionalString(100),
  paymentId: safeOptionalString(100),
  businessId: safeOptionalString(100),
  shopId: safeOptionalString(100)
});

export const CancelSubscriptionSchema = z.object({
  subscriptionId: safeOptionalString(100),
  id: safeOptionalString(100),
  reason: safeOptionalString(300)
});

export const ShippingAddressSchema = z.object({
  recipientName: z.string().trim().min(2, 'Recipient name required').max(120),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-+]/g, '').replace(/^91(?=\d{10}$)/, ''))
    .refine((v) => /^[6-9]\d{9}$/.test(v), 'Valid 10-digit Indian mobile number required'),
  addressLine1: z.string().trim().min(5, 'Complete street/shop address required').max(240),
  addressLine2: safeOptionalString(160),
  city: z.string().trim().min(2, 'City required').max(80),
  state: z.string().trim().min(2, 'State required').max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Valid 6-digit PIN code required')
});

export const CreateSubscriptionCheckoutSchema = z.object({
  planId: z.string().trim().min(1, 'Plan ID required').max(80),
  shopId: safeOptionalString(100),
  businessId: safeOptionalString(100),
  customerName: z.string().trim().min(2, 'Customer name required').max(120),
  customerEmail: z.string().trim().email('Valid email address required'),
  customerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-+]/g, '').replace(/^91(?=\d{10}$)/, ''))
    .refine((v) => /^[6-9]\d{9}$/.test(v), 'Valid 10-digit Indian mobile number required for AutoPay mandate'),
  idempotencyKey: safeOptionalString(120),
  autopayConsentAccepted: z.literal(true, {
    error: 'Explicit AutoPay consent must be accepted before checkout'
  }),
  consentTermsVersion: safeOptionalString(60),
  shippingAddress: ShippingAddressSchema.optional()
});

export const SubscriptionPlanChangeSchema = z.object({
  subscriptionId: z.string().trim().min(1).max(100),
  targetPlanId: z.string().trim().min(1).max(80),
  customerApproved: z.boolean(),
  approvalNote: safeOptionalString(300)
});

export const AdminRecurringPlanSaveSchema = z.object({
  id: safeOptionalString(80),
  code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_]+$/),
  name: z.string().trim().min(2).max(100),
  tagline: safeOptionalString(200),
  description: z.string().trim().min(4).max(500),
  price: z.number().positive().max(100000),
  intervalUnit: z.enum(['MONTH', 'YEAR']),
  intervalCount: z.number().int().min(1).max(12),
  autoPay: z.boolean().optional(),
  qrIncluded: z.boolean().optional(),
  nfcIncluded: z.boolean().optional(),
  gstInclusive: z.boolean().optional(),
  gstRatePct: z.number().min(0).max(28).optional(),
  maxCycles: z.number().int().min(1).max(120).optional(),
  hardwareEligibilityRule: z.enum(['AFTER_ACTIVATION', 'AFTER_SECOND_RECURRING_DEBIT']).optional(),
  visibility: z.enum(['PUBLIC', 'HIDDEN']).optional(),
  featured: z.boolean().optional(),
  archived: z.boolean().optional(),
  features: z.array(z.string().trim().min(1).max(200)).max(20).optional()
});

export const AdminBillingSettingsSchema = z.object({
  environment: z.enum(['sandbox', 'production']).optional(),
  gracePeriodDays: z.number().int().min(0).max(30).optional(),
  maxAutoRetries: z.number().int().min(0).max(10).optional(),
  retryIntervalHours: z.number().int().min(1).max(168).optional(),
  gstInclusiveDefault: z.boolean().optional(),
  defaultGstRatePct: z.number().min(0).max(28).optional(),
  sellerLegalName: safeOptionalString(160),
  sellerTradeName: safeOptionalString(120),
  sellerGstin: safeOptionalString(20),
  sellerState: safeOptionalString(80),
  sellerStateCode: safeOptionalString(10),
  sellerAddress: safeOptionalString(300),
  sacCode: safeOptionalString(20),
  supportEmail: z.string().trim().email().optional(),
  supportPhone: safeOptionalString(30),
  termsVersion: safeOptionalString(60)
});

export const HardwareOrderUpdateSchema = z.object({
  status: z.enum(['PENDING', 'PROCESSING', 'DISPATCHED', 'DELIVERED']),
  courierName: safeOptionalString(100),
  trackingId: safeOptionalString(120),
  notes: safeOptionalString(300)
});

export const RecordEventSchema = z.object({
  eventType: z.string().trim().min(1).max(60),
  qrCode: safeOptionalString(80),
  businessId: safeOptionalString(100),
  metadata: z.record(z.string(), z.unknown()).optional()
});

export const PublicContactSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address is required'),
  phone: safeOptionalString(24),
  businessName: safeOptionalString(140),
  category: safeOptionalString(80),
  city: safeOptionalString(80),
  googleBusinessUrl: safeOptionalString(500),
  message: z.string().trim().max(2000).optional(),
  honeypot: z.string().max(100).optional()
});

export const AdminSuspendSchema = z.object({
  reason: safeOptionalString(400)
});

export const AdminClientLimitsSchema = z.object({
  maxAiMonthly: z.number().int().min(1).max(100000).optional(),
  maxQrCodes: z.number().int().min(1).max(500).optional(),
  status: safeOptionalString(40)
});

export const AdminDynamicQrCreateSchema = z.object({
  businessId: z.string().trim().min(1, 'Business ID is required').max(120),
  shopSlug: safeOptionalString(120),
  destinationUrl: safeOptionalString(500),
  description: safeOptionalString(200)
});

export const AdminDynamicQrUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'DISABLED']).optional(),
  destinationUrl: safeOptionalString(500),
  description: safeOptionalString(200),
  label: safeOptionalString(80)
});

export const AdminPlanUpdateSchema = z.object({
  name: safeOptionalString(120),
  monthlyPrice: z.number().positive().max(1000000).optional(),
  yearlyPrice: z.number().positive().max(1000000).optional(),
  currency: safeOptionalString(10),
  description: safeOptionalString(500),
  features: z.array(z.string().trim().max(200)).max(30).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  discount: z.number().min(0).max(99).optional(),
  paymentGateway: safeOptionalString(40),
  planStatus: z.enum(['ACTIVE', 'ARCHIVED']).optional()
});

export const AdminRefundSchema = z.object({
  reason: z.string().trim().min(3, 'Refund reason is required').max(400)
});

export const AdminInvoiceStatusSchema = z.object({
  status: z.enum(['PAID', 'ISSUED', 'REFUNDED', 'CANCELLED']),
  reason: safeOptionalString(400)
});

export const CrmLeadUpdateSchema = z.object({
  status: safeOptionalString(40),
  assignedSalesId: safeOptionalString(100),
  assignedSalesName: safeOptionalString(120)
});

export const CrmNoteCreateSchema = z.object({
  leadId: z.string().trim().min(1).max(120),
  text: z.string().trim().min(1).max(2000)
});

export const AdminSystemUpdateSchema = z.object({
  aiModel: safeOptionalString(80),
  geminiApiKey: safeOptionalString(200),
  monthlyPrice: z.number().positive().optional(),
  yearlyPrice: z.number().positive().optional(),
  complianceSettings: z.record(z.string(), z.unknown()).optional(),
  sellerDetails: z.record(z.string(), z.unknown()).optional()
});

export const AdminCategoryKeywordsSchema = z.object({
  category: z.string().trim().min(2).max(80),
  keywords: z.array(z.string().trim().min(1).max(80)).max(50)
});

export const ManualOnboardSchema = z.object({
  owner: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    phone: z.string().trim().min(6).max(24)
  }),
  shop: z.object({
    businessName: z.string().trim().min(2).max(140),
    category: z.string().trim().min(2).max(80),
    address: z.string().trim().min(3).max(300),
    city: safeOptionalString(80),
    state: safeOptionalString(80),
    pincode: safeOptionalString(16),
    googleReviewUrl: z.string().trim().url().max(600),
    logoUrl: z.string().trim().max(500).optional(),
    supportedLanguages: z.array(z.string().trim().max(30)).min(1).max(5).default(['English']),
    topics: z.array(z.string().trim().max(100)).max(12).optional()
  }),
  payment: z.object({
    durationDays: z.union([z.literal(180), z.literal(365)]),
    mode: z.enum(['cash', 'upi', 'bank_transfer', 'cheque', 'other']),
    amount: z.number().positive().max(1_000_000),
    gstApplicable: z.boolean().default(false),
    gstRatePct: z.number().min(0).max(28).default(18),
    paymentDate: z.string().trim().min(8).max(40),
    startDate: safeOptionalString(40),
    referenceNumber: z.string().trim().min(2).max(120),
    proofUrl: safeOptionalString(600),
    reason: z.string().trim().min(3).max(400),
    salesEmployeeId: safeOptionalString(100),
    salesEmployeeName: safeOptionalString(120),
    secondAdminApprovedBy: safeOptionalString(160)
  })
});

export const AdminReversePaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Reversal reason is required').max(400)
});

export const AdminExtendShopSchema = z.object({
  days: z.number().int().min(1).max(1095),
  reason: z.string().trim().min(3).max(400)
});

export const AdminReissueQrSchema = z.object({
  reason: z.string().trim().min(3).max(400)
});

export const AdminEmployeeCreateSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required').max(120),
  email: z.string().trim().email('Valid email address is required').max(160),
  phone: z.string().trim().min(6, 'Valid phone number is required').max(24),
  password: safeOptionalString(120),
  role: z.enum(['SALES_TEAM', 'STAFF', 'MANAGER', 'SUB_ADMIN']).default('STAFF'),
  department: safeOptionalString(100),
  allowedSections: z
    .array(z.string().trim().min(1).max(40))
    .min(1, 'Select at least one Super Admin section to grant access'),
  permissions: z.array(z.string().trim().max(60)).optional()
});

export const AdminEmployeeUpdateSchema = z.object({
  name: safeOptionalString(120),
  phone: safeOptionalString(24),
  password: safeOptionalString(120),
  role: z.enum(['SALES_TEAM', 'STAFF', 'MANAGER', 'SUB_ADMIN']).optional(),
  department: safeOptionalString(100),
  status: z.enum(['active', 'suspended']).optional(),
  portalAccess: z.boolean().optional(),
  allowedSections: z.array(z.string().trim().min(1).max(40)).optional(),
  permissions: z.array(z.string().trim().max(60)).optional()
});
