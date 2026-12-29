import React, {useCallback, useEffect, useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  TicketPercent,
  Undo2,
} from 'lucide-react';
import {adminFetchCouponsOverviewApi} from '../../services/sellerApi';
import {adminSetPartnerMessageStatusApi} from '../../services/adminApi';
import type {
  AdminCouponsOverview,
  CouponNotificationLog,
} from '../../types';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang} from './adminI18n';
import {EmptyState, MetricTile, StatusBadge, formatDateTime} from './adminUi';

type OwnerFilter = 'ALL' | 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
type StatusFilter = 'ALL' | 'pending' | 'sent';

function buildPartnerMessageText(log: CouponNotificationLog): string {
  const formatAmount = (val: number) =>
    `৳${new Intl.NumberFormat('en-US', {maximumFractionDigits: 0}).format(
      Math.max(0, Math.round(val || 0)),
    )}`;
  return [
    'New Coupon Used!',
    '',
    `Customer Name: ${log.customerName || 'Customer'}`,
    '',
    `Purchase Amount: ${formatAmount(log.eligiblePurchaseAmount)}`,
    '',
    `Your 2% Commission: ${formatAmount(log.commissionAmount)}`,
  ].join('\n');
}

function buildWhatsAppDirectUrl(log: CouponNotificationLog): string {
  const rawPhone = (log.recipientPhoneE164 || log.recipientPhoneLocal || '').replace(/\D/g, '');
  const e164 = rawPhone.startsWith('880')
    ? rawPhone
    : rawPhone.startsWith('0')
      ? `88${rawPhone}`
      : rawPhone;
  const text = encodeURIComponent(buildPartnerMessageText(log));
  return `https://wa.me/${e164}?text=${text}`;
}

