import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Trash2,
  User,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {
  CLOTHING_CATEGORIES,
  type ClothingItem,
  type FulfillmentStatus,
  type SellerDashboardSummary,
  type SellerOrderItem,
  type SellerProfile,
  type SellerTransaction,
} from '../../types';
import {OFFICIAL_LOGO_URL} from '../../config/storeConfig';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  formatLocationLabel,
  resolveGazipurLocation,
} from '../../config/gazipurLocations';
import {
  archiveSellerProductApi,
  fetchSellerDashboardApi,
  fetchSellerOrdersApi,
  fetchSellerPendingOrderCountApi,
  fetchSellerProductByIdApi,
  fetchSellerProductsApi,
  fetchSellerTransactionsApi,
  sellerLogoutApi,
  sellerMeApi,
  updateSellerOrderStatusApi,
  updateSellerProductApi,
  updateSellerProfileApi,
} from '../../services/sellerApi';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../../utils/imageUtils';
import {localizeCategory} from '../../i18n/catalogText';
import {isValidBdPhone, normalizeBdPhone, toEnglishDigits} from '../../utils/phoneValidation';
import {SellerAuthView} from './SellerAuthView';
import {SellerProductForm} from './SellerProductForm';
import {SellerBottomDock} from './SellerBottomDock';
import {
  clearCachedMerchantProfile,
  clearFullProductDraft,
  loadCachedMerchantProfile,
  saveCachedMerchantProfile,
} from '../../utils/merchantDraftStorage';
import {SellerOrderDetailModal} from './SellerOrderDetailModal';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';

type SellerRoute =
  | {view: 'login'}
  | {view: 'register'}
  | {view: 'dashboard'}
  | {view: 'shop'}
  | {view: 'product-new'}
  | {view: 'product-edit'; productId: string}
  | {view: 'ledger'}
  | {view: 'profile'};

function parseSellerRoute(pathname: string): SellerRoute {
  const clean = pathname.replace(/\/+$/, '') || '/seller';
  if (clean === '/seller/login') return {view: 'login'};
  if (clean === '/seller/register') return {view: 'register'};
  if (clean === '/seller/dashboard' || clean === '/seller/orders') {
    return {view: 'dashboard'};
  }
  if (clean === '/seller/shop' || clean === '/seller/products') {
    return {view: 'shop'};
  }
  if (clean === '/seller/products/new') return {view: 'product-new'};
  if (clean.startsWith('/seller/products/edit/')) {
    const productId = decodeURIComponent(
      clean.slice('/seller/products/edit/'.length),
    );
    if (productId) return {view: 'product-edit', productId};
  }
  if (clean === '/seller/ledger') return {view: 'ledger'};
  if (clean === '/seller/profile' || clean === '/seller/account') {
    return {view: 'profile'};
  }
  return {view: 'dashboard'};
}

function buildSellerPath(route: SellerRoute): string {
  switch (route.view) {
    case 'login':
      return '/seller/login';
    case 'register':
      return '/seller/register';
    case 'dashboard':
      return '/seller/dashboard';
    case 'shop':
      return '/seller/shop';
    case 'product-new':
      return '/seller/products/new';
    case 'product-edit':
      return `/seller/products/edit/${encodeURIComponent(route.productId)}`;
    case 'ledger':
      return '/seller/ledger';
    case 'profile':
      return '/seller/profile';
  }
}

const NEXT_STATUS_MAP: Record<
  FulfillmentStatus,
  Exclude<FulfillmentStatus, 'Cancelled'> | null
> = {
  Pending: 'Packed',
  Packed: 'Handed to Rider',
  'Handed to Rider': 'Delivered',
  Delivered: null,
  Cancelled: null,
};

