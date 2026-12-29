import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Calculator,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  Tag,
  Trash2,
  Video,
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
import {
  compressVideoTo720p,
  formatBytesMb,
  MAX_VIDEO_DURATION_SEC,
  readVideoMetadata,
  RECOMMENDED_MIN_DURATION_SEC,
  toOptimizedCloudinaryVideoUrl,
  uploadProductVideoToCloudinary,
} from '../../utils/videoCompressor';
import {
  clearFullProductDraft,
  hasMeaningfulDraftMeta,
  loadAllDraftPhotoSlots,
  loadProductDraftMeta,
  saveDraftPhotoSlot,
  saveProductDraftMeta,
} from '../../utils/merchantDraftStorage';
import {InfoPopover} from './InfoPopover';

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

interface SimplePhotoSlot {
  remoteUrl: string | null;
  rawFile: File | null;
  rawPreviewUrl: string | null;
  dirty: boolean;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;
}

function getSlotDisplayUrl(slot: SimplePhotoSlot): string | null {
  return slot.rawPreviewUrl || slot.remoteUrl;
}

function revokeSlotObjectUrl(slot: SimplePhotoSlot): void {
  if (slot.rawPreviewUrl) URL.revokeObjectURL(slot.rawPreviewUrl);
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

function createInitialSlots(
  editingProduct?: ClothingItem | null,
): SimplePhotoSlot[] {
  const existing = editingProduct?.images?.length
    ? editingProduct.images
    : editingProduct?.imageUrl
      ? [editingProduct.imageUrl]
      : [];
  return [0, 1, 2].map((idx) => ({
    remoteUrl: existing[idx] ?? null,
    rawFile: null,
    rawPreviewUrl: null,
    dirty: false,
    uploading: false,
    uploadProgress: 0,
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

  const [initialDraft] = useState(() =>
    editingProduct ? null : loadProductDraftMeta(),
  );
  const [draftRestored, setDraftRestored] = useState<boolean>(() =>
    editingProduct ? false : hasMeaningfulDraftMeta(initialDraft),
  );

  const [slots, setSlots] = useState<SimplePhotoSlot[]>(() =>
    createInitialSlots(editingProduct),
  );
  const [name, setName] = useState(
    editingProduct ? editingProduct.name : (initialDraft?.name ?? ''),
  );
  const [categorySelection, setCategorySelection] = useState<string>(
    editingProduct
      ? editingProduct.category
      : (initialDraft?.categorySelection ?? 'ছেলেদের পোশাক'),
  );
  const [customCategory, setCustomCategory] = useState(
    editingProduct ? '' : (initialDraft?.customCategory ?? ''),
  );
  const [description, setDescription] = useState(
    editingProduct
      ? editingProduct.description
      : (initialDraft?.description ?? ''),
  );
  const [price, setPrice] = useState(
    editingProduct ? String(editingProduct.price) : (initialDraft?.price ?? ''),
  );
  const [originalPrice, setOriginalPrice] = useState(
    editingProduct
      ? editingProduct.originalPrice && editingProduct.originalPrice > 0
        ? String(editingProduct.originalPrice)
        : ''
      : (initialDraft?.originalPrice ?? ''),
  );
  const [sizes, setSizes] = useState<string[]>(
    editingProduct
      ? editingProduct.sizes?.length
        ? editingProduct.sizes
        : ['M', 'L', 'XL']
      : initialDraft?.sizes?.length
        ? initialDraft.sizes
        : ['M', 'L', 'XL'],
  );
  const [customSizeNote, setCustomSizeNote] = useState(
    editingProduct
      ? (editingProduct.customSizeNote ?? '')
      : (initialDraft?.customSizeNote ?? ''),
  );
  const [inStock, setInStock] = useState(
    editingProduct
      ? editingProduct.availability === 'Available'
      : (initialDraft?.inStock ?? true),
  );
  const [limitedStock, setLimitedStock] = useState(
    editingProduct
      ? Boolean(editingProduct.limitedStock)
      : Boolean(initialDraft?.limitedStock),
  );

  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Short optional product video state (1 video per product, 15–45s, 720p compressed)
  const [videoUrl, setVideoUrl] = useState<string>(
    editingProduct ? (editingProduct.videoUrl ?? '') : (initialDraft?.videoUrl ?? ''),
  );
  const [videoDurationSec, setVideoDurationSec] = useState<number>(
    editingProduct
      ? (editingProduct.videoDurationSec ?? 0)
      : (initialDraft?.videoDurationSec ?? 0),
  );
  const [videoSizeBytes, setVideoSizeBytes] = useState<number>(0);
  const [videoCompressed, setVideoCompressed] = useState<boolean>(false);
  const [videoBusy, setVideoBusy] = useState<
    'idle' | 'reading' | 'compressing' | 'uploading'
  >('idle');
  const [videoProgress, setVideoProgress] = useState<number>(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  const slotsRef = useRef<SimplePhotoSlot[]>(slots);
  slotsRef.current = slots;
  const draftReadyRef = useRef<boolean>(false);
  const draftClearedRef = useRef<boolean>(false);
  const prevEditingIdRef = useRef<string | null>(editingProduct?.id ?? null);

  const fileInputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null]);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up local object URLs safely on unmount
  useEffect(() => {
    return () => {
      slotsRef.current.forEach(revokeSlotObjectUrl);
    };
  }, []);

  // Restore saved photo drafts from IndexedDB when creating a new product
  useEffect(() => {
    if (isEdit) {
      draftReadyRef.current = true;
      return;
    }
    let active = true;
    draftReadyRef.current = false;
    void loadAllDraftPhotoSlots().then((records) => {
      if (!active) return;
      if (records.length > 0 && !draftClearedRef.current) {
        let restoredAny = false;
        setSlots((prev) => {
          const next = [...prev];
          for (const rec of records) {
            if (rec.slotIdx < 0 || rec.slotIdx > 2) continue;
            const current = next[rec.slotIdx];
            if (current.rawFile || current.remoteUrl) continue;
            if (!rec.rawFile) continue;
            const rawPreviewUrl = URL.createObjectURL(rec.rawFile);
            restoredAny = true;
            next[rec.slotIdx] = {
              remoteUrl: null,
              rawFile: rec.rawFile,
              rawPreviewUrl,
              dirty: true,
              uploading: false,
              uploadProgress: 0,
              error: null,
            };
          }
          return restoredAny ? next : prev;
        });
        if (restoredAny) {
          setDraftRestored(true);
        }
      }
      draftReadyRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [isEdit]);

  // Persist new-product draft text/toggle metadata
  const flushDraftMetaRef = useRef<() => void>(() => {});
  flushDraftMetaRef.current = () => {
    if (isEdit || draftClearedRef.current) return;
    const meta = {
      name,
      categorySelection,
      customCategory,
      price,
      originalPrice,
      description,
      sizes,
      customSizeNote,
      inStock,
      limitedStock,
      sellerSponsoredFreeDelivery: false,
      videoUrl,
      videoDurationSec,
      updatedAt: Date.now(),
    };
    if (hasMeaningfulDraftMeta(meta)) {
      saveProductDraftMeta(meta);
    } else if (
      sizes.join(',') !== 'M,L,XL' ||
      !inStock ||
      limitedStock ||
      categorySelection !== 'ছেলেদের পোশাক'
    ) {
      saveProductDraftMeta(meta);
    }
  };

  useEffect(() => {
    if (isEdit || !draftReadyRef.current || draftClearedRef.current) return;
    const timer = window.setTimeout(() => {
      flushDraftMetaRef.current();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isEdit,
    name,
    categorySelection,
    customCategory,
    price,
    originalPrice,
    description,
    sizes,
    customSizeNote,
    inStock,
    limitedStock,
    videoUrl,
    videoDurationSec,
  ]);

  useEffect(() => {
    if (isEdit) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushDraftMetaRef.current();
      }
    };
    const onPageHide = () => {
      flushDraftMetaRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [isEdit]);

  useEffect(() => {
    const nextId = editingProduct?.id ?? null;
    if (prevEditingIdRef.current === nextId) return;
    prevEditingIdRef.current = nextId;
    draftClearedRef.current = false;

    slotsRef.current.forEach(revokeSlotObjectUrl);
    if (editingProduct) {
      setSlots(createInitialSlots(editingProduct));
      setName(editingProduct.name ?? '');
      setCategorySelection(editingProduct.category ?? 'ছেলেদের পোশাক');
      setCustomCategory('');
      setDescription(editingProduct.description ?? '');
      setPrice(String(editingProduct.price));
      setOriginalPrice(
        editingProduct.originalPrice && editingProduct.originalPrice > 0
          ? String(editingProduct.originalPrice)
          : '',
      );
      setSizes(
        editingProduct.sizes?.length ? editingProduct.sizes : ['M', 'L', 'XL'],
      );
      setCustomSizeNote(editingProduct.customSizeNote ?? '');
      setInStock(editingProduct.availability === 'Available');
      setLimitedStock(Boolean(editingProduct.limitedStock));
      setVideoUrl(editingProduct.videoUrl ?? '');
      setVideoDurationSec(editingProduct.videoDurationSec ?? 0);
      setDraftRestored(false);
    } else {
      const savedDraft = loadProductDraftMeta();
      setSlots(createInitialSlots(null));
      setName(savedDraft?.name ?? '');
      setCategorySelection(savedDraft?.categorySelection ?? 'ছেলেদের পোশাক');
      setCustomCategory(savedDraft?.customCategory ?? '');
      setDescription(savedDraft?.description ?? '');
      setPrice(savedDraft?.price ?? '');
      setOriginalPrice(savedDraft?.originalPrice ?? '');
      setSizes(savedDraft?.sizes?.length ? savedDraft.sizes : ['M', 'L', 'XL']);
      setCustomSizeNote(savedDraft?.customSizeNote ?? '');
      setInStock(savedDraft?.inStock ?? true);
      setLimitedStock(Boolean(savedDraft?.limitedStock));
      setVideoUrl(savedDraft?.videoUrl ?? '');
      setVideoDurationSec(savedDraft?.videoDurationSec ?? 0);
      setDraftRestored(hasMeaningfulDraftMeta(savedDraft));
    }
    setVideoSizeBytes(0);
    setVideoCompressed(false);
    setVideoBusy('idle');
    setVideoProgress(0);
    setVideoError(null);
    setVideoNotice(null);
    setSavingStage('');
    setFormError(null);
  }, [editingProduct]);

  const handleClearDraft = () => {
    draftClearedRef.current = true;
    slotsRef.current.forEach(revokeSlotObjectUrl);
    setSlots(createInitialSlots(null));
    setName('');
    setCategorySelection('ছেলেদের পোশাক');
    setCustomCategory('');
    setDescription('');
    setPrice('');
    setOriginalPrice('');
    setSizes(['M', 'L', 'XL']);
    setCustomSizeNote('');
    setInStock(true);
    setLimitedStock(false);
    setVideoUrl('');
    setVideoDurationSec(0);
    setVideoSizeBytes(0);
    setVideoCompressed(false);
    setVideoError(null);
    setVideoNotice(null);
    setFormError(null);
    setDraftRestored(false);
    void clearFullProductDraft();
    window.setTimeout(() => {
      draftClearedRef.current = false;
    }, 50);
  };

  const handleCancelClick = () => {
    if (!isEdit) {
      draftClearedRef.current = true;
      void clearFullProductDraft();
    }
    onCancel();
  };

  const effectiveCategory =
    categorySelection === '__custom__'
      ? customCategory.trim()
      : categorySelection;

  const slotLabels = [
    isBn ? 'মূল ছবি' : 'Main Photo',
    isBn ? 'ক্লোজ-আপ' : 'Close-up',
    isBn ? 'সম্পূর্ণ ভিউ' : 'Full View',
  ];

  const handlePhotoPicked = (slotIdx: number, file: File | undefined) => {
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

    const nextRawPreviewUrl = URL.createObjectURL(file);
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        revokeSlotObjectUrl(s);
        return {
          remoteUrl: s.remoteUrl,
          rawFile: file,
          rawPreviewUrl: nextRawPreviewUrl,
          dirty: true,
          uploading: false,
          uploadProgress: 0,
          error: null,
        };
      }),
    );

    if (!isEdit && !draftClearedRef.current) {
      void saveDraftPhotoSlot({
        slotIdx,
        rawFile: file,
        cleanedBlob: null,
        activeMode: 'original',
        backdropLabel: null,
        updatedAt: Date.now(),
      });
    }
  };

  const handleRemovePhoto = (slotIdx: number) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        revokeSlotObjectUrl(s);
        return {
          remoteUrl: null,
          rawFile: null,
          rawPreviewUrl: null,
          dirty: false,
          uploading: false,
          uploadProgress: 0,
          error: null,
        };
      }),
    );
    if (!isEdit) {
      void saveDraftPhotoSlot({
        slotIdx,
        rawFile: null,
        cleanedBlob: null,
        activeMode: 'original',
        backdropLabel: null,
        updatedAt: Date.now(),
      });
    }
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

  const commissionPercent = Math.round(commissionRate * 100);
  const calculatedCommission = Math.round(
    (numericPrice * 100 * Math.round(commissionRate * 10000)) / 1000000,
  );
  const netPayout = Math.max(0, numericPrice - calculatedCommission);

  const anyUploading = slots.some((s) => s.uploading);
  const videoWorking = videoBusy !== 'idle';
  const activePhotoCount = slots.filter((s) => Boolean(getSlotDisplayUrl(s))).length;
  const previewImage =
    getSlotDisplayUrl(slots[0]) ||
    slots.map((s) => getSlotDisplayUrl(s)).find(Boolean) ||
    null;
  const hasCustomYardageSelected = sizes.includes('Custom / Yardage');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (videoWorking) {
      setFormError(
        isBn
          ? 'ভিডিও আপলোড শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'
          : 'Please wait for video upload to finish.',
      );
      return;
    }
    if (activePhotoCount === 0) {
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
      const finalImageUrls: string[] = [];
      for (let idx = 0; idx < slotsRef.current.length; idx += 1) {
        const slot = slotsRef.current[idx];
        const hasAny = Boolean(getSlotDisplayUrl(slot));
        if (!hasAny) continue;

        if (!slot.dirty && slot.remoteUrl) {
          finalImageUrls.push(slot.remoteUrl);
          continue;
        }

        if (!slot.rawFile) {
          if (slot.remoteUrl) finalImageUrls.push(slot.remoteUrl);
          continue;
        }

        setSavingStage(
          isBn
            ? `ছবি ${idx + 1} আপলোড হচ্ছে...`
            : `Uploading photo ${idx + 1}...`,
        );
        setSlots((prev) =>
          prev.map((s, i) =>
            i === idx
              ? {...s, uploading: true, uploadProgress: 5, error: null}
              : s,
          ),
        );

        try {
          const uploadedUrl = await uploadProductImageToCloudinary(
            slot.rawFile,
            (pct) => {
              setSlots((prev) =>
                prev.map((s, i) =>
                  i === idx ? {...s, uploadProgress: pct} : s,
                ),
              );
            },
            slot.rawFile.name || `product-${idx + 1}`,
          );
          finalImageUrls.push(uploadedUrl);
          setSlots((prev) =>
            prev.map((s, i) =>
              i === idx
                ? {
                    ...s,
                    remoteUrl: uploadedUrl,
                    dirty: false,
                    uploading: false,
                    uploadProgress: 100,
                    error: null,
                  }
                : s,
            ),
          );
        } catch (uploadErr) {
          const msg =
            uploadErr instanceof Error
              ? uploadErr.message
              : isBn
                ? 'ছবি আপলোড ব্যর্থ হয়েছে।'
                : 'Photo upload failed.';
          setSlots((prev) =>
            prev.map((s, i) =>
              i === idx
                ? {...s, uploading: false, uploadProgress: 0, error: msg}
                : s,
            ),
          );
          throw uploadErr;
        }
      }

      if (finalImageUrls.length === 0) {
        throw new Error(
          isBn
            ? 'কমপক্ষে ১টি পণ্যের ছবি আপলোড করুন।'
            : 'Upload at least 1 product photo.',
        );
      }

      setSavingStage(isBn ? 'পণ্য সেভ হচ্ছে...' : 'Publishing item...');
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
        images: finalImageUrls,
        videoUrl: videoUrl.trim(),
        videoDurationSec: videoUrl.trim() ? Math.round(videoDurationSec || 0) : 0,
        sizes: finalSizes,
        customSizeNote: hasCustomYardageSelected
          ? customSizeNote.trim()
          : '',
        inStock,
        limitedStock,
        sellerSponsoredFreeDelivery: isEdit
          ? Boolean(editingProduct?.sellerSponsoredFreeDelivery)
          : false,
        nameBn: translated.nameBn,
        nameEn: translated.nameEn,
        descriptionBn: translated.descriptionBn,
        descriptionEn: translated.descriptionEn,
      };

      const saved =
        isEdit && editingProduct
          ? await updateSellerProductApi(editingProduct.id, payload)
          : await createSellerProductApi(payload);
      if (!isEdit) {
        draftClearedRef.current = true;
        await clearFullProductDraft();
      }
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
      setSavingStage('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="pb-28 space-y-4" noValidate>
      {/* Page Title */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[#171717] truncate">
          {isEdit
            ? isBn
              ? 'পণ্য সম্পাদনা করুন'
              : 'Edit Product'
            : isBn
              ? 'নতুন পণ্য যোগ করুন'
              : 'Add New Product'}
        </h1>
        {!isEdit && draftRestored && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg bg-white border border-[#E5E7EB] px-2.5 py-1 text-[11px] text-[#52525B] shrink-0"
          >
            <span className="font-medium whitespace-nowrap">
              {isBn ? 'খসড়া পুনরুদ্ধার' : 'Draft restored'}
            </span>
            <button
              type="button"
              onClick={handleClearDraft}
              className="font-bold text-[#DC2626] hover:underline whitespace-nowrap"
            >
              {isBn ? 'মুছুন' : 'Clear'}
            </button>
          </div>
        )}
      </div>

      {formError && (
        <div
          role="alert"
          className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-2.5 leading-relaxed"
        >
          {formError}
        </div>
      )}

      {/* Responsive Split: Clean Ordered Form + Live Storefront Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        <div className="space-y-4">
          {/* 1. Simple 3-Photo Upload Slots (NO editing UI) */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                {isBn ? 'পণ্যের ছবি (৩টি)' : 'Product Photos (3)'}
              </h2>
              <span className="text-xs font-mono font-semibold text-[#64748B] tabular-nums">
                {activePhotoCount}/3
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {slots.map((slot, idx) => {
                const displayUrl = getSlotDisplayUrl(slot);
                return (
                  <div key={idx} className="space-y-1.5 min-w-0">
                    <div className="relative aspect-[4/5] w-full rounded-lg overflow-hidden border border-dashed border-[#CBD5E1] bg-[#F8FAFC]">
                      {displayUrl ? (
                        <>
                          <img
                            src={displayUrl}
                            alt={slotLabels[idx]}
                            referrerPolicy="no-referrer"
                            className={`w-full h-full object-cover object-top transition-opacity ${
                              slot.uploading ? 'opacity-40' : 'opacity-100'
                            }`}
                          />
                          {slot.uploading && (
                            <div className="absolute inset-0 bg-[#0F172A]/65 flex flex-col items-center justify-center gap-1 text-white">
                              <Loader2 className="w-5 h-5 animate-spin text-[#34D399]" />
                              <span className="text-[11px] font-mono tabular-nums">
                                {slot.uploadProgress}%
                              </span>
                            </div>
                          )}
                          {!slot.uploading && (
                            <div className="absolute inset-x-1 bottom-1 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => fileInputRefs.current[idx]?.click()}
                                aria-label={
                                  isBn
                                    ? `${slotLabels[idx]} বদলান`
                                    : `Replace ${slotLabels[idx]}`
                                }
                                className="flex-1 min-h-[28px] rounded bg-white/95 hover:bg-white text-[#111111] shadow-sm flex items-center justify-center cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                aria-label={
                                  isBn
                                    ? `${slotLabels[idx]} মুছুন`
                                    : `Remove ${slotLabels[idx]}`
                                }
                                className="flex-1 min-h-[28px] rounded bg-white/95 hover:bg-red-50 text-[#DC2626] shadow-sm flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRefs.current[idx]?.click()}
                          className="w-full h-full flex flex-col items-center justify-center gap-1.5 px-2 text-center hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                        >
                          <Camera className="w-5 h-5 text-[#64748B]" strokeWidth={1.7} />
                          <span className="text-[11px] font-semibold text-[#334155] leading-tight">
                            {slotLabels[idx]}
                          </span>
                          <span className="text-[10px] text-[#94A3B8]">
                            {isBn ? 'আপলোড' : 'Upload'}
                          </span>
                        </button>
                      )}
                    </div>

                    {slot.error && (
                      <p
                        role="alert"
                        className="text-[10px] font-medium text-[#DC2626] leading-snug"
                      >
                        {slot.error}
                      </p>
                    )}

                    <input
                      ref={(el) => {
                        fileInputRefs.current[idx] = el;
                      }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        handlePhotoPicked(idx, file);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* 1B. Optional Product Video (right below the 3 photo upload slots) */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Video className="w-4 h-4 text-[#0F172A] shrink-0" />
                <h2 className="text-xs font-bold text-[#0F172A] truncate">
                  {isBn
                    ? 'পণ্যের ভিডিও (ঐচ্ছিক)'
                    : 'Product Video (Optional)'}
                </h2>
                <InfoPopover
                  title={isBn ? 'ছোট পণ্যের ভিডিও' : 'Short Product Video'}
                  body={
                    isBn
                      ? '১৫–৪৫ সেকেন্ডের ভিডিও দিন — সাইট হালকা রাখতে স্বয়ংক্রিয়ভাবে ৭২০p (~৩–৬ MB) হিসেবে কম্প্রেস হবে।'
                      : '15–45 seconds recommended. Automatically compressed to lightweight 720p (~3–6 MB) before upload.'
                  }
                />
              </div>
              <span className="text-xs font-mono font-semibold text-[#64748B] tabular-nums shrink-0">
                {videoUrl ? '1/1' : '0/1'}
              </span>
            </div>

            {videoError && (
              <div
                role="alert"
                className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 leading-snug"
              >
                {videoError}
              </div>
            )}

            {videoNotice && !videoError && (
              <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 leading-snug">
                {videoNotice}
              </p>
            )}

            {videoWorking ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#059669] shrink-0" />
                  <span>
                    {videoBusy === 'reading'
                      ? isBn
                        ? 'ভিডিও পরীক্ষা হচ্ছে...'
                        : 'Checking video...'
                      : videoBusy === 'compressing'
                        ? isBn
                          ? '৭২০p কম্প্রেস হচ্ছে...'
                          : 'Compressing to 720p...'
                        : isBn
                          ? 'আপলোড হচ্ছে...'
                          : 'Uploading video...'}
                  </span>
                  <span className="ml-auto font-mono text-[11px] text-[#64748B] tabular-nums">
                    {videoProgress}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className="h-full bg-[#059669] transition-all duration-200"
                    style={{width: `${videoProgress}%`}}
                  />
                </div>
              </div>
            ) : videoUrl ? (
              <div className="space-y-2">
                <div className="relative rounded-lg overflow-hidden bg-black aspect-video max-h-[200px] flex items-center justify-center">
                  <video
                    src={toOptimizedCloudinaryVideoUrl(videoUrl)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#475569] font-medium">
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatDurationClock(videoDurationSec)}
                    </span>
                    {videoSizeBytes > 0 && (
                      <>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className="font-mono tabular-nums">
                          {formatBytesMb(videoSizeBytes)}
                        </span>
                      </>
                    )}
                    {videoCompressed && (
                      <>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className="text-[#059669] font-semibold">
                          720p
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="min-h-[34px] px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isBn ? 'বদলান' : 'Replace'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveVideo}
                      className="min-h-[34px] px-3 rounded-lg border border-[#FECACA] bg-white text-xs font-semibold text-[#DC2626] hover:bg-[#FEF2F2] inline-flex items-center gap-1"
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
                className="w-full min-h-[42px] px-3 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#059669] text-[#0F172A] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Video className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                <span>
                  {isBn
                    ? '১৫–৪৫ সেকেন্ডের ভিডিও আপলোড'
                    : 'Upload 15–45s Video'}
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

          {/* 2. Product Name */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1.5">
            <label
              htmlFor="seller-item-name"
              className="block text-xs font-bold uppercase tracking-wider text-[#171717]"
            >
              {isBn ? 'পণ্যের নাম *' : 'Product Name *'}
            </label>
            <input
              id="seller-item-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                isBn
                  ? 'যেমন: প্রিমিয়াম কটন হুডি'
                  : 'e.g. Premium Cotton Hoodie'
              }
              className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:ring-2 focus:ring-[#171717]/10 focus:outline-none text-[#171717]"
            />
          </section>

          {/* 3. Category */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2">
            <label
              htmlFor="seller-item-category"
              className="block text-xs font-bold uppercase tracking-wider text-[#171717]"
            >
              {isBn ? 'ক্যাটাগরি *' : 'Category *'}
            </label>
            <select
              id="seller-item-category"
              value={categorySelection}
              onChange={(e) => setCategorySelection(e.target.value)}
              className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none text-[#171717]"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {isBn ? cat : localizeCategory(cat, 'en')}
                </option>
              ))}
              <option value="__custom__">
                {isBn ? '+ নতুন ক্যাটাগরি' : '+ Custom Category'}
              </option>
            </select>

            {categorySelection === '__custom__' && (
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder={
                  isBn ? 'নতুন ক্যাটাগরির নাম লিখুন' : 'Enter category name'
                }
                className="w-full min-h-[44px] px-3.5 text-sm bg-white border border-[#171717] rounded-lg focus:outline-none text-[#171717]"
              />
            )}
          </section>

          {/* 4. Product Description */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-1.5">
            <label
              htmlFor="seller-item-desc"
              className="block text-xs font-bold uppercase tracking-wider text-[#171717]"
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
              className="w-full p-3.5 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none resize-y text-[#171717]"
            />
          </section>

          {/* 5. Pricing */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-1.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#171717]">
                {isBn ? 'মূল্য নির্ধারণ' : 'Pricing'}
              </h2>
              <InfoPopover
                title={isBn ? 'কমিশন হিসাব' : 'Commission Estimate'}
                body={
                  isBn
                    ? `প্ল্যাটফর্ম কমিশন (${commissionPercent}%) শুধুমাত্র বিক্রয়মূল্যের ওপর হিসাব করা হয়, রেগুলার দামের ওপর নয়।`
                    : `Platform commission (${commissionPercent}%) is calculated on Selling Price only, never on Regular Price.`
                }
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="seller-item-price"
                  className="block text-xs font-semibold text-[#475569]"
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
                  className="w-full min-h-[44px] px-3.5 text-sm font-mono font-bold bg-white border border-[#CBD5E1] rounded-lg focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none tabular-nums text-[#0F172A]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="seller-item-orig-price"
                  className="block text-xs font-semibold text-[#64748B]"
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
                  className={`w-full min-h-[44px] px-3.5 text-sm font-mono bg-white border rounded-lg focus:outline-none tabular-nums text-[#0F172A] ${
                    regularInvalid
                      ? 'border-[#DC2626]'
                      : 'border-[#CBD5E1] focus:border-[#059669]'
                  }`}
                />
              </div>
            </div>

            {regularInvalid && (
              <p className="text-xs font-medium text-[#DC2626]">
                {isBn
                  ? 'রেগুলার দাম অবশ্যই বিক্রয়মূল্যের সমান বা বেশি হতে হবে।'
                  : 'Regular price must be greater than or equal to selling price.'}
              </p>
            )}

            <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#475569] font-medium">
                <Calculator className="w-3.5 h-3.5 text-[#64748B]" />
                <span>
                  {isBn
                    ? `কমিশন ${commissionPercent}%:`
                    : `Fee ${commissionPercent}%:`}{' '}
                  <strong className="font-mono text-[#DC2626] tabular-nums">
                    -{formatBdt(calculatedCommission)}
                  </strong>
                </span>
                {discountPercent > 0 && (
                  <>
                    <span className="text-[#CBD5E1]">·</span>
                    <strong className="font-mono text-[#DC2626] tabular-nums">
                      {formatDiscountLabel(discountPercent, lang)}
                    </strong>
                  </>
                )}
              </span>
              <span className="text-[#0F172A] font-semibold">
                {isBn ? 'নেট প্রাপ্য:' : 'Net:'}{' '}
                <strong className="font-mono text-[#059669] tabular-nums">
                  {formatBdt(netPayout)}
                </strong>
              </span>
            </div>
          </section>

          {/* 6. Sizes */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-4 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#171717]">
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
                    className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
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
          </section>

          {/* 7. In Stock & Limited Stock Switches */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6] overflow-hidden">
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
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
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
                  <span>{isBn ? 'লিমিটেড স্টক ট্যাগ' : 'Limited Stock'}</span>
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
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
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
          </section>
        </div>

        {/* 8. Live Storefront Preview (Bottom on mobile, sticky right column on desktop) */}
        <aside className="lg:sticky lg:top-20 space-y-2.5">
          <p className="text-xs font-bold text-[#6B7280] uppercase tracking-wider px-1">
            {isBn ? 'কাস্টমার লাইভ প্রিভিউ' : 'Live Storefront Preview'}
          </p>
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-3.5 space-y-3">
            <div className="relative aspect-[4/5] w-full bg-[#F3F4F6] overflow-hidden rounded-lg">
              {previewImage ? (
                <img
                  src={previewImage}
                  alt={name || 'Preview'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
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

              {limitedStock && inStock && (
                <p className="text-[11px] font-semibold text-[#B45309] pt-0.5">
                  {isBn ? 'লিমিটেড স্টক' : 'Limited Stock'}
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

      {/* Sticky Bottom Save & Publish Button */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={saving}
            className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] text-xs font-semibold text-[#52525B] hover:border-[#171717] hover:text-[#171717] transition-colors shrink-0 disabled:opacity-60"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving || anyUploading || videoWorking}
            className="flex-1 min-h-[44px] rounded-lg bg-[#171717] hover:bg-[#2E2E2E] active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            <span className="truncate">
              {saving && savingStage
                ? savingStage
                : isEdit
                  ? isBn
                    ? 'পরিবর্তন সেভ করুন'
                    : 'Save Changes'
                  : isBn
                    ? 'সেভ ও প্রকাশ করুন'
                    : 'Save & Publish'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
