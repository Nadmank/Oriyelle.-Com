import {
  CheckCircle2,
  CreditCard,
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
import {
  formatMerchantDateTime,
  getStatusBadgeStyles,
  getStatusLabel,
} from './merchantUtils';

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
  const statusBadge = getStatusBadgeStyles(orderItem.fulfillmentStatus);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Order ${orderItem.orderNumber}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-[#E5E7EB]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile sheet drag handle */}
        <div className="sm:hidden w-10 h-1 bg-[#D4D4D8] rounded-full mx-auto mt-2.5" />

        {/* Enterprise Deep Charcoal Header */}
        <div className="px-5 py-4 bg-[#171717] text-white flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white font-mono">
                {orderItem.orderNumber}
              </h2>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${statusBadge.bg} ${statusBadge.text} ${statusBadge.border}`}
              >
                {getStatusLabel(orderItem.fulfillmentStatus, isBn)}
              </span>
            </div>
            <p className="text-[11px] text-neutral-300 font-mono">
              {formatMerchantDateTime(orderItem.createdAt, isBn)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[38px] min-h-[38px] rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-neutral-200 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* 1. Ordered Product */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              {isBn ? 'অর্ডারকৃত পণ্য' : 'Ordered Product'}
            </p>
            <div className="flex items-start gap-3 rounded-lg border border-[#E5E7EB] bg-white p-3">
              {orderItem.productImageUrl ? (
                <img
                  src={orderItem.productImageUrl}
                  alt={orderItem.productName}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover bg-[#F8F9FA] border border-[#E5E7EB] shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-lg bg-[#F4F4F5] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5 text-[#71717A]" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-[#171717]">
                  {orderItem.productName}
                </p>
                <p className="text-xs text-[#52525B] font-mono tabular-nums">
                  {orderItem.quantity} × {formatBdt(orderItem.unitPrice)}
                  {orderItem.selectedSize ? ` · ${orderItem.selectedSize}` : ''}
                  {orderItem.selectedColor ? ` · ${orderItem.selectedColor}` : ''}
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#171717] tabular-nums shrink-0">
                {formatBdt(orderItem.grossAmount)}
              </span>
            </div>
          </div>

          {/* 2. Customer & Delivery Info */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              {isBn ? 'গ্রাহক ও ডেলিভারি তথ্য' : 'Customer & Delivery Information'}
            </p>
            <div className="rounded-lg bg-[#F8F9FA] border border-[#E5E7EB] p-3.5 space-y-2 text-xs">
              <p className="font-semibold text-[#171717] flex items-center gap-2">
                <User className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
                <span>{orderItem.customerName}</span>
              </p>
              {orderItem.customerPhone && (
                <p className="text-[#52525B] font-mono flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#52525B] shrink-0" />
                  <a
                    href={`tel:${orderItem.customerPhone.replace(/[^0-9+]/g, '')}`}
                    className="text-[#16A34A] hover:underline font-semibold"
                  >
                    {orderItem.customerPhone}
                  </a>
                </p>
              )}
              <p className="text-[#52525B] flex items-start gap-2 leading-relaxed">
                <MapPin className="w-3.5 h-3.5 text-[#52525B] shrink-0 mt-0.5" />
                <span>
                  {orderItem.customerAddress}
                  {orderItem.deliveryArea ? ` (${orderItem.deliveryArea})` : ''}
                </span>
              </p>
              {orderItem.notes && (
                <p className="text-[11px] text-[#52525B] pt-2 border-t border-[#E5E7EB]">
                  {isBn ? 'গ্রাহকের নোট: ' : 'Customer Note: '}
                  {orderItem.notes}
                </p>
              )}
            </div>
          </div>

          {/* 3. Payment & Financial Snapshot */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              {isBn ? 'পেমেন্ট ও আর্থিক হিসাব' : 'Payment & Financial Breakdown'}
            </p>
            <div className="rounded-lg border border-[#E5E7EB] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#52525B] pb-2 border-b border-[#F4F4F5]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#171717]">
                  <CreditCard className="w-3.5 h-3.5 text-[#52525B]" />
                  <span>
                    {orderItem.paymentStatus === 'cod_confirmed'
                      ? isBn
                        ? 'ক্যাশ অন ডেলিভারি (নিশ্চিত)'
                        : 'Cash on Delivery (Confirmed)'
                      : isBn
                        ? 'ক্যাশ অন ডেলিভারি (সংগ্রহ বাকি)'
                        : 'Cash on Delivery (Pending)'}
                  </span>
                </span>
                <span className="uppercase font-mono text-[11px] font-semibold text-[#52525B]">
                  {orderItem.settlementStatus}
                </span>
              </div>

              <div className="flex justify-between text-[#52525B]">
                <span>{isBn ? 'মোট বিক্রয় মূল্য' : 'Gross Sale'}</span>
                <span className="font-mono font-semibold tabular-nums text-[#171717]">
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
                      ? 'মার্চেন্ট-স্পনসরড ডেলিভারি ছাড়'
                      : 'Merchant Delivery Discount'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    -{formatBdt(orderItem.sellerDeliverySubsidy)}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-[#E5E7EB] flex justify-between text-sm font-bold text-[#16A34A]">
                <span>{isBn ? 'নেট প্রাপ্য' : 'Net Payable'}</span>
                <span className="font-mono tabular-nums">
                  {formatBdt(netAfterSubsidy)}
                </span>
              </div>
            </div>
          </div>

          {/* 4. Timestamped Status History */}
          {orderItem.statusHistory.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                {isBn ? 'অর্ডার স্ট্যাটাস হিস্টোরি' : 'Order Status History'}
              </p>
              <div className="rounded-lg border border-[#E5E7EB] px-3.5 py-2 divide-y divide-[#F4F4F5]">
                {orderItem.statusHistory.map((h, i) => (
                  <div
                    key={`${h.status}-${h.at}-${i}`}
                    className="flex items-center justify-between text-xs py-2"
                  >
                    <span className="font-semibold text-[#171717]">
                      {getStatusLabel(h.status, isBn)}
                    </span>
                    <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                      {formatMerchantDateTime(h.at, isBn)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Sticky Action */}
        <div className="px-5 py-3.5 border-t border-[#E5E7EB] pb-[max(0.9rem,env(safe-area-inset-bottom))] bg-white flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#52525B] hover:text-[#171717] transition-colors"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
          {nextStatus && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onAdvance(orderItem, nextStatus)}
              className="flex-1 min-h-[44px] rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isBn
                  ? `পরবর্তী ধাপ: ${getStatusLabel(nextStatus, true)}`
                  : `Move to: ${nextStatus}`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
