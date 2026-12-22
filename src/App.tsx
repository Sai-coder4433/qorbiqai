/**
 * QORBIQ AI — Root Router
 * Keeps the Customer QR / Review route completely decoupled from Firebase Auth,
 * Owner Dashboard, and Super Admin bundles for < 80 KB gzip initial load.
 */

import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { lazyWithRetry as lazy } from './lib/lazy-retry.ts';

const CustomerReviewPage = lazy(() =>
  import('./pages/fresh-test/CustomerReviewPage.tsx').then((m) => ({ default: m.CustomerReviewPage }))
);

const LandingPage = lazy(() =>
  import('./pages/LandingPage.tsx').then((m) => ({ default: m.LandingPage }))
);

const AppAuthenticatedShell = lazy(() =>
  import('./AppAuthenticatedShell.tsx').then((m) => ({ default: m.AppAuthenticatedShell }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
    <div className="text-center space-y-2">
      <div className="w-7 h-7 rounded-full border-2 border-blue-600 border-t-transparent animate-spin mx-auto" />
      <p className="text-xs font-medium text-slate-500">Loading...</p>
    </div>
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/r/:code" element={<CustomerReviewPage />} />
            <Route path="/review/:uniqueQrCodeId" element={<CustomerReviewPage />} />
            <Route path="/review/c/:uniqueQrCodeId" element={<CustomerReviewPage />} />
            <Route path="/*" element={<AppAuthenticatedShell />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
