import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import {
  CLOTHING_CATEGORIES,
  DEFAULT_OFFER_SETTINGS,
  DELIVERY_AREAS,
  type CartLineItem,
  type ClothingAvailability,
  type ClothingCollectionTag,
  type ClothingItem,
  type DeliveryAreaId,
  type OfferMode,
  type OfferSettings,
  type OrderLineItem,
  type OrderStatus,
  type StoreOrder,
} from '../types';
import type {
  SellerLocationsMap,
  SellerShopLocation,
} from '../config/gazipurLocations';

const CLOTHING_COLLECTION = 'clothing';
const ORDERS_COLLECTION = 'orders';
const CATALOG_META_DOC_ID = '__meta_catalog_settings__';

let clothingSeedAttempted = false;

const LEGACY_DEMO_CLOTHING_NAMES = new Set([
  'Handloom Jamdani Kurti',
  'Embroidered Cotton Panjabi',
  'Tailored Linen Casual Shirt',
  'Silk Blend Festive Sharee',
  'Floral Lawn Three-Piece',
  // Former SAMPLE_SEED_CLOTHING demo titles (stopped from auto-seeding)
  'প্রিমিয়াম শীতের জিপ-আপ ফ্লিস হুডি',
  'ছেলেদের ফুল হাতা কটন টি-শার্ট',
  'মেয়েদের ডিজাইনার সুতি ব্লক-প্রিন্ট ওড়না',
  'ছেলেদের ক্যাজুয়াল ফরমাল লিনেন শার্ট',
  'ছেলেদের স্টাইলিশ গ্যাবার্ডিন প্যান্ট',
  'প্রিমিয়াম প্রিন্টেড গজ কাপড় (প্রতি গজ)',
  'ছেলেদের প্রিমিয়াম এমেরাল্ড কটন পাঞ্জাবি',
  'মেয়েদের এক্সক্লুসিভ পার্টি জরি ওড়না',
]);

// Beige Hoodie removed per owner instruction (never auto-re-seed)
const REMOVED_BEIGE_HOODIE_NAME =
  'ছেলেদের প্রিমিয়াম ভেলভেট ফ্লিস হুডি (গোল্ডেন বেজ)';
const REMOVED_BEIGE_HOODIE_IMAGE_URL =
  'https://res.cloudinary.com/vgwrkect/image/upload/v1798193781/ubpo9a7iknybebhauezh.jpg';

const LEGACY_WOMENS_SWEATER_LOCAL_IMAGE =
  '/assets/aistudio/image_617cc063_e89310be.jpg';

const USER_UPLOADED_WOMENS_SWEATER: Omit<ClothingItem, 'id'> = {
  name: 'মেয়েদের ফ্লোরাল নিটেড শীতের গেঞ্জি (Esmara)',
  sellerName: 'বিসমিল্লাহ স্টোর',
  shopName: 'বিসমিল্লাহ স্টোর',
  category: 'মেয়েদের শীতের গেঞ্জি',
  sizes: ['M', 'L', 'XL'],
  colors: ['টিল ও গোলাপি'],
  price: 950,
  specNote: 'সাইজ: M, L, XL · নরম নিটেড কটন ব্লেন্ড',
  description:
    'আকর্ষণীয় টিল ও গোলাপি ফ্লোরাল ডিজাইনের নরম ও আরামদায়ক মেয়েদের নিটেড শীতের গেঞ্জি (Esmara)। হালকা ও মাঝারি শীতের জন্য উপযোগী।',
  imageUrl:
    'https://res.cloudinary.com/vgwrkect/image/upload/v1798192125/eqr2dz8paxnppfk2ue56.jpg',
  availability: 'Available',
  collectionTag: 'new',
  createdAt: '2026-12-25T00:00:00.000Z',
};

function normalizeProductKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isBeigeHoodieRecord(name: string, imageUrl: string): boolean {
  const normName = normalizeProductKey(name);
  const normImg = imageUrl.trim().toLowerCase();
  if (normImg === REMOVED_BEIGE_HOODIE_IMAGE_URL.toLowerCase()) {
    return true;
  }
  if (normName === normalizeProductKey(REMOVED_BEIGE_HOODIE_NAME)) {
    return true;
  }
  if (normName.includes('beige hoodie') || normName.includes('ভেলভেট ফ্লিস হুডি')) {
    return true;
  }
  return false;
}

function isEsmaraSweaterRecord(name: string, imageUrl: string): boolean {
  const normImg = imageUrl.trim().toLowerCase();
  return (
    normImg === USER_UPLOADED_WOMENS_SWEATER.imageUrl.toLowerCase() ||
    normImg === LEGACY_WOMENS_SWEATER_LOCAL_IMAGE.toLowerCase() ||
    normalizeProductKey(name) ===
      normalizeProductKey(USER_UPLOADED_WOMENS_SWEATER.name)
  );
}

function isRemovableDemoRecord(data: Record<string, unknown>): boolean {
  const hasRealSeller =
    typeof data.sellerId === 'string' && data.sellerId.trim().length > 0;
  const name = typeof data.name === 'string' ? data.name : '';
  const imageUrl = typeof data.imageUrl === 'string' ? data.imageUrl : '';

  if (isEsmaraSweaterRecord(name, imageUrl)) {
    return false;
  }
  if (isBeigeHoodieRecord(name, imageUrl)) {
    return true;
  }
  // Never delete real merchant uploads that carry a sellerId
  if (hasRealSeller) {
    return false;
  }
  return (
    data.isDemo === true ||
    LEGACY_DEMO_CLOTHING_NAMES.has(name.trim()) ||
    imageUrl.trim().startsWith('/src/assets/images/product_') ||
    imageUrl.trim().startsWith('/src/assets/images/clothing_') ||
    imageUrl.trim().startsWith('/src/assets/images/fabric_')
  );
}

function buildDuplicateGroupKey(item: ClothingItem): string {
  if (isEsmaraSweaterRecord(item.name, item.imageUrl)) {
    return '__esmara_sweater__';
  }
  const sellerScope = item.sellerId ? item.sellerId.trim() : '__noseller__';
  const titleKey = normalizeProductKey(item.name);
  const imgKey = item.imageUrl.trim().toLowerCase();
  return `${sellerScope}::${titleKey}::${imgKey}`;
}

