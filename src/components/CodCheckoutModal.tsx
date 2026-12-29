import React, {useEffect, useState} from 'react';
import {CheckCircle2, Gift, MessageCircle, ShieldCheck, X} from 'lucide-react';
import {ORDER_PHONE, type StoreOrder} from '../types';
import {
  formatLocationLabel,
  type ResolvedLocationSelection,
} from '../config/gazipurLocations';
import {useCart, WINTER_OFFER_CODE} from '../context/CartContext';
import {useCustomer} from '../context/CustomerContext';
import {
  previewCheckoutDeliveryApi,
  type DeliveryPreviewResult,
} from '../services/customerApi';
import {createSplitCartOrdersInFirestore} from '../services/firestoreService';
import {
  placeOrdersViaServer,
  validateCouponApi,
} from '../services/sellerApi';
import {
  calculateCartRouteDelivery,
  toBengaliDigits,
  type GpsDeliveryResult,
} from '../utils/deliveryCalculator';
import {formatBdt} from '../utils/imageUtils';
import {isValidBdPhone, normalizeBdPhone} from '../utils/phoneValidation';
import type {Language} from '../i18n/translations';
import {localizeProductName} from '../i18n/catalogText';
import {
  CouponDiscountBox,
  type AppliedCouponState,
} from './CouponDiscountBox';
import {PostOrderFeedbackCard} from './PostOrderFeedbackCard';
import {DeliveryLocationSelector} from './DeliveryLocationSelector';
import {StorefrontInstallButton} from './StorefrontInstallButton';

interface CodCheckoutModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
  onOpenAccount?: () => void;
}

