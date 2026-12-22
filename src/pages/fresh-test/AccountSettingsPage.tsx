import React, { useState, useEffect } from 'react';
import {
  User,
  Mail,
  Shield,
  CheckCircle2,
  Lock,
  Sparkles,
  Zap,
  QrCode,
  CreditCard,
  Check,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth-context.tsx';
import { useBusiness } from '../../lib/business-context.tsx';
import { freshTestApi, SubscriptionData, PlanDefinition } from '../../lib/fresh-test-api.ts';

export const AccountSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeBusiness } = useBusiness();
  const [subData, setSubData] = useState<{ subscription: SubscriptionData; plan: PlanDefinition } | null>(null);
  const [allPlans, setAllPlans] = useState<PlanDefinition[]>([]);
  const [loadingSub, setLoadingSub] = useState(true);
  const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);
  const [upgradeSuccess, setUpgradeSuccess] = useState<string | null>(null);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const [exportingData, setExportingData] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [submittingDelete, setSubmittingDelete] = useState(false);
  const [deleteRequestResult, setDeleteRequestResult] = useState<string | null>(null);

  useEffect(() => {
    loadSubscriptionAndPlans();
  }, []);

  const loadSubscriptionAndPlans = async () => {
    try {
      setLoadingSub(true);
      const [sub, plansRes] = await Promise.all([
        freshTestApi.getSubscription().catch(() => null),
        freshTestApi.getOfficialPlans().catch(() => null)
      ]);
      if (sub) setSubData(sub);
      if (plansRes && Array.isArray(plansRes.plans)) {
        setAllPlans(
          plansRes.plans.map((p) => ({
            id: p.id,
            name: p.name,
            tagline: p.tagline || '',
            description: p.description || '',
            currency: p.currency || 'INR',
            priceMonthly: p.price ?? 0,
            maxQrCodes: (p as any).maxQrCodes ?? 5,
            maxAiMonthly: (p as any).maxAiMonthly ?? 1000,
            maxBusinesses: (p as any).maxBusinesses ?? 1,
            features: Array.isArray(p.features) ? p.features : [],
            badge: p.durationDays === 365 ? 'Save ₹601' : undefined
          }))
        );
      }
    } catch (e: unknown) {
      console.warn('Subscription fetch:', e instanceof Error ? e.message : 'unknown');
    } finally {
      setLoadingSub(false);
    }
  };

  const handleUpgrade = (planId: string) => {
    setUpgradeError(null);
    setUpgradeSuccess(null);
    setUpgradingPlan(planId);
    const shopParam = activeBusiness?.id ? `shopId=${encodeURIComponent(activeBusiness.id)}&` : '';
    navigate(`/app/pricing?${shopParam}planId=${encodeURIComponent(planId)}`);
  };

  const handleExportData = async () => {
    try {
      setExportingData(true);
      setUpgradeError(null);
      const data = await freshTestApi.exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qorbiq-owner-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setUpgradeSuccess('Owner data exported successfully.');
    } catch (err: unknown) {
      setUpgradeError(err instanceof Error ? err.message : 'Unable to export data.');
    } finally {
      setExportingData(false);
    }
  };

  const handleSubmitDeleteRequest = async () => {
    try {
      setSubmittingDelete(true);
      setUpgradeError(null);
      const res = await freshTestApi.requestAccountDeletion(deleteReason || 'Owner requested deletion');
      setDeleteRequestResult(res?.message || 'Account deletion request submitted.');
      setShowDeleteConfirm(false);
      setDeleteReason('');
    } catch (err: unknown) {
      setUpgradeError(err instanceof Error ? err.message : 'Unable to submit deletion request.');
    } finally {
      setSubmittingDelete(false);
    }
  };

  const currentPlan = subData?.plan;
  const currentSub = subData?.subscription;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-1">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Account & Subscription</h1>
        <p className="text-xs text-slate-500">
          Manage your ReviewFlow profile, tier allowances, and subscription plan.
        </p>
      </div>

      {upgradeSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{upgradeSuccess}</span>
        </div>
      )}

      {upgradeError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span className="font-semibold">{upgradeError}</span>
        </div>
      )}

      {/* Grid: Profile & Current Subscription */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <User className="w-4 h-4 text-blue-600" />
            <span>Profile Details</span>
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Display Name</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  readOnly
                  value={user?.displayName || 'Business Owner'}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  readOnly
                  value={user?.email || ''}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">System Role</label>
              <div className="relative">
                <Shield className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  readOnly
                  value={user?.role || 'BUSINESS_OWNER'}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Current Subscription Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
          <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <CreditCard className="w-4 h-4 text-emerald-600" />
            <span>Active Plan & Limits</span>
          </h2>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-lg font-bold text-slate-900">
                  {currentPlan?.name || (currentSub ? 'Active Plan' : 'No Active Plan')}
                </span>
                {currentSub?.status && (
                  <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold uppercase">
                    {currentSub.status}
                  </span>
                )}
              </div>
              <span className="text-sm font-bold text-slate-700">
                {currentPlan?.priceMonthly ? `₹${currentPlan.priceMonthly}` : '—'}
              </span>
            </div>

            {/* Quota Progress */}
            <div className="space-y-2 pt-2 border-t border-slate-200 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5 text-blue-600" />
                  QR Code Scope:
                </span>
                <span className="font-bold text-slate-900">
                  {currentSub ? 'Permanent Dynamic QR Active' : 'Pending Plan Activation'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  AI Drafts Generated:
                </span>
                <span className="font-bold text-slate-900">
                  {currentSub?.aiGenerationsUsedThisMonth ?? 0}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-800 leading-tight">
            <strong>Verified Billing Protection:</strong> All plan entitlements and GST invoices are verified strictly on the server.
          </div>
        </div>
      </div>

      {/* Data Export & Deletion Request (DPDP / Spec §9) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-slate-600" />
              <span>Data Export &amp; Account Privacy Controls</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Download your business profile, subscription records, and invoices as JSON, or submit an account deletion request.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportData}
              disabled={exportingData}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {exportingData ? 'Exporting...' : 'Download Data Export (JSON)'}
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteConfirm((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
            >
              Request Deletion
            </button>
          </div>
        </div>

        {deleteRequestResult && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
            {deleteRequestResult}
          </div>
        )}

        {showDeleteConfirm && (
          <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3 text-xs">
            <p className="font-semibold text-rose-900">
              Submit account deletion request? Active shops will be scheduled for deactivation. Tax invoices remain archived per statutory requirements.
            </p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Optional reason for deletion request..."
              className="w-full px-3 py-2 rounded-lg border border-rose-200 bg-white text-slate-900"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSubmitDeleteRequest}
                disabled={submittingDelete}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingDelete ? 'Submitting...' : 'Confirm Deletion Request'}
              </button>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Subscription Plans Selection */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Available Subscription Tiers</h2>
          <p className="text-xs text-slate-500">
            Scale your review collection across multiple physical counters, tables, or store branches in India.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allPlans.map(plan => {
            const isCurrent = currentSub?.planId === plan.id;
            return (
              <div
                key={plan.id}
                className={`p-5 rounded-2xl border flex flex-col justify-between transition-all ${
                  isCurrent
                    ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 text-sm">{plan.name}</span>
                    {plan.badge && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-black text-slate-900">
                      {plan.priceMonthly === 0 ? 'Free' : `₹${plan.priceMonthly}`}
                    </span>
                    {plan.priceMonthly > 0 && <span className="text-xs text-slate-400">/ month</span>}
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">{plan.description}</p>

                  <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{plan.maxQrCodes ?? 1} Active QR Stand{(plan.maxQrCodes ?? 1) > 1 ? 's' : ''}</span>
                    </div>
                    <div className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{(plan.maxAiMonthly ?? 1000).toLocaleString()} AI Drafts / mo</span>
                    </div>
                    {(Array.isArray(plan.features) ? plan.features : []).map((feat, idx) => (
                      <div key={idx} className="text-slate-600 text-[11px] flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-slate-400" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4">
                  {isCurrent ? (
                    <button
                      type="button"
                      disabled
                      className="w-full py-2 bg-slate-100 text-slate-500 text-xs font-semibold rounded-xl"
                    >
                      Current Plan
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleUpgrade(plan.id)}
                      disabled={upgradingPlan === plan.id}
                      className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
                    >
                      {upgradingPlan === plan.id ? 'Opening Checkout...' : 'Proceed to Cashfree Checkout'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
