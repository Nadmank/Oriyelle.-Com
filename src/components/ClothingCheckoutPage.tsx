import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Gift,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  YARD_OPTIONS,
  type ClothingOrderSelection,
  type StoreOrder,
} from '../types';
import {
  formatLocationLabel,
  type ResolvedLocationSelection,
} from '../config/gazipurLocations';
import {useCart} from '../context/CartContext';
import {useCustomer} from '../context/CustomerContext';
import {
  previewCheckoutDeliveryApi,
  type DeliveryPreviewResult,
} from '../services/customerApi';
import {createClothingOrderInFirestore} from '../services/firestoreService';
import {
  placeOrdersViaServer,
  validateCouponApi,
} from '../services/sellerApi';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {
  localizeColor,
  localizeProductName,
  localizeShopName,
  localizeSize,
} from '../i18n/catalogText';
import {StorefrontInstallButton} from './StorefrontInstallButton';
import {
  calculateCartRouteDelivery,
  toBengaliDigits,
  type GpsDeliveryResult,
} from '../utils/deliveryCalculator';
import {formatBdt} from '../utils/imageUtils';
import {isValidBdPhone, normalizeBdPhone} from '../utils/phoneValidation';
import {CatalogImage} from './CatalogImage';
import {
  CouponDiscountBox,
  type AppliedCouponState,
} from './CouponDiscountBox';
import {PostOrderFeedbackCard} from './PostOrderFeedbackCard';
import {DeliveryLocationSelector} from './DeliveryLocationSelector';

interface ClothingCheckoutPageProps {
  selection: ClothingOrderSelection;
  lang: Language;
  onBackToProduct: () => void;
  onBackToCatalog: () => void;
  onOpenAccount?: () => void;
}