function pickPreferredDuplicate(a: ClothingItem, b: ClothingItem): ClothingItem {
  const aHasSeller = Boolean(a.sellerId);
  const bHasSeller = Boolean(b.sellerId);
  if (aHasSeller !== bHasSeller) return aHasSeller ? a : b;

  const aCloud = a.imageUrl.startsWith('https://res.cloudinary.com/');
  const bCloud = b.imageUrl.startsWith('https://res.cloudinary.com/');
  if (aCloud !== bCloud) return aCloud ? a : b;

  const aTime = Date.parse(a.updatedAt || a.createdAt || '') || 0;
  const bTime = Date.parse(b.updatedAt || b.createdAt || '') || 0;
  return bTime > aTime ? b : a;
}

async function markDemoCleared(): Promise<void> {
  clothingSeedAttempted = true;
  try {
    await setDoc(
      doc(db, CLOTHING_COLLECTION, CATALOG_META_DOC_ID),
      {
        __isMetaConfig: true,
        demoCleared: true,
        cleanupDemoDuplicatesV1: true,
        updatedAt: new Date().toISOString(),
      },
      {merge: true},
    );
  } catch {
    // Non-blocking fallback if rules reject meta write
  }
}

const LEGACY_CATEGORY_ALIASES: Record<string, string> = {
  'winter': 'শীতের পোশাক',
  'winter wear': 'শীতের পোশাক',
  'winter collection': 'শীতের পোশাক',
  'hoodie': 'শীতের পোশাক',
  'jacket': 'শীতের পোশাক',
  'women winter': 'মেয়েদের শীতের গেঞ্জি',
  'womens winter': 'মেয়েদের শীতের গেঞ্জি',
  'women sweater': 'মেয়েদের শীতের গেঞ্জি',
  'womens sweater': 'মেয়েদের শীতের গেঞ্জি',
  'fabric': 'থান/গজ কাপড়',
  'fabrics': 'থান/গজ কাপড়',
  'yardage': 'থান/গজ কাপড়',
  'yardage fabrics': 'থান/গজ কাপড়',
  'orna': 'মেয়েদের ওড়না',
  'readymade': 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'borka': 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'three-piece': 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'women': 'মেয়েদের পোশাক',
  'womens': 'মেয়েদের পোশাক',
  'kurti': 'মেয়েদের পোশাক',
  'sharee': 'মেয়েদের পোশাক',
  'kids': 'বাচ্চাদের পোশাক',
  'child': 'বাচ্চাদের পোশাক',
  'men': 'ছেলেদের পোশাক',
  'mens': 'ছেলেদের পোশাক',
  'panjabi': 'ছেলেদের পোশাক',
  'shirt': 'ছেলেদের পোশাক',
  'pant': 'ছেলেদের পোশাক',
  'casual': 'ছেলেদের পোশাক',
};

function normalizeCategoryName(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return 'ছেলেদের পোশাক';

  if ((CLOTHING_CATEGORIES as readonly string[]).includes(val)) {
    return val;
  }

  const lower = val.toLowerCase();
  if (LEGACY_CATEGORY_ALIASES[lower]) {
    return LEGACY_CATEGORY_ALIASES[lower];
  }

  // Preserve custom seller-created categories verbatim so they auto-appear on the storefront
  return val;
}

function normalizeClothingAvailability(value: unknown): ClothingAvailability {
  if (value === 'Out of Stock' || value === 'Daily Limit Reached') {
    return 'Out of Stock';
  }
  return 'Available';
}

function normalizeOrderStatus(value: unknown): OrderStatus {
  if (
    value === 'Confirmed' ||
    value === 'Preparing' ||
    value === 'Out for Delivery' ||
    value === 'Delivered' ||
    value === 'Cancelled'
  ) {
    return value;
  }
  if (value === 'Baking') return 'Preparing';
  if (value === 'Shipped') return 'Out for Delivery';
  return 'Pending';
}

