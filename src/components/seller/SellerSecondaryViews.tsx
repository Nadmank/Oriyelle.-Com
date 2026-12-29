import React, {useMemo, useState} from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  Boxes,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  DollarSign,
  Edit3,
  ExternalLink,
  HelpCircle,
  Info,
  Languages,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Volume2,
  Wallet,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {ORDER_PHONE, SUPPORT_EMAIL} from '../../config/storeConfig';
import {localizeCategory} from '../../i18n/catalogText';
import type {
  ClothingItem,
  SellerDashboardSummary,
  SellerOrderItem,
  SellerProfile,
  SellerTransaction,
} from '../../types';
import {formatBdt} from '../../utils/imageUtils';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';
import {
  formatMerchantDateShort,
  formatMerchantDateTime,
  type SellerNotificationItem,
  type SellerViewId,
} from './merchantUtils';

/* ═══════════════════════════════════════════════════════════════════════════
   1. INVENTORY MANAGEMENT VIEW
   ═══════════════════════════════════════════════════════════════════════════ */

type InventoryFilter = 'all' | 'in_stock' | 'limited' | 'out_of_stock' | 'archived';

interface SellerInventoryViewProps {
  lang: Language;
  products: ClothingItem[];
  busyId: string | null;
  onToggleStock: (item: ClothingItem) => void;
  onToggleLimitedStock: (item: ClothingItem) => void;
  onRestoreProduct: (item: ClothingItem) => void;
  onEditProduct: (item: ClothingItem) => void;
  onAddNew: () => void;
}

