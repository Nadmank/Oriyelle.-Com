import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Minus, Plus} from 'lucide-react';
import {
  YARD_OPTIONS,
  type ClothingItem,
  type StoreOrder,
} from '../types';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  formatLocationLabel,
  resolveGazipurLocation,
  type ResolvedLocationSelection,
} from '../config/gazipurLocations';
import {useCart} from '../context/CartContext';
import {createClothingOrderInFirestore} from '../services/firestoreService';
import {
  calculateCartRouteDelivery,
  toBengaliDigits,
} from '../utils/deliveryCalculator';
import {formatBdt} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';

interface SellerCreateOrderPanelProps {
  clothing: ClothingItem[];
}

export function SellerCreateOrderPanel({clothing}: SellerCreateOrderPanelProps) {
  const {sellerLocations} = useCart();
  const [selectedClothingId, setSelectedClothingId] = useState<string>(
    () => clothing[0]?.id ?? '',
  );
  const [selectedYards, setSelectedYards] = useState<number>(2.5);
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [selectedColor, setSelectedColor] = useState<string>('স্ট্যান্ডার্ড');
  const [quantity, setQuantity] = useState<number>(1);
  const [locationSelection, setLocationSelection] =
    useState<ResolvedLocationSelection>({
      districtId: DEFAULT_DISTRICT_ID,
      thanaId: DEFAULT_THANA_ID,
      unionId: DEFAULT_UNION_ID,
    });

  // Customer fields
  const [customerName, setCustomerName] = useState<string>('');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [fullAddress, setFullAddress] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<StoreOrder | null>(null);

  const activeClothing = useMemo(
    () =>
      clothing.find((item) => item.id === selectedClothingId) ??
      clothing[0] ??
      null,
    [clothing, selectedClothingId],
  );

  const isYardage = activeClothing?.category === 'থান/গজ কাপড়';
  const isKids = activeClothing?.category === 'বাচ্চাদের পোশাক';

  useEffect(() => {
    if (
      clothing.length > 0 &&
      !clothing.some((item) => item.id === selectedClothingId)
    ) {
      setSelectedClothingId(clothing[0].id);
    }
  }, [clothing, selectedClothingId]);

  useEffect(() => {
    if (activeClothing) {
      setSelectedYards(2.5);
      setSelectedSize(activeClothing.sizes[0] || 'M');
      setSelectedColor(activeClothing.colors[0] || 'স্ট্যান্ডার্ড');
    }
  }, [activeClothing]);

  const unitPrice = useMemo(() => {
    if (!activeClothing) return 0;
    if (activeClothing.category === 'থান/গজ কাপড়') {
      return Math.round(activeClothing.price * selectedYards);
    }
    return activeClothing.price;
  }, [activeClothing, selectedYards]);

  const resolvedLocation = resolveGazipurLocation(locationSelection);
  const routeSummary = calculateCartRouteDelivery({
    sellerNames: activeClothing?.sellerName ? [activeClothing.sellerName] : [],
    sellerLocations,
    customerLocation: locationSelection,
  });
  const deliveryAreaId = routeSummary.deliveryAreaId;
  const subtotalAmount = unitPrice * quantity;
  const deliveryCharge = routeSummary.charge;
  const locationLabelBn = routeSummary.isSameArea
    ? `একই এলাকা (${formatLocationLabel(locationSelection, 'bn')})`
    : `${routeSummary.customerAreaBn} (প্রায় ${toBengaliDigits(routeSummary.roadKm.toFixed(1))} কিমি)`;
  const totalAmount = subtotalAmount + deliveryCharge;

  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[2];

  const resetForm = () => {
    setQuantity(1);
    setLocationSelection({
      districtId: DEFAULT_DISTRICT_ID,
      thanaId: DEFAULT_THANA_ID,
      unionId: DEFAULT_UNION_ID,
    });
    setCustomerName('');
    setPhoneNumber('');
    setFullAddress('');
    setNotes('');
    setError(null);
    setCreatedOrder(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!activeClothing) {
      setError('অর্ডার করার মতো কোনো পোশাক বা কাপড় নেই।');
      return;
    }

    if (!customerName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      setError('ক্রেতার নাম, মোবাইল নম্বর এবং পূর্ণ ঠিকানা লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      const order = await createClothingOrderInFirestore({
        item: activeClothing,
        selectedSize: isYardage ? selectedYardOption.shortBn : selectedSize,
        selectedColor,
        selectedYards: isYardage ? selectedYards : undefined,
        selectedAgeRange: isKids
          ? activeClothing.ageRange || selectedSize
          : undefined,
        unitPriceOverride: unitPrice,
        quantity,
        deliveryAreaId,
        deliveryAreaLabelOverride: locationLabelBn,
        deliveryChargeOverride: deliveryCharge,
        customerName,
        phoneNumber,
        fullAddress: `${fullAddress.trim()}, ${locationLabelBn}`,
        notes,
      });
      setCreatedOrder(order);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'অর্ডার তৈরি করা যায়নি।',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
          <h2 className="font-display text-2xl font-semibold text-[#18181B]">
            অর্ডার তৈরি ও সংরক্ষিত হয়েছে
          </h2>
          <p className="text-sm text-[#52525B]">
            অর্ডারটি ফায়ারস্টোরে সংরক্ষিত হয়েছে এবং অর্ডার লিস্টে দেখা যাচ্ছে।
          </p>
        </div>

        <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-5 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-[#52525B]">অর্ডার আইডি</span>
            <span className="font-mono font-semibold text-[#065F46]">
              {createdOrder.orderNumber}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#52525B]">ক্রেতা</span>
            <span className="font-medium text-[#18181B]">
              {createdOrder.customerName} ({createdOrder.phoneNumber})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#52525B]">পণ্য</span>
            <span className="text-[#18181B]">
              {createdOrder.itemName} (×{createdOrder.quantity})
            </span>
          </div>
          {createdOrder.selectedSize && (
            <div className="flex justify-between">
              <span className="text-[#52525B]">
                {createdOrder.selectedYards ? 'বাছাইকৃত গজ' : 'মাপ ও রং'}
              </span>
              <span>
                {createdOrder.selectedSize} · {createdOrder.selectedColor}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#52525B]">ডেলিভারি এলাকা</span>
            <span>
              {createdOrder.deliveryArea} (
              <span className="font-mono tabular-nums">
                {formatBdt(createdOrder.deliveryCharge)}
              </span>
              )
            </span>
          </div>
          <div className="pt-2.5 border-t border-zinc-200 flex justify-between font-semibold text-[#18181B]">
            <span>মোট বিল</span>
            <span className="font-mono tabular-nums">
              {formatBdt(createdOrder.totalAmount)}
            </span>
          </div>

          <div className="pt-2 border-t border-zinc-200 flex justify-between text-xs">
            <span className="text-[#52525B]">পেমেন্ট পদ্ধতি</span>
            <span className="font-semibold text-emerald-700">
              ১০০% ক্যাশ অন ডেলিভারি (COD)
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={resetForm}
          className="w-full py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
        >
          নতুন অর্ডার তৈরি করুন
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto bg-white border border-zinc-200 rounded-2xl p-4 sm:p-8 space-y-5 sm:space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
          ম্যানুয়াল অর্ডার তৈরি করুন
        </h2>
        <p className="text-sm text-[#52525B]">
          ফোন, WhatsApp বা মেসেঞ্জারে পাওয়া অর্ডার সরাসরি যোগ করুন—সব পণ্যে
          ১০০% ক্যাশ অন ডেলিভারি (COD) প্রযোজ্য।
        </p>
      </div>

      {!activeClothing ? (
        <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-6 text-center text-sm text-[#52525B]">
          এখনো কোনো পোশাক বা কাপড় যোগ করা হয়নি। আগে পণ্য আপলোড ও ক্যাটালগ থেকে
          পণ্য যোগ করুন।
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Product Selector */}
          <div>
            <label className="block text-xs font-medium text-[#18181B] mb-1.5">
              পোশাক / কাপড় নির্বাচন করুন
            </label>
            <select
              value={activeClothing.id}
              onChange={(e) => setSelectedClothingId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
            >
              {clothing.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.category} ·{' '}
                  {item.category === 'থান/গজ কাপড়'
                    ? `${formatBdt(item.price)}/গজ`
                    : formatBdt(item.price)}
                  )
                </option>
              ))}
            </select>
          </div>

          {/* Item Preview */}
          <div className="flex items-center gap-4 p-3.5 bg-[#FAFAFA] border border-zinc-200 rounded-xl">
            <div className="w-18 h-14 rounded-lg overflow-hidden bg-zinc-100 shrink-0">
              <CatalogImage
                src={activeClothing.imageUrl}
                alt={activeClothing.name}
                category="clothing"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#18181B] truncate">
                {activeClothing.name}
              </p>
              <p className="text-xs text-[#52525B] truncate">
                শপ: {activeClothing.sellerName}
              </p>
            </div>
            <p className="font-mono text-sm font-semibold text-[#18181B] tabular-nums shrink-0">
              {formatBdt(unitPrice)}
            </p>
          </div>

          {/* Variant, Quantity & Delivery Area */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isYardage ? (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  গজ নির্বাচন করুন
                </label>
                <select
                  value={selectedYards}
                  onChange={(e) => setSelectedYards(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                >
                  {YARD_OPTIONS.map((opt) => (
                    <option key={opt.yards} value={opt.yards}>
                      {opt.labelBn} —{' '}
                      {formatBdt(Math.round(activeClothing.price * opt.yards))}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    মাপ / বয়স
                  </label>
                  <select
                    value={selectedSize}
                    onChange={(e) => setSelectedSize(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  >
                    {activeClothing.sizes.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    রং
                  </label>
                  <select
                    value={selectedColor}
                    onChange={(e) => setSelectedColor(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                  >
                    {activeClothing.colors.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                পরিমাণ
              </label>
              <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="px-3 py-2 text-[#52525B] hover:text-[#18181B]"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 font-mono text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                  aria-label="Increase quantity"
                  className="px-3 py-2 text-[#52525B] hover:text-[#18181B]"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <p className="text-xs font-medium text-[#18181B]">
                ডেলিভারি এলাকা (শুধুমাত্র গাজীপুর)
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <div className="min-w-0">
                  <label className="block text-[10px] sm:text-[11px] text-[#52525B] mb-1 truncate">
                    জেলা
                  </label>
                  <select
                    value={resolvedLocation.district.id}
                    onChange={(e) => {
                      const nextDistrict =
                        DELIVERY_DISTRICTS.find(
                          (d) => d.id === e.target.value,
                        ) ?? DELIVERY_DISTRICTS[0];
                      const firstThana = nextDistrict.thanas[0];
                      setLocationSelection({
                        districtId: nextDistrict.id,
                        thanaId: firstThana.id,
                        unionId: firstThana.unions[0].id,
                      });
                    }}
                    className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {DELIVERY_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nameBn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-[10px] sm:text-[11px] text-[#52525B] mb-1 truncate">
                    থানা
                  </label>
                  <select
                    value={resolvedLocation.thana.id}
                    onChange={(e) => {
                      const nextThana =
                        resolvedLocation.district.thanas.find(
                          (t) => t.id === e.target.value,
                        ) ?? resolvedLocation.district.thanas[0];
                      setLocationSelection({
                        districtId: resolvedLocation.district.id,
                        thanaId: nextThana.id,
                        unionId: nextThana.unions[0].id,
                      });
                    }}
                    className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {resolvedLocation.district.thanas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameBn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="min-w-0">
                  <label className="block text-[10px] sm:text-[11px] text-[#52525B] mb-1 truncate">
                    ইউনিয়ন / এলাকা
                  </label>
                  <select
                    value={resolvedLocation.union.id}
                    onChange={(e) =>
                      setLocationSelection({
                        districtId: resolvedLocation.district.id,
                        thanaId: resolvedLocation.thana.id,
                        unionId: e.target.value,
                      })
                    }
                    className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {resolvedLocation.thana.unions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nameBn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-[11px] font-medium text-[#065F46]">
                {routeSummary.isSameArea
                  ? `একই এলাকা · বেস ডেলিভারি চার্জ ${formatBdt(deliveryCharge)}`
                  : `দূরত্ব: প্রায় ${toBengaliDigits(routeSummary.roadKm.toFixed(1))} কিমি · ডেলিভারি চার্জ ${formatBdt(deliveryCharge)}`}
              </p>
            </div>
          </div>

          {/* Customer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ক্রেতার নাম
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="গ্রাহকের পূর্ণ নাম"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ক্রেতার মোবাইল নম্বর
              </label>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                পূর্ণ ডেলিভারি ঠিকানা
              </label>
              <input
                type="text"
                required
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="বাসা, রোড, এলাকা / থানা"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ডেলিভারি নোট / বিশেষ নির্দেশনা (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ফোন বা মেসেঞ্জার অর্ডারের রেফারেন্স"
                className="w-full min-h-[44px] px-3 py-2 text-base sm:text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
              />
            </div>
          </div>

          {/* Live Total Summary */}
          <div className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-[#52525B]">পণ্যের দাম</span>
              <span className="font-mono tabular-nums">
                {formatBdt(subtotalAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#52525B]">
                ডেলিভারি চার্জ ({locationLabelBn})
              </span>
              <span className="font-mono tabular-nums">
                {formatBdt(deliveryCharge)}
              </span>
            </div>
            <div className="pt-2 border-t border-zinc-200 flex justify-between font-semibold text-[#18181B]">
              <span>মোট বিল</span>
              <span className="font-mono tabular-nums">
                {formatBdt(totalAmount)}
              </span>
            </div>
          </div>

          {/* 100% COD Payment Confirmation */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
            <h3 className="text-sm font-semibold text-emerald-900">
              সম্পূর্ণ ক্যাশ অন ডেলিভারি (১০০% COD)
            </h3>
            <p className="text-xs text-emerald-800">
              কোনো অগ্রিম পেমেন্টের প্রয়োজন নেই—পণ্য হাতে পেয়ে সম্পূর্ণ টাকা
              ({formatBdt(totalAmount)}) পরিশোধ করা হবে।
            </p>
          </div>

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60"
          >
            {submitting ? 'অর্ডার জমা হচ্ছে...' : 'অর্ডার তৈরি করুন'}
          </button>
        </form>
      )}
    </div>
  );
}
