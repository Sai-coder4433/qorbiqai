import React, { useState } from 'react';
import {
  UserPlus,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Store,
  CreditCard,
  Search
} from 'lucide-react';
import { getAuthHeaders } from '../../lib/fresh-test-api.ts';

interface ManualCustomerModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export const ManualCustomerModal: React.FC<ManualCustomerModalProps> = ({
  open,
  onClose,
  onCreated
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [submitting, setSubmitting] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    shopId: string;
    uniqueCode: string;
    dynamicUrl: string;
    invoiceNumber: string;
    inviteEmailSent: boolean;
  } | null>(null);

  // Step 1: Owner
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');

  // Step 2: Shop
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState('restaurant');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [languages, setLanguages] = useState<string[]>(['English', 'Marathi', 'Hindi']);
  const [topicsText, setTopicsText] = useState('Service, Quality, Cleanliness');

  // Step 3: Plan & Manual Payment (Free-hand Super Admin price & validity control)
  const [durationPreset, setDurationPreset] = useState<'30' | '180' | '365' | 'custom'>('180');
  const [durationDays, setDurationDays] = useState<number>(180);
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other'>('upi');
  const [amount, setAmount] = useState(1699);
  const [gstApplicable, setGstApplicable] = useState(false);
  const [gstRatePct, setGstRatePct] = useState(18);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceNumber, setReferenceNumber] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [reason, setReason] = useState('');
  const [salesEmployeeName, setSalesEmployeeName] = useState('');
  const [secondAdminApprovedBy, setSecondAdminApprovedBy] = useState('');

  if (!open) return null;

  const gstAmount = gstApplicable
    ? Number(((amount * gstRatePct) / (100 + gstRatePct)).toFixed(2))
    : 0;
  const baseAmount = Number((amount - gstAmount).toFixed(2));

  const handleLookupOwner = async () => {
    const clean = ownerEmail.trim().toLowerCase();
    if (!clean.includes('@')) return;
    try {
      setLookingUp(true);
      setLookupResult(null);
      const res = await fetch(`/api/admin/manual-customers/lookup?email=${encodeURIComponent(clean)}`, {
        headers: await getAuthHeaders()
      });
      const json = (await res.json()) as {
        found?: boolean;
        owner?: { fullName?: string; mobile?: string };
      };
      if (res.ok && json.found && json.owner) {
        if (json.owner.fullName && !ownerName) setOwnerName(json.owner.fullName);
        if (json.owner.mobile && !ownerPhone) setOwnerPhone(json.owner.mobile);
        setLookupResult('Existing owner found — shop & payment will link to this verified owner.');
      } else {
        setLookupResult('New owner — Firebase password-setup invite link will be sent automatically.');
      }
    } catch {
      setLookupResult('Unable to pre-check owner; server will resolve on submit.');
    } finally {
      setLookingUp(false);
    }
  };

  const toggleLanguage = (lang: string) => {
    setLanguages((prev) =>
      prev.includes(lang)
        ? prev.length > 1
          ? prev.filter((l) => l !== lang)
          : prev
        : [...prev, lang]
    );
  };

  const handleSubmit = async () => {
    try {
      setSubmitting(true);
      setError(null);

      const res = await fetch('/api/admin/manual-customers/onboard', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          owner: {
            name: ownerName.trim(),
            email: ownerEmail.trim().toLowerCase(),
            phone: ownerPhone.trim()
          },
          shop: {
            businessName: businessName.trim(),
            category,
            address: address.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: pincode.trim(),
            googleReviewUrl: googleReviewUrl.trim(),
            supportedLanguages: languages,
            topics: topicsText
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
          },
          payment: {
            durationDays: Math.max(1, Math.min(1825, Math.trunc(Number(durationDays) || 180))),
            mode,
            amount: Math.max(0, Number(amount) || 0),
            gstApplicable,
            gstRatePct: Number(gstRatePct),
            paymentDate,
            startDate,
            referenceNumber: referenceNumber.trim() || (Number(amount) === 0 ? `FREE-${Date.now()}` : ''),
            proofUrl: proofUrl.trim() || undefined,
            reason: reason.trim(),
            salesEmployeeName: salesEmployeeName.trim() || undefined,
            secondAdminApprovedBy: secondAdminApprovedBy.trim() || undefined
          }
        })
      });

      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      if (!res.ok) {
        throw new Error(String(data.message || data.error || `Request failed (${res.status})`));
      }

      setCreatedResult({
        shopId: String(data.shopId || ''),
        uniqueCode: String(data.uniqueCode || ''),
        dynamicUrl: String(data.dynamicUrl || ''),
        invoiceNumber: String(data.invoiceNumber || ''),
        inviteEmailSent: Boolean(data.inviteEmailSent)
      });
      onCreated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Manual onboarding failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 my-8">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900">Manual Customer &amp; Shop Onboarding</h2>
              <p className="text-[11px] text-slate-500">
                Atomic invoice, permanent QR &amp; owner invite link (zero passwords created or shared).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdResult ? (
          <div className="space-y-4 py-4">
            <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-black text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Customer Onboarded &amp; Shop Activated</span>
              </div>
              <div className="text-xs text-emerald-800 space-y-1 font-mono pt-2">
                <div>Shop ID: {createdResult.shopId}</div>
                <div>Permanent QR Code: {createdResult.uniqueCode}</div>
                <div>Customer Link: {createdResult.dynamicUrl}</div>
                <div>GST Invoice: {createdResult.invoiceNumber}</div>
                <div>
                  Invite Link Email:{' '}
                  {createdResult.inviteEmailSent ? 'Sent to owner email' : 'Existing owner / check Firebase Auth'}
                </div>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Step Progress */}
            <div className="grid grid-cols-4 gap-2 text-[11px] font-bold">
              {[
                { id: 1 as const, label: '1. Owner' },
                { id: 2 as const, label: '2. Shop & QR' },
                { id: 3 as const, label: '3. Plan & Pay' },
                { id: 4 as const, label: '4. Confirm' }
              ].map((s) => (
                <div
                  key={s.id}
                  className={`py-2 px-3 rounded-xl text-center border ${
                    step === s.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : step > s.id
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  {s.label}
                </div>
              ))}
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Owner Email *</label>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="owner@shop.com"
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                        required
                      />
                      <button
                        type="button"
                        onClick={handleLookupOwner}
                        disabled={lookingUp}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{lookingUp ? 'Checking...' : 'Lookup'}</span>
                      </button>
                    </div>
                    {lookupResult && (
                      <p className="text-[11px] text-blue-700 mt-1">{lookupResult}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Owner Full Name *</label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Number *</label>
                    <input
                      type="tel"
                      value={ownerPhone}
                      onChange={(e) => setOwnerPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                      required
                    />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-[11px] text-blue-800 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>No password is set by admins. Owner receives an official Firebase invite link to set their own password.</span>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Shop / Business Name *</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Spiral Katta Cafe"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="restaurant">Restaurant &amp; Cafe</option>
                      <option value="retail_store">Retail Store</option>
                      <option value="clinic_healthcare">Clinic &amp; Healthcare</option>
                      <option value="salon_spa">Salon &amp; Spa</option>
                      <option value="other">Other Local Business</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Validated Google Review URL *
                    </label>
                    <input
                      type="url"
                      value={googleReviewUrl}
                      onChange={(e) => setGoogleReviewUrl(e.target.value)}
                      placeholder="https://g.page/r/.../review"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Address *</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Shop address"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Pincode</label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Languages</label>
                  <div className="flex gap-2">
                    {['English', 'Marathi', 'Hindi'].map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleLanguage(lang)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          languages.includes(lang)
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Topics (comma separated)</label>
                  <input
                    type="text"
                    value={topicsText}
                    onChange={(e) => setTopicsText(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Plan Duration (Free-Hand Days) *</label>
                    <select
                      value={durationPreset}
                      onChange={(e) => {
                        const v = e.target.value as '30' | '180' | '365' | 'custom';
                        setDurationPreset(v);
                        if (v === '30') {
                          setDurationDays(30);
                          setAmount(299);
                        } else if (v === '180') {
                          setDurationDays(180);
                          setAmount(1699);
                        } else if (v === '365') {
                          setDurationDays(365);
                          setAmount(2999);
                        }
                      }}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                    >
                      <option value="30">30 Days (1 Month — Suggested ₹299)</option>
                      <option value="180">180 Days (6 Months — Suggested ₹1,699)</option>
                      <option value="365">365 Days (12 Months — Suggested ₹2,999)</option>
                      <option value="custom">Custom Days (Enter any days)</option>
                    </select>
                    {durationPreset === 'custom' && (
                      <input
                        type="number"
                        min={1}
                        max={1825}
                        value={durationDays}
                        onChange={(e) => setDurationDays(Number(e.target.value))}
                        placeholder="Enter days (1 - 1825)"
                        className="mt-2 w-full px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50/40 text-xs font-bold"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode *</label>
                    <select
                      value={mode}
                      onChange={(e) =>
                        setMode(e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'cheque' | 'other')
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer (IMPS/NEFT/RTGS)</option>
                      <option value="cheque">Cheque</option>
                      <option value="other">Other / Complimentary</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Custom Price (₹ INR — Free Hand) *</label>
                    <input
                      type="number"
                      min="0"
                      value={amount}
                      onChange={(e) => setAmount(Number(e.target.value))}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {[0, 299, 999, 1699, 2999].map((presetAmt) => (
                        <button
                          key={presetAmt}
                          type="button"
                          onClick={() => setAmount(presetAmt)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                            amount === presetAmt
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {presetAmt === 0 ? 'Free (₹0)' : `₹${presetAmt.toLocaleString('en-IN')}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Reference / UTR / Receipt # *
                    </label>
                    <input
                      type="text"
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                      placeholder="Unique reference (duplicate check enforced)"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Payment Date *</label>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Validity Start Date *</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Proof URL (optional)</label>
                    <input
                      type="url"
                      value={proofUrl}
                      onChange={(e) => setProofUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Sales Employee (optional)</label>
                    <input
                      type="text"
                      value={salesEmployeeName}
                      onChange={(e) => setSalesEmployeeName(e.target.value)}
                      placeholder="Attribution name"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gstApplicable}
                      onChange={(e) => setGstApplicable(e.target.checked)}
                    />
                    <span>Include 18% GST Breakdown (Base ₹{baseAmount} + GST ₹{gstAmount})</span>
                  </label>
                </div>
                {amount > 10000 && (
                  <div>
                    <label className="block text-xs font-bold text-amber-800 mb-1">
                      Second Admin Approver Email (required above ₹10,000) *
                    </label>
                    <input
                      type="email"
                      value={secondAdminApprovedBy}
                      onChange={(e) => setSecondAdminApprovedBy(e.target.value)}
                      placeholder="second-admin@qorbiqai.com"
                      className="w-full px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Audit Reason *</label>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Offline UPI payment verified on bank statement"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3 text-xs">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-blue-600" />
                    <span>Summary — Single Atomic Server Transaction</span>
                  </div>
                  <div>Owner: <strong>{ownerName}</strong> ({ownerEmail}, {ownerPhone})</div>
                  <div>Shop: <strong>{businessName}</strong> ({category}) — {address}</div>
                  <div>Google Link: <span className="font-mono">{googleReviewUrl}</span></div>
                  <div>
                    Payment: <strong>₹{amount} INR</strong> ({mode.toUpperCase()}, {durationDays} Days, Ref:{' '}
                    <span className="font-mono">{referenceNumber}</span>)
                  </div>
                  <div>
                    GST Breakdown: Base ₹{baseAmount} + Tax ₹{gstAmount} = Total ₹{amount}
                  </div>
                  <div>Audit Reason: {reason}</div>
                </div>
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  Once confirmed, this manual payment and sequential GST invoice are immutable (cannot be edited or deleted — corrections only via reversal with credit note).
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => (step === 1 ? onClose() : setStep((step - 1) as 1 | 2 | 3 | 4))}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{step === 1 ? 'Cancel' : 'Back'}</span>
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep((step + 1) as 1 | 2 | 3 | 4)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Committing...' : 'Confirm & Activate Shop'}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
