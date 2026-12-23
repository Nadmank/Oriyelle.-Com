import React, {useEffect, useState} from 'react';
import {CheckCircle2, MessageCircle, ShieldCheck, X} from 'lucide-react';
import {
  DEFAULT_DELIVERY_AREA_ID,
  DELIVERY_AREAS,
  ORDER_PHONE,
  type DeliveryAreaId,
  type StoreOrder,
} from '../types';
import {useCart, WINTER_OFFER_CODE} from '../context/CartContext';
import {createCartOrderInFirestore} from '../services/firestoreService';
import {
  toBengaliDigits,
  type GpsDeliveryResult,
} from '../utils/deliveryCalculator';
import {formatBdt} from '../utils/imageUtils';
import type {Language} from '../i18n/translations';
import {PostOrderFeedbackCard} from './PostOrderFeedbackCard';
import {DeliveryLocationSelector} from './DeliveryLocationSelector';

interface CodCheckoutModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

export function CodCheckoutModal({
  isOpen,
  lang,
  onClose,
}: CodCheckoutModalProps) {
  const {
    items,
    subtotal,
    offerSettings,
    offerQualified,
    offerIsManual,
    discountAmount,
    clearCart,
  } = useCart();

  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [deliveryAreaId, setDeliveryAreaId] = useState<DeliveryAreaId>(
    DEFAULT_DELIVERY_AREA_ID,
  );
  const [gpsResult, setGpsResult] = useState<GpsDeliveryResult | null>(null);
  const [fullAddress, setFullAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isGpsActive = deliveryAreaId === 'gps_distance' && gpsResult !== null;
  const selectedArea =
    DELIVERY_AREAS.find((a) => a.id === deliveryAreaId) ?? DELIVERY_AREAS[1];
  const deliveryCharge = isGpsActive ? gpsResult.charge : selectedArea.charge;
  const deliveryLabel = isGpsActive
    ? lang === 'bn'
      ? `GPS দূরত্ব (~${toBengaliDigits(gpsResult.roadKm.toFixed(1))} কিমি)`
      : `GPS Distance (~${gpsResult.roadKm.toFixed(1)} km)`
    : lang === 'bn'
      ? selectedArea.shortBn
      : selectedArea.shortEn;
  const deliveryLabelBnForOrder = isGpsActive
    ? `GPS দূরত্ব (প্রায় ${toBengaliDigits(gpsResult.roadKm.toFixed(1))} কিমি)`
    : selectedArea.shortBn;
  const totalAmount = Math.max(0, subtotal - discountAmount + deliveryCharge);

  const primarySellerName = items[0]?.item.sellerName;

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;

  const buildWhatsAppFallbackUrl = (order?: StoreOrder | null) => {
    const lineSummary = order?.items
      ? order.items
          .map(
            (line) =>
              `${line.name} (${line.selectedSize || ''}) ×${line.quantity} = ৳${line.unitPrice * line.quantity}`,
          )
          .join('\n')
      : items
          .map(
            (line) =>
              `${line.item.name} (${line.selectedSize}) ×${line.quantity} = ৳${line.unitPrice * line.quantity}`,
          )
          .join('\n');

    const header = order
      ? `অর্ডার কনফার্মেশন (Oriyelle.com): ${order.orderNumber}`
      : 'নতুন COD অর্ডার (Oriyelle.com)';
    const msg = `${header}\nনাম: ${order?.customerName || customerName}\nফোন: ${order?.phoneNumber || phoneNumber}\nএলাকা/দূরত্ব: ${order?.deliveryArea || deliveryLabelBnForOrder}\nঠিকানা: ${order?.fullAddress || fullAddress}\nপণ্য:\n${lineSummary}\nডেলিভারি চার্জ: ৳${order?.deliveryCharge ?? deliveryCharge}\nসর্বমোট বিল: ৳${order?.totalAmount ?? totalAmount} (সম্পূর্ণ COD)`;
    return `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং বিস্তারিত ঠিকানা লিখুন।'
          : 'Please enter your name, phone number, and full delivery address.',
      );
      return;
    }
    const digits = phoneNumber.replace(/[^0-9]/g, '');
    if (digits.length < 10) {
      setError(
        lang === 'bn'
          ? 'সঠিক মোবাইল নম্বর দিন (কমপক্ষে ১০-১১ ডিজিট)।'
          : 'Please enter a valid phone number.',
      );
      return;
    }
    if (items.length === 0) {
      setError(
        lang === 'bn' ? 'আপনার ব্যাগে কোনো পণ্য নেই।' : 'Your bag is empty.',
      );
      return;
    }

    const offerNote = offerIsManual
      ? `[শীতের অফার: ${offerSettings.minItems}+ পণ্য — সেলার ছাড় কনফার্ম করবেন]`
      : '';
    const mergedNotes = [notes.trim(), offerNote].filter(Boolean).join(' · ');

    setSubmitting(true);
    try {
      const created = await createCartOrderInFirestore({
        cartItems: items,
        deliveryAreaId,
        deliveryAreaLabelOverride: deliveryLabelBnForOrder,
        deliveryChargeOverride: deliveryCharge,
        customerName,
        phoneNumber,
        fullAddress,
        notes: mergedNotes,
        discountAmount: offerQualified ? discountAmount : 0,
        promoCode:
          offerQualified && (discountAmount > 0 || offerIsManual)
            ? WINTER_OFFER_CODE
            : undefined,
      });
      setConfirmedOrder(created);
      clearCart();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'অর্ডার জমা দেওয়া যায়নি। নিচে WhatsApp বাটনে অর্ডার পাঠান।'
            : 'Could not save order right now. Please send via WhatsApp below.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseDone = () => {
    setConfirmedOrder(null);
    setCustomerName('');
    setPhoneNumber('');
    setDeliveryAreaId(DEFAULT_DELIVERY_AREA_ID);
    setGpsResult(null);
    setFullAddress('');
    setNotes('');
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'bn' ? 'ক্যাশ অন ডেলিভারি চেকআউট' : 'Cash on Delivery Checkout'
      }
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={confirmedOrder ? handleCloseDone : onClose}
      />

      <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl border border-gray-200 p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-gray-100">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#111827]">
              {confirmedOrder
                ? lang === 'bn'
                  ? 'অর্ডার নিশ্চিত হয়েছে'
                  : 'Order Confirmed'
                : lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি অর্ডার'
                  : 'Cash on Delivery Checkout'}
            </h2>
            {!confirmedOrder && (
              <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
                {lang === 'bn'
                  ? 'Oriyelle.com · সব পণ্যে ১০০% ক্যাশ অন ডেলিভারি'
                  : 'Oriyelle.com · 100% Cash on Delivery on all products'}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={confirmedOrder ? handleCloseDone : onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="p-1.5 text-[#4B5563] hover:text-[#111827] hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="space-y-5">
            <div className="text-center space-y-2 py-2">
              <CheckCircle2 className="w-12 h-12 text-[#065F46] mx-auto" />
              <p className="text-sm text-[#4B5563]">
                {lang === 'bn'
                  ? 'ধন্যবাদ! আপনার অর্ডারটি সফলভাবে Oriyelle.com-এ সংরক্ষিত হয়েছে।'
                  : 'Thank you! Your order has been saved with Oriyelle.com.'}
              </p>
            </div>

            <div className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#4B5563]">
                  {lang === 'bn' ? 'অর্ডার নম্বর' : 'Order ID'}
                </span>
                <span className="font-mono font-semibold text-[#065F46]">
                  {confirmedOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4B5563]">
                  {lang === 'bn' ? 'গ্রাহক' : 'Customer'}
                </span>
                <span className="font-medium text-[#111827] text-right">
                  {confirmedOrder.customerName} ({confirmedOrder.phoneNumber})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#4B5563] shrink-0">
                  {lang === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery Area'}
                </span>
                <span className="text-right text-[#111827] text-xs">
                  {confirmedOrder.deliveryArea} (
                  {formatBdt(confirmedOrder.deliveryCharge)})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#4B5563] shrink-0">
                  {lang === 'bn' ? 'ঠিকানা' : 'Address'}
                </span>
                <span className="text-right text-[#111827] text-xs">
                  {confirmedOrder.fullAddress}
                </span>
              </div>

              {confirmedOrder.items && confirmedOrder.items.length > 0 && (
                <div className="pt-2 border-t border-gray-200 space-y-1 text-xs">
                  {confirmedOrder.items.map((line, idx) => (
                    <div
                      key={`${line.productId}-${idx}`}
                      className="flex justify-between gap-2 text-[#4B5563]"
                    >
                      <span className="truncate">
                        {line.name} ×{line.quantity}
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#111827]">
                        {formatBdt(line.unitPrice * line.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {confirmedOrder.discountAmount ? (
                <div className="flex justify-between text-xs text-[#065F46] font-medium">
                  <span>
                    {lang === 'bn'
                      ? `শীতের অফার ছাড় (${confirmedOrder.promoCode || WINTER_OFFER_CODE})`
                      : `Winter Offer (${confirmedOrder.promoCode || WINTER_OFFER_CODE})`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(confirmedOrder.discountAmount)}
                  </span>
                </div>
              ) : null}

              <div className="pt-2 border-t border-gray-200 flex justify-between font-semibold text-[#111827]">
                <span>
                  {lang === 'bn'
                    ? 'সর্বমোট পরিশোধযোগ্য বিল (COD)'
                    : 'Total Payable (COD)'}
                </span>
                <span className="font-mono tabular-nums text-[#065F46]">
                  {formatBdt(confirmedOrder.totalAmount)}
                </span>
              </div>
            </div>

            <PostOrderFeedbackCard orderId={confirmedOrder.id} lang={lang} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={buildWhatsAppFallbackUrl(confirmedOrder)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-[#065F46] bg-[#ECFDF5] border border-[#065F46]/25 hover:bg-[#D1FAE5] rounded-lg transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                {lang === 'bn' ? 'WhatsApp কপি পাঠান' : 'Send on WhatsApp'}
              </a>
              <button
                type="button"
                onClick={handleCloseDone}
                className="py-2.5 px-4 text-sm font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
              >
                {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1.5">
                  {lang === 'bn' ? 'পূর্ণ নাম *' : 'Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={
                    lang === 'bn' ? 'আপনার নাম লিখুন' : 'Enter your name'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111827] mb-1.5">
                  {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Phone Number *'}
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-gray-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                />
              </div>
            </div>

            {/* Free GPS + Gazipur Area Dropdown + Required Full Address */}
            <DeliveryLocationSelector
              lang={lang}
              sellerName={primarySellerName}
              deliveryAreaId={deliveryAreaId}
              gpsResult={gpsResult}
              fullAddress={fullAddress}
              onSelectArea={(nextAreaId) => {
                setDeliveryAreaId(nextAreaId);
                setGpsResult(null);
              }}
              onGpsResolved={(result) => {
                setGpsResult(result);
                setDeliveryAreaId('gps_distance');
              }}
              onAddressChange={setFullAddress}
            />

            <div>
              <label className="block text-xs font-medium text-[#111827] mb-1.5">
                {lang === 'bn' ? 'অতিরিক্ত নোট (ঐচ্ছিক)' : 'Note (Optional)'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'বাসার ল্যান্ডমার্ক বা সাইজ নোট'
                    : 'Landmark or sizing note'
                }
                className="w-full px-3.5 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>

            {/* Live Order Summary Breakdown */}
            <div className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between gap-2 text-[#4B5563]">
                <span>
                  {lang === 'bn'
                    ? 'পণ্যের মোট দাম (Subtotal)'
                    : 'Subtotal'}
                </span>
                <span className="font-mono tabular-nums text-[#111827]">
                  {formatBdt(subtotal)}
                </span>
              </div>
              {offerQualified && discountAmount > 0 && (
                <div className="flex justify-between text-[#065F46] font-medium">
                  <span>
                    {lang === 'bn'
                      ? `শীতের অফার ছাড়${offerSettings.mode === 'percent' ? ` (${offerSettings.value}%)` : ''}`
                      : `Winter Offer${offerSettings.mode === 'percent' ? ` (${offerSettings.value}%)` : ''}`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(discountAmount)}
                  </span>
                </div>
              )}
              {offerIsManual && (
                <p className="text-xs text-[#065F46] font-medium bg-[#ECFDF5] border border-[#065F46]/20 rounded-md px-2.5 py-1.5">
                  {lang === 'bn'
                    ? `${offerSettings.minItems}+ পণ্যের অফার প্রযোজ্য — সেলার কল করে ছাড় কনফার্ম করবেন।`
                    : `${offerSettings.minItems}+ item offer applies — seller will confirm your discount.`}
                </p>
              )}
              <div className="flex justify-between gap-2 text-[#4B5563]">
                <span className="min-w-0">
                  {lang === 'bn'
                    ? `ডেলিভারি চার্জ (${deliveryLabel})`
                    : `Delivery Charge (${deliveryLabel})`}
                </span>
                <span className="font-mono tabular-nums text-[#111827] shrink-0">
                  {formatBdt(deliveryCharge)}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-200 flex justify-between font-semibold text-[#111827]">
                <span>
                  {lang === 'bn'
                    ? 'সর্বমোট পরিশোধযোগ্য বিল (COD)'
                    : 'Total Payable (COD)'}
                </span>
                <span className="font-mono tabular-nums text-[#065F46]">
                  {formatBdt(totalAmount)}
                </span>
              </div>
            </div>

            {/* 100% COD Reassurance Note */}
            <div className="flex items-start gap-2.5 bg-[#ECFDF5] border border-[#065F46]/20 rounded-xl px-3.5 py-2.5 text-xs text-[#065F46] font-medium leading-relaxed">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {lang === 'bn'
                  ? 'কোনো অগ্রিম পেমেন্টের প্রয়োজন নেই—পণ্য হাতে পেয়ে সম্পূর্ণ টাকা পরিশোধ করুন।'
                  : 'No advance payment required—pay the full amount after receiving your product.'}
              </span>
            </div>

            {error && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </p>
                <a
                  href={buildWhatsAppFallbackUrl(null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold text-[#065F46] bg-[#ECFDF5] border border-[#065F46]/30 rounded-lg"
                >
                  <MessageCircle className="w-4 h-4" />
                  {lang === 'bn'
                    ? 'WhatsApp-এ এই অর্ডারটি পাঠান'
                    : 'Send this order on WhatsApp'}
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 text-sm sm:text-base font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60"
            >
              {submitting
                ? lang === 'bn'
                  ? 'অর্ডার জমা হচ্ছে...'
                  : 'Confirming Order...'
                : lang === 'bn'
                  ? `অর্ডার কনফার্ম করুন (${formatBdt(totalAmount)})`
                  : `Confirm Order (${formatBdt(totalAmount)})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
