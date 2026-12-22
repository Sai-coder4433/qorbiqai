import React, { Suspense } from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider } from './lib/auth-context.tsx';
import { BusinessProvider } from './lib/business-context.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { lazyWithRetry as lazy } from './lib/lazy-retry.ts';

// Release 2 feature flag (SPEC.md §7 & §8: hide unfinished Release 2 panels)
const ENABLE_RELEASE_2 = false;

const OwnerAppLayout = lazy(() =>
  import('./components/layout/OwnerAppLayout.tsx').then((m) => ({ default: m.OwnerAppLayout }))
);
const SuperAdminLayout = lazy(() =>
  import('./components/super-admin/SuperAdminLayout.tsx').then((m) => ({ default: m.SuperAdminLayout }))
);

// Public Marketing & Legal Pages
const LandingPage = lazy(() => import('./pages/LandingPage.tsx').then((m) => ({ default: m.LandingPage })));
const PricingPage = lazy(() => import('./pages/PricingPage.tsx').then((m) => ({ default: m.PricingPage })));
const FeaturesPage = lazy(() => import('./pages/FeaturesPage.tsx').then((m) => ({ default: m.FeaturesPage })));
const ContactPage = lazy(() => import('./pages/ContactPage.tsx').then((m) => ({ default: m.ContactPage })));
const TermsPage = lazy(() => import('./pages/TermsPage.tsx').then((m) => ({ default: m.TermsPage })));
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage.tsx').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const RefundPolicyPage = lazy(() =>
  import('./pages/RefundPolicyPage.tsx').then((m) => ({ default: m.RefundPolicyPage }))
);
const SubscriptionTermsPage = lazy(() =>
  import('./pages/SubscriptionTermsPage.tsx').then((m) => ({ default: m.SubscriptionTermsPage }))
);
const BillingReturnPage = lazy(() =>
  import('./pages/BillingReturnPage.tsx').then((m) => ({ default: m.BillingReturnPage }))
);

// Auth Pages
const LoginPage = lazy(() => import('./pages/fresh-test/AuthPages.tsx').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/fresh-test/AuthPages.tsx').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/fresh-test/AuthPages.tsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const VerifyEmailPage = lazy(() =>
  import('./pages/fresh-test/VerifyEmailPage.tsx').then((m) => ({ default: m.VerifyEmailPage }))
);
const ResetPasswordPage = lazy(() =>
  import('./pages/fresh-test/ResetPasswordPage.tsx').then((m) => ({ default: m.ResetPasswordPage }))
);

