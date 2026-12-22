import React, { useState, useEffect } from 'react';
import { BarChart3, RefreshCw, Save, AlertCircle, CheckCircle2 } from 'lucide-react';
import { freshTestApi, getAuthHeaders } from '../../lib/fresh-test-api.ts';

interface AdminKeywordRow {
  keywordKey: string;
  label: string;
  category: string;
  count: number;
  english: number;
  marathi: number;
  hindi: number;
}

interface CategoryKeywordList {
  category: string;
  keywords: string[];
}

export const SuperAdminAnalyticsPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const [keywordStats, setKeywordStats] = useState<{
    keywords: AdminKeywordRow[];
    stuffingHits: number;
    categoryKeywords: CategoryKeywordList[];
  }>({ keywords: [], stuffingHits: 0, categoryKeywords: [] });
  const [catName, setCatName] = useState('restaurant');
  const [catKeywordsText, setCatKeywordsText] = useState('Tea / Chai, Food & Snacks, Taste & Freshness, Cleanliness & Hygiene');
  const [savingCat, setSavingCat] = useState(false);
  const [catNotice, setCatNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, kwRes] = await Promise.all([
        freshTestApi.getAdminOverview(),
        fetch('/api/admin/keywords', { headers: await getAuthHeaders() })
          .then(async (r) => (r.ok ? await r.json() : null))
          .catch(() => null)
      ]);
      setOverview(data);
      if (kwRes) {
        setKeywordStats({
          keywords: kwRes.keywords || [],
          stuffingHits: Number(kwRes.stuffingHits || 0),
          categoryKeywords: kwRes.categoryKeywords || []
        });
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Unable to load platform analytics.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCategoryKeywords = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingCat(true);
      setCatNotice(null);
      const list = catKeywordsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/admin/keywords/categories', {
        method: 'PUT',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ category: catName.trim(), keywords: list })
      });
      if (!res.ok) throw new Error(`Save failed (HTTP ${res.status})`);
      setCatNotice(`Saved ${list.length} reference keywords for ${catName}.`);
      await loadData();
    } catch (err: unknown) {
      setCatNotice(err instanceof Error ? err.message : 'Failed to save category list');
    } finally {
      setSavingCat(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
        <p className="text-xs text-slate-500 mt-2">Loading platform analytics...</p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 space-y-3">
        <div className="flex items-center gap-2 font-bold text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>Failed to load analytics</span>
        </div>
        <p className="text-xs">{error}</p>
        <button
          onClick={loadData}
          className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { qr, ai, reviewJourney, clients, businesses } = overview;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-blue-600" />
            <span>Platform-Wide Analytics</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Aggregated usage metrics across all client businesses and customer QR scans.
          </p>
        </div>
        <button
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500">Total In-Store QR Scans</span>
          <div className="text-3xl font-black text-slate-900">{qr.totalScans}</div>
          <span className="text-[10px] text-emerald-600 font-semibold">+{qr.scansToday} today</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500">AI Review Drafts Created</span>
          <div className="text-3xl font-black text-blue-600">{ai.totalGenerations}</div>
          <span className="text-[10px] text-blue-500 font-semibold">+{ai.generationsToday} today</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500">Review Draft Copies</span>
          <div className="text-3xl font-black text-indigo-600">{reviewJourney.copyActions}</div>
          <span className="text-[10px] text-slate-400">Ready to paste</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500">Google Link Clicks</span>
          <div className="text-3xl font-black text-emerald-600">{reviewJourney.googleReviewLinkClicks}</div>
          <span className="text-[10px] text-emerald-600 font-semibold">Destination reached</span>
        </div>
      </div>

      {/* Conversion Funnel Breakdown */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Full Review Journey Funnel Breakdown</h2>
        <div className="space-y-4">
          {[
            {
              step: '1. QR Stand Scan',
              count: reviewJourney.qrScans,
              pct: 100,
              desc: 'Customers who scanned a physical QR code'
            },
            {
              step: '2. Review Assistant Open',
              count: reviewJourney.reviewPageOpens,
              pct: reviewJourney.qrScans > 0 ? Math.round((reviewJourney.reviewPageOpens / reviewJourney.qrScans) * 100) : 0,
              desc: 'Customers who opened the experience page'
            },
            {
              step: '3. AI Draft Generated',
              count: reviewJourney.aiDraftGenerations,
              pct: reviewJourney.qrScans > 0 ? Math.round((reviewJourney.aiDraftGenerations / reviewJourney.qrScans) * 100) : 0,
              desc: 'Customers who requested a draft from their genuine notes'
            },
            {
              step: '4. Review Copied',
              count: reviewJourney.copyActions,
              pct: reviewJourney.qrScans > 0 ? Math.round((reviewJourney.copyActions / reviewJourney.qrScans) * 100) : 0,
              desc: 'Customers who copied their draft to clipboard'
            },
            {
              step: '5. Google Review Destination Clicked',
              count: reviewJourney.googleReviewLinkClicks,
              pct: reviewJourney.qrScans > 0 ? Math.round((reviewJourney.googleReviewLinkClicks / reviewJourney.qrScans) * 100) : 0,
              desc: 'Customers who continued to the official Google Review page'
            }
          ].map((item, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">{item.step}</span>
                  <span className="text-slate-400 ml-2 text-[11px]">— {item.desc}</span>
                </div>
                <div className="font-mono text-slate-600">
                  <span className="font-bold text-slate-900">{item.count}</span> ({item.pct}%)
                </div>
              </div>
              <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all"
                  style={{ width: `${Math.max(2, item.pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* Part C §2: Super Admin Keyword Analytics & Stuffing Detector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Keyword Analytics Across Shops</h2>
              <p className="text-xs text-slate-500">
                Aggregated sharded topic counts by category and language (zero customer PII/raw text).
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold self-start">
              Stuffing Detector Hits: {keywordStats.stuffingHits}
            </span>
          </div>

          {keywordStats.keywords.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No keyword trend counters recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold text-[10px] sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Keyword</th>
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3 text-right">Total</th>
                    <th className="py-2 px-3 text-right">En / Mr / Hi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {keywordStats.keywords.slice(0, 30).map((kw) => (
                    <tr key={`${kw.category}_${kw.keywordKey}`}>
                      <td className="py-2 px-3 font-bold text-slate-900">{kw.label}</td>
                      <td className="py-2 px-3 capitalize text-slate-600">{kw.category.replace(/_/g, ' ')}</td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-blue-700">{kw.count}</td>
                      <td className="py-2 px-3 text-right font-mono text-[11px] text-slate-500">
                        {kw.english} / {kw.marathi} / {kw.hindi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-xs">
          <div>
            <h2 className="text-base font-bold text-slate-900">Curate Category Keywords</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Observational reference dictionary per category (never injected into customer drafts).
            </p>
          </div>
          <form onSubmit={handleSaveCategoryKeywords} className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Category</label>
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Keywords (comma separated)
              </label>
              <textarea
                rows={4}
                value={catKeywordsText}
                onChange={(e) => setCatKeywordsText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                required
              />
            </div>
            {catNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{catNotice}</span>
              </div>
            )}
            <button
              type="submit"
              disabled={savingCat}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingCat ? 'Saving...' : 'Save Category List'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
