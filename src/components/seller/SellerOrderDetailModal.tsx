import {
  CheckCircle2,
  Loader2,
  MapPin,
  Package,
  Phone,
  User,
  X,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {FulfillmentStatus, SellerOrderItem} from '../../types';
import {formatBdt} from '../../utils/imageUtils';

interface SellerOrderDetailModalProps {
  orderItem: SellerOrderItem;
  lang: Language;
  busy: boolean;
  nextStatus: Exclude<FulfillmentStatus, 'Cancelled'> | null;
  onClose: () => void;
  onAdvance: (
    item: SellerOrderItem,
    nextStatus: Exclude<FulfillmentStatus, 'Cancelled'>,
  ) => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-BD', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function SellerOrderDetailModal({
  orderItem,
  lang,
  busy,
  nextStatus,
  onClose,
  onAdvance,
}: SellerOrderDetailModalProps) {
  const isBn = lang === 'bn';
  const netAfterSubsidy = Math.max(
    0,
    orderItem.netPayable - orderItem.sellerDeliverySubsidy,
  );
  const commissionPct = Math.round(orderItem.commissionRateSnapshot * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${orderItem.orderNumber}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-[#E2E8F0]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile sheet drag handle */}
        <div className="sm:hidden w-10 h-1 bg-[#CBD5E1] rounded-full mx-auto mt-2.5" />

        {/* Header */}
        <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white font-mono">
              {orderItem.orderNumber}
            </h2>
            <p className="text-[11px] text-slate-300">
              {formatDateTime(orderItem.createdAt)}
              <span aria-hidden="true"> · </span>
              {orderItem.fulfillmentStatus}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[38px] min-h-[38px] rounded-lg bg-[#1E293B] border border-slate-700 flex items-center justify-center text-slate-200 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Product */}
          <div className="flex items-start gap-3">
            {orderItem.productImageUrl ? (
              <img
                src={orderItem.productImageUrl}
                alt={orderItem.productName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-lg object-cover bg-[#F8FAFC] border border-[#E2E8F0] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-[#94A3B8]" />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-sm font-bold text-[#0F172A]">
                {orderItem.productName}
              </p>
              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                {orderItem.quantity} × {formatBdt(orderItem.unitPrice)}
                {orderItem.selectedSize ? ` · ${orderItem.selectedSize}` : ''}
                {orderItem.selectedColor ? ` · ${orderItem.selectedColor}` : ''}
              </p>
            </div>
          </div>

          {/* Customer Delivery Info */}
          <div className="rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] p-3.5 space-y-1.5 text-xs">
            <p className="font-bold text-[#0F172A] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#64748B]" />
              <span>{orderItem.customerName}</span>
            </p>
            {orderItem.customerPhone && (
              <p className="text-[#475569] font-mono flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#64748B]" />
                <a
                  href={`tel:${orderItem.customerPhone.replace(/[^0-9+]/g, '')}`}
                  className="text-[#059669] hover:underline font-semibold"
                >
                  {orderItem.customerPhone}
                </a>
              </p>
            )}
            <p className="text-[#475569] flex items-start gap-1.5 leading-relaxed">
              <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
              <span>
                {orderItem.customerAddress}
                {orderItem.deliveryArea ? ` (${orderItem.deliveryArea})` : ''}
              </span>
            </p>
            {orderItem.notes && (
              <p className="text-[11px] text-[#64748B] pt-1 border-t border-[#E2E8F0]">
                {isBn ? 'নোট: ' : 'Note: '}
                {orderItem.notes}
              </p>
            )}
          </div>

          {/* Read-only Financial Snapshot */}
          <div className="rounded-lg border border-[#E2E8F0] p-3.5 space-y-2 text-xs">
            <p className="font-bold text-[#0F172A]">
              {isBn
                ? 'আর্থিক হিসাব (শুধুমাত্র দেখার জন্য)'
                : 'Financial Snapshot (Read-Only)'}
            </p>
            <div className="flex justify-between text-[#475569]">
              <span>{isBn ? 'বিক্রয় মূল্য' : 'Gross Sale'}</span>
              <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                {formatBdt(orderItem.grossAmount)}
              </span>
            </div>
            <div className="flex justify-between text-[#DC2626]">
              <span>
                {isBn
                  ? `প্ল্যাটফর্ম কমিশন (${commissionPct}%)`
                  : `Platform Commission (${commissionPct}%)`}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                -{formatBdt(orderItem.commissionAmount)}
              </span>
            </div>
            {orderItem.sellerDeliverySubsidy > 0 && (
              <div className="flex justify-between text-[#D97706]">
                <span>
                  {isBn
                    ? 'সেলার-স্পনসরড ডেলিভারি ছাড়'
                    : 'Seller Delivery Discount'}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  -{formatBdt(orderItem.sellerDeliverySubsidy)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-[#E2E8F0] flex justify-between text-sm font-bold text-[#059669]">
              <span>{isBn ? 'নেট প্রাপ্য' : 'Net Payable'}</span>
              <span className="font-mono tabular-nums">
                {formatBdt(netAfterSubsidy)}
              </span>
            </div>
            <p className="text-[11px] text-[#6B7280] pt-1">
              {isBn ? 'পেমেন্ট:' : 'Payment:'}{' '}
              {orderItem.paymentStatus === 'cod_confirmed'
                ? isBn
                  ? 'COD নিশ্চিত (অ্যাডমিন)'
                  : 'COD Confirmed'
                : isBn
                  ? 'COD সংগ্রহ বাকি'
                  : 'COD Pending'}
              <span aria-hidden="true"> · </span>
              {isBn ? 'সেটেলমেন্ট:' : 'Settlement:'}{' '}
              <span className="uppercase font-semibold">
                {orderItem.settlementStatus}
              </span>
            </p>
          </div>

          {/* Timestamped Status History */}
          {orderItem.statusHistory.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#1C1E21]">
                {isBn ? 'স্ট্যাটাস হিস্টোরি' : 'Status History'}
              </p>
              <div className="space-y-1.5">
                {orderItem.statusHistory.map((h, i) => (
                  <div
                    key={`${h.status}-${h.at}-${i}`}
                    className="flex items-center justify-between text-xs py-1.5 border-b border-[#F3F4F6] last:border-b-0"
                  >
                    <span className="font-semibold text-[#1C1E21]">
                      {h.status}
                    </span>
                    <span className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                      {formatDateTime(h.at)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Sticky Action */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] pb-[max(0.9rem,env(safe-area-inset-bottom))] bg-white flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-lg border border-[#E2E8F0] hover:border-[#CBD5E1] text-xs font-semibold text-[#475569]"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
          {nextStatus && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAdvance(orderItem, nextStatus)}
              className="flex-1 min-h-[44px] rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isBn
                  ? `পরবর্তী ধাপ: ${nextStatus}`
                  : `Move to: ${nextStatus}`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