// Private Owner Application Pages (Release 1)
const DashboardPage = lazy(() =>
  import('./pages/fresh-test/DashboardPage.tsx').then((m) => ({ default: m.DashboardPage }))
);
const BusinessProfilePage = lazy(() =>
  import('./pages/fresh-test/BusinessProfilePage.tsx').then((m) => ({ default: m.BusinessProfilePage }))
);
const OnboardingWizardPage = lazy(() =>
  import('./pages/fresh-test/OnboardingWizardPage.tsx').then((m) => ({ default: m.OnboardingWizardPage }))
);
const QrAutomationPage = lazy(() =>
  import('./pages/fresh-test/QrAutomationPage.tsx').then((m) => ({ default: m.QrAutomationPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/fresh-test/AnalyticsPage.tsx').then((m) => ({ default: m.AnalyticsPage }))
);
const BillingPage = lazy(() => import('./pages/fresh-test/BillingPage.tsx').then((m) => ({ default: m.BillingPage })));
const AccountSettingsPage = lazy(() =>
  import('./pages/fresh-test/AccountSettingsPage.tsx').then((m) => ({ default: m.AccountSettingsPage }))
);
const AiReviewGeneratorPage = lazy(() =>
  import('./pages/fresh-test/AiReviewGeneratorPage.tsx').then((m) => ({ default: m.AiReviewGeneratorPage }))
);
const ReviewPageManagePage = lazy(() =>
  import('./pages/fresh-test/ReviewPageManagePage.tsx').then((m) => ({ default: m.ReviewPageManagePage }))
);
const NfcManagementPage = lazy(() =>
  import('./pages/fresh-test/NfcManagementPage.tsx').then((m) => ({ default: m.NfcManagementPage }))
);
const CustomerActivityPage = lazy(() =>
  import('./pages/fresh-test/CustomerActivityPage.tsx').then((m) => ({ default: m.CustomerActivityPage }))
);
const HelpSupportPage = lazy(() =>
  import('./pages/fresh-test/HelpSupportPage.tsx').then((m) => ({ default: m.HelpSupportPage }))
);
const OwnerDashboardPage = lazy(() =>
  import('./pages/fresh-test/OwnerDashboardPage.tsx').then((m) => ({ default: m.OwnerDashboardPage }))
);
const CreateShopPage = lazy(() =>
  import('./pages/fresh-test/CreateShopPage.tsx').then((m) => ({ default: m.CreateShopPage }))
);
const OwnerInvoicesPage = lazy(() =>
  import('./pages/fresh-test/OwnerInvoicesPage.tsx').then((m) => ({ default: m.OwnerInvoicesPage }))
);
const OwnerProfilePage = lazy(() =>
  import('./pages/fresh-test/OwnerProfilePage.tsx').then((m) => ({ default: m.OwnerProfilePage }))
);

// Super Admin Portal Pages (Release 1)
const SuperAdminLoginPage = lazy(() =>
  import('./pages/super-admin/SuperAdminLoginPage.tsx').then((m) => ({ default: m.SuperAdminLoginPage }))
);
const SuperAdminOverviewPage = lazy(() =>
  import('./pages/super-admin/SuperAdminOverviewPage.tsx').then((m) => ({ default: m.SuperAdminOverviewPage }))
);
const SuperAdminClientsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminClientsPage.tsx').then((m) => ({ default: m.SuperAdminClientsPage }))
);
const SuperAdminClientDetailPage = lazy(() =>
  import('./pages/super-admin/SuperAdminClientDetailPage.tsx').then((m) => ({ default: m.SuperAdminClientDetailPage }))
);
const SuperAdminBusinessesPage = lazy(() =>
  import('./pages/super-admin/SuperAdminBusinessesPage.tsx').then((m) => ({ default: m.SuperAdminBusinessesPage }))
);
const SuperAdminSubscriptionsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminSubscriptionsPage.tsx').then((m) => ({ default: m.SuperAdminSubscriptionsPage }))
);
const SuperAdminAnalyticsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminAnalyticsPage.tsx').then((m) => ({ default: m.SuperAdminAnalyticsPage }))
);
const SuperAdminSystemPage = lazy(() =>
  import('./pages/super-admin/SuperAdminSystemPage.tsx').then((m) => ({ default: m.SuperAdminSystemPage }))
);
const SuperAdminAuditLogsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminAuditLogsPage.tsx').then((m) => ({ default: m.SuperAdminAuditLogsPage }))
);
const SuperAdminLeadsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminLeadsPage.tsx').then((m) => ({ default: m.SuperAdminLeadsPage }))
);
const SuperAdminPlansPage = lazy(() =>
  import('./pages/super-admin/SuperAdminPlansPage.tsx').then((m) => ({ default: m.SuperAdminPlansPage }))
);
const SuperAdminDynamicQrPage = lazy(() =>
  import('./pages/super-admin/SuperAdminDynamicQrPage.tsx').then((m) => ({ default: m.SuperAdminDynamicQrPage }))
);
const SuperAdminAiUsagePage = lazy(() =>
  import('./pages/super-admin/SuperAdminAiUsagePage.tsx').then((m) => ({ default: m.SuperAdminAiUsagePage }))
);
const SuperAdminPaymentsPage = lazy(() =>
  import('./pages/super-admin/SuperAdminPaymentsPage.tsx').then((m) => ({ default: m.SuperAdminPaymentsPage }))
);
const SuperAdminInvoicesPage = lazy(() =>
  import('./pages/super-admin/SuperAdminInvoicesPage.tsx').then((m) => ({ default: m.SuperAdminInvoicesPage }))
);

// Release 2 Lazy Pages (loaded only when ENABLE_RELEASE_2 is enabled)
const StandeeShopPage = lazy(() =>
  import('./pages/fresh-test/StandeeShopPage.tsx').then((m) => ({ default: m.StandeeShopPage }))
);
const SuperAdminOrdersPage = lazy(() =>
  import('./pages/super-admin/SuperAdminOrdersPage.tsx').then((m) => ({ default: m.SuperAdminOrdersPage }))
);
const SuperAdminEmployeesPage = lazy(() =>
  import('./pages/super-admin/SuperAdminEmployeesPage.tsx').then((m) => ({ default: m.SuperAdminEmployeesPage }))
);
const CrmLoginPage = lazy(() => import('./pages/crm/CrmLoginPage.tsx').then((m) => ({ default: m.CrmLoginPage })));
const SalesCrmPage = lazy(() => import('./pages/crm/SalesCrmPage.tsx').then((m) => ({ default: m.SalesCrmPage })));