function mapDocToClothing(
  id: string,
  data: Record<string, unknown>,
): ClothingItem {
  const rawSizes = Array.isArray(data.sizes)
    ? data.sizes.filter((s): s is string => typeof s === 'string' && !!s.trim())
    : [];
  const rawColors = Array.isArray(data.colors)
    ? data.colors.filter((c): c is string => typeof c === 'string' && !!c.trim())
    : [];

  const rawTag = data.collectionTag;
  const collectionTag: ClothingCollectionTag | undefined =
    rawTag === 'new' || rawTag === 'best' || rawTag === 'limited'
      ? rawTag
      : undefined;

  const shopName =
    typeof data.shopName === 'string' && data.shopName.trim()
      ? data.shopName.trim()
      : typeof data.sellerName === 'string' && data.sellerName.trim()
        ? data.sellerName.trim()
        : 'Oriyelle.com শপ';
  const createdAt =
    typeof data.createdAt === 'string' && data.createdAt.trim()
      ? data.createdAt
      : typeof data.createdAt === 'object' &&
          data.createdAt !== null &&
          'toDate' in data.createdAt &&
          typeof (data.createdAt as {toDate?: unknown}).toDate === 'function'
        ? (data.createdAt as {toDate: () => Date}).toDate().toISOString()
        : new Date().toISOString();

  const rawImages = Array.isArray(data.images)
    ? data.images
        .filter((u): u is string => typeof u === 'string' && !!u.trim())
        .slice(0, 3)
    : [];
  const primaryImage =
    rawImages[0] ||
    (typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '');
  const availability =
    data.stockStatus === 'Sold Out'
      ? 'Out of Stock'
      : normalizeClothingAvailability(data.availability);

  return {
    id,
    name: typeof data.name === 'string' && data.name.trim() ? data.name : 'পোশাক',
    nameBn:
      typeof data.nameBn === 'string' && data.nameBn.trim()
        ? data.nameBn.trim()
        : undefined,
    nameEn:
      typeof data.nameEn === 'string' && data.nameEn.trim()
        ? data.nameEn.trim()
        : undefined,
    sellerName: shopName,
    sellerId:
      typeof data.sellerId === 'string' && data.sellerId.trim()
        ? data.sellerId.trim()
        : undefined,
    shopName,
    category: normalizeCategoryName(data.category),
    sizes: rawSizes.length > 0 ? rawSizes : ['M', 'L', 'XL'],
    colors: rawColors.length > 0 ? rawColors : ['স্ট্যান্ডার্ড'],
    price: Math.max(0, Number(data.price) || 0),
    originalPrice:
      typeof data.originalPrice === 'number' &&
      Number.isFinite(data.originalPrice) &&
      data.originalPrice > 0
        ? Math.round(data.originalPrice)
        : undefined,
    description:
      typeof data.description === 'string'
        ? data.description
        : 'আরামদায়ক ও মানসম্মত পোশাক।',
    descriptionBn:
      typeof data.descriptionBn === 'string' && data.descriptionBn.trim()
        ? data.descriptionBn.trim()
        : undefined,
    descriptionEn:
      typeof data.descriptionEn === 'string' && data.descriptionEn.trim()
        ? data.descriptionEn.trim()
        : undefined,
    imageUrl: primaryImage,
    images: rawImages.length > 0 ? rawImages : primaryImage ? [primaryImage] : [],
    videoUrl:
      typeof data.videoUrl === 'string' && data.videoUrl.trim()
        ? data.videoUrl.trim()
        : undefined,
    videoDurationSec:
      typeof data.videoDurationSec === 'number' &&
      Number.isFinite(data.videoDurationSec) &&
      data.videoDurationSec > 0
        ? Math.min(45, Math.round(data.videoDurationSec))
        : undefined,
    availability,
    stockStatus: availability === 'Available' ? 'Available' : 'Sold Out',
    publicationStatus:
      data.publicationStatus === 'archived' ? 'archived' : 'active',
    sellerSponsoredFreeDelivery: data.sellerSponsoredFreeDelivery === true,
    limitedStock: data.limitedStock === true,
    customSizeNote:
      typeof data.customSizeNote === 'string' && data.customSizeNote.trim()
        ? data.customSizeNote.trim()
        : undefined,
    createdAt,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    collectionTag,
    specNote: typeof data.specNote === 'string' ? data.specNote : undefined,
    specNoteBn:
      typeof data.specNoteBn === 'string' && data.specNoteBn.trim()
        ? data.specNoteBn.trim()
        : undefined,
    specNoteEn:
      typeof data.specNoteEn === 'string' && data.specNoteEn.trim()
        ? data.specNoteEn.trim()
        : undefined,
    widthInfo: typeof data.widthInfo === 'string' ? data.widthInfo : undefined,
    fabricType:
      typeof data.fabricType === 'string' ? data.fabricType : undefined,
    shrinkageNote:
      typeof data.shrinkageNote === 'string' ? data.shrinkageNote : undefined,
    ageRange: typeof data.ageRange === 'string' ? data.ageRange : undefined,
  };
}

function parseOfferSettingsFromMetaData(
  data?: Record<string, unknown>,
): OfferSettings {
  const raw = data?.offerSettings as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_OFFER_SETTINGS;
  }
  const mode: OfferMode =
    raw.mode === 'fixed' || raw.mode === 'percent' || raw.mode === 'manual'
      ? raw.mode
      : 'manual';
  const rawNote = typeof raw.noteBn === 'string' ? raw.noteBn.trim() : '';
  const isLegacySellerNote =
    rawNote.includes('সেলার সেরা ডিসকাউন্ট') ||
    rawNote.includes('সেলার কল করে');
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    minItems: Math.max(1, Math.round(Number(raw.minItems) || 2)),
    mode,
    value: Math.max(0, Number(raw.value) || 0),
    noteBn:
      rawNote && !isLegacySellerNote
        ? rawNote
        : DEFAULT_OFFER_SETTINGS.noteBn,
  };
}

function parseSellerLocationsFromMetaData(
  data?: Record<string, unknown>,
): SellerLocationsMap {
  const raw = data?.sellerLocations;
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const clean: SellerLocationsMap = {};
  for (const [sellerName, entry] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    if (
      typeof obj.districtId !== 'string' ||
      typeof obj.thanaId !== 'string' ||
      typeof obj.unionId !== 'string'
    ) {
      continue;
    }
    const loc: SellerShopLocation = {
      districtId: obj.districtId,
      thanaId: obj.thanaId,
      unionId: obj.unionId,
    };
    if (
      obj.gpsCoords &&
      typeof obj.gpsCoords === 'object' &&
      typeof (obj.gpsCoords as Record<string, unknown>).lat === 'number' &&
      typeof (obj.gpsCoords as Record<string, unknown>).lng === 'number'
    ) {
      loc.gpsCoords = {
        lat: Number((obj.gpsCoords as Record<string, unknown>).lat),
        lng: Number((obj.gpsCoords as Record<string, unknown>).lng),
      };
    }
    clean[sellerName] = loc;
  }
  return clean;
}

export interface CatalogBootstrapResult {
  clothing: ClothingItem[];
  offerSettings: OfferSettings;
  sellerLocations: SellerLocationsMap;
}

