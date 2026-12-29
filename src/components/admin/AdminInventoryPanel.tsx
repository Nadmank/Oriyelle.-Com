import React, {useMemo, useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import type {ClothingItem, InventoryLogRecord} from '../../types';
import {adminUpdateProductApi} from '../../services/adminApi';
import {t, type AdminLang} from './adminI18n';
import {
  EmptyState,
  MetricTile,
  SkeletonRows,
  StatusBadge,
  formatDateTime,
  statusTone,
} from './adminUi';

interface AdminInventoryPanelProps {
  lang: AdminLang;
  products: ClothingItem[];
  logs: InventoryLogRecord[];
  loading: boolean;
  onChanged: () => Promise<void>;
}

export function AdminInventoryPanel({
  lang,
  products,
  logs,
  loading,
  onChanged,
}: AdminInventoryPanelProps) {
  const [filter, setFilter] = useState<'attention' | 'all'>('attention');
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProducts = useMemo(
    () => products.filter((p) => p.publicationStatus !== 'archived'),
    [products],
  );
  const outOfStock = activeProducts.filter(
    (p) => p.availability === 'Out of Stock' || p.stockQuantity === 0,
  );
  const lowStock = activeProducts.filter(
    (p) =>
      p.availability !== 'Out of Stock' &&
      (p.limitedStock ||
        (p.stockQuantity !== null &&
          p.stockQuantity !== undefined &&
          p.stockQuantity > 0 &&
          p.stockQuantity <= 5)),
  );
  const tracked = activeProducts.filter(
    (p) => p.stockQuantity !== null && p.stockQuantity !== undefined,
  );

  const visibleProducts =
    filter === 'attention'
      ? activeProducts.filter(
          (p) =>
            p.availability === 'Out of Stock' ||
            p.limitedStock ||
            (p.stockQuantity !== null &&
              p.stockQuantity !== undefined &&
              p.stockQuantity <= 5),
        )
      : activeProducts;

  const handleAdjust = async (product: ClothingItem) => {
    const raw = draftQty[product.id];
    if (raw === undefined) return;
    const val = raw.trim() === '' ? null : Number(raw);
    if (val !== null && (!Number.isFinite(val) || val < 0)) return;
    setBusyId(product.id);
    setError(null);
    setNotice(null);
    try {
      await adminUpdateProductApi(product.id, {
        stockQuantity: val === null ? null : Math.round(val),
        stockReason:
          val !== null && val > (product.stockQuantity ?? 0)
            ? 'restock'
            : 'manual_adjust',
      });
      setNotice(
        t(
          lang,
          `"${product.name}" স্টক আপডেট হয়েছে।`,
          `Stock updated for "${product.name}".`,
        ),
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && products.length === 0) {
    return <SkeletonRows rows={5} />;
  }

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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricTile
          label={t(lang, 'সক্রিয় পণ্য', 'Active Products')}
          value={activeProducts.length}
        />
        <MetricTile
          label={t(lang, 'সংখ্যাভিত্তিক ট্র্যাক', 'Tracked Qty Items')}
          value={tracked.length}
        />
        <MetricTile
          label={t(lang, 'কম স্টক / লিমিটেড', 'Low / Limited Stock')}
          value={lowStock.length}
          tone={lowStock.length > 0 ? 'amber' : 'default'}
        />
        <MetricTile
          label={t(lang, 'স্টক আউট', 'Out of Stock')}
          value={outOfStock.length}
          tone={outOfStock.length > 0 ? 'crimson' : 'default'}
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter('attention')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
            filter === 'attention'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          {t(lang, 'মনোযোগ প্রয়োজন', 'Needs Attention')}
        </button>
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
            filter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          {t(lang, 'সব পণ্য', 'All Products')} ({activeProducts.length})
        </button>
      </div>

      {visibleProducts.length === 0 ? (
        <EmptyState
          title={t(lang, 'কোনো কম স্টক পণ্য নেই', 'All stock levels look healthy')}
          description={t(
            lang,
            'যেসব পণ্যে স্টক সংখ্যা ৫ বা তার কম অথবা স্টক আউট, সেগুলো এখানে দেখাবে।',
            'Products with low stock (≤ 5) or out-of-stock status appear here.',
          )}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'পণ্য', 'Product')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অবস্থা', 'Status')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'বিক্রিত', 'Sold')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'স্টক সেট', 'Set Qty')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'আপডেট', 'Action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-500">{p.shopName || p.sellerName}</p>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusBadge
                        tone={
                          p.availability === 'Out of Stock' || p.stockQuantity === 0
                            ? 'crimson'
                            : p.limitedStock || (p.stockQuantity !== null && (p.stockQuantity ?? 99) <= 5)
                              ? 'amber'
                              : 'emerald'
                        }
                      >
                        {p.availability === 'Out of Stock'
                          ? t(lang, 'স্টক আউট', 'Out of Stock')
                          : p.limitedStock
                            ? t(lang, 'লিমিটেড', 'Limited')
                            : t(lang, 'ইন স্টক', 'In Stock')}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {p.soldCount || 0}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        placeholder="∞"
                        value={
                          draftQty[p.id] !== undefined
                            ? draftQty[p.id]
                            : p.stockQuantity !== null && p.stockQuantity !== undefined
                              ? String(p.stockQuantity)
                              : ''
                        }
                        onChange={(e) =>
                          setDraftQty((prev) => ({...prev, [p.id]: e.target.value}))
                        }
                        className="w-20 px-2 py-1 text-right font-mono tabular-nums text-xs border border-slate-200 rounded bg-white"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={busyId === p.id || draftQty[p.id] === undefined}
                        onClick={() => void handleAdjust(p)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-800 text-white rounded hover:bg-emerald-900 disabled:opacity-40 cursor-pointer"
                      >
                        {t(lang, 'আপডেট', 'Save')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inventory History Log */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'স্টক পরিবর্তনের ইতিহাস', 'Inventory Movement History')}
          </h3>
        </div>
        {logs.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            {t(
              lang,
              'এখনো কোনো স্টক পরিবর্তনের লগ নেই। পণ্যের সংখ্যা সেট করলে স্বয়ংক্রিয়ভাবে লগ সংরক্ষণ হবে।',
              'No stock movement logs yet. Setting numeric stock quantities records every change automatically.',
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2 px-4 font-semibold">{t(lang, 'সময়', 'Time')}</th>
                  <th className="py-2 px-4 font-semibold">{t(lang, 'পণ্য', 'Product')}</th>
                  <th className="py-2 px-4 font-semibold">{t(lang, 'কারণ', 'Reason')}</th>
                  <th className="py-2 px-4 font-semibold text-right">{t(lang, 'পরিবর্তন', 'Delta')}</th>
                  <th className="py-2 px-4 font-semibold text-right">{t(lang, 'বর্তমান', 'Next')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.slice(0, 40).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2 px-4 font-medium text-slate-900">
                      {log.productName}
                    </td>
                    <td className="py-2 px-4">
                      <StatusBadge tone={statusTone(log.delta < 0 ? 'amber' : 'approved')}>
                        {log.reason}
                      </StatusBadge>
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-mono tabular-nums font-bold ${
                        log.delta < 0 ? 'text-rose-700' : 'text-emerald-800'
                      }`}
                    >
                      {log.delta > 0 ? `+${log.delta}` : log.delta}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                      {log.nextQty ?? '∞'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
