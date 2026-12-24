import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Truck,
  X
} from 'lucide-react';
import { PanelErrorState } from '../../components/common/PanelState.tsx';
import { freshTestApi } from '../../lib/fresh-test-api.ts';

export const SuperAdminSubscriptionsPage: React.FC = () => {
  const [tab, setTab] = useState<'overview' | 'hardware' | 'settings'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Subscriptions list & overview
  const [overview, setOverview] = useState<Record<string, number>>({});
  const [subs, setSubs] = useState<Array<Record<string, unknown>>>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reconciling, setReconciling] = useState(false);

  // Detail & Audited Action Modal
  const [detail, setDetail] = useState<Record<string, any> | null>(null);
  const [actionType, setActionType] = useState<string>('');
  const [actionReason, setActionReason] = useState('');
  const [actionExtra, setActionExtra] = useState('');
  const [runningAction, setRunningAction] = useState(false);

  // Hardware orders
  const [hwOrders, setHwOrders] = useState<Array<Record<string, unknown>>>([]);
  const [editingHw, setEditingHw] = useState<Record<string, unknown> | null>(null);
  const [hwStatus, setHwStatus] = useState('PROCESSING');
  const [hwCourier, setHwCourier] = useState('');
  const [hwTracking, setHwTracking] = useState('');

  // Billing settings (never contains secrets)
  const [billingSettings, setBillingSettings] = useState<Record<string, any> | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    loadAll();
  }, [statusFilter, sourceFilter, page]);

  const loadAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const [subRes, hwRes, setRes] = await Promise.all([
        freshTestApi.adminGetSubscriptions({ q, status: statusFilter, source: sourceFilter, page }),
        freshTestApi.adminGetHardwareOrders().catch(() => ({ orders: [] })),
        freshTestApi.adminGetBillingSettings().catch(() => ({ settings: null }))
      ]);
      setOverview(subRes.overview || {});
      setSubs(subRes.subscriptions || []);
      setTotalPages(subRes.pagination?.totalPages || 1);
      setHwOrders(hwRes.orders || []);
      if (setRes.settings) setBillingSettings(setRes.settings);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load subscriptions dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (subId: string) => {
    try {
      setError(null);
      const res = await freshTestApi.adminGetSubscriptionDetail(subId);
      setDetail(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open subscription detail.');
    }
  };

  const handleRunAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail?.subscription?.id || !actionType || !actionReason.trim()) return;
    try {
      setRunningAction(true);
      setError(null);
      const subId = String(detail.subscription.id);
      const payload: Record<string, unknown> = { action: actionType, reason: actionReason.trim() };
      if (actionType === 'extend_validity') payload.extendDays = Number(actionExtra || 30);
      if (actionType === 'request_plan_change') payload.targetPlanId = actionExtra.trim();
      if (actionType === 'retry_payment') payload.paymentId = actionExtra.trim();
      if (actionType === 'add_note') payload.note = actionExtra || actionReason;

      const res = await freshTestApi.adminRunSubscriptionAction(subId, payload);
      setNotice(String(res.message || 'Action confirmed & logged to admin audit trail.'));
      setActionType('');
      setActionReason('');
      setActionExtra('');
      await Promise.all([openDetail(subId), loadAll()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin action failed.');
    } finally {
      setRunningAction(false);
    }
  };

  const handleReconcile = async () => {
    try {
      setReconciling(true);
      const res = await freshTestApi.adminReconcileSubscriptions();
      setNotice(`Reconciled ${res.checked} subscriptions (${res.updated} synced, ${res.failed} errors).`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Reconciliation failed.');
    } finally {
      setReconciling(false);
    }
  };

  const handleUpdateHw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHw) return;
    try {
      await freshTestApi.adminUpdateHardwareOrder(String(editingHw.id), {
        status: hwStatus,
        courierName: hwCourier,
        trackingId: hwTracking
      });
      setEditingHw(null);
      setNotice('Hardware fulfillment updated.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update hardware order.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!billingSettings) return;
    try {
      setSavingSettings(true);
      const res = await freshTestApi.adminSaveBillingSettings({
        environment: billingSettings.environment,
        gracePeriodDays: Number(billingSettings.gracePeriodDays),
        maxAutoRetries: Number(billingSettings.maxAutoRetries),
        retryIntervalHours: Number(billingSettings.retryIntervalHours),
        sellerLegalName: billingSettings.sellerLegalName,
        sellerGstin: billingSettings.sellerGstin,
        sellerState: billingSettings.sellerState,
        sellerAddress: billingSettings.sellerAddress,
        sacCode: billingSettings.sacCode,
        supportEmail: billingSettings.supportEmail,
        termsVersion: billingSettings.termsVersion
      });
      setBillingSettings(res.settings);
      setNotice('Billing settings saved safely (no secrets persisted).');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save billing settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading && subs.length === 0) {
    return (
      <div className="py-20 text-center space-y-2">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading Super Admin subscription metrics...</p>
      </div>
    );
  }

  if (error && subs.length === 0) {
    return <PanelErrorState message={error} onRetry={loadAll} />;
  }

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-blue-600" />
            <span>Recurring Subscriptions &amp; AutoPay</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Live MRR/ARR, Cashfree AutoPay vs Manual telemetry, hardware stands, and dunning reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={reconciling}
            onClick={handleReconcile}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
            <span>{reconciling ? 'Reconciling...' : 'Reconcile Cashfree'}</span>
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            tab === 'overview' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          Subscriptions &amp; Metrics
        </button>
        <button
          type="button"
          onClick={() => setTab('hardware')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
            tab === 'hardware' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Hardware Orders ({hwOrders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 ${
            tab === 'settings' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Billing &amp; GST Settings</span>
        </button>
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Computed Live Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {[
              { label: 'Active Subs', val: overview.activeCount ?? 0 },
              { label: 'Pending Mandate', val: overview.pendingMandatesCount ?? 0 },
              { label: 'Failed / Past Due', val: overview.failedCount ?? 0 },
              { label: 'Cancelled / Expired', val: (overview.cancelledCount ?? 0) + (overview.expiredCount ?? 0) },
              { label: 'MRR (Verified)', val: `₹${Number(overview.mrr || 0).toLocaleString('en-IN')}` },
              { label: 'Run-Rate ARR', val: `₹${Number(overview.arr || 0).toLocaleString('en-IN')}` }
            ].map((m) => (
              <div key={m.label} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">{m.label}</span>
                <strong className="text-xl font-black text-slate-900 mt-1 block">{m.val}</strong>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">Cashfree AutoPay Revenue</span>
              <strong className="text-base font-black text-emerald-700">
                ₹{Number(overview.cashfreeRevenue || 0).toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">Manual Onboarding Revenue (Separated)</span>
              <strong className="text-base font-black text-blue-700">
                ₹{Number(overview.manualRevenue || 0).toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">Upcoming Renewals (14d)</span>
              <strong className="text-base font-black text-slate-900">{overview.upcomingRenewals ?? 0}</strong>
            </div>
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <span className="text-slate-500 block">Payment Failure Rate</span>
              <strong className="text-base font-black text-rose-700">{overview.failureRatePct ?? 0}%</strong>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-slate-200 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                placeholder="Search name, email, mobile, subscription ID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setPage(1);
                setStatusFilter(e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="AUTHORIZATION_PENDING">AUTHORIZATION_PENDING</option>
              <option value="PAYMENT_FAILED">PAYMENT_FAILED</option>
              <option value="PAST_DUE">PAST_DUE</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setPage(1);
                setSourceFilter(e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
            >
              <option value="">All Sources</option>
              <option value="cashfree_autopay">Cashfree AutoPay</option>
              <option value="manual">Manual Onboarding</option>
              <option value="legacy_one_time">Legacy One-Time</option>
            </select>
            <button
              type="button"
              onClick={loadAll}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
            >
              Search
            </button>
          </div>

          {/* Subscriptions Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Customer / Shop</th>
                  <th className="py-3 px-4">Plan &amp; Source</th>
                  <th className="py-3 px-4">Sub / Mandate</th>
                  <th className="py-3 px-4">Access / Paid Through</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      No subscriptions matching current filters.
                    </td>
                  </tr>
                ) : (
                  subs.map((s) => (
                    <tr key={String(s.id)} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <strong className="text-slate-900 block">{String(s.businessName || s.ownerName || 'Workspace')}</strong>
                        <span className="text-[11px] text-slate-500 font-mono">{String(s.ownerEmail || s.id)}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900 block">{String(s.planName || 'Plan')}</span>
                        <span className="text-[10px] text-slate-500 uppercase">{String(s.paymentSource)}</span>
                      </td>
                      <td className="py-3 px-4 space-y-1">
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {String(s.subscriptionStatus)}
                        </span>
                        <span className="block text-[10px] text-slate-500">Mandate: {String(s.mandateStatus)}</span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{String(s.accessStatus)}</span>
                        <span className="text-[11px] text-slate-500">
                          {s.paidThroughDate ? new Date(String(s.paidThroughDate)).toLocaleDateString('en-IN') : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(String(s.id))}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hardware Fulfillment Tab */}
      {tab === 'hardware' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Order / Shop</th>
                <th className="py-3 px-4">Shipping Address</th>
                <th className="py-3 px-4">Status &amp; Tracking</th>
                <th className="py-3 px-4 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hwOrders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No hardware stand orders queued yet.
                  </td>
                </tr>
              ) : (
                hwOrders.map((h) => {
                  const addr = (h.shippingAddress || {}) as Record<string, string>;
                  return (
                    <tr key={String(h.id)}>
                      <td className="py-3 px-4">
                        <strong className="font-mono text-slate-900 block">{String(h.id)}</strong>
                        <span className="text-slate-600">{String(h.businessName || h.businessId)}</span>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600">
                        {addr.addressLine1 ? `${addr.recipientName}, ${addr.addressLine1}, ${addr.city} - ${addr.pincode}` : 'Awaiting address'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]">
                          {String(h.status || 'PENDING')}
                        </span>
                        {Boolean(h.trackingId) && <span className="block font-mono text-[10px] mt-1">{String(h.courierName || '')}: {String(h.trackingId || '')}</span>}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHw(h);
                            setHwStatus(String(h.status || 'PROCESSING'));
                            setHwCourier(String(h.courierName || ''));
                            setHwTracking(String(h.trackingId || ''));
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Dispatch / Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Billing & GST Settings Tab */}
      {tab === 'settings' && billingSettings && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 text-xs">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>Cashfree Secret Keys live strictly in Cloudflare server secrets — never stored in Firestore or displayed here.</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Active Cashfree Env</label>
              <select
                value={billingSettings.environment || 'production'}
                onChange={(e) => setBillingSettings({ ...billingSettings, environment: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="sandbox">sandbox</option>
                <option value="production">production</option>
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Dunning Grace Period (Days)</label>
              <input
                type="number"
                value={billingSettings.gracePeriodDays ?? 7}
                onChange={(e) => setBillingSettings({ ...billingSettings, gracePeriodDays: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Max Auto Retries</label>
              <input
                type="number"
                value={billingSettings.maxAutoRetries ?? 3}
                onChange={(e) => setBillingSettings({ ...billingSettings, maxAutoRetries: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Seller Legal Name</label>
              <input
                type="text"
                value={billingSettings.sellerLegalName || ''}
                onChange={(e) => setBillingSettings({ ...billingSettings, sellerLegalName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Seller GSTIN (15-char, if GST registered)</label>
              <input
                type="text"
                value={billingSettings.sellerGstin || ''}
                onChange={(e) => setBillingSettings({ ...billingSettings, sellerGstin: e.target.value })}
                placeholder="Optional if under composition/exemption"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">SAC Code</label>
              <input
                type="text"
                value={billingSettings.sacCode || '998314'}
                onChange={(e) => setBillingSettings({ ...billingSettings, sacCode: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-bold text-slate-700 block mb-1">Seller Registered Address</label>
              <input
                type="text"
                value={billingSettings.sellerAddress || ''}
                onChange={(e) => setBillingSettings({ ...billingSettings, sellerAddress: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Terms Version</label>
              <input
                type="text"
                value={billingSettings.termsVersion || ''}
                onChange={(e) => setBillingSettings({ ...billingSettings, termsVersion: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {savingSettings ? 'Saving Settings...' : 'Save Billing Settings'}
          </button>
        </form>
      )}

      {/* Detail & Audited Actions Modal */}
      {detail?.subscription && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">{String(detail.subscription.businessName || detail.subscription.id)}</h3>
                <span className="font-mono text-[11px] text-slate-500">
                  Sub: {String(detail.subscription.id)} · CF ID: {String(detail.subscription.cfSubscriptionId || '—')}
                </span>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
              <div><span className="text-slate-400 block">Status</span><strong>{String(detail.subscription.subscriptionStatus)}</strong></div>
              <div><span className="text-slate-400 block">Mandate</span><strong>{String(detail.subscription.mandateStatus)}</strong></div>
              <div><span className="text-slate-400 block">Access</span><strong>{String(detail.subscription.accessStatus)}</strong></div>
              <div><span className="text-slate-400 block">Paid Through</span><strong>{detail.subscription.paidThroughDate ? new Date(String(detail.subscription.paidThroughDate)).toLocaleDateString('en-IN') : '—'}</strong></div>
            </div>

            {(detail.subscription.cancellationReason || detail.subscription.cancellationDetails?.reason) && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1 text-xs">
                <strong className="block">Cancellation Details</strong>
                <div>
                  Reason: <span className="font-semibold">{String(detail.subscription.cancellationReason || detail.subscription.cancellationDetails?.reason)}</span>
                </div>
                {(detail.subscription.cancelledAt || detail.subscription.cancellationDetails?.cancelledAt) && (
                  <div>
                    Cancelled At: {new Date(String(detail.subscription.cancelledAt || detail.subscription.cancellationDetails?.cancelledAt)).toLocaleString('en-IN')}
                  </div>
                )}
                {(detail.subscription.effectiveCancellationDate || detail.subscription.cancellationDetails?.effectiveCancellationDate) && (
                  <div>
                    Effective End Date: {new Date(String(detail.subscription.effectiveCancellationDate || detail.subscription.cancellationDetails?.effectiveCancellationDate)).toLocaleDateString('en-IN')}
                  </div>
                )}
              </div>
            )}

            {/* Audited Action Launcher */}
            <form onSubmit={handleRunAction} className="p-4 rounded-2xl border border-slate-200 space-y-3 bg-slate-50/50">
              <strong className="text-slate-900 block">Audited Admin Action (Requires Reason)</strong>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={actionType} onChange={(e) => setActionType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold">
                  <option value="">Select Action...</option>
                  <option value="cancel">Cancel AutoPay (Confirmed w/ Cashfree)</option>
                  <option value="extend_validity">Extend Validity (Days)</option>
                  <option value="request_plan_change">Request Customer-Approved Plan Change</option>
                  <option value="retry_payment">Retry Eligible Failed Payment</option>
                  <option value="suspend">Suspend Access</option>
                  <option value="restore">Restore Access</option>
                  <option value="add_note">Add Internal Note</option>
                </select>
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Mandatory audit reason *"
                  className="px-3 py-2 rounded-xl border border-slate-200"
                />
                <input
                  type="text"
                  value={actionExtra}
                  onChange={(e) => setActionExtra(e.target.value)}
                  placeholder="Days / targetPlanId / paymentId / note"
                  className="px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              {actionType && (
                <button
                  type="submit"
                  disabled={runningAction || actionReason.trim().length < 3}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {runningAction ? 'Executing...' : `Confirm ${actionType}`}
                </button>
              )}
            </form>

            {/* Timeline of Events & Payments */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <strong className="text-slate-900 block">Webhook &amp; Payment Timeline ({(detail.events || []).length})</strong>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {(detail.events || []).map((ev: any) => (
                    <div key={String(ev.id)} className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                      <strong>{String(ev.eventType)}</strong> · {String(ev.rawStatus || '')}
                      <span className="block text-slate-400 font-mono">{String(ev.processedAt || '')}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <strong className="text-slate-900 block">Internal Notes ({(detail.notes || []).length})</strong>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {(detail.notes || []).map((n: any) => (
                    <div key={String(n.id)} className="p-2 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px]">
                      {String(n.note)}
                      <span className="block text-slate-500 mt-0.5">{String(n.authorEmail || '')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hardware Update Modal */}
      {editingHw && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleUpdateHw} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="text-base font-black text-slate-900">Update Hardware Order {String(editingHw.id)}</h3>
            <select value={hwStatus} onChange={(e) => setHwStatus(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200">
              <option value="PENDING">PENDING</option>
              <option value="PROCESSING">PROCESSING</option>
              <option value="DISPATCHED">DISPATCHED</option>
              <option value="DELIVERED">DELIVERED</option>
            </select>
            <input type="text" value={hwCourier} onChange={(e) => setHwCourier(e.target.value)} placeholder="Courier Name (e.g. Delhivery)" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <input type="text" value={hwTracking} onChange={(e) => setHwTracking(e.target.value)} placeholder="Tracking / AWB ID" className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingHw(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">Save Dispatch</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