export function ClothingCheckoutPage({
  selection,
  lang,
  onBackToProduct,
  onBackToCatalog,
  onOpenAccount,
}: ClothingCheckoutPageProps) {
  const t = TRANSLATIONS[lang].orderModal;
  const {sellerLocations, offerSettings} = useCart();
  const {customer, refreshAccount} = useCustomer();
  const {item} = selection;
  const isYardage = item.category === 'থান/গজ কাপড়';
  const isKids = item.category === 'বাচ্চাদের পোশাক';

  const [quantity, setQuantity] = useState<number>(selection.quantity ?? 1);
  const [locationSelection, setLocationSelection] =
    useState<ResolvedLocationSelection>({
      districtId: '',
      thanaId: '',
      unionId: '',
    });
  const [isGpsActive, setIsGpsActive] = useState(false);
  const [gpsResult, setGpsResult] = useState<GpsDeliveryResult | null>(null);
  const [customerName, setCustomerName] = useState(() => customer?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(() => customer?.phone || '');
  const [fullAddress, setFullAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);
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
    if (!customer) return;
    setCustomerName((prev) => prev || customer.name);
    setPhoneNumber((prev) => prev || customer.phone);
  }, [customer]);

  const selectedYards = selection.selectedYards ?? 2.5;
  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[2];
  const selectedSize = selection.selectedSize || item.sizes[0] || 'M';
  const selectedColor = selection.selectedColor || item.colors[0] || 'স্ট্যান্ডার্ড';

  const unitPrice = useMemo(() => {
    if (isYardage) {
      return Math.round(item.price * selectedYards);
    }
    return item.price;
  }, [isYardage, item.price, selectedYards]);

  const gpsActive = isGpsActive && gpsResult !== null;
  const routeSummary = calculateCartRouteDelivery({
    sellerNames: [item.sellerName],
    sellerLocations,
    customerLocation: locationSelection,
    customerGps: gpsActive
      ? {lat: gpsResult.lat, lng: gpsResult.lng}
      : null,
  });
  const deliveryAreaId = routeSummary.deliveryAreaId;
  const subtotalAmount = unitPrice * quantity;
  const originalUnitPrice = useMemo(() => {
    const baseOrig =
      item.originalPrice && item.originalPrice > item.price
        ? item.originalPrice
        : item.price;
    return isYardage ? Math.round(baseOrig * selectedYards) : baseOrig;
  }, [isYardage, item.originalPrice, item.price, selectedYards]);
  const baseOriginalTotal = originalUnitPrice * quantity;

  useEffect(() => {
    if (!appliedCoupon) return;
    let cancelled = false;
    validateCouponApi({
      couponCode: appliedCoupon.rawInput,
      items: [
        {
          productId: item.id,
          quantity,
          selectedYards: isYardage ? selectedYards : undefined,
        },
      ],
      applyWinterOffer: false,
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
        // Keep previous breakdown if transient network hiccup occurs
      });
    return () => {
      cancelled = true;
    };
  }, [appliedCoupon?.rawInput, item.id, isYardage, selectedYards, quantity]);

  const handleApplyCoupon = async (rawCode: string) => {
    setCouponError(null);
    setCouponRemovedNotice(false);
    setCouponValidating(true);
    try {
      const res = await validateCouponApi({
        couponCode: rawCode,
        items: [
          {
            productId: item.id,
            quantity,
            selectedYards: isYardage ? selectedYards : undefined,
          },
        ],
        applyWinterOffer: false,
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

  const rawDeliveryCharge = routeSummary.charge;
  const isSellerFreeDelivery = Boolean(item.sellerSponsoredFreeDelivery);
  const isPlatformFreeDelivery =
    !isSellerFreeDelivery &&
    offerSettings.enabled &&
    offerSettings.mode === 'manual' &&
    quantity >= offerSettings.minItems;
  const isFreeDelivery = isSellerFreeDelivery || isPlatformFreeDelivery;
  const deliveryCharge = isFreeDelivery ? 0 : rawDeliveryCharge;
  const rewardEligible = !isFreeDelivery && Boolean(rewardPreview?.eligible);
  const rewardDiscount = rewardEligible
    ? Math.min(deliveryCharge, Number(rewardPreview?.rewardDiscount || 0))
    : 0;
  const finalDeliveryCharge = Math.max(0, deliveryCharge - rewardDiscount);
  const effectiveFreeDelivery = isFreeDelivery || (rewardEligible && finalDeliveryCharge === 0);

  useEffect(() => {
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
  }, [customer, phoneNumber, rawDeliveryCharge, isFreeDelivery]);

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
  const displayOriginalTotal = appliedCoupon
    ? appliedCoupon.breakdown.originalProductTotal
    : baseOriginalTotal;
  const displayExistingDiscount = appliedCoupon
    ? appliedCoupon.breakdown.existingDiscountAmount
    : Math.max(0, baseOriginalTotal - subtotalAmount);
  const displayExistingDiscountPct = appliedCoupon
    ? appliedCoupon.breakdown.existingDiscountPercent
    : baseOriginalTotal > 0
      ? Math.round((displayExistingDiscount / baseOriginalTotal) * 1000) / 10
      : 0;
  const displayCouponDiscount = appliedCoupon
    ? appliedCoupon.breakdown.couponDiscountAmount
    : 0;
  const displayTotalDiscount = appliedCoupon
    ? appliedCoupon.breakdown.totalDiscountAmount
    : displayExistingDiscount;
  const displayTotalDiscountPct = appliedCoupon
    ? appliedCoupon.breakdown.totalDiscountPercent
    : displayExistingDiscountPct;
  const finalProductPayable = appliedCoupon
    ? appliedCoupon.breakdown.finalProductPayable
    : subtotalAmount;
  const totalAmount = Math.max(0, finalProductPayable + finalDeliveryCharge);

  const localizedItemName = localizeProductName(item.name, lang, item);
  const localizedShopName = localizeShopName(
    item.shopName || item.sellerName,
    lang,
  );
  const variantSummary = isYardage
    ? lang === 'bn'
      ? selectedYardOption.labelBn
      : selectedYardOption.labelEn
    : isKids
      ? `${localizeSize(item.ageRange || selectedSize, lang)} (${localizeSize(
          selectedSize,
          lang,
        )}) · ${localizeColor(selectedColor, lang)}`
      : `${localizeSize(selectedSize, lang)} · ${localizeColor(
          selectedColor,
          lang,
        )}`;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPhoneError(null);

    if (!customerName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      setError(
        lang === 'bn'
          ? 'গ্রাহকের নাম, মোবাইল নম্বর এবং বিস্তারিত ঠিকানা দিন।'
          : 'Please enter your name, phone number, and full address.',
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

    setSubmitting(true);
    try {
      let created: StoreOrder;
      try {
        const serverOrders = await placeOrdersViaServer({
          items: [
            {
              productId: item.id,
              quantity,
              selectedSize: isYardage ? selectedYardOption.shortBn : selectedSize,
              selectedColor,
              selectedYards: isYardage ? selectedYards : undefined,
            },
          ],
          deliveryAreaId,
          deliveryAreaLabel: deliveryLabelBnForOrder,
          baseDeliveryCharge: rawDeliveryCharge,
          platformFreeDelivery: isPlatformFreeDelivery,
          couponCode: appliedCoupon ? appliedCoupon.rawInput : undefined,
          customerName,
          phoneNumber: normalizeBdPhone(phoneNumber),
          fullAddress: combinedFullAddress,
          notes,
        });
        created = serverOrders[0];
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
        created = await createClothingOrderInFirestore({
          item,
          selectedSize: isYardage ? selectedYardOption.shortBn : selectedSize,
          selectedColor,
          selectedYards: isYardage ? selectedYards : undefined,
          selectedAgeRange: isKids ? item.ageRange || selectedSize : undefined,
          unitPriceOverride: unitPrice,
          quantity,
          deliveryAreaId,
          deliveryAreaLabelOverride: deliveryLabelBnForOrder,
          deliveryChargeOverride: deliveryCharge,
          customerName,
          phoneNumber: normalizeBdPhone(phoneNumber),
          fullAddress: combinedFullAddress,
          notes,
        });
      }
      setConfirmedOrder(created);
      void refreshAccount();
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'অর্ডার জমা দেওয়া যায়নি।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-10 space-y-6">
        <div className="text-center space-y-2.5">
          <CheckCircle2 className="w-12 h-12 text-[#E05248] mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#1A1A1A]">
            {t.receiptTitle}
          </h1>
          <p className="text-sm text-[#6B7280] max-w-md mx-auto">
            {lang === 'bn'
              ? 'ধন্যবাদ! আপনার অর্ডারটি Oriyelle.com-এ সফলভাবে গৃহীত হয়েছে। পণ্য হাতে পেয়ে সম্পূর্ণ টাকা পরিশোধ করবেন।'
              : 'Thank you! Your Cash on Delivery order with Oriyelle.com is confirmed.'}
          </p>
        </div>

        <div className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-5 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-[#6B7280]">{t.orderNumberLabel}</span>
            <span className="font-mono font-bold text-[#E05248]">
              {confirmedOrder.orderNumber}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#6B7280]">
              {localizeProductName(confirmedOrder.itemName, lang)}
            </span>
            <span className="font-mono tabular-nums">
              {confirmedOrder.quantity} × {formatBdt(confirmedOrder.unitPrice)}
            </span>
          </div>
          {confirmedOrder.selectedYards ? (
            <div className="flex justify-between gap-4">
              <span className="text-[#6B7280]">
                {lang === 'bn' ? 'বাছাইকৃত গজ' : 'Selected Yardage'}
              </span>
              <span>
                {localizeSize(confirmedOrder.selectedSize || '', lang)}
              </span>
            </div>
          ) : (
            <div className="flex justify-between gap-4">
              <span className="text-[#6B7280]">
                {lang === 'bn' ? 'মাপ ও রং' : 'Size & Color'}
              </span>
              <span>
                {localizeSize(confirmedOrder.selectedSize || '', lang)} ·{' '}
                {localizeColor(confirmedOrder.selectedColor || '', lang)}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-[#6B7280]">
              {lang === 'bn' ? 'গ্রাহক ও ঠিকানা' : 'Customer & Address'}
            </span>
            <span className="text-right">
              {confirmedOrder.customerName} ({confirmedOrder.phoneNumber})
              <br />
              <span className="text-xs text-[#6B7280]">
                {confirmedOrder.fullAddress}
              </span>
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#6B7280]">{t.deliveryAreaLabel}</span>
            <span className="text-right">
              {confirmedOrder.deliveryArea} (
              <span className="font-mono tabular-nums">
                {confirmedOrder.deliveryCharge === 0
                  ? lang === 'bn'
                    ? 'ফ্রি (৳০)'
                    : 'FREE (৳0)'
                  : formatBdt(confirmedOrder.deliveryCharge)}
              </span>
              )
            </span>
          </div>
          {Number(confirmedOrder.couponDiscountAmount || 0) > 0 && (
            <>
              <div className="flex justify-between gap-4 text-xs text-[#6B7280]">
                <span>{lang === 'bn' ? 'মূল দাম' : 'Original Price'}</span>
                <span className="font-mono tabular-nums">
                  {formatBdt(
                    Number(
                      confirmedOrder.originalProductTotal ||
                        confirmedOrder.subtotalAmount,
                    ),
                  )}
                </span>
              </div>
              {Number(confirmedOrder.existingDiscountAmount || 0) > 0 && (
                <div className="flex justify-between gap-4 text-xs text-[#6B7280]">
                  <span>
                    {lang === 'bn'
                      ? `বিদ্যমান ছাড় (${confirmedOrder.existingDiscountPercent || 0}%)`
                      : `Existing Discount (${confirmedOrder.existingDiscountPercent || 0}%)`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(Number(confirmedOrder.existingDiscountAmount))}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4 text-xs font-semibold text-[#E05344]">
                <span>
                  {lang === 'bn'
                    ? `অতিরিক্ত কুপন ছাড় (${confirmedOrder.couponCodeApplied} · ২%)`
                    : `Coupon Discount (${confirmedOrder.couponCodeApplied} · 2%)`}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatBdt(Number(confirmedOrder.couponDiscountAmount))}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-xs font-semibold text-[#111111]">
                <span>
                  {lang === 'bn'
                    ? `মোট ছাড় (${confirmedOrder.totalDiscountPercent || 2}%)`
                    : `Total Discount (${confirmedOrder.totalDiscountPercent || 2}%)`}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatBdt(Number(confirmedOrder.totalDiscountAmount || 0))}
                </span>
              </div>
            </>
          )}
          {Number(confirmedOrder.deliveryRewardDiscount || 0) > 0 && (
            <div className="flex justify-between gap-4 text-xs text-[#065F46] font-semibold">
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
                -{formatBdt(Number(confirmedOrder.deliveryRewardDiscount))}
              </span>
            </div>
          )}
          <div className="pt-3 border-t border-[#E5E7EB] flex justify-between gap-4 font-bold text-[#1A1A1A]">
            <span>
              {lang === 'bn'
                ? 'সর্বমোট পরিশোধযোগ্য বিল (COD)'
                : 'Total Payable (COD)'}
            </span>
            <span className="font-mono tabular-nums text-[#E05248]">
              {formatBdt(confirmedOrder.totalAmount)}
            </span>
          </div>

          <div className="pt-3 border-t border-[#E5E7EB] flex justify-between text-xs">
            <span className="text-[#6B7280]">{t.paymentSummaryLabel}</span>
            <span className="font-bold text-[#1A1A1A]">
              {lang === 'bn'
                ? '১০০% ক্যাশ অন ডেলিভারি (COD)'
                : '100% Cash on Delivery (COD)'}
            </span>
          </div>
        </div>

        <PostOrderFeedbackCard orderId={confirmedOrder.id} lang={lang} />

        <StorefrontInstallButton lang={lang} />

        <button
          type="button"
          onClick={onBackToCatalog}
          className="w-full min-h-[48px] py-3 text-sm font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
        >
          {lang === 'bn' ? 'আরও পোশাক ও কাপড় দেখুন' : 'Continue Shopping'}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handlePlaceOrder} className="space-y-6">
      {/* Top Breadcrumb & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToProduct}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#6B7280] hover:text-[#1A1A1A] transition-colors self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'পণ্যে ফিরে যান' : 'Back to Product Page'}
        </button>

        <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#1A1A1A]">
          {lang === 'bn'
            ? 'Oriyelle.com চেকআউট · অর্ডার নিশ্চিত করুন'
            : 'Oriyelle.com Checkout'}
        </h1>
      </div>

      {/* 2-Column Checkout Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start">
        {/* Left Column: Delivery Location & Payment Method */}
        <div className="lg:col-span-7 space-y-5 sm:space-y-6">
          {/* Step 1: Delivery Address & GPS Calculator */}
          <section className="bg-white border border-[#E5E7EB] rounded-[2px] p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E7EB]">
              <MapPin className="w-4 h-4 text-[#E05248] shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-[#1A1A1A]">
                {lang === 'bn'
                  ? '১. ডেলিভারি লোকেশন ও ঠিকানা'
                  : '1. Delivery Location & Address'}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
                  {t.customerNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t.customerNamePlaceholder}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
                  {t.phoneLabel}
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
                  placeholder={t.phonePlaceholder}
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

            <DeliveryLocationSelector
              lang={lang}
              sellerName={item.sellerName}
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
                {t.clothingNotesLabel}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t.clothingNotesPlaceholder}
                className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
              />
            </div>
          </section>

          {/* Step 2: Payment Method — 100% COD Across All Products */}
          <section className="bg-white border border-[#E5E7EB] rounded-[2px] p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E5E7EB]">
              <ShieldCheck className="w-4 h-4 text-[#E05248] shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-[#1A1A1A]">
                {lang === 'bn' ? '২. পেমেন্ট পদ্ধতি' : '2. Payment Method'}
              </h2>
            </div>

            <div className="bg-[#F3F4F6] border-l-[3px] border-[#E05248] rounded-none p-4 space-y-1.5">
              <h3 className="text-sm font-bold text-[#1A1A1A]">
                {lang === 'bn'
                  ? 'সম্পূর্ণ ক্যাশ অন ডেলিভারি (১০০% COD)'
                  : '100% Cash on Delivery (COD)'}
              </h3>
              <p className="text-xs sm:text-sm text-[#6B7280] leading-relaxed">
                {lang === 'bn'
                  ? 'কোনো অগ্রিম পেমেন্টের প্রয়োজন নেই—পণ্য হাতে পেয়ে সম্পূর্ণ টাকা পরিশোধ করুন।'
                  : 'No advance payment required—pay the full amount after receiving your product.'}
              </p>
            </div>
          </section>
        </div>

        {/* Right Column: Sticky Order Summary & Place Your Order */}
        <aside className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[2px] p-4 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-base sm:text-lg font-bold text-[#1A1A1A] pb-3 border-b border-[#E5E7EB]">
            {lang === 'bn' ? 'অর্ডার সামারি' : 'Order Summary'}
          </h2>

          {/* Selected Item Card */}
          <div className="flex items-start gap-3.5">
            <div className="w-20 h-16 rounded-none overflow-hidden bg-[#F3F4F6] border border-[#E5E7EB] shrink-0">
              <CatalogImage
                src={item.imageUrl}
                alt={localizedItemName}
                category="clothing"
                fallbackTitle={localizedItemName}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-bold text-[#1A1A1A] leading-snug">
                {localizedItemName}
              </p>
              <p className="text-xs text-[#6B7280]">
                {lang === 'bn' ? 'শপ:' : 'Shop:'} {localizedShopName}
              </p>
              <p className="text-xs font-semibold text-[#E05248]">
                {variantSummary}
              </p>
            </div>
          </div>

          {/* Quantity Adjuster */}
          <div className="flex items-center justify-between pt-2 border-t border-[#E5E7EB]">
            <span className="text-xs font-semibold text-[#6B7280]">
              {lang === 'bn' ? 'পরিমাণ' : 'Quantity'}
            </span>
            <div className="inline-flex items-center border border-[#E5E7EB] rounded-[2px] bg-[#F3F4F6]">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-3 font-mono text-xs font-semibold tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                aria-label="Increase quantity"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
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
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    {lang === 'bn' ? 'মূল দাম (Original Price)' : 'Original Price'}
                  </span>
                  <span className="font-mono tabular-nums text-[#111111]">
                    {formatBdt(displayOriginalTotal)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#52525B]">
                    {lang === 'bn'
                      ? `বিদ্যমান ছাড় (${displayExistingDiscountPct}%)`
                      : `Existing Discount (${displayExistingDiscountPct}%)`}
                  </span>
                  <span className="font-mono tabular-nums text-[#52525B]">
                    -{formatBdt(displayExistingDiscount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 font-semibold text-[#E05344]">
                  <span>
                    {lang === 'bn'
                      ? `অতিরিক্ত কুপন ছাড় (${appliedCoupon.canonicalCode} · ২%)`
                      : `Additional Coupon Discount (${appliedCoupon.canonicalCode} · 2%)`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(displayCouponDiscount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 font-semibold text-[#111111] pt-1 border-t border-gray-200/80">
                  <span>
                    {lang === 'bn'
                      ? `মোট ছাড় (${displayTotalDiscountPct}%)`
                      : `Total Discount (${displayTotalDiscountPct}%)`}
                  </span>
                  <span className="font-mono tabular-nums text-[#065F46]">
                    -{formatBdt(displayTotalDiscount)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between gap-2">
                <span className="text-[#6B7280]">
                  {lang === 'bn' ? 'পণ্যের মোট দাম (Subtotal)' : 'Subtotal'}
                </span>
                <span className="font-mono tabular-nums text-[#1A1A1A]">
                  {formatBdt(subtotalAmount)}
                </span>
              </div>
            )}
            {isFreeDelivery && (
              <p className="text-xs text-[#065F46] font-semibold bg-white border border-[#065F46]/30 rounded-[2px] px-2.5 py-1.5">
                {isSellerFreeDelivery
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
                onClick={onOpenAccount}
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
            <div className="flex justify-between gap-2">
              <span className="text-[#6B7280] min-w-0">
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
            <div className="pt-2 border-t border-[#E5E7EB] flex justify-between text-base font-bold text-[#1A1A1A]">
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

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-[2px] px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] py-3.5 text-sm font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors disabled:opacity-60"
          >
            {submitting
              ? t.submittingBtn
              : lang === 'bn'
                ? `অর্ডার নিশ্চিত করুন (${formatBdt(totalAmount)})`
                : `Place Your Order (${formatBdt(totalAmount)})`}
          </button>
        </aside>
      </div>
    </form>
  );
}
