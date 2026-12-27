import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Languages,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Truck,
  User,
  Wallet,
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
  fetchSellerProductByIdApi,
  fetchSellerProductsApi,
  fetchSellerTransactionsApi,
  sellerLogoutApi,
  sellerMeApi,
  updateSellerOrderStatusApi,
  updateSellerProductApi,
  updateSellerProfileApi,
} from '../../services/sellerApi';
import {formatBdt} from '../../utils/imageUtils';
import {localizeCategory} from '../../i18n/catalogText';
import {SellerAuthView} from './SellerAuthView';
import {SellerProductForm} from './SellerProductForm';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';

type SellerRoute =
  | {view: 'login'}
  | {view: 'register'}
  | {view: 'dashboard'}
  | {view: 'products'}
  | {view: 'product-new'}
  | {view: 'product-edit'; productId: string}
  | {view: 'orders'}
  | {view: 'account'};

function parseSellerRoute(pathname: string): SellerRoute {
  const clean = pathname.replace(/\/+$/, '') || '/seller';
  if (clean === '/seller/login') return {view: 'login'};
  if (clean === '/seller/register') return {view: 'register'};
  if (clean === '/seller/dashboard') return {view: 'dashboard'};
  if (clean === '/seller/products') return {view: 'products'};
  if (clean === '/seller/products/new') return {view: 'product-new'};
  if (clean.startsWith('/seller/products/edit/')) {
    const productId = decodeURIComponent(
      clean.slice('/seller/products/edit/'.length),
    );
    if (productId) return {view: 'product-edit', productId};
  }
  if (clean === '/seller/orders') return {view: 'orders'};
  if (clean === '/seller/account') return {view: 'account'};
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
    case 'products':
      return '/seller/products';
    case 'product-new':
      return '/seller/products/new';
    case 'product-edit':
      return `/seller/products/edit/${encodeURIComponent(route.productId)}`;
    case 'orders':
      return '/seller/orders';
    case 'account':
      return '/seller/account';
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

function getStatusBadgeClass(status: FulfillmentStatus): string {
  switch (status) {
    case 'Pending':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Packed':
      return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'Handed to Rider':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Cancelled':
      return 'bg-red-50 text-red-700 border-red-200';
  }
}

function getStatusLabel(status: FulfillmentStatus, isBn: boolean): string {
  if (!isBn) return status;
  switch (status) {
    case 'Pending':
      return 'Pending (অপেক্ষমান)';
    case 'Packed':
      return 'Packed (প্যাকড)';
    case 'Handed to Rider':
      return 'Handed to Rider (রাইডারকে হস্তান্তর)';
    case 'Delivered':
      return 'Delivered (ডেলিভারড)';
    case 'Cancelled':
      return 'Cancelled (বাতিল)';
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

export function SellerPortal() {
  const [lang, setLang] = useState<Language>('bn');
  const isBn = lang === 'bn';

  const [route, setRoute] = useState<SellerRoute>(() =>
    parseSellerRoute(window.location.pathname),
  );
  const [authChecking, setAuthChecking] = useState(true);
  const [seller, setSeller] = useState<SellerProfile | null>(null);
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
  const [editingProduct, setEditingProduct] = useState<ClothingItem | null>(
    null,
  );

  const [loadingView, setLoadingView] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<ClothingItem | null>(
    null,
  );

  const [catalogFilter, setCatalogFilter] = useState<'active' | 'archived'>(
    'active',
  );
  const [orderFilter, setOrderFilter] = useState<string>('ALL');

  // Account editor state
  const [accShopName, setAccShopName] = useState('');
  const [accOwnerName, setAccOwnerName] = useState('');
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
    const prevHref = existingManifest?.getAttribute('href') || '/manifest.json';
    const created = !existingManifest;
    const link = existingManifest ?? document.createElement('link');
    link.setAttribute('rel', 'manifest');
    link.setAttribute('href', '/seller-manifest.json');
    if (created) {
      document.head.appendChild(link);
    }

    const prevTitle = document.title;
    document.title = 'Oriyelle Seller — Merchant Portal';

    const appleTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    const prevAppleTitle = appleTitle?.getAttribute('content') || 'Oriyelle';
    appleTitle?.setAttribute('content', 'Oriyelle Seller');

    return () => {
      if (created) {
        link.remove();
      } else {
        link.setAttribute('href', prevHref);
      }
      document.title = prevTitle;
      appleTitle?.setAttribute('content', prevAppleTitle);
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
      syncAccountFields(dashRes.seller);
      setDashboard(dashRes.summary);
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
        setCommissionRate(res.commissionRate);
        if (res.categories?.length) setCategories(res.categories);
        syncAccountFields(res.seller);
        const current = parseSellerRoute(window.location.pathname);
        if (current.view === 'login' || current.view === 'register') {
          navigate({view: 'dashboard'}, true);
        }
      } catch {
        if (!active) return;
        setSeller(null);
        const current = parseSellerRoute(window.location.pathname);
        if (current.view !== 'register') {
          navigate({view: 'login'}, true);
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
          navigate({view: 'products'}, true);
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
      // Clear local state regardless
    }
    setSeller(null);
    setDashboard(null);
    setProducts([]);
    setOrderItems([]);
    setTransactions([]);
    navigate({view: 'login'}, true);
  };

  const handleToggleStock = async (item: ClothingItem) => {
    const nextInStock = item.availability !== 'Available';
    setBusyId(item.id);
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
            ? 'স্টক চালু হয়েছে (Available)'
            : 'Marked as In Stock'
          : isBn
            ? 'স্টক বন্ধ করা হয়েছে (Sold Out)'
            : 'Marked as Sold Out',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'স্টক আপডেট করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleArchiveProduct = async (item: ClothingItem) => {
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
      setConfirmArchive(null);
      showToast(
        isBn
          ? 'পণ্যটি আর্কাইভ করা হয়েছে (পুরোনো অর্ডার নিরাপদ আছে)।'
          : 'Item archived. Historical order records remain safe.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error ? err.message : 'পণ্য আর্কাইভ করা যায়নি।',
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
        isBn ? 'পণ্যটি আবার স্টোরে চালু হয়েছে।' : 'Item restored to store.',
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
      void loadAllSellerData();
      showToast(
        isBn
          ? `অর্ডার স্ট্যাটাস আপডেট হয়েছে: ${getStatusLabel(nextStatus, true)}`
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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setPortalError(null);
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
        pickupLocationLabel:
          accPickupLabel.trim() || formatLocationLabel(selection, 'en'),
        pickupCoords: resolved.union.coords,
        pickupLocationSelection: selection,
      });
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
      <div className="min-h-screen bg-[#F6F7F8] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <img
          src={OFFICIAL_LOGO_URL}
          alt="Oriyelle Seller"
          className="w-12 h-12 rounded-full object-cover bg-white shadow-sm"
        />
        <Loader2 className="w-6 h-6 animate-spin text-[#059669]" />
        <p className="text-sm font-medium text-gray-600">
          {isBn
            ? 'Oriyelle Seller সেশন যাচাই হচ্ছে...'
            : 'Verifying your Seller session...'}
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

  const activeNavTab =
    route.view === 'products' ||
    route.view === 'product-new' ||
    route.view === 'product-edit'
      ? 'products'
      : route.view === 'orders'
        ? 'orders'
        : route.view === 'account'
          ? 'account'
          : 'dashboard';

  const hideBottomNav =
    route.view === 'product-new' || route.view === 'product-edit';

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-[#1C1E21] flex flex-col">
      {/* Independent Seller Portal Header */}
      <header className="sticky top-0 z-30 bg-[#1C1E21] text-white border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate({view: 'dashboard'})}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle Seller"
              className="w-8 h-8 rounded-full object-cover bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">
                {seller.shopName}
              </p>
              <p className="text-[10px] text-emerald-300 font-medium leading-tight truncate">
                Oriyelle Seller · {Math.round(commissionRate * 100)}% fee
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAllSellerData()}
              aria-label="Refresh"
              className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingView ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex items-center gap-1 px-2.5 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold transition-colors"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{isBn ? 'EN' : 'বাং'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 w-full max-w-4xl mx-auto px-4 pt-5 ${
          hideBottomNav ? 'pb-6' : 'pb-24'
        } space-y-5`}
      >
        {portalError && (
          <div
            role="alert"
            className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-2"
          >
            <span>{portalError}</span>
            <button
              type="button"
              onClick={() => setPortalError(null)}
              className="font-bold underline shrink-0"
            >
              {isBn ? 'বন্ধ' : 'Close'}
            </button>
          </div>
        )}

        {/* 1. DASHBOARD */}
        {route.view === 'dashboard' && (
          <div className="space-y-5">
            {/* Hero CTA Row */}
            <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#059669] uppercase tracking-wider">
                  {isBn ? 'সেলার ড্যাশবোর্ড' : 'Seller Dashboard'}
                </p>
                <h1 className="text-xl font-bold text-[#1C1E21]">
                  {seller.shopName}
                </h1>
                <p className="text-xs text-gray-500 mt-0.5">
                  {seller.pickupLocationLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({view: 'product-new'})}
                className="min-h-[48px] px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 shadow-sm transition-colors shrink-0"
              >
                <Plus className="w-5 h-5" />
                <span>{isBn ? '+ নতুন পণ্য যোগ করুন' : 'ADD NEW ITEM'}</span>
              </button>
            </div>

            {/* 4 Primary Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Card 1: Total Orders */}
              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500">
                    {isBn ? 'মোট অর্ডার' : 'Total Orders'}
                  </p>
                  <ShoppingBag className="w-4 h-4 text-[#1C1E21]" />
                </div>
                <p className="font-mono text-2xl font-bold text-[#1C1E21] tabular-nums">
                  {dashboard?.orders.total ?? 0}
                </p>
                <div className="grid grid-cols-2 gap-1 text-[10px] font-medium text-gray-600 pt-1 border-t border-gray-100">
                  <span>Pending: {dashboard?.orders.pending ?? 0}</span>
                  <span>Packed: {dashboard?.orders.packed ?? 0}</span>
                  <span>Rider: {dashboard?.orders.handedToRider ?? 0}</span>
                  <span className="text-[#059669] font-semibold">
                    Delivered: {dashboard?.orders.delivered ?? 0}
                  </span>
                </div>
              </div>

              {/* Card 2: Gross Sales */}
              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500">
                    {isBn ? 'মোট বিক্রি (Gross)' : 'Gross Sales'}
                  </p>
                  <Store className="w-4 h-4 text-blue-600" />
                </div>
                <p className="font-mono text-2xl font-bold text-[#1C1E21] tabular-nums">
                  {formatBdt(dashboard?.grossSales ?? 0)}
                </p>
                <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-100">
                  {isBn
                    ? `সক্রিয় পণ্য: ${dashboard?.productCounts.total ?? 0}টি`
                    : `Active items: ${dashboard?.productCounts.total ?? 0}`}
                </p>
              </div>

              {/* Card 3: Platform Commission */}
              <div className="bg-white border border-gray-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500">
                    {isBn ? 'প্ল্যাটফর্ম কমিশন' : 'Platform Commission'}
                  </p>
                  <ClipboardList className="w-4 h-4 text-amber-600" />
                </div>
                <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
                  {formatBdt(dashboard?.totalCommission ?? 0)}
                </p>
                <p className="text-[11px] text-gray-500 pt-1 border-t border-gray-100">
                  {isBn
                    ? `বর্তমান রেট: ${Math.round(commissionRate * 100)}%`
                    : `Active rate: ${Math.round(commissionRate * 100)}%`}
                </p>
              </div>

              {/* Card 4: Net Payable */}
              <div className="bg-[#ECFDF5] border border-[#059669]/30 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#065F46]">
                    {isBn ? 'আপনার নিট প্রাপ্য' : 'Net Payable'}
                  </p>
                  <Wallet className="w-4 h-4 text-[#059669]" />
                </div>
                <p className="font-mono text-2xl font-bold text-[#065F46] tabular-nums">
                  {formatBdt(dashboard?.netPayable ?? 0)}
                </p>
                <div className="text-[10px] font-medium text-[#065F46]/80 pt-1 border-t border-[#059669]/20 space-y-0.5">
                  <p>
                    {isBn ? 'পেন্ডিং সেটেলমেন্ট:' : 'Pending:'}{' '}
                    {formatBdt(dashboard?.pendingSettlement ?? 0)}
                  </p>
                  <p>
                    {isBn ? 'পরিশোধিত:' : 'Paid:'}{' '}
                    {formatBdt(dashboard?.paidSettlement ?? 0)}
                  </p>
                </div>
              </div>
            </div>

            {/* Seller Delivery Subsidy Note if > 0 */}
            {(dashboard?.totalDeliverySubsidy ?? 0) > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-900 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Truck className="w-4 h-4 shrink-0" />
                  {isBn
                    ? 'সেলার-স্পনসরড ফ্রি ডেলিভারি ভর্তুকি (নেট প্রাপ্য থেকে বাদ দেওয়া হয়েছে)'
                    : 'Seller-Sponsored Free Delivery Subsidy (deducted from net payable)'}
                </span>
                <span className="font-mono font-bold tabular-nums shrink-0">
                  -{formatBdt(dashboard?.totalDeliverySubsidy ?? 0)}
                </span>
              </div>
            )}

            {/* Quick Links & Recent Ledger */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => navigate({view: 'products'})}
                className="bg-white border border-gray-200 hover:border-[#059669] rounded-2xl p-4 text-left space-y-1 transition-colors"
              >
                <Package className="w-5 h-5 text-[#059669]" />
                <p className="text-sm font-bold text-[#1C1E21]">
                  {isBn ? 'আমার ক্যাটালগ' : 'My Catalog'}
                </p>
                <p className="text-xs text-gray-500">
                  {dashboard?.productCounts.inStock ?? 0}{' '}
                  {isBn ? 'টি স্টকে আছে' : 'in stock'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => navigate({view: 'orders'})}
                className="bg-white border border-gray-200 hover:border-[#059669] rounded-2xl p-4 text-left space-y-1 transition-colors"
              >
                <ClipboardList className="w-5 h-5 text-[#1C1E21]" />
                <p className="text-sm font-bold text-[#1C1E21]">
                  {isBn ? 'আমার অর্ডার' : 'My Orders'}
                </p>
                <p className="text-xs text-gray-500">
                  {dashboard?.orders.pending ?? 0}{' '}
                  {isBn ? 'টি নতুন অর্ডার' : 'pending'}
                </p>
              </button>
            </div>

            {/* Recent Financial Ledger */}
            <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1C1E21]">
                  {isBn ? 'সাম্প্রতিক লেনদেন' : 'Recent Transactions'}
                </h2>
                <button
                  type="button"
                  onClick={() => navigate({view: 'account'})}
                  className="text-xs font-semibold text-[#059669] hover:underline"
                >
                  {isBn ? 'সব দেখুন' : 'View all'}
                </button>
              </div>
              {transactions.length === 0 ? (
                <p className="p-6 text-center text-xs text-gray-500">
                  {isBn
                    ? 'এখনো কোনো অর্ডার বা লেনদেন হয়নি।'
                    : 'No transactions recorded yet.'}
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {transactions.slice(0, 6).map((tx) => (
                    <div
                      key={tx.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1C1E21] truncate">
                          {tx.note || tx.type}
                        </p>
                        <p className="text-[11px] text-gray-500 font-mono">
                          {tx.orderNumber} · {formatDateTime(tx.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          tx.direction === 'debit'
                            ? 'text-red-600'
                            : 'text-[#059669]'
                        }`}
                      >
                        {tx.direction === 'debit' ? '-' : '+'}
                        {formatBdt(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. MY CATALOG (WhatsApp Business Catalog Style) */}
        {route.view === 'products' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="text-lg font-bold text-[#1C1E21]">
                  {isBn ? 'আমার ক্যাটালগ' : 'My Catalog'}
                </h1>
                <p className="text-xs text-gray-500">
                  {isBn
                    ? 'স্টক চালু/বন্ধ, এডিট বা আর্কাইভ করুন'
                    : 'Toggle availability, edit, or archive items'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate({view: 'product-new'})}
                className="min-h-[42px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন পণ্য' : 'Add Item'}</span>
              </button>
            </div>

            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 gap-1">
              <button
                type="button"
                onClick={() => setCatalogFilter('active')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  catalogFilter === 'active'
                    ? 'bg-[#1C1E21] text-white'
                    : 'text-gray-600'
                }`}
              >
                {isBn ? 'সক্রিয়' : 'Active'} (
                {
                  products.filter((p) => p.publicationStatus !== 'archived')
                    .length
                }
                )
              </button>
              <button
                type="button"
                onClick={() => setCatalogFilter('archived')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  catalogFilter === 'archived'
                    ? 'bg-[#1C1E21] text-white'
                    : 'text-gray-600'
                }`}
              >
                {isBn ? 'আর্কাইভ' : 'Archived'} (
                {
                  products.filter((p) => p.publicationStatus === 'archived')
                    .length
                }
                )
              </button>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-3">
                <Package className="w-10 h-10 text-gray-300 mx-auto" />
                <p className="text-sm font-semibold text-gray-700">
                  {catalogFilter === 'archived'
                    ? isBn
                      ? 'কোনো আর্কাইভ করা পণ্য নেই'
                      : 'No archived items'
                    : isBn
                      ? 'এখনো কোনো পণ্য আপলোড করা হয়নি'
                      : 'No items in your catalog yet'}
                </p>
                {catalogFilter === 'active' && (
                  <button
                    type="button"
                    onClick={() => navigate({view: 'product-new'})}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#059669] text-white text-xs font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isBn ? 'প্রথম পণ্য যোগ করুন' : 'Add First Item'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100 overflow-hidden">
                {filteredProducts.map((item) => {
                  const isAvailable = item.availability === 'Available';
                  const isArchived = item.publicationStatus === 'archived';
                  const thumb = item.images?.[0] || item.imageUrl;
                  return (
                    <div key={item.id} className="p-3.5 sm:p-4 flex gap-3.5">
                      <img
                        src={thumb}
                        alt={item.name}
                        className="w-20 h-20 rounded-xl object-cover bg-gray-100 border border-gray-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1C1E21] truncate">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate">
                              {isBn
                                ? item.category
                                : localizeCategory(item.category, 'en')}
                              {item.images && item.images.length > 1
                                ? ` · ${item.images.length} photos`
                                : ''}
                            </p>
                          </div>
                          <p className="font-mono text-sm font-bold text-[#1C1E21] tabular-nums shrink-0">
                            {formatBdt(item.price)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isArchived
                                ? 'bg-gray-100 text-gray-600 border-gray-200'
                                : isAvailable
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            {isArchived
                              ? isBn
                                ? 'আর্কাইভড'
                                : 'Archived'
                              : isAvailable
                                ? 'Available'
                                : 'Sold Out'}
                          </span>
                          {item.sellerSponsoredFreeDelivery && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              {isBn ? 'ফ্রি ডেলিভারি' : 'Free Delivery'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {!isArchived ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleToggleStock(item)}
                                className="min-h-[34px] px-3 rounded-lg border border-gray-300 text-[11px] font-semibold text-[#1C1E21] hover:bg-gray-50 disabled:opacity-50"
                              >
                                {isAvailable
                                  ? isBn
                                    ? 'Sold Out করুন'
                                    : 'Mark Sold Out'
                                  : isBn
                                    ? 'Available করুন'
                                    : 'Mark Available'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProduct(item);
                                  navigate({
                                    view: 'product-edit',
                                    productId: item.id,
                                  });
                                }}
                                className="min-h-[34px] px-3 rounded-lg bg-[#1C1E21] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{isBn ? 'এডিট' : 'Edit'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmArchive(item)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Archive className="w-3 h-3" />
                                <span>{isBn ? 'আর্কাইভ' : 'Archive'}</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => void handleRestoreProduct(item)}
                              className="min-h-[34px] px-3 rounded-lg bg-[#059669] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{isBn ? 'আবার চালু করুন' : 'Restore'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. PRODUCT UPLOAD / EDIT */}
        {(route.view === 'product-new' || route.view === 'product-edit') && (
          <SellerProductForm
            lang={lang}
            commissionRate={commissionRate}
            categories={categories}
            editingProduct={
              route.view === 'product-edit' ? editingProduct : null
            }
            onCancel={() => navigate({view: 'products'})}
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
                    : 'Item published to Oriyelle.com!'
                  : isBn
                    ? 'পণ্যের পরিবর্তন সেভ হয়েছে!'
                    : 'Changes saved!',
              );
              navigate({view: 'products'});
            }}
          />
        )}

        {/* 4. MY ORDERS */}
        {route.view === 'orders' && (
          <div className="space-y-4">
            <div>
              <h1 className="text-lg font-bold text-[#1C1E21]">
                {isBn ? 'আমার অর্ডার' : 'My Orders'}
              </h1>
              <p className="text-xs text-gray-500">
                {isBn
                  ? 'শুধুমাত্র আপনার দোকানের অর্ডার আইটেমগুলোই এখানে দেখাচ্ছে'
                  : 'Strictly isolated order items belonging to your shop'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {[
                'ALL',
                'Pending',
                'Packed',
                'Handed to Rider',
                'Delivered',
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOrderFilter(st)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                    orderFilter === st
                      ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                      : 'bg-white text-gray-600 border-gray-200'
                  }`}
                >
                  {st === 'ALL'
                    ? isBn
                      ? 'সব'
                      : 'All'
                    : st}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-2">
                <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto" />
                <p className="text-sm font-semibold text-gray-700">
                  {isBn
                    ? 'এই তালিকায় কোনো অর্ডার নেই'
                    : 'No orders in this filter'}
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredOrders.map((item) => {
                  const nextStatus = NEXT_STATUS_MAP[item.fulfillmentStatus];
                  const netAfterSubsidy = Math.max(
                    0,
                    item.netPayable - item.sellerDeliverySubsidy,
                  );
                  return (
                    <div
                      key={item.id}
                      className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-bold text-[#1C1E21]">
                            {item.orderNumber}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${getStatusBadgeClass(
                            item.fulfillmentStatus,
                          )}`}
                        >
                          {getStatusLabel(item.fulfillmentStatus, isBn)}
                        </span>
                      </div>

                      <div className="flex gap-3 items-start">
                        <img
                          src={item.productImageUrl}
                          alt={item.productName}
                          className="w-16 h-16 rounded-xl object-cover bg-gray-100 border border-gray-200 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-bold text-[#1C1E21]">
                            {item.productName}
                          </p>
                          <p className="text-xs text-gray-600">
                            Qty: <strong>{item.quantity}</strong> ×{' '}
                            {formatBdt(item.unitPrice)}
                            {item.selectedSize ? ` · ${item.selectedSize}` : ''}
                            {item.selectedColor
                              ? ` · ${item.selectedColor}`
                              : ''}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            {item.customerName} ({item.customerPhone}) —{' '}
                            {item.customerAddress}
                          </p>
                        </div>
                      </div>

                      {/* Financial Snapshot Breakdown */}
                      <div className="rounded-xl bg-[#F6F7F8] border border-gray-200 p-3 text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-gray-600">
                            {isBn ? 'গ্রস বিক্রয়' : 'Gross Sale'}
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatBdt(item.grossAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between text-red-700">
                          <span>
                            {isBn
                              ? `কমিশন (${Math.round(
                                  item.commissionRateSnapshot * 100,
                                )}% স্ন্যাপশট)`
                              : `Commission (${Math.round(
                                  item.commissionRateSnapshot * 100,
                                )}% snapshot)`}
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            -{formatBdt(item.commissionAmount)}
                          </span>
                        </div>
                        {item.sellerDeliverySubsidy > 0 && (
                          <div className="flex justify-between text-blue-700">
                            <span>
                              {isBn
                                ? 'সেলার ফ্রি ডেলিভারি ভর্তুকি'
                                : 'Seller Delivery Subsidy'}
                            </span>
                            <span className="font-mono font-semibold tabular-nums">
                              -{formatBdt(item.sellerDeliverySubsidy)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between pt-1.5 border-t border-gray-200 font-bold text-[#065F46]">
                          <span>
                            {isBn ? 'আপনার নেট আয়' : 'Your Net Earning'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatBdt(netAfterSubsidy)}
                          </span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-2 text-[10px] text-gray-500 pt-1">
                          <span>
                            COD:{' '}
                            {item.paymentStatus === 'cod_confirmed'
                              ? isBn
                                ? 'নিশ্চিত'
                                : 'Confirmed by Admin'
                              : isBn
                                ? 'সংগ্রহ বাকি'
                                : 'Pending Collection'}
                          </span>
                          <span>
                            Settlement:{' '}
                            <strong>{item.settlementStatus.toUpperCase()}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Timestamped History */}
                      {item.statusHistory.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 text-[10px] text-gray-500">
                          {item.statusHistory.map((h, i) => (
                            <span
                              key={`${h.status}-${i}`}
                              className="px-2 py-0.5 rounded bg-gray-100 border border-gray-200"
                            >
                              {h.status} · {formatDateTime(h.at)}
                            </span>
                          ))}
                        </div>
                      )}

                      {nextStatus && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() =>
                            void handleAdvanceOrderStatus(item, nextStatus)
                          }
                          className="w-full min-h-[44px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                        >
                          {busyId === item.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>
                            {isBn
                              ? `পরবর্তী ধাপে নিন: ${nextStatus}`
                              : `Advance to: ${nextStatus}`}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 5. ACCOUNT & FULL TRANSACTIONS LEDGER */}
        {route.view === 'account' && (
          <div className="space-y-5">
            <h1 className="text-lg font-bold text-[#1C1E21]">
              {isBn ? 'অ্যাকাউন্ট ও লেনদেন' : 'Account & Ledger'}
            </h1>

            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                <div>
                  <p className="text-sm font-bold text-[#1C1E21]">
                    {isBn ? 'শপ প্রোফাইল ও পিকআপ লোকেশন' : 'Shop Profile & Pickup'}
                  </p>
                  <p className="text-xs text-gray-500 font-mono">
                    ID: {seller.sellerId} · {seller.phone}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
                  {seller.accountStatus}
                </span>
              </div>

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
                    className="w-full min-h-[42px] px-3 text-sm border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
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
                    className="w-full min-h-[42px] px-3 text-sm border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#1C1E21] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#059669]" />
                  <span>
                    {isBn ? 'শপ পিকআপ লোকেশন (গাজীপুর)' : 'Shop Pickup Location'}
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
                    className="min-h-[42px] px-2.5 text-xs border border-gray-300 rounded-xl bg-white"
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
                    className="min-h-[42px] px-2.5 text-xs border border-gray-300 rounded-xl bg-white"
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
                  className="w-full min-h-[42px] px-3 text-sm border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[44px] px-5 rounded-xl bg-[#1C1E21] hover:bg-black text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'প্রোফাইল সেভ করুন' : 'Save Profile'}</span>
              </button>
            </form>

            {/* Full Financial Transactions Ledger */}
            <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100">
                <h2 className="text-sm font-bold text-[#1C1E21]">
                  {isBn ? 'সম্পূর্ণ লেনদেন লেজার' : 'Transactions Ledger'}
                </h2>
                <p className="text-[11px] text-gray-500">
                  {isBn
                    ? 'বিক্রি, কমিশন, ফ্রি ডেলিভারি ভর্তুকি, সেটেলমেন্ট ও বাতিল অ্যাডজাস্টমেন্ট'
                    : 'Sales, commissions, delivery subsidies, settlements & adjustments'}
                </p>
              </div>
              {transactions.length === 0 ? (
                <p className="p-6 text-center text-xs text-gray-500">
                  {isBn ? 'কোনো লেনদেন নেই।' : 'No transactions yet.'}
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1C1E21] truncate">
                          {tx.note || tx.type}
                        </p>
                        <p className="text-[10px] text-gray-500 font-mono">
                          {tx.orderNumber} · {tx.type} ·{' '}
                          {tx.settlementStatus.toUpperCase()} ·{' '}
                          {formatDateTime(tx.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          tx.direction === 'debit'
                            ? 'text-red-600'
                            : 'text-[#059669]'
                        }`}
                      >
                        {tx.direction === 'debit' ? '-' : '+'}
                        {formatBdt(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <SellerPWAInstallButton lang={lang} />

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[46px] rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>{isBn ? 'লগআউট করুন' : 'Log Out'}</span>
            </button>
          </div>
        )}
      </main>

      {/* Confirm Soft-Delete / Archive Modal */}
      {confirmArchive && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl p-5 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#1C1E21]">
              {isBn ? 'পণ্যটি আর্কাইভ করবেন?' : 'Archive this item?'}
            </h2>
            <p className="text-xs text-gray-600 leading-relaxed">
              {isBn
                ? `"${confirmArchive.name}" স্টোর থেকে সরে যাবে, তবে আপনার পুরোনো অর্ডার ও আয়ের হিসাব সম্পূর্ণ নিরাপদ থাকবে।`
                : `"${confirmArchive.name}" will be hidden from the store. All past order and earnings records remain preserved.`}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmArchive(null)}
                className="flex-1 min-h-[42px] rounded-xl border border-gray-300 text-xs font-semibold text-gray-700"
              >
                {isBn ? 'না' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyId === confirmArchive.id}
                onClick={() => void handleArchiveProduct(confirmArchive)}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
              >
                {isBn ? 'হ্যাঁ, আর্কাইভ করুন' : 'Archive Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#1C1E21] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Fixed 4-Tab Mobile Bottom Navigation */}
      {!hideBottomNav && (
        <nav
          aria-label="Seller Portal Navigation"
          className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-4xl mx-auto grid grid-cols-4 h-16">
            {[
              {
                id: 'dashboard' as const,
                label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard',
                icon: LayoutDashboard,
                action: () => navigate({view: 'dashboard'}),
              },
              {
                id: 'products' as const,
                label: isBn ? 'ক্যাটালগ' : 'My Catalog',
                icon: Package,
                action: () => navigate({view: 'products'}),
              },
              {
                id: 'orders' as const,
                label: isBn ? 'অর্ডার' : 'My Orders',
                icon: ShoppingBag,
                action: () => navigate({view: 'orders'}),
              },
              {
                id: 'account' as const,
                label: isBn ? 'অ্যাকাউন্ট' : 'Account',
                icon: User,
                action: () => navigate({view: 'account'}),
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeNavTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={tab.action}
                  className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors ${
                    active ? 'text-[#059669]' : 'text-gray-500 hover:text-[#1C1E21]'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
