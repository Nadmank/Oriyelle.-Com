import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  Store,
  Trash2,
  User,
  Wallet,
  X,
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
import {
  isValidBdPhone,
  normalizeBdPhone,
  toEnglishDigits,
} from '../../utils/phoneValidation';
import {
  clearCachedMerchantProfile,
  clearFullProductDraft,
  loadCachedMerchantProfile,
  saveCachedMerchantProfile,
} from '../../utils/merchantDraftStorage';
import {SellerAuthView} from './SellerAuthView';
import {SellerProductForm} from './SellerProductForm';
import {SellerBottomDock, type SellerMobileTab} from './SellerBottomDock';
import {SellerOrderDetailModal} from './SellerOrderDetailModal';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';
import {SellerOverviewPanel} from './SellerOverviewPanel';
import {usePushNotifications} from '../../hooks/usePushNotifications';
import {PushAlertControlCard} from '../PushAlertControlCard';
import {SellerAnalyticsPanel} from './SellerAnalyticsPanel';
import {
  SellerEarningsView,
  SellerInventoryView,
  SellerNotificationsView,
  SellerSettingsView,
  SellerSupportView,
} from './SellerSecondaryViews';
import {
  buildSellerPath,
  deriveRealMerchantNotifications,
  formatMerchantDateTime,
  getStatusBadgeStyles,
  getStatusLabel,
  NEXT_STATUS_MAP,
  parseSellerRoute,
  type SellerRoute,
  type SellerViewId,
} from './merchantUtils';

const READ_NOTIF_STORAGE_KEY = 'oriyelle_merchant_read_notif_v1';
const SOUND_ALERT_STORAGE_KEY = 'oriyelle_merchant_sound_alerts_v1';

function loadReadNotificationIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_NOTIF_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

function playSoftOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.29);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore autoplay / audio context limitations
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

  // Filters & search
  const [catalogFilter, setCatalogFilter] = useState<'active' | 'archived'>(
    'active',
  );
  const [productSearch, setProductSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<string>('ALL');
  const [orderSearch, setOrderSearch] = useState('');

  // Menus & notifications state
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() =>
    loadReadNotificationIds(),
  );
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SOUND_ALERT_STORAGE_KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const prevPendingRef = useRef<number | null>(null);
  const sellerPush = usePushNotifications({
    role: 'seller',
    enabled: Boolean(seller),
  });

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
    }, 3200);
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
    setMobileMoreOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  // Close account dropdown on outside click
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [accountMenuOpen]);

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
      prevPendingRef.current = dashRes.summary.orders.pending;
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
        err instanceof Error
          ? err.message
          : isBn
            ? 'তথ্য লোড করা যায়নি।'
            : 'Could not load merchant data.',
      );
    } finally {
      setLoadingView(false);
    }
  }, [isBn, navigate, syncAccountFields]);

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

  // Secure 15-second live polling for Pending Orders red badge
  useEffect(() => {
    if (!seller || authChecking) return;

    let cancelled = false;
    const pollPendingCount = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const count = await fetchSellerPendingOrderCountApi();
        if (!cancelled) {
          if (
            prevPendingRef.current !== null &&
            count > prevPendingRef.current &&
            soundAlertsEnabled
          ) {
            playSoftOrderChime();
          }
          prevPendingRef.current = count;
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
  }, [seller?.sellerId, authChecking, navigate, soundAlertsEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load single product for /seller/products/edit/:id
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
              : isBn
                ? 'পণ্যটি খুঁজে পাওয়া যায়নি বা দেখার অনুমতি নেই।'
                : 'Product not found or access denied.',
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
  }, [route, seller, products, navigate, isBn]);

  const handleAuthenticated = (
    nextSeller: SellerProfile,
    rememberMe: boolean,
  ) => {
    if (rememberMe) {
      saveCachedMerchantProfile(nextSeller);
    } else {
      clearCachedMerchantProfile();
    }
    setSeller(nextSeller);
    syncAccountFields(nextSeller);
    navigate({view: 'dashboard'}, true);
    showToast(
      isBn
        ? `স্বাগতম, ${nextSeller.shopName}!`
        : `Welcome back, ${nextSeller.shopName}!`,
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
    prevPendingRef.current = null;
    setSelectedOrderItem(null);
    setMobileMoreOpen(false);
    setAccountMenuOpen(false);
    navigate({view: 'login'}, true);
  };

  const handleToggleStock = async (item: ClothingItem) => {
    const nextInStock = item.availability !== 'Available';
    const prevAvailability = item.availability;
    const prevStockStatus = item.stockStatus;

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
            : 'Marked as Out of Stock',
      );
    } catch (err) {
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
        err instanceof Error
          ? err.message
          : isBn
            ? 'স্টক আপডেট করা যায়নি।'
            : 'Could not update stock status.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLimitedStock = async (item: ClothingItem) => {
    const nextLimited = !item.limitedStock;
    const prevLimited = item.limitedStock;

    setBusyId(item.id);
    setProducts((prev) =>
      prev.map((p) =>
        p.id === item.id ? {...p, limitedStock: nextLimited} : p,
      ),
    );
    try {
      const updated = await updateSellerProductApi(item.id, {
        limitedStock: nextLimited,
      });
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      showToast(
        nextLimited
          ? isBn
            ? 'লিমিটেড স্টক লেবেল চালু হয়েছে।'
            : 'Marked as Limited Stock'
          : isBn
            ? 'লিমিটেড স্টক লেবেল বন্ধ হয়েছে।'
            : 'Cleared Limited Stock label',
      );
    } catch (err) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === item.id ? {...p, limitedStock: prevLimited} : p,
        ),
      );
      setPortalError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'স্ট্যাটাস আপডেট করা যায়নি।'
            : 'Could not update limited stock state.',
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
          ? 'পণ্যটি স্টোর থেকে আর্কাইভ করা হয়েছে।'
          : 'Product archived from storefront. Past orders remain safe.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'পণ্যটি সরানো যায়নি।'
            : 'Could not archive product.',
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
        isBn
          ? 'পণ্যটি আবার স্টোরে চালু হয়েছে।'
          : 'Product restored to storefront.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'পণ্য রিস্টোর করা যায়নি।'
            : 'Could not restore product.',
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
          ? `অর্ডার আপডেট হয়েছে: ${getStatusLabel(nextStatus, true)}`
          : `Order moved to ${nextStatus}`,
      );
    } catch (err) {
      setPortalError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'স্ট্যাটাস আপডেট করা যায়নি।'
            : 'Could not update order status.',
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
        isBn ? 'স্টোর প্রোফাইল আপডেট হয়েছে।' : 'Store profile saved.',
      );
    } catch (err) {
      setPortalError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'প্রোফাইল সেভ করা যায়নি।'
            : 'Could not save profile.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  // Notifications
  const notifications = useMemo(
    () => deriveRealMerchantNotifications(orderItems, products, transactions),
    [orderItems, products, transactions],
  );
  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !readNotifIds.has(n.id)).length,
    [notifications, readNotifIds],
  );

  const persistReadNotifIds = useCallback((next: Set<string>) => {
    setReadNotifIds(next);
    try {
      window.localStorage.setItem(
        READ_NOTIF_STORAGE_KEY,
        JSON.stringify(Array.from(next).slice(-200)),
      );
    } catch {
      // Ignore quota issues
    }
  }, []);

  const handleMarkNotifRead = useCallback(
    (id: string) => {
      const next = new Set(readNotifIds);
      next.add(id);
      persistReadNotifIds(next);
    },
    [persistReadNotifIds, readNotifIds],
  );

  const handleMarkAllNotifsRead = useCallback(() => {
    const next = new Set(readNotifIds);
    for (const n of notifications) next.add(n.id);
    persistReadNotifIds(next);
    showToast(
      isBn
        ? 'সব নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।'
        : 'All notifications marked as read.',
    );
  }, [isBn, notifications, persistReadNotifIds, readNotifIds, showToast]);

  const handleToggleSoundAlerts = useCallback(() => {
    setSoundAlertsEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          SOUND_ALERT_STORAGE_KEY,
          next ? 'on' : 'off',
        );
      } catch {
        // Ignore storage error
      }
      if (next) playSoftOrderChime();
      showToast(
        next
          ? isBn
            ? 'অর্ডার সাউন্ড অ্যালার্ট চালু হয়েছে।'
            : 'Order sound alerts enabled.'
          : isBn
            ? 'অর্ডার সাউন্ড অ্যালার্ট বন্ধ হয়েছে।'
            : 'Order sound alerts muted.',
      );
      return next;
    });
  }, [isBn, showToast]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesTab =
        catalogFilter === 'archived'
          ? p.publicationStatus === 'archived'
          : p.publicationStatus !== 'archived';
      if (!matchesTab) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.nameEn && p.nameEn.toLowerCase().includes(q)) ||
        (p.nameBn && p.nameBn.toLowerCase().includes(q))
      );
    });
  }, [products, catalogFilter, productSearch]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orderItems.filter((o) => {
      if (orderFilter !== 'ALL' && o.fulfillmentStatus !== orderFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.productName.toLowerCase().includes(q) ||
        (o.customerPhone && o.customerPhone.toLowerCase().includes(q))
      );
    });
  }, [orderItems, orderFilter, orderSearch]);

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <img
          src={OFFICIAL_LOGO_URL}
          alt="Oriyelle.com"
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-xl object-contain border border-[#E5E7EB] bg-white p-1"
        />
        <Loader2 className="w-5 h-5 animate-spin text-[#171717]" />
        <p className="text-xs font-medium text-[#52525B]">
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

  const activeProductsCount = products.filter(
    (p) => p.publicationStatus !== 'archived',
  ).length;
  const archivedProductsCount = products.filter(
    (p) => p.publicationStatus === 'archived',
  ).length;
  const stockAlertCount = products.filter(
    (p) =>
      p.publicationStatus !== 'archived' &&
      (p.availability !== 'Available' || Boolean(p.limitedStock)),
  ).length;

  const activeMobileTab: SellerMobileTab =
    route.view === 'dashboard'
      ? 'dashboard'
      : route.view === 'products' ||
          route.view === 'product-new' ||
          route.view === 'product-edit'
        ? 'products'
        : route.view === 'orders'
          ? 'orders'
          : route.view === 'earnings'
            ? 'earnings'
            : 'more';

  const hideBottomDock =
    route.view === 'product-new' || route.view === 'product-edit';

  const pageTitleMap: Record<SellerViewId, string> = {
    login: 'Sign In',
    register: 'Register',
    dashboard: isBn ? 'ড্যাশবোর্ড' : 'Dashboard',
    products: isBn ? 'পণ্য সমূহ' : 'Products',
    orders: isBn ? 'অর্ডার সমূহ' : 'Orders',
    inventory: isBn ? 'ইনভেন্টরি' : 'Inventory',
    analytics: isBn ? 'অ্যানালিটিক্স' : 'Analytics',
    earnings: isBn ? 'আয় ও পেমেন্ট' : 'Earnings',
    profile: isBn ? 'স্টোর প্রোফাইল' : 'Store Profile',
    notifications: isBn ? 'নোটিফিকেশন' : 'Notifications',
    support: isBn ? 'সাপোর্ট' : 'Support',
    settings: isBn ? 'সেটিংস' : 'Settings',
    'product-new': isBn ? 'নতুন পণ্য যোগ' : 'Add Product',
    'product-edit': isBn ? 'পণ্য সম্পাদনা' : 'Edit Product',
  };

  const sidebarItems: Array<{
    view: Exclude<SellerViewId, 'login' | 'register' | 'product-new' | 'product-edit'>;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    badgeTone?: 'red' | 'amber' | 'neutral';
  }> = [
    {
      view: 'dashboard',
      label: isBn ? 'ড্যাশবোর্ড' : 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      view: 'products',
      label: isBn ? 'পণ্য সমূহ' : 'Products',
      icon: Package,
    },
    {
      view: 'orders',
      label: isBn ? 'অর্ডার সমূহ' : 'Orders',
      icon: ClipboardList,
      badge: pendingCount,
      badgeTone: 'red',
    },
    {
      view: 'inventory',
      label: isBn ? 'ইনভেন্টরি' : 'Inventory',
      icon: Boxes,
      badge: stockAlertCount,
      badgeTone: 'amber',
    },
    {
      view: 'analytics',
      label: isBn ? 'অ্যানালিটিক্স' : 'Analytics',
      icon: BarChart3,
    },
    {
      view: 'earnings',
      label: isBn ? 'আয় ও পেমেন্ট' : 'Earnings',
      icon: Wallet,
    },
    {
      view: 'profile',
      label: isBn ? 'স্টোর প্রোফাইল' : 'Store Profile',
      icon: Store,
    },
    {
      view: 'notifications',
      label: isBn ? 'নোটিফিকেশন' : 'Notifications',
      icon: Bell,
      badge: unreadNotifications,
      badgeTone: 'red',
    },
    {
      view: 'support',
      label: isBn ? 'সাপোর্ট' : 'Support',
      icon: LifeBuoy,
    },
    {
      view: 'settings',
      label: isBn ? 'সেটিংস' : 'Settings',
      icon: Settings,
    },
  ];

  const isSidebarActive = (itemView: SellerViewId) => {
    if (
      itemView === 'products' &&
      (route.view === 'product-new' || route.view === 'product-edit')
    ) {
      return true;
    }
    return route.view === itemView;
  };

  const shopInitials = seller.shopName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'OM';

  const showTopBack =
    route.view === 'product-new' || route.view === 'product-edit';

  const handleHeaderBack = () => {
    if (route.view === 'product-new') {
      void clearFullProductDraft();
    }
    navigate({view: 'products'});
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#171717] flex">
      {/* ═══════════════════════════════════════════════════════════════════
          DESKTOP LEFT SIDEBAR (Enterprise Seller Center Navigation)
         ═══════════════════════════════════════════════════════════════════ */}
      <aside
        aria-label="Merchant Sidebar"
        className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 bg-white border-r border-[#E5E7EB] sticky top-0 h-screen"
      >
        {/* Brand Block */}
        <div className="px-4 h-14 border-b border-[#E5E7EB] flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate({view: 'dashboard'})}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-contain border border-[#E5E7EB] bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-tight text-[#171717] truncate">
                ORIYELLE MERCHANT
              </p>
              <p className="text-[11px] text-[#71717A] truncate">
                {seller.shopName}
              </p>
            </div>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = isSidebarActive(item.view);
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => navigate({view: item.view})}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-[#171717] text-white'
                    : 'text-[#52525B] hover:text-[#171717] hover:bg-[#F4F4F5]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate whitespace-nowrap">
                    {item.label}
                  </span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center tabular-nums shrink-0 ${
                      active
                        ? 'bg-[#E05248] text-white'
                        : item.badgeTone === 'red'
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Sidebar Footer */}
        <div className="p-3 border-t border-[#E5E7EB] space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
            className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] flex items-center justify-between transition-colors"
          >
            <span className="flex items-center gap-2">
              <Languages className="w-3.5 h-3.5 text-[#52525B]" />
              <span>{isBn ? 'Language' : 'ভাষা'}</span>
            </span>
            <span className="font-mono text-[11px] text-[#71717A]">
              {isBn ? 'EN' : 'বাংলা'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full min-h-[38px] px-3 rounded-lg text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isBn ? 'লগআউট' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* ═══════════════════════════════════════════════════════════════════
          RIGHT WORKSPACE SHELL (Top App Bar + Page Viewport + Mobile Dock)
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Minimalist Workspace Header (56px / h-14) */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E5E7EB]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3">
            {/* Left: Back arrow (form views) + Mobile logo / Breadcrumb title */}
            <div className="flex items-center gap-2.5 min-w-0">
              {showTopBack && (
                <button
                  type="button"
                  onClick={handleHeaderBack}
                  aria-label={isBn ? 'পিছনে যান' : 'Back to Products'}
                  className="min-w-[38px] min-h-[38px] -ml-1.5 rounded-lg text-[#52525B] hover:text-[#171717] hover:bg-[#F4F4F5] flex items-center justify-center transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => navigate({view: 'dashboard'})}
                className="lg:hidden flex items-center gap-2 min-w-0 text-left"
              >
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="Oriyelle.com"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-md object-contain border border-[#E5E7EB] bg-white shrink-0"
                />
                <span className="text-xs font-bold tracking-tight text-[#171717] truncate">
                  ORIYELLE MERCHANT
                </span>
              </button>

              <div className="hidden lg:flex items-center gap-2 text-xs min-w-0">
                <span className="text-[#71717A] font-medium">
                  ORIYELLE MERCHANT
                </span>
                <span className="text-[#D4D4D8]" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-[#171717] truncate">
                  {pageTitleMap[route.view]}
                </span>
              </div>
            </div>

            {/* Right Actions: Language (mobile), Notification Bell, Sync, Account Menu */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-[11px] font-semibold text-[#171717] whitespace-nowrap transition-colors"
              >
                <Languages className="w-3.5 h-3.5 text-[#52525B]" />
                <span>{isBn ? 'EN' : 'বাং'}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate({view: 'notifications'})}
                aria-label={isBn ? 'নোটিফিকেশন' : 'Notifications'}
                className="relative min-w-[38px] min-h-[38px] rounded-lg border border-transparent hover:border-[#E5E7EB] hover:bg-[#F8F9FA] text-[#52525B] hover:text-[#171717] flex items-center justify-center transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E05248] ring-2 ring-white" />
                )}
              </button>

              <button
                type="button"
                onClick={() => void loadAllSellerData()}
                aria-label={isBn ? 'তথ্য রিফ্রেশ' : 'Refresh data'}
                className="min-w-[38px] min-h-[38px] rounded-lg border border-transparent hover:border-[#E5E7EB] hover:bg-[#F8F9FA] text-[#52525B] hover:text-[#171717] flex items-center justify-center transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingView ? 'animate-spin' : ''}`}
                />
              </button>

              {/* Desktop / Tablet Account Menu */}
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  className="min-h-[38px] pl-1.5 pr-2.5 rounded-lg border border-[#E5E7EB] hover:border-[#171717] bg-white flex items-center gap-2 transition-colors"
                >
                  <span className="w-6 h-6 rounded-md bg-[#171717] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {shopInitials}
                  </span>
                  <span className="hidden sm:inline text-xs font-semibold text-[#171717] max-w-[120px] truncate">
                    {seller.shopName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E5E7EB] rounded-xl shadow-lg py-1.5 z-50">
                    <div className="px-3.5 py-2 border-b border-[#F4F4F5]">
                      <p className="text-xs font-bold text-[#171717] truncate">
                        {seller.shopName}
                      </p>
                      <p className="text-[11px] text-[#71717A] truncate">
                        {seller.ownerName} · {seller.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate({view: 'profile'})}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#171717] hover:bg-[#F8F9FA] flex items-center gap-2"
                    >
                      <Store className="w-3.5 h-3.5 text-[#52525B]" />
                      <span>{isBn ? 'স্টোর প্রোফাইল' : 'Store Profile'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate({view: 'settings'})}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#171717] hover:bg-[#F8F9FA] flex items-center gap-2"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#52525B]" />
                      <span>{isBn ? 'সেটিংস' : 'Settings'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate({view: 'support'})}
                      className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#171717] hover:bg-[#F8F9FA] flex items-center gap-2"
                    >
                      <LifeBuoy className="w-3.5 h-3.5 text-[#52525B]" />
                      <span>{isBn ? 'সাপোর্ট' : 'Help & Support'}</span>
                    </button>
                    <div className="my-1 border-t border-[#F4F4F5]" />
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main
          className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 ${
            hideBottomDock ? 'pb-12' : 'pb-24 lg:pb-12'
          } space-y-5`}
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
                {isBn ? 'বন্ধ' : 'Dismiss'}
              </button>
            </div>
          )}

          {/* 1. DASHBOARD HOME */}
          {route.view === 'dashboard' && (
            <div className="space-y-4">
              {!sellerPush.subscribed &&
                (sellerPush.supported || sellerPush.needsIosInstall) &&
                sellerPush.permission !== 'denied' && (
                  <PushAlertControlCard
                    lang={lang}
                    role="seller"
                    variant="compact"
                    supported={sellerPush.supported}
                    permission={sellerPush.permission}
                    subscribed={sellerPush.subscribed}
                    busy={sellerPush.busy}
                    error={sellerPush.error}
                    notice={sellerPush.notice}
                    needsIosInstall={sellerPush.needsIosInstall}
                    onEnable={sellerPush.enablePush}
                    onDisable={sellerPush.disablePush}
                    onSendTest={sellerPush.sendTestPush}
                  />
                )}
              <SellerOverviewPanel
                lang={lang}
                seller={seller}
                dashboard={dashboard}
                products={products}
                orderItems={orderItems}
                pendingCount={pendingCount}
                loading={loadingView}
                onNavigate={(view) => navigate({view})}
                onSelectOrder={(oi) => setSelectedOrderItem(oi)}
              />
            </div>
          )}

          {/* 2. PRODUCT MANAGEMENT */}
          {route.view === 'products' && (
            <div className="space-y-5">
              <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
                    {isBn ? 'পণ্য ব্যবস্থাপনা' : 'Product Management'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B]">
                    {isBn
                      ? 'আপনার Oriyelle.com ক্যাটালগের সব পণ্য যোগ, এডিট এবং পরিচালনা করুন।'
                      : 'Add, update, and control storefront availability for your products.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigate({view: 'product-new'})}
                  className="min-h-[42px] px-4 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isBn ? '+ নতুন পণ্য যোগ করুন' : '+ ADD NEW PRODUCT'}</span>
                </button>
              </section>

              {/* Search & Status Switcher */}
              <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={
                      isBn
                        ? 'পণ্যের নাম বা ক্যাটাগরি দিয়ে খুঁজুন...'
                        : 'Search products by name or category...'
                    }
                    className="w-full min-h-[40px] pl-10 pr-3 text-xs sm:text-sm bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:border-[#171717] focus:outline-none"
                  />
                </div>

                <div className="inline-flex bg-[#F4F4F5] rounded-lg p-1 gap-1 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setCatalogFilter('active')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      catalogFilter === 'active'
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#52525B] hover:text-[#171717]'
                    }`}
                  >
                    {isBn ? 'সক্রিয়' : 'Active'} ({activeProductsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogFilter('archived')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      catalogFilter === 'archived'
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#52525B] hover:text-[#171717]'
                    }`}
                  >
                    {isBn ? 'আর্কাইভ' : 'Archived'} ({archivedProductsCount})
                  </button>
                </div>
              </section>

              {filteredProducts.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-4">
                  <Package className="w-10 h-10 text-[#D4D4D8] mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#171717]">
                      {catalogFilter === 'archived'
                        ? isBn
                          ? 'কোনো আর্কাইভ করা পণ্য নেই'
                          : 'No archived products'
                        : productSearch.trim()
                          ? isBn
                            ? 'সার্চে কোনো পণ্য পাওয়া যায়নি'
                            : 'No products match your search'
                          : isBn
                            ? 'আপনার শপে এখনো কোনো পণ্য নেই'
                            : 'Your catalog is empty'}
                    </p>
                    {catalogFilter === 'active' && !productSearch.trim() && (
                      <p className="text-xs text-[#71717A]">
                        {isBn
                          ? 'প্রথম পণ্য যোগ করলেই তা সরাসরি Oriyelle.com-এ দেখা যাবে।'
                          : 'Add your first product to start selling on Oriyelle.com.'}
                      </p>
                    )}
                  </div>
                  {catalogFilter === 'active' && !productSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => navigate({view: 'product-new'})}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {isBn ? 'প্রথম পণ্য যোগ করুন' : 'Add Your First Product'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                          <th className="py-3 px-4">{isBn ? 'পণ্য' : 'Product'}</th>
                          <th className="py-3 px-4">{isBn ? 'ক্যাটাগরি' : 'Category'}</th>
                          <th className="py-3 px-4 text-right">{isBn ? 'মূল্য' : 'Price'}</th>
                          <th className="py-3 px-4">{isBn ? 'স্টক অবস্থা' : 'Availability'}</th>
                          <th className="py-3 px-4">{isBn ? 'চালু/বন্ধ' : 'Toggle'}</th>
                          <th className="py-3 px-4 text-right">{isBn ? 'অ্যাকশন' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4F4F5] text-xs">
                        {filteredProducts.map((item) => {
                          const isAvailable = item.availability === 'Available';
                          const isArchived = item.publicationStatus === 'archived';
                          const thumb = item.images?.[0] || item.imageUrl;
                          const discountPct = getDiscountPercent(
                            item.price,
                            item.originalPrice,
                          );

                          return (
                            <tr
                              key={item.id}
                              className="hover:bg-[#FAFAFA] transition-colors"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3 min-w-0">
                                  {thumb ? (
                                    <img
                                      src={thumb}
                                      alt={item.name}
                                      referrerPolicy="no-referrer"
                                      className={`w-12 h-12 rounded-lg object-cover border border-[#E5E7EB] shrink-0 ${
                                        !isAvailable || isArchived ? 'opacity-60' : ''
                                      }`}
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
                                      <Package className="w-5 h-5 text-[#71717A]" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#171717] truncate max-w-[230px]">
                                      {item.name}
                                    </p>
                                    {(item.limitedStock ||
                                      item.sellerSponsoredFreeDelivery) &&
                                      !isArchived && (
                                        <p className="text-[11px] text-[#71717A] truncate">
                                          {item.limitedStock && (
                                            <span className="text-[#D97706] font-medium">
                                              Limited Stock
                                            </span>
                                          )}
                                          {item.limitedStock &&
                                            item.sellerSponsoredFreeDelivery &&
                                            ' · '}
                                          {item.sellerSponsoredFreeDelivery && (
                                            <span className="text-[#16A34A] font-medium">
                                              Free Delivery
                                            </span>
                                          )}
                                        </p>
                                      )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-[#52525B] whitespace-nowrap">
                                {isBn
                                  ? item.category
                                  : localizeCategory(item.category, 'en')}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="font-mono tabular-nums">
                                  <span className="font-bold text-[#171717]">
                                    {formatBdt(item.price)}
                                  </span>
                                  {discountPct > 0 && item.originalPrice && (
                                    <div className="text-[10px] text-[#71717A]">
                                      <span className="line-through mr-1">
                                        {formatBdt(item.originalPrice)}
                                      </span>
                                      <span className="text-[#E05248] font-semibold">
                                        {formatDiscountLabel(discountPct, lang)}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {isArchived ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#E5E7EB] bg-[#F4F4F5] text-[#52525B] text-[11px] font-semibold">
                                    {isBn ? 'আর্কাইভড' : 'Archived'}
                                  </span>
                                ) : isAvailable ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-semibold">
                                    In Stock
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[11px] font-semibold">
                                    Out of Stock
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                {!isArchived ? (
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={isAvailable}
                                    aria-label={`Toggle availability for ${item.name}`}
                                    disabled={busyId === item.id}
                                    onClick={() => void handleToggleStock(item)}
                                    className={`relative w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                                      isAvailable ? 'bg-[#16A34A]' : 'bg-[#D4D4D8]'
                                    }`}
                                  >
                                    <span
                                      className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                        isAvailable
                                          ? 'translate-x-6'
                                          : 'translate-x-1'
                                      }`}
                                    />
                                  </button>
                                ) : (
                                  <span className="text-[#71717A]">—</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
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
                                        className="min-h-[34px] px-3 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>{isBn ? 'এডিট' : 'Edit'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDelete(item)}
                                        className="min-h-[34px] px-2.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1 transition-colors"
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
                                      className="min-h-[34px] px-3 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      <span>
                                        {isBn ? 'রিস্টোর' : 'Restore'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Product Cards */}
                  <div className="md:hidden divide-y divide-[#F4F4F5]">
                    {filteredProducts.map((item) => {
                      const isAvailable = item.availability === 'Available';
                      const isArchived = item.publicationStatus === 'archived';
                      const thumb = item.images?.[0] || item.imageUrl;
                      const discountPct = getDiscountPercent(
                        item.price,
                        item.originalPrice,
                      );

                      return (
                        <article key={item.id} className="p-4 flex gap-3.5 items-start">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className={`w-20 h-20 rounded-xl object-cover bg-[#F8F9FA] border border-[#E5E7EB] shrink-0 ${
                                !isAvailable || isArchived ? 'opacity-60' : ''
                              }`}
                            />
                          ) : (
                            <div className="w-20 h-20 rounded-xl bg-[#F4F4F5] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                              <Package className="w-6 h-6 text-[#71717A]" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#171717] line-clamp-1">
                                  {item.name}
                                </p>
                                <p className="text-[11px] text-[#71717A] truncate">
                                  {isBn
                                    ? item.category
                                    : localizeCategory(item.category, 'en')}
                                  {item.limitedStock && !isArchived && ' · Limited'}
                                  {item.sellerSponsoredFreeDelivery &&
                                    !isArchived &&
                                    ' · Free Delivery'}
                                </p>
                              </div>

                              {!isArchived && (
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={isAvailable}
                                  aria-label={`Toggle ${item.name} stock`}
                                  disabled={busyId === item.id}
                                  onClick={() => void handleToggleStock(item)}
                                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${
                                    isAvailable ? 'bg-[#16A34A]' : 'bg-[#D4D4D8]'
                                  }`}
                                >
                                  <span
                                    className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                      isAvailable
                                        ? 'translate-x-6'
                                        : 'translate-x-1'
                                    }`}
                                  />
                                </button>
                              )}
                            </div>

                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                              <span className="font-mono font-bold text-[#171717] tabular-nums">
                                {formatBdt(item.price)}
                              </span>
                              {discountPct > 0 && item.originalPrice && (
                                <>
                                  <span className="font-mono text-[#71717A] line-through tabular-nums">
                                    {formatBdt(item.originalPrice)}
                                  </span>
                                  <span className="font-mono font-bold text-[#E05248] tabular-nums">
                                    {formatDiscountLabel(discountPct, lang)}
                                  </span>
                                </>
                              )}
                              <span className="text-[#D4D4D8]" aria-hidden="true">
                                ·
                              </span>
                              <span
                                className={`font-semibold ${
                                  isArchived
                                    ? 'text-[#71717A]'
                                    : isAvailable
                                      ? 'text-[#16A34A]'
                                      : 'text-[#DC2626]'
                                }`}
                              >
                                {isArchived
                                  ? isBn
                                    ? 'আর্কাইভড'
                                    : 'Archived'
                                  : isAvailable
                                    ? 'In Stock'
                                    : 'Out of Stock'}
                              </span>
                            </div>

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
                                    className="min-h-[36px] px-3.5 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>{isBn ? 'এডিট' : 'Edit'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete(item)}
                                    className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-semibold inline-flex items-center gap-1.5"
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
                                  className="min-h-[36px] px-3.5 rounded-lg bg-[#171717] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{isBn ? 'রিস্টোর' : 'Restore'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 3. ORDER MANAGEMENT */}
          {route.view === 'orders' && (
            <div className="space-y-5">
              <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
                    {isBn ? 'অর্ডার ব্যবস্থাপনা' : 'Order Management'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B]">
                    {isBn
                      ? 'গ্রাহকের অর্ডার যাচাই করুন, প্যাক করুন এবং রাইডারের কাছে হস্তান্তর করুন।'
                      : 'Review incoming Cash on Delivery orders, pack items, and update fulfillment.'}
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold text-[#52525B] tabular-nums self-start sm:self-auto">
                  {filteredOrders.length} {isBn ? 'টি অর্ডার' : 'orders'}
                </span>
              </section>

              {/* Search & Filter Tabs */}
              <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
                <div className="relative max-w-md">
                  <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder={
                      isBn
                        ? 'অর্ডার নম্বর, গ্রাহকের নাম বা পণ্য খুঁজুন...'
                        : 'Search by Order ID, customer, phone, or product...'
                    }
                    className="w-full min-h-[40px] pl-10 pr-3 text-xs sm:text-sm bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:border-[#171717] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {[
                    {key: 'ALL', label: isBn ? 'সব অর্ডার' : 'All Orders'},
                    {key: 'Pending', label: isBn ? 'পেন্ডিং' : 'Pending'},
                    {key: 'Packed', label: isBn ? 'প্যাকড' : 'Packed'},
                    {
                      key: 'Handed to Rider',
                      label: isBn ? 'রাইডারের কাছে' : 'Handed to Rider',
                    },
                    {key: 'Delivered', label: isBn ? 'ডেলিভারড' : 'Delivered'},
                    {key: 'Cancelled', label: isBn ? 'বাতিল' : 'Cancelled'},
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setOrderFilter(tab.key)}
                      className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                        orderFilter === tab.key
                          ? 'bg-[#171717] text-white border-[#171717]'
                          : 'bg-white text-[#52525B] border-[#E5E7EB] hover:border-[#171717]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </section>

              {filteredOrders.length === 0 ? (
                <div className="bg-white border border-[#E5E7EB] rounded-xl p-10 text-center space-y-2">
                  <ShoppingBag className="w-9 h-9 text-[#D4D4D8] mx-auto" />
                  <p className="text-sm font-semibold text-[#171717]">
                    {isBn
                      ? 'এই তালিকায় কোনো অর্ডার পাওয়া যায়নি'
                      : 'No orders match this filter'}
                  </p>
                  <p className="text-xs text-[#71717A]">
                    {isBn
                      ? 'নতুন অর্ডার এলে তাৎক্ষণিকভাবে অর্ডার আইকনে লাল ব্যাজ দেখাবে।'
                      : 'Incoming orders will trigger a red badge on the Orders tab.'}
                  </p>
                </div>
              ) : (
                <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                  {/* Desktop Data Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                          <th className="py-3 px-4">{isBn ? 'অর্ডার আইডি' : 'Order ID'}</th>
                          <th className="py-3 px-4">{isBn ? 'গ্রাহক' : 'Customer'}</th>
                          <th className="py-3 px-4">{isBn ? 'পণ্য ও পরিমাণ' : 'Item'}</th>
                          <th className="py-3 px-4">{isBn ? 'তারিখ' : 'Date'}</th>
                          <th className="py-3 px-4 text-right">{isBn ? 'মোট' : 'Total'}</th>
                          <th className="py-3 px-4">{isBn ? 'অবস্থা' : 'Status'}</th>
                          <th className="py-3 px-4 text-right">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4F4F5] text-xs">
                        {filteredOrders.map((item) => {
                          const nextStatus =
                            NEXT_STATUS_MAP[item.fulfillmentStatus];
                          const badge = getStatusBadgeStyles(
                            item.fulfillmentStatus,
                          );
                          return (
                            <tr
                              key={item.id}
                              className="hover:bg-[#FAFAFA] transition-colors"
                            >
                              <td className="py-3 px-4 font-mono font-bold text-[#171717] whitespace-nowrap">
                                {item.orderNumber}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-[#171717] truncate max-w-[160px]">
                                  {item.customerName}
                                </p>
                                {item.customerPhone && (
                                  <p className="text-[11px] font-mono text-[#71717A]">
                                    {item.customerPhone}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5">
                                  {item.productImageUrl ? (
                                    <img
                                      src={item.productImageUrl}
                                      alt={item.productName}
                                      referrerPolicy="no-referrer"
                                      className="w-9 h-9 rounded-md object-cover border border-[#E5E7EB] shrink-0"
                                    />
                                  ) : (
                                    <div className="w-9 h-9 rounded-md bg-[#F4F4F5] flex items-center justify-center shrink-0">
                                      <Package className="w-4 h-4 text-[#71717A]" />
                                    </div>
                                  )}
                                  <span className="text-[#171717] truncate max-w-[190px]">
                                    {item.productName} ×{item.quantity}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-[#71717A] whitespace-nowrap tabular-nums">
                                {formatMerchantDateTime(item.createdAt, isBn)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-bold text-[#171717] whitespace-nowrap tabular-nums">
                                {formatBdt(item.grossAmount)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
                                >
                                  {getStatusLabel(item.fulfillmentStatus, isBn)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOrderItem(item)}
                                    className="min-h-[34px] px-3 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{isBn ? 'দেখুন' : 'Details'}</span>
                                  </button>
                                  {nextStatus && (
                                    <button
                                      type="button"
                                      disabled={busyId === item.id}
                                      onClick={() =>
                                        void handleAdvanceOrderStatus(
                                          item,
                                          nextStatus,
                                        )
                                      }
                                      className="min-h-[34px] px-3 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60 transition-colors"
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
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Order Cards */}
                  <div className="md:hidden divide-y divide-[#F4F4F5]">
                    {filteredOrders.map((item) => {
                      const nextStatus =
                        NEXT_STATUS_MAP[item.fulfillmentStatus];
                      const badge = getStatusBadgeStyles(
                        item.fulfillmentStatus,
                      );
                      return (
                        <article key={item.id} className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 truncate">
                              <span className="font-mono font-bold text-[#171717]">
                                {item.orderNumber}
                              </span>
                              <span
                                className="text-[#D4D4D8] mx-1.5"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span className="text-[#71717A] font-mono text-[11px]">
                                {formatMerchantDateTime(item.createdAt, isBn)}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap shrink-0 ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {getStatusLabel(item.fulfillmentStatus, isBn)}
                            </span>
                          </div>

                          <div className="flex items-start gap-3">
                            {item.productImageUrl ? (
                              <img
                                src={item.productImageUrl}
                                alt={item.productName}
                                referrerPolicy="no-referrer"
                                className="w-16 h-16 rounded-xl object-cover bg-[#F8F9FA] border border-[#E5E7EB] shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-xl bg-[#F4F4F5] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                                <Package className="w-5 h-5 text-[#71717A]" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p className="text-sm font-bold text-[#171717] line-clamp-1">
                                {item.productName}
                              </p>
                              <p className="text-xs text-[#52525B] truncate">
                                {item.customerName}
                                <span aria-hidden="true"> · </span>
                                {isBn ? 'পরিমাণ:' : 'Qty:'} {item.quantity}
                              </p>
                              <p className="font-mono text-sm font-bold text-[#171717] tabular-nums">
                                {formatBdt(item.grossAmount)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setSelectedOrderItem(item)}
                              className="min-h-[40px] px-3.5 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#171717] hover:border-[#171717] transition-colors whitespace-nowrap"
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
                                className="flex-1 min-h-[40px] px-3.5 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap"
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
                </section>
              )}
            </div>
          )}

          {/* 4. INVENTORY MANAGEMENT */}
          {route.view === 'inventory' && (
            <SellerInventoryView
              lang={lang}
              products={products}
              busyId={busyId}
              onToggleStock={(item) => void handleToggleStock(item)}
              onToggleLimitedStock={(item) => void handleToggleLimitedStock(item)}
              onRestoreProduct={(item) => void handleRestoreProduct(item)}
              onEditProduct={(item) => {
                setEditingProduct(item);
                navigate({view: 'product-edit', productId: item.id});
              }}
              onAddNew={() => navigate({view: 'product-new'})}
            />
          )}

          {/* 5. SALES & ANALYTICS */}
          {route.view === 'analytics' && (
            <SellerAnalyticsPanel lang={lang} orderItems={orderItems} />
          )}

          {/* 6. EARNINGS & PAYMENTS */}
          {route.view === 'earnings' && (
            <SellerEarningsView
              lang={lang}
              dashboard={dashboard}
              orderItems={orderItems}
              transactions={transactions}
              commissionRate={commissionRate}
              onSelectOrder={(oi) => setSelectedOrderItem(oi)}
            />
          )}

          {/* 7. NOTIFICATIONS */}
          {route.view === 'notifications' && (
            <SellerNotificationsView
              lang={lang}
              notifications={notifications}
              readIds={readNotifIds}
              onMarkRead={handleMarkNotifRead}
              onMarkAllRead={handleMarkAllNotifsRead}
              onNavigate={(view) => navigate({view})}
              pushSlot={
                <PushAlertControlCard
                  lang={lang}
                  role="seller"
                  supported={sellerPush.supported}
                  permission={sellerPush.permission}
                  subscribed={sellerPush.subscribed}
                  busy={sellerPush.busy}
                  error={sellerPush.error}
                  notice={sellerPush.notice}
                  needsIosInstall={sellerPush.needsIosInstall}
                  onEnable={sellerPush.enablePush}
                  onDisable={sellerPush.disablePush}
                  onSendTest={sellerPush.sendTestPush}
                />
              }
            />
          )}

          {/* 8. SUPPORT & HELP CENTER */}
          {route.view === 'support' && (
            <SellerSupportView
              lang={lang}
              shopName={seller.shopName}
              commissionRate={commissionRate}
            />
          )}

          {/* 9. SETTINGS */}
          {route.view === 'settings' && (
            <SellerSettingsView
              lang={lang}
              seller={seller}
              soundAlertsEnabled={soundAlertsEnabled}
              onToggleSoundAlerts={handleToggleSoundAlerts}
              onToggleLang={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              onClearLocalDrafts={() => {
                void clearFullProductDraft();
                showToast(
                  isBn
                    ? 'সংরক্ষিত পণ্যের খসড়া মুছে ফেলা হয়েছে।'
                    : 'Local product drafts cleared.',
                );
              }}
              onGoProfile={() => navigate({view: 'profile'})}
              onGoSupport={() => navigate({view: 'support'})}
              onLogout={() => void handleLogout()}
              pushSlot={
                <PushAlertControlCard
                  lang={lang}
                  role="seller"
                  supported={sellerPush.supported}
                  permission={sellerPush.permission}
                  subscribed={sellerPush.subscribed}
                  busy={sellerPush.busy}
                  error={sellerPush.error}
                  notice={sellerPush.notice}
                  needsIosInstall={sellerPush.needsIosInstall}
                  onEnable={sellerPush.enablePush}
                  onDisable={sellerPush.disablePush}
                  onSendTest={sellerPush.sendTestPush}
                />
              }
            />
          )}

          {/* 10. ADD / EDIT PRODUCT FORM */}
          {(route.view === 'product-new' || route.view === 'product-edit') && (
            <SellerProductForm
              lang={lang}
              shopName={seller.shopName}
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
                      : 'Published to Oriyelle.com!'
                    : isBn
                      ? 'পণ্যের পরিবর্তন সেভ হয়েছে!'
                      : 'Product changes saved!',
                );
                navigate({view: 'products'});
              }}
            />
          )}

          {/* 11. STORE PROFILE */}
          {route.view === 'profile' && (
            <div className="space-y-5 max-w-3xl">
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
                  {isBn ? 'স্টোর প্রোফাইল' : 'Store Profile'}
                </h1>
                <p className="text-xs sm:text-sm text-[#52525B]">
                  {isBn
                    ? 'আপনার দোকানের পরিচিতি, WhatsApp যোগাযোগ এবং পিকআপ লোকেশন পরিচালনা করুন।'
                    : 'Manage your public store name, owner details, and Gazipur rider pickup point.'}
                </p>
              </div>

              {/* Store Identity Card */}
              <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#171717] text-white font-bold text-base flex items-center justify-center shrink-0">
                    {shopInitials}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#171717] truncate">
                      {seller.shopName}
                    </h2>
                    <p className="text-xs text-[#52525B] truncate">
                      {seller.ownerName} · {seller.phone}
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold uppercase tracking-wider shrink-0 ${
                    seller.accountStatus === 'active'
                      ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                  }`}
                >
                  {seller.accountStatus}
                </span>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#171717]">
                      {isBn ? 'শপের নাম' : 'Store Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={accShopName}
                      onChange={(e) => setAccShopName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 text-sm border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#171717]">
                      {isBn ? 'মালিকের নাম' : 'Owner Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={accOwnerName}
                      onChange={(e) => setAccOwnerName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 text-sm border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#52525B]" />
                    <span>
                      {isBn
                        ? 'WhatsApp মোবাইল নম্বর (১১ ডিজিট)'
                        : 'WhatsApp Mobile Number (11 digits)'}
                    </span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    required
                    value={accPhone}
                    onChange={(e) => setAccPhone(toEnglishDigits(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 text-sm font-mono border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                  />
                  {phoneChanged && (
                    <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-3.5 space-y-2 mt-2">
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
                            isBn
                              ? 'বর্তমান PIN / পাসওয়ার্ড'
                              : 'Current PIN / Password'
                          }
                          className="w-full min-h-[42px] pl-9 pr-11 text-sm bg-white border border-[#FCD34D] rounded-lg focus:border-[#171717] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPin((v) => !v)}
                          aria-label="Toggle PIN visibility"
                          className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center text-[#92400E]"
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
                  <label className="block text-xs font-semibold text-[#171717] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#E05248]" />
                    <span>
                      {isBn
                        ? 'শপ পিকআপ লোকেশন (গাজীপুর)'
                        : 'Shop Pickup Location (Gazipur)'}
                    </span>
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <select
                      value={accThanaId}
                      onChange={(e) => {
                        const next = e.target.value;
                        setAccThanaId(next);
                        const m = district.thanas.find((t) => t.id === next);
                        if (m?.unions[0]) setAccUnionId(m.unions[0].id);
                      }}
                      className="min-h-[42px] px-3 text-xs border border-[#D4D4D8] rounded-lg bg-white"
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
                      className="min-h-[42px] px-3 text-xs border border-[#D4D4D8] rounded-lg bg-white"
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
                    className="w-full min-h-[44px] px-3.5 text-sm border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full sm:w-auto min-h-[44px] px-6 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
                >
                  {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isBn ? 'পরিবর্তন সেভ করুন' : 'Save Changes'}</span>
                </button>
              </form>

              <SellerPWAInstallButton lang={lang} />

              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full min-h-[46px] rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#DC2626] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{isBn ? 'সাইন আউট করুন' : 'Sign Out'}</span>
              </button>
            </div>
          )}
        </main>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          MOBILE "MORE" NAVIGATION SHEET DRAWER
         ═══════════════════════════════════════════════════════════════════ */}
      {mobileMoreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="More Merchant Tools"
          className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl border-t border-[#E5E7EB] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-[#171717] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {shopInitials}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#171717] truncate">
                    {seller.shopName}
                  </p>
                  <p className="text-[11px] text-[#71717A] truncate">
                    {seller.ownerName} · {seller.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close"
                className="min-w-[36px] min-h-[36px] rounded-lg border border-[#E5E7EB] flex items-center justify-center text-[#52525B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                {
                  view: 'inventory' as const,
                  label: isBn ? 'ইনভেন্টরি' : 'Inventory',
                  icon: Boxes,
                  badge: stockAlertCount,
                },
                {
                  view: 'analytics' as const,
                  label: isBn ? 'অ্যানালিটিক্স' : 'Analytics',
                  icon: BarChart3,
                },
                {
                  view: 'notifications' as const,
                  label: isBn ? 'নোটিফিকেশন' : 'Notifications',
                  icon: Bell,
                  badge: unreadNotifications,
                },
                {
                  view: 'profile' as const,
                  label: isBn ? 'স্টোর প্রোফাইল' : 'Store Profile',
                  icon: User,
                },
                {
                  view: 'support' as const,
                  label: isBn ? 'সাপোর্ট' : 'Support',
                  icon: LifeBuoy,
                },
                {
                  view: 'settings' as const,
                  label: isBn ? 'সেটিংস' : 'Settings',
                  icon: Settings,
                },
              ].map((entry) => {
                const Icon = entry.icon;
                const active = route.view === entry.view;
                return (
                  <button
                    key={entry.view}
                    type="button"
                    onClick={() => navigate({view: entry.view})}
                    className={`min-h-[48px] px-3.5 rounded-xl border text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-[#F8F9FA] text-[#171717] border-[#E5E7EB] hover:border-[#171717]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{entry.label}</span>
                    </span>
                    {entry.badge !== undefined && entry.badge > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E05248] text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0">
                        {entry.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <SellerPWAInstallButton lang={lang} />

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[44px] rounded-xl border border-[#FECACA] bg-white text-[#DC2626] text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      )}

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

      {/* Safe Archive Confirmation Dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 shadow-2xl">
            <h2 className="text-base font-bold text-[#171717]">
              {isBn ? 'পণ্যটি আর্কাইভ করবেন?' : 'Archive this product?'}
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              {isBn
                ? `"${confirmDelete.name}" স্টোর থেকে সরে যাবে, তবে আপনার পুরোনো অর্ডার ও লেনদেন হিস্টোরি সম্পূর্ণ নিরাপদ থাকবে।`
                : `"${confirmDelete.name}" will be safely archived and removed from the storefront. Historical orders remain intact.`}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 min-h-[42px] rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#52525B] hover:border-[#171717]"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyId === confirmDelete.id}
                onClick={() => void handleDeleteProduct(confirmDelete)}
                className="flex-1 min-h-[42px] rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {busyId === confirmDelete.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{isBn ? 'হ্যাঁ, আর্কাইভ করুন' : 'Archive'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#171717] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}

      {/* Mobile 5-Tab Bottom Navigation */}
      {!hideBottomDock && (
        <SellerBottomDock
          activeTab={activeMobileTab}
          pendingCount={pendingCount}
          unreadNotifications={unreadNotifications}
          lang={lang}
          onSelectTab={(tab) => {
            if (tab === 'more') {
              setMobileMoreOpen(true);
            } else {
              navigate({view: tab});
            }
          }}
        />
      )}
    </div>
  );
}
