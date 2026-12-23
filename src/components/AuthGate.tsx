import React from 'react';
import { Navigate, useLocation, useParams, Link } from 'react-router-dom';
import { useAuth } from '../lib/auth-context.tsx';
import { useBusiness } from '../lib/business-context.tsx';
import { ShieldAlert, Sparkles } from 'lucide-react';

interface AuthGateProps {
  children: React.ReactNode;
  requireSuperAdmin?: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children, requireSuperAdmin = false }) => {
  const { user, loading: authLoading } = useAuth();
  const { businesses, activeBusiness, loading: bizLoading, error: bizError, refreshBusinesses } = useBusiness();
  const location = useLocation();
  const params = useParams<{ shopId?: string; businessId?: string }>();
  const targetShopId = params.shopId || params.businessId;

  // Normalize path to prevent trailing slash mismatches (e.g. /app/ vs /app)
  const cleanPath = (location.pathname.replace(/\/+$/, '') || '/').toLowerCase();

  // EXEMPT ROUTES: Pricing, Shop Management Hub (/app, /app/shops), Billing, Profile
  const isPricingRoute =
    cleanPath === '/app/pricing' ||
    cleanPath === '/pricing';

  const isShopManagementRoute =
    cleanPath === '/app' ||
    cleanPath === '/app/shops' ||
    cleanPath === '/app/shops/create' ||
    cleanPath === '/app/shops/new' ||
    cleanPath === '/shops/create' ||
    cleanPath === '/app/businesses' ||
    cleanPath === '/app/invoices' ||
    cleanPath === '/app/profile' ||
    cleanPath === '/app/support';

  const isBillingRoute =
    cleanPath.startsWith('/app/billing') ||
    cleanPath.startsWith('/billing');

  const isOnboardingRoute =
    cleanPath.startsWith('/onboarding') ||
    cleanPath.startsWith('/app/onboarding');

  const isExemptFromBizLoading = isPricingRoute || isShopManagementRoute || isBillingRoute;

  // 1. Authentication State Resolution
  // Only block exempt routes while Firebase Auth resolves
  if (authLoading || (!isExemptFromBizLoading && user && bizLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 font-sans">
        <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200/80 p-8 shadow-sm text-center space-y-4 animate-pulse">
          <div className="w-12 h-12 bg-blue-100 rounded-2xl mx-auto flex items-center justify-center text-blue-600">
            <Sparkles className="w-6 h-6 animate-spin" />
          </div>
          <div>
            <div className="h-4 bg-slate-200 rounded w-1/2 mx-auto mb-2" />
            <div className="h-3 bg-slate-100 rounded w-3/4 mx-auto" />
          </div>
          <div className="pt-2 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Verifying Workspace & Permissions...
          </div>
        </div>
      </div>
    );
  }

  // 2. Not Authenticated -> Redirect to Login
  if (!user) {
    if (requireSuperAdmin) {
      return <Navigate to="/super-admin/login" replace />;
    }
    const fullRedirect = location.pathname + location.search;
    return <Navigate to={`/login?redirect=${encodeURIComponent(fullRedirect)}`} replace />;
  }

  const ADMIN_SECTION_ROUTES: Record<string, string> = {
    dashboard: '/super-admin',
    businesses: '/super-admin/businesses',
    subscriptions: '/super-admin/subscriptions',
    invoices: '/super-admin/invoices',
    payments: '/super-admin/payments',
    plans: '/super-admin/plans',
    'dynamic-qr': '/super-admin/dynamic-qr',
    'ai-usage': '/super-admin/ai-usage',
    leads: '/super-admin/leads',
    analytics: '/super-admin/analytics',
    'audit-logs': '/super-admin/audit-logs',
    settings: '/super-admin/settings'
  };

  const resolveSuperAdminRouteSection = (path: string): string => {
    if (path === '/super-admin' || path === '/super-admin/dashboard') return 'dashboard';
    if (path.startsWith('/super-admin/employees')) return 'employees';
    if (path.startsWith('/super-admin/businesses') || path.startsWith('/super-admin/shops') || path.startsWith('/super-admin/clients') || path.startsWith('/super-admin/owners')) return 'businesses';
    if (path.startsWith('/super-admin/subscriptions')) return 'subscriptions';
    if (path.startsWith('/super-admin/invoices')) return 'invoices';
    if (path.startsWith('/super-admin/payments')) return 'payments';
    if (path.startsWith('/super-admin/plans')) return 'plans';
    if (path.startsWith('/super-admin/dynamic-qr')) return 'dynamic-qr';
    if (path.startsWith('/super-admin/ai-usage')) return 'ai-usage';
    if (path.startsWith('/super-admin/leads') || path.startsWith('/super-admin/crm')) return 'leads';
    if (path.startsWith('/super-admin/analytics')) return 'analytics';
    if (path.startsWith('/super-admin/audit-logs')) return 'audit-logs';
    if (path.startsWith('/super-admin/settings') || path.startsWith('/super-admin/system')) return 'settings';
    return 'dashboard';
  };

  const isMasterAdmin = Boolean(user.isMasterAdmin || user.role === 'SUPER_ADMIN');
  const employeeSections = Array.isArray(user.allowedAdminSections) ? user.allowedAdminSections : [];
  const hasAdminPortalAccess = isMasterAdmin || employeeSections.length > 0;

  // 3. Super Admin / Employee Portal Authorization Check
  if (requireSuperAdmin && !hasAdminPortalAccess) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 bg-rose-950 text-rose-400 border border-rose-800 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">403 — Access Denied</h2>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Super Admin or authorized employee access is strictly required to view this portal.
            </p>
          </div>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
            <Link
              to="/app"
              className="w-full sm:w-auto px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold rounded-xl transition-colors"
            >
              Return to Client Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Enforce Employee Section-Level Permissions inside /super-admin/*
  if (requireSuperAdmin && !isMasterAdmin) {
    const requestedSection = resolveSuperAdminRouteSection(cleanPath);
    if (requestedSection === 'employees' || !employeeSections.includes(requestedSection)) {
      const firstAllowedPath = ADMIN_SECTION_ROUTES[employeeSections[0] || ''] || '';
      if ((cleanPath === '/super-admin' || cleanPath === '/super-admin/dashboard') && firstAllowedPath && firstAllowedPath !== '/super-admin') {
        return <Navigate to={firstAllowedPath} replace />;
      }
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Section Access Restricted</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Master Super Admin has not enabled the <strong>{requestedSection}</strong> section for your employee account.
            </p>
            {firstAllowedPath && (
              <Link
                to={firstAllowedPath}
                className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition"
              >
                Open Allowed Workspace
              </Link>
            )}
          </div>
        </div>
      );
    }
  }

  // Strictly route Master Super Admin & Super Admin Employees to /super-admin (never open Client /app portal)
  if (!requireSuperAdmin && hasAdminPortalAccess) {
    const firstEmployeePath = ADMIN_SECTION_ROUTES[employeeSections[0] || 'dashboard'] || '/super-admin';
    return <Navigate to={isMasterAdmin ? '/super-admin' : firstEmployeePath} replace />;
  }

  if (requireSuperAdmin && hasAdminPortalAccess) {
    return <>{children}</>;
  }

  // 4. Immediately allow exempt routes to render (Owner Portal /app, Pricing, Billing)
  // These routes DO NOT depend on a pre-selected business or completed onboarding!
  if (isPricingRoute || isShopManagementRoute || isBillingRoute) {
    return <>{children}</>;
  }

  // 5. Surface workspace loading errors honestly instead of redirecting falsely to Pricing
  if (bizError && businesses.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Unable to Load Workspace</h2>
          <p className="text-xs text-slate-600 leading-relaxed">{bizError}</p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => refreshBusinesses()}
              className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. User has ZERO businesses -> route to Pricing to purchase first plan
  if (businesses.length === 0) {
    return <Navigate to="/app/pricing" replace />;
  }

  // 6. Resolve Target Business (from URL param or active selection)
  let targetBusiness = activeBusiness;
  if (targetShopId) {
    targetBusiness = businesses.find(b => b.id === targetShopId) || null;
    if (!targetBusiness) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
          <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Workspace Notice</h2>
            <p className="text-xs text-slate-600">
              The selected business workspace is being loaded or could not be found.
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              <Link
                to="/app"
                className="inline-flex items-center justify-center px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition"
              >
                Go to Owner Portal (My Shops)
              </Link>
            </div>
          </div>
        </div>
      );
    }
  }

  if (!targetBusiness) {
    targetBusiness = businesses[0];
  }

  const isPaid =
    (targetBusiness as any).paymentStatus === 'paid' ||
    (targetBusiness as any).paymentStatus === 'PAID' ||
    Boolean(targetBusiness.subscription) ||
    ((targetBusiness as any).amountPaid && (targetBusiness as any).amountPaid > 0);

  const isOnboardingComplete =
    targetBusiness.onboardingStatus === 'COMPLETED' || Boolean(targetBusiness.onboardingCompleted);

  // 7. If business onboarding is INCOMPLETE:
  if (!isOnboardingComplete) {
    // Unpaid shops must complete payment before accessing onboarding or any shop dashboard/feature routes
    if (!isPaid) {
      return <Navigate to={`/app/pricing?shopId=${targetBusiness.id}`} replace />;
    }

    // Paid but onboarding incomplete: keep owner inside onboarding wizard
    if (!isOnboardingRoute) {
      return <Navigate to={`/app/onboarding/${targetBusiness.id}`} replace />;
    }
    return <>{children}</>;
  }

  // 8. If business onboarding is COMPLETE:
  // Cannot re-enter onboarding
  if (isOnboardingRoute) {
    return <Navigate to={`/app/dashboard/${targetBusiness.id}`} replace />;
  }

  return <>{children}</>;
};
