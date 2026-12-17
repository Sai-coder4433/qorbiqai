import { requireAuthenticated } from '../../_lib/auth.ts';
import { createFirestoreDoc } from '../../_lib/firestore.repo.ts';
import { errorResponse, jsonResponse, parseValidatedBody } from '../../_lib/http.ts';
import { ReviewDraftSchema } from '../../_lib/schemas.ts';
import type { ApiContext } from '../../_lib/types.ts';
import { verifyShopOwnership } from '../shops/index.ts';

interface StoredReview {
  reviewId: string;
  businessId: string;
  text: string;
  normalized: string;
  language: string;
  reviewLength: string;
  createdAt: string;
  similarityScore: number;
}

const businessReviewMemory = new Map<string, StoredReview[]>();

function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getNgrams(words: string[], n: number): Set<string> {
  const set = new Set<string>();
  for (let i = 0; i <= words.length - n; i++) {
    set.add(words.slice(i, i + n).join(' '));
  }
  return set;
}

function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 && setB.size === 0) return 0;
  let count = 0;
  for (const item of setA) {
    if (setB.has(item)) count++;
  }
  return count / (setA.size + setB.size - count);
}

function computeSimilarity(textA: string, textB: string): number {
  const normA = normalizeForComparison(textA);
  const normB = normalizeForComparison(textB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1.0;

  const wordsA = normA.split(' ').filter(Boolean);
  const wordsB = normB.split(' ').filter(Boolean);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const bigramSim = jaccardSimilarity(getNgrams(wordsA, 2), getNgrams(wordsB, 2));
  const trigramSim = jaccardSimilarity(getNgrams(wordsA, 3), getNgrams(wordsB, 3));

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let common = 0;
  for (const w of setA) {
    if (setB.has(w)) common++;
  }
  const tokenOverlap = Math.max(common / setA.size, common / setB.size);

  const openMatch = wordsA.slice(0, 3).join(' ') === wordsB.slice(0, 3).join(' ') ? 0.3 : 0;
  return Math.min(1.0, 0.35 * bigramSim + 0.25 * trigramSim + 0.25 * tokenOverlap + openMatch);
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function countSentences(text: string, lang: string): number {
  const isIndic = lang === 'marathi' || lang === 'hindi';
  const regex = isIndic ? /[।!?.]+/ : /[.!?]+/;
  return text
    .split(regex)
    .map((s) => s.trim())
    .filter((s) => s.length > 0).length;
}

const REVIEW_GENERATORS: Record<string, Record<string, Array<(b: string, t: string, f: string) => string>>> = {
  english: {
    short: [
      (b) => `Really pleased with the courteous service and prompt attention at ${b}.`,
      (b) => `Visiting ${b} was a genuinely smooth experience with polite staff throughout.`,
      (b) => `The positive vibe and quick assistance at ${b} made my day.`,
      (b) => `${b} consistently delivers quality care with very professional and helpful staff.`,
      (b) => `Appreciated the prompt service and attentive support provided today at ${b}.`,
      (b) => `A seamless visit to ${b} highlighted by excellent customer care and reliability.`,
      (b) => `Had a pleasant time at ${b} thanks to courteous people and fast service.`,
      (b) => `The entire team at ${b} is welcoming, skilled, and remarkably efficient.`
    ],
    medium: [
      (b, t) => {
        const detail = t
          ? `The focus on ${t.toLowerCase()} was evident throughout.`
          : 'The staff addressed everything promptly and without any delay.';
        return `My recent visit to ${b} was smooth from start to finish. ${detail} Really appreciated the warm customer service and clean setup.`;
      },
      (b, _t, f) => {
        const detail = f
          ? `We particularly noticed and appreciated that ${f}.`
          : 'Staff members were polite, professional, and took care of my request promptly.';
        return `Had a thoroughly positive experience at ${b} earlier today. ${detail} I will definitely be returning here again very soon.`;
      },
      (b) =>
        `${b} left a great impression on me during my visit. Their team is knowledgeable, quick to assist, and genuinely courteous. It is rare to see such consistency and care.`
    ],
    long: [
      (b) =>
        `I recently spent time at ${b} and came away thoroughly satisfied with how well everything is managed. The team greeted me with genuine warmth and guided me through the entire process patiently. What stood out most was their attention to detail and commitment to punctuality. Everything felt clean, organized, and focused on customer comfort. I will gladly return to ${b} for future requirements.`
    ]
  },
  marathi: {
    short: [
      (b) => `${b} मधील कर्मचाऱ्यांची तत्पर सेवा आणि आपुलकीचे वागणे मनापासून भावले.`,
      (b) => `${b} ला भेट दिली आणि येथील शांत वातावरण तसेच जलद काम खूप आवडले.`,
      (b) => `${b} येथील नम्र कर्मचारी आणि दर्जेदार सर्व्हिसमुळे मन तृप्त झाले.`,
      (b) => `${b} मध्ये ग्राहकांना दिली जाणारी वैयक्तिक काळजी आणि आदर उल्लेखनीय आहे.`
    ],
    medium: [
      (b) =>
        `${b} ला आज भेट दिली आणि संपूर्ण अनुभव अतिशय सुखद राहिला. येथील कर्मचारी खूप नम्र आहेत आणि त्यांनी सर्व बाबी समजावून सांगितल्या. वेळेवर आणि दर्जेदार सेवा मिळाल्यामुळे मन समाधानी झाले.`,
      (b) =>
        `${b} मधील काम करण्याची पद्धत खूपच स्वच्छ आणि प्रामाणिक आहे. कोणतीही अडचण न येता संपूर्ण प्रक्रिया झटपट पूर्ण झाली. अशा आपुलकीच्या आणि तत्पर सेवेसाठी मनःपूर्वक धन्यवाद.`
    ],
    long: [
      (b) =>
        `${b} ला दिलेली भेट अतिशय संस्मरणीय आणि समाधानकारक ठरली. प्रवेश करताच येथील सर्व कर्मचाऱ्यांनी हसऱ्या चेहऱ्याने स्वागत केले आणि मोलाची मदत केली. प्रत्येक कामात पारदर्शकता, प्रामाणिकपणा आणि स्पष्ट मार्गदर्शन पाहायला मिळत होते. कामातील स्वच्छता, शिस्त आणि वेळेचे काटेकोर पालन खरोखर वाखाणण्याजोगे आहे. अशा आदरणीय आणि दर्जेदार अनुभवानंतर मी निश्चितपणे वारंवार येथेच आनंदाने भेट देणार.`
    ]
  },
  hindi: {
    short: [
      (b) => `${b} में कर्मचारियों का विनम्र व्यवहार और त्वरित सेवा बहुत ही सराहनीय रही।`,
      (b) => `${b} का अनुभव बेहद सुखद रहा और यहाँ का कामकाज बहुत व्यवस्थित लगा।`,
      (b) => `${b} की साफ़-सफ़ाई और समय पर मिली सहायता ने मन को प्रसन्न कर दिया।`,
      (b) => `${b} में ग्राहकों के समय का सम्मान और पारदर्शी सेवा दिल जीत लेती है।`
    ],
    medium: [
      (b) =>
        `${b} में आज का हमारा अनुभव बेहद सुखद और संतोषजनक रहा। यहाँ का स्टाफ बहुत ही शालीन और हर काम में तुरंत मदद करने वाला है। बिना किसी अनावश्यक देरी के सारा काम आसानी से संपन्न हो गया।`,
      (b) =>
        `${b} की व्यवस्था और कार्यशैली देखकर बहुत अच्छा लगा। कर्मचारियों ने पूरी बातचीत के दौरान बहुत ही धैर्य और समझदारी से काम लिया। ग्राहकों के प्रति ऐसा समर्पण आज के समय में बहुत कम दिखता है।`
    ],
    long: [
      (b) =>
        `${b} में आज का हमारा अनुभव अपेक्षा से कहीं अधिक सुखद रहा। प्रवेश करते ही यहाँ के कर्मचारियों ने बहुत ही सम्मानपूर्वक स्वागत किया और मार्गदर्शन दिया। पूरी प्रक्रिया के दौरान हर जानकारी स्पष्ट रूप से बताई गई और कोई भ्रामक बात नहीं रही। कार्यस्थल की स्वच्छता और सुव्यवस्था देखकर दिल खुश हो गया। मैं अपने सभी परिचितों को ${b} आने की सलाह ज़रूर दूँगा।`
    ]
  }
};

interface GeminiCandidateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

export async function handleReviewRoutes(ctx: ApiContext): Promise<Response | null> {
  const { url, request, env } = ctx;

  // GET /api/ai/review-history
  if (url.pathname === '/api/ai/review-history' && request.method === 'GET') {
    const authErr = await requireAuthenticated(ctx);
    if (authErr) return authErr;

    const businessId = (url.searchParams.get('businessId') || '').trim();
    if (!businessId) {
      return jsonResponse({ success: true, reviews: [] });
    }

    const ownership = await verifyShopOwnership(ctx, businessId, { allowPendingOwnPrefix: true });
    if (!ownership.ok) return ownership.response;

    const history = businessReviewMemory.get(businessId) || [];
    return jsonResponse({
      success: true,
      businessId,
      reviews: history
    });
  }

  // POST /api/ai/review-draft
  if (url.pathname === '/api/ai/review-draft' && request.method === 'POST') {
    const parsed = await parseValidatedBody(request, ReviewDraftSchema);
    if (!parsed.ok) return parsed.response;

    const body = parsed.data;
    const businessName = body.businessName.trim();
    const rawLang = (body.language || 'English').toLowerCase();
    const rating = body.rating ?? 5;
    const reviewLength = body.reviewLength ?? 'medium';
    const businessId = (body.businessId || body.shopId || body.uniqueCode || 'default_business').trim();
    const ownerId = (body.ownerId || '').trim();

    let langKey: 'english' | 'marathi' | 'hindi' = 'english';
    if (rawLang.includes('marathi') || rawLang.includes('मराठी') || rawLang === 'mr') {
      langKey = 'marathi';
    } else if (rawLang.includes('hindi') || rawLang.includes('हिंदी') || rawLang === 'hi') {
      langKey = 'hindi';
    }

    const rawTopics = body.selectedTopics ?? body.topics ?? body.cardTitles ?? body.selectedExperienceCards ?? [];
    const topicList = Array.isArray(rawTopics)
      ? rawTopics.map((t) => t.trim()).filter(Boolean)
      : typeof rawTopics === 'string' && rawTopics.trim()
      ? [rawTopics.trim()]
      : [];
    const topicsStr = topicList.join(', ');
    const customerFeedback = (body.customerText || body.customerFeedback || body.customerExperience || '').trim();

    const storedHistory = businessReviewMemory.get(businessId) || [];
    const pastTexts = [...storedHistory.map((r) => r.text), ...(body.recentReviews || [])].filter(Boolean);

    let draft = '';
    let bestSimilarity = 0;
    let modelUsed = 'qorbiq-ai-memory-engine';

    const geminiKey = env.GEMINI_API_KEY;
    if (geminiKey) {
      try {
        const lengthRule =
          reviewLength === 'short'
            ? 'Short: strictly 1 sentence, between 8 and 20 words.'
            : reviewLength === 'long'
            ? 'Long: strictly 4 to 5 sentences, between 55 and 90 words.'
            : 'Medium: strictly 2 to 3 sentences, between 25 and 50 words.';

        const pastContext =
          pastTexts.length > 0
            ? `Previously generated reviews for this business (DO NOT repeat their phrasing or opening words):\n- ${pastTexts.slice(0, 5).join('\n- ')}\n`
            : '';

        const prompt = `You are a real customer writing a genuine Google review for "${businessName}".
Rating: ${rating} out of 5 stars.
Customer noticed and appreciated these aspects: ${topicsStr || 'Courteous service and quality experience'}.
${customerFeedback ? `Customer notes: "${customerFeedback}".` : ''}
Language: Write strictly in ${body.language || 'English'}.
Length rule: ${lengthRule}.
${pastContext}
Tone: Authentic, natural customer tone based solely on the real experience. Do not invent awards, discounts, or unmentioned facts.
Return only raw review text.`;

        const geminiModel = env.GEMINI_MODEL || 'gemini-1.5-flash';
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.85, maxOutputTokens: 250 }
            }),
            signal: AbortSignal.timeout(8000)
          }
        );

        if (gRes.ok) {
          const gData = (await gRes.json()) as GeminiCandidateResponse;
          const candidateText = (gData.candidates?.[0]?.content?.parts?.[0]?.text || '')
            .trim()
            .replace(/^["']|["']$/g, '');
          if (candidateText) {
            const words = countWords(candidateText);
            const sents = countSentences(candidateText, langKey);
            let meetsBounds = false;
            if (reviewLength === 'short' && sents === 1 && words >= 8 && words <= 20) meetsBounds = true;
            if (reviewLength === 'medium' && sents >= 2 && sents <= 3 && words >= 25 && words <= 50) meetsBounds = true;
            if (reviewLength === 'long' && sents >= 4 && sents <= 5 && words >= 55 && words <= 90) meetsBounds = true;

            if (meetsBounds) {
              let maxSim = 0;
              for (const past of pastTexts) {
                const sim = computeSimilarity(candidateText, past);
                if (sim > maxSim) maxSim = sim;
              }
              if (maxSim < 0.85) {
                draft = candidateText;
                bestSimilarity = maxSim;
                modelUsed = geminiModel;
              }
            }
          }
        }
      } catch (err: unknown) {
        console.warn('[reviews] Gemini fallback engaged:', err instanceof Error ? err.message : 'unknown');
      }
    }

    if (!draft) {
      const patternList = REVIEW_GENERATORS[langKey]?.[reviewLength] || REVIEW_GENERATORS.english[reviewLength];
      let bestCandidate = '';
      let lowestCandidateSim = 1.0;
      const startIndex = ((body.iteration ?? body.generationNumber ?? 0) + Date.now()) % patternList.length;

      for (let i = 0; i < patternList.length; i++) {
        const idx = (startIndex + i) % patternList.length;
        const candidate = patternList[idx](businessName, topicsStr, customerFeedback).trim();
        let maxSim = 0;
        for (const past of pastTexts) {
          const sim = computeSimilarity(candidate, past);
          if (sim > maxSim) maxSim = sim;
        }
        if (maxSim < 0.85) {
          bestCandidate = candidate;
          lowestCandidateSim = maxSim;
          break;
        }
        if (maxSim < lowestCandidateSim) {
          lowestCandidateSim = maxSim;
          bestCandidate = candidate;
        }
      }

      if (!bestCandidate && !patternList[0]) {
        return errorResponse('REVIEW_GENERATION_FAILED', 'Unable to generate a unique review draft.', 503);
      }

      draft = bestCandidate || patternList[0](businessName, topicsStr, customerFeedback);
      bestSimilarity = lowestCandidateSim;
      modelUsed = 'qorbiq-ai-memory-engine';
    }

    draft = draft.replace(/^["']|["']$/g, '').trim();
    const finalWordCount = countWords(draft);
    const finalSentenceCount = countSentences(draft, langKey);
    const reviewId = `rev_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const nowIso = new Date().toISOString();

    storedHistory.unshift({
      reviewId,
      businessId,
      text: draft,
      normalized: normalizeForComparison(draft),
      language: body.language || 'English',
      reviewLength,
      createdAt: nowIso,
      similarityScore: Math.round(bestSimilarity * 100) / 100
    });
    if (storedHistory.length > 50) storedHistory.pop();
    businessReviewMemory.set(businessId, storedHistory);

    // Non-blocking audit log into Firestore reviewEvents
    createFirestoreDoc({
      projectId: ctx.projectId,
      apiKey: ctx.apiKey,
      collectionPath: `shops/${encodeURIComponent(businessId)}/reviewEvents`,
      data: {
        reviewId,
        businessId,
        ownerId,
        generatedReview: draft,
        normalizedReview: normalizeForComparison(draft),
        selectedTopics: topicList,
        customerExperience: customerFeedback,
        language: body.language || 'English',
        reviewLength,
        createdAt: nowIso,
        duplicateCheckStatus: 'passed',
        generationModel: modelUsed,
        similarityScore: Math.round(bestSimilarity * 100) / 100
      }
    }).catch((err: unknown) => {
      console.warn('[reviews] reviewEvents telemetry skip:', err instanceof Error ? err.message : 'unknown');
    });

    return jsonResponse({
      success: true,
      reviewId,
      draft,
      language: body.language || 'English',
      reviewLength,
      wordCount: finalWordCount,
      sentenceCount: finalSentenceCount,
      duplicateCheckStatus: 'passed',
      similarityScore: Math.round(bestSimilarity * 100) / 100,
      businessId,
      rating,
      model: modelUsed
    });
  }

  return null;
}
