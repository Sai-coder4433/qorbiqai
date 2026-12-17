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
  city: safeOptionalString(80),
  state: safeOptionalString(80),
  pincode: safeOptionalString(12),
  country: safeOptionalString(60),
  preferredLanguage: safeOptionalString(40),
  primaryLanguage: safeOptionalString(40),
  website: safeOptionalString(300),
  logoUrl: safeOptionalString(500),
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

export const AnalyzeBusinessSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required').max(140),
  category: z.string().trim().min(1).max(80),
  subcategory: safeOptionalString(80),
  description: z.string().trim().min(3, 'Business description is required').max(2000),
  city: safeOptionalString(80),
  state: safeOptionalString(80),
  website: safeOptionalString(300)
});

export const TestGoogleUrlSchema = z.object({
  googleReviewUrl: z.string().trim().min(8, 'Google Review URL is required').max(500),
  confirmVerified: z.boolean().optional()
});

export const CreateQrSchema = z.object({
  businessId: safeOptionalString(100),
  label: safeOptionalString(80),
  name: safeOptionalString(80),
  destinationUrl: safeOptionalString(500)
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
      const hasNote =
        (d.customerText && d.customerText.length >= 2) ||
        (d.customerFeedback && d.customerFeedback.length >= 2) ||
        (d.customerExperience && d.customerExperience.length >= 2);
      const rawTopics = d.selectedTopics ?? d.topics ?? d.cardTitles ?? d.selectedExperienceCards;
      const hasTopics = Array.isArray(rawTopics)
        ? rawTopics.length > 0
        : typeof rawTopics === 'string' && rawTopics.trim().length > 0;
      return Boolean(hasNote || hasTopics);
    },
    { message: 'Please provide customer experience notes or select at least one topic.' }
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
  message: z.string().trim().min(3, 'Message is required').max(2000),
  honeypot: z.string().max(100).optional()
});

export const AdminSuspendSchema = z.object({
  reason: safeOptionalString(400)
});

export const AdminDynamicQrUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'DISABLED']).optional(),
  destinationUrl: safeOptionalString(500),
  label: safeOptionalString(80)
});

export const AdminSystemUpdateSchema = z.object({
  aiModel: safeOptionalString(80),
  geminiApiKey: safeOptionalString(200),
  monthlyPrice: z.number().positive().optional(),
  yearlyPrice: z.number().positive().optional(),
  complianceSettings: z.record(z.string(), z.unknown()).optional(),
  sellerDetails: z.record(z.string(), z.unknown()).optional()
});
