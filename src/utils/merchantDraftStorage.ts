import type {SellerAccountStatus, SellerProfile} from '../types';

const MERCHANT_PROFILE_KEY = 'oriyelle_merchant_profile_v1';
const PRODUCT_DRAFT_META_KEY = 'oriyelle_merchant_product_draft_v1';
const DRAFT_DB_NAME = 'oriyelle_merchant_draft_media_v1';
const DRAFT_STORE_NAME = 'photo_slots';

export interface ProductDraftMeta {
  name: string;
  categorySelection: string;
  customCategory: string;
  price: string;
  originalPrice: string;
  description: string;
  sizes: string[];
  customSizeNote: string;
  inStock: boolean;
  limitedStock: boolean;
  sellerSponsoredFreeDelivery: boolean;
  videoUrl: string;
  videoDurationSec: number;
  updatedAt: number;
}

export interface DraftPhotoRecord {
  slotIdx: number;
  rawFile: File | null;
  cleanedBlob: Blob | null;
  activeMode: 'original' | 'clean';
  backdropLabel: string | null;
  updatedAt: number;
}

// ---------------------------------------------------------------------------
// 1. Non-sensitive Merchant Profile Cache (NO PIN, NO password, NO secrets)
// ---------------------------------------------------------------------------

function normalizeAccountStatus(val: unknown): SellerAccountStatus {
  if (val === 'active' || val === 'suspended') {
    return val;
  }
  return 'active';
}