export function CodCheckoutModal({
  isOpen,
  lang,
  onClose,
  onOpenAccount,
}: CodCheckoutModalProps) {
  const {
    items,
    subtotal,
    offerSettings,
    sellerLocations,
    offerQualified,
    offerIsManual,
    discountAmount,
    clearCart,
  } = useCart();
  const {customer, refreshAccount} = useCustomer();

  const [customerName, setCustomerName] = useState(() => customer?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(() => customer?.phone || '');
  const [locationSelection, setLocationSelection] =
    useState<ResolvedLocationSelection>({
      districtId: '',
      thanaId: '',
      unionId: '',
    });
  const [isGpsActive, setIsGpsActive] = useState(false);
  const [gpsResult, setGpsResult] = useState<GpsDeliveryResult | null>(null);
  const [fullAddress, setFullAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);
  const [confirmedOrders, setConfirmedOrders] = useState<StoreOrder[]>([]);
  const [rewardPreview, setRewardPreview] = useState<DeliveryPreviewResult | null>(
    null,
  );
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(
    null,
  );
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponRemovedNotice, setCouponRemovedNotice] = useState(false);

  useEffect(() => {
    if (!isOpen || !customer) return;
    setCustomerName((prev) => prev || customer.name);
    setPhoneNumber((prev) => prev || customer.phone);
  }, [isOpen, customer]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const gpsActive = isGpsActive && gpsResult !== null;
  const cartSellerNames = items.map((line) => line.item.sellerName);
  const routeSummary = calculateCartRouteDelivery({
    sellerNames: cartSellerNames,
    sellerLocations,
    customerLocation: locationSelection,
    customerGps: gpsActive
      ? {lat: gpsResult.lat, lng: gpsResult.lng}
      : null,
  });
  const deliveryAreaId = routeSummary.deliveryAreaId;
  const rawDeliveryCharge = routeSummary.charge;
  const allSellerFreeDelivery =
    items.length > 0 &&
    items.every((line) => Boolean(line.item.sellerSponsoredFreeDelivery));
  const isPlatformFreeDelivery =
    !allSellerFreeDelivery && offerQualified && offerIsManual;
  const isFreeDelivery = allSellerFreeDelivery || isPlatformFreeDelivery;

  useEffect(() => {
    if (!isOpen) return;
    const validPhone = isValidBdPhone(phoneNumber)
      ? normalizeBdPhone(phoneNumber)
      : undefined;
    if (!customer && !validPhone) {
      setRewardPreview(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      previewCheckoutDeliveryApi({
        phoneNumber: validPhone,
        baseDeliveryCharge: rawDeliveryCharge,
        alreadyFree: isFreeDelivery,
      })
        .then((res) => {
          if (!cancelled) setRewardPreview(res);
        })
        .catch(() => {
          if (!cancelled) setRewardPreview(null);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, customer, phoneNumber, rawDeliveryCharge, isFreeDelivery]);

  useEffect(() => {
    if (!isOpen || !appliedCoupon || items.length === 0) return;
    let cancelled = false;
    validateCouponApi({
      couponCode: appliedCoupon.rawInput,
      items: items.map((line) => ({
        productId: line.item.id,
        quantity: line.quantity,
        selectedYards: line.selectedYards,
      })),
      applyWinterOffer: offerQualified,
    })
      .then((res) => {
        if (cancelled) return;
        if (res.valid && res.canonicalCode && res.owner && res.breakdown) {
          setAppliedCoupon({
            canonicalCode: res.canonicalCode,
            owner: res.owner,
            rawInput: appliedCoupon.rawInput,
            breakdown: res.breakdown,
          });
        }
      })
      .catch(() => {
        // Keep current summary on transient network error
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, appliedCoupon?.rawInput, items, offerQualified]);

  const handleApplyCoupon = async (rawCode: string) => {
    if (items.length === 0) return;
    setCouponError(null);
    setCouponRemovedNotice(false);
    setCouponValidating(true);
    try {
      const res = await validateCouponApi({
        couponCode: rawCode,
        items: items.map((line) => ({
          productId: line.item.id,
          quantity: line.quantity,
          selectedYards: line.selectedYards,
        })),
        applyWinterOffer: offerQualified,
      });
      if (res.valid && res.canonicalCode && res.owner && res.breakdown) {
        setAppliedCoupon({
          canonicalCode: res.canonicalCode,
          owner: res.owner,
          rawInput: rawCode,
          breakdown: res.breakdown,
        });
      } else {
        setCouponError(
          lang === 'bn'
            ? 'কুপন কোডটি সঠিক নয়। অনুগ্রহ করে অনুমোদিত কোড দিন।'
            : 'Invalid coupon code. Please check and try again.',
        );
      }
    } catch (err) {
      setCouponError(
        lang === 'bn'
          ? err instanceof Error && err.message.trim()
            ? err.message
            : 'কুপন কোডটি সঠিক নয়। অনুগ্রহ করে অনুমোদিত কোড দিন।'
          : 'Invalid coupon code. Please check and try again.',
      );
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponRemovedNotice(true);
  };

  if (!isOpen) return null;

  const deliveryCharge = isFreeDelivery ? 0 : rawDeliveryCharge;
  const rewardEligible = !isFreeDelivery && Boolean(rewardPreview?.eligible);
  const rewardDiscount = rewardEligible
    ? Math.min(deliveryCharge, Number(rewardPreview?.rewardDiscount || 0))
    : 0;
  const finalDeliveryCharge = Math.max(0, deliveryCharge - rewardDiscount);
  const effectiveFreeDelivery = isFreeDelivery || (rewardEligible && finalDeliveryCharge === 0);
  const deliveryLabel = gpsActive
    ? lang === 'bn'
      ? `GPS · ~${toBengaliDigits(routeSummary.roadKm.toFixed(1))} কিমি`
      : `GPS · ~${routeSummary.roadKm.toFixed(1)} km`
    : lang === 'bn'
      ? routeSummary.isSameArea
        ? 'একই এলাকা'
        : routeSummary.customerAreaBn
      : routeSummary.isSameArea
        ? 'Same area'
        : routeSummary.customerAreaEn;
  const deliveryLabelBnForOrder = gpsActive
    ? `GPS দূরত্ব (প্রায় ${toBengaliDigits(routeSummary.roadKm.toFixed(1))} কিমি)`
    : routeSummary.isSameArea
      ? `একই এলাকা (${routeSummary.customerAreaBn})`
      : `${routeSummary.customerAreaBn} (প্রায় ${toBengaliDigits(routeSummary.roadKm.toFixed(1))} কিমি)`;
  const combinedFullAddress = `${fullAddress.trim()}, ${formatLocationLabel(locationSelection, 'bn')}`;
  const finalProductPayable = appliedCoupon
    ? appliedCoupon.breakdown.finalProductPayable
    : Math.max(0, subtotal - discountAmount);
  const totalAmount = Math.max(0, finalProductPayable + finalDeliveryCharge);

  const primarySellerName = routeSummary.usedSellerName || items[0]?.item.sellerName;

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;

  const buildWhatsAppFallbackUrl = (order?: StoreOrder | null) => {
    const batch = confirmedOrders.length > 0 ? confirmedOrders : order ? [order] : [];
    const batchItems = batch.flatMap((o) => o.items ?? []);
    const lineSummary =
      batchItems.length > 0
        ? batchItems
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

    const orderNumbersLabel =
      batch.length > 1
        ? batch.map((o) => o.orderNumber).join(', ')
        : order?.orderNumber || '';
    const combinedDelivery =
      batch.length > 0
        ? batch.reduce((s, o) => s + o.deliveryCharge, 0)
        : deliveryCharge;
    const combinedTotal =
      batch.length > 0
        ? batch.reduce((s, o) => s + o.totalAmount, 0)
        : totalAmount;

    const header = orderNumbersLabel
      ? `অর্ডার কনফার্মেশন (Oriyelle.com): ${orderNumbersLabel}`
      : 'নতুন COD অর্ডার (Oriyelle.com)';
    const msg = `${header}\nনাম: ${order?.customerName || customerName}\nফোন: ${order?.phoneNumber || phoneNumber}\nএলাকা/দূরত্ব: ${order?.deliveryArea || deliveryLabelBnForOrder}\nঠিকানা: ${order?.fullAddress || combinedFullAddress}\nপণ্য:\n${lineSummary}\nডেলিভারি চার্জ: ৳${combinedDelivery}\nসর্বমোট বিল: ৳${combinedTotal} (সম্পূর্ণ COD)`;
    return `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(msg)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPhoneError(null);

    if (!customerName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে নাম, মোবাইল নম্বর এবং বিস্তারিত ঠিকানা লিখুন।'
          : 'Please enter your name, phone number, and full delivery address.',
      );
      return;
    }
    if (
      !locationSelection.districtId ||
      !locationSelection.thanaId ||
      !locationSelection.unionId
    ) {
      setError(
        lang === 'bn'
          ? 'অনুগ্রহ করে জেলা, থানা ও ইউনিয়ন/এলাকা বেছে নিন।'
          : 'Please select your district, thana, and union/area.',
      );
      return;
    }
    if (!isValidBdPhone(phoneNumber)) {
      setPhoneError(
        lang === 'bn'
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন'
          : 'Please enter a valid 11-digit BD phone number',
      );
      return;
    }
    if (items.length === 0) {
      setError(
        lang === 'bn' ? 'আপনার কার্টে কোনো পণ্য নেই।' : 'Your cart is empty.',
      );
      return;
    }

    const offerNote = isFreeDelivery
      ? `[অফার: ${offerSettings.minItems}+ পণ্যে ফ্রি ডেলিভারি]`
      : '';
    const mergedNotes = [notes.trim(), offerNote].filter(Boolean).join(' · ');

    setSubmitting(true);
    try {
      let createdOrders: StoreOrder[];
      try {
        createdOrders = await placeOrdersViaServer({
          items: items.map((line) => ({
            productId: line.item.id,
            quantity: line.quantity,
            selectedSize: line.selectedSize,
            selectedColor: line.selectedColor,
            selectedYards: line.selectedYards,
          })),
          deliveryAreaId,
          deliveryAreaLabel: deliveryLabelBnForOrder,
          baseDeliveryCharge: rawDeliveryCharge,
          platformFreeDelivery: isPlatformFreeDelivery,
          discountAmount: offerQualified ? discountAmount : 0,
          promoCode:
            offerQualified && (discountAmount > 0 || offerIsManual)
              ? WINTER_OFFER_CODE
              : undefined,
          couponCode: appliedCoupon ? appliedCoupon.rawInput : undefined,
          customerName,
          phoneNumber: normalizeBdPhone(phoneNumber),
          fullAddress: combinedFullAddress,
          notes: mergedNotes,
        });
      } catch (serverErr) {
        if (
          appliedCoupon ||
          (serverErr instanceof Error &&
            (serverErr.message.includes('স্টক আউট') ||
              serverErr.message.includes('পাওয়া যাচ্ছে না') ||
              serverErr.message.includes('কুপন')))
        ) {
          throw serverErr;
        }
        createdOrders = await createSplitCartOrdersInFirestore({
          cartItems: items,
          deliveryAreaId,
          deliveryAreaLabelOverride: deliveryLabelBnForOrder,
          deliveryChargeOverride: deliveryCharge,
          customerName,
          phoneNumber: normalizeBdPhone(phoneNumber),
          fullAddress: combinedFullAddress,
          notes: mergedNotes,
          discountAmount: offerQualified ? discountAmount : 0,
          promoCode:
            offerQualified && (discountAmount > 0 || offerIsManual)
              ? WINTER_OFFER_CODE
              : undefined,
        });
      }
      setConfirmedOrders(createdOrders);
      setConfirmedOrder(createdOrders[0] ?? null);
      clearCart();
      void refreshAccount();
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
    setConfirmedOrders([]);
    setCustomerName('');
    setPhoneNumber('');
    setLocationSelection({
      districtId: '',
      thanaId: '',
      unionId: '',
    });
    setIsGpsActive(false);
    setGpsResult(null);
    setFullAddress('');
    setNotes('');
    setError(null);
    setPhoneError(null);
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponRemovedNotice(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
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

      <div className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-none sm:rounded-[2px] shadow-2xl border border-[#E5E7EB] p-5 sm:p-7 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E5E7EB]">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1A1A1A]">
              {confirmedOrder
                ? lang === 'bn'
                  ? 'অর্ডার নিশ্চিত হয়েছে'
                  : 'Order Confirmed'
                : lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি অর্ডার'
                  : 'Cash on Delivery Checkout'}
            </h2>
            {!confirmedOrder && (
              <p className="text-xs sm:text-sm text-[#6B7280] mt-0.5">
                {lang === 'bn'
                  ? 'Oriyelle.com · গাজীপুরে ১০০% ক্যাশ অন ডেলিভারি'
                  : 'Oriyelle.com · 100% Cash on Delivery in Gazipur'}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={confirmedOrder ? handleCloseDone : onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A] hover:bg-[#F3F4F6] rounded-[2px] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="space-y-5">
            <div className="text-center space-y-2 py-2">
              <CheckCircle2 className="w-12 h-12 text-[#E05248] mx-auto" />
              <p className="text-sm text-[#6B7280]">
                {lang === 'bn'
                  ? 'ধন্যবাদ! আপনার অর্ডারটি সফলভাবে Oriyelle.com-এ সংরক্ষিত হয়েছে।'
                  : 'Thank you! Your order has been saved with Oriyelle.com.'}
              </p>
            </div>

            <div className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#6B7280] shrink-0">
                  {lang === 'bn' ? 'অর্ডার নম্বর' : 'Order ID'}
                </span>
                <span className="font-mono font-bold text-[#E05248] text-right">
                  {confirmedOrders.length > 1
                    ? confirmedOrders.map((o) => o.orderNumber).join(', ')
                    : confirmedOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">
                  {lang === 'bn' ? 'গ্রাহক' : 'Customer'}
                </span>
                <span className="font-semibold text-[#1A1A1A] text-right">
                  {confirmedOrder.customerName} ({confirmedOrder.phoneNumber})
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280] shrink-0">
                  {lang === 'bn' ? 'ডেলিভারি এলাকা' : 'Delivery Area'}
                </span>
                <span className="text-right text-[#1A1A1A] text-xs">
                  {confirmedOrder.deliveryArea} (
                  {formatBdt(
                    confirmedOrders.length > 0
                      ? confirmedOrders.reduce((s, o) => s + o.deliveryCharge, 0)
                      : confirmedOrder.deliveryCharge,
                  )}
                  )
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B7280] shrink-0">
                  {lang === 'bn' ? 'ঠিকানা' : 'Address'}
                </span>
                <span className="text-right text-[#1A1A1A] text-xs">
                  {confirmedOrder.fullAddress}
                </span>
              </div>

              {(confirmedOrders.length > 0 ? confirmedOrders : [confirmedOrder]).flatMap(
                (o) => o.items ?? [],
              ).length > 0 && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-1 text-xs">
                  {(confirmedOrders.length > 0 ? confirmedOrders : [confirmedOrder])
                    .flatMap((o) => o.items ?? [])
                    .map((line, idx) => (
                      <div
                        key={`${line.productId}-${idx}`}
                        className="flex justify-between gap-2 text-[#6B7280]"
                      >
                        <span className="truncate">
                          {localizeProductName(line.name, lang)} ×{line.quantity}
                        </span>
                        <span className="font-mono tabular-nums shrink-0 text-[#1A1A1A]">
                          {formatBdt(line.unitPrice * line.quantity)}
                        </span>
                      </div>
                    ))}
                </div>
              )}

              {(confirmedOrders.length > 0
                ? confirmedOrders.reduce(
                    (s, o) => s + Number(o.deliveryRewardDiscount || 0),
                    0,
                  )
                : Number(confirmedOrder.deliveryRewardDiscount || 0)) > 0 ? (
                <div className="flex justify-between text-xs text-[#065F46] font-semibold">
                  <span>
                    {confirmedOrder.rewardSource === 'referral_earned'
                      ? lang === 'bn'
                        ? 'রেফারেল ফ্রি ডেলিভারি রিওয়ার্ড'
                        : 'Referral Free Delivery Reward'
                      : lang === 'bn'
                        ? 'প্রথম অর্ডার ফ্রি ডেলিভারি রিওয়ার্ড'
                        : 'First Order Free Delivery Reward'}
                  </span>
                  <span className="font-mono tabular-nums">
                    -
                    {formatBdt(
                      confirmedOrders.length > 0
                        ? confirmedOrders.reduce(
                            (s, o) => s + Number(o.deliveryRewardDiscount || 0),
                            0,
                          )
                        : Number(confirmedOrder.deliveryRewardDiscount || 0),
                    )}
                  </span>
                </div>
              ) : null}

              {(confirmedOrders.length > 0
                ? confirmedOrders.reduce((s, o) => s + (o.couponDiscountAmount || 0), 0)
                : confirmedOrder.couponDiscountAmount || 0) > 0 ? (
                <>
                  <div className="flex justify-between text-xs text-[#6B7280]">
                    <span>{lang === 'bn' ? 'মূল দাম' : 'Original Price'}</span>
                    <span className="font-mono tabular-nums">
                      {formatBdt(
                        confirmedOrders.length > 0
                          ? confirmedOrders.reduce(
                              (s, o) =>
                                s + Number(o.originalProductTotal ?? o.subtotalAmount),
                              0,
                            )
                          : Number(
                              confirmedOrder.originalProductTotal ??
                                confirmedOrder.subtotalAmount,
                            ),
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs text-[#E05344] font-semibold">
                    <span>
                      {lang === 'bn'
                        ? `অতিরিক্ত কুপন ছাড় (${confirmedOrder.couponCodeApplied} · ২%)`
                        : `Coupon Discount (${confirmedOrder.couponCodeApplied} · 2%)`}
                    </span>
                    <span className="font-mono tabular-nums">
                      -
                      {formatBdt(
                        confirmedOrders.length > 0
                          ? confirmedOrders.reduce(
                              (s, o) => s + (o.couponDiscountAmount || 0),
                              0,
                            )
                          : confirmedOrder.couponDiscountAmount || 0,
                      )}
                    </span>
                  </div>
                </>
              ) : (confirmedOrders.length > 0
                ? confirmedOrders.reduce((s, o) => s + (o.discountAmount || 0), 0)
                : confirmedOrder.discountAmount || 0) > 0 ? (
                <div className="flex justify-between text-xs text-[#E05248] font-semibold">
                  <span>
                    {lang === 'bn'
                      ? `শীতের অফার ছাড় (${confirmedOrder.promoCode || WINTER_OFFER_CODE})`
                      : `Winter Offer (${confirmedOrder.promoCode || WINTER_OFFER_CODE})`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -
                    {formatBdt(
                      confirmedOrders.length > 0
                        ? confirmedOrders.reduce(
                            (s, o) => s + (o.discountAmount || 0),
                            0,
                          )
                        : confirmedOrder.discountAmount || 0,
                    )}
                  </span>
                </div>
              ) : null}

              <div className="pt-2 border-t border-[#E5E7EB] flex justify-between font-bold text-[#1A1A1A]">
                <span>
                  {lang === 'bn'
                    ? 'সর্বমোট পরিশোধযোগ্য বিল (COD)'
                    : 'Total Payable (COD)'}
                </span>
                <span className="font-mono tabular-nums text-[#E05248]">
                  {formatBdt(
                    confirmedOrders.length > 0
                      ? confirmedOrders.reduce((s, o) => s + o.totalAmount, 0)
                      : confirmedOrder.totalAmount,
                  )}
                </span>
              </div>
            </div>

            <PostOrderFeedbackCard orderId={confirmedOrder.id} lang={lang} />

            <StorefrontInstallButton lang={lang} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={buildWhatsAppFallbackUrl(confirmedOrder)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                {lang === 'bn' ? 'WhatsApp কপি পাঠান' : 'Send on WhatsApp'}
              </a>
              <button
                type="button"
                onClick={handleCloseDone}
                className="min-h-[44px] py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
              >
                {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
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
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
                  {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Phone Number *'}
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  required
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  placeholder="01XXXXXXXXX"
                  aria-invalid={Boolean(phoneError)}
                  className={`w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white border rounded-[2px] focus:outline-none ${
                    phoneError
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-[#E5E7EB] focus:border-[#1C1E21]'
                  }`}
                />
                {phoneError && (
                  <p className="mt-1 text-xs font-medium text-red-600">
                    {phoneError}
                  </p>
                )}
              </div>
            </div>

            {/* Free GPS + 3 Compact Gazipur Dropdowns + House Address */}
            <DeliveryLocationSelector
              lang={lang}
              sellerName={primarySellerName}
              sellerLocations={sellerLocations}
              routeSummary={routeSummary}
              locationSelection={locationSelection}
              isGpsActive={gpsActive}
              gpsResult={gpsResult}
              fullAddress={fullAddress}
              onLocationChange={(nextLocation) => {
                setLocationSelection(nextLocation);
                setIsGpsActive(false);
                setGpsResult(null);
              }}
              onGpsResolved={(result) => {
                setGpsResult(result);
                setIsGpsActive(true);
              }}
              onAddressChange={setFullAddress}
            />

            <div>
              <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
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
                className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
              />
            </div>

            {/* Coupon Code Input Box (+2% Extra Discount) */}
            <CouponDiscountBox
              lang={lang}
              appliedCoupon={appliedCoupon}
              validating={couponValidating}
              errorMessage={couponError}
              removedNotice={couponRemovedNotice}
              onApplyCoupon={handleApplyCoupon}
              onRemoveCoupon={handleRemoveCoupon}
              onClearFeedback={() => {
                if (couponError) setCouponError(null);
                if (couponRemovedNotice) setCouponRemovedNotice(false);
              }}
            />

            {/* Live Order Summary Breakdown */}
            <div className="bg-[#F7F5F2] border border-gray-200 rounded-md p-4 space-y-2 text-sm">
              {appliedCoupon ? (
                <>
                  <div className="flex justify-between gap-2 text-[#52525B]">
                    <span>
                      {lang === 'bn'
                        ? 'মূল দাম (Original Price)'
                        : 'Original Price'}
                    </span>
                    <span className="font-mono tabular-nums text-[#111111]">
                      {formatBdt(appliedCoupon.breakdown.originalProductTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-[#52525B]">
                    <span>
                      {lang === 'bn'
                        ? `বিদ্যমান ছাড় (${appliedCoupon.breakdown.existingDiscountPercent}%)`
                        : `Existing Discount (${appliedCoupon.breakdown.existingDiscountPercent}%)`}
                    </span>
                    <span className="font-mono tabular-nums">
                      -{formatBdt(appliedCoupon.breakdown.existingDiscountAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-[#E05344] font-semibold">
                    <span>
                      {lang === 'bn'
                        ? `অতিরিক্ত কুপন ছাড় (${appliedCoupon.canonicalCode} · ২%)`
                        : `Additional Coupon Discount (${appliedCoupon.canonicalCode} · 2%)`}
                    </span>
                    <span className="font-mono tabular-nums">
                      -{formatBdt(appliedCoupon.breakdown.couponDiscountAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 text-[#111111] font-semibold pt-1 border-t border-gray-200/80">
                    <span>
                      {lang === 'bn'
                        ? `মোট ছাড় (${appliedCoupon.breakdown.totalDiscountPercent}%)`
                        : `Total Discount (${appliedCoupon.breakdown.totalDiscountPercent}%)`}
                    </span>
                    <span className="font-mono tabular-nums text-[#065F46]">
                      -{formatBdt(appliedCoupon.breakdown.totalDiscountAmount)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between gap-2 text-[#6B7280]">
                    <span>
                      {lang === 'bn'
                        ? 'পণ্যের মোট দাম (Subtotal)'
                        : 'Subtotal'}
                    </span>
                    <span className="font-mono tabular-nums text-[#1A1A1A]">
                      {formatBdt(subtotal)}
                    </span>
                  </div>
                  {offerQualified && discountAmount > 0 && (
                    <div className="flex justify-between text-[#E05248] font-semibold">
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
                </>
              )}
              {isFreeDelivery && (
                <p className="text-xs text-[#065F46] font-semibold bg-white border border-[#065F46]/30 rounded-[2px] px-2.5 py-1.5">
                  {allSellerFreeDelivery
                    ? lang === 'bn'
                      ? 'মার্চেন্ট স্পন্সরড ফ্রি ডেলিভারি প্রযোজ্য!'
                      : 'Merchant-sponsored Free Delivery applied!'
                    : lang === 'bn'
                      ? `${offerSettings.minItems}+ পণ্যের অফার প্রযোজ্য — ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!`
                      : `${offerSettings.minItems}+ item offer applied — Free delivery unlocked!`}
                </p>
              )}
              {rewardEligible && (
                <div className="flex items-start gap-2 text-xs text-[#065F46] font-semibold bg-white border border-[#065F46]/30 rounded-[2px] px-2.5 py-2">
                  <Gift className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {rewardPreview?.rewardSource === 'referral_earned'
                      ? lang === 'bn'
                        ? 'আপনার রেফারেল ফ্রি ডেলিভারি রিওয়ার্ড স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!'
                        : 'Your Referral Free Delivery reward is automatically applied!'
                      : lang === 'bn'
                        ? 'প্রথম অর্ডার ফ্রি ডেলিভারি রিওয়ার্ড স্বয়ংক্রিয়ভাবে যুক্ত হয়েছে!'
                        : 'Your First Order Free Delivery reward is automatically applied!'}
                  </span>
                </div>
              )}
              {!customer && !isFreeDelivery && onOpenAccount && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAccount();
                  }}
                  className="w-full text-left flex items-center gap-2 text-[11px] font-semibold text-[#171717] bg-[#F7F3EC] border border-[#E6DDD0] rounded-[2px] px-2.5 py-2 hover:border-[#171717] transition-colors"
                >
                  <Gift className="w-3.5 h-3.5 text-[#E05248] shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'প্রথম অর্ডারে ফ্রি ডেলিভারি পেতে সাইন ইন / রেজিস্ট্রেশন করুন →'
                      : 'Sign in or register to unlock Free Delivery on your first order →'}
                  </span>
                </button>
              )}
              <div className="flex justify-between gap-2 text-[#6B7280]">
                <span className="min-w-0">
                  {lang === 'bn'
                    ? `ডেলিভারি চার্জ (${deliveryLabel})`
                    : `Delivery Charge (${deliveryLabel})`}
                </span>
                {effectiveFreeDelivery ? (
                  <span className="font-mono tabular-nums shrink-0 flex items-baseline gap-1.5">
                    <span className="text-xs line-through text-[#6B7280]">
                      {formatBdt(rawDeliveryCharge)}
                    </span>
                    <span className="font-semibold text-[#065F46]">
                      {lang === 'bn' ? 'ফ্রি' : 'FREE'}
                    </span>
                  </span>
                ) : (
                  <span className="font-mono tabular-nums text-[#1A1A1A] shrink-0">
                    {formatBdt(finalDeliveryCharge)}
                  </span>
                )}
              </div>
              {rewardEligible && rewardDiscount > 0 && (
                <div className="flex justify-between gap-2 text-xs font-semibold text-[#065F46]">
                  <span>
                    {rewardPreview?.rewardSource === 'referral_earned'
                      ? lang === 'bn'
                        ? 'ফ্রি ডেলিভারি রিওয়ার্ড (রেফারেল)'
                        : 'Free Delivery Reward (Referral)'
                      : lang === 'bn'
                        ? 'ফ্রি ডেলিভারি রিওয়ার্ড (১ম অর্ডার)'
                        : 'Free Delivery Reward (1st Order)'}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(rewardDiscount)}
                  </span>
                </div>
              )}
              <div className="pt-2 border-t border-[#E5E7EB] flex justify-between font-bold text-[#1A1A1A]">
                <span>
                  {lang === 'bn'
                    ? 'সর্বমোট পরিশোধযোগ্য বিল (COD)'
                    : 'Total Payable (COD)'}
                </span>
                <span className="font-mono tabular-nums text-[#E05248]">
                  {formatBdt(totalAmount)}
                </span>
              </div>
            </div>

            {/* 100% COD Reassurance Note */}
            <div className="flex items-start gap-2.5 bg-[#F3F4F6] border-l-[3px] border-[#E05248] px-3.5 py-2.5 text-xs text-[#1A1A1A] font-medium leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#E05248] shrink-0 mt-0.5" />
              <span>
                {lang === 'bn'
                  ? 'কোনো অগ্রিম পেমেন্টের প্রয়োজন নেই—পণ্য হাতে পেয়ে সম্পূর্ণ টাকা পরিশোধ করুন।'
                  : 'No advance payment required—pay the full amount after receiving your product.'}
              </span>
            </div>

            {error && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-[2px] px-3 py-2">
                  {error}
                </p>
                <a
                  href={buildWhatsAppFallbackUrl(null)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors"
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
              className="w-full min-h-[48px] py-3.5 text-sm font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors disabled:opacity-60"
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
