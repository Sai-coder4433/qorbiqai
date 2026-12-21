import React from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Lock, RefreshCw } from 'lucide-react';

interface PanelErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export const PanelErrorState: React.FC<PanelErrorStateProps> = ({ message, onRetry }) => {
  const lower = message.toLowerCase();
  const isPermissionDenied =
    lower.includes('403') ||
    lower.includes('forbidden') ||
    lower.includes('permission') ||
    lower.includes('mfa') ||
    lower.includes('unauthorized');

  return (
    <div className="p-8 text-center space-y-3 bg-white border border-rose-200 rounded-2xl">
      <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
        {isPermissionDenied ? <Lock className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-slate-900">
          {isPermissionDenied ? 'Permission Denied' : 'Unable to Load Records'}
        </h3>
        <p className="text-xs text-rose-700 max-w-md mx-auto">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
};

interface PanelPaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
}

export const PanelPagination: React.FC<PanelPaginationProps> = ({
  page,
  pageSize,
  totalItems,
  onPageChange
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  return (
    <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalItems)} of {totalItems}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="font-mono px-2">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
