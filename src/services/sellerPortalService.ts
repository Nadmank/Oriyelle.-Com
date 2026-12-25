import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../firebase';
import type {
  ClothingItem,
  OrderLineItem,
  OrderStatus,
  SellerSession,
  StoreOrder,
} from '../types';
import {isValidBdPhone, normalizeBdPhone} from '../utils/phoneValidation';

const SELLERS_COLLECTION = 'sellers';
const CLOTHING_COLLECTION = 'clothing';
const ORDERS_COLLECTION = 'orders';
const SELLER_SESSION_STORAGE_KEY = 'oriyelle_seller_session_v1';

function toIsoString(value: unknown): string {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as {toDate?: unknown}).toDate === 'function'
  ) {
    try {
      return (value as {toDate: () => Date}).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function validatePin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function loadSellerSession(): SellerSession | null {
  try {
    const raw = window.localStorage.getItem(SELLER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SellerSession>;
    if (
      typeof parsed.sellerId === 'string' &&
      parsed.sellerId.trim() &&
      typeof parsed.shopName === 'string' &&
      parsed.shopName.trim() &&
      typeof parsed.phone === 'string' &&
      parsed.phone.trim()
    ) {
      return {
        sellerId: parsed.sellerId.trim(),
        sellerName:
          typeof parsed.sellerName === 'string' ? parsed.sellerName.trim() : '',
        shopName: parsed.shopName.trim(),
        phone: parsed.phone.trim(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSellerSession(session: SellerSession): void {
  try {
    window.localStorage.setItem(
      SELLER_SESSION_STORAGE_KEY,
      JSON.stringify(session),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSellerSession(): void {
  try {
    window.localStorage.removeItem(SELLER_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface RegisterSellerInput {
  sellerName: string;
  phone: string;
  shopName: string;
  pin: string;
}

export async function registerSeller(
  input: RegisterSellerInput,
): Promise<SellerSession> {
  const sellerName = input.sellerName.trim();
  const shopName = input.shopName.trim();
  const rawPhone = input.phone.trim();
  const pin = input.pin.trim();

  if (!sellerName) {
    throw new Error('আপনার পূর্ণ নাম লিখুন। / Please enter your full name.');
  }
  if (!isValidBdPhone(rawPhone)) {
    throw new Error(
      'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)। / Enter a valid 11-digit BD phone number.',
    );
  }
  if (!shopName) {
    throw new Error(
      'আপনার শপের নাম লিখুন। / Please enter your public shop name.',
    );
  }
  if (!validatePin(pin)) {
    throw new Error(
      '৪ সংখ্যার একটি পিন (PIN) দিন। / Please enter a 4-digit numeric PIN.',
    );
  }

  const normalizedPhone = normalizeBdPhone(rawPhone);

  try {
    const existingSnap = await getDocs(
      query(
        collection(db, SELLERS_COLLECTION),
        where('phone', '==', normalizedPhone),
      ),
    );
    if (!existingSnap.empty) {
      throw new Error(
        'এই মোবাইল নম্বর দিয়ে আগেই একটি সেলার অ্যাকাউন্ট খোলা আছে। লগইন করুন। / This phone number is already registered. Please log in.',
      );
    }

    const docRef = await addDoc(collection(db, SELLERS_COLLECTION), {
      sellerName,
      phone: normalizedPhone,
      shopName,
      pin,
      createdAt: serverTimestamp(),
    });

    return {
      sellerId: docRef.id,
      sellerName,
      shopName,
      phone: normalizedPhone,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already registered')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, SELLERS_COLLECTION);
  }
}

export interface LoginSellerInput {
  phone: string;
  pin: string;
}

export async function loginSeller(
  input: LoginSellerInput,
): Promise<SellerSession> {
  const rawPhone = input.phone.trim();
  const pin = input.pin.trim();

  if (!isValidBdPhone(rawPhone)) {
    throw new Error(
      'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন। / Enter a valid 11-digit BD phone number.',
    );
  }
  if (!validatePin(pin)) {
    throw new Error(
      '৪ সংখ্যার পিন (PIN) দিন। / Please enter your 4-digit numeric PIN.',
    );
  }

  const normalizedPhone = normalizeBdPhone(rawPhone);

  try {
    const snap = await getDocs(
      query(
        collection(db, SELLERS_COLLECTION),
        where('phone', '==', normalizedPhone),
      ),
    );

    if (snap.empty) {
      throw new Error(
        'এই নম্বরে কোনো সেলার অ্যাকাউন্ট পাওয়া যায়নি। / No seller account found for this phone number.',
      );
    }

    const matchedDoc = snap.docs[0];
    const data = matchedDoc.data() as Record<string, unknown>;
    const savedPin = typeof data.pin === 'string' ? data.pin.trim() : '';

    if (savedPin !== pin) {
      throw new Error(
        'পিন (PIN) সঠিক নয়! আবার চেষ্টা করুন। / Incorrect PIN. Please try again.',
      );
    }

    return {
      sellerId: matchedDoc.id,
      sellerName:
        typeof data.sellerName === 'string' ? data.sellerName.trim() : '',
      shopName:
        typeof data.shopName === 'string' && data.shopName.trim()
          ? data.shopName.trim()
          : 'Oriyelle.com Shop',
      phone: normalizedPhone,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('No seller account') ||
        error.message.includes('Incorrect PIN'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, SELLERS_COLLECTION);
  }
}

export function subscribeSellerProducts(
  sellerId: string,
  onData: (items: ClothingItem[]) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const q = query(
    collection(db, CLOTHING_COLLECTION),
    where('sellerId', '==', sellerId),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClothingItem[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const shopName =
          typeof data.shopName === 'string' && data.shopName.trim()
            ? data.shopName.trim()
            : typeof data.sellerName === 'string' && data.sellerName.trim()
              ? data.sellerName.trim()
              : 'Oriyelle.com Shop';
        return {
          id: d.id,
          name:
            typeof data.name === 'string' && data.name.trim()
              ? data.name.trim()
              : 'পণ্য',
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
            typeof data.sellerId === 'string' ? data.sellerId : sellerId,
          shopName,
          category:
            typeof data.category === 'string' && data.category.trim()
              ? data.category.trim()
              : 'ছেলেদের পোশাক',
          sizes: Array.isArray(data.sizes)
            ? data.sizes.filter((s): s is string => typeof s === 'string')
            : ['M', 'L', 'XL'],
          colors: Array.isArray(data.colors)
            ? data.colors.filter((c): c is string => typeof c === 'string')
            : ['স্ট্যান্ডার্ড'],
          price: Math.max(0, Number(data.price) || 0),
          originalPrice:
            typeof data.originalPrice === 'number' &&
            Number.isFinite(data.originalPrice) &&
            data.originalPrice > 0
              ? Math.round(data.originalPrice)
              : undefined,
          description:
            typeof data.description === 'string' ? data.description : '',
          descriptionBn:
            typeof data.descriptionBn === 'string' && data.descriptionBn.trim()
              ? data.descriptionBn.trim()
              : undefined,
          descriptionEn:
            typeof data.descriptionEn === 'string' && data.descriptionEn.trim()
              ? data.descriptionEn.trim()
              : undefined,
          specNote:
            typeof data.specNote === 'string' && data.specNote.trim()
              ? data.specNote.trim()
              : undefined,
          specNoteBn:
            typeof data.specNoteBn === 'string' && data.specNoteBn.trim()
              ? data.specNoteBn.trim()
              : undefined,
          specNoteEn:
            typeof data.specNoteEn === 'string' && data.specNoteEn.trim()
              ? data.specNoteEn.trim()
              : undefined,
          imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
          availability:
            data.availability === 'Out of Stock' ? 'Out of Stock' : 'Available',
          createdAt: toIsoString(data.createdAt),
        };
      });

      items.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      onData(items);
    },
    (error) => {
      console.error('Seller products listener error:', error);
      onError(
        'পণ্য লোড করতে সমস্যা হয়েছে। ইন্টারনেট চেক করে আবার চেষ্টা করুন।',
      );
    },
  );
}

export interface TranslatedProductFields {
  translated: boolean;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  specNoteBn: string;
  specNoteEn: string;
}

export async function translateProductText(input: {
  name: string;
  description?: string;
  specNote?: string;
  category: string;
}): Promise<TranslatedProductFields> {
  const cleanName = input.name.trim();
  const cleanDesc = (input.description || '').trim();
  const cleanSpec = (input.specNote || '').trim();

  try {
    const response = await fetch('/api/translate-product', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: cleanName,
        description: cleanDesc,
        specNote: cleanSpec,
        category: input.category,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    return {
      translated: true,
      nameBn:
        typeof data.nameBn === 'string' && data.nameBn.trim()
          ? data.nameBn.trim()
          : cleanName,
      nameEn:
        typeof data.nameEn === 'string' && data.nameEn.trim()
          ? data.nameEn.trim()
          : cleanName,
      descriptionBn:
        typeof data.descriptionBn === 'string'
          ? data.descriptionBn.trim()
          : cleanDesc,
      descriptionEn:
        typeof data.descriptionEn === 'string'
          ? data.descriptionEn.trim()
          : cleanDesc,
      specNoteBn:
        typeof data.specNoteBn === 'string'
          ? data.specNoteBn.trim()
          : cleanSpec,
      specNoteEn:
        typeof data.specNoteEn === 'string'
          ? data.specNoteEn.trim()
          : cleanSpec,
    };
  } catch {
    // Graceful fallback if static hosting has no /api/translate-product server
    return {
      translated: false,
      nameBn: cleanName,
      nameEn: cleanName,
      descriptionBn: cleanDesc,
      descriptionEn: cleanDesc,
      specNoteBn: cleanSpec,
      specNoteEn: cleanSpec,
    };
  }
}

export interface CreateSellerProductInput {
  seller: SellerSession;
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  imageUrl: string;
  description?: string;
  sizes?: string[];
  specNote?: string;
  nameBn?: string;
  nameEn?: string;
  descriptionBn?: string;
  descriptionEn?: string;
  specNoteBn?: string;
  specNoteEn?: string;
}

/**
 * Saves a new seller product directly into the existing `clothing` collection.
 * Zero Data-Leak Rule: Never saves sellerName (private owner name) or phone.
 * Legacy `sellerName` compatibility field holds the PUBLIC `shopName` only.
 */
export async function createSellerProduct(
  input: CreateSellerProductInput,
): Promise<string> {
  const cleanName = input.name.trim();
  const cleanShopName = input.seller.shopName.trim();
  const cleanPrice = Math.max(1, Math.round(input.price));
  const cleanOriginalPrice =
    typeof input.originalPrice === 'number' &&
    Number.isFinite(input.originalPrice) &&
    Math.round(input.originalPrice) > cleanPrice
      ? Math.round(input.originalPrice)
      : undefined;
  const cleanCategory = input.category.trim() || 'ছেলেদের পোশাক';

  const isYardage = cleanCategory === 'থান/গজ কাপড়';
  const defaultSizes = isYardage
    ? ['২.৫ গজ দৈর্ঘ্য']
    : cleanCategory === 'মেয়েদের ওড়না'
      ? ['২.৫ গজ দৈর্ঘ্য']
      : ['M', 'L', 'XL'];
  const cleanSizes = Array.isArray(input.sizes)
    ? input.sizes.map((s) => s.trim()).filter(Boolean)
    : [];
  const finalSizes = cleanSizes.length > 0 ? cleanSizes : defaultSizes;
  const cleanDesc =
    input.description?.trim() || `${cleanShopName} থেকে সংগৃহীত মানসম্মত পণ্য।`;
  const cleanSpecNote =
    input.specNote?.trim() || `সাইজ: ${finalSizes.join(', ')}`;

  try {
    const docRef = await addDoc(collection(db, CLOTHING_COLLECTION), {
      name: cleanName,
      ...(input.nameBn?.trim() ? {nameBn: input.nameBn.trim()} : {}),
      ...(input.nameEn?.trim() ? {nameEn: input.nameEn.trim()} : {}),
      price: cleanPrice,
      ...(cleanOriginalPrice ? {originalPrice: cleanOriginalPrice} : {}),
      category: cleanCategory,
      imageUrl: input.imageUrl,
      description: cleanDesc,
      ...(input.descriptionBn?.trim()
        ? {descriptionBn: input.descriptionBn.trim()}
        : {}),
      ...(input.descriptionEn?.trim()
        ? {descriptionEn: input.descriptionEn.trim()}
        : {}),
      specNote: cleanSpecNote,
      ...(input.specNoteBn?.trim() ? {specNoteBn: input.specNoteBn.trim()} : {}),
      ...(input.specNoteEn?.trim() ? {specNoteEn: input.specNoteEn.trim()} : {}),
      sizes: finalSizes,
      colors: ['স্ট্যান্ডার্ড'],
      availability: 'Available',
      collectionTag: 'new',
      sellerId: input.seller.sellerId,
      shopName: cleanShopName,
      // Compatibility field strictly populated with PUBLIC shopName (never private name/phone)
      sellerName: cleanShopName,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CLOTHING_COLLECTION);
  }
}

export interface CreateQuickSellerProductInput {
  sellerName: string;
  phone?: string;
  shopName: string;
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  imageUrl: string;
  description?: string;
  sizes?: string[];
  specNote?: string;
  nameBn?: string;
  nameEn?: string;
  descriptionBn?: string;
  descriptionEn?: string;
  specNoteBn?: string;
  specNoteEn?: string;
}

export async function createQuickSellerProduct(
  input: CreateQuickSellerProductInput,
): Promise<{productId: string; shopName: string}> {
  const cleanSellerName = input.sellerName.trim();
  const cleanShopName = input.shopName.trim();
  const rawPhone = (input.phone || '').trim();
  const cleanName = input.name.trim();
  const cleanPrice = Math.max(1, Math.round(input.price));
  const cleanOriginalPrice =
    typeof input.originalPrice === 'number' &&
    Number.isFinite(input.originalPrice) &&
    Math.round(input.originalPrice) > cleanPrice
      ? Math.round(input.originalPrice)
      : undefined;
  const cleanCategory = input.category.trim() || 'ছেলেদের পোশাক';

  if (!cleanSellerName) {
    throw new Error('সেলারের নাম লিখুন। / Please enter seller name.');
  }
  if (!cleanShopName) {
    throw new Error('সেলার শপের নাম লিখুন। / Please enter shop name.');
  }
  if (rawPhone && !isValidBdPhone(rawPhone)) {
    throw new Error(
      'সঠিক ১১ ডিজিটের ফোন নম্বর দিন অথবা ফাঁকা রাখুন। / Enter a valid 11-digit BD phone or leave blank.',
    );
  }
  if (!cleanName) {
    throw new Error('পণ্যের নাম লিখুন। / Please enter product name.');
  }
  if (!input.imageUrl.startsWith('https://res.cloudinary.com/')) {
    throw new Error(
      'ছবিটি Cloudinary-তে আপলোড হয়নি। আবার চেষ্টা করুন। / Image must be uploaded to Cloudinary first.',
    );
  }

  const slug = cleanShopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const sellerId = `quick_${slug || 'shop'}`;

  const isYardage = cleanCategory === 'থান/গজ কাপড়';
  const defaultSizes = isYardage
    ? ['২.৫ গজ দৈর্ঘ্য']
    : cleanCategory === 'মেয়েদের ওড়না'
      ? ['২.৫ গজ দৈর্ঘ্য']
      : ['M', 'L', 'XL'];
  const cleanSizes = Array.isArray(input.sizes)
    ? input.sizes.map((s) => s.trim()).filter(Boolean)
    : [];
  const finalSizes = cleanSizes.length > 0 ? cleanSizes : defaultSizes;
  const cleanDesc =
    input.description?.trim() || `${cleanShopName} থেকে সংগৃহীত মানসম্মত পণ্য।`;
  const cleanSpecNote =
    input.specNote?.trim() || `সাইজ: ${finalSizes.join(', ')}`;

  try {
    const docRef = await addDoc(collection(db, CLOTHING_COLLECTION), {
      name: cleanName,
      ...(input.nameBn?.trim() ? {nameBn: input.nameBn.trim()} : {}),
      ...(input.nameEn?.trim() ? {nameEn: input.nameEn.trim()} : {}),
      price: cleanPrice,
      ...(cleanOriginalPrice ? {originalPrice: cleanOriginalPrice} : {}),
      category: cleanCategory,
      imageUrl: input.imageUrl,
      description: cleanDesc,
      ...(input.descriptionBn?.trim()
        ? {descriptionBn: input.descriptionBn.trim()}
        : {}),
      ...(input.descriptionEn?.trim()
        ? {descriptionEn: input.descriptionEn.trim()}
        : {}),
      specNote: cleanSpecNote,
      ...(input.specNoteBn?.trim() ? {specNoteBn: input.specNoteBn.trim()} : {}),
      ...(input.specNoteEn?.trim() ? {specNoteEn: input.specNoteEn.trim()} : {}),
      sizes: finalSizes,
      colors: ['স্ট্যান্ডার্ড'],
      availability: 'Available',
      collectionTag: 'new',
      sellerId,
      shopName: cleanShopName,
      // Zero Data-Leak Rule: Public cards show shopName only (never private seller name/phone)
      sellerName: cleanShopName,
      createdAt: serverTimestamp(),
    });
    return {productId: docRef.id, shopName: cleanShopName};
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CLOTHING_COLLECTION);
  }
}

export async function updateSellerProductPrice(
  productId: string,
  price: number,
): Promise<void> {
  const cleanPrice = Math.max(1, Math.round(price));
  try {
    await updateDoc(doc(db, CLOTHING_COLLECTION, productId), {
      price: cleanPrice,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `${CLOTHING_COLLECTION}/${productId}`,
    );
  }
}

export async function deleteSellerProduct(productId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, CLOTHING_COLLECTION, productId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `${CLOTHING_COLLECTION}/${productId}`,
    );
  }
}

export function subscribeSellerOrders(
  sellerId: string,
  onData: (orders: StoreOrder[]) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const q = query(
    collection(db, ORDERS_COLLECTION),
    where('sellerId', '==', sellerId),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const orders: StoreOrder[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const rawItems = Array.isArray(data.items)
          ? (data.items
              .filter(
                (entry): entry is Record<string, unknown> =>
                  typeof entry === 'object' && entry !== null,
              )
              .map((entry) => ({
                productId:
                  typeof entry.productId === 'string' ? entry.productId : '',
                name: typeof entry.name === 'string' ? entry.name : 'পণ্য',
                sellerName:
                  typeof entry.shopName === 'string' && entry.shopName.trim()
                    ? entry.shopName.trim()
                    : typeof entry.sellerName === 'string'
                      ? entry.sellerName
                      : '',
                sellerId:
                  typeof entry.sellerId === 'string'
                    ? entry.sellerId
                    : sellerId,
                shopName:
                  typeof entry.shopName === 'string'
                    ? entry.shopName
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
              })) as OrderLineItem[])
          : undefined;

        const firstLine = rawItems?.[0];
        const statusRaw = data.status;
        const status: OrderStatus =
          statusRaw === 'Confirmed' ||
          statusRaw === 'Preparing' ||
          statusRaw === 'Out for Delivery' ||
          statusRaw === 'Delivered' ||
          statusRaw === 'Cancelled'
            ? statusRaw
            : 'Pending';

        const deliveryCharge = Math.max(0, Number(data.deliveryCharge) || 0);
        const subtotalAmount = Math.max(
          0,
          Number(data.subtotalAmount) ||
            (Number(data.unitPrice) || 0) * (Number(data.quantity) || 1),
        );
        const totalAmount = Math.max(
          0,
          Number(data.totalAmount) || subtotalAmount + deliveryCharge,
        );

        return {
          id: d.id,
          orderNumber:
            typeof data.orderNumber === 'string'
              ? data.orderNumber
              : `ORY-${d.id.slice(0, 4).toUpperCase()}`,
          orderGroupId:
            typeof data.orderGroupId === 'string'
              ? data.orderGroupId
              : undefined,
          productCategory: 'clothing',
          itemId:
            typeof data.itemId === 'string'
              ? data.itemId
              : firstLine?.productId || '',
          itemName:
            typeof data.itemName === 'string' && data.itemName.trim()
              ? data.itemName.trim()
              : firstLine?.name || 'পণ্য',
          itemImageUrl:
            typeof data.itemImageUrl === 'string'
              ? data.itemImageUrl
              : firstLine?.imageUrl || '',
          sellerName:
            typeof data.shopName === 'string' && data.shopName.trim()
              ? data.shopName.trim()
              : typeof data.sellerName === 'string'
                ? data.sellerName
                : '',
          sellerId:
            typeof data.sellerId === 'string' ? data.sellerId : sellerId,
          shopName:
            typeof data.shopName === 'string' ? data.shopName : undefined,
          unitPrice: Math.max(0, Number(data.unitPrice) || 0),
          quantity: Math.max(1, Number(data.quantity) || 1),
          selectedSize:
            typeof data.selectedSize === 'string'
              ? data.selectedSize
              : undefined,
          selectedColor:
            typeof data.selectedColor === 'string'
              ? data.selectedColor
              : undefined,
          selectedYards:
            typeof data.selectedYards === 'number'
              ? data.selectedYards
              : undefined,
          items: rawItems,
          deliveryAreaId: 'gps_distance',
          deliveryArea:
            typeof data.deliveryArea === 'string' ? data.deliveryArea : '',
          deliveryCharge,
          subtotalAmount,
          discountAmount:
            typeof data.discountAmount === 'number' && data.discountAmount > 0
              ? data.discountAmount
              : undefined,
          totalAmount,
          paymentMethod: 'cod',
          advanceAmount: 0,
          remainingAmount: totalAmount,
          customerName:
            typeof data.customerName === 'string'
              ? data.customerName
              : 'Customer',
          phoneNumber:
            typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
          fullAddress:
            typeof data.fullAddress === 'string' ? data.fullAddress : '',
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          status,
          createdAt: toIsoString(data.createdAt),
        };
      });

      orders.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      onData(orders);
    },
    (error) => {
      console.error('Seller orders listener error:', error);
      onError('অর্ডার লোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    },
  );
}

export async function updateSellerOrderStatus(
  orderId: string,
  status: Extract<OrderStatus, 'Pending' | 'Confirmed' | 'Delivered'>,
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
