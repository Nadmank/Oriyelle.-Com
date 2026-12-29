import React, {useMemo, useState} from 'react';
import {Ban, CheckCircle2, Search} from 'lucide-react';
import type {AdminCustomerSummary} from '../../types';
import {adminUpdateCustomerStatusApi} from '../../services/adminApi';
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

interface AdminCustomersPanelProps {
  lang: AdminLang;
  customers: AdminCustomerSummary[];
  loading: boolean;
  onChanged: () => Promise<void>;
}

export function AdminCustomersPanel({
  lang,
  customers,
  loading,
  onChanged,
}: AdminCustomersPanelProps) {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<AdminCustomerSummary | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q),
    );
  }, [customers, query]);

  const registeredCount = customers.filter((c) => c.isRegistered).length;
  const repeatCount = customers.filter((c) => c.ordersCount > 1).length;

  const toggleStatus = async (customer: AdminCustomerSummary, next: 'active' | 'suspended') => {
    if (!customer.customerId) return;
    setBusyId(customer.customerId);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateCustomerStatusApi(customer.customerId, next);
      setNotice(
        t(
          lang,
          `${customer.name} স্ট্যাটাস আপডেট হয়েছে।`,
          `${customer.name} updated to ${next}.`,
        ),
      );
      setConfirmTarget(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && customers.length === 0) {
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

      <div className="grid grid-cols-3 gap-3">
        <MetricTile
          label={t(lang, 'মোট কাস্টমার', 'Total Customers')}
          value={customers.length}
        />
        <MetricTile
          label={t(lang, 'রেজিস্টার্ড অ্যাকাউন্ট', 'Registered Accounts')}
          value={registeredCount}
          tone="emerald"
        />
        <MetricTile
          label={t(lang, 'রিপিট ক্রেতা', 'Repeat Buyers')}
          value={repeatCount}
        />
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            lang,
            'কাস্টমারের নাম বা ফোন খুঁজুন...',
            'Search customer name or phone...',
          )}
          className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো কাস্টমার পাওয়া যায়নি', 'No customers found')}
          description={t(
            lang,
            'কাস্টমার অ্যাকাউন্ট তৈরি বা অর্ডার করলে এখানে তালিকা দেখাবে।',
            'Customers appear here automatically after signup or checkout.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'কাস্টমার', 'Customer')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'ধরন', 'Type')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অর্ডার', 'Orders')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'বাতিল', 'Cancelled')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'মোট খরচ', 'Total Spent')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'শেষ অর্ডার', 'Last Order')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.key} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{c.name}</p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        {c.phone || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge tone={c.isRegistered ? 'emerald' : 'neutral'}>
                        {c.isRegistered
                          ? t(lang, 'রেজিস্টার্ড', 'Account')
                          : t(lang, 'গেস্ট', 'Guest')}
                      </StatusBadge>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {c.ordersCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                      {c.cancelledCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatBdt(c.totalSpent)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatShortDate(c.lastOrderAt || c.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {c.customerId ? (
                        c.accountStatus === 'active' ? (
                          <button
                            type="button"
                            disabled={busyId === c.customerId}
                            onClick={() => setConfirmTarget(c)}
                            title={t(lang, 'স্থগিত করুন', 'Suspend')}
                            className="p-1.5 text-rose-700 border border-slate-200 rounded hover:bg-rose-50 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === c.customerId}
                            onClick={() => void toggleStatus(c, 'active')}
                            className="px-2 py-1 text-[11px] font-semibold bg-slate-900 text-white rounded cursor-pointer"
                          >
                            {t(lang, 'চালু করুন', 'Reactivate')}
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        lang={lang}
        title={t(lang, 'কাস্টমার অ্যাকাউন্ট স্থগিত করবেন?', 'Suspend customer account?')}
        description={t(
          lang,
          `"${confirmTarget?.name || ''}" স্থগিত হলে অ্যাকাউন্টে লগইন করতে পারবেন না।`,
          `"${confirmTarget?.name || ''}" will not be able to sign in while suspended.`,
        )}
        confirmLabel={t(lang, 'স্থগিত করুন', 'Suspend')}
        loading={Boolean(confirmTarget?.customerId && busyId === confirmTarget.customerId)}
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && void toggleStatus(confirmTarget, 'suspended')}
      />
    </div>
  );
}