export function AdminCouponsPanel({lang = 'bn'}: {lang?: AdminLang}) {
  const [data, setData] = useState<AdminCouponsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
          : t(
              lang,
              'পার্টনার কুপন মেসেজ লোড করা যায়নি।',
              'Could not load partner coupon alerts.',
            ),
      );
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleCopy = async (log: CouponNotificationLog) => {
    const msg = buildPartnerMessageText(log);
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(log.id);
      setTimeout(() => setCopiedId((prev) => (prev === log.id ? null : prev)), 2000);
    } catch {
      setError(t(lang, 'কপি করা যায়নি। ম্যানুয়ালি সিলেক্ট করুন।', 'Could not copy automatically.'));
    }
  };

  const handleToggleSent = async (
    log: CouponNotificationLog,
    nextStatus: 'sent' | 'pending',
  ) => {
    setBusyId(log.id);
    setError(null);
    setNotice(null);
    try {
      await adminSetPartnerMessageStatusApi(log.id, nextStatus);
      setNotice(
        nextStatus === 'sent'
          ? t(
              lang,
              `${log.couponOwner}-কে পাঠানো হয়েছে হিসেবে চিহ্নিত হয়েছে।`,
              `Marked sent for ${log.couponOwner}.`,
            )
          : t(
              lang,
              `${log.couponOwner}-এর মেসেজ আবার বাকি তালিকায় রাখা হয়েছে।`,
              `Moved ${log.couponOwner} message back to pending.`,
            ),
      );
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t(lang, 'স্ট্যাটাস আপডেট করা যায়নি।', 'Failed to update status.'),
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-800" />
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
    const isSent = item.status === 'sent';
    if (statusFilter === 'sent' && !isSent) return false;
    if (statusFilter === 'pending' && isSent) return false;
    return true;
  });

  const unsentTotal = kpis.pendingCount + kpis.failedCount;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <TicketPercent className="w-5 h-5 text-emerald-800 shrink-0" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {t(
                lang,
                '২% পার্টনার কুপন ও কমিশন মেসেজ ইনবক্স',
                '2% Partner Coupons & Commission Inbox',
              )}
            </h2>
            <p className="text-xs text-slate-500">
              {t(
                lang,
                'Nadman, Mister, Roni ও Ridoy কোড ব্যবহার হলেই এখানে জমা হবে — নিজে এক ক্লিকে WhatsApp-এ বা কপি করে পাঠান।',
                'Every use of Nadman, Mister, Roni, or Ridoy appears here so you can send their commission message directly.',
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t(lang, 'রিফ্রেশ', 'Refresh')}</span>
        </button>
      </div>

      {/* Simple Direct-Send Info Notice (No API Required) */}
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-semibold">
            {t(
              lang,
              'কোনো WhatsApp API সেটআপের দরকার নেই',
              'No WhatsApp API Setup Required',
            )}
          </p>
          <p className="text-[11px] opacity-90">
            {t(
              lang,
              '৪টি পার্টনার কোডের ২% ছাড় ও ২% কমিশন হিসাব আগের মতোই অটোমেটিক কাজ করবে। অর্ডার হলেই এখানে মেসেজ আসবে — আপনি "WhatsApp-এ পাঠান" বা "কপি" দিয়ে পারসোনালি পাঠিয়ে "পাঠানো হয়েছে" টিক দিন।',
              'All 4 partner codes keep their automatic 2% discount and 2% commission tracking. Use "Send on WhatsApp" or "Copy" below, then mark each message as Sent.',
            )}
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-lg">
          {notice}
        </div>
      )}

      {/* KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <MetricTile
          label={t(lang, 'কুপন অর্ডার', 'Coupon Orders')}
          value={kpis.totalCouponOrders}
        />
        <MetricTile
          label={t(lang, 'মোট যোগ্য ক্রয়মূল্য', 'Eligible Purchase')}
          value={formatBdt(kpis.totalEligiblePurchaseAmount)}
        />
        <MetricTile
          label={t(lang, 'কাস্টমার ২% ছাড়', 'Buyer Savings')}
          value={formatBdt(kpis.totalCustomerSavings)}
          tone="emerald"
        />
        <MetricTile
          label={t(lang, 'পার্টনার কমিশন (২%)', 'Partner Comm.')}
          value={formatBdt(kpis.totalPartnerCommission)}
        />
        <MetricTile
          label={t(lang, 'মেসেজ বাকি', 'Unsent Alerts')}
          value={unsentTotal}
          tone={unsentTotal > 0 ? 'amber' : 'default'}
        />
        <MetricTile
          label={t(lang, 'পাঠানো হয়েছে', 'Marked Sent')}
          value={kpis.sentCount}
          tone="emerald"
        />
      </div>

      {/* 4 Partner Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(data?.ownerSummary ?? []).map((partner) => (
          <div
            key={partner.canonicalCode}
            className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{partner.owner}</p>
                <p className="text-[11px] font-mono tabular-nums text-slate-500">
                  {partner.canonicalCode} · {partner.whatsappLocal}
                </p>
              </div>
              <StatusBadge tone="neutral">
                <span className="font-mono tabular-nums">
                  {partner.usesCount} {t(lang, 'বার', 'uses')}
                </span>
              </StatusBadge>
            </div>
            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
              <div>
                <p className="text-[10px] text-slate-500">
                  {t(lang, 'মোট অর্ডার মূল্য', 'Total Sales')}
                </p>
                <p className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatBdt(partner.eligiblePurchaseAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-slate-500">
                  {t(lang, '২% কমিশন', '2% Commission')}
                </p>
                <p className="font-mono tabular-nums font-semibold text-emerald-800">
                  {formatBdt(partner.commissionAmount)}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Inbox List */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'Nadman', 'Mister', 'Roni', 'Ridoy'] as OwnerFilter[]).map(
              (owner) => (
                <button
                  key={owner}
                  type="button"
                  onClick={() => setOwnerFilter(owner)}
                  className={`px-2.5 py-1 text-[11px] font-semibold border rounded-md cursor-pointer ${
                    ownerFilter === owner
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {owner === 'ALL' ? t(lang, 'সব পার্টনার', 'All Partners') : owner}
                </button>
              ),
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {(['ALL', 'pending', 'sent'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-[11px] font-semibold border rounded-md cursor-pointer ${
                  statusFilter === st
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st === 'ALL'
                  ? t(lang, 'সব', 'All')
                  : st === 'pending'
                    ? t(lang, 'পাঠানো বাকি', 'Pending')
                    : t(lang, 'পাঠানো হয়েছে', 'Sent')}
              </button>
            ))}
          </div>
        </div>

        {notifications.length === 0 ? (
          <EmptyState
            title={t(lang, 'কোনো পার্টনার কুপন মেসেজ নেই', 'No partner coupon alerts yet')}
            description={t(
              lang,
              'ক্রেতারা NADMAN, MISTER, RONI বা RIDOY কোড ব্যবহার করলে তা এখানে অটোমেটিক চলে আসবে।',
              'When buyers apply NADMAN, MISTER, RONI, or RIDOY, the commission message appears right here.',
            )}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((log) => {
              const isSent = log.status === 'sent';
              const isCopied = copiedId === log.id;
              return (
                <div
                  key={log.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/60"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {log.orderNumber || log.orderId}
                      </span>
                      <StatusBadge tone={isSent ? 'emerald' : 'amber'}>
                        {isSent
                          ? t(lang, 'পাঠানো হয়েছে', 'Sent')
                          : t(lang, 'পাঠানো বাকি', 'Pending')}
                      </StatusBadge>
                      <span className="font-semibold text-emerald-800">
                        {log.couponOwner} ({log.couponCode})
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        {t(lang, 'কাস্টমার:', 'Customer:')}{' '}
                        <strong className="text-slate-900">{log.customerName}</strong>
                      </span>
                      <span>
                        {t(lang, 'নম্বর:', 'Phone:')}{' '}
                        <span className="font-mono tabular-nums text-slate-900">
                          {log.recipientPhoneLocal}
                        </span>
                      </span>
                      <span>
                        {t(lang, 'ক্রয়:', 'Purchase:')}{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {formatBdt(log.eligiblePurchaseAmount)}
                        </strong>
                      </span>
                      <span>
                        {t(lang, '২% কমিশন:', '2% Commission:')}{' '}
                        <strong className="font-mono tabular-nums text-emerald-800">
                          {formatBdt(log.commissionAmount)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Personal Send Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={buildWhatsAppDirectUrl(log)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{t(lang, 'WhatsApp-এ পাঠান', 'Send on WhatsApp')}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => void handleCopy(log)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isCopied
                          ? t(lang, 'কপি হয়েছে', 'Copied')
                          : t(lang, 'কপি', 'Copy')}
                      </span>
                    </button>

                    {!isSent ? (
                      <button
                        type="button"
                        disabled={busyId === log.id}
                        onClick={() => void handleToggleSent(log, 'sent')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {busyId === log.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{t(lang, 'পাঠানো হয়েছে', 'Mark Sent')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === log.id}
                        onClick={() => void handleToggleSent(log, 'pending')}
                        title={t(lang, 'আবার বাকি হিসেবে রাখুন', 'Mark pending')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'বাকি করুন', 'Undo')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
