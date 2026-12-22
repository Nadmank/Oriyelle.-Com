import React, {useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  BKASH_NAGAD_NUMBER,
  DELIVERY_AREAS,
  YARD_OPTIONS,
  type ClothingOrderSelection,
  type DeliveryAreaId,
  type StoreOrder,
} from '../types';
import {createClothingOrderInFirestore} from '../services/firestoreService';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {formatBdt} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';
import {PostOrderFeedbackCard} from './PostOrderFeedbackCard';

interface ClothingCheckoutPageProps {
  selection: ClothingOrderSelection;
  lang: Language;
  onBackToProduct: () => void;
  onBackToCatalog: () => void;
}

export function ClothingCheckoutPage({
  selection,
  lang,
  onBackToProduct,
  onBackToCatalog,
}: ClothingCheckoutPageProps) {
  const t = TRANSLATIONS[lang].orderModal;
  const {item} = selection;
  const isYardage = item.category === 'থান/গজ কাপড়';
  const isKids = item.category === 'বাচ্চাদের পোশাক';

  const [quantity, setQuantity] = useState<number>(selection.quantity ?? 1);
  const [deliveryAreaId, setDeliveryAreaId] =
    useState<DeliveryAreaId>('inside_gazipur');
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [fullAddress, setFullAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [trxId, setTrxId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);

  const selectedYards = selection.selectedYards ?? 2.5;
  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[1];
  const selectedSize = selection.selectedSize || item.sizes[0] || 'M';
  const selectedColor = selection.selectedColor || item.colors[0] || 'স্ট্যান্ডার্ড';

  const unitPrice = useMemo(() => {
    if (isYardage) {
      return Math.round(item.price * selectedYards);
    }
    return item.price;
  }, [isYardage, item.price, selectedYards]);

  const selectedArea =
    DELIVERY_AREAS.find((a) => a.id === deliveryAreaId) ?? DELIVERY_AREAS[0];
  const subtotalAmount = unitPrice * quantity;
  const deliveryCharge = selectedArea.charge;
  const totalAmount = subtotalAmount + deliveryCharge;
  const advanceAmount = isYardage ? Math.round(totalAmount * 0.25) : 0;
  const remainingAmount = totalAmount - advanceAmount;

  const variantSummary = isYardage
    ? selectedYardOption.labelBn
    : isKids
      ? `${item.ageRange || selectedSize} (${selectedSize}) · ${selectedColor}`
      : `${selectedSize} · ${selectedColor}`;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      setError('গ্রাহকের নাম, মোবাইল নম্বর এবং পূর্ণ ঠিকানা দিন।');
      return;
    }

    if (isYardage && trxId.trim().length < 4) {
      setError('থান/গজ কাপড়ের ২৫% অগ্রিম পেমেন্টের সঠিক TrxID দিন।');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createClothingOrderInFirestore({
        item,
        selectedSize: isYardage ? selectedYardOption.shortBn : selectedSize,
        selectedColor,
        selectedYards: isYardage ? selectedYards : undefined,
        selectedAgeRange: isKids ? item.ageRange || selectedSize : undefined,
        unitPriceOverride: unitPrice,
        quantity,
        deliveryAreaId,
        paymentMethod: isYardage ? 'advance_25_trx' : 'cod',
        trxId: isYardage ? trxId : undefined,
        customerName,
        phoneNumber,
        fullAddress,
        notes,
      });
      setConfirmedOrder(created);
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
      <div className="max-w-2xl mx-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-10 space-y-6">
        <div className="text-center space-y-2.5">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">
            {t.receiptTitle}
          </h1>
          <p className="text-sm text-[#52525B] max-w-md mx-auto">
            {confirmedOrder.paymentMethod === 'advance_25_trx'
              ? 'ধন্যবাদ! আপনার থান/গজ কাপড়ের অর্ডার ও ২৫% অগ্রিম পেমেন্টের TrxID সফলভাবে জমা হয়েছে।'
              : t.receiptSubtitleClothing}
          </p>
        </div>

        <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-5 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-[#52525B]">{t.orderNumberLabel}</span>
            <span className="font-mono font-semibold text-[#6D1D3A]">
              {confirmedOrder.orderNumber}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#52525B]">{confirmedOrder.itemName}</span>
            <span className="font-mono tabular-nums">
              {confirmedOrder.quantity} × {formatBdt(confirmedOrder.unitPrice)}
            </span>
          </div>
          {confirmedOrder.selectedYards ? (
            <div className="flex justify-between gap-4">
              <span className="text-[#52525B]">বাছাইকৃত গজ</span>
              <span>{confirmedOrder.selectedSize}</span>
            </div>
          ) : (
            <div className="flex justify-between gap-4">
              <span className="text-[#52525B]">মাপ ও রং</span>
              <span>
                {confirmedOrder.selectedSize} · {confirmedOrder.selectedColor}
              </span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-[#52525B]">গ্রাহক ও ঠিকানা</span>
            <span className="text-right">
              {confirmedOrder.customerName} ({confirmedOrder.phoneNumber})
              <br />
              <span className="text-xs text-[#52525B]">
                {confirmedOrder.fullAddress}
              </span>
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#52525B]">{t.deliveryAreaLabel}</span>
            <span>
              {confirmedOrder.deliveryArea} (
              <span className="font-mono tabular-nums">
                {formatBdt(confirmedOrder.deliveryCharge)}
              </span>
              )
            </span>
          </div>
          <div className="pt-3 border-t border-zinc-200 flex justify-between gap-4 font-semibold text-[#18181B]">
            <span>{t.totalAmountLabel}</span>
            <span className="font-mono tabular-nums">
              {formatBdt(confirmedOrder.totalAmount)}
            </span>
          </div>

          {confirmedOrder.paymentMethod === 'advance_25_trx' ? (
            <div className="pt-3 border-t border-zinc-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#52525B]">
                  {t.advanceDueLabel} (TrxID: {confirmedOrder.trxId})
                </span>
                <span className="font-mono font-semibold text-[#6D1D3A] tabular-nums">
                  {formatBdt(confirmedOrder.advanceAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">
                  {t.remainingOnDeliveryLabel}
                </span>
                <span className="font-mono tabular-nums">
                  {formatBdt(confirmedOrder.remainingAmount)}
                </span>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-zinc-200 flex justify-between text-xs">
              <span className="text-[#52525B]">{t.paymentSummaryLabel}</span>
              <span className="font-semibold text-emerald-700">
                {t.codBannerTitle}
              </span>
            </div>
          )}
        </div>

        <PostOrderFeedbackCard orderId={confirmedOrder.id} lang={lang} />

        <button
          type="button"
          onClick={onBackToCatalog}
          className="w-full py-3 text-sm font-semibold text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-xl transition-colors"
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
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'পণ্যে ফিরে যান' : 'Back to Product Page'}
        </button>

        <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
          {lang === 'bn' ? 'চেকআউট · অর্ডার নিশ্চিত করুন' : 'Checkout'}
        </h1>
      </div>

      {/* Amazon-style 2-Column Checkout Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Numbered Delivery & Payment Steps */}
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Delivery Address */}
          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-100">
              <MapPin className="w-4 h-4 text-[#6D1D3A] shrink-0" />
              <h2 className="text-base sm:text-lg font-semibold text-[#18181B]">
                ১. ডেলিভারি ঠিকানা
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  {t.customerNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t.customerNamePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  {t.phoneLabel}
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder={t.phonePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-medium text-[#18181B]">
                  {t.deliveryAreaLabel}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DELIVERY_AREAS.map((area) => {
                    const active = deliveryAreaId === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => setDeliveryAreaId(area.id)}
                        className={`text-left px-4 py-3 rounded-xl border transition-colors ${
                          active
                            ? 'bg-[#6D1D3A]/[0.05] border-[#6D1D3A] text-[#18181B]'
                            : 'bg-[#FAFAFA] border-zinc-200 text-[#52525B] hover:border-zinc-300'
                        }`}
                      >
                        <p className="text-xs sm:text-sm font-semibold text-[#18181B]">
                          {lang === 'bn' ? area.shortBn : area.shortEn}
                        </p>
                        <p className="text-xs font-mono text-[#6D1D3A] mt-0.5 tabular-nums">
                          ডেলিভারি চার্জ {formatBdt(area.charge)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  {t.addressLabel}
                </label>
                <input
                  type="text"
                  required
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder={t.addressPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  {t.clothingNotesLabel}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t.clothingNotesPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Step 2: Payment Method */}
          <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-zinc-100">
              <ShieldCheck className="w-4 h-4 text-[#6D1D3A] shrink-0" />
              <h2 className="text-base sm:text-lg font-semibold text-[#18181B]">
                ২. পেমেন্ট পদ্ধতি
              </h2>
            </div>

            {isYardage ? (
              <div className="space-y-4">
                <div className="bg-[#6D1D3A]/[0.04] border border-[#6D1D3A]/20 rounded-xl p-4 space-y-2">
                  <h3 className="text-sm font-semibold text-[#6D1D3A]">
                    {t.advanceHeading}
                  </h3>
                  <p className="text-xs text-[#52525B]">
                    থান/গজ কাপড় কাটার আগে মোট বিলের ২৫% অগ্রিম{' '}
                    <span className="font-mono font-semibold text-[#18181B]">
                      {BKASH_NAGAD_NUMBER}
                    </span>{' '}
                    নম্বরে Send Money করে নিচে TrxID দিন।
                  </p>
                  <div className="grid grid-cols-2 gap-3 text-xs bg-white border border-zinc-200 rounded-lg p-3">
                    <div>
                      <p className="text-[#52525B]">{t.advanceDueLabel}</p>
                      <p className="font-mono text-sm font-semibold text-[#6D1D3A] tabular-nums">
                        {formatBdt(advanceAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#52525B]">
                        {t.remainingOnDeliveryLabel}
                      </p>
                      <p className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                        {formatBdt(remainingAmount)}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    {t.trxIdLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder={t.trxIdPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm font-mono uppercase bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
                <h3 className="text-sm font-semibold text-emerald-900">
                  {t.codBannerTitle}
                </h3>
                <p className="text-xs text-emerald-800">{t.codBannerBody}</p>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Sticky Order Summary & Place Your Order */}
        <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-base sm:text-lg font-semibold text-[#18181B] pb-3 border-b border-zinc-100">
            {lang === 'bn' ? 'অর্ডার সামারি' : 'Order Summary'}
          </h2>

          {/* Selected Item Card */}
          <div className="flex items-start gap-3.5">
            <div className="w-20 h-16 rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
              <CatalogImage
                src={item.imageUrl}
                alt={item.name}
                category="clothing"
                fallbackTitle={item.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-[#18181B] leading-snug">
                {item.name}
              </p>
              <p className="text-xs text-[#52525B]">সেলার: {item.sellerName}</p>
              <p className="text-xs font-medium text-[#6D1D3A]">
                {variantSummary}
              </p>
            </div>
          </div>

          {/* Quantity Adjuster */}
          <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
            <span className="text-xs font-medium text-[#52525B]">পরিমাণ</span>
            <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="px-2.5 py-1.5 text-[#52525B] hover:text-[#18181B]"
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
                className="px-2.5 py-1.5 text-[#52525B] hover:text-[#18181B]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Totals Breakdown */}
          <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#52525B]">{t.subtotalLabel}</span>
              <span className="font-mono tabular-nums">
                {formatBdt(subtotalAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">
                {t.deliveryChargeLabel} (
                {lang === 'bn' ? selectedArea.shortBn : selectedArea.shortEn})
              </span>
              <span className="font-mono tabular-nums">
                {formatBdt(deliveryCharge)}
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-semibold text-[#18181B]">
              <span>{t.totalAmountLabel}</span>
              <span className="font-mono tabular-nums">
                {formatBdt(totalAmount)}
              </span>
            </div>
            {isYardage && (
              <div className="pt-2 border-t border-zinc-200 space-y-1 text-xs">
                <div className="flex justify-between text-[#6D1D3A] font-medium">
                  <span>এখন ২৫% অগ্রিম</span>
                  <span className="font-mono tabular-nums">
                    {formatBdt(advanceAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-[#52525B]">
                  <span>ডেলিভারিতে বাকি ৭৫%</span>
                  <span className="font-mono tabular-nums">
                    {formatBdt(remainingAmount)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 text-sm sm:text-base font-semibold text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-xl transition-colors disabled:opacity-60"
          >
            {submitting
              ? t.submittingBtn
              : lang === 'bn'
                ? 'Place Your Order · অর্ডার নিশ্চিত করুন'
                : 'Place Your Order'}
          </button>
        </aside>
      </div>
    </form>
  );
}