const ShopRedirect: React.FC = () => {
  const { shopId } = useParams<{ shopId: string }>();
  return <Navigate to={shopId ? `/app/shops/${shopId}/dashboard` : '/app/shops'} replace />;
};

const ShellLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
    <div className="text-center space-y-2">
      <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin mx-auto" />
      <p className="text-xs font-medium text-slate-500">Loading Qorbiq AI...</p>
    </div>
  </div>
);

export const AppAuthenticatedShell: React.FC = () => {
  return (
    <AuthProvider>
      <BusinessProvider>
        <Suspense fallback={<ShellLoadingFallback />}>
          <Routes>
            {/* 1. Public Marketing & Legal Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route
              path="/pricing"
              element={
                <ErrorBoundary fallbackTitle="Pricing Plans Unavailable">
                  <PricingPage />
                </ErrorBoundary>
              }
            />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/contact-us" element={<ContactPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/terms-and-conditions" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/refund-policy" element={<RefundPolicyPage />} />
            <Route path="/cancellation-and-refund-policy" element={<RefundPolicyPage />} />
            <Route path="/refund" element={<Navigate to="/refund-policy" replace />} />
            <Route path="/subscription-terms" element={<SubscriptionTermsPage />} />
            <Route path="/billing-info" element={<SubscriptionTermsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signin" element={<Navigate to="/login" replace />} />
            <Route path="/sign-in" element={<Navigate to="/login" replace />} />
            <Route path="/signon" element={<Navigate to="/login" replace />} />
            <Route path="/sign-on" element={<Navigate to="/login" replace />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/sign-up" element={<Navigate to="/signup" replace />} />
            <Route path="/register" element={<Navigate to="/signup" replace />} />
            <Route path="/create-account" element={<Navigate to="/signup" replace />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/billing/return" element={<BillingReturnPage />} />
            <Route path="/app/billing/return" element={<BillingReturnPage />} />

            {/* Release 2 CRM Routes (hidden in Release 1) */}
            <Route
              path="/crm/login"
              element={ENABLE_RELEASE_2 ? <CrmLoginPage /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/crm"
              element={ENABLE_RELEASE_2 ? <SalesCrmPage /> : <Navigate to="/app" replace />}
            />

            {/* Onboarding Routes */}
            <Route path="/onboarding" element={<ProtectedRoute><OnboardingWizardPage /></ProtectedRoute>} />
            <Route path="/onboarding/:businessId" element={<ProtectedRoute><OnboardingWizardPage /></ProtectedRoute>} />
            <Route path="/app/onboarding" element={<ProtectedRoute><OnboardingWizardPage /></ProtectedRoute>} />
            <Route path="/app/onboarding/:businessId" element={<ProtectedRoute><OnboardingWizardPage /></ProtectedRoute>} />

            {/* 2. Private Business Owner Application (/app/*) */}
            <Route path="/app" element={<ProtectedRoute><OwnerAppLayout><OwnerDashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops" element={<ProtectedRoute><OwnerAppLayout><OwnerDashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/create" element={<ProtectedRoute><OwnerAppLayout><CreateShopPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/new" element={<ProtectedRoute><OwnerAppLayout><CreateShopPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/shops/create" element={<ProtectedRoute><OwnerAppLayout><CreateShopPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId" element={<ProtectedRoute><ShopRedirect /></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/dashboard" element={<ProtectedRoute><OwnerAppLayout><DashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/ai-reviews" element={<ProtectedRoute><OwnerAppLayout><AiReviewGeneratorPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/review-page" element={<ProtectedRoute><OwnerAppLayout><ReviewPageManagePage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/qr" element={<ProtectedRoute><OwnerAppLayout><QrAutomationPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/nfc" element={<ProtectedRoute><OwnerAppLayout><NfcManagementPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/analytics" element={<ProtectedRoute><OwnerAppLayout><AnalyticsPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/billing" element={<ProtectedRoute><OwnerAppLayout><BillingPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/invoices" element={<ProtectedRoute><OwnerAppLayout><OwnerInvoicesPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/shops/:shopId/settings" element={<ProtectedRoute><OwnerAppLayout><AccountSettingsPage /></OwnerAppLayout></ProtectedRoute>} />

            <Route path="/app/billing" element={<ProtectedRoute><OwnerAppLayout><BillingPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/invoices" element={<ProtectedRoute><OwnerAppLayout><OwnerInvoicesPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/profile" element={<ProtectedRoute><OwnerAppLayout><OwnerProfilePage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/support" element={<ProtectedRoute><OwnerAppLayout><HelpSupportPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route
              path="/app/pricing"
              element={
                <ProtectedRoute>
                  <OwnerAppLayout>
                    <ErrorBoundary fallbackTitle="Pricing Plans Unavailable">
                      <PricingPage />
                    </ErrorBoundary>
                  </OwnerAppLayout>
                </ProtectedRoute>
              }
            />

            {/* Owner Aliases */}
            <Route path="/app/dashboard" element={<ProtectedRoute><OwnerAppLayout><DashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/dashboard/:businessId" element={<ProtectedRoute><OwnerAppLayout><DashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/businesses" element={<ProtectedRoute><OwnerAppLayout><OwnerDashboardPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/ai-generator" element={<ProtectedRoute><OwnerAppLayout><AiReviewGeneratorPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/ai-reviews" element={<ProtectedRoute><OwnerAppLayout><AiReviewGeneratorPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/review-page" element={<ProtectedRoute><OwnerAppLayout><ReviewPageManagePage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/business" element={<ProtectedRoute><OwnerAppLayout><BusinessProfilePage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/business/:businessId" element={<ProtectedRoute><OwnerAppLayout><BusinessProfilePage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/credits" element={<Navigate to="/app/billing" replace />} />
            <Route path="/app/qr" element={<ProtectedRoute><OwnerAppLayout><QrAutomationPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/qr-automation" element={<Navigate to="/app/qr" replace />} />
            <Route path="/app/nfc" element={<ProtectedRoute><OwnerAppLayout><NfcManagementPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/analytics" element={<ProtectedRoute><OwnerAppLayout><AnalyticsPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/activity" element={<ProtectedRoute><OwnerAppLayout><CustomerActivityPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route path="/app/settings" element={<ProtectedRoute><OwnerAppLayout><AccountSettingsPage /></OwnerAppLayout></ProtectedRoute>} />
            <Route
              path="/app/standees"
              element={
                ENABLE_RELEASE_2 ? (
                  <ProtectedRoute><OwnerAppLayout><StandeeShopPage /></OwnerAppLayout></ProtectedRoute>
                ) : (
                  <Navigate to="/app/qr" replace />
                )
              }
            />
            <Route path="/app/shop" element={<Navigate to={ENABLE_RELEASE_2 ? '/app/standees' : '/app/shops'} replace />} />

            {/* 3. Super Admin Portal */}
            <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
            <Route path="/super-admin" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminOverviewPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/dashboard" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminOverviewPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/businesses" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminBusinessesPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/subscriptions" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminSubscriptionsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/invoices" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminInvoicesPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/payments" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminPaymentsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/plans" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminPlansPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/dynamic-qr" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminDynamicQrPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/ai-usage" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminAiUsagePage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/leads" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminLeadsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/analytics" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminAnalyticsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/audit-logs" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminAuditLogsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/settings" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminSystemPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/system" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminSystemPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/owners" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminClientsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/shops" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminBusinessesPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/clients" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminClientsPage /></SuperAdminLayout></ProtectedRoute>} />
            <Route path="/super-admin/clients/:clientId" element={<ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminClientDetailPage /></SuperAdminLayout></ProtectedRoute>} />

            {/* Release 2 Super Admin Routes */}
            <Route
              path="/super-admin/orders"
              element={
                ENABLE_RELEASE_2 ? (
                  <ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminOrdersPage /></SuperAdminLayout></ProtectedRoute>
                ) : (
                  <Navigate to="/super-admin" replace />
                )
              }
            />
            <Route
              path="/super-admin/employees"
              element={
                ENABLE_RELEASE_2 ? (
                  <ProtectedRoute requireSuperAdmin={true}><SuperAdminLayout><SuperAdminEmployeesPage /></SuperAdminLayout></ProtectedRoute>
                ) : (
                  <Navigate to="/super-admin" replace />
                )
              }
            />
            <Route
              path="/super-admin/crm"
              element={<Navigate to="/super-admin/leads" replace />}
            />

            <Route path="/admin" element={<Navigate to="/super-admin/login" replace />} />
            <Route path="/admin/*" element={<Navigate to="/super-admin/login" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BusinessProvider>
    </AuthProvider>
  );
};
