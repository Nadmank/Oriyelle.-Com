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
  DELIVERY_AREAS,
  type ClothingAvailability,
  type ClothingItem,
  type DeliveryAreaId,
  type OrderStatus,
  type StoreOrder,
} from '../types';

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
]);

async function markDemoCleared(): Promise<void> {
  clothingSeedAttempted = true;
  try {
    await setDoc(doc(db, CLOTHING_COLLECTION, CATALOG_META_DOC_ID), {
      __isMetaConfig: true,
      demoCleared: true,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking fallback if rules reject meta write
  }
}

const SAMPLE_SEED_CLOTHING: Omit<ClothingItem, 'id'>[] = [
  {
    name: 'ব্লক-প্রিন্ট সুতি লন থান কাপড়',
    sellerName: 'গাজীপুর ফেব্রিক্স হাউস',
    category: 'থান/গজ কাপড়',
    sizes: ['২ গজ', '২.৫ গজ', '৩ গজ', '৩.৫ গজ'],
    colors: ['টিল সবুজ', 'আইভরি', 'মেরুন'],
    price: 180,
    description:
      'গরম আবহাওয়ার জন্য নরম ও বাতাস চলাচলযোগ্য খাঁটি সুতি লন থান কাপড়।',
    imageUrl: '/src/assets/images/fabric_cotton_yardage_1796779648230.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T11:30:00.000Z',
    widthInfo: '৪৪ ইঞ্চি',
    fabricType: '১০০% সুতি লন (ভয়েল ফিনিশ)',
    shrinkageNote: 'রঙ পাকা; প্রথম ধোয়ায় ~২% হালকা সঙ্কোচন হতে পারে',
  },
  {
    name: 'চিকনকারি প্রিন্টেড কটন গজ কাপড়',
    sellerName: 'গাজীপুর ফেব্রিক্স হাউস',
    category: 'থান/গজ কাপড়',
    sizes: ['২ গজ', '২.৫ গজ', '৩ গজ', '৩.৫ গজ'],
    colors: ['সাদা ক্রিম', 'জলপাই সবুজ'],
    price: 220,
    description:
      'কুর্তি ও ঘেরওয়ালা জামা বানানোর উপযোগী মসৃণ প্রিমিয়াম সুতি গজ কাপড়।',
    imageUrl: '/src/assets/images/fabric_cotton_yardage_1796779648230.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T11:15:00.000Z',
    widthInfo: '৪৪ ইঞ্চি',
    fabricType: 'সুতি পপলিন ও চিকনকারি',
    shrinkageNote: 'হালকা শ্যাম্পু ওয়াশে রঙ ঠিক থাকে; প্রায় ১.৫% সঙ্কোচন',
  },
  {
    name: 'প্লিটেড মডেস্ট বোরকা ও জর্জেট ওড়না সেট',
    sellerName: 'নূর বুটিকস',
    category: 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
    sizes: ['৫২', '৫৪', '৫৬'],
    colors: ['ডিপ প্লাম', 'কালো'],
    price: 1950,
    description:
      'দুবাই চেরি ও সফট জর্জেট কাপড়ে তৈরি রেডিমেড প্লিটেড বোরকা এবং ম্যাচিং ওড়না।',
    imageUrl: '/src/assets/images/clothing_modest_borka_orna_1796779649662.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T11:00:00.000Z',
  },
  {
    name: 'জর্জেট এমব্রয়ডারি ওড়না কম্বো',
    sellerName: 'নূর বুটিকস',
    category: 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
    sizes: ['২.৫ গজ দৈর্ঘ্য', '২ পিস ওড়না কম্বো'],
    colors: ['মেরুন ও প্লাম', 'আইভরি'],
    price: 750,
    description:
      'সফট জর্জেট ফেব্রিকের ওপর সূক্ষ্ম সুতার কাজ করা লম্বা ওড়না (কম্বো বা সিঙ্গেল)।',
    imageUrl: '/src/assets/images/clothing_modest_borka_orna_1796779649662.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T10:50:00.000Z',
  },
  {
    name: 'হ্যান্ডলুম জামদানি কুর্তি',
    sellerName: 'চারু ক্রাফট বুটিক',
    category: 'মেয়েদের পোশাক',
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['ব্লাশ রোজ', 'ক্রিম গোল্ড'],
    price: 1650,
    description:
      'মসলিন-সুতি মিশ্রণে বোনা আরামদায়ক ও রুচিশীল মেয়েদের জামদানি কুর্তি।',
    imageUrl: '/src/assets/images/clothing_jamdani_kurti_1796715664992.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T10:30:00.000Z',
  },
  {
    name: 'এমব্রয়ডারি সুতি পাঞ্জাবি',
    sellerName: 'ঢাকা লুম স্টুডিও',
    category: 'ছেলেদের পোশাক',
    sizes: ['M', 'L', 'XL', 'XXL'],
    colors: ['ডিপ মেরুন', 'আইভরি'],
    price: 1850,
    description:
      '১০০% কমবড কটন কাপড়ে কলার এমব্রয়ডারিসহ ছেলেদের স্টাইলিশ পাঞ্জাবি।',
    imageUrl: '/src/assets/images/clothing_embroidered_panjabi_1796715663222.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T10:15:00.000Z',
  },
  {
    name: 'টেলরড লিনেন ক্যাজুয়াল শার্ট',
    sellerName: 'ঢাকা লুম স্টুডিও',
    category: 'ছেলেদের পোশাক',
    sizes: ['M', 'L', 'XL'],
    colors: ['ওটমিল', 'অলিভ সেজ'],
    price: 1450,
    description:
      'হালকা প্রি-ওয়াশড লিনেন-কটন ছেলেদের শার্ট, সারা দিন আরামদায়ক ফিটিং।',
    imageUrl: '/src/assets/images/clothing_linen_shirt_1796715662391.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T10:00:00.000Z',
  },
  {
    name: 'বাচ্চাদের উৎসবের সুতি পাঞ্জাবি ও ফ্রক সেট',
    sellerName: 'লিটল ব্লুমস ঢাকা',
    category: 'বাচ্চাদের পোশাক',
    sizes: ['২–৪ বছর', '৫–৮ বছর'],
    colors: ['প্যাস্টেল গোলাপি', 'ফ্লোরাল সাদা'],
    price: 950,
    description:
      'বাচ্চাদের ত্বকের জন্য উপযোগী নরম সুতি কাপড়ের এমব্রয়ডারি পাঞ্জাবি ও ফ্লোরাল ফ্রক।',
    imageUrl: '/src/assets/images/clothing_kids_cotton_set_1796779650052.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T09:45:00.000Z',
    ageRange: '২–৪ বছর',
  },
  {
    name: 'ছোট শিশুদের আরামদায়ক সুতি ড্রেস সেট',
    sellerName: 'লিটল ব্লুমস ঢাকা',
    category: 'বাচ্চাদের পোশাক',
    sizes: ['০–১ বছর', '২–৪ বছর'],
    colors: ['ফ্লোরাল সাদা', 'হালকা মিন্ট'],
    price: 780,
    description:
      'নবজাতক ও ছোট শিশুদের জন্য ঘাম শুষে নেওয়ার মতো পাতলা সুতি কাপড়ের ড্রেস।',
    imageUrl: '/src/assets/images/clothing_kids_cotton_set_1796779650052.jpg',
    availability: 'Available',
    createdAt: '2026-12-04T09:30:00.000Z',
    ageRange: '০–১ বছর',
  },
];

function normalizeCategoryName(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return 'ছেলেদের পোশাক';

  const lower = val.toLowerCase();
  if (lower.includes('থান') || lower.includes('গজ') || lower.includes('fabric')) {
    return 'থান/গজ কাপড়';
  }
  if (
    lower.includes('রেডিমেড') ||
    lower.includes('বোরকা') ||
    lower.includes('ওড়না') ||
    lower.includes('থ্রি-পিস')
  ) {
    return 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)';
  }
  if (
    lower.includes('মেয়ে') ||
    lower.includes('women') ||
    lower === 'kurti' ||
    lower === 'sharee'
  ) {
    return 'মেয়েদের পোশাক';
  }
  if (
    lower.includes('বাচ্চা') ||
    lower.includes('kids') ||
    lower.includes('child')
  ) {
    return 'বাচ্চাদের পোশাক';
  }
  if (
    lower.includes('ছেলে') ||
    lower.includes('men') ||
    lower === 'panjabi' ||
    lower === 'shirt' ||
    lower === 'casual'
  ) {
    return 'ছেলেদের পোশাক';
  }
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

  return {
    id,
    name: typeof data.name === 'string' && data.name.trim() ? data.name : 'পোশাক',
    sellerName:
      typeof data.sellerName === 'string' && data.sellerName.trim()
        ? data.sellerName.trim()
        : 'Oriyelle.com শপ',
    category: normalizeCategoryName(data.category),
    sizes: rawSizes.length > 0 ? rawSizes : ['M', 'L', 'XL'],
    colors: rawColors.length > 0 ? rawColors : ['স্ট্যান্ডার্ড'],
    price: Math.max(0, Number(data.price) || 0),
    description:
      typeof data.description === 'string'
        ? data.description
        : 'আরামদায়ক ও মানসম্মত পোশাক।',
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    availability: normalizeClothingAvailability(data.availability),
    createdAt:
      typeof data.createdAt === 'string'
        ? data.createdAt
        : new Date().toISOString(),
    widthInfo: typeof data.widthInfo === 'string' ? data.widthInfo : undefined,
    fabricType:
      typeof data.fabricType === 'string' ? data.fabricType : undefined,
    shrinkageNote:
      typeof data.shrinkageNote === 'string' ? data.shrinkageNote : undefined,
    ageRange: typeof data.ageRange === 'string' ? data.ageRange : undefined,
  };
}

export async function fetchClothingWithAutoSeed(): Promise<ClothingItem[]> {
  try {
    const clothingRef = collection(db, CLOTHING_COLLECTION);
    const snapshot = await getDocs(query(clothingRef, limit(120)));

    let cleared = false;
    const productDocs = snapshot.docs.filter((d) => {
      const data = d.data() as Record<string, unknown>;
      if (d.id === CATALOG_META_DOC_ID || data.__isMetaConfig === true) {
        if (data.demoCleared === true) {
          cleared = true;
        }
        return false;
      }
      return true;
    });

    if (productDocs.length === 0 && !clothingSeedAttempted && !cleared) {
      clothingSeedAttempted = true;
      const seeded: ClothingItem[] = [];
      for (const sample of SAMPLE_SEED_CLOTHING) {
        const docRef = await addDoc(clothingRef, sample);
        seeded.push({id: docRef.id, ...sample});
      }
      return seeded.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    }

    const existing = productDocs.map((d) =>
      mapDocToClothing(d.id, d.data() as Record<string, unknown>),
    );

    if (!clothingSeedAttempted && !cleared) {
      clothingSeedAttempted = true;
      const existingCategories = new Set(existing.map((i) => i.category));
      const missingCategories = [
        'থান/গজ কাপড়',
        'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
        'বাচ্চাদের পোশাক',
      ].filter((cat) => !existingCategories.has(cat));

      if (missingCategories.length > 0) {
        const toAdd = SAMPLE_SEED_CLOTHING.filter((s) =>
          missingCategories.includes(s.category),
        );
        for (const sample of toAdd) {
          const docRef = await addDoc(clothingRef, sample);
          existing.push({id: docRef.id, ...sample});
        }
      }
    }

    return existing.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CLOTHING_COLLECTION);
  }
}