export async function fetchCatalogBootstrap(): Promise<CatalogBootstrapResult> {
  try {
    const clothingRef = collection(db, CLOTHING_COLLECTION);
    const snapshot = await getDocs(query(clothingRef, limit(200)));

    let womensWinterGenjiSeeded = false;
    let cleanupDone = false;
    let metaData: Record<string, unknown> | undefined;

    const rawDocs = snapshot.docs.filter((d) => {
      const data = d.data() as Record<string, unknown>;
      if (d.id === CATALOG_META_DOC_ID || data.__isMetaConfig === true) {
        if (d.id === CATALOG_META_DOC_ID) {
          metaData = data;
        }
        if (data.seededWomensWinterGenjiV1 === true) {
          womensWinterGenjiSeeded = true;
        }
        if (data.cleanupDemoDuplicatesV1 === true) {
          cleanupDone = true;
        }
        return false;
      }
      if (data.publicationStatus === 'archived') {
        return false;
      }
      if (
        data.approvalStatus === 'pending' ||
        data.approvalStatus === 'rejected'
      ) {
        return false;
      }
      return true;
    });

    const removableIds = new Set<string>();
    const keptItems: ClothingItem[] = [];

    for (const d of rawDocs) {
      const data = d.data() as Record<string, unknown>;
      if (isRemovableDemoRecord(data)) {
        removableIds.add(d.id);
        continue;
      }
      keptItems.push(mapDocToClothing(d.id, data));
    }

    // Deduplicate double posts (keep seller uploads, Cloudinary URLs, newest copy)
    const dedupeMap = new Map<string, ClothingItem>();
    for (const item of keptItems) {
      const key = buildDuplicateGroupKey(item);
      const prev = dedupeMap.get(key);
      if (!prev) {
        dedupeMap.set(key, item);
      } else {
        const winner = pickPreferredDuplicate(prev, item);
        const loser = winner.id === prev.id ? item : prev;
        dedupeMap.set(key, winner);
        removableIds.add(loser.id);
      }
    }

    const existing = Array.from(dedupeMap.values());

    // Run one-time safe Firestore deletion for demo docs, Beige Hoodie, and duplicates
    if (!cleanupDone && !clothingSeedAttempted) {
      clothingSeedAttempted = true;
      for (const id of removableIds) {
        try {
          await deleteDoc(doc(db, CLOTHING_COLLECTION, id));
        } catch {
          // Non-blocking: UI already excludes all removableIds even if client delete is blocked
        }
      }
      await markDemoCleared();
    }

    // Ensure Esmara sweater (বিসমিল্লাহ স্টোর) stays intact with its Cloudinary URL
    const matchingSweater = existing.find((item) =>
      isEsmaraSweaterRecord(item.name, item.imageUrl),
    );
    if (matchingSweater) {
      const patch: Record<string, string> = {};
      if (
        matchingSweater.sellerName === 'Oriyelle.com স্টুডিও' ||
        matchingSweater.shopName === 'Oriyelle.com স্টুডিও'
      ) {
        matchingSweater.sellerName = 'বিসমিল্লাহ স্টোর';
        matchingSweater.shopName = 'বিসমিল্লাহ স্টোর';
        patch.sellerName = 'বিসমিল্লাহ স্টোর';
        patch.shopName = 'বিসমিল্লাহ স্টোর';
      }
      if (matchingSweater.imageUrl === LEGACY_WOMENS_SWEATER_LOCAL_IMAGE) {
        matchingSweater.imageUrl = USER_UPLOADED_WOMENS_SWEATER.imageUrl;
        patch.imageUrl = USER_UPLOADED_WOMENS_SWEATER.imageUrl;
      }
      if (Object.keys(patch).length > 0) {
        try {
          await updateDoc(
            doc(db, CLOTHING_COLLECTION, matchingSweater.id),
            patch,
          );
        } catch {
          // Keep updated fields in memory even if write fails
        }
      }
    } else if (!womensWinterGenjiSeeded) {
      try {
        const docRef = await addDoc(clothingRef, USER_UPLOADED_WOMENS_SWEATER);
        existing.push({id: docRef.id, ...USER_UPLOADED_WOMENS_SWEATER});
        await setDoc(
          doc(db, CLOTHING_COLLECTION, CATALOG_META_DOC_ID),
          {
            __isMetaConfig: true,
            seededWomensWinterGenjiV1: true,
            updatedAt: new Date().toISOString(),
          },
          {merge: true},
        );
      } catch {
        existing.push({
          id: 'user-womens-winter-genji-esmara',
          ...USER_UPLOADED_WOMENS_SWEATER,
        });
      }
    }

    return {
      clothing: existing.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
      offerSettings: parseOfferSettingsFromMetaData(metaData),
      sellerLocations: parseSellerLocationsFromMetaData(metaData),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CLOTHING_COLLECTION);
  }
}

export async function fetchClothingWithAutoSeed(): Promise<ClothingItem[]> {
  const {clothing} = await fetchCatalogBootstrap();
  return clothing;
}

/**
 * Deletes demo clothing products, the removed Beige Hoodie, and duplicate posts
 * while keeping Esmara and every real merchant upload safely untouched in Firestore.
 */
export async function clearDemoProductsInFirestore(): Promise<{
  deletedClothing: number;
}> {
  let deletedClothing = 0;

  try {
    const clothingSnap = await getDocs(
      query(collection(db, CLOTHING_COLLECTION), limit(250)),
    );

    const toDelete = new Set<string>();
    const keptItems: ClothingItem[] = [];

    for (const d of clothingSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (d.id === CATALOG_META_DOC_ID || data.__isMetaConfig === true) {
        continue;
      }
      if (isRemovableDemoRecord(data)) {
        toDelete.add(d.id);
      } else {
        keptItems.push(mapDocToClothing(d.id, data));
      }
    }

    // Also delete duplicate copies, keeping the newest/preferred copy of each item
    const dedupeMap = new Map<string, ClothingItem>();
    for (const item of keptItems) {
      const key = buildDuplicateGroupKey(item);
      const prev = dedupeMap.get(key);
      if (!prev) {
        dedupeMap.set(key, item);
      } else {
        const winner = pickPreferredDuplicate(prev, item);
        const loser = winner.id === prev.id ? item : prev;
        dedupeMap.set(key, winner);
        toDelete.add(loser.id);
      }
    }

    for (const id of toDelete) {
      await deleteDoc(doc(db, CLOTHING_COLLECTION, id));
      deletedClothing += 1;
    }

    await markDemoCleared();
    return {deletedClothing};
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CLOTHING_COLLECTION);
  }
}

export interface NewClothingInput {
  name: string;
  sellerName: string;
  category: string;
  sizes: string[];
  colors: string[];
  price: number;
  description: string;
  imageUrl: string;
  availability?: ClothingAvailability;
  specNote?: string;
  widthInfo?: string;
  fabricType?: string;
  shrinkageNote?: string;
  ageRange?: string;
}

