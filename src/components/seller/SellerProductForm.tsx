import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Calculator,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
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
import {runStudioCleanPipeline} from '../../utils/sellerPhotoEditor';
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
  remoteUrl: string | null;
  rawFile: File | null;
  rawPreviewUrl: string | null;
  cleanedBlob: Blob | null;
  cleanedPreviewUrl: string | null;
  activeMode: 'original' | 'clean';
  backdropLabel: string | null;
  dirty: boolean;
  processing: boolean;
  processingText: string;
  processingProgress: number;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;
}

function revokeSlotObjectUrls(slot: PhotoSlotState): void {
  if (slot.rawPreviewUrl) URL.revokeObjectURL(slot.rawPreviewUrl);
  if (slot.cleanedPreviewUrl) URL.revokeObjectURL(slot.cleanedPreviewUrl);
}

function getSlotDisplayUrl(slot: PhotoSlotState): string | null {
  if (slot.activeMode === 'clean' && slot.cleanedPreviewUrl) {
    return slot.cleanedPreviewUrl;
  }
  return slot.rawPreviewUrl || slot.remoteUrl;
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
    remoteUrl: existing[idx] ?? null,
    rawFile: null,
    rawPreviewUrl: null,
    cleanedBlob: null,
    cleanedPreviewUrl: null,
    activeMode: 'original',
    backdropLabel: null,
    dirty: false,
    processing: false,
    processingText: '',
    processingProgress: 0,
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

  const [slots, setSlots] = useState<PhotoSlotState[]>(() =>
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
  const [description, setDescription] = useState(
    editingProduct
      ? editingProduct.description
      : (initialDraft?.description ?? ''),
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
  const [sellerSponsoredFreeDelivery, setSellerSponsoredFreeDelivery] = useState(
    editingProduct
      ? Boolean(editingProduct.sellerSponsoredFreeDelivery)
      : Boolean(initialDraft?.sellerSponsoredFreeDelivery),
  );
  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'info' | 'warning';
  } | null>(null);

  // Short product video state (1 video per product, 15–45s, 720p compressed)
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

  const slotsRef = useRef<PhotoSlotState[]>(slots);
  slotsRef.current = slots;
  const draftReadyRef = useRef<boolean>(false);
  const draftClearedRef = useRef<boolean>(false);
  const prevEditingIdRef = useRef<string | null>(editingProduct?.id ?? null);

  const inputRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-dismiss non-blocking toast messages
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Clean up all local preview object URLs safely on unmount
  useEffect(() => {
    return () => {
      slotsRef.current.forEach(revokeSlotObjectUrls);
    };
  }, []);

  // Restore binary photo drafts from IndexedDB when creating a new product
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
            if (current.rawFile || current.cleanedBlob || current.remoteUrl) {
              continue;
            }
            const rawPreviewUrl = rec.rawFile
              ? URL.createObjectURL(rec.rawFile)
              : null;
            const cleanedPreviewUrl = rec.cleanedBlob
              ? URL.createObjectURL(rec.cleanedBlob)
              : null;
            if (!rawPreviewUrl && !cleanedPreviewUrl) continue;
            restoredAny = true;
            next[rec.slotIdx] = {
              remoteUrl: null,
              rawFile: rec.rawFile,
              rawPreviewUrl,
              cleanedBlob: rec.cleanedBlob,
              cleanedPreviewUrl,
              activeMode:
                rec.activeMode === 'clean' && cleanedPreviewUrl
                  ? 'clean'
                  : 'original',
              backdropLabel: rec.backdropLabel,
              dirty: true,
              processing: false,
              processingText: '',
              processingProgress: 0,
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

  // Flush new-product draft text/toggle metadata to localStorage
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
      sellerSponsoredFreeDelivery,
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
      sellerSponsoredFreeDelivery ||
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
    sellerSponsoredFreeDelivery,
    videoUrl,
    videoDurationSec,
  ]);

  // Save draft immediately if mobile browser backgrounds or hides the tab (e.g. switching to Gallery)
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

    slotsRef.current.forEach(revokeSlotObjectUrls);
    if (editingProduct) {
      setSlots(createInitialSlots(editingProduct));
      setName(editingProduct.name ?? '');
      setCategorySelection(editingProduct.category ?? 'ছেলেদের পোশাক');
      setCustomCategory('');
      setPrice(String(editingProduct.price));
      setOriginalPrice(
        editingProduct.originalPrice && editingProduct.originalPrice > 0
          ? String(editingProduct.originalPrice)
          : '',
      );
      setDescription(editingProduct.description ?? '');
      setSizes(
        editingProduct.sizes?.length ? editingProduct.sizes : ['M', 'L', 'XL'],
      );
      setCustomSizeNote(editingProduct.customSizeNote ?? '');
      setInStock(editingProduct.availability === 'Available');
      setLimitedStock(Boolean(editingProduct.limitedStock));
      setSellerSponsoredFreeDelivery(
        Boolean(editingProduct.sellerSponsoredFreeDelivery),
      );
      setVideoUrl(editingProduct.videoUrl ?? '');
      setVideoDurationSec(editingProduct.videoDurationSec ?? 0);
      setDraftRestored(false);
    } else {
      const savedDraft = loadProductDraftMeta();
      setSlots(createInitialSlots(null));
      setName(savedDraft?.name ?? '');
      setCategorySelection(savedDraft?.categorySelection ?? 'ছেলেদের পোশাক');
      setCustomCategory(savedDraft?.customCategory ?? '');
      setPrice(savedDraft?.price ?? '');
      setOriginalPrice(savedDraft?.originalPrice ?? '');
      setDescription(savedDraft?.description ?? '');
      setSizes(savedDraft?.sizes?.length ? savedDraft.sizes : ['M', 'L', 'XL']);
      setCustomSizeNote(savedDraft?.customSizeNote ?? '');
      setInStock(savedDraft?.inStock ?? true);
      setLimitedStock(Boolean(savedDraft?.limitedStock));
      setSellerSponsoredFreeDelivery(
        Boolean(savedDraft?.sellerSponsoredFreeDelivery),
      );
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
    setToast(null);
  }, [editingProduct]);

  const handleClearDraft = () => {
    draftClearedRef.current = true;
    slotsRef.current.forEach(revokeSlotObjectUrls);
    setSlots(createInitialSlots(null));
    setName('');
    setCategorySelection('ছেলেদের পোশাক');
    setCustomCategory('');
    setPrice('');
    setOriginalPrice('');
    setDescription('');
    setSizes(['M', 'L', 'XL']);
    setCustomSizeNote('');
    setInStock(true);
    setLimitedStock(false);
    setSellerSponsoredFreeDelivery(false);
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
    isBn ? 'ক্লোজ-আপ' : 'Fabric Detail',
    isBn ? 'সম্পূর্ণ ভিউ' : 'Full View',
  ];

  // Store picked photo locally (deferred WebP compression & upload happens on Save & Publish)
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
        revokeSlotObjectUrls(s);
        return {
          remoteUrl: s.remoteUrl,
          rawFile: file,
          rawPreviewUrl: nextRawPreviewUrl,
          cleanedBlob: null,
          cleanedPreviewUrl: null,
          activeMode: 'original',
          backdropLabel: null,
          dirty: true,
          processing: false,
          processingText: '',
          processingProgress: 0,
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

  // Switch instantaneously back to untouched raw photo without re-uploading
  const handleSelectOriginal = (slotIdx: number) => {
    const target = slotsRef.current[slotIdx];
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx || s.processing || s.uploading) return s;
        return {
          ...s,
          activeMode: 'original',
          dirty: s.rawFile ? true : false,
          error: null,
        };
      }),
    );
    if (!isEdit && target && !target.processing && !target.uploading) {
      void saveDraftPhotoSlot({
        slotIdx,
        rawFile: target.rawFile,
        cleanedBlob: target.cleanedBlob,
        activeMode: 'original',
        backdropLabel: target.backdropLabel,
        updatedAt: Date.now(),
      });
    }
  };

  // One-tap Studio Clean (on-device alpha mask + adaptive backdrop + gentle shop-light balance)
  const handleSelectStudioClean = async (slotIdx: number) => {
    const slot = slotsRef.current[slotIdx];
    if (!slot || slot.processing || slot.uploading) return;

    // Instant switch if Studio Clean result is already cached in memory
    if (slot.cleanedBlob && slot.cleanedPreviewUrl) {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                activeMode: 'clean',
                dirty: true,
                error: null,
              }
            : s,
        ),
      );
      if (!isEdit && !draftClearedRef.current) {
        void saveDraftPhotoSlot({
          slotIdx,
          rawFile: slot.rawFile,
          cleanedBlob: slot.cleanedBlob,
          activeMode: 'clean',
          backdropLabel: slot.backdropLabel,
          updatedAt: Date.now(),
        });
      }
      return;
    }

    setSlots((prev) =>
      prev.map((s, i) =>
        i === slotIdx
          ? {
              ...s,
              processing: true,
              processingText: isBn
                ? 'ফ্রি AI মডেল প্রস্তুত হচ্ছে...'
                : 'Preparing free AI model...',
              processingProgress: 8,
              error: null,
            }
          : s,
      ),
    );

    try {
      let sourceFile = slot.rawFile;
      if (!sourceFile) {
        if (!slot.remoteUrl) {
          throw new Error(
            isBn ? 'আগে একটি ছবি নির্বাচন করুন।' : 'Select a photo first.',
          );
        }
        const response = await fetch(slot.remoteUrl, {mode: 'cors'});
        if (!response.ok) {
          throw new Error('fetch_failed');
        }
        const blob = await response.blob();
        sourceFile = new File([blob], `product-${slotIdx + 1}.jpg`, {
          type: blob.type || 'image/jpeg',
        });
      }

      const rawPreviewForExisting =
        slot.rawPreviewUrl ||
        (slot.rawFile ? null : URL.createObjectURL(sourceFile));

      const result = await runStudioCleanPipeline(
        sourceFile,
        (stageBn, stageEn, percent) => {
          setSlots((prev) =>
            prev.map((s, i) =>
              i === slotIdx
                ? {
                    ...s,
                    processingText: isBn ? stageBn : stageEn,
                    processingProgress: percent,
                  }
                : s,
            ),
          );
        },
      );

      const nextCleanedPreviewUrl = URL.createObjectURL(result.blob);
      const nextBackdropLabel = isBn
        ? result.backdrop.labelBn
        : result.backdrop.labelEn;
      setSlots((prev) =>
        prev.map((s, i) => {
          if (i !== slotIdx) return s;
          if (s.cleanedPreviewUrl) URL.revokeObjectURL(s.cleanedPreviewUrl);
          return {
            ...s,
            rawFile: sourceFile,
            rawPreviewUrl: s.rawPreviewUrl || rawPreviewForExisting,
            cleanedBlob: result.blob,
            cleanedPreviewUrl: nextCleanedPreviewUrl,
            activeMode: 'clean',
            backdropLabel: nextBackdropLabel,
            dirty: true,
            processing: false,
            processingText: '',
            processingProgress: 100,
            error: null,
          };
        }),
      );
      if (!isEdit && !draftClearedRef.current) {
        void saveDraftPhotoSlot({
          slotIdx,
          rawFile: sourceFile,
          cleanedBlob: result.blob,
          activeMode: 'clean',
          backdropLabel: nextBackdropLabel,
          updatedAt: Date.now(),
        });
      }

      if (result.usedFallbackLightOnly) {
        setToast({
          tone: 'warning',
          message: isBn
            ? result.warningBn ||
              'এই ফোনে ব্যাকগ্রাউন্ড রিমুভ হয়নি; আসল ছবি নিরাপদ রেখে শুধু হালকা লাইট ঠিক করা হয়েছে।'
            : result.warningEn ||
              'Background removal unavailable; kept original with gentle light fix.',
        });
      } else {
        setToast({
          tone: 'info',
          message: isBn
            ? `স্টুডিও ক্লিন সম্পন্ন (${result.backdrop.labelBn} ব্যাকগ্রাউন্ড ও হালকা লাইট)।`
            : `Studio Clean ready (${result.backdrop.labelEn} backdrop & light balance).`,
        });
      }
    } catch {
      setSlots((prev) =>
        prev.map((s, i) =>
          i === slotIdx
            ? {
                ...s,
                processing: false,
                processingText: '',
                processingProgress: 0,
                error: isBn
                  ? 'ছবিটি প্রসেস করা যায়নি; "বদলান" দিয়ে নতুন ছবি দিন।'
                  : 'Could not clean this photo; try replacing it.',
              }
            : s,
        ),
      );
      setToast({
        tone: 'warning',
        message: isBn
          ? 'আসল ছবি নিরাপদ আছে। পুরোনো ছবি ক্লিন না হলে "বদলান" দিয়ে নতুন ছবি দিন।'
          : 'Original photo is safe. Tap Replace to pick a fresh copy.',
      });
    }
  };

  const handleRemovePhoto = (slotIdx: number) => {
    setSlots((prev) =>
      prev.map((s, i) => {
        if (i !== slotIdx) return s;
        revokeSlotObjectUrls(s);
        return {
          remoteUrl: null,
          rawFile: null,
          rawPreviewUrl: null,
          cleanedBlob: null,
          cleanedPreviewUrl: null,
          activeMode: 'original',
          backdropLabel: null,
          dirty: false,
          processing: false,
          processingText: '',
          processingProgress: 0,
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

  // Commission preview always uses Selling Price (never Regular Price); backend remains authoritative
  const commissionPercent = Math.round(commissionRate * 100);
  const calculatedCommission = Math.round(
    (numericPrice * 100 * Math.round(commissionRate * 10000)) / 1000000,
  );
  const netPayout = Math.max(0, numericPrice - calculatedCommission);

  const anyProcessing = slots.some((s) => s.processing);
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

    if (anyProcessing) {
      setFormError(
        isBn
          ? 'স্টুডিও ক্লিন প্রসেস শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'
          : 'Please wait for Studio Clean to finish.',
      );
      return;
    }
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
      // Compress (maxWidth 1200px, WebP @ 0.82) & upload only new/modified photo slots on Save & Publish
      const finalImageUrls: string[] = [];
      for (let idx = 0; idx < slotsRef.current.length; idx += 1) {
        const slot = slotsRef.current[idx];
        const hasAny = Boolean(getSlotDisplayUrl(slot));
        if (!hasAny) continue;

        if (!slot.dirty && slot.remoteUrl) {
          finalImageUrls.push(slot.remoteUrl);
          continue;
        }

        const chosenBlob: File | Blob | null =
          slot.activeMode === 'clean' && slot.cleanedBlob
            ? slot.cleanedBlob
            : slot.rawFile;

        if (!chosenBlob) {
          if (slot.remoteUrl) finalImageUrls.push(slot.remoteUrl);
          continue;
        }

        setSavingStage(
          isBn
            ? `ছবি ${idx + 1} কম্প্রেস ও আপলোড হচ্ছে...`
            : `Compressing & uploading photo ${idx + 1}...`,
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
            chosenBlob,
            (pct) => {
              setSlots((prev) =>
                prev.map((s, i) =>
                  i === idx ? {...s, uploadProgress: pct} : s,
                ),
              );
            },
            slot.rawFile?.name || `product-${idx + 1}`,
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
    <form onSubmit={handleSubmit} className="pb-28 space-y-5" noValidate>
      {/* Clean Header Row */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleCancelClick}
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

      {!isEdit && draftRestored && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-3.5 py-2.5 text-xs text-[#374151]"
        >
          <span className="font-medium leading-snug">
            {isBn ? 'আগের খসড়া ফিরিয়ে আনা হয়েছে' : 'Draft restored'}
          </span>
          <button
            type="button"
            onClick={handleClearDraft}
            className="shrink-0 min-h-[32px] px-2.5 rounded-lg border border-[#D1D5DB] bg-white text-[11px] font-bold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
          >
            {isBn ? 'মুছে ফেলুন' : 'Clear'}
          </button>
        </div>
      )}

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
          {/* A. Multi-Photo Uploader (max 3) with Bangla Guidance Banner & Inline Original / Studio Clean Pills */}
          <section className="bg-white border border-[#E5E7EB] rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1C1E21]">
                {isBn ? 'পণ্যের ছবি (সর্বোচ্চ ৩টি)' : 'Product Photos (max 3)'}
              </h2>
              <span className="text-xs font-mono font-semibold text-[#6B7280] tabular-nums">
                {activePhotoCount}/3
              </span>
            </div>

            {/* Seller Photo Guidance Banner */}
            <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/25 px-3.5 py-2.5 text-xs text-[#065F46] leading-relaxed">
              {isBn
                ? '💡 ভালো ছবির টিপস: ফ্ল্যাশ বন্ধ রেখে ও কাপড়ের বিপরীত রঙের ব্যাকগ্রাউন্ডে পুরো পোশাকটি ফ্রেমের ভেতরে রেখে ছবি তুলুন—এতে কাপড়ের আসল রঙ ১০০% ঠিক থাকবে।'
                : '💡 Photo tip: Turn off flash, frame the whole garment against a contrasting background so true fabric colors stay 100% accurate.'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {slots.map((slot, idx) => {
                const displaySrc = getSlotDisplayUrl(slot);
                const isBusy = slot.processing || slot.uploading;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-2.5 sm:p-2 transition-colors ${
                      displaySrc
                        ? 'border-[#E5E7EB] bg-[#F7F8FA]'
                        : 'border-dashed border-[#D1D5DB] bg-[#F7F8FA]'
                    }`}
                  >
                    <div
                      className={
                        displaySrc
                          ? 'flex items-start gap-3 sm:flex-col sm:gap-2'
                          : ''
                      }
                    >
                      <div
                        className={`relative rounded-xl overflow-hidden bg-white flex items-center justify-center shrink-0 ${
                          displaySrc
                            ? 'w-24 h-24 sm:w-full sm:h-auto sm:aspect-square border border-[#E5E7EB]'
                            : 'w-full min-h-[76px] sm:aspect-square'
                        }`}
                      >
                        {displaySrc ? (
                          <>
                            <img
                              src={displaySrc}
                              alt={slotLabels[idx]}
                              referrerPolicy="no-referrer"
                              className={`w-full h-full object-cover transition-opacity duration-150 ${
                                isBusy ? 'opacity-45' : 'opacity-100'
                              }`}
                            />

                            {slot.processing ? (
                              <div className="absolute inset-0 bg-[#1C1E21]/75 flex flex-col items-center justify-center gap-1.5 px-2 text-center text-white">
                                <Loader2 className="w-5 h-5 animate-spin text-[#34D399]" />
                                <p className="text-[10px] font-bold leading-snug">
                                  {slot.processingText}
                                </p>
                                <span className="text-[10px] font-mono font-bold tabular-nums text-white/90">
                                  {slot.processingProgress}%
                                </span>
                              </div>
                            ) : slot.uploading ? (
                              <div className="absolute inset-0 bg-[#1C1E21]/70 flex flex-col items-center justify-center gap-1.5 p-2 text-white">
                                <Loader2 className="w-4 h-4 animate-spin text-[#34D399]" />
                                <div className="w-full max-w-[76px] h-1.5 bg-white/30 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#34D399] transition-all duration-150"
                                    style={{width: `${slot.uploadProgress}%`}}
                                  />
                                </div>
                                <span className="text-[10px] font-mono font-bold tabular-nums">
                                  {slot.uploadProgress}%
                                </span>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePhoto(idx)}
                                  aria-label={`Remove photo ${idx + 1}`}
                                  className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-[#DC2626] transition-colors"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => inputRefs[idx].current?.click()}
                                  aria-label={`Replace photo ${idx + 1}`}
                                  className="absolute bottom-1 right-1 px-2 py-0.5 rounded-md bg-white/95 text-[#1C1E21] text-[10px] font-bold inline-flex items-center gap-1 shadow-sm hover:bg-white transition-colors"
                                >
                                  <RefreshCw className="w-2.5 h-2.5" />
                                  <span>{isBn ? 'বদলান' : 'Replace'}</span>
                                </button>
                                {idx === 0 && (
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#059669] text-white text-[9px] font-bold">
                                    {isBn ? 'মূল' : 'Main'}
                                  </span>
                                )}
                              </>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => inputRefs[idx].current?.click()}
                            className="w-full h-full min-h-[76px] flex sm:flex-col items-center justify-center gap-2 sm:gap-1 p-3 text-center hover:bg-[#EEF0F3] rounded-xl transition-colors"
                          >
                            <Camera className="w-5 h-5 text-[#6B7280]" />
                            <span className="text-xs font-semibold text-[#1C1E21] leading-tight">
                              {idx + 1}. {slotLabels[idx]}
                              <span className="text-[#6B7280] font-normal">
                                {' · '}
                                {isBn ? 'ছবি দিন' : 'Add Photo'}
                              </span>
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
                            handlePhotoPicked(idx, file);
                          }}
                        />
                      </div>

                      {displaySrc && (
                        <div className="flex-1 min-w-0 w-full space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                            <span className="font-semibold text-[#1C1E21] truncate">
                              {idx + 1}. {slotLabels[idx]}
                            </span>
                            {slot.activeMode === 'clean' && slot.backdropLabel && (
                              <span className="text-[10px] font-medium text-[#065F46] truncate">
                                {slot.backdropLabel}
                              </span>
                            )}
                          </div>

                          {/* Two high-contrast touch-friendly pill buttons */}
                          <div className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              aria-pressed={slot.activeMode === 'original'}
                              onClick={() => handleSelectOriginal(idx)}
                              className={`w-full min-h-[38px] px-3 rounded-full text-xs font-bold border transition-colors whitespace-nowrap disabled:opacity-55 ${
                                slot.activeMode === 'original'
                                  ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                                  : 'bg-white text-[#1C1E21] border-[#D1D5DB] hover:border-[#1C1E21]'
                              }`}
                            >
                              Original
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              aria-pressed={slot.activeMode === 'clean'}
                              onClick={() => void handleSelectStudioClean(idx)}
                              className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-full text-[11px] leading-tight text-center font-bold border transition-colors disabled:opacity-55 ${
                                slot.activeMode === 'clean'
                                  ? 'bg-[#059669] text-white border-[#059669]'
                                  : 'bg-white text-[#065F46] border-[#059669]/45 hover:bg-[#ECFDF5]'
                              }`}
                            >
                              {slot.processing
                                ? isBn
                                  ? 'প্রসেস হচ্ছে...'
                                  : 'Cleaning...'
                                : '✨ Studio Clean (BG + Light)'}
                            </button>
                          </div>

                          {slot.error && (
                            <p className="text-[10px] text-[#DC2626] leading-snug">
                              {slot.error}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {!displaySrc && slot.error && (
                      <p className="text-[10px] text-[#DC2626] text-center mt-1.5 leading-snug">
                        {slot.error}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-[#6B7280] leading-snug">
              {isBn
                ? 'ছবি শুধু "Save & Publish" চাপার সময় স্বয়ংক্রিয়ভাবে WebP (সর্বোচ্চ ১২০০px) হিসেবে কম্প্রেস হয়ে আপলোড হবে—ফলে ডেটা ও ফ্রি স্টোরেজ দুটোই বাঁচবে।'
                : 'Photos stay local while you compare Original vs Studio Clean, then auto-compress to WebP (max 1200px) on Save & Publish.'}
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
                    ? '১৫–৪৫ সেকেন্ডের ভিডিও — সাইট হালকা রাখতে স্বয়ংক্রিয়ভাবে ৭২০p-তে ছোট (~৩–৬ MB) হবে।'
                    : '15–45 seconds — auto-compressed to lightweight 720p (~3–6 MB) to save storage & data.'}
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

      {/* Non-blocking Toast Feedback (fallback / Studio Clean notice) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-[5.25rem] left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:max-w-md z-40 rounded-xl border px-3.5 py-2.5 shadow-lg flex items-center justify-between gap-3 text-xs font-semibold ${
            toast.tone === 'warning'
              ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
              : 'bg-[#1C1E21] border-[#1C1E21] text-white'
          }`}
        >
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="shrink-0 opacity-80 hover:opacity-100 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* I. Sticky Bottom Save & Publish Button */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] px-4 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={saving}
            className="min-h-[48px] px-4 rounded-xl border border-[#D1D5DB] text-sm font-semibold text-[#374151] hover:bg-[#F7F8FA] transition-colors shrink-0 disabled:opacity-60"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={saving || anyProcessing || anyUploading || videoWorking}
            className="flex-1 min-h-[48px] rounded-xl bg-[#059669] hover:bg-[#047857] active:scale-[0.99] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
            <span className="truncate">
              {saving && savingStage
                ? savingStage
                : isEdit
                  ? isBn
                    ? 'পরিবর্তন সেভ করুন'
                    : 'Save Changes'
                  : 'Save & Publish to Store'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