/**
 * Deletes only demo clothing products while keeping real clothing items
 * and all historical cake records safely untouched in Firestore.
 */
export async function clearDemoProductsInFirestore(): Promise<{
  deletedClothing: number;
}> {
  const demoClothingNames = new Set([
    ...SAMPLE_SEED_CLOTHING.map((c) => c.name),
    ...LEGACY_DEMO_CLOTHING_NAMES,
  ]);

  let deletedClothing = 0;

  try {
    const clothingSnap = await getDocs(
      query(collection(db, CLOTHING_COLLECTION), limit(200)),
    );

    for (const d of clothingSnap.docs) {
      const data = d.data() as Record<string, unknown>;
      if (d.id === CATALOG_META_DOC_ID || data.__isMetaConfig === true) {
        continue;
      }
      const name = typeof data.name === 'string' ? data.name : '';
      if (data.isDemo === true || demoClothingNames.has(name)) {
        await deleteDoc(doc(db, CLOTHING_COLLECTION, d.id));
        deletedClothing += 1;
      }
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
  paymentMethod: 'advance_25_trx' | 'cod';
  trxId?: string;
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
    DELIVERY_AREAS[0];
  const qty = Math.max(1, Math.round(input.quantity));
  const unitPrice = Math.max(
    1,
    Math.round(input.unitPriceOverride ?? input.item.price),
  );
  const subtotalAmount = unitPrice * qty;
  const deliveryCharge = areaOption.charge;
  const totalAmount = subtotalAmount + deliveryCharge;
  const isAdvance = input.paymentMethod === 'advance_25_trx';
  const advanceAmount = isAdvance ? Math.round(totalAmount * 0.25) : 0;
  const remainingAmount = totalAmount - advanceAmount;
  const suffix = Math.floor(1000 + Math.random() * 9000);

  const payload: Omit<StoreOrder, 'id'> = {
    orderNumber: `ORY-${suffix}`,
    productCategory: 'clothing',
    itemId: input.item.id,
    itemName: input.item.name,
    itemImageUrl: input.item.imageUrl,
    sellerName: input.item.sellerName,
    unitPrice,
    quantity: qty,
    ...(input.selectedSize ? {selectedSize: input.selectedSize} : {}),
    ...(input.selectedColor ? {selectedColor: input.selectedColor} : {}),
    ...(input.selectedYards ? {selectedYards: input.selectedYards} : {}),
    ...(input.selectedAgeRange
      ? {selectedAgeRange: input.selectedAgeRange}
      : {}),
    deliveryAreaId: areaOption.id,
    deliveryArea: areaOption.shortBn,
    deliveryCharge,
    subtotalAmount,
    totalAmount,
    paymentMethod: input.paymentMethod,
    advanceAmount,
    remainingAmount,
    ...(isAdvance && input.trxId?.trim()
      ? {trxId: input.trxId.trim().toUpperCase()}
      : {}),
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
      const deliveryAreaId: DeliveryAreaId =
        data.deliveryAreaId === 'outside_gazipur' || deliveryCharge >= 100
          ? 'outside_gazipur'
          : 'inside_gazipur';
      const fallbackArea =
        DELIVERY_AREAS.find((a) => a.id === deliveryAreaId)?.shortBn ||
        'গাজীপুরের ভেতরে';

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

      orders.push({
        id: d.id,
        orderNumber:
          typeof data.orderNumber === 'string'
            ? data.orderNumber
            : `ORY-${d.id.slice(0, 4).toUpperCase()}`,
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
          typeof data.sellerName === 'string' && data.sellerName.trim()
            ? data.sellerName
            : typeof firstLineItem?.sellerName === 'string'
              ? firstLineItem.sellerName
              : 'Oriyelle.com শপ',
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
        deliveryAreaId,
        deliveryArea:
          typeof data.deliveryArea === 'string' && data.deliveryArea.trim()
            ? data.deliveryArea
            : fallbackArea,
        deliveryCharge,
        subtotalAmount,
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
