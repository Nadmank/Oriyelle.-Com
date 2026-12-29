import {useMemo, useState} from 'react';
import {
  ArrowRight,
  Boxes,
  Clock,
  DollarSign,
  Eye,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {
  ClothingItem,
  SellerDashboardSummary,
  SellerOrderItem,
  SellerProfile,
} from '../../types';
import {formatBdt} from '../../utils/imageUtils';
import {
  buildDailyTrendSeries,
  computeRealPeriodComparison,
  formatMerchantDateTime,
  getStatusBadgeStyles,
  getStatusLabel,
  type SellerViewId,
} from './merchantUtils';

interface SellerOverviewPanelProps {
  lang: Language;
  seller: SellerProfile;
  dashboard: SellerDashboardSummary | null;
  products: ClothingItem[];
  orderItems: SellerOrderItem[];
  pendingCount: number;
  loading: boolean;
  onNavigate: (view: Exclude<SellerViewId, 'login' | 'register' | 'product-edit'>) => void;
  onSelectOrder: (orderItem: SellerOrderItem) => void;
}

export function SellerOverviewPanel({
  lang,
  seller,
  dashboard,
  products,
  orderItems,
  pendingCount,
  loading,
  onNavigate,
  onSelectOrder,
}: SellerOverviewPanelProps) {
  const isBn = lang === 'bn';
  const [chartWindowDays, setChartWindowDays] = useState<7 | 14>(7);
  const [chartMetric, setChartMetric] = useState<'revenue' | 'orders'>('revenue');

  const activeProducts = useMemo(
    () => products.filter((p) => p.publicationStatus !== 'archived'),
    [products],
  );
  const inStockCount = useMemo(
    () => activeProducts.filter((p) => p.availability === 'Available').length,
    [activeProducts],
  );
  const limitedOrSoldOutCount = useMemo(
    () =>
      activeProducts.filter(
        (p) => p.availability !== 'Available' || p.limitedStock,
      ).length,
    [activeProducts],
  );

  const comparison = useMemo(
    () => computeRealPeriodComparison(orderItems),
    [orderItems],
  );

  const trendSeries = useMemo(
    () => buildDailyTrendSeries(orderItems, chartWindowDays),
    [orderItems, chartWindowDays],
  );

  const maxChartVal = useMemo(() => {
    const peak = Math.max(
      0,
      ...trendSeries.map((b) => (chartMetric === 'revenue' ? b.revenue : b.orders)),
    );
    return peak > 0 ? peak : 1;
  }, [trendSeries, chartMetric]);

  const recentOrders = useMemo(() => orderItems.slice(0, 6), [orderItems]);

  const statCards = [
    {
      id: 'sales',
      title: isBn ? 'মোট বিক্রি' : 'Total Sales',
      value: formatBdt(dashboard?.grossSales ?? 0),
      icon: DollarSign,
      delta: comparison.salesDeltaPct,
      sub:
        dashboard && dashboard.orders.delivered > 0
          ? isBn
            ? `${dashboard.orders.delivered}টি অর্ডার ডেলিভারড`
            : `${dashboard.orders.delivered} delivered orders`
          : isBn
            ? 'সক্রিয় বিক্রয়ের হিসাব'
            : 'Verified gross sales',
      highlight: false,
      onClick: () => onNavigate('analytics'),
    },
    {
      id: 'orders',
      title: isBn ? 'মোট অর্ডার' : 'Total Orders',
      value: String(dashboard?.orders.total ?? orderItems.length),
      icon: ShoppingBag,
      delta: comparison.ordersDeltaPct,
      sub: isBn
        ? `${dashboard?.orders.packed ?? 0} প্যাকড · ${dashboard?.orders.handedToRider ?? 0} রাইডার`
        : `${dashboard?.orders.packed ?? 0} packed · ${dashboard?.orders.handedToRider ?? 0} shipped`,
      highlight: false,
      onClick: () => onNavigate('orders'),
    },
    {
      id: 'pending',
      title: isBn ? 'পেন্ডিং অর্ডার' : 'Pending Orders',
      value: String(pendingCount),
      icon: Clock,
      delta: null,
      sub:
        pendingCount > 0
          ? isBn
            ? 'প্রসেস করার অপেক্ষায়'
            : 'Needs action now'
          : isBn
            ? 'সব অর্ডার প্রসেসড'
            : 'All caught up',
      highlight: pendingCount > 0,
      onClick: () => onNavigate('orders'),
    },
    {
      id: 'products',
      title: isBn ? 'মোট পণ্য' : 'Total Products',
      value: String(activeProducts.length),
      icon: Package,
      delta: null,
      sub: isBn
        ? `আর্কাইভ: ${products.length - activeProducts.length}টি`
        : `${products.length - activeProducts.length} archived`,
      highlight: false,
      onClick: () => onNavigate('products'),
    },
    {
      id: 'stock',
      title: isBn ? 'স্টকে আছে' : 'Available Stock',
      value: String(inStockCount),
      icon: Boxes,
      delta: null,
      sub:
        limitedOrSoldOutCount > 0
          ? isBn
            ? `${limitedOrSoldOutCount}টিতে স্টক সতর্কতা`
            : `${limitedOrSoldOutCount} low or sold out`
          : isBn
            ? 'সব সক্রিয় পণ্য স্টকে আছে'
            : 'All active items in stock',
      highlight: false,
      onClick: () => onNavigate('inventory'),
    },
    {
      id: 'earnings',
      title: isBn ? 'নেট আয়' : 'Earnings',
      value: formatBdt(dashboard?.netPayable ?? 0),
      icon: Wallet,
      delta: null,
      sub: isBn
        ? `পরিশোধিত: ${formatBdt(dashboard?.paidSettlement ?? 0)}`
        : `Paid: ${formatBdt(dashboard?.paidSettlement ?? 0)}`,
      highlight: false,
      onClick: () => onNavigate('earnings'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner Row */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
            {isBn ? 'স্বাগতম!' : 'Welcome Back!'}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? `${seller.shopName}-এর আজকের ব্যবসার সারসংক্ষেপ।`
              : `Here's what's happening with your store today — ${seller.shopName}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('product-new')}
          className="min-h-[42px] px-4 py-2 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isBn ? '+ নতুন পণ্য যোগ করুন' : '+ ADD NEW PRODUCT'}</span>
        </button>
      </section>

      {/* 6 Summary Metric Cards */}
      {loading && !dashboard ? (
        <section
          aria-label="Loading metrics"
          className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4"
        >
          {Array.from({length: 6}).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2 animate-pulse"
            >
              <div className="h-3 w-20 bg-[#F4F4F5] rounded" />
              <div className="h-7 w-24 bg-[#F4F4F5] rounded" />
              <div className="h-3 w-28 bg-[#F4F4F5] rounded" />
            </div>
          ))}
        </section>
      ) : (
        <section
          aria-label={isBn ? 'ব্যবসার সারসংক্ষেপ' : 'Store Summary Metrics'}
          className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4"
        >
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className={`text-left bg-white border rounded-xl p-4 transition-colors hover:border-[#171717] flex flex-col justify-between gap-2.5 ${
                  card.highlight ? 'border-[#FCD34D]' : 'border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-xs font-medium text-[#52525B] truncate">
                    {card.title}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      card.highlight
                        ? 'bg-[#FFFBEB] text-[#B45309]'
                        : card.id === 'earnings'
                          ? 'bg-[#F0FDF4] text-[#16A34A]'
                          : 'bg-[#F4F4F5] text-[#171717]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="font-mono text-xl sm:text-2xl font-bold text-[#171717] tabular-nums tracking-tight">
                    {card.value}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#71717A]">
                    {card.delta !== null && (
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          card.delta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {card.delta >= 0 ? `+${card.delta}%` : `${card.delta}%`}{' '}
                        {isBn ? 'গত ৭ দিনে' : '7d'}
                      </span>
                    )}
                    <span className="truncate">{card.sub}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Sales Overview Lightweight Chart */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#171717]" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#171717]">
                {isBn ? 'বিক্রয় ও অর্ডার প্রবণতা' : 'Sales Overview'}
              </h2>
              <p className="text-xs text-[#71717A]">
                {isBn
                  ? `সর্বশেষ ${chartWindowDays} দিনের বাস্তব অর্ডার ও আয়`
                  : `Actual revenue and order volume over the last ${chartWindowDays} days`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-[#F4F4F5] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartMetric === 'revenue'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#52525B] hover:text-[#171717]'
                }`}
              >
                {isBn ? 'আয় (৳)' : 'Revenue'}
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('orders')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartMetric === 'orders'
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#52525B] hover:text-[#171717]'
                }`}
              >
                {isBn ? 'অর্ডার' : 'Orders'}
              </button>
            </div>

            <div className="inline-flex bg-[#F4F4F5] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setChartWindowDays(7)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartWindowDays === 7
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#52525B] hover:text-[#171717]'
                }`}
              >
                7D
              </button>
              <button
                type="button"
                onClick={() => setChartWindowDays(14)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  chartWindowDays === 14
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#52525B] hover:text-[#171717]'
                }`}
              >
                14D
              </button>
            </div>
          </div>
        </div>

        {/* Pure CSS/SVG Bar Grid */}
        <div className="pt-2">
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2.5 items-end h-40 border-b border-[#E5E7EB] pb-2">
            {trendSeries.map((bucket) => {
              const rawVal =
                chartMetric === 'revenue' ? bucket.revenue : bucket.orders;
              const pct = Math.max(rawVal > 0 ? 10 : 3, Math.round((rawVal / maxChartVal) * 100));
              return (
                <div
                  key={bucket.dateKey}
                  className="h-full flex flex-col justify-end items-center gap-1 group"
                  title={`${bucket.label}: ${chartMetric === 'revenue' ? formatBdt(bucket.revenue) : `${bucket.orders} orders`}`}
                >
                  <span className="text-[10px] font-mono text-[#71717A] tabular-nums opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                    {chartMetric === 'revenue'
                      ? rawVal > 0
                        ? formatBdt(rawVal)
                        : ''
                      : rawVal > 0
                        ? rawVal
                        : ''}
                  </span>
                  <div
                    className={`w-full max-w-[32px] rounded-t-md transition-all duration-200 ${
                      rawVal > 0
                        ? 'bg-[#171717] group-hover:bg-[#E05248]'
                        : 'bg-[#F4F4F5]'
                    }`}
                    style={{height: `${pct}%`}}
                  />
                </div>
              );
            })}
          </div>
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2.5 pt-2 text-center">
            {trendSeries.map((bucket, idx) => (
              <span
                key={bucket.dateKey}
                className={`text-[10px] font-mono text-[#71717A] truncate ${
                  chartWindowDays === 14 && idx % 2 === 1 ? 'hidden sm:inline' : ''
                }`}
              >
                {bucket.label.split(' ')[1] || bucket.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Orders */}
      <section className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#171717]">
              {isBn ? 'সাম্প্রতিক অর্ডারসমূহ' : 'Recent Orders'}
            </h2>
            <p className="text-xs text-[#71717A]">
              {isBn
                ? 'সর্বশেষ গ্রাহক অর্ডার এবং বর্তমান অবস্থা'
                : 'Latest customer orders assigned to your store'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="min-h-[38px] px-3 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{isBn ? 'সব অর্ডার দেখুন' : 'VIEW ALL ORDERS'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <ShoppingBag className="w-8 h-8 text-[#D4D4D8] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#171717]">
                {isBn ? 'এখনো কোনো অর্ডার আসেনি' : 'No orders received yet'}
              </p>
              <p className="text-xs text-[#71717A] max-w-sm mx-auto">
                {isBn
                  ? 'ক্রেতারা আপনার পণ্য অর্ডার করলে তাৎক্ষণিকভাবে এখানে দেখা যাবে।'
                  : 'Once customers purchase your listed products, their orders will appear here.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#52525B]">
                    <th className="py-3 px-4">{isBn ? 'অর্ডার আইডি' : 'Order ID'}</th>
                    <th className="py-3 px-4">{isBn ? 'গ্রাহক' : 'Customer'}</th>
                    <th className="py-3 px-4">{isBn ? 'পণ্য' : 'Product'}</th>
                    <th className="py-3 px-4">{isBn ? 'তারিখ' : 'Date'}</th>
                    <th className="py-3 px-4 text-right">{isBn ? 'মোট বিল' : 'Total'}</th>
                    <th className="py-3 px-4">{isBn ? 'অবস্থা' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F4F5] text-xs">
                  {recentOrders.map((oi) => {
                    const badge = getStatusBadgeStyles(oi.fulfillmentStatus);
                    return (
                      <tr
                        key={oi.id}
                        className="hover:bg-[#FAFAFA] transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-[#171717] whitespace-nowrap">
                          {oi.orderNumber}
                        </td>
                        <td className="py-3 px-4 text-[#171717] max-w-[160px] truncate">
                          {oi.customerName}
                        </td>
                        <td className="py-3 px-4 text-[#52525B] max-w-[200px] truncate">
                          {oi.productName} ×{oi.quantity}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#71717A] whitespace-nowrap tabular-nums">
                          {formatMerchantDateTime(oi.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#171717] whitespace-nowrap tabular-nums">
                          {formatBdt(oi.grossAmount)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            {getStatusLabel(oi.fulfillmentStatus, isBn)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectOrder(oi)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5E7EB] hover:border-[#171717] text-xs font-medium text-[#171717] transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isBn ? 'দেখুন' : 'View'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-[#F4F4F5]">
              {recentOrders.map((oi) => {
                const badge = getStatusBadgeStyles(oi.fulfillmentStatus);
                return (
                  <button
                    key={oi.id}
                    type="button"
                    onClick={() => onSelectOrder(oi)}
                    className="w-full text-left p-4 hover:bg-[#FAFAFA] transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#171717]">
                        {oi.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
                      >
                        {getStatusLabel(oi.fulfillmentStatus, isBn)}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#171717] truncate">
                      {oi.productName} ×{oi.quantity}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
                      <span className="truncate">
                        {oi.customerName} · {formatMerchantDateTime(oi.createdAt)}
                      </span>
                      <span className="font-mono font-bold text-[#171717] tabular-nums shrink-0">
                        {formatBdt(oi.grossAmount)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
