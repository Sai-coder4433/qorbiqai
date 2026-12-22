import React, { useState, useEffect } from 'react';
import { FileText, RefreshCw, Search } from 'lucide-react';
import { freshTestApi } from '../../lib/fresh-test-api.ts';
import { PanelErrorState, PanelPagination } from '../../components/common/PanelState.tsx';

export const SuperAdminAuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    loadLogs();
  }, []);

  const loadLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const list = await freshTestApi.getAdminAuditLogs(200);
      setLogs(list || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(log.action || '').toLowerCase().includes(q) ||
      String(log.actorEmail || '').toLowerCase().includes(q) ||
      String(log.targetId || '').toLowerCase().includes(q) ||
      String(log.details || log.reason || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <FileText className="w-6 h-6 text-blue-600" />
            <span>Administrative Audit Trail</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Immutable log of all privileged super admin operations, account suspensions, plan modifications, and system configuration updates.
          </p>
        </div>
        <button
          onClick={loadLogs}
          className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Logs</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter audit trail by action, admin email, target ID, or reason..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:border-blue-600 outline-hidden"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-20 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto" />
            <p className="text-xs text-slate-500 mt-2">Loading audit logs...</p>
          </div>
        ) : error ? (
          <PanelErrorState message={error} onRetry={loadLogs} />
        ) : filteredLogs.length === 0 ? (
          <div className="py-20 text-center text-slate-400 text-xs">No audit logs matched.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <th className="py-3.5 px-4">Timestamp</th>
                    <th className="py-3.5 px-4">Admin Actor</th>
                    <th className="py-3.5 px-4">Action Event</th>
                    <th className="py-3.5 px-4">Target Type / ID</th>
                    <th className="py-3.5 px-4">Result</th>
                    <th className="py-3.5 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredLogs.slice((page - 1) * pageSize, page * pageSize).map((log: any) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{log.actorEmail}</div>
                        <div className="text-[10px] text-slate-400 font-mono">UID: {log.actorUid}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono text-blue-700 font-bold bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="capitalize text-slate-800 font-semibold">{log.targetType || log.targetCollection}</span>
                        <div className="text-[10px] text-slate-400 font-mono truncate max-w-[120px]">
                          {log.targetId}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            (log.result || 'SUCCESS') === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {log.result || 'SUCCESS'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 leading-relaxed max-w-xs">
                        {log.reason || log.details || log.metadata}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PanelPagination
              page={page}
              pageSize={pageSize}
              totalItems={filteredLogs.length}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
};
