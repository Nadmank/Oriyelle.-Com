import {useMemo, useState} from 'react';
import {
  BarChart3,
  CheckCircle2,
  DollarSign,
  Package,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {SellerOrderItem} from '../../types';
import {formatBdt} from '../../utils/imageUtils';
import {buildDailyTrendSeries} from './merchantUtils';

interface SellerAnalyticsPanelProps {
  lang: Language;
  orderItems: SellerOrderItem[];
}

type DateRangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';

export function SellerAnalyticsPanel({
  lang,
  orderItems,
}: SellerAnalyticsPanelProps) {
  const isBn = lang === 'bn';
  const [range, setRange] = useState<DateRangePreset>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const filteredOrders = useMemo(() => {
    if (range === 'all') return orderItems;
    const now = new Date();
    let startMs = 0;
    let endMs = Number.POSITIVE_INFINITY;

    if (range === 'today') {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      startMs = start.getTime();
    } else if (range === '7d') {
      startMs = now.getTime() - 7 * 86_400_000;
    } else if (range === '30d') {
      startMs = now.getTime() - 30 * 86_400_000;
    } else if (range === 'custom') {
      if (customFrom) {
        const parsedFrom = Date.parse(`${customFrom}T00:00:00`);
        if (!Number.isNaN(parsedFrom)) startMs = parsedFrom;
      }
      if (customTo) {
        const parsedTo = Date.parse(`${customTo}T23:59:59`);
        if (!Number.isNaN(parsedTo)) endMs = parsedTo;
      }
    }

    return orderItems.filter((oi) => {
      const t = Date.parse(oi.createdAt);
      if (Number.isNaN(t)) return false;
      return t >= startMs && t <= endMs;
    });
  }, [orderItems, range, customFrom, customTo]);

  const metrics = useMemo(() => {
    const active = filteredOrders.filter(
      (o) => o.fulfillmentStatus !== 'Cancelled',
    );
    const completed = filteredOrders.filter(
      (o) => o.fulfillmentStatus === 'Delivered',
    );
    const totalRevenue = active.reduce(
      (sum, o) => sum + (Number(o.grossAmount) || 0),
      0,
    );
    const avgOrderValue =
      active.length > 0 ? Math.round(totalRevenue / active.length) : 0;

    return {
      totalRevenue,
      totalOrders: filteredOrders.length,
      completedOrders: completed.length,
      avgOrderValue,
    };
  }, [filteredOrders]);

  const bestSelling = useMemo(() => {
    const byProduct = new Map<
      string,
      {
        productId: string;
        productName: string;
        imageUrl: string;
        unitsSold: number;
        revenue: number;
      }
    >();

    for (const oi of filteredOrders) {
      if (oi.fulfillmentStatus === 'Cancelled') continue;
      const existing = byProduct.get(oi.productId);
      if (existing) {
        existing.unitsSold += oi.quantity;
        existing.revenue += Number(oi.grossAmount) || 0;
      } else {
        byProduct.set(oi.productId, {
          productId: oi.productId,
          productName: oi.productName,
          imageUrl: oi.productImageUrl,
          unitsSold: oi.quantity,
          revenue: Number(oi.grossAmount) || 0,
        });
      }
    }

    return Array.from(byProduct.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredOrders]);

  const trendDays = range === '7d' || range === 'today' ? 7 : 14;
  const trendSeries = useMemo(
    () => buildDailyTrendSeries(filteredOrders, trendDays),
    [filteredOrders, trendDays],
  );
  const maxRevenue = useMemo(
    () => Math.max(1, ...trendSeries.map((b) => b.revenue)),
    [trendSeries],
  );

  const rangeButtons: Array<{id: DateRangePreset; label: string}> = [
    {id: 'today', label: isBn ? 'আজ' : 'Today'},
    {id: '7d', label: isBn ? '৭ দিন' : 'Last 7 Days'},
    {id: '30d', label: isBn ? '৩০ দিন' : 'Last 30 Days'},
    {id: 'all', label: isBn ? 'সব সময়' : 'All Time'},
    {id: 'custom', label: isBn ? 'নির্দিষ্ট তারিখ' : 'Custom Range'},
  ];

  return (
    <div className="space-y-6">
      {/* Header + Date Filters */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171717]">
            {isBn ? 'বিক্রয় ও অ্যানালিটিক্স' : 'Sales & Analytics'}
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? 'আসল অর্ডার ও বিক্রয় তথ্যের ওপর ভিত্তি করে পারফরম্যান্স বিশ্লেষণ।'
              : 'Real revenue performance, completed orders, and top-selling garments.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-white border border-[#E5E7EB] rounded-lg p-1 self-start">
          {rangeButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setRange(btn.id)}
              className={`min-h-[34px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                range === btn.id
                  ? 'bg-[#171717] text-white'
                  : 'text-[#52525B] hover:text-[#171717]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </section>

      {range === 'custom' && (
        <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#52525B]">
              {isBn ? 'শুরুর তারিখ' : 'From Date'}
            </label>
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="min-h-[40px] px-3 text-xs border border-[#D4D4D8] rounded-lg bg-white font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#52525B]">
              {isBn ? 'শেষ তারিখ' : 'To Date'}
            </label>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="min-h-[40px] px-3 text-xs border border-[#D4D4D8] rounded-lg bg-white font-mono"
            />
          </div>
        </section>
      )}

      {/* 4 Core Analytics KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'মোট বিক্রয় আয়' : 'Total Revenue'}
            </span>
            <DollarSign className="w-4 h-4 text-[#171717]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#171717] tabular-nums">
            {formatBdt(metrics.totalRevenue)}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {isBn ? 'বাতিল অর্ডার বাদে' : 'Excludes cancelled orders'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'মোট অর্ডার' : 'Total Orders'}
            </span>
            <ShoppingBag className="w-4 h-4 text-[#171717]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#171717] tabular-nums">
            {metrics.totalOrders}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {isBn ? 'নির্বাচিত সময়ে' : 'In selected period'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'সম্পন্ন অর্ডার' : 'Completed Orders'}
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#16A34A] tabular-nums">
            {metrics.completedOrders}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {metrics.totalOrders > 0
              ? `${Math.round((metrics.completedOrders / metrics.totalOrders) * 100)}% ${isBn ? 'সফল' : 'completion'}`
              : isBn
                ? 'কোনো অর্ডার নেই'
                : 'No orders yet'}
          </p>
        </div>

        <div className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#52525B]">
              {isBn ? 'গড় অর্ডার মূল্য' : 'Average Order Value'}
            </span>
            <BarChart3 className="w-4 h-4 text-[#171717]" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#171717] tabular-nums">
            {formatBdt(metrics.avgOrderValue)}
          </p>
          <p className="text-[11px] text-[#71717A]">
            {isBn ? 'প্রতি সক্রিয় অর্ডার' : 'Per active order'}
          </p>
        </div>
      </section>

      {/* Revenue Trend + Best Selling Products Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#171717]" />
              <h2 className="text-sm font-bold text-[#171717]">
                {isBn ? 'দৈনিক বিক্রয়ের ধারা' : 'Sales Trends'}
              </h2>
            </div>
            <span className="text-xs font-mono text-[#71717A]">
              {trendDays}D
            </span>
          </div>

          <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2 items-end h-44 border-b border-[#E5E7EB] pb-2">
            {trendSeries.map((b) => {
              const pct = Math.max(
                b.revenue > 0 ? 12 : 4,
                Math.round((b.revenue / maxRevenue) * 100),
              );
              return (
                <div
                  key={b.dateKey}
                  className="h-full flex flex-col justify-end items-center gap-1 group"
                  title={`${b.label}: ${formatBdt(b.revenue)} (${b.orders} orders)`}
                >
                  <div
                    className={`w-full max-w-[28px] rounded-t-md transition-colors ${
                      b.revenue > 0
                        ? 'bg-[#171717] group-hover:bg-[#E05248]'
                        : 'bg-[#F4F4F5]'
                    }`}
                    style={{height: `${pct}%`}}
                  />
                </div>
              );
            })}
          </div>
          <div className="grid grid-flow-col auto-cols-fr gap-1.5 sm:gap-2 text-center">
            {trendSeries.map((b, idx) => (
              <span
                key={b.dateKey}
                className={`text-[10px] font-mono text-[#71717A] truncate ${
                  trendDays > 7 && idx % 2 === 1 ? 'hidden sm:inline' : ''
                }`}
              >
                {b.label.split(' ')[1] || b.label}
              </span>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5E7EB]">
            <h2 className="text-sm font-bold text-[#171717]">
              {isBn ? 'সর্বাধিক বিক্রিত পণ্য' : 'Best-Selling Products'}
            </h2>
          </div>

          {bestSelling.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#71717A]">
              {isBn
                ? 'এই সময়ে কোনো পণ্যের বিক্রয় পাওয়া যায়নি।'
                : 'No sales data in this date range yet.'}
            </div>
          ) : (
            <div className="divide-y divide-[#F4F4F5]">
              {bestSelling.map((prod) => (
                <div
                  key={prod.productId}
                  className="px-5 py-3 flex items-center gap-3"
                >
                  {prod.imageUrl ? (
                    <img
                      src={prod.imageUrl}
                      alt={prod.productName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB] shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4 text-[#71717A]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#171717] truncate">
                      {prod.productName}
                    </p>
                    <p className="text-[11px] text-[#71717A] font-mono tabular-nums">
                      {prod.unitsSold} {isBn ? 'পিস বিক্রি' : 'units sold'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#171717] tabular-nums shrink-0">
                    {formatBdt(prod.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
