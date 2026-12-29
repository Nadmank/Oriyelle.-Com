import React, {useMemo, useState} from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type {AdminMerchantDetail, AdminSellerSummary} from '../../types';
import {
  adminFetchMerchantDetailApi,
  adminUpdateSellerApprovalApi,
} from '../../services/adminApi';
import {adminUpdateSellerStatusApi} from '../../services/sellerApi';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang} from './adminI18n';
import {
  ConfirmDialog,
  EmptyState,
  SkeletonRows,
  StatusBadge,
  formatShortDate,
  statusTone,
} from './adminUi';

interface AdminMerchantsPanelProps {
  lang: AdminLang;
  sellers: AdminSellerSummary[];
  loading: boolean;
  onSellersChanged: () => Promise<void>;
}

type MerchantFilter = 'ALL' | 'pending' | 'approved' | 'suspended';

export function AdminMerchantsPanel({
  lang,
  sellers,
  loading,
  onSellersChanged,
}: AdminMerchantsPanelProps) {
  const [filter, setFilter] = useState<MerchantFilter>('ALL');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    seller: AdminSellerSummary;
    type: 'suspend' | 'reject';
  } | null>(null);

  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<AdminMerchantDetail | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sellers.filter((s) => {
      const ap = s.approvalStatus || 'approved';
      if (filter === 'pending' && ap !== 'pending') return false;
      if (filter === 'approved' && (ap !== 'approved' || s.accountStatus === 'suspended'))
        return false;
      if (filter === 'suspended' && s.accountStatus !== 'suspended') return false;
      if (!q) return true;
      return (
        s.shopName.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });
  }, [sellers, filter, query]);

  const handleApprove = async (seller: AdminSellerSummary) => {
    setBusyId(seller.sellerId);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateSellerApprovalApi(seller.sellerId, 'approved');
      setNotice(
        t(
          lang,
          `"${seller.shopName}" অনুমোদিত হয়েছে — এখন পণ্য পাবলিশ করতে পারবে।`,
          `"${seller.shopName}" approved to publish products.`,
        ),
      );
      await onSellersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReactivate = async (seller: AdminSellerSummary) => {
    setBusyId(seller.sellerId);
    setError(null);
    try {
      await adminUpdateSellerStatusApi(seller.sellerId, 'active');
      setNotice(
        t(lang, `"${seller.shopName}" পুনরায় সক্রিয় হয়েছে।`, `"${seller.shopName}" reactivated.`),
      );
      await onSellersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reactivate.');
    } finally {
      setBusyId(null);
    }
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    const {seller, type} = confirmAction;
    setBusyId(seller.sellerId);
    setError(null);
    try {
      if (type === 'suspend') {
        await adminUpdateSellerStatusApi(seller.sellerId, 'suspended');
        setNotice(
          t(lang, `"${seller.shopName}" স্থগিত করা হয়েছে।`, `"${seller.shopName}" suspended.`),
        );
      } else {
        await adminUpdateSellerApprovalApi(seller.sellerId, 'rejected');
        setNotice(
          t(lang, `"${seller.shopName}" আবেদন প্রত্যাখ্যাত হয়েছে।`, `"${seller.shopName}" rejected.`),
        );
      }
      setConfirmAction(null);
      await onSellersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const openDetail = async (seller: AdminSellerSummary) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await adminFetchMerchantDetailApi(seller.sellerId);
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load merchant profile.');
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading && sellers.length === 0) {
    return <SkeletonRows rows={5} />;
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

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              lang,
              'শপের নাম, মালিক বা ফোন দিয়ে খুঁজুন...',
              'Search shop name, owner, or phone...',
            )}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              ['ALL', t(lang, 'সব', 'All'), sellers.length],
              [
                'pending',
                t(lang, 'আবেদন বাকি', 'Pending'),
                sellers.filter((s) => s.approvalStatus === 'pending').length,
              ],
              [
                'approved',
                t(lang, 'সক্রিয়', 'Active'),
                sellers.filter(
                  (s) =>
                    (s.approvalStatus || 'approved') === 'approved' &&
                    s.accountStatus === 'active',
                ).length,
              ],
              [
                'suspended',
                t(lang, 'স্থগিত', 'Suspended'),
                sellers.filter((s) => s.accountStatus === 'suspended').length,
              ],
            ] as Array<[MerchantFilter, string, number]>
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1.5 text-[11px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
                filter === key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {label} <span className="font-mono tabular-nums opacity-75">({count})</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো মার্চেন্ট পাওয়া যায়নি', 'No merchants found')}
          description={t(
            lang,
            'নতুন মার্চেন্ট রেজিস্ট্রেশন করলে এখানে অনুমোদনের জন্য দেখাবে।',
            'New merchant registration requests will appear here for review.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'মার্চেন্ট', 'Merchant')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অনুমোদন', 'Approval')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'স্ট্যাটাস', 'Account')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অর্ডার', 'Orders')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'মোট বিক্রয়', 'Gross Sales')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'বাকি পেআউট', 'Pending')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const ap = s.approvalStatus || 'approved';
                  return (
                    <tr key={s.sellerId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{s.shopName}</p>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {s.ownerName} · {s.phone}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge tone={statusTone(ap)}>{ap}</StatusBadge>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge tone={statusTone(s.accountStatus)}>
                          {s.accountStatus}
                        </StatusBadge>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {s.stats.ordersCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatBdt(s.stats.grossSales)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700 font-semibold">
                        {formatBdt(s.stats.pendingSettlement)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openDetail(s)}
                            title={t(lang, 'প্রোফাইল দেখুন', 'View profile')}
                            className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {ap === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === s.sellerId}
                                onClick={() => void handleApprove(s)}
                                className="px-2 py-1 text-[11px] font-semibold bg-emerald-800 text-white rounded hover:bg-emerald-900 cursor-pointer"
                              >
                                {t(lang, 'অনুমোদন', 'Approve')}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === s.sellerId}
                                onClick={() => setConfirmAction({seller: s, type: 'reject'})}
                                className="p-1.5 text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {ap !== 'pending' && s.accountStatus === 'active' && (
                            <button
                              type="button"
                              disabled={busyId === s.sellerId}
                              onClick={() => setConfirmAction({seller: s, type: 'suspend'})}
                              title={t(lang, 'স্থগিত করুন', 'Suspend')}
                              className="p-1.5 text-rose-700 border border-slate-200 rounded hover:bg-rose-50 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {s.accountStatus === 'suspended' && (
                            <button
                              type="button"
                              disabled={busyId === s.sellerId}
                              onClick={() => void handleReactivate(s)}
                              className="px-2 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 cursor-pointer"
                            >
                              {t(lang, 'চালু করুন', 'Reactivate')}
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

      {/* Merchant Detail Drawer */}
      {(detailLoading || detail) && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full border-l border-slate-200 p-5 overflow-y-auto space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {detail?.seller.shopName || t(lang, 'লোড হচ্ছে...', 'Loading...')}
                </h3>
                {detail && (
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {detail.seller.ownerName} · {detail.seller.phone}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading ? (
              <SkeletonRows rows={4} />
            ) : detail ? (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div>
                    <p className="text-slate-500">{t(lang, 'পিকআপ ঠিকানা', 'Pickup Location')}</p>
                    <p className="font-medium text-slate-900">{detail.seller.pickupLocationLabel}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t(lang, 'যোগদান', 'Joined')}</p>
                    <p className="font-mono tabular-nums text-slate-900">{formatShortDate(detail.seller.createdAt)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t(lang, 'মোট বিক্রয়', 'Gross Sales')}</p>
                    <p className="font-mono tabular-nums font-bold text-slate-900">{formatBdt(detail.seller.stats.grossSales)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t(lang, 'পরিশোধিত / বাকি', 'Paid / Pending')}</p>
                    <p className="font-mono tabular-nums font-semibold text-emerald-800">
                      {formatBdt(detail.seller.stats.paidSettlement)} / {formatBdt(detail.seller.stats.pendingSettlement)}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                    {t(lang, 'পণ্যসমূহ', 'Products')} ({detail.products.length})
                  </h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detail.products.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500">{t(lang, 'কোনো পণ্য নেই।', 'No products uploaded yet.')}</p>
                    ) : (
                      detail.products.map((p) => (
                        <div key={p.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-medium text-slate-800">{p.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono tabular-nums font-semibold">{formatBdt(p.price)}</span>
                            <StatusBadge tone={statusTone(p.approvalStatus || 'approved')}>
                              {p.approvalStatus || 'approved'}
                            </StatusBadge>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2">
                    {t(lang, 'অর্ডার হিস্ট্রি', 'Order History')} ({detail.orderItems.length})
                  </h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {detail.orderItems.length === 0 ? (
                      <p className="p-3 text-xs text-slate-500">{t(lang, 'কোনো অর্ডার নেই।', 'No orders yet.')}</p>
                    ) : (
                      detail.orderItems.slice(0, 20).map((oi) => (
                        <div key={oi.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-mono tabular-nums font-semibold text-slate-900">{oi.orderNumber}</p>
                            <p className="text-[11px] text-slate-500 truncate">{oi.productName} × {oi.quantity}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono tabular-nums">{formatBdt(oi.netPayable)}</span>
                            <StatusBadge tone={statusTone(oi.fulfillmentStatus)}>
                              {oi.fulfillmentStatus}
                            </StatusBadge>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        lang={lang}
        title={
          confirmAction?.type === 'suspend'
            ? t(lang, 'মার্চেন্ট স্থগিত করবেন?', 'Suspend merchant?')
            : t(lang, 'আবেদন প্রত্যাখ্যান করবেন?', 'Reject merchant application?')
        }
        description={
          confirmAction?.type === 'suspend'
            ? t(
                lang,
                `"${confirmAction.seller.shopName}" স্থগিত হলে নতুন পণ্য পাবলিশ করতে পারবে না।`,
                `"${confirmAction.seller.shopName}" will be blocked from publishing new products.`,
              )
            : t(
                lang,
                `"${confirmAction?.seller.shopName || ''}"-এর আবেদন প্রত্যাখ্যাত হিসেবে চিহ্নিত হবে।`,
                `"${confirmAction?.seller.shopName || ''}" will be marked as rejected.`,
              )
        }
        confirmLabel={
          confirmAction?.type === 'suspend'
            ? t(lang, 'স্থগিত করুন', 'Suspend')
            : t(lang, 'প্রত্যাখ্যান', 'Reject')
        }
        loading={Boolean(confirmAction && busyId === confirmAction.seller.sellerId)}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void executeConfirm()}
      />
    </div>
  );
}
