import React, { useEffect, useState } from 'react';
import { CheckCircle2, History, Layers, Plus, RefreshCw, Save, Sparkles } from 'lucide-react';
import { RecurringPlanItem, freshTestApi } from '../../lib/fresh-test-api.ts';

export const SuperAdminPlansPage: React.FC = () => {
  const [plans, setPlans] = useState<RecurringPlanItem[]>([]);
  const [versions, setVersions] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Selected / New plan editor state
  const [editId, setEditId] = useState<string>('plan_monthly');
  const [code, setCode] = useState('MONTHLY');
  const [name, setName] = useState('Qorbiq AI – Monthly AutoPay');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(299);
  const [intervalUnit, setIntervalUnit] = useState<'MONTH' | 'YEAR'>('MONTH');
  const [intervalCount, setIntervalCount] = useState(1);
  const [maxCycles, setMaxCycles] = useState(60);
  const [hardwareRule, setHardwareRule] = useState<'AFTER_ACTIVATION' | 'AFTER_SECOND_RECURRING_DEBIT'>(
    'AFTER_SECOND_RECURRING_DEBIT'
  );
  const [qrIncluded, setQrIncluded] = useState(true);
  const [nfcIncluded, setNfcIncluded] = useState(true);
  const [gstInclusive, setGstInclusive] = useState(true);
  const [visibility, setVisibility] = useState<'PUBLIC' | 'HIDDEN'>('PUBLIC');
  const [featured, setFeatured] = useState(false);
  const [archived, setArchived] = useState(false);

  useEffect(() => {
    loadPlans();
  }, []);

  const populateEditor = (p: RecurringPlanItem) => {
    setEditId(p.id);
    setCode(p.code);
    setName(p.name);
    setDescription(p.description || '');
    setPrice(p.price);
    setIntervalUnit(p.intervalUnit);
    setIntervalCount(p.intervalCount);
    setMaxCycles(p.maxCycles);
    setHardwareRule(p.hardwareEligibilityRule);
    setQrIncluded(p.qrIncluded);
    setNfcIncluded(p.nfcIncluded);
    setGstInclusive(p.gstInclusive);
    setVisibility(p.visibility);
    setFeatured(p.featured);
    setArchived(p.archived);
  };

  const loadPlans = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await freshTestApi.adminGetRecurringPlans();
      const list = (res.plans || []) as RecurringPlanItem[];
      setPlans(list);
      setVersions(res.versions || []);
      if (list.length > 0) {
        const current = list.find((x) => x.id === editId) || list[0];
        populateEditor(current);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load recurring plans.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await freshTestApi.adminSaveRecurringPlan({
        id: editId || undefined,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim(),
        price: Number(price),
        intervalUnit,
        intervalCount: Number(intervalCount),
        maxCycles: Number(maxCycles),
        hardwareEligibilityRule: hardwareRule,
        qrIncluded,
        nfcIncluded,
        gstInclusive,
        visibility,
        featured,
        archived
      });
      setNotice(
        res.newVersionCreated
          ? `New version v${res.plan?.currentVersion} & Cashfree plan (${res.plan?.cashfreePlanId}) created. Existing subscribers stay on their prior version.`
          : 'Plan metadata updated.'
      );
      await loadPlans();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save plan.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center space-y-2">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
        <p className="text-xs text-slate-500">Loading versioned recurring plans...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 font-sans max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-6 h-6 text-blue-600" />
            <span>Versioned Recurring Plans</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Any change to price, interval, cycles, QR/NFC inclusion, or hardware rule creates a NEW version &amp; new Cashfree plan ID without affecting active subscribers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditId('');
            setCode('CUSTOM_PLAN');
            setName('Qorbiq AI – Custom Plan');
            setDescription('Custom recurring AutoPay plan');
            setPrice(499);
            setIntervalCount(1);
            setIntervalUnit('MONTH');
          }}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Plus className="w-4 h-4" />
          <span>New Plan</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Plan Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => populateEditor(p)}
            className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer space-y-1.5 ${
              editId === p.id ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold uppercase">
              <span className="text-blue-700">v{p.currentVersion} · {p.visibility}</span>
              {p.featured && (
                <span className="inline-flex items-center gap-0.5 text-emerald-700">
                  <Sparkles className="w-3 h-3" /> Featured
                </span>
              )}
            </div>
            <div className="font-black text-slate-900 text-sm">{p.name}</div>
            <div className="text-xl font-black text-slate-900">
              ₹{p.price.toLocaleString('en-IN')}{' '}
              <span className="text-xs font-normal text-slate-500">/ {p.intervalCount} {p.intervalUnit.toLowerCase()}</span>
            </div>
            <div className="text-[10px] font-mono text-slate-500">CF Plan: {p.cashfreePlanId}</div>
          </button>
        ))}
      </div>

      {/* Editor Form */}
      <form onSubmit={handleSave} className="bg-white rounded-3xl border border-slate-200 p-6 space-y-5 text-xs">
        <h2 className="text-base font-black text-slate-900">
          {editId ? `Edit Plan: ${name}` : 'Create New Plan'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Plan Code *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="font-bold text-slate-700 block mb-1">Plan Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Price (INR) *</label>
            <input
              type="number"
              required
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Interval Count</label>
            <input
              type="number"
              min={1}
              max={12}
              value={intervalCount}
              onChange={(e) => setIntervalCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Interval Unit</label>
            <select
              value={intervalUnit}
              onChange={(e) => setIntervalUnit(e.target.value as 'MONTH' | 'YEAR')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="MONTH">MONTH</option>
              <option value="YEAR">YEAR</option>
            </select>
          </div>
          <div>
            <label className="font-bold text-slate-700 block mb-1">Max Billing Cycles</label>
            <input
              type="number"
              min={1}
              max={120}
              value={maxCycles}
              onChange={(e) => setMaxCycles(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="font-bold text-slate-700 block mb-1">Hardware Stand Shipping Rule</label>
            <select
              value={hardwareRule}
              onChange={(e) => setHardwareRule(e.target.value as 'AFTER_ACTIVATION' | 'AFTER_SECOND_RECURRING_DEBIT')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="AFTER_ACTIVATION">Ship after verified activation (Default for 6m / Annual)</option>
              <option value="AFTER_SECOND_RECURRING_DEBIT">Ship after 2nd successful recurring debit (Default for Monthly)</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="font-bold text-slate-700 block mb-1">Description *</label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 font-semibold text-slate-700">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={qrIncluded} onChange={(e) => setQrIncluded(e.target.checked)} />
            <span>Dynamic QR Included</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={nfcIncluded} onChange={(e) => setNfcIncluded(e.target.checked)} />
            <span>NFC Stand Included</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={gstInclusive} onChange={(e) => setGstInclusive(e.target.checked)} />
            <span>GST Inclusive</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            <span>Featured</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={visibility === 'HIDDEN'}
              onChange={(e) => setVisibility(e.target.checked ? 'HIDDEN' : 'PUBLIC')}
            />
            <span>Hidden</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
            <span>Archived</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving New Version...' : 'Save Plan (Auto-Versioned)'}</span>
        </button>
      </form>

      {/* Immutable Version Ledger */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 space-y-3 text-xs">
        <h3 className="font-bold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-blue-600" />
          <span>Immutable Plan Version Snapshots ({versions.length})</span>
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <th className="py-2 px-3">Version ID</th>
                <th className="py-2 px-3">Cashfree Plan ID</th>
                <th className="py-2 px-3">Price</th>
                <th className="py-2 px-3">Hardware Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {versions.map((v) => (
                <tr key={String(v.versionId || v.id)}>
                  <td className="py-2 px-3 font-mono font-bold">{String(v.versionId || v.id)}</td>
                  <td className="py-2 px-3 font-mono">{String(v.cashfreePlanId)}</td>
                  <td className="py-2 px-3 font-bold">₹{Number(v.price || 0).toLocaleString('en-IN')}</td>
                  <td className="py-2 px-3 text-slate-600">{String(v.hardwareEligibilityRule || '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
