import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  Printer,
  Search,
  XCircle,
} from 'lucide-react';
import {ORDER_STATUSES, type OrderStatus, type StoreOrder} from '../../types';
import {adminUpdateOrderStatusApi} from '../../services/adminApi';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang} from './adminI18n';
import {
  ConfirmDialog,
  EmptyState,
  SkeletonRows,
  StatusBadge,
  formatDateTime,
  statusTone,
} from './adminUi';

interface AdminOrdersPanelProps {
  lang: AdminLang;
  orders: StoreOrder[];
  loading: boolean;
  onOrdersChanged: () => Promise<void>;
}

const PAGE_SIZE = 25;

export function AdminOrdersPanel({
  lang,
  orders,
  loading,
  onOrdersChanged,
}: AdminOrdersPanelProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<StoreOrder | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<StoreOrder | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((ord) => {
      if (statusFilter !== 'ALL' && ord.status !== statusFilter) return false;
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.phoneNumber.toLowerCase().includes(q) ||
        (ord.shopName || ord.sellerName || '').toLowerCase().includes(q) ||
        ord.itemName.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleStatusChange = async (order: StoreOrder, nextStatus: OrderStatus) => {
    if (nextStatus === 'Cancelled') {
      setCancelTarget(order);
      setCancelReason('');
      return;
    }
    setBusyId(order.id);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateOrderStatusApi(order.id, nextStatus);
      setNotice(
        t(
          lang,
          `${order.orderNumber} স্ট্যাটাস → ${nextStatus} আপডেট হয়েছে।`,
          `${order.orderNumber} updated to ${nextStatus}.`,
        ),
      );
      await onOrdersChanged();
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

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setError(null);
    try {
      await adminUpdateOrderStatusApi(
        cancelTarget.id,
        'Cancelled',
        cancelReason.trim() || 'Cancelled by admin',
      );
      setNotice(
        t(
          lang,
          `${cancelTarget.orderNumber} বাতিল করা হয়েছে (স্টক রিস্টোর হয়েছে)।`,
          `${cancelTarget.orderNumber} cancelled and stock restored.`,
        ),
      );
      setCancelTarget(null);
      await onOrdersChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t(lang, 'অর্ডার বাতিল করা যায়নি।', 'Could not cancel order.'),
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading && orders.length === 0) {
    return <SkeletonRows rows={6} />;
  }

  return (
    <div className="space-y-4">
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

      {/* Search & Status Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder={t(
              lang,
              'অর্ডার নং, ফোন, কাস্টমার বা মার্চেন্ট খুঁজুন...',
              'Search order #, phone, customer or merchant...',
            )}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {['ALL', ...ORDER_STATUSES].map((st) => {
            const active = statusFilter === st;
            const count =
              st === 'ALL'
                ? orders.length
                : orders.filter((o) => o.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {st === 'ALL' ? t(lang, 'সব', 'All') : st}{' '}
                <span className="font-mono tabular-nums opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো অর্ডার পাওয়া যায়নি', 'No matching orders')}
          description={t(
            lang,
            'ফিল্টার বা সার্চ শব্দ পরিবর্তন করে আবার চেষ্টা করুন।',
            'Try clearing your search or choosing a different status filter.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অর্ডার', 'Order')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'কাস্টমার', 'Customer')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'পণ্য ও মার্চেন্ট', 'Item / Merchant')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'মোট', 'Total')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'স্ট্যাটাস', 'Status')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(ord)}
                        className="font-mono tabular-nums font-bold text-slate-900 hover:text-emerald-800 hover:underline cursor-pointer"
                      >
                        {ord.orderNumber}
                      </button>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatDateTime(ord.createdAt)}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{ord.customerName}</p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {ord.phoneNumber}
                      </p>
                    </td>
                    <td className="py-3 px-4 max-w-[240px]">
                      <p className="font-medium text-slate-800 truncate">{ord.itemName}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ord.shopName || ord.sellerName} · {ord.deliveryArea}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <p className="font-mono tabular-nums font-bold text-slate-900">
                        {formatBdt(ord.totalAmount)}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {t(lang, 'ডেলিভারি', 'Del')}: {formatBdt(ord.deliveryCharge)}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge tone={statusTone(ord.status)}>{ord.status}</StatusBadge>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <select
                          aria-label={`Status for ${ord.orderNumber}`}
                          disabled={busyId === ord.id || ord.status === 'Cancelled'}
                          value={ord.status}
                          onChange={(e) =>
                            void handleStatusChange(ord, e.target.value as OrderStatus)
                          }
                          className="text-[11px] font-medium bg-white border border-slate-200 rounded-md px-2 py-1.5 focus:outline-none focus:border-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {ord.status !== 'Cancelled' && (
                          <button
                            type="button"
                            disabled={busyId === ord.id}
                            onClick={() => {
                              setCancelTarget(ord);
                              setCancelReason('');
                            }}
                            title={t(lang, 'বাতিল করুন', 'Cancel order')}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 border border-slate-200 rounded-md cursor-pointer disabled:opacity-40"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                {t(lang, `পৃষ্ঠা ${page} / ${totalPages}`, `Page ${page} / ${totalPages}`)}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40 cursor-pointer"
                >
                  {t(lang, 'পূর্বের', 'Prev')}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 border border-slate-200 rounded bg-white disabled:opacity-40 cursor-pointer"
                >
                  {t(lang, 'পরবর্তী', 'Next')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-5 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-mono tabular-nums text-base font-bold text-slate-900">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {formatDateTime(selectedOrder.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t(lang, 'প্রিন্ট', 'Print')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
                >
                  {t(lang, 'বন্ধ', 'Close')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-500">{t(lang, 'কাস্টমার', 'Customer')}</p>
                <p className="font-semibold text-slate-900">{selectedOrder.customerName}</p>
                <p className="font-mono tabular-nums text-slate-600">{selectedOrder.phoneNumber}</p>
              </div>
              <div>
                <p className="text-slate-500">{t(lang, 'স্ট্যাটাস', 'Status')}</p>
                <StatusBadge tone={statusTone(selectedOrder.status)}>
                  {selectedOrder.status}
                </StatusBadge>
                <p className="mt-1 text-slate-600">{selectedOrder.deliveryArea}</p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-500">{t(lang, 'ঠিকানা', 'Address')}</p>
                <p className="text-slate-800">{selectedOrder.fullAddress}</p>
              </div>
              {selectedOrder.notes && (
                <div className="col-span-2">
                  <p className="text-slate-500">{t(lang, 'নোট', 'Notes')}</p>
                  <p className="text-slate-800">{selectedOrder.notes}</p>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{t(lang, 'সাবটোটাল', 'Subtotal')}</span>
                <span className="font-mono tabular-nums">{formatBdt(selectedOrder.subtotalAmount)}</span>
              </div>
              {selectedOrder.discountAmount ? (
                <div className="flex justify-between text-emerald-800">
                  <span>{t(lang, 'ছাড়', 'Discount')} {selectedOrder.couponCodeApplied ? `(${selectedOrder.couponCodeApplied})` : ''}</span>
                  <span className="font-mono tabular-nums">-{formatBdt(selectedOrder.discountAmount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-600">{t(lang, 'ডেলিভারি চার্জ', 'Delivery')}</span>
                <span className="font-mono tabular-nums">{formatBdt(selectedOrder.deliveryCharge)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                <span>{t(lang, 'সর্বমোট (COD)', 'Total (COD)')}</span>
                <span className="font-mono tabular-nums">{formatBdt(selectedOrder.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Confirmation */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        lang={lang}
        title={t(lang, 'অর্ডার বাতিল করবেন?', 'Cancel this order?')}
        description={t(
          lang,
          `অর্ডার ${cancelTarget?.orderNumber || ''} বাতিল করলে স্টক পুনরায় যোগ হবে এবং মার্চেন্ট লেজার সমন্বয় হবে।`,
          `Cancelling ${cancelTarget?.orderNumber || ''} restores tracked stock and adjusts the merchant ledger.`,
        )}
        confirmLabel={t(lang, 'হ্যাঁ, বাতিল করুন', 'Yes, cancel')}
        loading={Boolean(cancelTarget && busyId === cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void confirmCancel()}
      >
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder={t(lang, 'বাতিলের কারণ লিখুন (ঐচ্ছিক)', 'Reason for cancellation (optional)')}
          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-rose-500"
        />
      </ConfirmDialog>
    </div>
  );
}