export async function addClothingBySeller(
  input: NewClothingInput,
): Promise<ClothingItem> {
  if (input.imageUrl.length > 900_000) {
    throw new Error(
      'Compressed image is too large. Please select a smaller photo.',
    );
  }
  const cleanSizes = input.sizes.map((s) => s.trim()).filter(Boolean);
  const cleanColors = input.colors.map((c) => c.trim()).filter(Boolean);

  const payload: Omit<ClothingItem, 'id'> = {
    name: input.name.trim(),
    sellerName: input.sellerName.trim(),
    category: normalizeCategoryName(input.category),
    sizes: cleanSizes.length > 0 ? cleanSizes : ['M', 'L', 'XL'],
    colors: cleanColors.length > 0 ? cleanColors : ['স্ট্যান্ডার্ড'],
    price: Math.max(1, Math.round(input.price)),
    description: input.description.trim(),
    imageUrl: input.imageUrl,
    availability: input.availability || 'Available',
    createdAt: new Date().toISOString(),
    ...(input.specNote?.trim() ? {specNote: input.specNote.trim()} : {}),
    ...(input.widthInfo?.trim() ? {widthInfo: input.widthInfo.trim()} : {}),
    ...(input.fabricType?.trim() ? {fabricType: input.fabricType.trim()} : {}),
    ...(input.shrinkageNote?.trim()
      ? {shrinkageNote: input.shrinkageNote.trim()}
      : {}),
    ...(input.ageRange?.trim() ? {ageRange: input.ageRange.trim()} : {}),
  };

  try {
    const docRef = await addDoc(collection(db, CLOTHING_COLLECTION), payload);
    return {id: docRef.id, ...payload};
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CLOTHING_COLLECTION);
  }
}

export async function updateClothingAvailabilityInFirestore(
  clothingId: string,
  availability: ClothingAvailability,
): Promise<void> {
  try {
    await updateDoc(doc(db, CLOTHING_COLLECTION, clothingId), {availability});
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CLOTHING_COLLECTION}/${clothingId}`,
    );
  }
}

export async function updateClothingPriceAndStockInFirestore(
  clothingId: string,
  price: number,
  availability: ClothingAvailability,
): Promise<void> {
  const safePrice = Math.max(1, Math.round(price));
  try {
    await updateDoc(doc(db, CLOTHING_COLLECTION, clothingId), {
      price: safePrice,
      availability,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CLOTHING_COLLECTION}/${clothingId}`,
    );
  }
}