export function loadCachedMerchantProfile(): SellerProfile | null {
  try {
    const raw = window.localStorage.getItem(MERCHANT_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SellerProfile>;
    if (
      !parsed ||
      typeof parsed.sellerId !== 'string' ||
      !parsed.sellerId.trim() ||
      typeof parsed.shopName !== 'string'
    ) {
      return null;
    }
    return {
      sellerId: parsed.sellerId.trim(),
      shopName: parsed.shopName,
      ownerName: typeof parsed.ownerName === 'string' ? parsed.ownerName : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      pickupLocationLabel:
        typeof parsed.pickupLocationLabel === 'string'
          ? parsed.pickupLocationLabel
          : '',
      ...(parsed.pickupCoords &&
      typeof parsed.pickupCoords.lat === 'number' &&
      typeof parsed.pickupCoords.lng === 'number'
        ? {
            pickupCoords: {
              lat: parsed.pickupCoords.lat,
              lng: parsed.pickupCoords.lng,
            },
          }
        : {}),
      ...(parsed.pickupLocationSelection
        ? {pickupLocationSelection: parsed.pickupLocationSelection}
        : {}),
      accountStatus: normalizeAccountStatus(parsed.accountStatus),
      createdAt:
        typeof parsed.createdAt === 'string'
          ? parsed.createdAt
          : new Date().toISOString(),
      ...(typeof parsed.updatedAt === 'string'
        ? {updatedAt: parsed.updatedAt}
        : {}),
    };
  } catch {
    return null;
  }
}

export function saveCachedMerchantProfile(profile: SellerProfile): void {
  try {
    const safeSnapshot: SellerProfile = {
      sellerId: profile.sellerId,
      shopName: profile.shopName,
      ownerName: profile.ownerName,
      phone: profile.phone,
      pickupLocationLabel: profile.pickupLocationLabel,
      ...(profile.pickupCoords ? {pickupCoords: profile.pickupCoords} : {}),
      ...(profile.pickupLocationSelection
        ? {pickupLocationSelection: profile.pickupLocationSelection}
        : {}),
      accountStatus: profile.accountStatus,
      createdAt: profile.createdAt,
      ...(profile.updatedAt ? {updatedAt: profile.updatedAt} : {}),
    };
    window.localStorage.setItem(
      MERCHANT_PROFILE_KEY,
      JSON.stringify(safeSnapshot),
    );
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function clearCachedMerchantProfile(): void {
  try {
    window.localStorage.removeItem(MERCHANT_PROFILE_KEY);
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// 2. New Product Draft Text / Toggle Metadata (localStorage)
// ---------------------------------------------------------------------------

export function loadProductDraftMeta(): ProductDraftMeta | null {
  try {
    const raw = window.localStorage.getItem(PRODUCT_DRAFT_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ProductDraftMeta>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      categorySelection:
        typeof parsed.categorySelection === 'string'
          ? parsed.categorySelection
          : 'ছেলেদের পোশাক',
      customCategory:
        typeof parsed.customCategory === 'string' ? parsed.customCategory : '',
      price: typeof parsed.price === 'string' ? parsed.price : '',
      originalPrice:
        typeof parsed.originalPrice === 'string' ? parsed.originalPrice : '',
      description:
        typeof parsed.description === 'string' ? parsed.description : '',
      sizes: Array.isArray(parsed.sizes)
        ? parsed.sizes.filter((s): s is string => typeof s === 'string')
        : ['M', 'L', 'XL'],
      customSizeNote:
        typeof parsed.customSizeNote === 'string' ? parsed.customSizeNote : '',
      inStock: typeof parsed.inStock === 'boolean' ? parsed.inStock : true,
      limitedStock: Boolean(parsed.limitedStock),
      sellerSponsoredFreeDelivery: Boolean(parsed.sellerSponsoredFreeDelivery),
      videoUrl: typeof parsed.videoUrl === 'string' ? parsed.videoUrl : '',
      videoDurationSec:
        typeof parsed.videoDurationSec === 'number' &&
        Number.isFinite(parsed.videoDurationSec)
          ? parsed.videoDurationSec
          : 0,
      updatedAt:
        typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveProductDraftMeta(meta: ProductDraftMeta): void {
  try {
    window.localStorage.setItem(PRODUCT_DRAFT_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function clearProductDraftMeta(): void {
  try {
    window.localStorage.removeItem(PRODUCT_DRAFT_META_KEY);
  } catch {
    // Ignore
  }
}

export function hasMeaningfulDraftMeta(meta: ProductDraftMeta | null): boolean {
  if (!meta) return false;
  return Boolean(
    meta.name.trim() ||
      meta.price.trim() ||
      meta.originalPrice.trim() ||
      meta.description.trim() ||
      meta.customCategory.trim() ||
      meta.customSizeNote.trim() ||
      meta.videoUrl.trim(),
  );
}

// ---------------------------------------------------------------------------
// 3. New Product Draft Binary Photos (IndexedDB — survives Gallery switching)
// ---------------------------------------------------------------------------

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DRAFT_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE_NAME)) {
          db.createObjectStore(DRAFT_STORE_NAME, {keyPath: 'slotIdx'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDraftPhotoSlot(
  record: DraftPhotoRecord,
): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readwrite');
      const store = tx.objectStore(DRAFT_STORE_NAME);
      if (!record.rawFile && !record.cleanedBlob) {
        store.delete(record.slotIdx);
      } else {
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore storage errors silently
  } finally {
    db.close();
  }
}

export async function loadAllDraftPhotoSlots(): Promise<DraftPhotoRecord[]> {
  const db = await openDraftDb();
  if (!db) return [];
  try {
    return await new Promise<DraftPhotoRecord[]>((resolve) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readonly');
      const store = tx.objectStore(DRAFT_STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as DraftPhotoRecord[])
          : [];
        resolve(rows.filter((r) => r && (r.rawFile || r.cleanedBlob)));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function clearAllDraftPhotoSlots(): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(DRAFT_STORE_NAME, 'readwrite');
      const store = tx.objectStore(DRAFT_STORE_NAME);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore
  } finally {
    db.close();
  }
}

export async function clearFullProductDraft(): Promise<void> {
  clearProductDraftMeta();
  await clearAllDraftPhotoSlots();
}
