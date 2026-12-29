import React, {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  Check,
  ClipboardPlus,
  Gift,
  Lock,
  LogOut,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  TicketPercent,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CLOTHING_CATEGORIES,
  CLOTHING_SIZES,
  CUSTOMER_FEEDBACK_OPTIONS,
  DEFAULT_OFFER_SETTINGS,
  KIDS_AGE_RANGES,
  ORDER_STATUSES,
  type ClothingAvailability,
  type ClothingItem,
  type OfferMode,
  type OfferSettings,
  type OrderStatus,
  type SiteFeedback,
  type StoreOrder,
} from '../types';
import {adminFetchSiteFeedbackApi} from '../services/sellerApi';
import {
  addClothingBySeller,
  clearDemoProductsInFirestore,
  deleteClothingFromFirestore,
  fetchOrdersFromFirestore,
  saveOfferSettingsToFirestore,
  updateClothingAvailabilityInFirestore,
  updateClothingPriceAndStockInFirestore,
  updateOrderStatusInFirestore,
} from '../services/firestoreService';
import {compressImageFile, formatBdt} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';
import type {SellerLocationsMap} from '../config/gazipurLocations';
import {SellerCreateOrderPanel} from './SellerCreateOrderPanel';
import {SellerLocationsCard} from './SellerLocationsCard';
import {PWAInstallButton} from './PWAInstallButton';
import {OfflineIndicator} from './OfflineIndicator';
import {AdminMarketplacePanel} from './admin/AdminMarketplacePanel';
import {AdminReferralsPanel} from './admin/AdminReferralsPanel';
import {AdminCouponsPanel} from './admin/AdminCouponsPanel';

interface AdminDashboardProps {
  clothing: ClothingItem[];
  authenticated: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onRefreshCatalog: () => Promise<void>;
  onClothingAdded: (item: ClothingItem) => void;
  onClothingUpdated: (
    id: string,
    price: number,
    availability: ClothingAvailability,
  ) => void;
  onClothingAvailabilityChanged: (
    id: string,
    availability: ClothingAvailability,
  ) => void;
  onClothingDeleted: (id: string) => void;
  offerSettings: OfferSettings;
  onOfferSettingsChanged: (next: OfferSettings) => void;
  sellerLocations: SellerLocationsMap;
  onSellerLocationsChanged: (next: SellerLocationsMap) => void;
}

type OwnerTab =
  | 'orders'
  | 'catalog'
  | 'create-order'
  | 'customer-insights'
  | 'sellers'
  | 'referrals'
  | 'coupons';

