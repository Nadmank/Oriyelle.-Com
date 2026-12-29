import React from 'react';
import {AlertCircle, ArrowRight, CheckCircle2} from 'lucide-react';
import type {AdminOverviewData} from '../../types';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang, type AdminSectionId} from './adminI18n';
import {
  EmptyState,
  MetricTile,
  SkeletonRows,
  StatusBadge,
  formatDateTime,
  statusTone,
} from './adminUi';

interface AdminOverviewPanelProps {
  lang: AdminLang;
  data: AdminOverviewData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (section: AdminSectionId) => void;
}

export function AdminOverviewPanel({
  lang,
  data,
  loading,
  error,
  onRetry,
  onNavigate,
}: AdminOverviewPanelProps) {
  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({length: 8}).map((_, i) => (
            <div
              key={i}
              className="h-20 bg-white border border-slate-200 rounded-lg animate-pulse"
            />
          ))}
        </div>
        <SkeletonRows rows={5} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 text-xs font-semibold bg-white border border-rose-200 text-rose-800 rounded-lg hover:bg-rose-100 cursor-pointer shrink-0"
        >
          {t(lang, 'পুনরায় চেষ্টা', 'Retry')}
        </button>
      </div>
    );
  }

  if (!data) return null;
  const k = data.kpis;
  const maxSale = Math.max(1, ...data.salesSeries.map((d) => d.sales));

  const actionItems = [
    {
      label: t(lang, 'পেন্ডিং অর্ডার', 'Pending Orders'),
      count: k.pendingOrders,
      target: 'orders' as AdminSectionId,
      tone: 'amber' as const,
    },
    {
      label: t(lang, 'পণ্য অনুমোদন বাকি', 'Pending Product Approvals'),
      count: k.pendingProductApprovals,
      target: 'products' as AdminSectionId,
      tone: 'amber' as const,
    },
    {
      label: t(lang, 'মার্চেন্ট আবেদন বাকি', 'Merchant Requests'),
      count: k.pendingMerchants,
      target: 'merchants' as AdminSectionId,
      tone: 'amber' as const,
    },
    {
      label: t(lang, 'কম স্টক / স্টক আউট', 'Low / Out of Stock'),
      count: k.lowStockCount + k.outOfStockCount,
      target: 'inventory' as AdminSectionId,
      tone: 'crimson' as const,
    },
    {
      label: t(lang, 'পার্টনার কমিশন মেসেজ বাকি', 'Partner Messages Pending'),
      count: k.failedWhatsappAlerts,
      target: 'promotions' as AdminSectionId,
      tone: 'amber' as const,
    },
  ].filter((a) => a.count > 0);

  return (
    <div className="space-y-5">
      {/* Primary Financial Distinction */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <MetricTile
          label={t(lang, 'মোট অর্ডার মূল্য (GMV)', 'Total Order Value (GMV)')}
          value={formatBdt(k.gmvOrderValue)}
          sub={t(lang, `${k.totalOrders} টি অর্ডার (সব স্ট্যাটাস)`, `${k.totalOrders} orders (all statuses)`)}
          onClick={() => onNavigate('orders')}
        />
        <MetricTile
          label={t(lang, 'ডেলিভারড বিক্রয় (Gross Sales)', 'Gross Sales (Delivered)')}
          value={formatBdt(k.grossSales)}
          sub={t(lang, `${k.deliveredOrders} টি ডেলিভারড অর্ডার`, `${k.deliveredOrders} delivered orders`)}
          tone="emerald"
          onClick={() => onNavigate('finance')}
        />
        <MetricTile
          label={t(lang, 'প্ল্যাটফর্ম কমিশন আয়', 'Platform Revenue (Commission)')}
          value={formatBdt(k.platformRevenue)}
          sub={t(lang, `পার্টনার কমিশন: ${formatBdt(k.partnerCommissionTotal)}`, `Partner comm.: ${formatBdt(k.partnerCommissionTotal)}`)}
          tone="emerald"
          onClick={() => onNavigate('finance')}
        />
      </div>

      {/* Essential 12 Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricTile
          label={t(lang, 'মোট অর্ডার', 'Total Orders')}
          value={k.totalOrders}
          onClick={() => onNavigate('orders')}
        />
        <MetricTile
          label={t(lang, 'পেন্ডিং অর্ডার', 'Pending Orders')}
          value={k.pendingOrders}
          tone={k.pendingOrders > 0 ? 'amber' : 'default'}
          onClick={() => onNavigate('orders')}
        />
        <MetricTile
          label={t(lang, 'কনফার্ম / প্রসেসিং', 'Confirmed / Active')}
          value={k.confirmedOrders}
          onClick={() => onNavigate('orders')}
        />
        <MetricTile
          label={t(lang, 'বাতিল অর্ডার', 'Cancelled Orders')}
          value={k.cancelledOrders}
          tone={k.cancelledOrders > 0 ? 'crimson' : 'default'}
          onClick={() => onNavigate('orders')}
        />
        <MetricTile
          label={t(lang, 'মোট পণ্য / সক্রিয়', 'Products / Active')}
          value={`${k.totalProducts} / ${k.activeProducts}`}
          onClick={() => onNavigate('products')}
        />
        <MetricTile
          label={t(lang, 'অনুমোদন বাকি (পণ্য)', 'Pending Products')}
          value={k.pendingProductApprovals}
          tone={k.pendingProductApprovals > 0 ? 'amber' : 'default'}
          onClick={() => onNavigate('products')}
        />
        <MetricTile
          label={t(lang, 'মার্চেন্ট / অ্যাক্টিভ', 'Merchants / Active')}
          value={`${k.totalMerchants} / ${k.activeMerchants}`}
          onClick={() => onNavigate('merchants')}
        />
        <MetricTile
          label={t(lang, 'মোট কাস্টমার', 'Total Customers')}
          value={k.totalCustomers}
          onClick={() => onNavigate('customers')}
        />
      </div>

      {/* Action Queue + Daily Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'করণীয় তালিকা', 'Action Queue')}
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {actionItems.length}
            </span>
          </div>
          {actionItems.length === 0 ? (
            <div className="py-6 flex flex-col items-center text-center gap-1.5 text-slate-500">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              <p className="text-xs font-medium">
                {t(lang, 'সবকিছু ঠিক আছে — কোনো জরুরি কাজ বাকি নেই।', 'All clear — no pending actions right now.')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {actionItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate(item.target)}
                  className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 px-1 rounded cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-800">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge tone={item.tone}>
                      <span className="font-mono tabular-nums">{item.count}</span>
                    </StatusBadge>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
              {t(lang, 'দৈনিক বিক্রয় চিত্র (সর্বোচ্চ ১৪ দিন)', 'Daily Sales Trend (Last 14 Active Days)')}
            </h3>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {t(lang, 'বাকি সেটেলমেন্ট', 'Pending Payout')}: {formatBdt(k.pendingSettlements)}
            </span>
          </div>
          {data.salesSeries.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              {t(lang, 'এই সময়ে কোনো অর্ডার পাওয়া যায়নি।', 'No order activity recorded in this period.')}
            </p>
          ) : (
            <div className="h-40 flex items-end gap-2 pt-4">
              {data.salesSeries.map((point) => {
                const heightPct = Math.max(8, Math.round((point.sales / maxSale) * 100));
                return (
                  <div
                    key={point.date}
                    className="flex-1 min-w-0 flex flex-col items-center gap-1.5 group"
                    title={`${point.date}: ${point.orders} orders · ${formatBdt(point.sales)}`}
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 truncate w-full text-center">
                      {point.orders}
                    </span>
                    <div className="w-full bg-slate-100 rounded-t h-28 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-emerald-800/85 group-hover:bg-emerald-700 rounded-t transition-all"
                        style={{height: `${heightPct}%`}}
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 truncate w-full text-center">
                      {point.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'সাম্প্রতিক অর্ডারসমূহ', 'Recent Orders')}
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
          >
            {t(lang, 'সব দেখুন', 'View all')}
          </button>
        </div>
        {data.recentOrders.length === 0 ? (
          <EmptyState
            title={t(lang, 'এখনো কোনো অর্ডার নেই', 'No orders yet')}
            description={t(
              lang,
              'কাস্টমার ওয়েবসাইট থেকে অর্ডার এলে তা এখানে দেখাবে।',
              'Orders placed from the customer storefront will appear here.',
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'অর্ডার', 'Order')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'কাস্টমার', 'Customer')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'সময়', 'Date')}</th>
                  <th className="py-2.5 px-4 font-semibold">{t(lang, 'স্ট্যাটাস', 'Status')}</th>
                  <th className="py-2.5 px-4 font-semibold text-right">{t(lang, 'মোট', 'Total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {ord.orderNumber}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                      {ord.customerName}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 font-mono tabular-nums whitespace-nowrap">
                      {formatDateTime(ord.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusBadge tone={statusTone(ord.status)}>{ord.status}</StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatBdt(ord.totalAmount)}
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
