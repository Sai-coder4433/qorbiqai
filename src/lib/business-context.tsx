import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './auth-context.tsx';
import { freshTestApi, BusinessData, SubscriptionData, CreditsOverview } from './fresh-test-api.ts';
import { fetchOwnerShopsFromFirestore } from './firestore-sync.ts';

export interface BusinessWithSub extends BusinessData {
  subscription?: SubscriptionData & { business?: BusinessData };
}

interface BusinessContextType {
  businesses: BusinessWithSub[];
  activeBusiness: BusinessWithSub | null;
  activeSubscription: (SubscriptionData & { business?: BusinessData }) | null;
  activeCredits: CreditsOverview | null;
  activeTopics: Array<{ id: string; title: string; description: string; sortOrder: number }>;
  loading: boolean;
  switching: boolean;
  error: string | null;
  selectBusiness: (businessId: string) => Promise<void>;
  refreshBusinesses: () => Promise<void>;
  refreshActiveBusiness: () => Promise<void>;
  clearBusinessState: () => void;
}

const BusinessContext = createContext<BusinessContextType | null>(null);

export const BusinessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState<BusinessWithSub[]>([]);
  const [activeBusiness, setActiveBusiness] = useState<BusinessWithSub | null>(null);
  const [activeSubscription, setActiveSubscription] = useState<(SubscriptionData & { business?: BusinessData }) | null>(null);
  const [activeCredits, setActiveCredits] = useState<CreditsOverview | null>(null);
  const [activeTopics, setActiveTopics] = useState<Array<{ id: string; title: string; description: string; sortOrder: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs prevent circular useCallback dependencies from causing infinite re-fetch loops
  const businessesRef = useRef<BusinessWithSub[]>([]);
  const activeBusinessRef = useRef<BusinessWithSub | null>(null);
  const switchingRef = useRef(false);
  const requestSeqRef = useRef(0);

  businessesRef.current = businesses;
  activeBusinessRef.current = activeBusiness;

  const clearBusinessState = useCallback(() => {
    setActiveBusiness(null);
    setActiveSubscription(null);
    setActiveCredits(null);
    setActiveTopics([]);
  }, []);

  const loadBusinessSpecificData = useCallback(
    async (
      businessId: string,
      subsList: Array<SubscriptionData & { business?: BusinessData }>,
      candidateBusinesses?: BusinessWithSub[]
    ) => {
      const seq = requestSeqRef.current;
      try {
        const [bizData, topicsData, creditsData] = await Promise.all([
          freshTestApi.getBusiness(businessId).catch(() => null),
          freshTestApi.getBusinessTopics(businessId).catch(() => ({ topics: [] })),
          freshTestApi.getCreditsOverview().catch(() => null)
        ]);

        if (requestSeqRef.current !== seq) return;

        const pool = candidateBusinesses ?? businessesRef.current;
        const fallbackBiz = pool.find((b) => b.id === businessId || b.shopId === businessId);
        const resolvedBiz = bizData && bizData.businessName ? { ...fallbackBiz, ...bizData } : fallbackBiz;

        if (resolvedBiz) {
          const sub = subsList.find((s) => s.businessId === resolvedBiz.id || s.business?.id === resolvedBiz.id);
          const enriched: BusinessWithSub = { ...resolvedBiz, subscription: sub };
          setActiveBusiness(enriched);
          setActiveSubscription(sub || null);
        } else {
          setActiveBusiness(null);
          setActiveSubscription(null);
        }

        setActiveTopics(topicsData.topics || []);
        setActiveCredits(creditsData);
      } catch (err: unknown) {
        if (requestSeqRef.current === seq) {
          console.warn('[BusinessContext] Error loading business data:', err instanceof Error ? err.message : 'unknown');
        }
      }
    },
    []
  );

  const refreshBusinesses = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    if (!user?.uid) {
      setBusinesses([]);
      clearBusinessState();
      setError(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const [bizRes, subRes] = await Promise.all([
        freshTestApi.getBusinesses(),
        freshTestApi.getSubscriptions().catch(() => ({ subscriptions: [] }))
      ]);

      if (requestSeqRef.current !== seq) return;

      const subs = subRes.subscriptions || [];
      let bizList = bizRes.businesses || [];

      if (bizList.length === 0) {
        try {
          const fsShops = await fetchOwnerShopsFromFirestore(user.uid);
          if (fsShops && fsShops.length > 0) {
            bizList = fsShops;
          }
        } catch (fsErr: unknown) {
          console.warn('[BusinessContext] Firestore fallback notice:', fsErr instanceof Error ? fsErr.message : 'unknown');
        }
      }

      if (requestSeqRef.current !== seq) return;

      const merged: BusinessWithSub[] = bizList.map((b) => {
        const sub = subs.find((s) => s.businessId === b.id || s.business?.id === b.id);
        return { ...b, subscription: sub };
      });

      setBusinesses(merged);

      let preferredId = '';
      try {
        preferredId = localStorage.getItem(`pref_biz_${user.uid}`) || '';
      } catch (storageErr: unknown) {
        console.warn('[BusinessContext] localStorage read skipped:', storageErr instanceof Error ? storageErr.message : 'unknown');
      }

      const activeCandidate =
        merged.find((b) => b.id === preferredId) ||
        merged.find((b) => b.id === bizRes.activeBusinessId) ||
        merged[0] ||
        null;

      if (activeCandidate) {
        await loadBusinessSpecificData(activeCandidate.id, subs, merged);
      } else {
        clearBusinessState();
      }
    } catch (err: unknown) {
      if (requestSeqRef.current !== seq) return;
      const msg = err instanceof Error ? err.message : 'Unable to load your business workspaces.';
      console.error('[BusinessContext] Failed to load businesses:', msg);
      setError(msg);
      setBusinesses([]);
      clearBusinessState();
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [user?.uid, clearBusinessState, loadBusinessSpecificData]);

  const selectBusiness = useCallback(
    async (businessId: string) => {
      if (switchingRef.current) return;
      try {
        switchingRef.current = true;
        setSwitching(true);
        setError(null);
        clearBusinessState();

        if (user?.uid) {
          try {
            localStorage.setItem(`pref_biz_${user.uid}`, businessId);
          } catch (storageErr: unknown) {
            console.warn('[BusinessContext] localStorage write skipped:', storageErr instanceof Error ? storageErr.message : 'unknown');
          }
        }

        await freshTestApi.setActiveBusiness(businessId).catch((err: unknown) => {
          console.warn('[BusinessContext] setActiveBusiness skipped:', err instanceof Error ? err.message : 'unknown');
        });
        const subs = businessesRef.current
          .map((b) => b.subscription)
          .filter((s): s is SubscriptionData & { business?: BusinessData } => Boolean(s));
        await loadBusinessSpecificData(businessId, subs);
      } catch (err: unknown) {
        console.error('[BusinessContext] Switch failed:', err instanceof Error ? err.message : 'unknown');
      } finally {
        switchingRef.current = false;
        setSwitching(false);
      }
    },
    [user?.uid, clearBusinessState, loadBusinessSpecificData]
  );

  const refreshActiveBusiness = useCallback(async () => {
    const current = activeBusinessRef.current;
    if (current) {
      const subs = businessesRef.current
        .map((b) => b.subscription)
        .filter((s): s is SubscriptionData & { business?: BusinessData } => Boolean(s));
      await loadBusinessSpecificData(current.id, subs);
    }
  }, [loadBusinessSpecificData]);

  useEffect(() => {
    refreshBusinesses();
  }, [refreshBusinesses]);

  return (
    <BusinessContext.Provider
      value={{
        businesses,
        activeBusiness,
        activeSubscription,
        activeCredits,
        activeTopics,
        loading,
        switching,
        error,
        selectBusiness,
        refreshBusinesses,
        refreshActiveBusiness,
        clearBusinessState
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
};

export const useBusiness = (): BusinessContextType => {
  const context = useContext(BusinessContext);
  if (!context) {
    throw new Error('useBusiness must be used within a BusinessProvider');
  }
  return context;
};
