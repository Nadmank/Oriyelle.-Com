import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  customerLoginApi,
  customerLogoutApi,
  customerMeApi,
  customerRegisterApi,
  customerUpdateProfileApi,
  validateReferralCodeApi,
  type CustomerProfile,
  type CustomerReferralSummary,
} from '../services/customerApi';

const PENDING_REF_STORAGE_KEY = 'oriyelle_pending_ref_v1';

function readStoredPendingRef(): string {
  try {
    return (window.localStorage.getItem(PENDING_REF_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

function writeStoredPendingRef(code: string): void {
  try {
    if (code) {
      window.localStorage.setItem(PENDING_REF_STORAGE_KEY, code);
    } else {
      window.localStorage.removeItem(PENDING_REF_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

interface CustomerContextValue {
  customer: CustomerProfile | null;
  summary: CustomerReferralSummary | null;
  loading: boolean;
  pendingRefCode: string;
  pendingRefReferrerName: string | null;
  refreshAccount: () => Promise<void>;
  login: (phone: string, password: string) => Promise<CustomerProfile>;
  register: (input: {
    name: string;
    phone: string;
    password: string;
    referralCode?: string;
  }) => Promise<{customer: CustomerProfile; referralApplied: boolean}>;
  logout: () => Promise<void>;
  updateName: (name: string) => Promise<CustomerProfile>;
  setManualPendingRef: (code: string) => void;
  clearPendingRef: () => void;
}

const CustomerContext = createContext<CustomerContextValue | null>(null);

export function CustomerProvider({children}: {children: React.ReactNode}) {
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [summary, setSummary] = useState<CustomerReferralSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingRefCode, setPendingRefCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = (params.get('ref') || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16);
    if (fromUrl) {
      writeStoredPendingRef(fromUrl);
      return fromUrl;
    }
    return readStoredPendingRef();
  });
  const [pendingRefReferrerName, setPendingRefReferrerName] = useState<
    string | null
  >(null);

  const refreshAccount = useCallback(async () => {
    try {
      const res = await customerMeApi();
      if (res.authenticated && res.customer) {
        setCustomer(res.customer);
        setSummary(res.summary);
      } else {
        setCustomer(null);
        setSummary(null);
      }
    } catch {
      // Keep app usable even if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAccount();
  }, [refreshAccount]);

  // Publicly validate captured ?ref= code purely for friendly UI attribution hint
  useEffect(() => {
    if (!pendingRefCode || customer) {
      setPendingRefReferrerName(null);
      return;
    }
    let active = true;
    void validateReferralCodeApi(pendingRefCode)
      .then((res) => {
        if (!active) return;
        if (res.valid && res.referrerFirstName) {
          setPendingRefReferrerName(res.referrerFirstName);
        } else {
          setPendingRefReferrerName(null);
        }
      })
      .catch(() => {
        if (active) setPendingRefReferrerName(null);
      });
    return () => {
      active = false;
    };
  }, [pendingRefCode, customer]);

  const login = useCallback(async (phone: string, password: string) => {
    const res = await customerLoginApi({phone, password});
    setCustomer(res.customer);
    setSummary(res.summary);
    return res.customer;
  }, []);

  const register = useCallback(
    async (input: {
      name: string;
      phone: string;
      password: string;
      referralCode?: string;
    }) => {
      const codeToUse = (input.referralCode ?? pendingRefCode).trim();
      const res = await customerRegisterApi({
        name: input.name,
        phone: input.phone,
        password: input.password,
        ...(codeToUse ? {referralCode: codeToUse} : {}),
      });
      setCustomer(res.customer);
      setSummary(res.summary);
      writeStoredPendingRef('');
      setPendingRefCode('');
      setPendingRefReferrerName(null);
      return {customer: res.customer, referralApplied: res.referralApplied};
    },
    [pendingRefCode],
  );

  const logout = useCallback(async () => {
    try {
      await customerLogoutApi();
    } finally {
      setCustomer(null);
      setSummary(null);
    }
  }, []);

  const updateName = useCallback(async (name: string) => {
    const res = await customerUpdateProfileApi({name});
    setCustomer(res.customer);
    return res.customer;
  }, []);

  const setManualPendingRef = useCallback((code: string) => {
    const clean = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16);
    setPendingRefCode(clean);
    writeStoredPendingRef(clean);
  }, []);

  const clearPendingRef = useCallback(() => {
    setPendingRefCode('');
    setPendingRefReferrerName(null);
    writeStoredPendingRef('');
  }, []);

  const value = useMemo<CustomerContextValue>(
    () => ({
      customer,
      summary,
      loading,
      pendingRefCode,
      pendingRefReferrerName,
      refreshAccount,
      login,
      register,
      logout,
      updateName,
      setManualPendingRef,
      clearPendingRef,
    }),
    [
      customer,
      summary,
      loading,
      pendingRefCode,
      pendingRefReferrerName,
      refreshAccount,
      login,
      register,
      logout,
      updateName,
      setManualPendingRef,
      clearPendingRef,
    ],
  );

  return (
    <CustomerContext.Provider value={value}>
      {children}
    </CustomerContext.Provider>
  );
}

export function useCustomer(): CustomerContextValue {
  const ctx = useContext(CustomerContext);
  if (!ctx) {
    throw new Error('useCustomer must be used within CustomerProvider');
  }
  return ctx;
}
