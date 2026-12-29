import React, {useCallback, useEffect, useState} from 'react';
import {
  Ban,
  CheckCircle2,
  Loader2,
  Percent,
  Plus,
  RefreshCw,
  Store,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  AdminSellerSummary,
  MarketplaceSettings,
  SellerOrderItem,
} from '../../types';
import {
  adminCancelOrderItemApi,
  adminFetchOrderItemsApi,
  adminFetchSellersApi,
  adminFetchSettingsApi,
  adminSettleOrderItemApi,
  adminUpdateSellerStatusApi,
  adminUpdateSettingsApi,
} from '../../services/sellerApi';
import {formatBdt} from '../../utils/imageUtils';

export function AdminMarketplacePanel() {
  const [settings, setSettings] = useState<MarketplaceSettings | null>(null);
  const [commissionPct, setCommissionPct] = useState('10');
  const [newCategory, setNewCategory] = useState('');
  const [sellers, setSellers] = useState<AdminSellerSummary[]>([]);
  const [orderItems, setOrderItems] = useState<SellerOrderItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [savingRate, setSavingRate] = useState(false);
  const [savingCat, setSavingCat] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, sellersRes, itemsRes] = await Promise.all([
        adminFetchSettingsApi(),
        adminFetchSellersApi(),
        adminFetchOrderItemsApi(),
      ]);
      setSettings(sRes);
      setCommissionPct(String(Math.round(sRes.commissionRate * 1000) / 10));
      setSellers(sellersRes);
      setOrderItems(itemsRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'মার্কেটপ্লেস তথ্য লোড করা যায়নি। আবার অ্যাডমিন পিন দিয়ে আনলক করুন।',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const num = Number(commissionPct);
    if (!Number.isFinite(num) || num < 10 || num > 15) {
      setError('কমিশন রেট অবশ্যই ১০% থেকে ১৫%-এর মধ্যে হতে হবে।');
      return;
    }
    setSavingRate(true);
    try {
      const updated = await adminUpdateSettingsApi({
        commissionRate: num / 100,
      });
      setSettings(updated);
      setCommissionPct(String(Math.round(updated.commissionRate * 1000) / 10));
      setNotice(
        `কমিশন রেট ${Math.round(updated.commissionRate * 1000) / 10}% হিসেবে সেভ হয়েছে (নতুন অর্ডারের জন্য প্রযোজ্য)।`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'কমিশন রেট সেভ করা যায়নি।',
      );
    } finally {
      setSavingRate(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategory.trim();
    if (!clean) return;
    setSavingCat(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminUpdateSettingsApi({addCategory: clean});
      setSettings(updated);
      setNewCategory('');
      setNotice(`"${clean}" ক্যাটাগরি যুক্ত হয়েছে।`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্যাটাগরি যুক্ত হয়নি।');
    } finally {
      setSavingCat(false);
    }
  };

  const handleRemoveCategory = async (cat: string) => {
    setBusyId(`cat:${cat}`);
    setError(null);
    try {
      const updated = await adminUpdateSettingsApi({removeCategory: cat});
      setSettings(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ক্যাটাগরি মুছা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSellerStatus = async (seller: AdminSellerSummary) => {
    const next =
      seller.accountStatus === 'active' ? 'suspended' : 'active';
    setBusyId(seller.sellerId);
    setError(null);
    try {
      await adminUpdateSellerStatusApi(seller.sellerId, next);
      setSellers((prev) =>
        prev.map((s) =>
          s.sellerId === seller.sellerId ? {...s, accountStatus: next} : s,
        ),
      );
      setNotice(
        `${seller.shopName} এখন ${next === 'active' ? 'Active' : 'Suspended'}।`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'মার্চেন্ট স্ট্যাটাস বদলানো যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSettleItem = async (item: SellerOrderItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await adminSettleOrderItemApi(item.id);
      setOrderItems((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o)),
      );
      void loadAll();
      setNotice(`${item.orderNumber} সেটেলমেন্ট Paid হিসেবে মার্ক করা হয়েছে।`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'সেটেলমেন্ট আপডেট করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelItem = async (item: SellerOrderItem) => {
    setBusyId(item.id);
    setError(null);
    try {
      const updated = await adminCancelOrderItemApi(item.id);
      setOrderItems((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o)),
      );
      void loadAll();
      setNotice(`${item.orderNumber} বাতিল ও লেজার অ্যাডজাস্ট করা হয়েছে।`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'অর্ডার বাতিল করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !settings) {
    return (
      <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-2">
        <Loader2 className="w-6 h-6 animate-spin text-[#065F46] mx-auto" />
        <p className="text-sm text-[#52525B]">মার্কেটপ্লেস তথ্য লোড হচ্ছে...</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#18181B]">
            মাল্টি-মার্চেন্ট, কমিশন ও সেটেলমেন্ট কন্ট্রোল
          </h2>
          <p className="text-xs text-[#52525B]">
            কমিশন রেট বদলালেও পুরোনো অর্ডারের কমিশন স্ন্যাপশট অপরিবর্তিত থাকে।
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-zinc-300 bg-white text-xs font-medium hover:bg-zinc-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          রিফ্রেশ
        </button>
      </div>

      {error && (
        <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
          {error}
        </div>
      )}
      {notice && (
        <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
          {notice}
        </div>
      )}

      {/* Commission Rate & Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSaveCommission}
          className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Percent className="w-4 h-4 text-[#065F46]" />
            <h3 className="text-sm font-bold text-[#18181B]">
              প্ল্যাটফর্ম কমিশন রেট (১০% – ১৫%)
            </h3>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>নির্বাচিত কমিশন রেট</span>
              <span className="font-mono text-base text-[#065F46]">
                {commissionPct}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={15}
              step={0.5}
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className="w-full accent-[#065F46]"
            />
            <div className="flex justify-between text-[10px] text-zinc-500 font-mono">
              <span>10%</span>
              <span>12.5%</span>
              <span>15%</span>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingRate}
            className="min-h-[40px] px-4 rounded-lg bg-[#065F46] hover:bg-[#064E3B] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            {savingRate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            কমিশন রেট সেভ করুন
          </button>
        </form>

        <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#18181B]">
            কাস্টম ক্যাটাগরি ম্যানেজমেন্ট
          </h3>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="নতুন ক্যাটাগরি (যেমন: Punjabi Set)"
              className="flex-1 min-h-[40px] px-3 text-xs border border-zinc-300 rounded-lg focus:border-[#065F46] focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingCat || !newCategory.trim()}
              className="min-h-[40px] px-3.5 rounded-lg bg-[#1C1E21] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              যোগ
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {(settings?.customCategories ?? []).length === 0 ? (
              <p className="text-xs text-zinc-500">
                কোনো অতিরিক্ত কাস্টম ক্যাটাগরি নেই।
              </p>
            ) : (
              (settings?.customCategories ?? []).map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-xs font-medium"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    disabled={busyId === `cat:${cat}`}
                    onClick={() => void handleRemoveCategory(cat)}
                    aria-label={`Remove ${cat}`}
                    className="text-zinc-500 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Sellers Directory */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-[#065F46]" />
            <h3 className="text-sm font-bold text-[#18181B]">
              নিবন্ধিত মার্চেন্ট তালিকা ({sellers.length})
            </h3>
          </div>
        </div>
        {sellers.length === 0 ? (
          <p className="p-6 text-center text-xs text-zinc-500">
            এখনো কোনো মার্চেন্ট রেজিস্ট্রেশন করেননি।
          </p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {sellers.map((s) => (
              <div
                key={s.sellerId}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#18181B]">
                      {s.shopName}
                    </p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        s.accountStatus === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {s.accountStatus}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600">
                    {s.ownerName} · {s.phone} · {s.pickupLocationLabel}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500">
                    Orders: {s.stats.ordersCount} · Gross:{' '}
                    {formatBdt(s.stats.grossSales)} · Comm:{' '}
                    {formatBdt(s.stats.totalCommission)} · Pending:{' '}
                    {formatBdt(s.stats.pendingSettlement)} · Paid:{' '}
                    {formatBdt(s.stats.paidSettlement)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === s.sellerId}
                  onClick={() => void handleToggleSellerStatus(s)}
                  className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                    s.accountStatus === 'active'
                      ? 'border border-red-200 text-red-700 hover:bg-red-50'
                      : 'bg-[#065F46] text-white hover:bg-[#064E3B]'
                  }`}
                >
                  {s.accountStatus === 'active' ? (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      Suspend
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Activate
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Order Items & Settlements */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-100 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#065F46]" />
          <h3 className="text-sm font-bold text-[#18181B]">
            মার্চেন্ট অর্ডার আইটেম ও সেটেলমেন্ট ({orderItems.length})
          </h3>
        </div>
        {orderItems.length === 0 ? (
          <p className="p-6 text-center text-xs text-zinc-500">
            এখনো কোনো স্প্লিট অর্ডার আইটেম তৈরি হয়নি।
          </p>
        ) : (
          <div className="divide-y divide-zinc-100">
            {orderItems.map((item) => {
              const netAfterSubsidy = Math.max(
                0,
                item.netPayable - item.sellerDeliverySubsidy,
              );
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="font-bold text-[#18181B]">
                      {item.orderNumber} · {item.shopName} — {item.productName}{' '}
                      × {item.quantity}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-600">
                      Gross: {formatBdt(item.grossAmount)} · Comm (
                      {Math.round(item.commissionRateSnapshot * 100)}%):{' '}
                      {formatBdt(item.commissionAmount)} · Net:{' '}
                      {formatBdt(netAfterSubsidy)}
                      {item.sellerDeliverySubsidy > 0
                        ? ` (Merchant Sub: -${formatBdt(item.sellerDeliverySubsidy)})`
                        : ''}
                      {item.platformDeliverySubsidy > 0
                        ? ` (Platform Sub: ${formatBdt(item.platformDeliverySubsidy)})`
                        : ''}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Status: <strong>{item.fulfillmentStatus}</strong> ·
                      Payment: <strong>{item.paymentStatus}</strong> ·
                      Settlement: <strong>{item.settlementStatus}</strong>
                    </p>
                  </div>

                  {item.fulfillmentStatus !== 'Cancelled' && (
                    <div className="flex items-center gap-2 shrink-0">
                      {item.settlementStatus !== 'paid' && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleSettleItem(item)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#065F46] hover:bg-[#064E3B] text-white text-[11px] font-semibold"
                        >
                          Mark COD Paid & Settled
                        </button>
                      )}
                      {item.fulfillmentStatus !== 'Delivered' &&
                        item.settlementStatus !== 'paid' && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => void handleCancelItem(item)}
                            className="min-h-[36px] px-3 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
