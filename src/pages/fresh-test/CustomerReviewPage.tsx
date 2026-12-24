import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import {
  PenLine,
  Copy,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Building2,
  Languages,
  Edit3,
  RotateCcw,
  Check,
  ShieldCheck,
  MapPin,
  FileText
} from 'lucide-react';
import { customerApi, CustomerQrLookup, sanitizeReviewText } from '../../lib/customer-api.ts';

export const CustomerReviewPage: React.FC = () => {
  const { uniqueQrCodeId, code, qrCode } = useParams<{ uniqueQrCodeId?: string; code?: string; qrCode?: string }>();
  const activeCode = uniqueQrCodeId || code || qrCode || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [businessInfo, setBusinessInfo] = useState<CustomerQrLookup | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);

  // Review Session ID for continuous regeneration tracking (Section 26)
  const [sessionId, setSessionId] = useState<string | null>(null);

  // Experience Card selection & customer input (Section 3)
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [customerRating, setCustomerRating] = useState<number | null>(null);
  const [customerText, setCustomerText] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState('English');
  const [reviewLength, setReviewLength] = useState<'short' | 'medium' | 'long'>('short');

  // Generation & Draft State
  const [generating, setGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generatedDraft, setGeneratedDraft] = useState('');
  const [generationNumber, setGenerationNumber] = useState(1);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [sessionReviews, setSessionReviews] = useState<string[]>([]);

  // Copy Feedback (Section 32)
  const [copied, setCopied] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);

  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const reviewResultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeCode) {
      loadBusinessData(activeCode);
    } else {
      setError('Invalid or missing review QR stand code.');
      setLoading(false);
    }
  }, [activeCode]);

  const loadBusinessData = async (codeStr: string) => {
    try {
      setLoading(true);
      setError(null);
      setLogoLoadError(false);
      const data = await customerApi.lookupQr(codeStr);
      setBusinessInfo(data);
      if (data.supportedLanguages && data.supportedLanguages.length > 0) {
        setSelectedLanguage(data.supportedLanguages[0]);
      }
      customerApi.recordEvent(codeStr, 'PAGE_VIEW');
    } catch (err: any) {
      setError(err.message || 'Unable to load business details for this QR code.');
    } finally {
      setLoading(false);
    }
  };

  // 7-8 Category-specific Experience Topics (Section 7, NO EMOJIS)
  const experienceCards = businessInfo?.experienceCards || [
    { id: 'card_1', title: 'Overall Experience' },
    { id: 'card_2', title: 'Staff Assistance' },
    { id: 'card_3', title: 'Service Experience' },
    { id: 'card_4', title: 'Communication' },
    { id: 'card_5', title: 'Turnaround Time' },
    { id: 'card_6', title: 'Quality of Work' },
    { id: 'card_7', title: 'Customer Care' },
    { id: 'card_other', title: 'Something Else' }
  ];

  const handleToggleCard = (cardId: string) => {
    if (selectedCardIds.includes(cardId)) {
      setSelectedCardIds(prev => prev.filter(id => id !== cardId));
    } else {
      setSelectedCardIds(prev => [...prev, cardId]);
      if (activeCode) {
        customerApi.recordEvent(activeCode, 'CARD_SELECTED', { cardId });
      }
    }
  };

  const calculateWords = (text: string): number => {
    if (!text || !text.trim()) return 0;
    return text.trim().split(/\s+/).filter(Boolean).length;
  };

  // Core Generation & Regeneration Handler (Fail-closed Uniqueness Gate)
  const handleGenerateDraft = async (isRegen = false) => {
    const trimmedInput = customerText.trim();
    const hasTopicBoxes = selectedCardIds.length > 0;

    if ((!trimmedInput || trimmedInput.length < 3) && !hasTopicBoxes) {
      setGenerationError(
        'Please select at least 1 topic box above or write a short note (3+ characters) before drafting with AI, or open Google Review directly below.'
      );
      return;
    }

    if (generating || isRegenerating) return;

    try {
      setGenerationError(null);
      if (isRegen) {
        setIsRegenerating(true);
      } else {
        setGenerating(true);
      }

      const activeSessionId =
        sessionId ||
        (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'sess_' + Date.now());
      if (!sessionId) {
        setSessionId(activeSessionId);
      }

      const nextGenNumber = isRegen ? generationNumber + 1 : 1;
      const newRequestId =
        typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'req_' + Date.now();

      const selectedTitles = experienceCards
        .filter(c => selectedCardIds.includes(c.id))
        .map(c => c.title);

      const result = await customerApi.generateAiDraft({
        requestId: newRequestId,
        customerText: trimmedInput,
        customerFeedback: trimmedInput,
        selectedTopics: selectedTitles,
        selectedExperienceCards: selectedTitles,
        language: selectedLanguage,
        reviewLength,
        rating: customerRating ?? undefined,
        businessName: businessInfo?.businessName || '',
        businessId: businessInfo?.id,
        uniqueCode: activeCode,
        sessionId: activeSessionId,
        generationNumber: nextGenNumber,
        iteration: nextGenNumber
      });

      const cleanDraft = sanitizeReviewText(result.draft || '');
      if (!cleanDraft || cleanDraft.length === 0) {
        throw new Error('Unable to reserve a unique AI draft right now. You can use your own words directly on Google.');
      }

      setGeneratedDraft(cleanDraft);
      setSessionReviews(prev => [cleanDraft, ...prev]);
      setGenerationNumber(nextGenNumber);
      setWordCount(calculateWords(cleanDraft));
      setHasGenerated(true);
      setCopied(false);
      setCopyFeedback(null);

      setTimeout(() => {
        reviewResultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 100);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'AI review drafting is unavailable right now. Your own words are ready to copy directly to Google.';
      setGenerationError(msg);
    } finally {
      setGenerating(false);
      setIsRegenerating(false);
    }
  };

  const copyViaExecCommand = (textToCopy: string): boolean => {
    try {
      const el = document.createElement('textarea');
      el.value = textToCopy;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.top = '0';
      el.style.left = '-9999px';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      el.setSelectionRange(0, textToCopy.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  };

  // Section 32: Clipboard Copy Behavior
  const handleCopy = async () => {
    const rawText = textAreaRef.current?.value !== undefined ? textAreaRef.current.value : generatedDraft;
    const textToCopy = sanitizeReviewText(rawText);
    if (!textToCopy) return;

    let success = false;
    try {
      await navigator.clipboard.writeText(textToCopy);
      success = true;
    } catch {
      success = copyViaExecCommand(textToCopy);
    }

    if (success) {
      setCopied(true);
      setCopyFeedback('Review copied.');
      if (activeCode) {
        customerApi.recordEvent(activeCode, 'REVIEW_COPIED');
      }
      setTimeout(() => setCopied(false), 4000);
    } else {
      setCopied(false);
      setCopyFeedback('Review ready — tap Copy to copy it.');
    }
  };

  // Section 23: Open Google Review (auto-copies active draft synchronously before opening tab)
  const handleOpenGoogle = () => {
    if (!businessInfo?.googleReviewUrl) return;

    const rawText = hasGenerated
      ? (textAreaRef.current?.value !== undefined ? textAreaRef.current.value : generatedDraft)
      : customerText;
    const textToCopy = sanitizeReviewText(rawText || '');

    if (textToCopy) {
      // Synchronous copy while tab still has focus so window.open isn't popup-blocked
      let copiedNow = copyViaExecCommand(textToCopy);
      if (!copiedNow && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(textToCopy).catch((err) => {
          console.warn('[CustomerReview] Clipboard write failed before Google redirect:', err);
        });
        copiedNow = true;
      }
      if (copiedNow) {
        setCopied(true);
        setCopyFeedback('Review copied! Paste it on Google Review.');
        if (activeCode) {
          customerApi.recordEvent(activeCode, 'REVIEW_COPIED');
        }
        setTimeout(() => setCopied(false), 4000);
      }
    }

    if (activeCode) {
      customerApi.recordEvent(activeCode, 'GOOGLE_REVIEW_CLICKED');
    }

    window.open(businessInfo.googleReviewUrl, '_blank', 'noopener,noreferrer');
  };

  const handleResetSession = () => {
    setCustomerText('');
    setCustomerRating(null);
    setSelectedCardIds([]);
    setGeneratedDraft('');
    setHasGenerated(false);
    setGenerationNumber(1);
    setSessionId(null);
    setCopied(false);
    setCopyFeedback(null);
    setShowResetModal(false);
  };

  if (loading) {
    return (
      <div key="loading" className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-start p-4 sm:p-6 font-sans antialiased">
        <div className="w-full max-w-xl mx-auto space-y-4 py-4 sm:py-6">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5 animate-spin" />
            </div>
            <div className="space-y-1.5 flex-1">
              <p className="font-semibold text-slate-900 text-base">Opening Review Experience</p>
              <p className="text-xs text-slate-600">Connecting to business details...</p>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-sm min-h-[420px] flex items-center justify-center">
            <p className="text-xs text-slate-600">Loading review topics...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !businessInfo) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl border border-rose-200 shadow-sm max-w-md w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-lg">Unable to Open Page</h3>
            <p className="text-sm text-slate-600 mt-1 leading-relaxed">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const selectedCards = experienceCards.filter(c => selectedCardIds.includes(c.id));
  const canGenerate = (customerText.trim().length >= 3 || selectedCardIds.length > 0) && !generating && !isRegenerating;

  return (
    <div key="ready" className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-50 to-blue-50/40 text-slate-900 flex flex-col items-center justify-start px-3.5 py-4 sm:p-6 font-sans antialiased overflow-x-hidden">
      <div className="w-full max-w-lg mx-auto space-y-3.5 sm:space-y-4 py-1 sm:py-4">
        {/* Business Header: Logo from Gallery, Name, Location */}
        <header className="relative overflow-hidden bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-xs flex items-center gap-3.5 sm:gap-4">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-600" />
          {businessInfo.logoUrl && !logoLoadError ? (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border border-slate-200 shadow-2xs shrink-0 flex items-center justify-center overflow-hidden p-1">
              <img
                src={businessInfo.logoUrl}
                alt={businessInfo.businessName}
                width={64}
                height={64}
                referrerPolicy="no-referrer"
                onError={() => setLogoLoadError(true)}
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
          ) : (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-700 flex items-center justify-center font-extrabold text-xl border border-blue-100 shrink-0">
              {businessInfo.businessName ? businessInfo.businessName.charAt(0).toUpperCase() : <Building2 className="w-6 h-6" />}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-full">
              Customer Feedback
            </span>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-snug break-words">
              {businessInfo.businessName}
            </h1>
            {businessInfo.location && (
              <p className="text-xs text-slate-500 flex items-center gap-1 leading-tight">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{businessInfo.location}</span>
              </p>
            )}
          </div>
        </header>

        {/* MAIN CARD */}
        <main className="bg-white rounded-2xl p-4 sm:p-7 border border-slate-200/90 shadow-sm space-y-5 sm:space-y-6">
          {!hasGenerated ? (
            <div className="space-y-5">
              {/* Question Heading */}
              <div className="space-y-1">
                <h2 className="text-base sm:text-xl font-bold text-slate-900 leading-snug">
                  How was your experience?
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  Tap the topics that matched your visit.
                </p>
              </div>

              {/* Experience Touchpoints Grid (Mobile-first 44px+ touch targets) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {experienceCards.map((card) => {
                  const isSelected = selectedCardIds.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleToggleCard(card.id)}
                      className={`min-h-[46px] p-3.5 rounded-xl text-left border transition-all cursor-pointer flex items-center justify-between select-none active:scale-[0.99] ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/70 shadow-2xs ring-1 ring-blue-600/20'
                          : 'border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50/60'
                      }`}
                    >
                      <span
                        className={`text-sm leading-snug break-words ${
                          isSelected ? 'text-blue-900 font-semibold' : 'text-slate-800 font-medium'
                        }`}
                      >
                        {card.title}
                      </span>
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ml-2.5 transition-colors ${
                          isSelected ? 'bg-blue-600 text-white' : 'border border-slate-300 bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Topics Pill Summary */}
              {selectedCards.length > 0 && (
                <div className="pt-1">
                  <div className="text-xs font-semibold text-slate-500 mb-1.5">
                    Selected Topics:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedCards.map((c) => (
                      <span
                        key={c.id}
                        className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium"
                      >
                        {c.title}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Customer Experience Input (Mandatory for AI drafting; never invented from chips) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Your Rating <span className="text-slate-600 font-normal">(optional — choose freely)</span>
                  </label>
                  <div className="grid grid-cols-5 sm:flex sm:items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setCustomerRating(customerRating === star ? null : star)}
                        className={`min-h-[40px] px-2 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer text-center ${
                          customerRating !== null && star <= customerRating
                            ? 'bg-amber-50 border-amber-400 text-amber-800 shadow-2xs'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {star} ★
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="customerExperienceInput"
                    className="block text-xs font-bold text-slate-800 mb-1"
                  >
                    Tell us about your visit{' '}
                    <span className="text-slate-600 font-normal">(optional if topics selected)</span>
                  </label>
                  <textarea
                    id="customerExperienceInput"
                    rows={4}
                    value={customerText}
                    onChange={(e) => setCustomerText(e.target.value)}
                    placeholder="What did you order or use? Share what went well or what could improve in your own words."
                    className="w-full p-3.5 sm:p-4 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all resize-none leading-relaxed"
                  />
                  <p className="text-[11px] text-slate-600 mt-1">
                    AI drafts solely from your real words and never adds unverified facts.
                  </p>
                </div>

                {/* Language Selector: English, मराठी, हिंदी (Section 30) */}
                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Review Language
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'English', label: 'English' },
                      { id: 'Marathi', label: 'मराठी' },
                      { id: 'Hindi', label: 'हिंदी' }
                    ].map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setSelectedLanguage(lang.id)}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border transition-all cursor-pointer text-center ${
                          selectedLanguage.toLowerCase() === lang.id.toLowerCase()
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Review Length Selector (Module 3) */}
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      Review Length
                    </label>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {reviewLength === 'short' && '1 sentence (8–20 words)'}
                      {reviewLength === 'medium' && '2–3 sentences (25–50 words)'}
                      {reviewLength === 'long' && '4–5 sentences (50–90 words)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'short' as const, label: 'Short', desc: '1 sentence' },
                      { id: 'medium' as const, label: 'Medium', desc: '2–3 sentences' },
                      { id: 'long' as const, label: 'Long', desc: '4–5 sentences' }
                    ].map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        id={`lengthBtn_${l.id}`}
                        onClick={() => setReviewLength(l.id)}
                        className={`py-2 px-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                          reviewLength === l.id
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        <span className="text-xs font-bold leading-tight">{l.label}</span>
                        <span className={`text-[10px] mt-0.5 ${reviewLength === l.id ? 'text-white/95' : 'text-slate-600'}`}>
                          {l.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Error Alert + Fail-Closed Google Redirect */}
                {generationError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>{generationError}</span>
                    </div>
                    {customerText.trim() && (
                      <div className="p-2.5 rounded-lg bg-white border border-rose-200 text-slate-800 text-xs">
                        <div className="text-[10px] font-semibold uppercase text-slate-500 mb-1">Your own words</div>
                        <p className="leading-relaxed">{customerText.trim()}</p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenGoogle}
                      className="w-full py-2.5 px-4 rounded-lg font-semibold text-xs bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Open Google Review Directly</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {customerText.trim().length < 3 && selectedCardIds.length === 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Select at least 1 topic box above or write a short line in <strong>Tell us about your visit</strong> to unlock <strong>Generate Review</strong>.
                    </span>
                  </div>
                )}

                {/* Generate Review Button */}
                <button
                  type="button"
                  id="generateReviewDraftButton"
                  onClick={() => handleGenerateDraft(false)}
                  disabled={!canGenerate}
                  className={`w-full py-3.5 px-5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer mt-2 ${
                    canGenerate
                      ? 'bg-blue-600 hover:bg-blue-700 text-white hover:shadow active:scale-[0.99]'
                      : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {generating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Creating your review...</span>
                    </>
                  ) : (
                    <>
                      <PenLine className="w-4 h-4" />
                      <span>Generate Review</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenGoogle}
                  className="w-full py-2.5 px-4 rounded-xl font-medium text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>Skip AI &amp; Open Google Review Directly</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* Review Output (Section 30 & 31: Large, readable review card) */
            <div ref={reviewResultRef} className="space-y-5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div>
                  <h2 className="text-xl font-black text-slate-900 tracking-tight">
                    Your Review
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Crafted from your experience. You can edit before copying.
                  </p>
                </div>
                <div className="flex items-center flex-wrap gap-1.5 justify-end">
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                    Draft #{generationNumber}
                  </span>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 capitalize">
                    {reviewLength} ({reviewLength === 'short' ? '8–20 words' : reviewLength === 'medium' ? '25–50 words' : '50–90 words'})
                  </span>
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    {calculateWords(generatedDraft)} words
                  </span>
                </div>
              </div>

              {/* Adjust Review Length (Module 3) */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Change Review Length:</span>
                  <span className="text-[11px] text-slate-500">
                    {reviewLength === 'short' && '1 sentence (8–20 words)'}
                    {reviewLength === 'medium' && '2–3 sentences (25–50 words)'}
                    {reviewLength === 'long' && '4–5 sentences (50–90 words)'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(['short', 'medium', 'long'] as const).map(len => (
                    <button
                      key={len}
                      type="button"
                      id={`outputLengthBtn_${len}`}
                      onClick={() => setReviewLength(len)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                        reviewLength === len
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>

              {/* Large Readable Review Textarea (Section 31: editable, punctuation-free) */}
              <div className="space-y-2">
                <textarea
                  ref={textAreaRef}
                  rows={6}
                  value={generatedDraft}
                  onChange={(e) => {
                    setGeneratedDraft(e.target.value);
                    setWordCount(calculateWords(e.target.value));
                  }}
                  placeholder="Your review text..."
                  className="w-full p-4 sm:p-5 rounded-2xl border-2 border-slate-200 bg-white text-slate-900 text-sm sm:text-base leading-relaxed outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100/50 transition-all font-sans"
                />
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Share only your genuine experience and edit the suggestion to reflect what actually happened.
                </p>
              </div>

              {/* Copy Feedback Banner (Section 32) */}
              {copyFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2.5 animate-in fade-in duration-150 ${
                    copied
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}
                >
                  {copied ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  <span>{copyFeedback}</span>
                </div>
              )}

              {/* Regeneration Error Banner */}
              {generationError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{generationError}</span>
                </div>
              )}

              {/* Action Buttons: Copy Review, Regenerate, Open Google Review (Section 30, 32, 33) */}
              <div className="space-y-3 pt-1">
                {/* 1. Copy Review */}
                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full py-3.5 px-5 rounded-xl font-bold text-sm bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copied ? 'Review Copied' : 'Copy Review'}</span>
                </button>

                {/* 2. Regenerate & Edit Buttons */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleGenerateDraft(true)}
                    disabled={isRegenerating || generating}
                    className="py-3 px-4 rounded-xl font-semibold text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin text-blue-600' : ''}`}
                    />
                    <span>{isRegenerating ? 'Creating another version...' : 'Regenerate'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => textAreaRef.current?.focus()}
                    className="py-3 px-4 rounded-xl font-semibold text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                    <span>Edit Review</span>
                  </button>
                </div>

                {/* 3. Open Google Review */}
                <button
                  type="button"
                  id="openGoogleReviewDestinationButton"
                  onClick={handleOpenGoogle}
                  className="w-full py-4 px-6 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] cursor-pointer"
                >
                  <span>Copy &amp; Open Google Review</span>
                  <ExternalLink className="w-4 h-4 opacity-80" />
                </button>
                <p className="text-[11px] text-center text-slate-600">
                  Your review is copied automatically — just paste it on Google.
                </p>

                {/* 4. Start Over */}
                <div className="pt-2 border-t border-slate-100 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowResetModal(true)}
                    className="text-xs text-slate-600 hover:text-slate-800 flex items-center gap-1.5 cursor-pointer py-1 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Start Over With Fresh Experience</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Minimal Customer Notice */}
        <footer className="text-center px-4 py-2 space-y-1">
          <p className="text-[11px] text-slate-500">
            Reviews are submitted by customers directly on Google. Qorbiq AI is a writing assistant.
          </p>
        </footer>
      </div>

      {/* Start Over Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-xl border border-slate-200">
            <h3 className="font-bold text-slate-900 text-base">Start Over?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will clear your written experience and current review draft.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetSession}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-xs"
              >
                Start Over
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
