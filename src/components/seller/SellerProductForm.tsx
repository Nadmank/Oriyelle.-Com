import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calculator,
  Camera,
  Check,
  Loader2,
  Truck,
  X,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {CLOTHING_CATEGORIES, type ClothingItem} from '../../types';
import {localizeCategory} from '../../i18n/catalogText';
import {uploadProductImageToCloudinary} from '../../utils/cloudinaryUpload';
import {translateProductText} from '../../services/sellerPortalService';
import {
  createSellerProductApi,
  updateSellerProductApi,
} from '../../services/sellerApi';
import {formatBdt} from '../../utils/imageUtils';
import {SizePicker, getDefaultSizesForCategory} from './SizePicker';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB before compression

interface PhotoSlotState {
  url: string | null;
  uploading: boolean;
  error: string | null;
}

interface SellerProductFormProps {
  lang: Language;
  commissionRate: number;
  categories: string[];
  editingProduct?: ClothingItem | null;
  onCancel: () => void;
  onSaved: (product: ClothingItem, isNew: boolean) => void;
}

export function SellerProductForm({
  lang,
  commissionRate,
  categories,
  editingProduct,
  onCancel,
  onSaved,
}: SellerProductFormProps) {
  const isBn = lang === 'bn';
  const isEdit = Boolean(editingProduct);

  const availableCategories = useMemo(() => {
    const merged = Array.from(
      new Set([
        ...CLOTHING_CATEGORIES,
        ...categories,
        ...(editingProduct?.category ? [editingProduct.category] : []),
      ]),
    );
    return merged;
  }, [categories, editingProduct?.category]);

  const initialPhotos = useMemo(() => {
    const existing = editingProduct?.images?.length
      ? editingProduct.images
      : editingProduct?.imageUrl
        ? [editingProduct.imageUrl]
        : [];
    return [0, 1, 2].map((idx) => ({
      url: existing[idx] ?? null,
      uploading: false,
      error: null,
    }));
  }, [editingProduct]);

  const [slots, setSlots] = useState<PhotoSlotState[]>(initialPhotos);
  const [name, setName] = useState(editingProduct?.name ?? '');
  const [categorySelection, setCategorySelection] = useState<string>(
    editingProduct?.category ?? 'ছেলেদের পোশাক',
  );
  const [customCategory, setCustomCategory] = useState('');
  const [price, setPrice] = useState(
    editingProduct ? String(editingProduct.price) : '',
  );
  const [originalPrice, setOriginalPrice] = useState(
    editingProduct?.originalPrice ? String(editingProduct.originalPrice) : '',
  );
  const [description, setDescription] = useState(
    editingProduct?.description ?? '',
  );
  const [sizes, setSizes] = useState<string[]>(
    editingProduct?.sizes?.length
      ? editingProduct.sizes
      : getDefaultSizesForCategory(editingProduct?.category ?? 'ছেলেদের পোশাক'),
  );
  const [inStock, setInStock] = useState(
    editingProduct ? editingProduct.availability === 'Available' : true,
  );
  const [sellerSponsoredFreeDelivery, setSellerSponsoredFreeDelivery] = useState(
    Boolean(editingProduct?.sellerSponsoredFreeDelivery),
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const inputRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  useEffect(() => {
    setSlots(initialPhotos);
    setName(editingProduct?.name ?? '');
    setCategorySelection(editingProduct?.category ?? 'ছেলেদের পোশাক');
    setPrice(editingProduct ? String(editingProduct.price) : '');
    setOriginalPrice(
      editingProduct?.originalPrice ? String(editingProduct.originalPrice) : '',
    );
    setDescription(editingProduct?.description ?? '');
    setSizes(
      editingProduct?.sizes?.length
        ? editingProduct.sizes
        : getDefaultSizesForCategory(
            editingProduct?.category ?? 'ছেলেদের পোশাক',
          ),
    );
    setInStock(
      editingProduct ? editingProduct.availability === 'Available' : true,
    );
    setSellerSponsoredFreeDelivery(
      Boolean(editingProduct?.sellerSponsoredFreeDelivery),
    );
    setFormError(null);
  }, [editingProduct, initialPhotos]);

  const effectiveCategory =
    categorySelection === '__custom__'
      ? customCategory.trim()
      : categorySelection;

  const slotLabels = [
    {
      title: isBn ? 'মূল ছবি' : 'Main Product Photo',
      sub: isBn ? 'প্রাইমারি থাম্বনেইল' : 'Primary thumbnail',
    },
    {
      title: isBn ? 'কাপড়ের ক্লোজ-আপ' : 'Fabric Close-up',
      sub: isBn ? 'টেক্সচার ও সেলাই' : 'Texture & stitching',
    },
    {
      title: isBn ? 'সম্পূর্ণ ভিউ' : 'Full Product / Draped',
      sub: isBn ? 'সম্পূর্ণ লুক' : 'Draped view',
    },
  ];

  const handlePhotoPicked = async (
    slotIdx: number,
    file: File | undefined,
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                error: isBn
                  ? 'শুধু ছবির ফাইল বেছে নিন।'
                  : 'Select an image file only.',
              }
            : s,
        ),
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                error: isBn
                  ? 'ছবিটি ১০ MB-এর ছোট হতে হবে।'
                  : 'Image must be under 10 MB.',
              }
            : s,
        ),
      );
      return;
    }

    setSlots((prev) =>
      prev.map((s, i) =>
        i === slotIdx ? {...s, uploading: true, error: null} : s,
      ),
    );

    try {
      const uploadedUrl = await uploadProductImageToCloudinary(file);
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx ? {url: uploadedUrl, uploading: false, error: null} : s,
        ),
      );
    } catch (err) {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                uploading: false,
                error:
                  err instanceof Error
                    ? err.message
                    : isBn
                      ? 'আপলোড ব্যর্থ হয়েছে।'
                      : 'Upload failed.',
              }
            : s,
        ),
      );
    }
  };

  const handleRemovePhoto = (slotIdx: number) => {
    setSlots((prev) =>
      prev.map((s, i) =>
        i === slotIdx ? {url: null, uploading: false, error: null} : s,
      ),
    );
  };

  const numericPrice = Math.max(0, Math.round(Number(price) || 0));
  const commissionPercent = Math.round(commissionRate * 100);
  const calculatedCommission = Math.round(numericPrice * commissionRate);
  const netPayout = Math.max(0, numericPrice - calculatedCommission);

  const anyUploading = slots.some((s) => s.uploading);
  const activeImages = slots
    .map((s) => s.url)
    .filter((u): u is string => Boolean(u));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (anyUploading) {
      setFormError(
        isBn
          ? 'ছবি আপলোড শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'
          : 'Please wait until image uploads finish.',
      );
      return;
    }
    if (activeImages.length === 0) {
      setFormError(
        isBn
          ? 'কমপক্ষে ১টি পণ্যের ছবি আপলোড করুন।'
          : 'Please upload at least 1 product photo.',
      );
      return;
    }
    if (!name.trim()) {
      setFormError(
        isBn ? 'পণ্যের নাম লিখুন।' : 'Please enter the item name.',
      );
      return;
    }
    if (!effectiveCategory) {
      setFormError(
        isBn ? 'একটি ক্যাটাগরি নির্বাচন করুন।' : 'Please select a category.',
      );
      return;
    }
    if (numericPrice <= 0) {
      setFormError(
        isBn ? 'সঠিক বিক্রয়মূল্য (৳) লিখুন।' : 'Please enter a valid price.',
      );
      return;
    }

    setSaving(true);
    try {
      const translated = await translateProductText({
        name: name.trim(),
        description: description.trim(),
        category: effectiveCategory,
      });

      const payload = {
        name: name.trim(),
        price: numericPrice,
        originalPrice: originalPrice.trim()
          ? Math.round(Number(originalPrice))
          : undefined,
        category: effectiveCategory,
        description: description.trim(),
        images: activeImages,
        sizes: sizes.length > 0 ? sizes : ['M', 'L', 'XL'],
        inStock,
        sellerSponsoredFreeDelivery,
        nameBn: translated.nameBn,
        nameEn: translated.nameEn,
        descriptionBn: translated.descriptionBn,
        descriptionEn: translated.descriptionEn,
      };

      const saved =
        isEdit && editingProduct
          ? await updateSellerProductApi(editingProduct.id, payload)
          : await createSellerProductApi(payload);
      onSaved(saved, !isEdit);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'পণ্য সেভ করা যায়নি।'
            : 'Could not save product.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="pb-28 space-y-5">
      {/* Top Bar */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-[#1C1E21] hover:bg-gray-50 shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-lg font-bold text-[#1C1E21] leading-tight">
            {isEdit
              ? isBn
                ? 'পণ্য সম্পাদনা করুন'
                : 'Edit Item'
              : isBn
                ? 'নতুন পণ্য যোগ করুন'
                : 'Add New Item'}
          </h1>
          <p className="text-xs text-gray-500">
            {isBn
              ? 'WhatsApp Business Catalog-এর মতো সহজ এক স্ক্রিন আপলোড'
              : 'Simple single-screen WhatsApp Catalog upload'}
          </p>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3"
        >
          {formError}
        </div>
      )}

      {/* A. 3-Slot Multi-Photo Uploader */}
      <section className="bg-white border border-gray-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#1C1E21]">
            {isBn ? 'পণ্যের ছবি (সর্বোচ্চ ৩টি)' : 'Product Photos (Up to 3)'}
          </h2>
          <span className="text-[11px] font-mono font-semibold text-[#059669]">
            {activeImages.length}/3
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {slots.map((slot, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="relative aspect-square rounded-xl border-2 border-dashed border-gray-300 bg-[#F6F7F8] overflow-hidden flex items-center justify-center">
                {slot.url ? (
                  <>
                    <img
                      src={slot.url}
                      alt={slotLabels[idx].title}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      aria-label={`Remove photo ${idx + 1}`}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#059669] text-white text-[9px] font-bold">
                        {isBn ? 'মূল' : 'Main'}
                      </span>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={slot.uploading}
                    onClick={() => inputRefs[idx].current?.click()}
                    className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center hover:bg-gray-100 transition-colors"
                  >
                    {slot.uploading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-[#059669]" />
                    ) : (
                      <Camera className="w-5 h-5 text-gray-500" />
                    )}
                    <span className="text-[10px] font-semibold text-gray-700 leading-tight">
                      {slot.uploading
                        ? isBn
                          ? 'আপলোড...'
                          : 'Uploading'
                        : isBn
                          ? 'ছবি তুলুন'
                          : 'Add Photo'}
                    </span>
                  </button>
                )}

                <input
                  ref={inputRefs[idx]}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handlePhotoPicked(idx, file);
                  }}
                />
              </div>
              <div className="text-center">
                <p className="text-[10px] font-semibold text-[#1C1E21] leading-tight">
                  {idx + 1}. {slotLabels[idx].title}
                </p>
                <p className="text-[9px] text-gray-500 leading-tight">
                  {slotLabels[idx].sub}
                </p>
                {slot.error && (
                  <p className="text-[10px] text-red-600 mt-0.5">{slot.error}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* B. Item Name & Category */}
      <section className="bg-white border border-gray-200 rounded-2xl p-4 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="seller-item-name"
            className="block text-xs font-bold text-[#1C1E21]"
          >
            {isBn ? 'পণ্যের নাম *' : 'Item Name *'}
          </label>
          <input
            id="seller-item-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isBn ? 'যেমন: প্রিমিয়াম ফ্লিস হুডি' : 'e.g. Premium Fleece Hoodie'
            }
            className="w-full min-h-[46px] px-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="seller-item-category"
            className="block text-xs font-bold text-[#1C1E21]"
          >
            {isBn ? 'ক্যাটাগরি *' : 'Category *'}
          </label>
          <select
            id="seller-item-category"
            value={categorySelection}
            onChange={(e) => {
              const next = e.target.value;
              setCategorySelection(next);
              if (!isEdit && next !== '__custom__') {
                setSizes(getDefaultSizesForCategory(next));
              }
            }}
            className="w-full min-h-[46px] px-3 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
          >
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {isBn ? cat : localizeCategory(cat, 'en')}
              </option>
            ))}
            <option value="__custom__">
              {isBn ? '+ নতুন ক্যাটাগরি লিখুন' : '+ Create New Category'}
            </option>
          </select>

          {categorySelection === '__custom__' && (
            <input
              type="text"
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder={
                isBn ? 'নতুন ক্যাটাগরির নাম লিখুন' : 'Enter custom category name'
              }
              className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#059669] rounded-xl focus:outline-none mt-2"
            />
          )}
        </div>
      </section>

      {/* D. Product Price & Real-Time Commission Calculator */}
      <section className="bg-white border border-gray-200 rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="seller-item-price"
              className="block text-xs font-bold text-[#1C1E21]"
            >
              {isBn ? 'বিক্রয়মূল্য (৳) *' : 'Product Price (৳) *'}
            </label>
            <input
              id="seller-item-price"
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="1200"
              className="w-full min-h-[46px] px-3.5 text-sm font-mono font-bold bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="seller-item-orig-price"
              className="block text-xs font-semibold text-gray-600"
            >
              {isBn
                ? 'আগের দাম / কাটা দাম (ঐচ্ছিক)'
                : 'Regular Price (Optional)'}
            </label>
            <input
              id="seller-item-orig-price"
              type="number"
              inputMode="numeric"
              min={0}
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
              placeholder="1500"
              className="w-full min-h-[46px] px-3.5 text-sm font-mono bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
            />
          </div>
        </div>

        {/* Real-Time Commission Calculator */}
        <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/25 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
            <Calculator className="w-3.5 h-3.5" />
            <span>
              {isBn ? 'রিয়েল-টাইম কমিশন হিসাব' : 'Real-Time Payout Calculator'}
            </span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-gray-700">
              <span>{isBn ? 'পণ্যের দাম' : 'Product Price'}</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatBdt(numericPrice)}
              </span>
            </div>
            <div className="flex justify-between text-red-700">
              <span>
                {isBn
                  ? `প্ল্যাটফর্ম কমিশন (${commissionPercent}%)`
                  : `Platform Commission (${commissionPercent}%)`}
              </span>
              <span className="font-mono font-semibold tabular-nums">
                -{formatBdt(calculatedCommission)}
              </span>
            </div>
            <div className="pt-1.5 mt-1.5 border-t border-[#059669]/20 flex justify-between text-sm font-bold text-[#065F46]">
              <span>{isBn ? 'আপনার নেট আয়' : 'Your Net Payout'}</span>
              <span className="font-mono tabular-nums">
                {formatBdt(netPayout)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Sizes & Description */}
      <section className="bg-white border border-gray-200 rounded-2xl p-4 space-y-4">
        <SizePicker
          category={effectiveCategory || 'ছেলেদের পোশাক'}
          selectedSizes={sizes}
          onChange={setSizes}
          lang={lang}
          idPrefix="seller-form"
        />

        <div className="space-y-1.5 pt-2 border-t border-gray-100">
          <label
            htmlFor="seller-item-desc"
            className="block text-xs font-bold text-[#1C1E21]"
          >
            {isBn ? 'বিবরণ' : 'Description'}
          </label>
          <textarea
            id="seller-item-desc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isBn
                ? 'কাপড়ের মান, ফিটিং, রঙ ও যত্নের নির্দেশনা লিখুন...'
                : 'Describe fabric quality, fit, color, and care details...'
            }
            className="w-full p-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none resize-y"
          />
        </div>
      </section>

      {/* Quick Switches */}
      <section className="bg-white border border-gray-200 rounded-2xl divide-y divide-gray-100 overflow-hidden">
        <div className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
              <Check className="w-4 h-4 text-[#059669]" />
              <span>{isBn ? 'ইন স্টক (In Stock)' : 'In Stock'}</span>
            </p>
            <p className="text-xs text-gray-500">
              {inStock
                ? isBn
                  ? 'স্টোরে Available দেখাবে ও কাস্টমার অর্ডার করতে পারবেন'
                  : 'Shown as Available and open for orders'
                : isBn
                  ? 'Sold Out দেখাবে ও অর্ডার বন্ধ থাকবে'
                  : 'Shown as Sold Out and cannot be ordered'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={inStock}
            onClick={() => setInStock((v) => !v)}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              inStock ? 'bg-[#059669]' : 'bg-gray-300'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                inStock ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-[#1C1E21]" />
              <span>
                {isBn
                  ? 'সেলার-স্পনসরড ফ্রি ডেলিভারি'
                  : 'Seller-Sponsored Free Delivery'}
              </span>
            </p>
            <p className="text-xs text-gray-500">
              {sellerSponsoredFreeDelivery
                ? isBn
                  ? 'চালু: ডেলিভারি খরচ আপনার ভর্তুকি হিসেবে আলাদা হিসাব হবে'
                  : 'ON: Delivery fee will be recorded as seller delivery subsidy'
                : isBn
                  ? 'বন্ধ (ডিফল্ট): কাস্টমার স্বাভাবিক ডেলিভারি চার্জ দেবেন'
                  : 'OFF (default): Customer pays standard delivery charge'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={sellerSponsoredFreeDelivery}
            onClick={() => setSellerSponsoredFreeDelivery((v) => !v)}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              sellerSponsoredFreeDelivery ? 'bg-[#059669]' : 'bg-gray-300'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                sellerSponsoredFreeDelivery ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Sticky Bottom Save & Publish Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur border-t border-gray-200 px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-4 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving || anyUploading}
            className="flex-1 min-h-[48px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold uppercase tracking-wide inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isEdit
                ? isBn
                  ? 'পরিবর্তন সেভ করুন'
                  : 'SAVE CHANGES'
                : isBn
                  ? 'সেভ ও স্টোরে পাবলিশ করুন'
                  : 'SAVE & PUBLISH TO STORE'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
