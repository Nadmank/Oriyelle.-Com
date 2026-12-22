import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Minus, Plus} from 'lucide-react';
import {
  BKASH_NAGAD_NUMBER,
  DELIVERY_AREAS,
  YARD_OPTIONS,
  type ClothingItem,
  type DeliveryAreaId,
  type StoreOrder,
} from '../types';
import {createClothingOrderInFirestore} from '../services/firestoreService';
import {formatBdt} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';

interface SellerCreateOrderPanelProps {
  clothing: ClothingItem[];
}

export function SellerCreateOrderPanel({clothing}: SellerCreateOrderPanelProps) {
  const [selectedClothingId, setSelectedClothingId] = useState<string>(
    () => clothing[0]?.id ?? '',
  );
  const [selectedYards, setSelectedYards] = useState<number>(2.5);
  const [selectedSize, setSelectedSize] = useState<string>('M');
  const [selectedColor, setSelectedColor] = useState<string>('স্ট্যান্ডার্ড');
  const [quantity, setQuantity] = useState<number>(1);
  const [deliveryAreaId, setDeliveryAreaId] =
    useState<DeliveryAreaId>('inside_gazipur');
  const [trxId, setTrxId] = useState<string>('');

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

  const selectedArea =
    DELIVERY_AREAS.find((a) => a.id === deliveryAreaId) ?? DELIVERY_AREAS[0];
  const subtotalAmount = unitPrice * quantity;
  const deliveryCharge = selectedArea.charge;
  const totalAmount = subtotalAmount + deliveryCharge;
  const advanceAmount = isYardage ? Math.round(totalAmount * 0.25) : 0;
  const remainingAmount = totalAmount - advanceAmount;

  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[1];

  const resetForm = () => {
    setQuantity(1);
    setDeliveryAreaId('inside_gazipur');
    setTrxId('');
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

    if (isYardage && trxId.trim().length < 4) {
      setError('থান/গজ কাপড়ের ২৫% অগ্রিম পেমেন্টের সঠিক TrxID লিখুন।');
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
        paymentMethod: isYardage ? 'advance_25_trx' : 'cod',
        trxId: isYardage ? trxId : undefined,
        customerName,
        phoneNumber,
        fullAddress,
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
            <span className="font-mono font-semibold text-[#6D1D3A]">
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

          {createdOrder.paymentMethod === 'advance_25_trx' ? (
            <div className="pt-2 border-t border-zinc-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[#52525B]">
                  ২৫% অগ্রিম (TrxID: {createdOrder.trxId})
                </span>
                <span className="font-mono font-semibold text-[#6D1D3A] tabular-nums">
                  {formatBdt(createdOrder.advanceAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">ডেলিভারির সময় বাকি ৭৫%</span>
                <span className="font-mono tabular-nums">
                  {formatBdt(createdOrder.remainingAmount)}
                </span>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-zinc-200 flex justify-between text-xs">
              <span className="text-[#52525B]">পেমেন্ট পদ্ধতি</span>
              <span className="font-semibold text-emerald-700">
                ১০০% ক্যাশ অন ডেলিভারি (COD)
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={resetForm}
          className="w-full py-2.5 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors"
        >
          নতুন অর্ডার তৈরি করুন
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#18181B]">
          ম্যানুয়াল অর্ডার তৈরি করুন
        </h2>
        <p className="text-sm text-[#52525B]">
          ফোন, WhatsApp বা মেসেঞ্জারে পাওয়া অর্ডার সরাসরি যোগ করুন—থান/গজ
          কাপড়ের জন্য ২৫% অগ্রিম + TrxID এবং রেডিমেড পোশাকে COD প্রযোজ্য।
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
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                  className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                    className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ডেলিভারি এলাকা
              </label>
              <select
                value={deliveryAreaId}
                onChange={(e) =>
                  setDeliveryAreaId(e.target.value as DeliveryAreaId)
                }
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
              >
                {DELIVERY_AREAS.map((area) => (
                  <option key={area.id} value={area.id}>
                    {area.labelBn}
                  </option>
                ))}
              </select>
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
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                ক্রেতার মোবাইল নম্বর
              </label>
              <input
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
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
                ডেলিভারি চার্জ ({selectedArea.shortBn})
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

          {/* Payment Enforcement */}
          {isYardage ? (
            <div className="bg-[#6D1D3A]/[0.04] border border-[#6D1D3A]/20 rounded-xl p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#6D1D3A]">
                  ২৫% অগ্রিম পেমেন্ট প্রয়োজন (বিকাশ / নগদ:{' '}
                  <span className="font-mono">{BKASH_NAGAD_NUMBER}</span>)
                </h3>
                <p className="text-xs text-[#52525B] mt-0.5">
                  থান/গজ কাপড়ের অর্ডারে ২৫% অগ্রিম পেমেন্টের TrxID লিখুন।
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-white border border-zinc-200 rounded-lg p-3 text-xs">
                <div>
                  <p className="text-[#52525B]">২৫% অগ্রিম</p>
                  <p className="font-mono text-sm font-semibold text-[#6D1D3A] tabular-nums">
                    {formatBdt(advanceAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[#52525B]">ডেলিভারিতে বাকি ৭৫%</p>
                  <p className="font-mono text-sm font-semibold text-[#18181B] tabular-nums">
                    {formatBdt(remainingAmount)}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  গ্রাহকের বিকাশ / নগদ TrxID
                </label>
                <input
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="যেমন: BKH84A92XY"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-1">
              <h3 className="text-sm font-semibold text-emerald-900">
                ১০০% ক্যাশ অন ডেলিভারি (COD)
              </h3>
              <p className="text-xs text-emerald-800">
                রেডিমেড ও সাধারণ পোশাকের অর্ডারে কোনো অগ্রিম বা TrxID লাগবে না।
                ডেলিভারির সময় {formatBdt(totalAmount)} সংগ্রহ করা হবে।
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors disabled:opacity-60"
          >
            {submitting ? 'অর্ডার জমা হচ্ছে...' : 'অর্ডার তৈরি করুন'}
          </button>
        </form>
      )}
    </div>
  );
}