export function SellerInventoryView({
  lang,
  products,
  busyId,
  onToggleStock,
  onToggleLimitedStock,
  onRestoreProduct,
  onEditProduct,
  onAddNew,
}: SellerInventoryViewProps) {
  const isBn = lang === 'bn';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<InventoryFilter>('all');

  const counts = useMemo(() => {
    const active = products.filter((p) => p.publicationStatus !== 'archived');
    const inStock = active.filter((p) => p.availability === 'Available');
    const limited = active.filter(
      (p) => p.availability === 'Available' && Boolean(p.limitedStock),
    );
    const outOfStock = active.filter((p) => p.availability !== 'Available');
    const archived = products.filter((p) => p.publicationStatus === 'archived');
    return {
      active: active.length,
      inStock: inStock.length,
      limited: limited.length,
      outOfStock: outOfStock.length,
      archived: archived.length,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const isArchived = p.publicationStatus === 'archived';
      if (filter === 'archived') {
        if (!isArchived) return false;
      } else if (filter === 'all') {
        if (isArchived) return false;
      } else if (filter === 'in_stock') {
        if (isArchived || p.availability !== 'Available') return false;
      } else if (filter === 'limited') {
        if (isArchived || p.availability !== 'Available' || !p.limitedStock) {
          return false;
        }
      } else if (filter === 'out_of_stock') {
        if (isArchived || p.availability === 'Available') return false;
      }

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.nameEn && p.nameEn.toLowerCase().includes(q)) ||
        (p.nameBn && p.nameBn.toLowerCase().includes(q))
      );
    });
  }, [products, filter, search]);

  const filterTabs: Array<{id: InventoryFilter; label: string; count: number}> = [
    {id: 'all', label: isBn ? 'সব সক্রিয়' : 'All Active', count: counts.active},
    {id: 'in_stock', label: isBn ? 'ইন স্টক' : 'In Stock', count: counts.inStock},
    {id: 'limited', label: isBn ? 'লিমিটেড' : 'Limited Stock', count: counts.limited},
    {
      id: 'out_of_stock',
      label: isBn ? 'স্টক শেষ' : 'Out of Stock',
      count: counts.outOfStock,
    },
    {id: 'archived', label: isBn ? 'আর্কাইভ' : 'Archived', count: counts.archived},
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
            {isBn ? 'ইনভেন্টরি ব্যবস্থাপনা' : 'Inventory Management'}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? 'এক ট্যাপে প্রতিটি পণ্যের স্টক অবস্থা এবং লিমিটেড স্টক লেবেল আপডেট করুন।'
              : 'Monitor stock availability across your store and toggle status in one tap.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="min-h-[40px] px-4 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
        >
          {isBn ? '+ নতুন পণ্য যোগ করুন' : '+ ADD NEW PRODUCT'}
        </button>
      </section>

      {/* 4 Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1">
          <span className="text-xs font-medium text-[#52525B]">
            {isBn ? 'মোট সক্রিয় পণ্য' : 'Total Active'}
          </span>
          <p className="font-mono text-2xl font-bold text-[#171717] tabular-nums">
            {counts.active}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1">
          <span className="text-xs font-medium text-[#52525B]">
            {isBn ? 'ইন স্টক' : 'In Stock'}
          </span>
          <p className="font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
            {counts.inStock}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1">
          <span className="text-xs font-medium text-[#52525B]">
            {isBn ? 'লিমিটেড স্টক' : 'Limited Stock'}
          </span>
          <p className="font-mono text-2xl font-bold text-[#D97706] tabular-nums">
            {counts.limited}
          </p>
        </div>
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1">
          <span className="text-xs font-medium text-[#52525B]">
            {isBn ? 'স্টক শেষ' : 'Out of Stock'}
          </span>
          <p className="font-mono text-2xl font-bold text-[#DC2626] tabular-nums">
            {counts.outOfStock}
          </p>
        </div>
      </section>

      {/* Search & Filter Strip */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isBn
                  ? 'পণ্যের নাম বা ক্যাটাগরি খুঁজুন...'
                  : 'Search by product name or category...'
              }
              className="w-full min-h-[40px] pl-10 pr-3 text-xs sm:text-sm bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg focus:bg-white focus:border-[#171717] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  filter === tab.id
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#52525B] border-[#E5E7EB] hover:border-[#171717]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Inventory Table & Mobile List */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Boxes className="w-9 h-9 text-[#D4D4D8] mx-auto" />
            <p className="text-sm font-semibold text-[#171717]">
              {isBn
                ? 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি'
                : 'No products match this inventory filter'}
            </p>
            <p className="text-xs text-[#71717A]">
              {isBn
                ? 'সার্চ টেক্সট পরিবর্তন করুন অথবা নতুন পণ্য যোগ করুন।'
                : 'Adjust your search query or switch inventory tabs.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    <th className="py-3 px-4">{isBn ? 'পণ্য' : 'Product'}</th>
                    <th className="py-3 px-4">{isBn ? 'মূল্য' : 'Price'}</th>
                    <th className="py-3 px-4">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-3 px-4">{isBn ? 'স্টক সুইচ' : 'In Stock'}</th>
                    <th className="py-3 px-4">
                      {isBn ? 'লিমিটেড লেবেল' : 'Limited Alert'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {isBn ? 'অ্যাকশন' : 'Action'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F5] text-xs">
                  {filtered.map((item) => {
                    const isAvailable = item.availability === 'Available';
                    const isArchived = item.publicationStatus === 'archived';
                    const thumb = item.images?.[0] || item.imageUrl;
                    const busy = busyId === item.id;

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
                                className="w-11 h-11 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
                                <Package className="w-4 h-4 text-[#71717A]" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-[#171717] truncate max-w-[240px]">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-[#71717A] truncate">
                                {isBn
                                  ? item.category
                                  : localizeCategory(item.category, 'en')}
                                {item.sizes?.length
                                  ? ` · ${item.sizes.slice(0, 3).join(', ')}`
                                  : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#171717] tabular-nums whitespace-nowrap">
                          {formatBdt(item.price)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {isArchived ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E5E7EB] bg-[#F4F4F5] text-[#52525B] text-[11px] font-semibold">
                              <Archive className="w-3 h-3" />
                              <span>{isBn ? 'আর্কাইভড' : 'Archived'}</span>
                            </span>
                          ) : !isAvailable ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[11px] font-semibold">
                              <AlertTriangle className="w-3 h-3" />
                              <span>{isBn ? 'স্টক শেষ' : 'Out of Stock'}</span>
                            </span>
                          ) : item.limitedStock ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[11px] font-semibold">
                              <Clock className="w-3 h-3" />
                              <span>
                                {isBn ? 'লিমিটেড স্টক' : 'Limited Stock'}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{isBn ? 'ইন স্টক' : 'In Stock'}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {!isArchived ? (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isAvailable}
                              aria-label={`Toggle stock for ${item.name}`}
                              disabled={busy}
                              onClick={() => onToggleStock(item)}
                              className={`relative w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                                isAvailable ? 'bg-[#16A34A]' : 'bg-[#D4D4D8]'
                              }`}
                            >
                              <span
                                className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                  isAvailable ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#71717A]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {!isArchived && isAvailable ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onToggleLimitedStock(item)}
                              className={`min-h-[30px] px-2.5 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                                item.limitedStock
                                  ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                  : 'bg-white border-[#E5E7EB] text-[#52525B] hover:border-[#171717]'
                              }`}
                            >
                              {item.limitedStock
                                ? isBn
                                  ? 'লিমিটেড চালু'
                                  : 'Limited: ON'
                                : isBn
                                  ? 'লিমিটেড সেট'
                                  : 'Mark Limited'}
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#71717A]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {isArchived ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onRestoreProduct(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="w-3.5 h-3.5" />
                              )}
                              <span>{isBn ? 'রিস্টোর' : 'Restore'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEditProduct(item)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>{isBn ? 'এডিট' : 'Edit'}</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#F4F4F5]">
              {filtered.map((item) => {
                const isAvailable = item.availability === 'Available';
                const isArchived = item.publicationStatus === 'archived';
                const thumb = item.images?.[0] || item.imageUrl;
                const busy = busyId === item.id;

                return (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start gap-3">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
                          <Package className="w-5 h-5 text-[#71717A]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-[#171717] line-clamp-1">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#71717A] truncate">
                          {isBn
                            ? item.category
                            : localizeCategory(item.category, 'en')}{' '}
                          ·{' '}
                          <span className="font-mono font-semibold text-[#171717] tabular-nums">
                            {formatBdt(item.price)}
                          </span>
                        </p>
                      </div>
                      {!isArchived && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isAvailable}
                          aria-label={`Toggle stock for ${item.name}`}
                          disabled={busy}
                          onClick={() => onToggleStock(item)}
                          className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${
                            isAvailable ? 'bg-[#16A34A]' : 'bg-[#D4D4D8]'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              isAvailable ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {isArchived ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E5E7EB] bg-[#F4F4F5] text-[#52525B] text-[11px] font-semibold">
                          {isBn ? 'আর্কাইভড' : 'Archived'}
                        </span>
                      ) : !isAvailable ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[11px] font-semibold">
                          {isBn ? 'স্টক শেষ' : 'Out of Stock'}
                        </span>
                      ) : item.limitedStock ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[11px] font-semibold">
                          {isBn ? 'লিমিটেড স্টক' : 'Limited Stock'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-semibold">
                          {isBn ? 'ইন স্টক' : 'In Stock'}
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {!isArchived && isAvailable && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onToggleLimitedStock(item)}
                            className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                              item.limitedStock
                                ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#B45309]'
                                : 'bg-white border-[#E5E7EB] text-[#52525B]'
                            }`}
                          >
                            {item.limitedStock
                              ? isBn
                                ? 'লিমিটেড: চালু'
                                : 'Limited: ON'
                              : isBn
                                ? 'লিমিটেড চিহ্নিত'
                                : 'Mark Limited'}
                          </button>
                        )}

                        {isArchived ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRestoreProduct(item)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#171717] text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{isBn ? 'রিস্টোর' : 'Restore'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEditProduct(item)}
                            className="min-h-[34px] px-3 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#171717] inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'এডিট' : 'Edit'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. EARNINGS & PAYMENTS VIEW
   ═══════════════════════════════════════════════════════════════════════════ */

type EarningsFilter = 'all' | 'pending' | 'paid' | 'cancelled';

interface SellerEarningsViewProps {
  lang: Language;
  dashboard: SellerDashboardSummary | null;
  orderItems: SellerOrderItem[];
  transactions: SellerTransaction[];
  commissionRate: number;
  onSelectOrder: (orderItem: SellerOrderItem) => void;
}

export function SellerEarningsView({
  lang,
  dashboard,
  orderItems,
  transactions,
  commissionRate,
  onSelectOrder,
}: SellerEarningsViewProps) {
  const isBn = lang === 'bn';
  const [filter, setFilter] = useState<EarningsFilter>('all');

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const payoutSupportUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    isBn
      ? 'হ্যালো Oriyelle Team, আমার মার্চেন্ট পেমেন্ট ও সেটেলমেন্ট সংক্রান্ত কিছু প্রশ্ন আছে।'
      : 'Hello Oriyelle Partner Team, I have a question about my merchant payout settlement.',
  )}`;

  const filteredItems = useMemo(() => {
    return orderItems.filter((oi) => {
      if (filter === 'all') return true;
      if (filter === 'cancelled') return oi.fulfillmentStatus === 'Cancelled';
      if (filter === 'paid') {
        return (
          oi.fulfillmentStatus !== 'Cancelled' && oi.settlementStatus === 'paid'
        );
      }
      return (
        oi.fulfillmentStatus !== 'Cancelled' && oi.settlementStatus !== 'paid'
      );
    });
  }, [orderItems, filter]);

  const grossSales = dashboard?.grossSales ?? 0;
  const totalCommission = dashboard?.totalCommission ?? 0;
  const netPayable = dashboard?.netPayable ?? 0;
  const pendingSettlement = dashboard?.pendingSettlement ?? 0;
  const paidSettlement = dashboard?.paidSettlement ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
            {isBn ? 'আয় ও পেমেন্ট' : 'Earnings & Payments'}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? 'স্বচ্ছ বিক্রয় হিসাব, প্ল্যাটফর্ম কমিশন এবং সেটেলমেন্ট স্টেটাস।'
              : 'Verified gross sales, platform fee deductions, and settlement history.'}
          </p>
        </div>

        <a
          href={payoutSupportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-4 rounded-lg border border-[#E5E7EB] bg-white hover:border-[#171717] text-xs font-semibold text-[#171717] inline-flex items-center gap-2 self-start sm:self-auto transition-colors whitespace-nowrap shrink-0"
        >
          <MessageCircle className="w-4 h-4 text-[#E05248]" />
          <span>{isBn ? 'পেআউট সহায়তা' : 'Payout Support'}</span>
        </a>
      </section>

      {/* 4 Financial KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#171717] text-white rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-300">
              {isBn ? 'মোট নেট আয়' : 'Total Earnings'}
            </span>
            <Wallet className="w-4 h-4 text-neutral-300" />
          </div>
          <p className="font-mono text-2xl font-bold tabular-nums">
            {formatBdt(netPayable)}
          </p>
          <p className="text-[11px] text-neutral-400">
            {isBn
              ? 'কমিশন ও ছাড় বাদে প্রকৃত প্রাপ্য'
              : 'Net payable after fees & subsidies'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'বকেয়া পেমেন্ট' : 'Pending Payments'}
            </span>
            <Clock className="w-4 h-4 text-[#D97706]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#D97706] tabular-nums">
            {formatBdt(pendingSettlement)}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {isBn ? 'সেটেলমেন্টের অপেক্ষায়' : 'Awaiting admin payout'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'পরিশোধিত অর্থ' : 'Paid Amount'}
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
            {formatBdt(paidSettlement)}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {isBn ? 'সেটেল সম্পন্ন' : 'Completed settlements'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'মোট বিক্রি ও কমিশন' : 'Gross Sales & Fee'}
            </span>
            <DollarSign className="w-4 h-4 text-[#171717]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#171717] tabular-nums">
            {formatBdt(grossSales)}
          </p>
          <p className="text-[11px] text-[#DC2626] font-mono tabular-nums">
            {isBn ? 'কমিশন:' : 'Fee'} ({Math.round(commissionRate * 100)}%): -
            {formatBdt(totalCommission)}
          </p>
        </div>
      </section>

      {/* Settlement Explanation Banner */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
            <CreditCard className="w-4 h-4 text-[#171717]" />
          </span>
          <div className="space-y-0.5 text-xs">
            <p className="font-semibold text-[#171717]">
              {isBn
                ? 'ক্যাশ অন ডেলিভারি (COD) পেমেন্ট সেটেলমেন্ট প্রক্রিয়া'
                : 'How Cash on Delivery Settlements Work'}
            </p>
            <p className="text-[#52525B] leading-relaxed">
              {isBn
                ? 'অর্ডার ডেলিভারড ও COD নিশ্চিত হওয়ার পর Oriyelle টিম মার্চেন্টের প্রাপ্য অংশ পরিশোধ করে এবং এখানে স্টেটাস "Paid" হিসেবে আপডেট হয়।'
                : 'Once an order is Delivered and COD is confirmed, Oriyelle processes your payout and updates its status to Paid in this ledger.'}
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono text-[#71717A] whitespace-nowrap shrink-0">
          {transactions.length} {isBn ? 'রেকর্ড' : 'ledger entries'}
        </span>
      </section>

      {/* Transaction History */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm sm:text-base font-bold text-[#171717]">
            {isBn ? 'লেনদেন ইতিহাস' : 'Transaction History'}
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              {id: 'all' as const, label: isBn ? 'সব' : 'All'},
              {id: 'pending' as const, label: isBn ? 'বকেয়া' : 'Pending'},
              {id: 'paid' as const, label: isBn ? 'পরিশোধিত' : 'Paid'},
              {id: 'cancelled' as const, label: isBn ? 'বাতিল' : 'Cancelled'},
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`min-h-[32px] px-3 rounded-md text-xs font-semibold border whitespace-nowrap transition-colors ${
                  filter === t.id
                    ? 'bg-[#171717] text-white border-[#171717]'
                    : 'bg-white text-[#52525B] border-[#E5E7EB] hover:border-[#171717]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Wallet className="w-8 h-8 text-[#D4D4D8] mx-auto" />
            <p className="text-sm font-semibold text-[#171717]">
              {isBn
                ? 'এই তালিকায় এখনো কোনো লেনদেন নেই'
                : 'No transactions recorded in this view'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    <th className="py-3 px-4">
                      {isBn ? 'লেনদেন / অর্ডার' : 'Transaction / Order'}
                    </th>
                    <th className="py-3 px-4">{isBn ? 'তারিখ' : 'Date'}</th>
                    <th className="py-3 px-4">{isBn ? 'বিবরণ' : 'Description'}</th>
                    <th className="py-3 px-4 text-right">
                      {isBn ? 'বিক্রয়' : 'Gross'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {isBn ? 'কমিশন' : 'Fee'}
                    </th>
                    <th className="py-3 px-4 text-right">
                      {isBn ? 'নেট প্রাপ্য' : 'Net Amount'}
                    </th>
                    <th className="py-3 px-4">{isBn ? 'অবস্থা' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F5] text-xs">
                  {filteredItems.map((oi) => {
                    const isCancelled = oi.fulfillmentStatus === 'Cancelled';
                    const netAfterSubsidy = isCancelled
                      ? 0
                      : Math.max(0, oi.netPayable - oi.sellerDeliverySubsidy);
                    return (
                      <tr
                        key={oi.id}
                        onClick={() => onSelectOrder(oi)}
                        className="hover:bg-[#FAFAFA] cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <p className="font-mono font-bold text-[#171717]">
                            {oi.orderNumber}
                          </p>
                          <p className="font-mono text-[10px] text-[#71717A]">
                            TXN-{oi.id.slice(0, 8).toUpperCase()}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#71717A] whitespace-nowrap tabular-nums">
                          {formatMerchantDateShort(oi.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-[#171717] max-w-[240px]">
                          <p className="font-medium truncate">
                            {oi.productName} ×{oi.quantity}
                          </p>
                          {oi.sellerDeliverySubsidy > 0 && (
                            <p className="text-[11px] text-[#D97706]">
                              {isBn ? 'ডেলিভারি ছাড়:' : 'Delivery subsidy:'} -
                              {formatBdt(oi.sellerDeliverySubsidy)}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[#52525B] tabular-nums whitespace-nowrap">
                          {formatBdt(oi.grossAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[#DC2626] tabular-nums whitespace-nowrap">
                          -{formatBdt(oi.commissionAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#171717] tabular-nums whitespace-nowrap">
                          {formatBdt(netAfterSubsidy)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {isCancelled ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[11px] font-semibold">
                              {isBn ? 'বাতিল' : 'Cancelled'}
                            </span>
                          ) : oi.settlementStatus === 'paid' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11px] font-semibold">
                              {isBn ? 'পরিশোধিত' : 'Paid'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[11px] font-semibold">
                              {isBn ? 'বকেয়া' : 'Pending'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#F4F4F5]">
              {filteredItems.map((oi) => {
                const isCancelled = oi.fulfillmentStatus === 'Cancelled';
                const netAfterSubsidy = isCancelled
                  ? 0
                  : Math.max(0, oi.netPayable - oi.sellerDeliverySubsidy);
                return (
                  <button
                    key={oi.id}
                    type="button"
                    onClick={() => onSelectOrder(oi)}
                    className="w-full text-left p-4 space-y-2 hover:bg-[#FAFAFA] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#171717]">
                        {oi.orderNumber} · {formatMerchantDateShort(oi.createdAt)}
                      </span>
                      {isCancelled ? (
                        <span className="px-2 py-0.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-[10px] font-semibold">
                          {isBn ? 'বাতিল' : 'Cancelled'}
                        </span>
                      ) : oi.settlementStatus === 'paid' ? (
                        <span className="px-2 py-0.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[10px] font-semibold">
                          {isBn ? 'পরিশোধিত' : 'Paid'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[10px] font-semibold">
                          {isBn ? 'বকেয়া' : 'Pending'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-[#171717] truncate">
                      {oi.productName} ×{oi.quantity}
                    </p>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#71717A]">
                      <span>
                        {isBn ? 'বিক্রয়:' : 'Gross:'} {formatBdt(oi.grossAmount)} ·{' '}
                        {isBn ? 'ফি:' : 'Fee:'} -{formatBdt(oi.commissionAmount)}
                      </span>
                      <span className="text-xs font-bold text-[#171717]">
                        {formatBdt(netAfterSubsidy)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. NOTIFICATIONS VIEW
   ═══════════════════════════════════════════════════════════════════════════ */

interface SellerNotificationsViewProps {
  lang: Language;
  notifications: SellerNotificationItem[];
  readIds: Set<string>;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigate: (view: SellerNotificationItem['targetView']) => void;
  pushSlot?: React.ReactNode;
}

export function SellerNotificationsView({
  lang,
  notifications,
  readIds,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
  pushSlot,
}: SellerNotificationsViewProps) {
  const isBn = lang === 'bn';
  const [tab, setTab] = useState<'all' | 'unread'>('all');

  const unreadCount = useMemo(
    () => notifications.filter((n) => !readIds.has(n.id)).length,
    [notifications, readIds],
  );

  const visible = useMemo(
    () =>
      tab === 'unread'
        ? notifications.filter((n) => !readIds.has(n.id))
        : notifications,
    [notifications, readIds, tab],
  );

  return (
    <div className="space-y-5">
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
            {isBn ? 'নোটিফিকেশন' : 'Notifications'}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? 'নতুন অর্ডার, স্টক সতর্কতা এবং পেমেন্ট সংক্রান্ত রিয়েল-টাইম আপডেট।'
              : 'Real-time alerts from your store orders, inventory status, and payouts.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex bg-white border border-[#E5E7EB] rounded-lg p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'all'
                  ? 'bg-[#171717] text-white'
                  : 'text-[#52525B] hover:text-[#171717]'
              }`}
            >
              {isBn ? 'সব' : 'All'} ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('unread')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                tab === 'unread'
                  ? 'bg-[#171717] text-white'
                  : 'text-[#52525B] hover:text-[#171717]'
              }`}
            >
              {isBn ? 'অপঠিত' : 'Unread'} ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[38px] px-3 rounded-lg border border-[#E5E7EB] bg-white hover:border-[#171717] text-xs font-semibold text-[#171717] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{isBn ? 'সব পঠিত' : 'Mark all read'}</span>
            </button>
          )}
        </div>
      </section>

      {pushSlot}

      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden divide-y divide-[#F4F4F5]">
        {visible.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-[#D4D4D8] mx-auto" />
            <p className="text-sm font-semibold text-[#171717]">
              {tab === 'unread'
                ? isBn
                  ? 'কোনো অপঠিত নোটিফিকেশন নেই'
                  : 'No unread notifications'
                : isBn
                  ? 'এখনো কোনো নোটিফিকেশন নেই'
                  : 'All caught up — no notifications yet'}
            </p>
          </div>
        ) : (
          visible.map((item) => {
            const isRead = readIds.has(item.id);
            const Icon =
              item.kind === 'order'
                ? ShoppingBag
                : item.kind === 'stock'
                  ? AlertTriangle
                  : item.kind === 'payment'
                    ? Wallet
                    : Info;

            const iconTone =
              item.severity === 'danger'
                ? 'bg-[#FEF2F2] text-[#DC2626]'
                : item.severity === 'warning'
                  ? 'bg-[#FFFBEB] text-[#D97706]'
                  : item.severity === 'success'
                    ? 'bg-[#F0FDF4] text-[#16A34A]'
                    : 'bg-[#F4F4F5] text-[#171717]';

            return (
              <div
                key={item.id}
                className={`p-4 flex items-start gap-3 transition-colors ${
                  isRead ? 'bg-white' : 'bg-[#FAFAFA]'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconTone}`}
                >
                  <Icon className="w-4 h-4" />
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    {!isRead && (
                      <span
                        className="w-2 h-2 rounded-full bg-[#E05248] shrink-0"
                        aria-label="Unread"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(item.id);
                        onNavigate(item.targetView);
                      }}
                      className="text-left text-sm font-semibold text-[#171717] hover:underline truncate"
                    >
                      {isBn ? item.titleBn : item.titleEn}
                    </button>
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {isBn ? item.bodyBn : item.bodyEn}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#71717A]">
                    <span className="font-mono tabular-nums">
                      {formatMerchantDateTime(item.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onMarkRead(item.id);
                        onNavigate(item.targetView);
                      }}
                      className="font-semibold text-[#171717] hover:underline"
                    >
                      {isBn ? 'দেখুন' : 'Open'}
                    </button>
                    {!isRead && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="inline-flex items-center gap-1 font-medium text-[#52525B] hover:text-[#171717]"
                      >
                        <Check className="w-3 h-3" />
                        <span>{isBn ? 'পঠিত' : 'Mark read'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. SUPPORT & HELP CENTER VIEW
   ═══════════════════════════════════════════════════════════════════════════ */

interface SellerSupportViewProps {
  lang: Language;
  shopName: string;
  commissionRate: number;
}

export function SellerSupportView({
  lang,
  shopName,
  commissionRate,
}: SellerSupportViewProps) {
  const isBn = lang === 'bn';
  const [openFaq, setOpenFaq] = useState<number>(0);

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    isBn
      ? `হ্যালো Oriyelle Partner Support, আমি "${shopName}" শপ থেকে যোগাযোগ করছি।`
      : `Hello Oriyelle Partner Support, I'm reaching out from store "${shopName}".`,
  )}`;

  const commissionPct = Math.round(commissionRate * 100);

  const guides = [
    {
      icon: Package,
      title: isBn ? 'পণ্য ও স্মার্ট ফটো স্টুডিও' : 'Product Upload & Smart Studio',
      body: isBn
        ? 'সর্বোচ্চ ৩টি পরিষ্কার ছবি ও ১৫–৪৫ সেকেন্ডের ভিডিও দিন। Smart Photo Studio ব্যাকগ্রাউন্ড পরিষ্কার করে শপ প্রিমিয়াম দেখাতে সাহায্য করে।'
        : 'Add up to 3 crisp photos and an optional 15–45s video. Use Smart Photo Studio to give your garments a studio-grade storefront presentation.',
    },
    {
      icon: Truck,
      title: isBn ? 'অর্ডার প্যাকিং ও রাইডার হ্যান্ডওভার' : 'Order Packing & Rider Pickup',
      body: isBn
        ? 'নতুন Pending অর্ডার পেলে প্যাকেট করে "Packed" করুন এবং রাইডার পিকআপ করলে "Handed to Rider" আপডেট দিন।'
        : 'When a new Pending order arrives, pack the item cleanly, advance to Packed, and mark Handed to Rider upon pickup.',
    },
    {
      icon: Wallet,
      title: isBn
        ? `কমিশন (${commissionPct}%) ও পেমেন্ট`
        : `Commission (${commissionPct}%) & Payouts`,
      body: isBn
        ? `প্রতিটি সফল বিক্রয়ের ওপর ${commissionPct}% প্ল্যাটফর্ম কমিশন প্রযোজ্য। অর্ডার ডেলিভারড হওয়ার পর আপনার Earnings লেজারে পেমেন্ট হিসাব আপডেট হয়।`
        : `A flat ${commissionPct}% marketplace fee applies to Selling Price on completed orders. Your Earnings ledger tracks pending and paid settlements.`,
    },
  ];

  const faqs = [
    {
      q: isBn
        ? 'পণ্য আর্কাইভ বা ডিলিট করলে পুরোনো অর্ডার কি মুছে যায়?'
        : 'Does archiving a product affect past orders?',
      a: isBn
        ? 'না। পণ্য আর্কাইভ করলে শুধু স্টোরফ্রন্ট থেকে লুকানো হয়—আপনার সব পুরোনো অর্ডার ও লেনদেন লেজার সুরক্ষিত থাকে এবং চাইলে আবার Restore করতে পারবেন।'
        : 'No. Archiving removes the product from customer view while keeping all past orders and settlement records completely intact. You can restore it anytime from Inventory.',
    },
    {
      q: isBn
        ? 'আমার মার্চেন্ট PIN ভুলে গেলে কী করব?'
        : 'What should I do if I forget my 4-digit merchant PIN?',
      a: isBn
        ? 'নিরাপত্তার কারণে WhatsApp সাপোর্ট বা ইমেইলে আপনার রেজিস্টার্ড শপ মোবাইল নম্বর দিয়ে যোগাযোগ করুন; ভেরিফিকেশন শেষে PIN রিসেট করে দেওয়া হবে।'
        : 'For security, message our Partner Support on WhatsApp or email from your registered shop details so our team can verify ownership and reset your PIN.',
    },
    {
      q: isBn
        ? 'ফ্রি ডেলিভারি মার্চেন্ট-স্পনসরড চালু করলে খরচ কে বহন করে?'
        : 'Who covers shipping if I enable Merchant-Sponsored Free Delivery?',
      a: isBn
        ? 'মার্চেন্ট-স্পনসরড ফ্রি ডেলিভারি চালু করলে গ্রাহক ফ্রি ডেলিভারি পান এবং ডেলিভারি ছাড়ের হিসাবটি অর্ডার ও আর্নিংস লেজারে আলাদাভাবে দেখানো হয়।'
        : 'When Merchant-Sponsored Free Delivery is switched ON for a product, customers see Free Delivery and the subsidy is transparently itemized on that order.',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
          {isBn ? 'আমরা কীভাবে সাহায্য করতে পারি?' : 'How Can We Help You?'}
        </h1>
        <p className="text-xs sm:text-sm text-[#52525B]">
          {isBn
            ? 'Oriyelle পার্টনার সাপোর্ট টিম প্রতিদিন আপনার শপ পরিচালনায় পাশে আছে।'
            : 'Dedicated merchant onboarding, order fulfillment guidance, and payout assistance.'}
        </p>
      </section>

      {/* Contact Support Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-white border border-[#E5E7EB] hover:border-[#171717] rounded-xl p-5 flex items-start justify-between gap-4 transition-colors group"
        >
          <div className="space-y-1.5">
            <span className="inline-flex w-9 h-9 rounded-lg bg-[#F0FDF4] text-[#16A34A] items-center justify-center">
              <MessageCircle className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-[#171717]">
              {isBn ? 'WhatsApp মার্চেন্ট সাপোর্ট' : 'WhatsApp Partner Support'}
            </h2>
            <p className="text-xs text-[#52525B]">
              {isBn
                ? 'অর্ডার, পিকআপ ও PIN সহায়তার জন্য সরাসরি মেসেজ করুন।'
                : 'Fastest support for rider pickup, orders, and PIN recovery.'}
            </p>
            <p className="text-xs font-mono font-semibold text-[#171717] pt-1">
              +{cleanPhone}
            </p>
          </div>
          <ExternalLink className="w-4 h-4 text-[#71717A] group-hover:text-[#171717] shrink-0" />
        </a>

        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Merchant Support — ${shopName}`)}`}
          className="bg-white border border-[#E5E7EB] hover:border-[#171717] rounded-xl p-5 flex items-start justify-between gap-4 transition-colors group"
        >
          <div className="space-y-1.5">
            <span className="inline-flex w-9 h-9 rounded-lg bg-[#F4F4F5] text-[#171717] items-center justify-center">
              <Mail className="w-4 h-4" />
            </span>
            <h2 className="text-sm font-bold text-[#171717]">
              {isBn ? 'ইমেইল সাপোর্ট ও সেটেলমেন্ট' : 'Email Support Desk'}
            </h2>
            <p className="text-xs text-[#52525B]">
              {isBn
                ? 'পেমেন্ট স্টেটমেন্ট ও অ্যাকাউন্ট সংক্রান্ত বিস্তারিত সহায়তা।'
                : 'Reach out for settlement inquiries, policy questions, or feedback.'}
            </p>
            <p className="text-xs font-mono font-semibold text-[#171717] pt-1">
              {SUPPORT_EMAIL}
            </p>
          </div>
          <ExternalLink className="w-4 h-4 text-[#71717A] group-hover:text-[#171717] shrink-0" />
        </a>
      </section>

      {/* Help Center Quick Guides */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {guides.map((g) => {
          const Icon = g.icon;
          return (
            <div
              key={g.title}
              className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-2.5"
            >
              <span className="inline-flex w-9 h-9 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB] text-[#171717] items-center justify-center">
                <Icon className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-bold text-[#171717]">{g.title}</h3>
              <p className="text-xs text-[#52525B] leading-relaxed">{g.body}</p>
            </div>
          );
        })}
      </section>

      {/* FAQs */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-[#171717]" />
          <h2 className="text-sm font-bold text-[#171717]">
            {isBn ? 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)' : 'Frequently Asked Questions'}
          </h2>
        </div>
        <div className="divide-y divide-[#F4F4F5]">
          {faqs.map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(expanded ? -1 : idx)}
                  aria-expanded={expanded}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 hover:bg-[#FAFAFA] transition-colors"
                >
                  <span className="text-xs sm:text-sm font-semibold text-[#171717]">
                    {item.q}
                  </span>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-[#71717A] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" />
                  )}
                </button>
                {expanded && (
                  <p className="px-5 pb-4 text-xs text-[#52525B] leading-relaxed">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   5. SETTINGS VIEW
   ═══════════════════════════════════════════════════════════════════════════ */

interface SellerSettingsViewProps {
  lang: Language;
  seller: SellerProfile;
  soundAlertsEnabled: boolean;
  onToggleSoundAlerts: () => void;
  onToggleLang: () => void;
  onClearLocalDrafts: () => void;
  onGoProfile: () => void;
  onGoSupport: () => void;
  onLogout: () => void;
  pushSlot?: React.ReactNode;
}

export function SellerSettingsView({
  lang,
  seller,
  soundAlertsEnabled,
  onToggleSoundAlerts,
  onToggleLang,
  onClearLocalDrafts,
  onGoProfile,
  onGoSupport,
  onLogout,
  pushSlot,
}: SellerSettingsViewProps) {
  const isBn = lang === 'bn';

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
          {isBn ? 'সেটিংস ও পছন্দসমূহ' : 'Settings'}
        </h1>
        <p className="text-xs sm:text-sm text-[#52525B]">
          {isBn
            ? 'ড্যাশবোর্ডের ভাষা, নোটিফিকেশন অ্যালার্ট, এবং নিরাপত্তা সেটিংস পরিচালনা করুন।'
            : 'Configure dashboard language, order alert preferences, and workspace tools.'}
        </p>
      </section>

      {/* Preferences Card */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F4F4F5] overflow-hidden">
        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
              <Languages className="w-4 h-4 text-[#171717]" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#171717]">
                {isBn ? 'ড্যাশবোর্ডের ভাষা' : 'Dashboard Language'}
              </p>
              <p className="text-xs text-[#52525B]">
                {isBn
                  ? 'বাংলা এবং ইংরেজি ভাষার মধ্যে পরিবর্তন করুন।'
                  : 'Switch interface labels between English and Bengali.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            {isBn ? 'English-এ দেখুন' : 'বাংলায় দেখুন'}
          </button>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
              <Volume2 className="w-4 h-4 text-[#171717]" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#171717]">
                {isBn ? 'নতুন অর্ডার সাউন্ড অ্যালার্ট' : 'New Order Sound Alerts'}
              </p>
              <p className="text-xs text-[#52525B]">
                {isBn
                  ? 'ড্যাশবোর্ড খোলা অবস্থায় নতুন পেন্ডিং অর্ডার এলে হালকা শব্দের অ্যালার্ট দেবে।'
                  : 'Play a subtle chime when a new pending order arrives while active.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={soundAlertsEnabled}
            aria-label="New Order Sound Alerts"
            onClick={onToggleSoundAlerts}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              soundAlertsEnabled ? 'bg-[#171717]' : 'bg-[#D4D4D8]'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                soundAlertsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4 text-[#171717]" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-[#171717]">
                {isBn ? 'সংরক্ষিত পণ্যের খসড়া মুছুন' : 'Clear Saved Product Drafts'}
              </p>
              <p className="text-xs text-[#52525B]">
                {isBn
                  ? 'ব্রাউজারে সংরক্ষিত অসম্পূর্ণ নতুন পণ্যের খসড়া রিসেট করুন।'
                  : 'Remove locally cached unfinished product form drafts on this device.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearLocalDrafts}
            className="min-h-[38px] px-3.5 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] whitespace-nowrap shrink-0 transition-colors"
          >
            {isBn ? 'খসড়া মুছুন' : 'Clear Drafts'}
          </button>
        </div>
      </section>

      {/* Account & Security Overview */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
            <h2 className="text-sm font-bold text-[#171717]">
              {isBn ? 'অ্যাকাউন্ট ও নিরাপত্তা' : 'Account & Security'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoProfile}
            className="text-xs font-semibold text-[#E05248] hover:underline"
          >
            {isBn ? 'প্রোফাইল এডিট করুন' : 'Edit Store Profile'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F8F9FA] border border-[#E5E7EB] rounded-lg p-3.5">
          <div>
            <p className="text-[#71717A]">{isBn ? 'শপের নাম' : 'Store Name'}</p>
            <p className="font-semibold text-[#171717] mt-0.5">
              {seller.shopName}
            </p>
          </div>
          <div>
            <p className="text-[#71717A]">
              {isBn ? 'রেজিস্টার্ড মোবাইল' : 'Registered Mobile'}
            </p>
            <p className="font-mono font-semibold text-[#171717] mt-0.5">
              {seller.phone}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#52525B] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            <span>
              {isBn
                ? '৪-ডিজিট PIN পরিবর্তনের জন্য মার্চেন্ট সাপোর্টের সাথে যোগাযোগ করুন।'
                : 'Need a 4-digit PIN reset? Contact verified Partner Support.'}
            </span>
          </p>
          <button
            type="button"
            onClick={onGoSupport}
            className="min-h-[34px] px-3 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] self-start sm:self-auto whitespace-nowrap"
          >
            {isBn ? 'সাপোর্ট' : 'Contact Support'}
          </button>
        </div>
      </section>

      {pushSlot}

      <SellerPWAInstallButton lang={lang} />

      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[46px] rounded-xl border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#DC2626] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>{isBn ? 'লগআউট করুন' : 'Sign Out'}</span>
      </button>
    </div>
  );
}