export function AdminDashboard({
  clothing,
  authenticated,
  onUnlock,
  onLock,
  onRefreshCatalog,
  onClothingAdded,
  onClothingUpdated,
  onClothingAvailabilityChanged,
  onClothingDeleted,
  offerSettings,
  onOfferSettingsChanged,
  sellerLocations,
  onSellerLocationsChanged,
}: AdminDashboardProps) {
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<OwnerTab>('catalog');
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [siteFeedback, setSiteFeedback] = useState<SiteFeedback[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Catalog tab: fast clothing upload state
  const [name, setName] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [price, setPrice] = useState('');
  const [inStockOnUpload, setInStockOnUpload] = useState(true);
  const [specNote, setSpecNote] = useState('');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [compressing, setCompressing] = useState(false);

  const [clothingCategory, setClothingCategory] = useState<string>(
    CLOTHING_CATEGORIES[0],
  );
  const [selectedSizes, setSelectedSizes] = useState<string[]>(['M', 'L', 'XL']);
  const [colorsInput, setColorsInput] = useState('মেরুন, আইভরি');
  const [widthInfo, setWidthInfo] = useState('৪৪ ইঞ্চি');
  const [fabricType, setFabricType] = useState('১০০% সুতি লন');
  const [shrinkageNote, setShrinkageNote] = useState(
    'রঙ পাকা; প্রথম ধোয়ায় ~২% সঙ্কোচন হতে পারে',
  );
  const [ageRange, setAgeRange] = useState<string>(KIDS_AGE_RANGES[1]);

  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Seller-controlled Winter Offer Settings state
  const [offerEnabled, setOfferEnabled] = useState(offerSettings.enabled);
  const [offerMinItems, setOfferMinItems] = useState(
    String(offerSettings.minItems || 2),
  );
  const [offerMode, setOfferMode] = useState<OfferMode>(offerSettings.mode);
  const [offerValue, setOfferValue] = useState(
    String(offerSettings.value || 0),
  );
  const [offerNoteBn, setOfferNoteBn] = useState(
    offerSettings.noteBn || DEFAULT_OFFER_SETTINGS.noteBn || '',
  );
  const [savingOffer, setSavingOffer] = useState(false);
  const [offerSuccess, setOfferSuccess] = useState<string | null>(null);
  const [offerError, setOfferError] = useState<string | null>(null);

  useEffect(() => {
    setOfferEnabled(offerSettings.enabled);
    setOfferMinItems(String(offerSettings.minItems || 2));
    setOfferMode(offerSettings.mode);
    setOfferValue(String(offerSettings.value || 0));
    setOfferNoteBn(offerSettings.noteBn || DEFAULT_OFFER_SETTINGS.noteBn || '');
  }, [offerSettings]);

  // Catalog inline edits & demo cleanup
  const [draftPrices, setDraftPrices] = useState<Record<string, string>>({});
  const [savedItemId, setSavedItemId] = useState<string | null>(null);
  const [confirmClearDemos, setConfirmClearDemos] = useState(false);
  const [clearingDemos, setClearingDemos] = useState(false);
  const [demoClearMessage, setDemoClearMessage] = useState<string | null>(null);

  const isYardageCategory = clothingCategory === 'থান/গজ কাপড়';
  const isKidsCategory = clothingCategory === 'বাচ্চাদের পোশাক';

  const handleSaveOfferSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setOfferError(null);
    setOfferSuccess(null);

    const parsedMin = Math.max(1, Math.round(Number(offerMinItems) || 2));
    const parsedValue = Math.max(0, Number(offerValue) || 0);

    if ((offerMode === 'fixed' || offerMode === 'percent') && parsedValue <= 0) {
      setOfferError(
        offerMode === 'percent'
          ? 'ছাড়ের শতাংশ (%) ০-এর বেশি লিখুন।'
          : 'ছাড়ের পরিমাণ (৳) ০-এর বেশি লিখুন।',
      );
      return;
    }

    setSavingOffer(true);
    try {
      const saved = await saveOfferSettingsToFirestore({
        enabled: offerEnabled,
        minItems: parsedMin,
        mode: offerMode,
        value: offerMode === 'fixed' || offerMode === 'percent' ? parsedValue : 0,
        noteBn: offerNoteBn,
      });
      onOfferSettingsChanged(saved);
      setOfferSuccess('শীতের অফার সেটিংস সফলভাবে সেভ ও লাইভ হয়েছে।');
    } catch (err) {
      setOfferError(
        err instanceof Error
          ? err.message
          : 'অফার সেটিংস সেভ করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setSavingOffer(false);
    }
  };

  const loadAdminData = async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [loadedOrders, loadedSiteFeedback] = await Promise.all([
        fetchOrdersFromFirestore(),
        adminFetchSiteFeedbackApi().catch(() => [] as SiteFeedback[]),
      ]);
      setOrders(loadedOrders);
      setSiteFeedback(loadedSiteFeedback);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'অর্ডার তালিকা লোড করা যায়নি।',
      );
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (authenticated) {
      void loadAdminData();
    }
  }, [authenticated]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setVerifying(true);
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'OriyellePortal',
        },
        body: JSON.stringify({pin: password}),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {error?: string};
        setAuthError(data.error || 'অ্যাডমিন পিন সঠিক নয়! আবার চেষ্টা করুন।');
        return;
      }
      setPassword('');
      onUnlock();
    } catch {
      setAuthError('পিন যাচাই করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setVerifying(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== 'ALL' && order.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.phoneNumber.toLowerCase().includes(q) ||
        order.itemName.toLowerCase().includes(q) ||
        order.sellerName.toLowerCase().includes(q) ||
        (order.trxId && order.trxId.toLowerCase().includes(q))
      );
    });
  }, [orders, orderStatusFilter, searchQuery]);

  const feedbackOrders = useMemo(() => {
    return orders
      .filter(
        (order) =>
          (order.feedbackTopics && order.feedbackTopics.length > 0) ||
          Boolean(order.feedbackNote && order.feedbackNote.trim()),
      )
      .sort((a, b) => {
        const aTime = Date.parse(a.feedbackSubmittedAt || a.createdAt || '') || 0;
        const bTime = Date.parse(b.feedbackSubmittedAt || b.createdAt || '') || 0;
        return bTime - aTime;
      });
  }, [orders]);

  const totalFeedbackCount = feedbackOrders.length + siteFeedback.length;

  const demandStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const opt of CUSTOMER_FEEDBACK_OPTIONS) {
      counts[opt.id] = 0;
    }
    for (const order of feedbackOrders) {
      for (const topicId of order.feedbackTopics ?? []) {
        if (topicId in counts) {
          counts[topicId] += 1;
        }
      }
    }
    for (const entry of siteFeedback) {
      for (const topicId of entry.topics ?? []) {
        if (topicId in counts) {
          counts[topicId] += 1;
        }
      }
    }
    const base = Math.max(1, totalFeedbackCount);
    return CUSTOMER_FEEDBACK_OPTIONS.map((opt) => ({
      ...opt,
      count: counts[opt.id] ?? 0,
      percent:
        totalFeedbackCount > 0
          ? Math.round(((counts[opt.id] ?? 0) / base) * 100)
          : 0,
    })).sort((a, b) => b.count - a.count);
  }, [feedbackOrders, siteFeedback, totalFeedbackCount]);

  const handleOrderStatusChange = async (
    orderId: string,
    status: OrderStatus,
  ) => {
    setBusyId(orderId);
    try {
      await updateOrderStatusInFirestore(orderId, status);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? {...o, status} : o)),
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setCompressing(true);
    try {
      const compressed = await compressImageFile(file, 600, 0.7);
      setImageDataUrl(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।',
      );
    } finally {
      setCompressing(false);
    }
  };

  const toggleSize = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size],
    );
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedName = name.trim();
    const trimmedSeller = sellerName.trim();
    const parsedPrice = Number(price);

    if (!trimmedName || !trimmedSeller) {
      setFormError('পোশাকের নাম এবং শপের নাম অবশ্যই লিখুন।');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('সঠিক দাম (৳) লিখুন।');
      return;
    }
    if (!imageDataUrl) {
      setFormError('হোয়াটসঅ্যাপ থেকে পাওয়া পণ্যের ছবি আপলোড করুন।');
      return;
    }

    const resolvedDescription =
      description.trim() ||
      `${trimmedSeller}-এর বাছাইকৃত মানসম্মত ${clothingCategory} কালেকশন।`;

    setSavingProduct(true);
    try {
      const colors = colorsInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const resolvedSizes = isYardageCategory
        ? ['২ গজ', '২.৫ গজ', '৩ গজ', '৩.৫ গজ']
        : isKidsCategory
          ? [ageRange]
          : selectedSizes.length > 0
            ? selectedSizes
            : ['M', 'L', 'XL'];

      const created = await addClothingBySeller({
        name: trimmedName,
        sellerName: trimmedSeller,
        category: clothingCategory,
        sizes: resolvedSizes,
        colors: colors.length > 0 ? colors : ['স্ট্যান্ডার্ড'],
        price: parsedPrice,
        specNote: specNote.trim() || undefined,
        description: resolvedDescription,
        imageUrl: imageDataUrl,
        availability: inStockOnUpload ? 'Available' : 'Out of Stock',
        ...(isYardageCategory ? {widthInfo, fabricType, shrinkageNote} : {}),
        ...(isKidsCategory ? {ageRange} : {}),
      });
      onClothingAdded(created);
      setFormSuccess(
        `"${created.name}" (${created.sellerName}) এখন লাইভ স্টোরে যুক্ত হয়েছে।`,
      );

      setName('');
      setPrice('');
      setInStockOnUpload(true);
      setSpecNote('');
      setDescription('');
      setImageDataUrl('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'পণ্য পাবলিশ করা যায়নি।',
      );
    } finally {
      setSavingProduct(false);
    }
  };

  const handleClearDemos = async () => {
    setClearingDemos(true);
    setDemoClearMessage(null);
    setDataError(null);
    try {
      const {deletedClothing} = await clearDemoProductsInFirestore();
      await onRefreshCatalog();
      setConfirmClearDemos(false);
      if (deletedClothing === 0) {
        setDemoClearMessage(
          'ক্যাটালগে আর কোনো ডেমো পোশাক নেই — রিলোড করলেও ডেমো আর ফিরবে না।',
        );
      } else {
        setDemoClearMessage(
          `${deletedClothing}টি ডেমো পোশাক স্থায়ীভাবে মুছে ফেলা হয়েছে। আপনার আপলোড করা আসল পণ্য অক্ষত আছে।`,
        );
      }
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'ডেমো পণ্য মুছতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
      );
    } finally {
      setClearingDemos(false);
    }
  };

  const handleDeleteClothing = async (clothingId: string) => {
    setBusyId(clothingId);
    try {
      await deleteClothingFromFirestore(clothingId);
      onClothingDeleted(clothingId);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleClothingStock = async (item: ClothingItem) => {
    const next: ClothingAvailability =
      item.availability === 'Available' ? 'Out of Stock' : 'Available';
    setBusyId(item.id);
    try {
      await updateClothingAvailabilityInFirestore(item.id, next);
      onClothingAvailabilityChanged(item.id, next);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveClothingPrice = async (item: ClothingItem) => {
    const raw = draftPrices[item.id];
    const nextPrice = Math.round(Number(raw ?? item.price));
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;

    setBusyId(item.id);
    try {
      await updateClothingPriceAndStockInFirestore(
        item.id,
        nextPrice,
        item.availability,
      );
      onClothingUpdated(item.id, nextPrice, item.availability);
      setSavedItemId(item.id);
      window.setTimeout(() => {
        setSavedItemId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    } finally {
      setBusyId(null);
    }
  };

  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto bg-white border border-zinc-200 rounded-2xl p-5 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-xl bg-[#065F46]/10 text-[#065F46] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
            Oriyelle.com · Owner Control
          </h1>
          <p className="text-sm text-[#52525B]">
            পোশাক আপলোড, ডেমো পরিষ্কার, দাম-স্টক নিয়ন্ত্রণ এবং অর্ডার পরিচালনা
            করতে আপনার গোপন পিন দিন।
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#18181B] mb-1.5">
              ওনার / অ্যাডমিন পিন (PIN)
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="গোপন পিন লিখুন"
              className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm font-mono tracking-widest bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
            />
          </div>

          {authError && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={verifying}
            className="w-full min-h-[44px] py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60"
          >
            {verifying ? 'যাচাই হচ্ছে...' : 'কন্ট্রোল প্যানেল খুলুন'}
          </button>
        </form>

        <div className="pt-4 border-t border-zinc-100">
          <PWAInstallButton />
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
            Oriyelle.com · Owner Control Panel
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {clothing.length}টি পোশাক ও কাপড় · {orders.length}টি অর্ডার ·{' '}
            {totalFeedbackCount}টি মতামত
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              void loadAdminData();
              void onRefreshCatalog();
            }}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#18181B] border border-zinc-300 hover:bg-zinc-50 rounded-lg"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`}
            />
            রিফ্রেশ
          </button>
          <button
            type="button"
            onClick={onLock}
            className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#18181B] border border-zinc-300 hover:bg-zinc-50 rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            লক করুন
          </button>
        </div>
        <OfflineIndicator />
      </div>

      {/* Unified 4-Tab Bar (single-line scrollable on mobile) */}
      <div className="flex items-center gap-2 overflow-x-auto flex-nowrap no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'catalog'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <Package className="w-4 h-4 shrink-0" />
          পণ্য আপলোড ও ক্যাটালগ ({clothing.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`min-h-[40px] shrink-0 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'orders'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          অর্ডার লিস্ট ({orders.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('create-order')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'create-order'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <ClipboardPlus className="w-4 h-4 shrink-0" />
          ম্যানুয়াল অর্ডার তৈরি
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('customer-insights')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'customer-insights'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <BarChart3 className="w-4 h-4 shrink-0" />
          Customer Insights ({totalFeedbackCount})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sellers')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'sellers'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <Tag className="w-4 h-4 shrink-0" />
          মার্চেন্ট ও কমিশন (10–15%)
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('referrals')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'referrals'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <Gift className="w-4 h-4 shrink-0" />
          রেফারেল ও রিওয়ার্ড
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('coupons')}
          className={`min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'coupons'
              ? 'bg-[#065F46] text-white'
              : 'bg-white border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          <TicketPercent className="w-4 h-4 shrink-0" />
          কুপন ও WhatsApp
        </button>
      </div>

      {dataError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4">
          {dataError}
        </div>
      )}

      {/* TAB 1: Clothing Upload, Demo Cleanup & Catalog Manager */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* One-Click Demo Cleanup Bar */}
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                <Sparkles className="w-4 h-4 text-[#065F46]" />
                <span>লাইভ লঞ্চ ক্লিনআপ (শুধু আপনার আসল পণ্য রাখুন)</span>
              </div>
              <p className="text-xs text-[#52525B]">
                এক ক্লিকে সব নমুনা/ডেমো পোশাক স্থায়ীভাবে মুছে দিন। আপনার আপলোড
                করা আসল পোশাক এবং পুরোনো ডাটাবেজ রেকর্ড অক্ষত থাকবে।
              </p>
              {demoClearMessage && (
                <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 mt-2 inline-block">
                  {demoClearMessage}
                </p>
              )}
            </div>

            <div className="shrink-0">
              {!confirmClearDemos ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClearDemos(true);
                    setDemoClearMessage(null);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  সব ডেমো পণ্য মুছুন
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  <span className="text-xs font-semibold text-red-800">
                    সব ডেমো পোশাক মুছবেন?
                  </span>
                  <button
                    type="button"
                    disabled={clearingDemos}
                    onClick={handleClearDemos}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
                  >
                    {clearingDemos ? 'মুছে ফেলা হচ্ছে...' : 'হ্যাঁ, মুছে ফেলুন'}
                  </button>
                  <button
                    type="button"
                    disabled={clearingDemos}
                    onClick={() => setConfirmClearDemos(false)}
                    className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg"
                  >
                    বাতিল
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Seller-Controlled Winter / Multi-Item Offer Settings */}
          <form
            onSubmit={handleSaveOfferSettings}
            className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
                  <Tag className="w-4 h-4 text-[#065F46]" />
                  <span>অফার সেটিংস (২+ পণ্যে ফ্রি ডেলিভারি / ছাড় কন্ট্রোল)</span>
                </div>
                <p className="text-xs text-[#52525B]">
                  গ্রাহক ২টি বা তার বেশি পণ্য অর্ডার করলে ফ্রি ডেলিভারি অথবা নির্দিষ্ট ছাড় সহজেই নিয়ন্ত্রণ করুন।
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#18181B] cursor-pointer select-none shrink-0">
                <input
                  type="checkbox"
                  checked={offerEnabled}
                  onChange={(e) => setOfferEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#065F46] rounded"
                />
                <span>অফার চালু রাখুন</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  ন্যূনতম পণ্যের সংখ্যা
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={offerMinItems}
                  onChange={(e) => setOfferMinItems(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  অফারের ধরন
                </label>
                <select
                  value={offerMode}
                  onChange={(e) => setOfferMode(e.target.value as OfferMode)}
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                >
                  <option value="manual">ডেলিভারি চার্জ ফ্রি (Free Delivery)</option>
                  <option value="fixed">নির্দিষ্ট টাকা (৳) ছাড়</option>
                  <option value="percent">শতাংশ (%) ছাড়</option>
                </select>
              </div>

              {(offerMode === 'fixed' || offerMode === 'percent') && (
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    {offerMode === 'percent' ? 'ছাড়ের হার (%)' : 'ছাড়ের পরিমাণ (৳)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={offerMode === 'percent' ? 90 : 10000}
                    value={offerValue}
                    onChange={(e) => setOfferValue(e.target.value)}
                    placeholder={offerMode === 'percent' ? '10' : '150'}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              )}

              <div
                className={
                  offerMode === 'fixed' || offerMode === 'percent'
                    ? 'sm:col-span-2 lg:col-span-1'
                    : 'sm:col-span-2'
                }
              >
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  ব্যানার / কার্টের সংক্ষিপ্ত নোট
                </label>
                <input
                  type="text"
                  value={offerNoteBn}
                  onChange={(e) => setOfferNoteBn(e.target.value)}
                  placeholder="২টি বা তার বেশি পণ্য অর্ডার করলে ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!"
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs">
                {offerError && (
                  <span className="font-medium text-red-700">{offerError}</span>
                )}
                {offerSuccess && (
                  <span className="font-medium text-emerald-800 inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    {offerSuccess}
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={savingOffer}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {savingOffer ? 'সেভ হচ্ছে...' : 'অফার সেটিংস সেভ করুন'}
              </button>
            </div>
          </form>

          {/* Per-Seller Shop Location Settings (Point-to-Point Delivery Pricing) */}
          <SellerLocationsCard
            clothing={clothing}
            sellerLocations={sellerLocations}
            onSellerLocationsChanged={onSellerLocationsChanged}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start">
            {/* Left: Fast Owner Upload Form */}
            <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-5">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-[#18181B]">
                  দ্রুত পোশাক ও কাপড় আপলোড
                </h2>
                <p className="text-xs text-[#52525B]">
                  WhatsApp থেকে পাওয়া ছবি ও দাম দিয়ে ৩০ সেকেন্ডে পণ্য লাইভ করুন।
                </p>
              </div>

              <form onSubmit={handlePublishProduct} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    পণ্যের ছবি * (অটো-কম্প্রেস ৬০০px)
                  </label>
                  <label className="flex flex-col items-center justify-center border border-dashed border-zinc-300 rounded-xl p-4 cursor-pointer hover:border-[#065F46] transition-colors bg-[#FAFAFA]">
                    {imageDataUrl ? (
                      <img
                        src={imageDataUrl}
                        alt="Upload preview"
                        className="w-full h-44 object-cover rounded-lg"
                      />
                    ) : (
                      <div className="text-center space-y-1.5 py-4">
                        <Upload className="w-6 h-6 text-[#065F46] mx-auto" />
                        <p className="text-xs font-medium text-[#18181B]">
                          {compressing
                            ? 'ছবি কম্প্রেস হচ্ছে...'
                            : 'ছবি আপলোড করতে ক্লিক করুন'}
                        </p>
                        <p className="text-[11px] text-[#52525B]">
                          JPG, PNG বা WebP
                        </p>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    পোশাক বা কাপড়ের নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      isYardageCategory
                        ? 'যেমন: ব্লক-প্রিন্ট সুতি লন থান কাপড়'
                        : 'যেমন: প্লিটেড মডেস্ট বোরকা সেট'
                    }
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      মার্চেন্ট / শপের নাম *
                    </label>
                    <input
                      type="text"
                      required
                      value={sellerName}
                      onChange={(e) => setSellerName(e.target.value)}
                      placeholder="যেমন: নূর বুটিকস বা গাজীপুর ফেব্রিক্স"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      {isYardageCategory
                        ? 'প্রতি গজের দাম (৳) *'
                        : 'দাম (BDT ৳) *'}
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder={isYardageCategory ? '180' : '1650'}
                      className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    স্টক অবস্থা
                  </label>
                  <select
                    value={inStockOnUpload ? 'available' : 'out'}
                    onChange={(e) =>
                      setInStockOnUpload(e.target.value === 'available')
                    }
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  >
                    <option value="available">স্টকে আছে (Available)</option>
                    <option value="out">স্টক শেষ (Out of Stock)</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      পোশাকের ক্যাটাগরি
                    </label>
                    <select
                      value={clothingCategory}
                      onChange={(e) => setClothingCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                    >
                      {CLOTHING_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      রং (ঐচ্ছিক, কমা দিয়ে)
                    </label>
                    <input
                      type="text"
                      value={colorsInput}
                      onChange={(e) => setColorsInput(e.target.value)}
                      placeholder="মেরুন, আইভরি"
                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                    />
                  </div>
                </div>

                {isYardageCategory ? (
                  <div className="space-y-3 bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#18181B] mb-1">
                          বহর (যেমন ৪৪ ইঞ্চি)
                        </label>
                        <input
                          type="text"
                          value={widthInfo}
                          onChange={(e) => setWidthInfo(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#18181B] mb-1">
                          কাপড়ের ধরন
                        </label>
                        <input
                          type="text"
                          value={fabricType}
                          onChange={(e) => setFabricType(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        রঙ ও সঙ্কোচন নোট
                      </label>
                      <input
                        type="text"
                        value={shrinkageNote}
                        onChange={(e) => setShrinkageNote(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                      />
                    </div>
                  </div>
                ) : isKidsCategory ? (
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      বয়স রেঞ্জ
                    </label>
                    <select
                      value={ageRange}
                      onChange={(e) => setAgeRange(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                    >
                      {KIDS_AGE_RANGES.map((age) => (
                        <option key={age} value={age}>
                          {age}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                      মাপ বেছে নিন
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {CLOTHING_SIZES.map((s) => {
                        const active = selectedSizes.includes(s);
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => toggleSize(s)}
                            className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                              active
                                ? 'bg-[#065F46] text-white border-[#065F46]'
                                : 'bg-white text-[#52525B] border-zinc-200'
                            }`}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    সংক্ষিপ্ত স্পেক নোট (ঐচ্ছিক — কার্ডে দেখাবে)
                  </label>
                  <input
                    type="text"
                    value={specNote}
                    onChange={(e) => setSpecNote(e.target.value)}
                    placeholder="যেমন: সাইজ: M, L, XL · ১০০% সুতি"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    বিবরণ (ঐচ্ছিক — না লিখলে অটো তৈরি হবে)
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="কাপড়ের মান বা ডিজাইনের সংক্ষিপ্ত নোট"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  />
                </div>

                {formError && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}
                {formSuccess && (
                  <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    {formSuccess}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingProduct || compressing}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60"
                >
                  {savingProduct
                    ? 'পাবলিশ হচ্ছে...'
                    : 'পোশাক / কাপড় লাইভ পাবলিশ করুন'}
                </button>
              </form>
            </section>

            {/* Right: Live Clothing Listings with Inline Price, Stock & Delete Controls */}
            <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-[#18181B]">
                  লাইভ পোশাক ও কাপড় ({clothing.length})
                </h2>
              </div>

              {clothing.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#52525B] border border-dashed border-zinc-200 rounded-xl">
                  এখন ক্যাটালগে কোনো পণ্য নেই। বাম পাশের ফর্ম দিয়ে আপনার আসল
                  পোশাক বা কাপড় আপলোড করুন।
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {clothing.map((item) => {
                    const available = item.availability === 'Available';
                    const isSaved = savedItemId === item.id;
                    const draftPrice = draftPrices[item.id] ?? String(item.price);
                    const isYardage = item.category === 'থান/গজ কাপড়';
                    return (
                      <div
                        key={item.id}
                        className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center gap-4"
                      >
                        <div className="w-20 h-16 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                          <CatalogImage
                            src={item.imageUrl}
                            alt={item.name}
                            category="clothing"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-semibold text-[#18181B] truncate">
                            {item.name}
                          </p>
                          <p className="text-xs text-[#52525B] truncate">
                            {item.category} · শপ: {item.sellerName}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-xs font-mono text-[#52525B]">
                                ৳
                              </span>
                              <input
                                type="number"
                                min={1}
                                value={draftPrice}
                                onChange={(e) =>
                                  setDraftPrices((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                className="w-20 px-2 py-1 text-xs font-mono bg-[#FAFAFA] border border-zinc-200 rounded-md focus:border-[#065F46] focus:outline-none tabular-nums"
                              />
                              {isYardage && (
                                <span className="text-[11px] text-[#52525B]">
                                  /গজ
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleSaveClothingPrice(item)}
                                className="px-2 py-1 text-[11px] font-medium bg-[#18181B] text-white hover:bg-[#27272A] rounded-md transition-colors disabled:opacity-50"
                              >
                                {isSaved ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  'সেভ'
                                )}
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleToggleClothingStock(item)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              available
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {available ? 'স্টকে আছে' : 'স্টক শেষ'}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleDeleteClothing(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: Clothing Orders List */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="অর্ডার নম্বর, নাম, ফোন, পণ্য বা TrxID খুঁজুন..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-base sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>

            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
            >
              <option value="ALL">সব স্ট্যাটাস</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center text-sm text-[#52525B]">
              এখনো কোনো পোশাকের অর্ডার পাওয়া যায়নি।
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#065F46]">
                        {order.orderNumber}
                      </span>
                      <span className="text-[#52525B]">·</span>
                      <span className="font-medium text-[#18181B]">
                        {order.items && order.items.length > 1
                          ? `${order.items.length}টি পণ্য (মোট ×${order.quantity})`
                          : `${order.itemName} (×${order.quantity})`}
                      </span>
                      <span className="text-[#52525B]">· শপ: {order.sellerName}</span>
                    </div>

                    <select
                      disabled={busyId === order.id}
                      value={order.status}
                      onChange={(e) =>
                        handleOrderStatusChange(
                          order.id,
                          e.target.value as OrderStatus,
                        )
                      }
                      className="min-h-[38px] px-3 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-lg self-start sm:self-center"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium text-[#52525B]">গ্রাহক ও ঠিকানা</p>
                      <p className="font-semibold text-[#18181B]">
                        {order.customerName}
                      </p>
                      <p className="font-mono text-[#18181B]">
                        {order.phoneNumber}
                      </p>
                      <p className="text-[#52525B] break-words">{order.fullAddress}</p>
                      {order.notes && (
                        <p className="text-[#52525B] break-words">নোট: {order.notes}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="font-medium text-[#52525B]">পণ্যের বিবরণ</p>
                      {order.items && order.items.length > 0 ? (
                        <ul className="space-y-1 text-[#18181B]">
                          {order.items.map((line, idx) => (
                            <li
                              key={`${line.productId}-${idx}`}
                              className="flex justify-between gap-2"
                            >
                              <span className="truncate">
                                {line.name} (×{line.quantity}
                                {line.selectedSize ? `, ${line.selectedSize}` : ''}
                                {line.selectedColor ? ` · ${line.selectedColor}` : ''})
                              </span>
                              <span className="font-mono tabular-nums shrink-0 text-[#52525B]">
                                {formatBdt(line.unitPrice * line.quantity)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : order.selectedYards ? (
                        <p className="text-[#18181B]">
                          বাছাইকৃত গজ: {order.selectedSize}
                        </p>
                      ) : (
                        <p className="text-[#18181B]">
                          মাপ: {order.selectedSize || '—'} · রং:{' '}
                          {order.selectedColor || '—'}
                        </p>
                      )}
                      <p className="text-[#52525B]">
                        এলাকা: {order.deliveryArea} (
                        <span className="font-mono tabular-nums">
                          {formatBdt(order.deliveryCharge)}
                        </span>
                        )
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="font-medium text-[#52525B]">বিল ও পেমেন্ট</p>
                      {order.discountAmount && order.discountAmount > 0 && (
                        <p className="text-[#065F46] font-medium">
                          ছাড় ({order.promoCode || 'OFFER'}): -
                          <span className="font-mono tabular-nums">
                            {formatBdt(order.discountAmount)}
                          </span>
                        </p>
                      )}
                      <p className="text-sm font-semibold text-[#18181B]">
                        মোট বিল:{' '}
                        <span className="font-mono tabular-nums">
                          {formatBdt(order.totalAmount)}
                        </span>
                      </p>
                      {order.paymentMethod === 'advance_25_trx' ? (
                        <>
                          <p className="text-[#065F46] font-medium">
                            ২৫% অগ্রিম পরিশোধিত:{' '}
                            <span className="font-mono tabular-nums">
                              {formatBdt(order.advanceAmount)}
                            </span>
                          </p>
                          <p className="font-mono text-[#18181B]">
                            TrxID: {order.trxId || '—'}
                          </p>
                          <p className="text-[#52525B]">
                            বাকি প্রদেয়:{' '}
                            <span className="font-mono tabular-nums">
                              {formatBdt(order.remainingAmount)}
                            </span>
                          </p>
                        </>
                      ) : (
                        <p className="font-medium text-emerald-700">
                          ১০০% ক্যাশ অন ডেলিভারি (আদায়:{' '}
                          <span className="font-mono tabular-nums">
                            {formatBdt(order.totalAmount)}
                          </span>
                          )
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Manual Clothing Order */}
      {activeTab === 'create-order' && (
        <SellerCreateOrderPanel clothing={clothing} />
      )}

      {/* TAB 4: Customer Insights (Post-Order Service Demand & Suggestions) */}
      {activeTab === 'customer-insights' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-[#52525B]">মোট মতামত (Responses)</p>
              <p className="font-mono text-2xl font-semibold text-[#18181B] mt-1 tabular-nums">
                {totalFeedbackCount}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-[#52525B]">মোট অর্ডার</p>
              <p className="font-mono text-2xl font-semibold text-[#18181B] mt-1 tabular-nums">
                {orders.length}
              </p>
            </div>
            <div className="bg-white border border-zinc-200 rounded-xl p-5">
              <p className="text-xs text-[#52525B]">হোমপেজ মতামত</p>
              <p className="font-mono text-2xl font-semibold text-[#065F46] mt-1 tabular-nums">
                {siteFeedback.length}
              </p>
            </div>
          </div>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-[#18181B]">
                কোন সেবা বা পণ্যের চাহিদা বেশি
              </h2>
              <p className="text-xs text-[#52525B]">
                অর্ডার কনফার্ম করার পর গ্রাহকরা কোন অপশনগুলো সবচেয়ে বেশি বেছে
                নিয়েছেন
              </p>
            </div>

            <div className="space-y-3.5">
              {demandStats.map((stat) => (
                <div key={stat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
                    <span className="font-medium text-[#18181B]">
                      {stat.labelBn}{' '}
                      <span className="text-[#52525B] font-normal">
                        / {stat.labelEn}
                      </span>
                    </span>
                    <span className="font-mono text-xs text-[#52525B] tabular-nums shrink-0">
                      {stat.count} জন ({stat.percent}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#065F46] rounded-full transition-all duration-300"
                      style={{width: `${stat.percent}%`}}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#18181B]">
              গ্রাহকদের মতামত ও পরামর্শ ({totalFeedbackCount})
            </h2>

            {totalFeedbackCount === 0 ? (
              <div className="py-10 text-center text-sm text-[#52525B] border border-dashed border-zinc-200 rounded-xl">
                এখনো কোনো গ্রাহক মতামত পাঠাননি। হোমপেজের মতামত সেকশন বা অর্ডার
                কনফার্ম করার পর এখান থেকেই তাদের চাহিদা দেখতে পাবেন।
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {siteFeedback.map((entry) => {
                  const submittedDate = entry.submittedAt
                    ? new Date(entry.submittedAt).toLocaleDateString('bn-BD', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '';
                  return (
                    <div
                      key={`site-${entry.id}`}
                      className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[#E05248]">
                            হোমপেজ মতামত
                          </span>
                          <span>·</span>
                          <span className="font-medium text-[#18181B]">
                            {entry.name || 'ভিজিটর'}
                          </span>
                        </div>
                        {submittedDate && (
                          <span className="font-mono">{submittedDate}</span>
                        )}
                      </div>

                      {entry.topics.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {entry.topics.map((topicId) => {
                            const opt = CUSTOMER_FEEDBACK_OPTIONS.find(
                              (o) => o.id === topicId,
                            );
                            const label = opt
                              ? `${opt.labelBn} / ${opt.labelEn}`
                              : topicId;
                            return (
                              <span
                                key={topicId}
                                className="px-2.5 py-1 text-xs font-medium text-[#18181B] bg-[#FAFAFA] border border-zinc-200 rounded-md"
                              >
                                {label}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {entry.note && (
                        <p className="text-sm text-[#18181B] bg-[#FAFAFA] border border-zinc-200 rounded-lg px-3.5 py-2">
                          “{entry.note}”
                        </p>
                      )}
                    </div>
                  );
                })}
                {feedbackOrders.map((order) => {
                  const submittedDate = order.feedbackSubmittedAt
                    ? new Date(order.feedbackSubmittedAt).toLocaleDateString(
                        'bn-BD',
                        {day: 'numeric', month: 'short', year: 'numeric'},
                      )
                    : order.createdAt
                      ? new Date(order.createdAt).toLocaleDateString('bn-BD', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '';
                  return (
                    <div
                      key={order.id}
                      className="py-4 first:pt-0 last:pb-0 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-[#065F46]">
                            {order.orderNumber}
                          </span>
                          <span>·</span>
                          <span className="font-medium text-[#18181B]">
                            {order.customerName}
                          </span>
                          <span>·</span>
                          <span>{order.deliveryArea}</span>
                        </div>
                        {submittedDate && (
                          <span className="font-mono">{submittedDate}</span>
                        )}
                      </div>

                      {order.feedbackTopics && order.feedbackTopics.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {order.feedbackTopics.map((topicId) => {
                            const opt = CUSTOMER_FEEDBACK_OPTIONS.find(
                              (o) => o.id === topicId,
                            );
                            const label = opt
                              ? `${opt.labelBn} / ${opt.labelEn}`
                              : topicId;
                            return (
                              <span
                                key={topicId}
                                className="px-2.5 py-1 text-xs font-medium text-[#18181B] bg-[#FAFAFA] border border-zinc-200 rounded-md"
                              >
                                {label}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {order.feedbackNote && (
                        <p className="text-sm text-[#18181B] bg-[#FAFAFA] border border-zinc-200 rounded-lg px-3.5 py-2">
                          “{order.feedbackNote}”
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'sellers' && <AdminMarketplacePanel />}
      {activeTab === 'referrals' && <AdminReferralsPanel />}
      {activeTab === 'coupons' && <AdminCouponsPanel />}
    </div>
  );
}
