import React, {useMemo, useState} from 'react';
import {CheckCircle2, Wallet, XCircle} from 'lucide-react';
import type {AdminOverviewData, SellerOrderItem} from '../../types';
import {
  adminCancelOrderItemApi,
  adminSettleOrderItemApi,
} from '../../services/sellerApi';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang} from './adminI18n';
import {
  ConfirmDialog,
  EmptyState,
  MetricTile,
  SkeletonRows,
  StatusBadge,
  formatShortDate,
  statusTone,
} from './adminUi';

interface AdminFinancePanelProps {
  lang: AdminLang;
  overview: AdminOverviewData | null;
  orderItems: SellerOrderItem[];
  loading: boolean;
  onChanged: () => Promise<void>;
}

export function AdminFinancePanel({
  lang,
  overview,
  orderItems,
  loading,
  onChanged,
}: AdminFinancePanelProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SellerOrderItem | null>(null);

  const visible = useMemo(() => {
    return orderItems.filter((oi) => {
      if (filter === 'pending')
        return oi.settlementStatus === 'pending' && oi.fulfillmentStatus !== 'Cancelled';
      if (filter === 'paid') return oi.settlementStatus === 'paid';
      return true;
    });
  }, [orderItems, filter]);

  const handleSettle = async (item: SellerOrderItem) => {
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await adminSettleOrderItemApi(item.id);
      setNotice(
        t(
          lang,
          `${item.orderNumber} সেটেলমেন্ট পরিশোধিত হিসেবে চিহ্নিত হয়েছে।`,
          `${item.orderNumber} marked as settled.`,
        ),
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Settlement failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setError(null);
    try {
      await adminCancelOrderItemApi(cancelTarget.id);
      setCancelTarget(null);
      setNotice(t(lang, 'অর্ডার আইটেম বাতিল ও সমন্বয় করা হয়েছে।', 'Order item cancelled & adjusted.'));
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && orderItems.length === 0) {
    return <SkeletonRows rows={5} />;
  }

  const k = overview?.kpis;

  return (
    <div className="space-y-5">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {k && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricTile
            label={t(lang, 'মোট অর্ডার মূল্য (GMV)', 'Order Value (GMV)')}
            value={formatBdt(k.gmvOrderValue)}
          />
          <MetricTile
            label={t(lang, 'প্ল্যাটফর্ম কমিশন আয়', 'Platform Commission')}
            value={formatBdt(k.platformRevenue)}
            tone="emerald"
          />
          <MetricTile
            label={t(lang, 'মার্চেন্ট প্রদেয় (বাকি)', 'Pending Payouts')}
            value={formatBdt(k.pendingSettlements)}
            tone={k.pendingSettlements > 0 ? 'amber' : 'default'}
          />
          <MetricTile
            label={t(lang, 'মোট পরিশোধিত', 'Paid Settlements')}
            value={formatBdt(k.paidSettlements)}
            tone="emerald"
          />
          <MetricTile
            label={t(lang, 'মোট ছাড় (ডিসকাউন্ট)', 'Discounts Given')}
            value={formatBdt(k.totalDiscounts)}
          />
          <MetricTile
            label={t(lang, 'ডেলিভারি চার্জ সংগ্রহ', 'Delivery Collected')}
            value={formatBdt(k.deliveryChargesCollected)}
          />
          <MetricTile
            label={t(lang, 'পার্টনার কমিশন (২%)', 'Partner Commission')}
            value={formatBdt(k.partnerCommissionTotal)}
          />
          <MetricTile
            label={t(lang, 'বাতিল / রিফান্ড', 'Refunds / Cancelled')}
            value={formatBdt(k.totalRefunds)}
            tone={k.totalRefunds > 0 ? 'crimson' : 'default'}
          />
        </div>
      )}

      <div className="flex items-center gap-2">
        {(
          [
            ['all', t(lang, 'সব লেনদেন', 'All Items')],
            ['pending', t(lang, 'বাকি পেআউট', 'Pending')],
            ['paid', t(lang, 'পরিশোধিত', 'Paid')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
              filter === id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো সেটেলমেন্ট রেকর্ড নেই', 'No ledger items in this view')}
          description={t(
            lang,
            'মাল্টি-ভেন্ডর অর্ডার এলে কমিশন ও মার্চেন্ট নেট পেআউট এখানে স্বয়ংক্রিয়ভাবে হিসাব হবে।',
            'Order commissions and merchant payouts are calculated here automatically.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অর্ডার / তারিখ', 'Order / Date')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'মার্চেন্ট', 'Merchant')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'মোট', 'Gross')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'কমিশন', 'Comm.')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'নেট প্রদেয়', 'Net Payable')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'পেমেন্ট', 'Settlement')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((item) => {
                  const netAfterSubsidy = Math.max(
                    0,
                    item.netPayable - item.sellerDeliverySubsidy,
                  );
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <p className="font-mono tabular-nums font-bold text-slate-900">
                          {item.orderNumber}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {formatShortDate(item.createdAt)}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <p className="font-medium text-slate-800">{item.shopName}</p>
                        <p className="text-[11px] text-slate-500 truncate max-w-[160px]">
                          {item.productName} × {item.quantity}
                        </p>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatBdt(item.grossAmount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800">
                        {formatBdt(item.commissionAmount)}
                        <span className="text-[10px] text-slate-500 ml-1">
                          ({Math.round(item.commissionRateSnapshot * 100)}%)
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatBdt(netAfterSubsidy)}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusBadge tone={statusTone(item.settlementStatus)}>
                          {item.settlementStatus}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {item.fulfillmentStatus !== 'Cancelled' &&
                            item.settlementStatus === 'pending' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleSettle(item)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-emerald-800 text-white rounded hover:bg-emerald-900 cursor-pointer disabled:opacity-50"
                              >
                                <Wallet className="w-3 h-3" />
                                <span>{t(lang, 'পেইড', 'Settle')}</span>
                              </button>
                            )}
                          {item.fulfillmentStatus !== 'Cancelled' &&
                            item.settlementStatus !== 'paid' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => setCancelTarget(item)}
                                className="p-1.5 text-rose-700 border border-slate-200 rounded hover:bg-rose-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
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
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        lang={lang}
        title={t(lang, 'অর্ডার আইটেম বাতিল করবেন?', 'Cancel & adjust item?')}
        description={t(
          lang,
          `${cancelTarget?.orderNumber || ''} বাতিল করলে মার্চেন্ট লেজার সমন্বয় ও স্টক রিস্টোর হবে।`,
          `${cancelTarget?.orderNumber || ''} will be marked cancelled, restoring stock and adjusting the ledger.`,
        )}
        confirmLabel={t(lang, 'হ্যাঁ, বাতিল', 'Confirm cancel')}
        loading={Boolean(cancelTarget && busyId === cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleCancel()}
      />
    </div>
  );
}