function getStatusTextClass(status: FulfillmentStatus): string {
  switch (status) {
    case 'Pending':
      return 'text-[#B45309]';
    case 'Packed':
      return 'text-[#1D4ED8]';
    case 'Handed to Rider':
      return 'text-[#6D28D9]';
    case 'Delivered':
      return 'text-[#059669]';
    case 'Cancelled':
      return 'text-[#DC2626]';
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-BD', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-BD', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function SellerPortal() {
  const [lang, setLang] = useState<Language>('bn');
  const isBn = lang === 'bn';

  const [route, setRoute] = useState<SellerRoute>(() =>
    parseSellerRoute(window.location.pathname),
  );
  const [cachedInitialSeller] = useState<SellerProfile | null>(() =>
    loadCachedMerchantProfile(),
  );
  const [authChecking, setAuthChecking] = useState(() => !cachedInitialSeller);
  const [seller, setSeller] = useState<SellerProfile | null>(
    cachedInitialSeller,
  );
  const [commissionRate, setCommissionRate] = useState(0.1);
  const [categories, setCategories] = useState<string[]>([
    ...CLOTHING_CATEGORIES,
  ]);

  const [dashboard, setDashboard] = useState<SellerDashboardSummary | null>(
    null,
  );
  const [products, setProducts] = useState<ClothingItem[]>([]);
  const [orderItems, setOrderItems] = useState<SellerOrderItem[]>([]);
  const [transactions, setTransactions] = useState<SellerTransaction[]>([]);
  const [pendingCount, setPendingCount] = useState(0);

  const [editingProduct, setEditingProduct] = useState<ClothingItem | null>(
    null,
  );
  const [selectedOrderItem, setSelectedOrderItem] =
    useState<SellerOrderItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ClothingItem | null>(null);

  const [loadingView, setLoadingView] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [catalogFilter, setCatalogFilter] = useState<'active' | 'archived'>(
    'active',
  );
  const [orderFilter, setOrderFilter] = useState<string>('ALL');

  // Shop Profile editor state
  const [accShopName, setAccShopName] = useState('');
  const [accOwnerName, setAccOwnerName] = useState('');
  const [accPhone, setAccPhone] = useState('');
  const [accCurrentPin, setAccCurrentPin] = useState('');
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [accPickupLabel, setAccPickupLabel] = useState('');
  const [accThanaId, setAccThanaId] = useState(DEFAULT_THANA_ID);
  const [accUnionId, setAccUnionId] = useState(DEFAULT_UNION_ID);
  const [savingProfile, setSavingProfile] = useState(false);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.setTimeout(() => {
      setToast((prev) => (prev === text ? null : prev));
    }, 3000);
  }, []);

  const navigate = useCallback((next: SellerRoute, replace = false) => {
    const targetPath = buildSellerPath(next);
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState({}, '', targetPath);
      } else {
        window.history.pushState({}, '', targetPath);
      }
    }
    setRoute(next);
    setPortalError(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  // Switch active PWA manifest to Seller manifest while inside /seller*
  useEffect(() => {
    const existingManifest = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    );
    const created = !existingManifest;
    const link = existingManifest ?? document.createElement('link');
    link.setAttribute('rel', 'manifest');
    link.setAttribute('href', '/seller-manifest.json');
    if (created) {
      document.head.appendChild(link);
    }

    document.title = 'Oriyelle Merchant';

    const appleTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    appleTitle?.setAttribute('content', 'Oriyelle Merchant');

    return () => {
      if (created) {
        link.remove();
      } else {
        link.setAttribute('href', '/manifest.json');
      }
      document.title = 'Oriyelle.com — Curated Fashion & Clothing Store';
      appleTitle?.setAttribute('content', 'Oriyelle');
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseSellerRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const syncAccountFields = useCallback((profile: SellerProfile) => {
    setAccShopName(profile.shopName);
    setAccOwnerName(profile.ownerName);
    setAccPhone(profile.phone);
    setAccCurrentPin('');
    setAccPickupLabel(profile.pickupLocationLabel);
    if (profile.pickupLocationSelection) {
      setAccThanaId(profile.pickupLocationSelection.thanaId);
      setAccUnionId(profile.pickupLocationSelection.unionId);
    }
  }, []);

  const loadAllSellerData = useCallback(async () => {
    setLoadingView(true);
    setPortalError(null);
    try {
      const [dashRes, prodsRes, ordersRes, txRes] = await Promise.all([
        fetchSellerDashboardApi(),
        fetchSellerProductsApi(),
        fetchSellerOrdersApi(),
        fetchSellerTransactionsApi(),
      ]);
      setSeller(dashRes.seller);
      saveCachedMerchantProfile(dashRes.seller);
      syncAccountFields(dashRes.seller);
      setDashboard(dashRes.summary);
      setPendingCount(dashRes.summary.orders.pending);
      setCommissionRate(dashRes.summary.commissionRate);
      if (dashRes.summary.categories?.length) {
        setCategories(dashRes.summary.categories);
      }
      setProducts(prodsRes);
      setOrderItems(ordersRes);
      setTransactions(txRes);
    } catch (err) {
      const e = err as Error & {status?: number};
      if (e.status === 401 || e.status === 403) {
        clearCachedMerchantProfile();
        setSeller(null);
        navigate({view: 'login'}, true);
        return;
      }
      setPortalError(
        err instanceof Error ? err.message : 'তথ্য লোড করা যায়নি।',
      );
    } finally {
      setLoadingView(false);
    }
  }, [navigate, syncAccountFields]);

  // Verify real HTTP-only server session on boot
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const res = await sellerMeApi();
        if (!active) return;
        setSeller(res.seller);
        saveCachedMerchantProfile(res.seller);
        setCommissionRate(res.commissionRate);
        if (res.categories?.length) setCategories(res.categories);
        syncAccountFields(res.seller);
        const current = parseSellerRoute(window.location.pathname);
        if (current.view === 'login' || current.view === 'register') {
          navigate({view: 'dashboard'}, true);
        }
      } catch (err) {
        if (!active) return;
        const e = err as Error & {status?: number};
        const isExplicitAuthReject = e?.status === 401 || e?.status === 403;
        // Keep cached merchant session intact on transient offline/network errors;
        // only clear & redirect on explicit server 401/403 or when no local cache exists.
        if (isExplicitAuthReject || !loadCachedMerchantProfile()) {
          clearCachedMerchantProfile();
          setSeller(null);
          const current = parseSellerRoute(window.location.pathname);
          if (current.view !== 'register') {
            navigate({view: 'login'}, true);
          }
        }
      } finally {
        if (active) setAuthChecking(false);
      }
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, [navigate, syncAccountFields]);

  // Load isolated seller records after login
  useEffect(() => {
    if (seller && !authChecking) {
      void loadAllSellerData();
    }
  }, [seller?.sellerId, authChecking]); // eslint-disable-line react-hooks/exhaustive-deps

  // Secure 15-second live polling for Pending Orders red badge (pauses when tab is hidden)
  useEffect(() => {
    if (!seller || authChecking) return;

    let cancelled = false;
    const pollPendingCount = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const count = await fetchSellerPendingOrderCountApi();
        if (!cancelled) {
          setPendingCount(count);
        }
      } catch (err) {
        const e = err as Error & {status?: number};
        if (e.status === 401 || e.status === 403) {
          if (!cancelled) {
            clearCachedMerchantProfile();
            setSeller(null);
            navigate({view: 'login'}, true);
          }
        }
      }
    };

    const intervalId = window.setInterval(() => {
      void pollPendingCount();
    }, 15000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void pollPendingCount();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [seller?.sellerId, authChecking, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load single product for /seller/products/edit/:id (strict server ownership check)
  useEffect(() => {
    if (route.view !== 'product-edit' || !seller) {
      if (route.view !== 'product-edit') setEditingProduct(null);
      return;
    }
    const existing = products.find((p) => p.id === route.productId);
    if (existing) {
      setEditingProduct(existing);
      return;
    }
    let active = true;
    setLoadingView(true);
    fetchSellerProductByIdApi(route.productId)
      .then((prod) => {
        if (active) setEditingProduct(prod);
      })
      .catch((err) => {
        if (active) {
          setPortalError(
            err instanceof Error
              ? err.message
              : 'পণ্যটি খুঁজে পাওয়া যায়নি বা দেখার অনুমতি নেই।',
          );
          navigate({view: 'shop'}, true);
        }
      })
      .finally(() => {
        if (active) setLoadingView(false);
      });
    return () => {
      active = false;
    };
  }, [route, seller, products, navigate]);

  const handleAuthenticated = (nextSeller: SellerProfile) => {
    saveCachedMerchantProfile(nextSeller);
    setSeller(nextSeller);
    syncAccountFields(nextSeller);
    navigate({view: 'dashboard'}, true);
    showToast(
      isBn
        ? `স্বাগতম, ${nextSeller.shopName}!`
        : `Welcome, ${nextSeller.shopName}!`,
    );
  };

  const handleLogout = async () => {
    try {
      await sellerLogoutApi();
    } catch {
      // Clear client state even if request fails
    }
    clearCachedMerchantProfile();
    void clearFullProductDraft();
    setSeller(null);
    setDashboard(null);
    setProducts([]);
    setOrderItems([]);
    setTransactions([]);
    setPendingCount(0);
    setSelectedOrderItem(null);
    navigate({view: 'login'}, true);
  };

  const handleToggleStock = async (item: ClothingItem) => {
    const nextInStock = item.availability !== 'Available';
    const prevAvailability = item.availability;
    const prevStockStatus = item.stockStatus;

    // Optimistic instant feedback synced with server
    setBusyId(item.id);
    setProducts((prev) =>
      prev.map((p) =>
        p.id === item.id
          ? {
              ...p,
              availability: nextInStock ? 'Available' : 'Out of Stock',
              stockStatus: nextInStock ? 'Available' : 'Sold Out',
            }
          : p,
      ),
    );
    try {
      const updated = await updateSellerProductApi(item.id, {
        inStock: nextInStock,
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      showToast(
        nextInStock
          ? isBn
            ? 'স্টক চালু হয়েছে (In Stock)'
            : 'Marked as In Stock'
          : isBn
            ? 'স্টক বন্ধ করা হয়েছে (Sold Out)'
            : 'Marked as Sold Out',
      );
    } catch (err) {
      // Roll back if server rejected
      setProducts((prev) =>
        prev.map((p) =>
          p.id === item.id
            ? {
                ...p,
                availability: prevAvailability,
                stockStatus: prevStockStatus,
              }
            : p,
        ),
      );
      setPortalError(
        err instanceof Error ? err.message : 'স্টক আপডেট করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteProduct = async (item: ClothingItem) => {
    setBusyId(item.id);
    try {
      await archiveSellerProductApi(item.id);
      setProducts((prev) =>
        prev.map((p) =>
          p.id === item.id
            ? {
                ...p,
                publicationStatus: 'archived',
                availability: 'Out of Stock',
                stockStatus: 'Sold Out',
              }
            : p,
        ),
      );
      setConfirmDelete(null);
      showToast(
        isBn
          ? 'পণ্যটি স্টোর থেকে সরানো হয়েছে (পুরোনো অর্ডার সুরক্ষিত)।'
          : 'Product removed from store. Past orders preserved.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'পণ্যটি সরানো যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreProduct = async (item: ClothingItem) => {
    setBusyId(item.id);
    try {
      const updated = await updateSellerProductApi(item.id, {
        publicationStatus: 'active',
        inStock: true,
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      showToast(
        isBn ? 'পণ্যটি আবার স্টোরে চালু হয়েছে।' : 'Product restored to store.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'পণ্য রিস্টোর করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceOrderStatus = async (
    orderItem: SellerOrderItem,
    nextStatus: Exclude<FulfillmentStatus, 'Cancelled'>,
  ) => {
    setBusyId(orderItem.id);
    try {
      const updated = await updateSellerOrderStatusApi(
        orderItem.id,
        nextStatus,
      );
      setOrderItems((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o)),
      );
      setSelectedOrderItem((prev) => (prev?.id === updated.id ? updated : prev));
      if (orderItem.fulfillmentStatus === 'Pending') {
        setPendingCount((c) => Math.max(0, c - 1));
      }
      void loadAllSellerData();
      showToast(
        isBn
          ? `অর্ডার আপডেট হয়েছে: ${nextStatus}`
          : `Order updated to ${nextStatus}`,
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'স্ট্যাটাস আপডেট করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const phoneChanged = seller
    ? normalizeBdPhone(accPhone) !== seller.phone && accPhone.trim().length > 0
    : false;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seller) return;
    setPortalError(null);

    if (!accShopName.trim() || !accOwnerName.trim()) {
      setPortalError(
        isBn
          ? 'শপের নাম ও মালিকের নাম ফাঁকা রাখা যাবে না।'
          : 'Shop name and owner name are required.',
      );
      return;
    }

    const nextNormalizedPhone = normalizeBdPhone(accPhone);
    if (!isValidBdPhone(nextNormalizedPhone)) {
      setPortalError(
        isBn
          ? 'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit WhatsApp mobile number.',
      );
      return;
    }

    if (nextNormalizedPhone !== seller.phone && !accCurrentPin.trim()) {
      setPortalError(
        isBn
          ? 'মোবাইল নম্বর পরিবর্তন করতে বর্তমান PIN / পাসওয়ার্ড লিখুন।'
          : 'Enter your current PIN or password to change your WhatsApp number.',
      );
      return;
    }

    setSavingProfile(true);
    try {
      const selection = {
        districtId: DEFAULT_DISTRICT_ID,
        thanaId: accThanaId,
        unionId: accUnionId,
      };
      const resolved = resolveGazipurLocation(selection);
      const updated = await updateSellerProfileApi({
        shopName: accShopName.trim(),
        ownerName: accOwnerName.trim(),
        phone:
          nextNormalizedPhone !== seller.phone ? nextNormalizedPhone : undefined,
        currentPin:
          nextNormalizedPhone !== seller.phone
            ? accCurrentPin.trim()
            : undefined,
        pickupLocationLabel:
          accPickupLabel.trim() || formatLocationLabel(selection, 'en'),
        pickupCoords: resolved.union.coords,
        pickupLocationSelection: selection,
      });
      saveCachedMerchantProfile(updated);
      setSeller(updated);
      syncAccountFields(updated);
      showToast(
        isBn ? 'শপ প্রোফাইল আপডেট হয়েছে।' : 'Shop profile updated.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'প্রোফাইল সেভ করা যায়নি।',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p) =>
      catalogFilter === 'archived'
        ? p.publicationStatus === 'archived'
        : p.publicationStatus !== 'archived',
    );
  }, [products, catalogFilter]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'ALL') return orderItems;
    return orderItems.filter((o) => o.fulfillmentStatus === orderFilter);
  }, [orderItems, orderFilter]);

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <img
          src={OFFICIAL_LOGO_URL}
          alt="Oriyelle.com"
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-xl object-cover border border-[#E2E8F0] bg-white shadow-sm"
        />
        <Loader2 className="w-5 h-5 animate-spin text-[#059669]" />
        <p className="text-xs font-medium text-[#475569]">
          {isBn
            ? 'Oriyelle Merchant সেশন যাচাই হচ্ছে...'
            : 'Verifying your Oriyelle Merchant session...'}
        </p>
      </div>
    );
  }

  if (!seller) {
    return (
      <SellerAuthView
        mode={route.view === 'register' ? 'register' : 'login'}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
        onSwitchMode={(nextMode) =>
          navigate({view: nextMode === 'register' ? 'register' : 'login'})
        }
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const district = DELIVERY_DISTRICTS[0];
  const selectedThana =
    district.thanas.find((t) => t.id === accThanaId) ?? district.thanas[0];

  const activeDockTab =
    route.view === 'shop' ||
    route.view === 'ledger' ||
    route.view === 'profile'
      ? 'shop'
      : 'home';

  const hideBottomDock =
    route.view === 'product-new' || route.view === 'product-edit';

  const activeProductsCount = products.filter(
    (p) => p.publicationStatus !== 'archived',
  ).length;
  const archivedProductsCount = products.filter(
    (p) => p.publicationStatus === 'archived',
  ).length;

  const isInnerRoute =
    route.view === 'product-new' ||
    route.view === 'product-edit' ||
    route.view === 'ledger' ||
    route.view === 'profile';

  const handleHeaderBack = () => {
    if (route.view === 'product-new') {
      void clearFullProductDraft();
    }
    navigate({view: 'shop'});
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      {/* Compact Deep Slate Navy Enterprise Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-[#1E293B] shadow-sm">
        <div className="max-w-5xl mx-auto px-4 h-[52px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {isInnerRoute && (
              <button
                type="button"
                onClick={handleHeaderBack}
                aria-label={isBn ? 'পিছনে যান' : 'Back'}
                className="min-w-[36px] min-h-[36px] -ml-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-[#1E293B] flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({view: 'dashboard'})}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <img
                src={OFFICIAL_LOGO_URL}
                alt="Oriyelle.com"
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-md object-cover bg-white shrink-0"
              />
              <span className="text-sm font-bold tracking-tight text-white truncate whitespace-nowrap">
                Oriyelle Merchant
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-lg bg-[#1E293B] border border-slate-700 hover:bg-slate-800 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{isBn ? 'EN | বাং' : 'BN | EN'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAllSellerData()}
              aria-label={isBn ? 'রিফ্রেশ করুন' : 'Sync / Refresh'}
              className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[#1E293B] text-slate-200 hover:text-white flex items-center justify-center transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingView ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 pt-4 ${
          hideBottomDock ? 'pb-8' : 'pb-28 md:pb-24'
        } space-y-4`}
      >
        {portalError && (
          <div
            role="alert"
            className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 flex items-center justify-between gap-3"
          >
            <span className="leading-relaxed">{portalError}</span>
            <button
              type="button"
              onClick={() => setPortalError(null)}
              className="font-bold underline shrink-0 min-h-[32px] px-1"
            >
              {isBn ? 'বন্ধ' : 'Close'}
            </button>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            1. HOME DASHBOARD (/seller/dashboard)
           ════════════════════════════════════════════════════════════════ */}
        {route.view === 'dashboard' && (
          <div className="space-y-4">
            {/* Compact Shop Identity Strip */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="text-base font-bold text-[#0F172A] truncate">
                  {seller.shopName}
                </h1>
              </div>
              <button
                type="button"
                onClick={() => navigate({view: 'product-new'})}
                className="min-h-[36px] px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isBn ? 'পণ্য যোগ করুন' : 'Add Product'}</span>
              </button>
            </div>

            {/* 4 Crisp Enterprise Summary Cards */}
            <section
              aria-label="Shop summary"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-[#64748B]">
                  {isBn ? 'মোট অর্ডার' : 'Total Orders'}
                </p>
                <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                  {dashboard?.orders.total ?? 0}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {isBn ? 'পেন্ডিং:' : 'Pending:'}{' '}
                  <span className="font-semibold text-[#D97706]">
                    {pendingCount}
                  </span>
                </p>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-[#64748B]">
                  {isBn ? 'মোট বিক্রি (৳)' : 'Gross Sales ৳'}
                </p>
                <p className="font-mono text-2xl font-bold text-[#0F172A] tabular-nums">
                  {formatBdt(dashboard?.grossSales ?? 0)}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {isBn
                    ? `ডেলিভারড: ${dashboard?.orders.delivered ?? 0}টি`
                    : `Delivered: ${dashboard?.orders.delivered ?? 0}`}
                </p>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-[#64748B]">
                  {isBn ? 'কমিশন কর্তন (৳)' : 'Commission ৳'}
                </p>
                <p className="font-mono text-2xl font-bold text-[#DC2626] tabular-nums">
                  {formatBdt(dashboard?.totalCommission ?? 0)}
                </p>
                <p className="text-[11px] text-[#64748B] tabular-nums">
                  {Math.round(commissionRate * 100)}% {isBn ? 'রেট' : 'rate'}
                </p>
              </div>

              <div className="bg-[#0F172A] border border-[#0F172A] rounded-xl p-3.5 space-y-1 text-white">
                <p className="text-[11px] font-semibold text-slate-300">
                  {isBn ? 'নেট প্রাপ্য (৳)' : 'Net Payable ৳'}
                </p>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  {formatBdt(dashboard?.netPayable ?? 0)}
                </p>
                <p className="text-[11px] text-slate-300 tabular-nums">
                  {isBn ? 'পরিশোধিত:' : 'Paid:'}{' '}
                  {formatBdt(dashboard?.paidSettlement ?? 0)}
                </p>
              </div>
            </section>

            {/* Incoming Orders Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  {isBn ? 'আসা অর্ডারসমূহ' : 'Incoming Orders'}
                </h2>
                <span className="text-xs text-[#64748B] font-mono tabular-nums">
                  {filteredOrders.length} {isBn ? 'টি' : 'items'}
                </span>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                {[
                  {key: 'ALL', label: isBn ? 'সব' : 'All'},
                  {key: 'Pending', label: 'Pending'},
                  {key: 'Packed', label: 'Packed'},
                  {key: 'Handed to Rider', label: 'Rider'},
                  {key: 'Delivered', label: 'Delivered'},
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setOrderFilter(tab.key)}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                      orderFilter === tab.key
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#475569] border-[#E2E8F0] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center space-y-2">
                  <ShoppingBag className="w-9 h-9 text-[#D1D5DB] mx-auto" />
                  <p className="text-sm font-semibold text-[#374151]">
                    {isBn
                      ? 'এই তালিকায় এখনো কোনো অর্ডার নেই'
                      : 'No orders in this view yet'}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {isBn
                      ? 'নতুন অর্ডার এলে নিচের হোম আইকনে লাল ব্যাজ দেখাবে।'
                      : 'New orders will show a red badge on the Home icon.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredOrders.map((item) => {
                    const nextStatus = NEXT_STATUS_MAP[item.fulfillmentStatus];
                    return (
                      <article
                        key={item.id}
                        className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-[#1C1E21]">
                              {item.orderNumber}
                            </span>
                            <span className="text-[#D1D5DB] mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[#6B7280]">
                              {formatDateTime(item.createdAt)}
                            </span>
                          </div>
                          <span
                            className={`font-bold whitespace-nowrap shrink-0 ${getStatusTextClass(
                              item.fulfillmentStatus,
                            )}`}
                          >
                            {item.fulfillmentStatus}
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          {item.productImageUrl ? (
                            <img
                              src={item.productImageUrl}
                              alt={item.productName}
                              referrerPolicy="no-referrer"
                              className="w-16 h-16 rounded-xl object-cover bg-[#F3F4F6] border border-[#E5E7EB] shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                              <Package className="w-5 h-5 text-[#9CA3AF]" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-sm font-bold text-[#1C1E21] line-clamp-1">
                              {item.productName}
                            </p>
                            <p className="text-xs text-[#6B7280] truncate">
                              {item.customerName}
                              <span aria-hidden="true"> · </span>
                              {isBn ? 'পরিমাণ:' : 'Qty:'} {item.quantity}
                            </p>
                            <p className="font-mono text-sm font-bold text-[#1C1E21] tabular-nums">
                              {formatBdt(item.grossAmount)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderItem(item)}
                            className="min-h-[42px] px-3.5 rounded-xl border border-[#D1D5DB] text-xs font-semibold text-[#1C1E21] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap"
                          >
                            {isBn ? 'বিস্তারিত' : 'Order Details'}
                          </button>

                          {nextStatus && (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                void handleAdvanceOrderStatus(item, nextStatus)
                              }
                              className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
                            >
                              {busyId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>{nextStatus}</span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            2. MY SHOP (/seller/shop) — WhatsApp Business Catalog Style
           ════════════════════════════════════════════════════════════════ */}
        {route.view === 'shop' && (
          <div className="space-y-4">
            {/* Top Action Links: Transaction Ledger, Shop Profile, Logout */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => navigate({view: 'ledger'})}
                className="min-h-[46px] px-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0F172A] text-[#0F172A] text-xs font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors"
              >
                <ReceiptText className="w-4 h-4 text-[#059669] shrink-0" />
                <span className="truncate">
                  {isBn ? 'লেনদেন লেজার' : 'Ledger'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate({view: 'profile'})}
                className="min-h-[46px] px-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0F172A] text-[#0F172A] text-xs font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors"
              >
                <User className="w-4 h-4 text-[#0F172A] shrink-0" />
                <span className="truncate">
                  {isBn ? 'শপ প্রোফাইল' : 'Profile'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="min-h-[46px] px-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#DC2626] hover:bg-[#FEF2F2] text-[#DC2626] text-xs font-semibold inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isBn ? 'লগআউট' : 'Logout'}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <h1 className="text-base font-bold text-[#0F172A]">
                {isBn ? 'আমার ক্যাটালগ' : 'My Shop Catalog'}
              </h1>

              <div className="inline-flex bg-white border border-[#E2E8F0] rounded-lg p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setCatalogFilter('active')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    catalogFilter === 'active'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {isBn ? 'সক্রিয়' : 'Active'} ({activeProductsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogFilter('archived')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    catalogFilter === 'archived'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {isBn ? 'আর্কাইভ' : 'Archived'} ({archivedProductsCount})
                </button>
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center space-y-4">
                <Package className="w-10 h-10 text-[#D1D5DB] mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#1C1E21]">
                    {catalogFilter === 'archived'
                      ? isBn
                        ? 'কোনো আর্কাইভ করা পণ্য নেই'
                        : 'No archived items'
                      : isBn
                        ? 'আপনার শপে এখনো কোনো পণ্য নেই'
                        : 'Your catalog is empty'}
                  </p>
                  {catalogFilter === 'active' && (
                    <p className="text-xs text-[#6B7280]">
                      {isBn
                        ? 'প্রথম পণ্য যোগ করলেই তা সরাসরি Oriyelle.com-এ দেখা যাবে।'
                        : 'Add your first product to start selling on Oriyelle.com.'}
                    </p>
                  )}
                </div>
                {catalogFilter === 'active' && (
                  <button
                    type="button"
                    onClick={() => navigate({view: 'product-new'})}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {isBn
                        ? '+ Add Your First Product'
                        : 'Add Your First Product'}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white border border-[#E5E7EB] rounded-2xl divide-y divide-[#F3F4F6] overflow-hidden">
                {filteredProducts.map((item) => {
                  const isAvailable = item.availability === 'Available';
                  const isArchived = item.publicationStatus === 'archived';
                  const thumb = item.images?.[0] || item.imageUrl;
                  const discountPct = getDiscountPercent(
                    item.price,
                    item.originalPrice,
                  );

                  return (
                    <article
                      key={item.id}
                      className="p-3.5 sm:p-4 flex gap-3.5 items-start"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className={`w-20 h-20 rounded-xl object-cover bg-[#F3F4F6] border border-[#E5E7EB] shrink-0 ${
                            !isAvailable || isArchived ? 'opacity-60' : ''
                          }`}
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                          <Package className="w-6 h-6 text-[#9CA3AF]" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1C1E21] line-clamp-1">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-[#6B7280] truncate">
                              {isBn
                                ? item.category
                                : localizeCategory(item.category, 'en')}
                              {item.limitedStock && !isArchived && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-semibold text-[#B45309]">
                                    Limited Stock
                                  </span>
                                </>
                              )}
                              {item.sellerSponsoredFreeDelivery && !isArchived && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="font-semibold text-[#059669]">
                                    Free Delivery
                                  </span>
                                </>
                              )}
                            </p>
                          </div>

                          {/* Instant In-Stock Toggle Switch */}
                          {!isArchived && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isAvailable}
                              aria-label={
                                isAvailable
                                  ? `Mark ${item.name} Sold Out`
                                  : `Mark ${item.name} In Stock`
                              }
                              disabled={busyId === item.id}
                              onClick={() => void handleToggleStock(item)}
                              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${
                                isAvailable ? 'bg-[#059669]' : 'bg-[#D1D5DB]'
                              }`}
                            >
                              <span
                                className={`block w-4 h-4 rounded-full bg-white shadow transform transition-transform ${
                                  isAvailable ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          )}
                        </div>

                        {/* Price + Regular Price + % OFF + Stock text */}
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-mono font-bold text-[#1C1E21] tabular-nums">
                            {formatBdt(item.price)}
                          </span>
                          {discountPct > 0 && item.originalPrice && (
                            <>
                              <span className="font-mono text-[#6B7280] line-through tabular-nums">
                                {formatBdt(item.originalPrice)}
                              </span>
                              <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                                {formatDiscountLabel(discountPct, lang)}
                              </span>
                            </>
                          )}
                          <span className="text-[#D1D5DB]" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`font-semibold ${
                              isArchived
                                ? 'text-[#6B7280]'
                                : isAvailable
                                  ? 'text-[#059669]'
                                  : 'text-[#DC2626]'
                            }`}
                          >
                            {isArchived
                              ? isBn
                                ? 'আর্কাইভড'
                                : 'Archived'
                              : isAvailable
                                ? isBn
                                  ? 'In Stock'
                                  : 'In Stock'
                                : 'Sold Out'}
                          </span>
                        </div>

                        {/* Quick Controls: Edit & Delete */}
                        <div className="flex items-center gap-2 pt-1">
                          {!isArchived ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct(item);
                                  navigate({
                                    view: 'product-edit',
                                    productId: item.id,
                                  });
                                }}
                                className="min-h-[38px] px-3.5 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>{isBn ? 'এডিট' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(item)}
                                className="min-h-[38px] px-3 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => void handleRestoreProduct(item)}
                              className="min-h-[38px] px-3.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>
                                {isBn ? 'আবার চালু করুন' : 'Restore'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            3. ADD / EDIT ITEM (Floating + Button)
           ════════════════════════════════════════════════════════════════ */}
        {(route.view === 'product-new' || route.view === 'product-edit') && (
          <SellerProductForm
            lang={lang}
            shopName={seller.shopName}
            commissionRate={commissionRate}
            categories={categories}
            editingProduct={
              route.view === 'product-edit' ? editingProduct : null
            }
            onCancel={() => navigate({view: 'shop'})}
            onSaved={(saved, isNew) => {
              setProducts((prev) =>
                isNew
                  ? [saved, ...prev]
                  : prev.map((p) => (p.id === saved.id ? saved : p)),
              );
              void loadAllSellerData();
              showToast(
                isNew
                  ? isBn
                    ? 'পণ্য সফলভাবে স্টোরে পাবলিশ হয়েছে!'
                    : 'Published to Oriyelle.com!'
                  : isBn
                    ? 'পণ্যের পরিবর্তন সেভ হয়েছে!'
                    : 'Changes saved!',
              );
              navigate({view: 'shop'});
            }}
          />
        )}

        {/* ════════════════════════════════════════════════════════════════
            4. TRANSACTION LEDGER (/seller/ledger)
           ════════════════════════════════════════════════════════════════ */}
        {route.view === 'ledger' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-base font-bold text-[#0F172A]">
                {isBn ? 'লেনদেন লেজার' : 'Transaction Ledger'}
              </h1>
              <p className="text-xs text-[#64748B]">
                {isBn
                  ? 'সার্ভার-ভিত্তিক রিড-অনলি আর্থিক বিবরণী'
                  : 'Verified earnings statement'}
              </p>
            </div>

            {orderItems.length === 0 && transactions.length === 0 ? (
              <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center text-xs text-[#6B7280]">
                {isBn
                  ? 'এখনো কোনো লেনদেন রেকর্ড হয়নি।'
                  : 'No financial transactions recorded yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                {orderItems.map((oi) => {
                  const netAfterSubsidy = Math.max(
                    0,
                    oi.netPayable - oi.sellerDeliverySubsidy,
                  );
                  return (
                    <div
                      key={oi.id}
                      className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-[#F3F4F6] pb-2">
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-[#1C1E21] truncate">
                            {oi.orderNumber}
                          </p>
                          <p className="text-[11px] text-[#6B7280] font-mono truncate">
                            TXN: {oi.id.slice(0, 10).toUpperCase()}
                            <span aria-hidden="true"> · </span>
                            {formatDateShort(oi.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`font-bold uppercase text-[11px] whitespace-nowrap ${
                            oi.settlementStatus === 'paid'
                              ? 'text-[#059669]'
                              : oi.fulfillmentStatus === 'Cancelled'
                                ? 'text-[#DC2626]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {oi.fulfillmentStatus === 'Cancelled'
                            ? 'Cancelled'
                            : oi.settlementStatus}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-y-1.5 text-[12px]">
                        <span className="text-[#6B7280]">
                          {isBn ? 'বিক্রয় মূল্য' : 'Product Sales'}
                        </span>
                        <span className="text-right font-mono font-semibold tabular-nums text-[#1C1E21]">
                          {formatBdt(oi.grossAmount)}
                        </span>

                        <span className="text-[#6B7280]">
                          {isBn
                            ? `কমিশন (${Math.round(oi.commissionRateSnapshot * 100)}%)`
                            : `Commission (${Math.round(oi.commissionRateSnapshot * 100)}%)`}
                        </span>
                        <span className="text-right font-mono font-semibold tabular-nums text-[#B91C1C]">
                          -{formatBdt(oi.commissionAmount)}
                        </span>

                        {oi.sellerDeliverySubsidy > 0 && (
                          <>
                            <span className="text-[#6B7280]">
                              {isBn
                                ? 'সেলার ডেলিভারি ছাড়'
                                : 'Seller Delivery Discount'}
                            </span>
                            <span className="text-right font-mono font-semibold tabular-nums text-[#B45309]">
                              -{formatBdt(oi.sellerDeliverySubsidy)}
                            </span>
                          </>
                        )}

                        <span className="font-bold text-[#065F46] pt-1.5 border-t border-[#F3F4F6]">
                          {isBn ? 'নেট প্রাপ্য' : 'Net Payable'}
                        </span>
                        <span className="text-right font-mono font-bold tabular-nums text-[#065F46] pt-1.5 border-t border-[#F3F4F6]">
                          {oi.fulfillmentStatus === 'Cancelled'
                            ? formatBdt(0)
                            : formatBdt(netAfterSubsidy)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            5. SHOP PROFILE (/seller/profile)
           ════════════════════════════════════════════════════════════════ */}
        {route.view === 'profile' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-base font-bold text-[#0F172A]">
                {isBn ? 'শপ প্রোফাইল' : 'Shop Profile'}
              </h1>
              <p className="text-xs text-[#64748B]">
                {isBn
                  ? 'আপনার দোকানের তথ্য ও পিকআপ ঠিকানা'
                  : 'Manage your shop details and pickup location'}
              </p>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1C1E21]">
                    {isBn ? 'শপের নাম' : 'Shop Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={accShopName}
                    onChange={(e) => setAccShopName(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 text-sm border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#1C1E21]">
                    {isBn ? 'মালিকের নাম' : 'Owner Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={accOwnerName}
                    onChange={(e) => setAccOwnerName(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 text-sm border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#1C1E21] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#6B7280]" />
                  <span>
                    {isBn ? 'WhatsApp মোবাইল নম্বর (১১ ডিজিট)' : 'WhatsApp Mobile Number (11 digits)'}
                  </span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={14}
                  required
                  value={accPhone}
                  onChange={(e) => setAccPhone(toEnglishDigits(e.target.value))}
                  className="w-full min-h-[46px] px-3.5 text-sm font-mono border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                />
                {phoneChanged && (
                  <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 space-y-2 mt-2">
                    <p className="text-[11px] font-semibold text-[#92400E]">
                      {isBn
                        ? 'নিরাপত্তার জন্য মোবাইল নম্বর পরিবর্তনে আপনার বর্তমান PIN / পাসওয়ার্ড দিন।'
                        : 'For security, enter your current PIN or password to update your WhatsApp number.'}
                    </p>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#92400E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showCurrentPin ? 'text' : 'password'}
                        required
                        value={accCurrentPin}
                        onChange={(e) =>
                          setAccCurrentPin(toEnglishDigits(e.target.value))
                        }
                        placeholder={
                          isBn ? 'বর্তমান PIN / পাসওয়ার্ড' : 'Current PIN / Password'
                        }
                        className="w-full min-h-[44px] pl-9 pr-11 text-sm bg-white border border-[#FCD34D] rounded-xl focus:border-[#059669] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPin((v) => !v)}
                        aria-label="Toggle PIN visibility"
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#92400E]"
                      >
                        {showCurrentPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#1C1E21] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#059669]" />
                  <span>
                    {isBn ? 'শপ পিকআপ লোকেশন' : 'Shop Pickup Location'}
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={accThanaId}
                    onChange={(e) => {
                      const next = e.target.value;
                      setAccThanaId(next);
                      const m = district.thanas.find((t) => t.id === next);
                      if (m?.unions[0]) setAccUnionId(m.unions[0].id);
                    }}
                    className="min-h-[44px] px-2.5 text-xs border border-[#D1D5DB] rounded-xl bg-white"
                  >
                    {district.thanas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isBn ? t.nameBn : t.nameEn}
                      </option>
                    ))}
                  </select>
                  <select
                    value={accUnionId}
                    onChange={(e) => setAccUnionId(e.target.value)}
                    className="min-h-[44px] px-2.5 text-xs border border-[#D1D5DB] rounded-xl bg-white"
                  >
                    {selectedThana.unions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {isBn ? u.nameBn : u.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={accPickupLabel}
                  onChange={(e) => setAccPickupLabel(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 text-sm border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full sm:w-auto min-h-[46px] px-6 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
              >
                {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'পরিবর্তন সেভ করুন' : 'Save Changes'}</span>
              </button>
            </form>

            <SellerPWAInstallButton lang={lang} />

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[48px] rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#DC2626] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{isBn ? 'লগআউট করুন' : 'Log Out'}</span>
            </button>
          </div>
        )}
      </main>

      {/* Order Details Modal / Bottom Sheet */}
      {selectedOrderItem && (
        <SellerOrderDetailModal
          orderItem={selectedOrderItem}
          lang={lang}
          busy={busyId === selectedOrderItem.id}
          nextStatus={NEXT_STATUS_MAP[selectedOrderItem.fulfillmentStatus]}
          onClose={() => setSelectedOrderItem(null)}
          onAdvance={(item, nextStatus) =>
            void handleAdvanceOrderStatus(item, nextStatus)
          }
        />
      )}

      {/* Safe Delete / Archive Confirmation Dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-4 shadow-2xl">
            <h2 className="text-base font-extrabold text-[#1C1E21]">
              {isBn ? 'পণ্যটি মুছে ফেলবেন?' : 'Delete this product?'}
            </h2>
            <p className="text-xs text-[#6B7280] leading-relaxed">
              {isBn
                ? `"${confirmDelete.name}" স্টোর থেকে সরে যাবে, তবে আপনার পুরোনো অর্ডার ও লেনদেন হিস্টোরি সম্পূর্ণ নিরাপদ থাকবে।`
                : `"${confirmDelete.name}" will be safely archived and removed from the storefront. Historical orders remain intact.`}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[#D1D5DB] text-xs font-semibold text-[#374151]"
              >
                {isBn ? 'না' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => void handleDeleteProduct(confirmDelete)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                {busyId === confirmDelete.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{isBn ? 'হ্যাঁ, মুছুন' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-[#1C1E21] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* TikTok-Style Three-Button Bottom Navigation (centered dock on desktop) */}
      {!hideBottomDock && (
        <SellerBottomDock
          activeTab={activeDockTab}
          pendingCount={pendingCount}
          lang={lang}
          onGoHome={() => navigate({view: 'dashboard'})}
          onCreateItem={() => navigate({view: 'product-new'})}
          onGoShop={() => navigate({view: 'shop'})}
        />
      )}
    </div>
  );
}