export async function deleteClothingFromFirestore(
  clothingId: string,
): Promise<void> {
  try {
    await deleteDoc(doc(db, CLOTHING_COLLECTION, clothingId));
    await markDemoCleared();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CLOTHING_COLLECTION}/${clothingId}`,
    );
  }
}

export interface CreateClothingOrderInput {
  item: ClothingItem;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
  selectedAgeRange?: string;
  unitPriceOverride?: number;
  quantity: number;
  deliveryAreaId: DeliveryAreaId;
  deliveryAreaLabelOverride?: string;
  deliveryChargeOverride?: number;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  notes?: string;
}

export async function createClothingOrderInFirestore(
  input: CreateClothingOrderInput,
): Promise<StoreOrder> {
  const areaOption =
    DELIVERY_AREAS.find((a) => a.id === input.deliveryAreaId) ??
    DELIVERY_AREAS[1];
  const qty = Math.max(1, Math.round(input.quantity));
  const unitPrice = Math.max(
    1,
    Math.round(input.unitPriceOverride ?? input.item.price),
  );
  const subtotalAmount = unitPrice * qty;
  const deliveryCharge =
    typeof input.deliveryChargeOverride === 'number'
      ? Math.max(0, Math.round(input.deliveryChargeOverride))
      : areaOption.charge;
  const deliveryArea =
    input.deliveryAreaLabelOverride?.trim() || areaOption.shortBn;
  const totalAmount = subtotalAmount + deliveryCharge;
  const suffix = Math.floor(1000 + Math.random() * 9000);

  const publicShopName = input.item.shopName?.trim() || input.item.sellerName;
  const sellerId = input.item.sellerId?.trim() || undefined;

  const payload: Omit<StoreOrder, 'id'> = {
    orderNumber: `ORY-${suffix}`,
    productCategory: 'clothing',
    itemId: input.item.id,
    itemName: input.item.name,
    itemImageUrl: input.item.imageUrl,
    sellerName: publicShopName,
    shopName: publicShopName,
    ...(sellerId ? {sellerId} : {}),
    unitPrice,
    quantity: qty,
    ...(input.selectedSize ? {selectedSize: input.selectedSize} : {}),
    ...(input.selectedColor ? {selectedColor: input.selectedColor} : {}),
    ...(input.selectedYards ? {selectedYards: input.selectedYards} : {}),
    ...(input.selectedAgeRange
      ? {selectedAgeRange: input.selectedAgeRange}
      : {}),
    deliveryAreaId: input.deliveryAreaId,
    deliveryArea,
    deliveryCharge,
    subtotalAmount,
    totalAmount,
    paymentMethod: 'cod',
    advanceAmount: 0,
    remainingAmount: totalAmount,
    customerName: input.customerName.trim(),
    phoneNumber: input.phoneNumber.trim(),
    fullAddress: input.fullAddress.trim(),
    ...(input.notes?.trim() ? {notes: input.notes.trim()} : {}),
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };

  try {
    const docRef = await addDoc(collection(db, ORDERS_COLLECTION), payload);
    return {id: docRef.id, ...payload};
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ORDERS_COLLECTION);
  }
}

export interface CreateCartOrderInput {
  cartItems: CartLineItem[];
  deliveryAreaId: DeliveryAreaId;
  deliveryAreaLabelOverride?: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  notes?: string;
  discountAmount?: number;
  promoCode?: string;
  deliveryChargeOverride?: number;
}

export async function fetchOfferSettingsFromFirestore(): Promise<OfferSettings> {
  try {
    const snap = await getDocs(
      query(collection(db, CLOTHING_COLLECTION), limit(120)),
    );
    const metaDoc = snap.docs.find((d) => d.id === CATALOG_META_DOC_ID);
    const data = metaDoc?.data() as Record<string, unknown> | undefined;
    return parseOfferSettingsFromMetaData(data);
  } catch {
    return DEFAULT_OFFER_SETTINGS;
  }
}

export async function saveOfferSettingsToFirestore(
  settings: OfferSettings,
): Promise<OfferSettings> {
  const clean: OfferSettings = {
    enabled: Boolean(settings.enabled),
    minItems: Math.max(1, Math.round(settings.minItems || 2)),
    mode: settings.mode,
    value: Math.max(0, Number(settings.value) || 0),
    noteBn: (settings.noteBn || '').trim() || DEFAULT_OFFER_SETTINGS.noteBn,
  };
  await setDoc(
    doc(db, CLOTHING_COLLECTION, CATALOG_META_DOC_ID),
    {
      __isMetaConfig: true,
      offerSettings: clean,
      updatedAt: new Date().toISOString(),
    },
    {merge: true},
  );
  return clean;
}

export async function fetchSellerLocationsFromFirestore(): Promise<SellerLocationsMap> {
  try {
    const snap = await getDocs(
      query(collection(db, CLOTHING_COLLECTION), limit(120)),
    );
    const metaDoc = snap.docs.find((d) => d.id === CATALOG_META_DOC_ID);
    const data = metaDoc?.data() as Record<string, unknown> | undefined;
    return parseSellerLocationsFromMetaData(data);
  } catch {
    return {};
  }
}

export async function saveSellerLocationsToFirestore(
  locations: SellerLocationsMap,
): Promise<SellerLocationsMap> {
  const clean: SellerLocationsMap = {};
  for (const [rawName, loc] of Object.entries(locations)) {
    const name = rawName.trim();
    if (!name) continue;
    clean[name] = {
      districtId: loc.districtId,
      thanaId: loc.thanaId,
      unionId: loc.unionId,
      ...(loc.gpsCoords
        ? {
            gpsCoords: {
              lat: Number(loc.gpsCoords.lat.toFixed(6)),
              lng: Number(loc.gpsCoords.lng.toFixed(6)),
            },
          }
        : {}),
    };
  }
  await setDoc(
    doc(db, CLOTHING_COLLECTION, CATALOG_META_DOC_ID),
    {
      __isMetaConfig: true,
      sellerLocations: clean,
      updatedAt: new Date().toISOString(),
    },
    {merge: true},
  );
  return clean;
}

export async function createSplitCartOrdersInFirestore(
  input: CreateCartOrderInput,
): Promise<StoreOrder[]> {
  if (input.cartItems.length === 0) {
    throw new Error('আপনার কার্টে কোনো পণ্য নেই।');
  }

  const areaOption =
    DELIVERY_AREAS.find((a) => a.id === input.deliveryAreaId) ??
    DELIVERY_AREAS[1];

  // Group cart items by sellerId (falling back to public shop name for legacy items)
  const groupMap = new Map<
    string,
    {sellerId?: string; shopName: string; lines: CartLineItem[]}
  >();
  for (const line of input.cartItems) {
    const publicShopName = line.item.shopName?.trim() || line.item.sellerName;
    const sellerId = line.item.sellerId?.trim() || undefined;
    const key = sellerId || publicShopName || 'oriyelle_default';
    const existing = groupMap.get(key);
    if (existing) {
      existing.lines.push(line);
    } else {
      groupMap.set(key, {sellerId, shopName: publicShopName, lines: [line]});
    }
  }

  const groups = Array.from(groupMap.values());
  const isSplit = groups.length > 1;
  const totalCartSubtotal = input.cartItems.reduce(
    (sum, line) => sum + Math.max(1, Math.round(line.unitPrice)) * Math.max(1, Math.round(line.quantity)),
    0,
  );
  const totalDiscount = Math.min(
    Math.max(0, Math.round(input.discountAmount || 0)),
    totalCartSubtotal,
  );
  const baseDeliveryCharge =
    typeof input.deliveryChargeOverride === 'number'
      ? Math.max(0, Math.round(input.deliveryChargeOverride))
      : areaOption.charge;

  const batchSuffix = Math.floor(1000 + Math.random() * 9000);
  const orderGroupId = isSplit ? `GRP-${batchSuffix}` : undefined;
  const createdAt = new Date().toISOString();

  // Allocate discount cleanly across groups with exact rounding reconciliation
  const groupSubtotals = groups.map((group) =>
    group.lines.reduce(
      (sum, line) =>
        sum +
        Math.max(1, Math.round(line.unitPrice)) *
          Math.max(1, Math.round(line.quantity)),
      0,
    ),
  );
  const groupDiscounts = groups.map((_g, idx) => {
    if (totalDiscount <= 0 || totalCartSubtotal <= 0) return 0;
    if (!isSplit) return totalDiscount;
    return Math.min(
      groupSubtotals[idx],
      Math.floor((totalDiscount * groupSubtotals[idx]) / totalCartSubtotal),
    );
  });
  if (isSplit && totalDiscount > 0) {
    const allocated = groupDiscounts.reduce((sum, v) => sum + v, 0);
    const remainder = totalDiscount - allocated;
    if (remainder > 0) {
      groupDiscounts[0] = Math.min(
        groupSubtotals[0],
        groupDiscounts[0] + remainder,
      );
    }
  }

  try {
    const createdOrders: StoreOrder[] = [];
    for (let idx = 0; idx < groups.length; idx++) {
      const group = groups[idx];
      const orderItems: OrderLineItem[] = group.lines.map((line) => {
        const lineShopName = line.item.shopName?.trim() || line.item.sellerName;
        const lineSellerId = line.item.sellerId?.trim() || undefined;
        return {
          productId: line.item.id,
          name: line.item.name,
          sellerName: lineShopName,
          shopName: lineShopName,
          ...(lineSellerId ? {sellerId: lineSellerId} : {}),
          imageUrl: line.item.imageUrl,
          quantity: Math.max(1, Math.round(line.quantity)),
          unitPrice: Math.max(1, Math.round(line.unitPrice)),
          ...(line.selectedSize ? {selectedSize: line.selectedSize} : {}),
          ...(line.selectedColor ? {selectedColor: line.selectedColor} : {}),
          ...(line.selectedYards ? {selectedYards: line.selectedYards} : {}),
        };
      });

      const totalQty = orderItems.reduce((sum, line) => sum + line.quantity, 0);
      const rawSubtotal = groupSubtotals[idx];
      const discountAmount = groupDiscounts[idx];
      // Charge delivery fee once on the first split order only
      const deliveryCharge = idx === 0 ? baseDeliveryCharge : 0;
      const totalAmount = Math.max(
        0,
        rawSubtotal - discountAmount + deliveryCharge,
      );
      const firstItem = orderItems[0];

      const summaryName =
        orderItems.length === 1
          ? firstItem.name
          : `${firstItem.name} + আরও ${orderItems.length - 1}টি পণ্য`;

      const orderNumber = isSplit
        ? `ORY-${batchSuffix}-${idx + 1}`
        : `ORY-${batchSuffix}`;

      const splitNote = isSplit
        ? idx === 0
          ? `[গ্রুপ অর্ডার ${orderGroupId} (${idx + 1}/${groups.length}): সম্পূর্ণ ডেলিভারি চার্জ এই অর্ডারে যুক্ত]`
          : `[গ্রুপ অর্ডার ${orderGroupId} (${idx + 1}/${groups.length}): ডেলিভারি চার্জ প্রথম অর্ডারে যুক্ত]`
        : '';
      const mergedNotes = [input.notes?.trim(), splitNote]
        .filter(Boolean)
        .join(' · ');

      const payload: Omit<StoreOrder, 'id'> = {
        orderNumber,
        ...(orderGroupId ? {orderGroupId} : {}),
        productCategory: 'clothing',
        itemId: firstItem.productId,
        itemName: summaryName,
        itemImageUrl: firstItem.imageUrl,
        sellerName: group.shopName,
        shopName: group.shopName,
        ...(group.sellerId ? {sellerId: group.sellerId} : {}),
        unitPrice: firstItem.unitPrice,
        quantity: totalQty,
        ...(orderItems.length === 1 && firstItem.selectedSize
          ? {selectedSize: firstItem.selectedSize}
          : {}),
        ...(orderItems.length === 1 && firstItem.selectedColor
          ? {selectedColor: firstItem.selectedColor}
          : {}),
        ...(orderItems.length === 1 && firstItem.selectedYards
          ? {selectedYards: firstItem.selectedYards}
          : {}),
        items: orderItems,
        deliveryAreaId: input.deliveryAreaId,
        deliveryArea:
          input.deliveryAreaLabelOverride?.trim() || areaOption.shortBn,
        deliveryCharge,
        subtotalAmount: rawSubtotal,
        ...(discountAmount > 0 ? {discountAmount} : {}),
        ...(discountAmount > 0 && input.promoCode
          ? {promoCode: input.promoCode}
          : {}),
        totalAmount,
        paymentMethod: 'cod',
        advanceAmount: 0,
        remainingAmount: totalAmount,
        customerName: input.customerName.trim(),
        phoneNumber: input.phoneNumber.trim(),
        fullAddress: input.fullAddress.trim(),
        ...(mergedNotes ? {notes: mergedNotes} : {}),
        status: 'Pending',
        createdAt,
      };

      const docRef = await addDoc(collection(db, ORDERS_COLLECTION), payload);
      createdOrders.push({id: docRef.id, ...payload});
    }

    return createdOrders;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ORDERS_COLLECTION);
  }
}

export async function createCartOrderInFirestore(
  input: CreateCartOrderInput,
): Promise<StoreOrder> {
  const created = await createSplitCartOrdersInFirestore(input);
  return created[0];
}

/**
 * Fetches clothing orders only so historical cake orders stay preserved
 * safely in Firestore without cluttering the clothing storefront or Owner Panel.
 */
export async function fetchOrdersFromFirestore(): Promise<StoreOrder[]> {
  try {
    const snapshot = await getDocs(
      query(collection(db, ORDERS_COLLECTION), limit(200)),
    );

    const orders: StoreOrder[] = [];

    for (const d of snapshot.docs) {
      const data = d.data() as Record<string, unknown>;

      const isClothingOrder =
        data.productCategory === 'clothing' ||
        (data.productCategory !== 'cake' &&
          data.paymentMethod === 'cod' &&
          !data.deliveryDate &&
          !data.selectedWeight &&
          !data.cakeId);

      if (!isClothingOrder) {
        continue;
      }

      const firstLineItem =
        Array.isArray(data.items) &&
        data.items.length > 0 &&
        typeof data.items[0] === 'object' &&
        data.items[0] !== null
          ? (data.items[0] as Record<string, unknown>)
          : null;

      const deliveryCharge = Number(data.deliveryCharge) || 60;
      const validIds = new Set<string>([
        'joydebpur_0_3',
        'chowrasta_3_8',
        'tongi_8_15',
        'sreepur_15_plus',
        'outside_gazipur',
        'gps_distance',
        'inside_gazipur',
        'custom_address',
      ]);
      const deliveryAreaId: DeliveryAreaId =
        typeof data.deliveryAreaId === 'string' &&
        validIds.has(data.deliveryAreaId)
          ? (data.deliveryAreaId as DeliveryAreaId)
          : deliveryCharge >= 120
            ? 'outside_gazipur'
            : deliveryCharge >= 100
              ? 'sreepur_15_plus'
              : deliveryCharge >= 80
                ? 'tongi_8_15'
                : deliveryCharge <= 40
                  ? 'joydebpur_0_3'
                  : 'chowrasta_3_8';
      const fallbackArea =
        DELIVERY_AREAS.find((a) => a.id === deliveryAreaId)?.shortBn ||
        'গাজীপুর চৌরাস্তা / বোর্ডবাজার / সালনা (৩–৮ কিমি)';

      const totalAmount = Number(data.totalAmount) || 0;
      const subtotalAmount =
        Number(data.subtotalAmount) || Math.max(0, totalAmount - deliveryCharge);
      const quantity = Math.max(
        1,
        Number(data.quantity) || Number(firstLineItem?.quantity) || 1,
      );
      const unitPrice =
        Number(data.unitPrice) ||
        Number(firstLineItem?.unitPrice) ||
        Math.round(subtotalAmount / quantity);

      const isAdvance = data.paymentMethod === 'advance_25_trx';
      const advanceAmount = isAdvance
        ? Number(data.advanceAmount) || Math.round(totalAmount * 0.25)
        : 0;
      const remainingAmount =
        Number(data.remainingAmount) || Math.max(0, totalAmount - advanceAmount);

      const itemName =
        typeof data.itemName === 'string' && data.itemName.trim()
          ? data.itemName
          : typeof firstLineItem?.name === 'string'
            ? firstLineItem.name
            : 'পোশাক';

      const itemImageUrl =
        typeof data.itemImageUrl === 'string'
          ? data.itemImageUrl
          : typeof firstLineItem?.imageUrl === 'string'
            ? firstLineItem.imageUrl
            : '';

      const parsedItems: OrderLineItem[] | undefined = Array.isArray(data.items)
        ? data.items
            .filter(
              (entry): entry is Record<string, unknown> =>
                typeof entry === 'object' && entry !== null,
            )
            .map((entry) => ({
              productId:
                typeof entry.productId === 'string' ? entry.productId : '',
              name: typeof entry.name === 'string' ? entry.name : 'পোশাক',
              sellerName:
                typeof entry.shopName === 'string' && entry.shopName.trim()
                  ? entry.shopName.trim()
                  : typeof entry.sellerName === 'string'
                    ? entry.sellerName
                    : 'Oriyelle.com শপ',
              sellerId:
                typeof entry.sellerId === 'string' && entry.sellerId.trim()
                  ? entry.sellerId.trim()
                  : undefined,
              shopName:
                typeof entry.shopName === 'string' && entry.shopName.trim()
                  ? entry.shopName.trim()
                  : undefined,
              imageUrl:
                typeof entry.imageUrl === 'string' ? entry.imageUrl : '',
              quantity: Math.max(1, Number(entry.quantity) || 1),
              unitPrice: Math.max(0, Number(entry.unitPrice) || 0),
              selectedSize:
                typeof entry.selectedSize === 'string'
                  ? entry.selectedSize
                  : undefined,
              selectedColor:
                typeof entry.selectedColor === 'string'
                  ? entry.selectedColor
                  : undefined,
              selectedYards:
                typeof entry.selectedYards === 'number'
                  ? entry.selectedYards
                  : undefined,
            }))
        : undefined;

      const discountAmount =
        typeof data.discountAmount === 'number' && data.discountAmount > 0
          ? data.discountAmount
          : undefined;
      const promoCode =
        typeof data.promoCode === 'string' && data.promoCode.trim()
          ? data.promoCode.trim()
          : undefined;

      orders.push({
        id: d.id,
        orderNumber:
          typeof data.orderNumber === 'string'
            ? data.orderNumber
            : `ORY-${d.id.slice(0, 4).toUpperCase()}`,
        orderGroupId:
          typeof data.orderGroupId === 'string' ? data.orderGroupId : undefined,
        productCategory: 'clothing',
        itemId:
          typeof data.itemId === 'string'
            ? data.itemId
            : typeof firstLineItem?.productId === 'string'
              ? firstLineItem.productId
              : '',
        itemName,
        itemImageUrl,
        sellerName:
          typeof data.shopName === 'string' && data.shopName.trim()
            ? data.shopName.trim()
            : typeof data.sellerName === 'string' && data.sellerName.trim()
              ? data.sellerName
              : typeof firstLineItem?.sellerName === 'string'
                ? firstLineItem.sellerName
                : 'Oriyelle.com শপ',
        sellerId:
          typeof data.sellerId === 'string' && data.sellerId.trim()
            ? data.sellerId.trim()
            : undefined,
        shopName:
          typeof data.shopName === 'string' && data.shopName.trim()
            ? data.shopName.trim()
            : undefined,
        unitPrice,
        quantity,
        selectedYards:
          typeof data.selectedYards === 'number'
            ? data.selectedYards
            : undefined,
        selectedAgeRange:
          typeof data.selectedAgeRange === 'string'
            ? data.selectedAgeRange
            : undefined,
        selectedSize:
          typeof data.selectedSize === 'string' ? data.selectedSize : undefined,
        selectedColor:
          typeof data.selectedColor === 'string'
            ? data.selectedColor
            : undefined,
        items: parsedItems,
        deliveryAreaId,
        deliveryArea:
          typeof data.deliveryArea === 'string' && data.deliveryArea.trim()
            ? data.deliveryArea
            : fallbackArea,
        deliveryCharge,
        subtotalAmount,
        discountAmount,
        promoCode,
        totalAmount,
        paymentMethod: isAdvance ? 'advance_25_trx' : 'cod',
        advanceAmount,
        remainingAmount,
        trxId: typeof data.trxId === 'string' ? data.trxId : undefined,
        customerName:
          typeof data.customerName === 'string' ? data.customerName : 'Customer',
        phoneNumber:
          typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
        fullAddress:
          typeof data.fullAddress === 'string' ? data.fullAddress : '',
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        status: normalizeOrderStatus(data.status),
        createdAt:
          typeof data.createdAt === 'string'
            ? data.createdAt
            : new Date().toISOString(),
        feedbackTopics: Array.isArray(data.feedbackTopics)
          ? data.feedbackTopics.filter(
              (t): t is string => typeof t === 'string' && !!t.trim(),
            )
          : undefined,
        feedbackNote:
          typeof data.feedbackNote === 'string' && data.feedbackNote.trim()
            ? data.feedbackNote.trim()
            : undefined,
        feedbackSubmittedAt:
          typeof data.feedbackSubmittedAt === 'string'
            ? data.feedbackSubmittedAt
            : undefined,
      });
    }

    return orders.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ORDERS_COLLECTION);
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, ORDERS_COLLECTION, orderId), {status});
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${ORDERS_COLLECTION}/${orderId}`,
    );
  }
}

export async function saveOrderCustomerFeedbackInFirestore(
  orderId: string,
  topics: string[],
  note: string,
): Promise<{
  feedbackTopics: string[];
  feedbackNote?: string;
  feedbackSubmittedAt: string;
}> {
  const cleanTopics = Array.from(
    new Set(topics.map((t) => t.trim()).filter(Boolean)),
  ).slice(0, 10);
  const cleanNote = note.trim().slice(0, 300);
  const feedbackSubmittedAt = new Date().toISOString();

  const payload: Record<string, unknown> = {
    feedbackTopics: cleanTopics,
    feedbackSubmittedAt,
    ...(cleanNote ? {feedbackNote: cleanNote} : {}),
  };

  try {
    await updateDoc(doc(db, ORDERS_COLLECTION, orderId), payload);
    return {
      feedbackTopics: cleanTopics,
      ...(cleanNote ? {feedbackNote: cleanNote} : {}),
      feedbackSubmittedAt,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${ORDERS_COLLECTION}/${orderId}`,
    );
  }
}
