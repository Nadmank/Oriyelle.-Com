import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calculator,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  Scissors,
  Tag,
  Trash2,
  Truck,
  Video,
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
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../../utils/imageUtils';
import {SellerPhotoEditorModal} from './SellerPhotoEditorModal';
import {
  compressVideoTo720p,
  formatBytesMb,
  MAX_VIDEO_DURATION_SEC,
  readVideoMetadata,
  RECOMMENDED_MIN_DURATION_SEC,
  toOptimizedCloudinaryVideoUrl,
  uploadProductVideoToCloudinary,
} from '../../utils/videoCompressor';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const SIZE_OPTIONS = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'Free Size',
  'Custom / Yardage',
] as const;

interface PhotoSlotState {
  url: string | null;
  previewUrl: string | null;
  rawFile: File | null;
  bgEdited: boolean;
  uploading: boolean;
  progress: number;
  error: string | null;
}

function formatDurationClock(sec?: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface SellerProductFormProps {
  lang: Language;
  shopName: string;
  commissionRate: number;
  categories: string[];
  editingProduct?: ClothingItem | null;
  onCancel: () => void;
  onSaved: (product: ClothingItem, isNew: boolean) => void;
}

function createInitialSlots(editingProduct?: ClothingItem | null): PhotoSlotState[] {
  const existing = editingProduct?.images?.length
    ? editingProduct.images
    : editingProduct?.imageUrl
      ? [editingProduct.imageUrl]
      : [];
  return [0, 1, 2].map((idx) => ({
    url: existing[idx] ?? null,
    previewUrl: null,
    rawFile: null,
    bgEdited: false,
    uploading: false,
    progress: 0,
    error: null,
  }));
}

export function SellerProductForm({
  lang,
  shopName,
  commissionRate,
  categories,
  editingProduct,
  onCancel,
  onSaved,
}: SellerProductFormProps) {
  const isBn = lang === 'bn';
  const isEdit = Boolean(editingProduct);

  const availableCategories = useMemo(() => {
    return Array.from(
      new Set([
        ...CLOTHING_CATEGORIES,
        ...categories,
        ...(editingProduct?.category ? [editingProduct.category] : []),
      ]),
    );
  }, [categories, editingProduct?.category]);

  const [slots, setSlots] = useState<PhotoSlotState[]>(() =>
    createInitialSlots(editingProduct),
  );
  const [name, setName] = useState(editingProduct?.name ?? '');
  const [categorySelection, setCategorySelection] = useState<string>(
    editingProduct?.category ?? 'ছেলেদের পোশাক',
  );
  const [customCategory, setCustomCategory] = useState('');
  const [price, setPrice] = useState(
    editingProduct ? String(editingProduct.price) : '',
  );
  const [originalPrice, setOriginalPrice] = useState(
    editingProduct?.originalPrice && editingProduct.originalPrice > 0
      ? String(editingProduct.originalPrice)
      : '',
  );
  const [description, setDescription] = useState(
    editingProduct?.description ?? '',
  );
  const [sizes, setSizes] = useState<string[]>(
    editingProduct?.sizes?.length ? editingProduct.sizes : ['M', 'L', 'XL'],
  );
  const [customSizeNote, setCustomSizeNote] = useState(
    editingProduct?.customSizeNote ?? '',
  );
  const [inStock, setInStock] = useState(
    editingProduct ? editingProduct.availability === 'Available' : true,
  );
  const [limitedStock, setLimitedStock] = useState(
    Boolean(editingProduct?.limitedStock),
  );
  const [sellerSponsoredFreeDelivery, setSellerSponsoredFreeDelivery] = useState(
    Boolean(editingProduct?.sellerSponsoredFreeDelivery),
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // On-device photo studio modal state
  const [editorSlotIdx, setEditorSlotIdx] = useState<number | null>(null);
  const [editorFile, setEditorFile] = useState<File | null>(null);
  const [loadingEditorSlot, setLoadingEditorSlot] = useState<number | null>(
    null,
  );

  // Short product video state (1 video per product, 15–45s, 720p compressed)
  const [videoUrl, setVideoUrl] = useState<string>(editingProduct?.videoUrl ?? '');
  const [videoDurationSec, setVideoDurationSec] = useState<number>(
    editingProduct?.videoDurationSec ?? 0,
  );
  const [videoSizeBytes, setVideoSizeBytes] = useState<number>(0);
  const [videoCompressed, setVideoCompressed] = useState<boolean>(false);
  const [videoBusy, setVideoBusy] = useState<
    'idle' | 'reading' | 'compressing' | 'uploading'
  >('idle');
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const inputRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      slots.forEach((s) => {
        if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
      });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSlots(createInitialSlots(editingProduct));
    setName(editingProduct?.name ?? '');
    setCategorySelection(editingProduct?.category ?? 'ছেলেদের পোশাক');
    setCustomCategory('');
    setPrice(editingProduct ? String(editingProduct.price) : '');
    setOriginalPrice(
      editingProduct?.originalPrice && editingProduct.originalPrice > 0
        ? String(editingProduct.originalPrice)
        : '',
    );
    setDescription(editingProduct?.description ?? '');
    setSizes(
      editingProduct?.sizes?.length ? editingProduct.sizes : ['M', 'L', 'XL'],
    );
    setCustomSizeNote(editingProduct?.customSizeNote ?? '');
    setInStock(
      editingProduct ? editingProduct.availability === 'Available' : true,
    );
    setLimitedStock(Boolean(editingProduct?.limitedStock));
    setSellerSponsoredFreeDelivery(
      Boolean(editingProduct?.sellerSponsoredFreeDelivery),
    );
    setEditorSlotIdx(null);
    setEditorFile(null);
    setLoadingEditorSlot(null);
    setVideoUrl(editingProduct?.videoUrl ?? '');
    setVideoDurationSec(editingProduct?.videoDurationSec ?? 0);
    setVideoSizeBytes(0);
    setVideoCompressed(false);
    setVideoBusy('idle');
    setVideoProgress(0);
    setVideoError(null);
    setVideoNotice(null);
    setFormError(null);
  }, [editingProduct]);

  const effectiveCategory =
    categorySelection === '__custom__'
      ? customCategory.trim()
      : categorySelection;

  const slotLabels = [
    isBn ? 'মূল ছবি' : 'Main Photo',
    isBn ? 'ক্লোজ-আপ' : 'Fabric Detail',
    isBn ? 'সম্পূর্ণ ভিউ' : 'Full View',
  ];

  const uploadFileToSlot = async (
    slotIdx: number,
    fileToUpload: File,
    opts?: {keepRawFile?: File | null; bgEdited?: boolean},
  ) => {
    const localPreview = URL.createObjectURL(fileToUpload);
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
        return {
          url: s.url,
          previewUrl: localPreview,
          rawFile:
            opts?.keepRawFile !== undefined ? opts.keepRawFile : fileToUpload,
          bgEdited: opts?.bgEdited ?? false,
          uploading: true,
          progress: 5,
          error: null,
        };
      }),
    );

    try {
      const uploadedUrl = await uploadProductImageToCloudinary(
        fileToUpload,
        (pct) => {
          setSlots((prev) =>
            prev.map((s, i) => (i === slotIdx ? {...s, progress: pct} : s)),
          );
        },
      );
      setSlots((prev) =>
        prev.map((s, i) => {
          if (i !== slotIdx) return s;
          if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
          return {
            url: uploadedUrl,
            previewUrl: null,
            rawFile: s.rawFile,
            bgEdited: opts?.bgEdited ?? s.bgEdited,
            uploading: false,
            progress: 100,
            error: null,
          };
        }),
      );
    } catch (err) {
      setSlots((prev) =>
        prev.map((s, i) => {
          if (i !== slotIdx) return s;
          if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
          return {
            ...s,
            previewUrl: null,
            uploading: false,
            progress: 0,
            error:
              err instanceof Error
                ? err.message
                : isBn
                  ? 'আপলোড ব্যর্থ হয়েছে।'
                  : 'Upload failed.',
          };
        }),
      );
    }
  };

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
                  : 'Please select an image file.',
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

    await uploadFileToSlot(slotIdx, file, {keepRawFile: file, bgEdited: false});
  };

  const handleOpenPhotoEditor = async (slotIdx: number) => {
    const slot = slots[slotIdx];
    if (!slot || slot.uploading || loadingEditorSlot !== null) return;

    if (slot.rawFile) {
      setEditorSlotIdx(slotIdx);
      setEditorFile(slot.rawFile);
      return;
    }

    if (!slot.url) return;
    setLoadingEditorSlot(slotIdx);
    setSlots((prev) =>
      prev.map((s, i) => (i === slotIdx ? {...s, error: null} : s)),
    );
    try {
      const response = await fetch(slot.url, {mode: 'cors'});
      if (!response.ok) {
        throw new Error('fetch_failed');
      }
      const blob = await response.blob();
      const fetchedFile = new File([blob], `product-${slotIdx + 1}.jpg`, {
        type: blob.type || 'image/jpeg',
      });
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx ? {...s, rawFile: fetchedFile} : s,
        ),
      );
      setEditorSlotIdx(slotIdx);
      setEditorFile(fetchedFile);
    } catch {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                error: isBn
                  ? 'পুরোনো ছবি এডিট করতে পারছে না; দয়া করে "বদলান" দিয়ে নতুন ছবি দিন।'
                  : 'Cannot edit existing photo directly; tap Replace to pick a fresh copy.',
              }
            : s,
        ),
      );
    } finally {
      setLoadingEditorSlot(null);
    }
  };

  const handleApplyEditedPhoto = async (processedFile: File) => {
    const slotIdx = editorSlotIdx;
    const originalRaw = slotIdx !== null ? slots[slotIdx]?.rawFile ?? editorFile : null;
    setEditorSlotIdx(null);
    setEditorFile(null);
    if (slotIdx === null) return;
    await uploadFileToSlot(slotIdx, processedFile, {
      keepRawFile: originalRaw,
      bgEdited: true,
    });
  };

  const handleRemovePhoto = (slotIdx: number) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        if (s.previewUrl) URL.revokeObjectURL(s.previewUrl);
        return {
          url: null,
          previewUrl: null,
          rawFile: null,
          bgEdited: false,
          uploading: false,
          progress: 0,
          error: null,
        };
      }),
    );
  };

  const handleVideoPicked = async (file: File | undefined) => {
    if (!file) return;
    setVideoError(null);
    setVideoNotice(null);
    setVideoBusy('reading');
    setVideoProgress(5);

    try {
      const meta = await readVideoMetadata(file);
      if (meta.durationSec > MAX_VIDEO_DURATION_SEC + 0.5) {
        throw new Error(
          isBn
            ? `ভিডিওটি ${Math.round(meta.durationSec)} সেকেন্ড। সর্বোচ্চ ${MAX_VIDEO_DURATION_SEC} সেকেন্ডের ভিডিও দিন (১৫–৪৫ সেকেন্ড)।`
            : `Video is ${Math.round(meta.durationSec)}s long. Max allowed is ${MAX_VIDEO_DURATION_SEC}s (15–45s recommended).`,
        );
      }

      if (meta.durationSec < RECOMMENDED_MIN_DURATION_SEC) {
        setVideoNotice(
          isBn
            ? `ভিডিওটি ${Math.round(meta.durationSec)} সেকেন্ড — ভালো ফল পেতে ১৫–৪৫ সেকেন্ডের ভিডিও দিন।`
            : `Short clip (${Math.round(meta.durationSec)}s). 15–45s videos work best for buyers.`,
        );
      }

      setVideoBusy('compressing');
      setVideoProgress(0);
      const result = await compressVideoTo720p(file, meta, (pct) => {
        setVideoProgress(pct);
      });

      setVideoBusy('uploading');
      setVideoProgress(0);
      const uploadedVideoUrl = await uploadProductVideoToCloudinary(
        result.blob,
        result.fileName,
        (pct) => {
          setVideoProgress(pct);
        },
      );

      setVideoUrl(uploadedVideoUrl);
      setVideoDurationSec(Math.round(meta.durationSec));
      setVideoSizeBytes(result.blob.size);
      setVideoCompressed(result.compressed);
      setVideoProgress(100);
    } catch (err) {
      setVideoError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ভিডিও আপলোড করা যায়নি।'
            : 'Video upload failed.',
      );
    } finally {
      setVideoBusy('idle');
    }
  };

  const handleRemoveVideo = () => {
    setVideoUrl('');
    setVideoDurationSec(0);
    setVideoSizeBytes(0);
    setVideoCompressed(false);
    setVideoError(null);
    setVideoNotice(null);
  };

  const toggleSize = (opt: string) => {
    setSizes((prev) =>
      prev.includes(opt) ? prev.filter((s) => s !== opt) : [...prev, opt],
    );
  };

  const numericPrice = Math.max(0, Math.round(Number(price) || 0));
  const hasRegularInput = originalPrice.trim().length > 0;
  const numericRegularPrice = hasRegularInput
    ? Math.max(0, Math.round(Number(originalPrice) || 0))
    : 0;
  const regularInvalid =
    hasRegularInput && numericPrice > 0 && numericRegularPrice < numericPrice;

  const discountPercent =
    !regularInvalid && numericRegularPrice > numericPrice && numericPrice > 0
      ? getDiscountPercent(numericPrice, numericRegularPrice)
      : 0;

  // Commission preview always uses Selling Price (never Regular Price); backend remains authoritative
  const commissionPercent = Math.round(commissionRate * 100);
  const calculatedCommission = Math.round(
    (numericPrice * 100 * Math.round(commissionRate * 10000)) / 1000000,
  );
  const netPayout = Math.max(0, numericPrice - calculatedCommission);

  const anyUploading = slots.some((s) => s.uploading);
  const videoWorking = videoBusy !== 'idle';
  const activeImages = slots
    .map((s) => s.url)
    .filter((u): u is string => Boolean(u));
  const previewImage =
    slots[0]?.previewUrl ||
    slots[0]?.url ||
    slots.find((s) => s.previewUrl || s.url)?.previewUrl ||
    slots.find((s) => s.url)?.url ||
    null;

  const hasCustomYardageSelected = sizes.includes('Custom / Yardage');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (anyUploading || videoWorking) {
      setFormError(
        isBn
          ? 'ছবি বা ভিডিও আপলোড শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'
          : 'Please wait for photo/video upload to finish.',
      );
      return;
    }
    if (activeImages.length === 0) {
      setFormError(
        isBn
          ? 'কমপক্ষে ১টি পণ্যের ছবি আপলোড করুন।'
          : 'Upload at least 1 product photo.',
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
        isBn
          ? 'সঠিক বিক্রয়মূল্য (৳) লিখুন।'
          : 'Please enter a valid selling price.',
      );
      return;
    }
    if (regularInvalid) {
      setFormError(
        isBn
          ? 'রেগুলার দাম অবশ্যই বিক্রয়মূল্যের সমান বা বেশি হতে হবে।'
          : 'Regular price must be greater than or equal to selling price.',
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

      const finalSizes = sizes.length > 0 ? sizes : ['Free Size'];
      const payload = {
        name: name.trim(),
        price: numericPrice,
        originalPrice:
          hasRegularInput && numericRegularPrice >= numericPrice
            ? numericRegularPrice
            : 0,
        category: effectiveCategory,
        description: description.trim(),
        images: activeImages,
        videoUrl: videoUrl.trim(),
        videoDurationSec: videoUrl.trim() ? Math.round(videoDurationSec || 0) : 0,
        sizes: finalSizes,
        customSizeNote: hasCustomYardageSelected
          ? customSizeNote.trim()
          : '',
        inStock,
        limitedStock,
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
    <form onSubmit={handleSubmit} className="pb-28 space-y-5" noValidate>
      {/* Clean Header Row */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#1C1E21] hover:bg-[#F7F8FA] shrink-0 transition-colors"
          aria-label="Back"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold text-[#1C1E21] leading-tight truncate">
            {isBn ? 'নতুন পণ্য / সম্পাদনা' : 'Add / Edit Item'}
          </h1>
          <p className="text-xs text-[#6B7280] truncate">
            {isBn
              ? 'WhatsApp Catalog স্টাইলে দ্রুত আপলোড ও লাইভ প্রিভিউ'
              : 'Fast catalog upload with live storefront preview'}
          </p>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 leading-relaxed"
        >
          {formError}
        </div>
      )}

      {/* Responsive Split: Form + Real-Time Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="space-y-4">
          {/* A. Multi-Photo Uploader (max 3) */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1C1E21]">
                {isBn ? 'পণ্যের ছবি (সর্বোচ্চ ৩টি)' : 'Product Photos (max 3)'}
              </h2>
              <span className="text-xs font-mono font-semibold text-[#6B7280] tabular-nums">
                {activeImages.length}/3
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {slots.map((slot, idx) => {
                const displaySrc = slot.previewUrl || slot.url;
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="relative aspect-square rounded-xl border border-dashed border-[#D1D5DB] bg-[#F7F8FA] overflow-hidden flex items-center justify-center">
                      {displaySrc ? (
                        <>
                          <img
                            src={displaySrc}
                            alt={slotLabels[idx]}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover ${
                              slot.uploading ? 'opacity-60' : ''
                            }`}
                          />
                          {slot.uploading ? (
                            <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-1.5 p-2">
                              <Loader2 className="w-4 h-4 text-white animate-spin" />
                              <div className="w-full max-w-[68px] h-1.5 bg-white/30 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-white transition-all duration-150"
                                  style={{width: `${slot.progress}%`}}
                                />
                              </div>
                              <span className="text-[10px] font-mono font-bold text-white tabular-nums">
                                {slot.progress}%
                              </span>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                aria-label={`Remove photo ${idx + 1}`}
                                className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-[#DC2626] transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => inputRefs[idx].current?.click()}
                                aria-label={`Replace photo ${idx + 1}`}
                                className="absolute bottom-1.5 right-1.5 px-2 py-1 rounded-md bg-white/95 text-[#1C1E21] text-[10px] font-bold inline-flex items-center gap-1 shadow-sm hover:bg-white transition-colors"
                              >
                                <RefreshCw className="w-2.5 h-2.5" />
                                <span>{isBn ? 'বদলান' : 'Replace'}</span>
                              </button>
                              {idx === 0 && (
                                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#059669] text-white text-[9px] font-bold">
                                  {isBn ? 'মূল' : 'Main'}
                                </span>
                              )}
                            </>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={slot.uploading}
                          onClick={() => inputRefs[idx].current?.click()}
                          className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center hover:bg-[#EEF0F3] transition-colors"
                        >
                          <Camera className="w-5 h-5 text-[#6B7280]" />
                          <span className="text-[11px] font-semibold text-[#1C1E21] leading-tight">
                            {isBn ? 'ছবি দিন' : 'Add Photo'}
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
                    <p className="text-[11px] font-medium text-[#6B7280] text-center truncate">
                      {idx + 1}. {slotLabels[idx]}
                    </p>
                    {displaySrc && !slot.uploading && (
                      <button
                        type="button"
                        disabled={loadingEditorSlot !== null}
                        onClick={() => void handleOpenPhotoEditor(idx)}
                        className={`w-full min-h-[34px] px-1.5 rounded-lg border text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-55 ${
                          slot.bgEdited
                            ? 'bg-[#ECFDF5] border-[#059669]/40 text-[#065F46]'
                            : 'bg-white border-[#D1D5DB] text-[#1C1E21] hover:border-[#059669] hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {loadingEditorSlot === idx ? (
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                        ) : slot.bgEdited ? (
                          <Check className="w-3 h-3 text-[#059669] shrink-0" />
                        ) : (
                          <Scissors className="w-3 h-3 text-[#059669] shrink-0" />
                        )}
                        <span className="truncate">
                          {slot.bgEdited
                            ? isBn
                              ? 'এডিট সম্পন্ন'
                              : 'Edited'
                            : isBn
                              ? 'BG Remove'
                              : 'BG Remove'}
                        </span>
                      </button>
                    )}
                    {slot.error && (
                      <p className="text-[10px] text-[#DC2626] text-center leading-snug">
                        {slot.error}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-[#6B7280] leading-snug">
              {isBn
                ? 'ছবি দেওয়ার পর নিচের "BG Remove" বাটনে চাপ দিলে আসল রঙ ও ডিজাইন অক্ষত রেখে ব্যাকগ্রাউন্ড রিমুভ ও হালকা লাইটিং ঠিক করা যাবে (ফ্রি)।'
                : 'Tap "BG Remove" below any photo for free on-device background removal & subtle shop-light fix without changing fabric colors.'}
            </p>
          </section>

          {/* A2. Short Product Video Uploader (max 1 video, 15-45s, 720p) */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#059669] shrink-0" />
                  <span>
                    {isBn
                      ? 'ছোট পণ্যের ভিডিও (ঐচ্ছিক, সর্বোচ্চ ১টি)'
                      : 'Short Product Video (Optional, max 1)'}
                  </span>
                </h2>
                <p className="text-[11px] text-[#6B7280] mt-0.5 leading-snug">
                  {isBn
                    ? '১৫–৪৫ সেকেন্ডের ভিডিও — সাইট হালকা রাখতে স্বয়ংক্রিয়ভাবে ৭২০p-তে ছোট (~৫–৮ MB) হবে।'
                    : '15–45 seconds — auto-compressed to lightweight 720p (~5–8 MB) to save storage & data.'}
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#6B7280] tabular-nums shrink-0">
                {videoUrl ? '1/1' : '0/1'}
              </span>
            </div>

            {videoError && (
              <div
                role="alert"
                className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 leading-snug"
              >
                {videoError}
              </div>
            )}

            {videoNotice && !videoError && (
              <p className="text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2 leading-snug">
                {videoNotice}
              </p>
            )}

            {videoWorking ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1C1E21]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#059669] shrink-0" />
                  <span>
                    {videoBusy === 'reading'
                      ? isBn
                        ? 'ভিডিও পরীক্ষা করা হচ্ছে...'
                        : 'Checking video...'
                      : videoBusy === 'compressing'
                        ? isBn
                          ? 'ভিডিও ৭২০p-তে ছোট করা হচ্ছে (পেইজ বন্ধ করবেন না)...'
                          : 'Compressing video to 720p (keep tab open)...'
                        : isBn
                          ? 'ভিডিও আপলোড হচ্ছে...'
                          : 'Uploading video...'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#E5E7EB] overflow-hidden">
                  <div
                    className="h-full bg-[#059669] transition-all duration-200"
                    style={{width: `${videoProgress}%`}}
                  />
                </div>
                <p className="text-[11px] font-mono font-semibold text-[#6B7280] tabular-nums text-right">
                  {videoProgress}%
                </p>
              </div>
            ) : videoUrl ? (
              <div className="space-y-2.5">
                <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-[220px] flex items-center justify-center">
                  <video
                    src={toOptimizedCloudinaryVideoUrl(videoUrl)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[#374151] font-medium">
                    <span className="font-mono font-bold text-[#065F46]">
                      {formatDurationClock(videoDurationSec)}
                    </span>
                    {videoSizeBytes > 0 && (
                      <>
                        <span className="text-[#D1D5DB]">·</span>
                        <span className="font-mono tabular-nums">
                          {formatBytesMb(videoSizeBytes)}
                        </span>
                      </>
                    )}
                    {videoCompressed && (
                      <>
                        <span className="text-[#D1D5DB]">·</span>
                        <span className="text-[#059669] font-semibold">
                          {isBn ? '720p কম্প্রেসড' : '720p compressed'}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="min-h-[38px] px-3 rounded-lg border border-[#D1D5DB] text-xs font-semibold text-[#1C1E21] hover:bg-[#F7F8FA] inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isBn ? 'বদলান' : 'Replace'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveVideo}
                      className="min-h-[38px] px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="w-full min-h-[54px] px-4 rounded-xl border border-dashed border-[#059669]/50 bg-[#ECFDF5]/60 hover:bg-[#ECFDF5] text-[#065F46] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Video className="w-4 h-4 shrink-0" />
                <span>
                  {isBn
                    ? '১৫–৪৫ সেকেন্ডের ভিডিও আপলোড করুন'
                    : 'Upload 15–45s Product Video'}
                </span>
              </button>
            )}

            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleVideoPicked(file);
              }}
            />
          </section>

          {/* B. Item Name & Category */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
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
                  isBn
                    ? 'যেমন: প্রিমিয়াম কটন ফ্লিস হুডি'
                    : 'e.g. Premium Cotton Fleece Hoodie'
                }
                className="w-full min-h-[46px] px-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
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
                onChange={(e) => setCategorySelection(e.target.value)}
                className="w-full min-h-[46px] px-3 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {isBn ? cat : localizeCategory(cat, 'en')}
                  </option>
                ))}
                <option value="__custom__">
                  {isBn ? '+ নতুন ক্যাটাগরি' : '+ Create Custom Category'}
                </option>
              </select>

              {categorySelection === '__custom__' && (
                <input
                  type="text"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder={
                    isBn ? 'ক্যাটাগরির নাম লিখুন' : 'Enter category name'
                  }
                  className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#059669] rounded-xl focus:outline-none mt-2"
                />
              )}
            </div>
          </section>

          {/* C. Selling Price, Regular Price, Auto Discount & Payout Calculator */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="seller-item-price"
                  className="block text-xs font-bold text-[#1C1E21]"
                >
                  {isBn ? 'বিক্রয়মূল্য (৳) *' : 'Selling Price (৳) *'}
                </label>
                <input
                  id="seller-item-price"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="800"
                  className="w-full min-h-[46px] px-3.5 text-sm font-mono font-bold bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="seller-item-orig-price"
                  className="block text-xs font-semibold text-[#6B7280]"
                >
                  {isBn
                    ? 'রেগুলার দাম (৳, ঐচ্ছিক)'
                    : 'Regular Price (৳, Optional)'}
                </label>
                <input
                  id="seller-item-orig-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="1000"
                  className={`w-full min-h-[46px] px-3.5 text-sm font-mono bg-white border rounded-xl focus:outline-none tabular-nums ${
                    regularInvalid
                      ? 'border-[#DC2626] focus:border-[#DC2626]'
                      : 'border-[#D1D5DB] focus:border-[#059669]'
                  }`}
                />
              </div>
            </div>

            {regularInvalid && (
              <p className="text-xs font-medium text-[#DC2626]">
                {isBn
                  ? 'রেগুলার দাম অবশ্যই বিক্রয়মূল্যের চেয়ে সমান বা বেশি হতে হবে।'
                  : 'Regular price must be greater than or equal to selling price.'}
              </p>
            )}

            {discountPercent > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs">
                <span className="font-semibold text-[#991B1B]">
                  {isBn ? 'অটোমেটিক ছাড়ের হিসাব' : 'Auto-Calculated Discount'}
                </span>
                <span className="font-mono font-bold text-[#DC2626] tabular-nums">
                  {formatDiscountLabel(discountPercent, lang)}
                </span>
              </div>
            )}

            <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/20 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#065F46] mb-1">
                <Calculator className="w-3.5 h-3.5" />
                <span>
                  {isBn
                    ? 'কমিশন ও নেট আয় (বিক্রয়মূল্যের ওপর)'
                    : 'Commission Estimate (on Selling Price)'}
                </span>
              </div>
              <div className="flex justify-between text-[#374151]">
                <span>{isBn ? 'বিক্রয়মূল্য' : 'Selling Price'}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatBdt(numericPrice)}
                </span>
              </div>
              <div className="flex justify-between text-[#B91C1C]">
                <span>
                  {isBn
                    ? `প্ল্যাটফর্ম কমিশন (${commissionPercent}%)`
                    : `Platform Commission (${commissionPercent}%)`}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  -{formatBdt(calculatedCommission)}
                </span>
              </div>
              <div className="pt-1.5 mt-1 border-t border-[#059669]/20 flex justify-between text-sm font-bold text-[#065F46]">
                <span>{isBn ? 'আপনার নেট প্রাপ্য' : 'Net Payable'}</span>
                <span className="font-mono tabular-nums">
                  {formatBdt(netPayout)}
                </span>
              </div>
            </div>
          </section>

          {/* D, E, F. Stock, Limited Stock & Free Delivery Switches */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl divide-y divide-[#F3F4F6] overflow-hidden">
            {/* In Stock */}
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-[#059669] shrink-0" />
                  <span>{isBn ? 'ইন স্টক (In Stock)' : 'In Stock'}</span>
                </p>
                <p className="text-xs text-[#6B7280]">
                  {inStock
                    ? isBn
                      ? 'চালু: কাস্টমার স্টোরে অর্ডার করতে পারবেন'
                      : 'ON: Available for customers to order'
                    : isBn
                      ? 'বন্ধ: Sold Out দেখাবে ও অর্ডার বন্ধ থাকবে'
                      : 'OFF: Shows Sold Out and blocks new orders'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={inStock}
                aria-label="In Stock"
                onClick={() => setInStock((v) => !v)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  inStock ? 'bg-[#059669]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                    inStock ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Limited Stock */}
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-[#B45309] shrink-0" />
                  <span>
                    {isBn ? 'লিমিটেড স্টক ট্যাগ' : 'Limited Stock'}
                  </span>
                </p>
                <p className="text-xs text-[#6B7280]">
                  {isBn
                    ? 'চালু করলে কার্ডে পরিচ্ছন্ন Limited Stock লেবেল দেখাবে'
                    : 'Displays a subtle Limited Stock merchandising label'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={limitedStock}
                aria-label="Limited Stock"
                onClick={() => setLimitedStock((v) => !v)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  limitedStock ? 'bg-[#B45309]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                    limitedStock ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Seller-Sponsored Free Delivery */}
            <div className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#1C1E21] shrink-0" />
                  <span>
                    {isBn
                      ? 'সেলার-স্পনসরড ফ্রি ডেলিভারি'
                      : 'Seller-Sponsored Free Delivery'}
                  </span>
                </p>
                <p className="text-xs text-[#6B7280]">
                  {sellerSponsoredFreeDelivery
                    ? isBn
                      ? 'চালু: ডেলিভারি খরচ আপনার অ্যাকাউন্টে আলাদা হিসাব হবে'
                      : 'ON: Delivery discount tracked separately on your ledger'
                    : isBn
                      ? 'বন্ধ: কাস্টমার স্বাভাবিক ডেলিভারি চার্জ দেবেন'
                      : 'OFF: Standard platform delivery fee applies'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sellerSponsoredFreeDelivery}
                aria-label="Seller-Sponsored Free Delivery"
                onClick={() => setSellerSponsoredFreeDelivery((v) => !v)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  sellerSponsoredFreeDelivery ? 'bg-[#059669]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                    sellerSponsoredFreeDelivery
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* G. Sizes & Product Description */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#1C1E21]">
                {isBn
                  ? 'সাইজ বেছে নিন (একাধিক হতে পারে)'
                  : 'Available Sizes (multi-select)'}
              </p>
              <div className="flex flex-wrap gap-2">
                {SIZE_OPTIONS.map((opt) => {
                  const active = sizes.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSize(opt)}
                      className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                          : 'bg-white text-[#1C1E21] border-[#D1D5DB] hover:border-[#1C1E21]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {hasCustomYardageSelected && (
                <div className="pt-1.5 space-y-1">
                  <label
                    htmlFor="seller-custom-size-note"
                    className="block text-[11px] font-semibold text-[#6B7280]"
                  >
                    {isBn
                      ? 'কাস্টম মাপ / গজের হিসাব লিখুন'
                      : 'Custom size / yardage measurement note'}
                  </label>
                  <input
                    id="seller-custom-size-note"
                    type="text"
                    value={customSizeNote}
                    onChange={(e) => setCustomSizeNote(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: ২.৫ গজ / ৩.৫ গজ / ব্লাউজ পিসসহ'
                        : 'e.g. 2.5 yards, 3.5 yards, or custom chest measurement'
                    }
                    className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#F3F4F6]">
              <label
                htmlFor="seller-item-desc"
                className="block text-xs font-bold text-[#1C1E21]"
              >
                {isBn ? 'পণ্যের বিবরণ' : 'Product Description'}
              </label>
              <textarea
                id="seller-item-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isBn
                    ? 'কাপড়ের মান, রঙ, ফিটিং ও অন্যান্য তথ্য লিখুন...'
                    : 'Describe fabric quality, material, color, and care details...'
                }
                className="w-full p-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none resize-y"
              />
            </div>
          </section>
        </div>

        {/* H. Real-Time Product Live Preview (mirrors storefront card) */}
        <aside className="lg:sticky lg:top-20 space-y-2.5">
          <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider px-1">
            {isBn ? 'কাস্টমার লাইভ প্রিভিউ' : 'Live Storefront Preview'}
          </p>
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 space-y-3">
            <div className="relative aspect-square w-full bg-[#F3F4F6] overflow-hidden rounded-lg">
              {previewImage ? (
                <img
                  src={previewImage}
                  alt={name || 'Preview'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#9CA3AF]">
                  <ImagePlus className="w-8 h-8" />
                  <span className="text-xs font-medium">
                    {isBn ? 'ছবি এখানে দেখাবে' : 'Photo preview'}
                  </span>
                </div>
              )}

              {!inStock ? (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#1C1E21] text-white">
                  {isBn ? 'স্টক শেষ' : 'Sold Out'}
                </span>
              ) : discountPercent > 0 ? (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E05248] text-white">
                  {formatDiscountLabel(discountPercent, lang)}
                </span>
              ) : null}
            </div>

            <div className="space-y-1">
              <p className="text-[11px] text-[#6B7280] truncate">
                {shopName}
                <span aria-hidden="true"> · </span>
                {effectiveCategory
                  ? isBn
                    ? effectiveCategory
                    : localizeCategory(effectiveCategory, 'en')
                  : isBn
                    ? 'ক্যাটাগরি'
                    : 'Category'}
              </p>

              <p className="text-sm font-bold text-[#1C1E21] leading-snug line-clamp-2">
                {name.trim() ||
                  (isBn ? 'আপনার পণ্যের নাম এখানে দেখাবে' : 'Your item title')}
              </p>

              {(limitedStock || sellerSponsoredFreeDelivery) && (
                <p className="text-[11px] font-semibold flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                  {limitedStock && inStock && (
                    <span className="text-[#B45309]">
                      {isBn ? 'লিমিটেড স্টক' : 'Limited Stock'}
                    </span>
                  )}
                  {limitedStock && inStock && sellerSponsoredFreeDelivery && (
                    <span className="text-[#D1D5DB]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  {sellerSponsoredFreeDelivery && (
                    <span className="text-[#059669]">
                      {isBn
                        ? 'ফ্রি ডেলিভারি (সেলার স্পনসরড)'
                        : 'Free Delivery (Seller Sponsored)'}
                    </span>
                  )}
                </p>
              )}

              <div className="pt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-base font-bold text-[#1C1E21]">
                  {formatBdt(numericPrice)}
                </span>
                {discountPercent > 0 && (
                  <span className="text-xs text-[#6B7280] line-through">
                    {formatBdt(numericRegularPrice)}
                  </span>
                )}
              </div>

              <div className="pt-2">
                <div
                  className={`w-full min-h-[38px] rounded-[2px] text-xs font-bold flex items-center justify-center ${
                    inStock
                      ? 'bg-[#E05248] text-white'
                      : 'bg-[#F3F4F6] text-[#6B7280]'
                  }`}
                >
                  {inStock
                    ? isBn
                      ? 'অর্ডার করুন'
                      : 'Order Now'
                    : isBn
                      ? 'স্টক শেষ'
                      : 'Sold Out'}
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* I. Sticky Bottom Save & Publish Button */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-4 rounded-xl border border-[#D1D5DB] text-sm font-semibold text-[#374151] hover:bg-[#F7F8FA] transition-colors shrink-0"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving || anyUploading || videoWorking}
            className="flex-1 min-h-[48px] rounded-xl bg-[#059669] hover:bg-[#047857] active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isEdit
                ? isBn
                  ? 'পরিবর্তন সেভ করুন'
                  : 'Save Changes'
                : isBn
                  ? 'Save & Publish to Store'
                  : 'Save & Publish to Store'}
            </span>
          </button>
        </div>
      </div>

      {editorSlotIdx !== null && editorFile && (
        <SellerPhotoEditorModal
          file={editorFile}
          lang={lang}
          onCancel={() => {
            setEditorSlotIdx(null);
            setEditorFile(null);
          }}
          onApply={(processedFile) => {
            void handleApplyEditedPhoto(processedFile);
          }}
        />
      )}
    </form>
  );
}
