import React from 'react';
import {Download, MessageSquare} from 'lucide-react';
import type {
  AdminOverviewData,
  AdminSellerSummary,
  SellerOrderItem,
  SiteFeedback,
  StoreOrder,
} from '../../types';
import {CUSTOMER_FEEDBACK_OPTIONS} from '../../types';
import {t, type AdminLang} from './adminI18n';
import {EmptyState, exportToCsv, formatDateTime} from './adminUi';

interface AdminReportsPanelProps {
  lang: AdminLang;
  overview: AdminOverviewData | null;
  orders: StoreOrder[];
  orderItems: SellerOrderItem[];
  sellers: AdminSellerSummary[];
  feedback: SiteFeedback[];
}

export function AdminReportsPanel({
  lang,
  overview,
  orders,
  orderItems,
  sellers,
  feedback,
}: AdminReportsPanelProps) {
  const downloadOrders = () => {
    exportToCsv(
      `oriyelle-orders-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Order #', 'Date', 'Customer', 'Phone', 'Area', 'Subtotal', 'Discount', 'Delivery', 'Total', 'Status'],
      orders.map((o) => [
        o.orderNumber,
        o.createdAt,
        o.customerName,
        o.phoneNumber,
        o.deliveryArea,
        o.subtotalAmount,
        o.discountAmount || 0,
        o.deliveryCharge,
        o.totalAmount,
        o.status,
      ]),
    );
  };

  const downloadSettlements = () => {
    exportToCsv(
      `oriyelle-merchant-settlements-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Order #', 'Date', 'Merchant', 'Product', 'Qty', 'Gross', 'Commission', 'Net Payable', 'Status', 'Settlement'],
      orderItems.map((oi) => [
        oi.orderNumber,
        oi.createdAt,
        oi.shopName,
        oi.productName,
        oi.quantity,
        oi.grossAmount,
        oi.commissionAmount,
        oi.netPayable,
        oi.fulfillmentStatus,
        oi.settlementStatus,
      ]),
    );
  };

  const downloadMerchants = () => {
    exportToCsv(
      `oriyelle-merchants-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Shop Name', 'Owner', 'Phone', 'Approval', 'Account', 'Orders', 'Gross Sales', 'Commission', 'Pending Payout', 'Paid'],
      sellers.map((s) => [
        s.shopName,
        s.ownerName,
        s.phone,
        s.approvalStatus || 'approved',
        s.accountStatus,
        s.stats.ordersCount,
        s.stats.grossSales,
        s.stats.totalCommission,
        s.stats.pendingSettlement,
        s.stats.paidSettlement,
      ]),
    );
  };

  const downloadFinancialSummary = () => {
    if (!overview) return;
    const k = overview.kpis;
    exportToCsv(
      `oriyelle-finance-summary-${overview.range}.csv`,
      ['Metric', 'Value (BDT or Count)'],
      [
        ['Date Range', overview.range],
        ['Total Orders', k.totalOrders],
        ['Delivered Orders', k.deliveredOrders],
        ['Cancelled Orders', k.cancelledOrders],
        ['Order Value (GMV)', k.gmvOrderValue],
        ['Delivered Gross Sales', k.grossSales],
        ['Total Discounts', k.totalDiscounts],
        ['Delivery Charges Collected', k.deliveryChargesCollected],
        ['Platform Commission Revenue', k.platformRevenue],
        ['Partner Commission (2%)', k.partnerCommissionTotal],
        ['Merchant Net Payable', k.merchantNetPayable],
        ['Pending Settlements', k.pendingSettlements],
        ['Paid Settlements', k.paidSettlements],
        ['Refunds / Cancelled', k.totalRefunds],
      ],
    );
  };

  const topicLabel = (id: string) => {
    const found = CUSTOMER_FEEDBACK_OPTIONS.find((opt) => opt.id === id);
    if (found) return lang === 'bn' ? found.labelBn : found.labelEn;
    if (id === 'salon') return lang === 'bn' ? 'সেলুন বুকিং' : 'Salon';
    if (id === 'shoe_laundry') {
      return lang === 'bn' ? 'জুতা পালিশ ও লন্ড্রি' : 'Shoe & Laundry';
    }
    return id;
  };

  const reportCards = [
    {
      title: t(lang, 'অর্ডার রিপোর্ট (CSV)', 'Orders Report (CSV)'),
      desc: t(lang, `${orders.length} টি অর্ডারের পূর্ণ তালিকা`, `Full export of ${orders.length} orders`),
      action: downloadOrders,
    },
    {
      title: t(lang, 'মার্চেন্ট সেটেলমেন্ট রিপোর্ট', 'Settlement Ledger (CSV)'),
      desc: t(lang, `${orderItems.length} টি অর্ডার আইটেমের কমিশন ও পেআউট`, `Commissions & payouts for ${orderItems.length} items`),
      action: downloadSettlements,
    },
    {
      title: t(lang, 'মার্চেন্ট পারফরম্যান্স রিপোর্ট', 'Merchant Summary (CSV)'),
      desc: t(lang, `${sellers.length} টি মার্চেন্টের বিক্রয় ও বকেয়া হিসাব`, `Sales & balances for ${sellers.length} merchants`),
      action: downloadMerchants,
    },
    {
      title: t(lang, 'আর্থিক সারসংক্ষেপ', 'Financial Summary (CSV)'),
      desc: t(lang, 'GMV, গ্রস সেলস, কমিশন ও রিফান্ড সারসংক্ষেপ', 'Snapshot of GMV, sales, commission & refunds'),
      action: downloadFinancialSummary,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {reportCards.map((card) => (
          <div
            key={card.title}
            className="bg-white border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-3"
          >
            <div>
              <h3 className="text-sm font-bold text-slate-900">{card.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{card.desc}</p>
            </div>
            <button
              type="button"
              onClick={card.action}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        ))}
      </div>

      {/* Homepage Visitor Feedback Inbox */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-emerald-800" />
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'কাস্টমার মতামত ও পরামর্শ', 'Customer Feedback & Suggestions')} ({feedback.length})
          </h3>
        </div>
        {feedback.length === 0 ? (
          <EmptyState
            title={t(lang, 'এখনো কোনো মতামত আসেনি', 'No feedback received yet')}
            description={t(
              lang,
              'হোমপেজ থেকে কাস্টমাররা পরামর্শ পাঠালে তা এখানে দেখাবে।',
              'Visitor feedback submitted from the homepage appears here.',
            )}
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {feedback.map((item) => (
              <div key={item.id} className="p-4 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {item.name || t(lang, 'নামবিহীন ক্রেতা', 'Anonymous Visitor')}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {formatDateTime(item.submittedAt)}
                  </span>
                </div>
                {item.topics.length > 0 && (
                  <p className="text-[11px] text-emerald-800 font-medium">
                    {item.topics.map(topicLabel).join(' · ')}
                  </p>
                )}
                {item.note && <p className="text-slate-700 leading-relaxed">{item.note}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
