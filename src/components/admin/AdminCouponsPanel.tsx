import {useCallback, useEffect, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  TicketPercent,
} from 'lucide-react';
import {
  adminFetchCouponsOverviewApi,
  adminRetryCouponNotificationApi,
} from '../../services/sellerApi';
import type {
  AdminCouponsOverview,
  CouponNotificationLog,
} from '../../types';
import {formatBdt} from '../../utils/imageUtils';

type OwnerFilter = 'ALL' | 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
type StatusFilter = 'ALL' | 'sent' | 'failed' | 'pending';

export function AdminCouponsPanel() {
  const [data, setData] = useState<AdminCouponsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetchCouponsOverviewApi();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'কুপন ও WhatsApp লগ লোড করা যায়নি। আবার অ্যাডমিন পিন দিয়ে আনলক করুন।',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRetry = async (log: CouponNotificationLog) => {
    setRetryingId(log.id);
    setError(null);
    setNotice(null);
    try {
      const updatedRecord = await adminRetryCouponNotificationApi(log.id);
      if (updatedRecord.status === 'sent') {
        setNotice(
          `${log.couponOwner} (${log.recipientPhoneLocal}) নম্বরে WhatsApp নোটিফিকেশন সফলভাবে পাঠানো হয়েছে।`,
        );
      } else {
        setError(
          updatedRecord.lastError ||
            'WhatsApp নোটিফিকেশন পাঠানো যায়নি। সার্ভার কনফিগারেশন যাচাই করুন।',
        );
      }
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'পুনরায় নোটিফিকেশন পাঠাতে সমস্যা হয়েছে।',
      );
    } finally {
      setRetryingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#065F46]" />
      </div>
    );
  }

  const kpis = data?.kpis ?? {
    totalCouponOrders: 0,
    totalEligiblePurchaseAmount: 0,
    totalCustomerSavings: 0,
    totalPartnerCommission: 0,
    sentCount: 0,
    failedCount: 0,
    pendingCount: 0,
  };

  const notifications = (data?.notifications ?? []).filter((item) => {
    if (ownerFilter !== 'ALL' && item.couponOwner !== ownerFilter) return false;
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'pending') {
        return item.status === 'pending' || item.status === 'sending';
      }
      if (item.status !== statusFilter) return false;
    }
    return true;
  });

  const statusBadgeClass = (status: CouponNotificationLog['status']) => {
    if (status === 'sent') {
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
    if (status === 'failed') {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  const statusLabel = (status: CouponNotificationLog['status']) => {
    if (status === 'sent') return 'Sent';
    if (status === 'failed') return 'Failed';
    if (status === 'sending') return 'Sending';
    return 'Pending';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <TicketPercent className="w-5 h-5 text-[#E05344]" />
          <div>
            <h2 className="font-display text-xl font-bold text-[#18181B]">
              ২% পার্টনার কুপন ও WhatsApp নোটিফিকেশন
            </h2>
            <p className="text-xs text-[#71717A]">
              Nadman, Mister, Roni ও Ridoy কুপন ব্যবহার, কমিশন হিসাব এবং Meta Cloud API ডেলিভারি লগ
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-zinc-200 bg-white hover:bg-zinc-50 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>রিফ্রেশ</span>
        </button>
      </div>

      {/* WhatsApp Cloud API Config Status */}
      <div
        className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
          data?.whatsappConfigured
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {data?.whatsappConfigured ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="font-semibold">
              {data?.whatsappConfigured
                ? 'Meta WhatsApp Cloud API সংযুক্ত আছে'
                : 'Meta WhatsApp Cloud API সিক্রেট এখনো সেট করা হয়নি'}
            </p>
            <p className="text-[11px] opacity-90">
              {data?.whatsappConfigured
                ? data.hasTemplateFallback
                  ? 'ফ্রি-ফর্ম মেসেজ এবং ২৪-ঘণ্টা উইন্ডো fallback টেমপ্লেট (WHATSAPP_TEMPLATE_NAME) উভয়ই সক্রিয়।'
                  : 'ফ্রি-ফর্ম টেক্সট মেসেজ সক্রিয়। ২৪ ঘণ্টার বাইরে মেসেজ পাঠাতে চাইলে সার্ভার এনভায়রনমেন্টে WHATSAPP_TEMPLATE_NAME যোগ করুন।'
                : 'অটোমেটিক মেসেজ পাঠাতে সার্ভার এনভায়রনমেন্টে WHATSAPP_ACCESS_TOKEN ও WHATSAPP_PHONE_NUMBER_ID সেট করুন। কুপন অর্ডারগুলো লগে সংরক্ষিত থাকবে এবং পরে Retry করা যাবে।'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-3 rounded-lg">
          {notice}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">কুপন অর্ডার</p>
          <p className="font-mono text-2xl font-bold text-[#18181B] tabular-nums">
            {kpis.totalCouponOrders}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">মোট যোগ্য ক্রয়মূল্য</p>
          <p className="font-mono text-xl font-bold text-[#18181B] tabular-nums">
            {formatBdt(kpis.totalEligiblePurchaseAmount)}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">কাস্টমার ২% ছাড়</p>
          <p className="font-mono text-xl font-bold text-[#065F46] tabular-nums">
            {formatBdt(kpis.totalCustomerSavings)}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">পার্টনার কমিশন (২%)</p>
          <p className="font-mono text-xl font-bold text-[#E05344] tabular-nums">
            {formatBdt(kpis.totalPartnerCommission)}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">WhatsApp Sent</p>
          <p className="font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {kpis.sentCount}
          </p>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5 space-y-1">
          <p className="text-[11px] text-zinc-500 font-medium">Failed / Pending</p>
          <p className="font-mono text-2xl font-bold text-rose-700 tabular-nums">
            {kpis.failedCount + kpis.pendingCount}
          </p>
        </div>
      </div>

      {/* 4 Partner Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(data?.ownerSummary ?? []).map((partner) => (
          <div
            key={partner.canonicalCode}
            className="bg-white border border-zinc-200 rounded-xl p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-[#18181B]">
                  {partner.owner}
                </p>
                <p className="text-[11px] font-mono text-zinc-500">
                  {partner.canonicalCode} · {partner.whatsappLocal}
                </p>
              </div>
              <span className="px-2 py-0.5 text-[11px] font-mono font-semibold bg-zinc-100 text-[#18181B] rounded-md">
                {partner.usesCount} বার
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-100 grid grid-cols-2 gap-2 text-xs">
              <div>
                <p className="text-[10px] text-zinc-500">মোট অর্ডার মূল্য</p>
                <p className="font-mono font-semibold text-[#18181B] tabular-nums">
                  {formatBdt(partner.eligiblePurchaseAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-zinc-500">২% কমিশন</p>
                <p className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatBdt(partner.commissionAmount)}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'Nadman', 'Mister', 'Roni', 'Ridoy'] as OwnerFilter[]).map(
              (owner) => (
                <button
                  key={owner}
                  type="button"
                  onClick={() => setOwnerFilter(owner)}
                  className={`px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer transition-colors ${
                    ownerFilter === owner
                      ? 'bg-[#171717] text-white border-[#171717]'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:text-[#18181B]'
                  }`}
                >
                  {owner === 'ALL' ? 'সব পার্টনার' : owner}
                </button>
              ),
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'sent', 'failed', 'pending'] as StatusFilter[]).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-[#065F46] text-white border-[#065F46]'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:text-[#18181B]'
                  }`}
                >
                  {st === 'ALL'
                    ? 'সব স্ট্যাটাস'
                    : st === 'sent'
                      ? 'Sent'
                      : st === 'failed'
                        ? 'Failed'
                        : 'Pending'}
                </button>
              ),
            )}
          </div>
        </div>

        {/* Notification Log List */}
        {notifications.length === 0 ? (
          <div className="py-12 text-center space-y-2 text-zinc-500">
            <MessageSquare className="w-7 h-7 mx-auto text-zinc-300" />
            <p className="text-sm">
              এই ফিল্টারে এখনো কোনো কুপন ব্যবহার বা WhatsApp নোটিফিকেশন লগ নেই।
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-200">
            {notifications.map((log) => {
              const createdLabel = log.createdAt
                ? new Date(log.createdAt).toLocaleString('bn-BD', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <div
                  key={log.id}
                  className="py-3.5 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#18181B]">
                        {log.orderNumber || log.orderId}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold border rounded-md ${statusBadgeClass(log.status)}`}
                      >
                        {statusLabel(log.status)}
                      </span>
                      <span className="font-semibold text-[#065F46]">
                        {log.couponOwner} ({log.couponCode})
                      </span>
                      {log.couponInputRaw &&
                        log.couponInputRaw.toUpperCase() !== log.couponCode && (
                          <span className="text-[11px] text-zinc-500 font-mono">
                            input: &quot;{log.couponInputRaw}&quot;
                          </span>
                        )}
                      {createdLabel && (
                        <span className="text-[11px] text-zinc-400 font-mono">
                          {createdLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600">
                      <span>
                        কাস্টমার:{' '}
                        <strong className="text-[#18181B]">
                          {log.customerName}
                        </strong>
                      </span>
                      <span>
                        WhatsApp:{' '}
                        <span className="font-mono text-[#18181B]">
                          {log.recipientPhoneLocal}
                        </span>
                      </span>
                      <span>
                        Purchase:{' '}
                        <strong className="font-mono text-[#18181B] tabular-nums">
                          {formatBdt(log.eligiblePurchaseAmount)}
                        </strong>
                      </span>
                      <span>
                        ২% Commission:{' '}
                        <strong className="font-mono text-emerald-700 tabular-nums">
                          {formatBdt(log.commissionAmount)}
                        </strong>
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        Attempts: {log.attempts}
                        {log.deliveryMode ? ` · ${log.deliveryMode}` : ''}
                      </span>
                    </div>

                    {log.lastError && log.status !== 'sent' && (
                      <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1 inline-block">
                        {log.lastError}
                      </p>
                    )}
                    {log.metaMessageId && (
                      <p className="text-[11px] text-zinc-400 font-mono truncate">
                        Meta ID: {log.metaMessageId}
                      </p>
                    )}
                  </div>

                  {log.status !== 'sent' && (
                    <div className="shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRetry(log)}
                        disabled={retryingId === log.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#18181B] hover:bg-zinc-800 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {retryingId === log.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Retry WhatsApp</span>
                      </button>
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
