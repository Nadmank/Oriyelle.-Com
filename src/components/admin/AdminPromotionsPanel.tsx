import React, {useState} from 'react';
import {CheckCircle2, Plus, Trash2} from 'lucide-react';
import type {CustomCouponRecord} from '../../types';
import {
  adminCreateCustomCouponApi,
  adminDeleteCustomCouponApi,
  adminUpdateCustomCouponApi,
} from '../../services/adminApi';
import {formatBdt} from '../../utils/imageUtils';
import {AdminCouponsPanel} from './AdminCouponsPanel';
import {AdminReferralsPanel} from './AdminReferralsPanel';
import {t, type AdminLang} from './adminI18n';
import {
  ConfirmDialog,
  EmptyState,
  StatusBadge,
  formatShortDate,
  statusTone,
} from './adminUi';

interface AdminPromotionsPanelProps {
  lang: AdminLang;
  coupons: CustomCouponRecord[];
  onCouponsChanged: () => Promise<void>;
}

export function AdminPromotionsPanel({
  lang,
  coupons,
  onCouponsChanged,
}: AdminPromotionsPanelProps) {
  const [subTab, setSubTab] = useState<'custom' | 'partner' | 'referrals'>('custom');

  // Create custom coupon state
  const [code, setCode] = useState('');
  const [type, setType] = useState<'fixed' | 'percent'>('percent');
  const [value, setValue] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('500');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [usageLimit, setUsageLimit] = useState('');
  const [perCustomerLimit, setPerCustomerLimit] = useState('1');
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');

  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomCouponRecord | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      await adminCreateCustomCouponApi({
        code,
        type,
        value: Number(value),
        minOrderAmount: Number(minOrderAmount) || 0,
        maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : undefined,
        usageLimit: usageLimit ? Number(usageLimit) : undefined,
        perCustomerLimit: perCustomerLimit ? Number(perCustomerLimit) : undefined,
        expiresAt: expiresAt || undefined,
        note: note.trim() || undefined,
        active: true,
      });
      setCode('');
      setValue('');
      setMaxDiscountAmount('');
      setUsageLimit('');
      setExpiresAt('');
      setNote('');
      setNotice(t(lang, 'নতুন কুপন কোড সফলভাবে তৈরি হয়েছে।', 'Custom coupon created.'));
      await onCouponsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coupon creation failed.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (c: CustomCouponRecord) => {
    setBusyId(c.id);
    setError(null);
    try {
      await adminUpdateCustomCouponApi(c.id, {active: !c.active});
      await onCouponsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update coupon.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await adminDeleteCustomCouponApi(deleteTarget.id);
      setDeleteTarget(null);
      setNotice(t(lang, 'কুপন মুছে ফেলা হয়েছে।', 'Coupon deleted.'));
      await onCouponsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['custom', t(lang, 'কাস্টম কুপন', 'Custom Coupons')],
            ['partner', t(lang, 'পার্টনার কোড (NADMAN/MISTER/RONI/RIDOY)', 'Partner Codes')],
            ['referrals', t(lang, 'রেফারেল রিওয়ার্ড', 'Referrals')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
              subTab === id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'partner' && <AdminCouponsPanel lang={lang} />}
      {subTab === 'referrals' && <AdminReferralsPanel />}

      {subTab === 'custom' && (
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

          {/* Create Coupon Form */}
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'নতুন কাস্টম কুপন তৈরি করুন', 'Create Custom Coupon')}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={t(lang, 'কোড (যেমন EID10)', 'Code (e.g. EID10)')}
                className="px-3 py-2 text-xs font-mono uppercase border border-slate-200 rounded-lg"
              />
              <select
                value={type}
                onChange={(e) => setType(e.target.value as 'fixed' | 'percent')}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="percent">{t(lang, 'শতাংশ (%)', 'Percentage (%)')}</option>
                <option value="fixed">{t(lang, 'নির্দিষ্ট টাকা (৳)', 'Fixed Amount (৳)')}</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={type === 'percent' ? t(lang, 'ছাড় %', 'Discount %') : t(lang, 'ছাড় ৳', 'Discount ৳')}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={0}
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                placeholder={t(lang, 'ন্যূনতম অর্ডার (৳)', 'Min Order (৳)')}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={0}
                value={maxDiscountAmount}
                onChange={(e) => setMaxDiscountAmount(e.target.value)}
                placeholder={t(lang, 'সর্বোচ্চ ছাড় (৳)', 'Max Cap (৳)')}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={1}
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                placeholder={t(lang, 'মোট ব্যবহারের সীমা', 'Total Limit')}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="number"
                min={1}
                value={perCustomerLimit}
                onChange={(e) => setPerCustomerLimit(e.target.value)}
                placeholder={t(lang, 'প্রতি কাস্টমার সীমা', 'Per Customer')}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t(lang, 'ক্যাম্পেইন নোট (ঐচ্ছিক)', 'Campaign note (optional)')}
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'কুপন তৈরি করুন', 'Create Coupon')}</span>
              </button>
            </div>
          </form>

          {coupons.length === 0 ? (
            <EmptyState
              title={t(lang, 'কোনো কাস্টম কুপন নেই', 'No custom coupons yet')}
              description={t(
                lang,
                'উপরের ফর্ম থেকে মৌসুমি অফার কুপন তৈরি করুন। আপনার ৪টি পার্টনার কোড আলাদা ট্যাবে আগের মতোই চালু আছে।',
                'Create seasonal promo codes above. Your 4 partner codes continue working in the Partner Codes tab.',
              )}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 px-4 font-semibold">{t(lang, 'কোড', 'Code')}</th>
                      <th className="py-2.5 px-4 font-semibold">{t(lang, 'ছাড়', 'Discount')}</th>
                      <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'ব্যবহার', 'Used')}</th>
                      <th className="py-2.5 px-4 font-semibold">{t(lang, 'মেয়াদ', 'Expires')}</th>
                      <th className="py-2.5 px-4 font-semibold">{t(lang, 'অবস্থা', 'Status')}</th>
                      <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'অ্যাকশন', 'Action')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {coupons.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">
                          {c.code}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                          {c.type === 'percent' ? `${c.value}%` : formatBdt(c.value)}
                          <span className="text-[11px] text-slate-500 ml-1">
                            (min {formatBdt(c.minOrderAmount)})
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {c.usedCount} / {c.usageLimit || '∞'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {c.expiresAt ? formatShortDate(c.expiresAt) : t(lang, 'সীমাহীন', 'Never')}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => void handleToggle(c)}
                            className="cursor-pointer"
                          >
                            <StatusBadge tone={statusTone(c.active ? 'active' : 'suspended')}>
                              {c.active ? t(lang, 'চালু', 'Active') : t(lang, 'বন্ধ', 'Paused')}
                            </StatusBadge>
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => setDeleteTarget(c)}
                            className="p-1.5 text-rose-700 border border-slate-200 rounded hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <ConfirmDialog
            open={Boolean(deleteTarget)}
            lang={lang}
            title={t(lang, 'কুপন মুছে ফেলবেন?', 'Delete coupon?')}
            description={t(
              lang,
              `"${deleteTarget?.code || ''}" মুছে ফেললে ক্রেতারা এটি আর ব্যবহার করতে পারবেন না।`,
              `"${deleteTarget?.code || ''}" will no longer be redeemable at checkout.`,
            )}
            confirmLabel={t(lang, 'মুছে ফেলুন', 'Delete')}
            loading={Boolean(deleteTarget && busyId === deleteTarget.id)}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={() => void handleDelete()}
          />
        </div>
      )}
    </div>
  );
}
