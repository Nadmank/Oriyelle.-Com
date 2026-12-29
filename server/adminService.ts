import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_AUDIT_LOGS_COLLECTION,
  CLOTHING_COLLECTION,
  COUPONS_COLLECTION,
  INVENTORY_LOGS_COLLECTION,
  ORDERS_COLLECTION,
  ORDER_ITEMS_COLLECTION,
  SELLERS_COLLECTION,
  TRANSACTIONS_COLLECTION,
  db,
  getSellerProfileById,
  listAllOrderItemsAdmin,
  listAllSellersAdmin,
  normalizeBdPhone,
  roundMoney,
  type ProductApprovalStatus,
  type SellerApprovalStatus,
  type SellerPublicProfile,
} from './marketplaceStore.ts';
import {COUPON_NOTIFICATIONS_COLLECTION} from './couponService.ts';

export type AdminDateRange = 'today' | '7d' | '30d' | 'all';

const CUSTOMERS_COLLECTION = 'customers';

function toIsoString(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (value && typeof value === 'object' && 'toDate' in value) {
    try {
      return (value as {toDate: () => Date}).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date(0).toISOString();
}

function getRangeCutoffMs(range: AdminDateRange): number {
  const now = new Date();
  if (range === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return start.getTime();
  }
  if (range === '7d') return now.getTime() - 7 * 24 * 60 * 60 * 1000;
  if (range === '30d') return now.getTime() - 30 * 24 * 60 * 60 * 1000;
  return 0;
}

function isWithinRange(iso: string, cutoffMs: number): boolean {
  if (cutoffMs <= 0) return true;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return false;
  return ts >= cutoffMs;
}

// =========================================================================
// Audit Logging
// =========================================================================

export async function logAdminAudit(entry: {
  action: string;
  targetType:
    | 'merchant'
    | 'product'
    | 'order'
    | 'inventory'
    | 'coupon'
    | 'customer'
    | 'settings';
  targetId: string;
  summary: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, ADMIN_AUDIT_LOGS_COLLECTION), {
      action: entry.action.slice(0, 80),
      targetType: entry.targetType,
      targetId: entry.targetId.slice(0, 120),
      summary: entry.summary.slice(0, 300),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Admin audit log write warning:', err);
  }
}

export async function listAdminAuditLogs(maxCount = 100) {
  const snap = await getDocs(
    query(
      collection(db, ADMIN_AUDIT_LOGS_COLLECTION),
      limit(Math.min(200, Math.max(20, maxCount))),
    ),
  );
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        action: typeof data.action === 'string' ? data.action : 'update',
        targetType:
          typeof data.targetType === 'string' ? data.targetType : 'settings',
        targetId: typeof data.targetId === 'string' ? data.targetId : '',
        summary: typeof data.summary === 'string' ? data.summary : '',
        createdAt: toIsoString(data.createdAt),
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

// =========================================================================
// Helpers: Normalize Firestore Product & Order Documents
// =========================================================================

function mapAdminProduct(id: string, data: Record<string, unknown>) {
  const rawImages = Array.isArray(data.images)
    ? data.images.filter(
        (u): u is string => typeof u === 'string' && u.trim().length > 0,
      )
    : [];
  const imageUrl =
    rawImages[0] ||
    (typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '');
  const images =
    rawImages.length > 0 ? rawImages : imageUrl ? [imageUrl] : [];
  const availability =
    data.availability === 'Out of Stock' || data.stockStatus === 'Sold Out'
      ? 'Out of Stock'
      : 'Available';
  const approvalStatus: ProductApprovalStatus =
    data.approvalStatus === 'pending' || data.approvalStatus === 'rejected'
      ? data.approvalStatus
      : 'approved';
  const stockQuantity =
    typeof data.stockQuantity === 'number' &&
    Number.isFinite(data.stockQuantity) &&
    data.stockQuantity >= 0
      ? Math.round(data.stockQuantity)
      : null;

  return {
    id,
    name: typeof data.name === 'string' ? data.name : 'পণ্য',
    nameBn: typeof data.nameBn === 'string' ? data.nameBn : undefined,
    nameEn: typeof data.nameEn === 'string' ? data.nameEn : undefined,
    sellerName:
      typeof data.shopName === 'string' && data.shopName.trim()
        ? data.shopName.trim()
        : typeof data.sellerName === 'string' && data.sellerName.trim()
          ? data.sellerName.trim()
          : 'Oriyelle.com Shop',
    sellerId: typeof data.sellerId === 'string' ? data.sellerId : undefined,
    shopName:
      typeof data.shopName === 'string' && data.shopName.trim()
        ? data.shopName.trim()
        : undefined,
    category:
      typeof data.category === 'string' && data.category.trim()
        ? data.category.trim()
        : 'ছেলেদের পোশাক',
    sizes: Array.isArray(data.sizes)
      ? data.sizes.filter((s): s is string => typeof s === 'string')
      : [],
    colors: Array.isArray(data.colors)
      ? data.colors.filter((c): c is string => typeof c === 'string')
      : [],
    price: Math.max(0, roundMoney(Number(data.price) || 0)),
    originalPrice:
      typeof data.originalPrice === 'number' && data.originalPrice > 0
        ? roundMoney(data.originalPrice)
        : undefined,
    description: typeof data.description === 'string' ? data.description : '',
    imageUrl,
    images,
    videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : undefined,
    availability,
    stockStatus: availability === 'Available' ? 'Available' : 'Sold Out',
    publicationStatus:
      data.publicationStatus === 'archived' ? 'archived' : 'active',
    approvalStatus,
    stockQuantity,
    soldCount: Math.max(0, Number(data.soldCount) || 0),
    limitedStock: data.limitedStock === true,
    reviewNote:
      typeof data.reviewNote === 'string' ? data.reviewNote : undefined,
    reviewedAt: data.reviewedAt ? toIsoString(data.reviewedAt) : undefined,
    specNote: typeof data.specNote === 'string' ? data.specNote : undefined,
    createdAt: toIsoString(data.createdAt),
    updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : undefined,
  };
}

function mapAdminOrder(id: string, data: Record<string, unknown>) {
  return {
    id,
    ...data,
    orderNumber:
      typeof data.orderNumber === 'string'
        ? data.orderNumber
        : `ORY-${id.slice(0, 5).toUpperCase()}`,
    status: typeof data.status === 'string' ? data.status : 'Pending',
    totalAmount: Math.max(0, roundMoney(Number(data.totalAmount) || 0)),
    subtotalAmount: Math.max(0, roundMoney(Number(data.subtotalAmount) || 0)),
    deliveryCharge: Math.max(0, roundMoney(Number(data.deliveryCharge) || 0)),
    discountAmount: Math.max(0, roundMoney(Number(data.discountAmount) || 0)),
    customerName:
      typeof data.customerName === 'string' ? data.customerName : 'Customer',
    phoneNumber:
      typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
    fullAddress:
      typeof data.fullAddress === 'string' ? data.fullAddress : '',
    createdAt: toIsoString(data.createdAt),
  };
}

// =========================================================================
// Dashboard Overview (Real Firestore Data Only)
// =========================================================================

export async function getAdminDashboardOverview(range: AdminDateRange = '30d') {
  const cutoffMs = getRangeCutoffMs(range);
  const [
    ordersSnap,
    orderItems,
    clothingSnap,
    sellers,
    customersSnap,
    couponLogsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, ORDERS_COLLECTION), limit(500))),
    listAllOrderItemsAdmin(),
    getDocs(query(collection(db, CLOTHING_COLLECTION), limit(500))),
    listAllSellersAdmin(),
    getDocs(query(collection(db, CUSTOMERS_COLLECTION), limit(500))),
    getDocs(query(collection(db, COUPON_NOTIFICATIONS_COLLECTION), limit(300))),
  ]);

  const allOrders = ordersSnap.docs
    .map((d) => mapAdminOrder(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const filteredOrders = allOrders.filter((o) =>
    isWithinRange(o.createdAt, cutoffMs),
  );
  const filteredOrderItems = orderItems.filter((oi) =>
    isWithinRange(oi.createdAt, cutoffMs),
  );

  let pendingOrders = 0;
  let confirmedOrders = 0;
  let deliveredOrders = 0;
  let cancelledOrders = 0;
  let gmvOrderValue = 0;
  let grossSales = 0;
  let totalDiscounts = 0;
  let deliveryChargesCollected = 0;
  let totalRefunds = 0;

  const dailyBuckets = new Map<
    string,
    {date: string; orders: number; sales: number; revenue: number}
  >();

  for (const ord of filteredOrders) {
    const raw = ord as Record<string, unknown>;
    const amt = ord.totalAmount;
    gmvOrderValue += amt;
    if (ord.status === 'Pending') pendingOrders += 1;
    else if (
      ord.status === 'Confirmed' ||
      ord.status === 'Preparing' ||
      ord.status === 'Out for Delivery'
    ) {
      confirmedOrders += 1;
    } else if (ord.status === 'Delivered') {
      deliveredOrders += 1;
      grossSales += ord.subtotalAmount || Math.max(0, amt - ord.deliveryCharge);
    } else if (ord.status === 'Cancelled') {
      cancelledOrders += 1;
      totalRefunds += amt;
    }
    if (ord.status !== 'Cancelled') {
      totalDiscounts += ord.discountAmount;
      deliveryChargesCollected += ord.deliveryCharge;
    }
    const dayKey = ord.createdAt.slice(0, 10) || 'unknown';
    const prev = dailyBuckets.get(dayKey) || {
      date: dayKey,
      orders: 0,
      sales: 0,
      revenue: 0,
    };
    prev.orders += 1;
    if (ord.status !== 'Cancelled') {
      prev.sales += ord.subtotalAmount || Math.max(0, amt - ord.deliveryCharge);
    }
    dailyBuckets.set(dayKey, prev);
  }

  let platformRevenue = 0;
  let merchantNetPayable = 0;
  let pendingSettlements = 0;
  let paidSettlements = 0;

  for (const item of filteredOrderItems) {
    if (item.fulfillmentStatus === 'Cancelled') continue;
    platformRevenue += item.commissionAmount;
    const netAfterSubsidy = Math.max(
      0,
      item.netPayable - item.sellerDeliverySubsidy,
    );
    merchantNetPayable += netAfterSubsidy;
    if (item.settlementStatus === 'paid') {
      paidSettlements += netAfterSubsidy;
    } else {
      pendingSettlements += netAfterSubsidy;
    }
    const dayKey = item.createdAt.slice(0, 10) || 'unknown';
    const prev = dailyBuckets.get(dayKey);
    if (prev) {
      prev.revenue += item.commissionAmount;
    }
  }

  let partnerCommissionTotal = 0;
  let failedWhatsappAlerts = 0;
  for (const d of couponLogsSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    if (data.status === 'pending' || data.status === 'failed') {
      failedWhatsappAlerts += 1;
    }
    if (isWithinRange(toIsoString(data.createdAt), cutoffMs)) {
      partnerCommissionTotal += Math.max(0, Number(data.commissionAmount) || 0);
    }
  }

  const products = clothingSnap.docs
    .filter((d) => !d.id.startsWith('__') && d.data()?.__isMetaConfig !== true)
    .map((d) => mapAdminProduct(d.id, d.data() as Record<string, unknown>));

  const totalProducts = products.filter(
    (p) => p.publicationStatus !== 'archived',
  ).length;
  const activeProducts = products.filter(
    (p) =>
      p.publicationStatus === 'active' &&
      p.approvalStatus === 'approved' &&
      p.availability === 'Available',
  ).length;
  const pendingProductApprovals = products.filter(
    (p) => p.publicationStatus !== 'archived' && p.approvalStatus === 'pending',
  ).length;
  const lowStockCount = products.filter(
    (p) =>
      p.publicationStatus !== 'archived' &&
      (p.limitedStock ||
        (p.stockQuantity !== null && p.stockQuantity > 0 && p.stockQuantity <= 5)),
  ).length;
  const outOfStockCount = products.filter(
    (p) =>
      p.publicationStatus !== 'archived' &&
      (p.availability === 'Out of Stock' || p.stockQuantity === 0),
  ).length;

  const totalMerchants = sellers.length;
  const activeMerchants = sellers.filter(
    (s) => s.accountStatus === 'active' && s.approvalStatus === 'approved',
  ).length;
  const pendingMerchants = sellers.filter(
    (s) => s.approvalStatus === 'pending',
  ).length;
  const suspendedMerchants = sellers.filter(
    (s) => s.accountStatus === 'suspended',
  ).length;

  const uniqueCustomerPhones = new Set<string>();
  for (const d of customersSnap.docs) {
    const ph = normalizeBdPhone(String(d.data()?.phone || ''));
    if (ph) uniqueCustomerPhones.add(ph);
  }
  for (const ord of allOrders) {
    const ph = normalizeBdPhone(ord.phoneNumber);
    if (ph) uniqueCustomerPhones.add(ph);
  }

  const salesSeries = Array.from(dailyBuckets.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14);

  return {
    range,
    kpis: {
      totalOrders: filteredOrders.length,
      pendingOrders,
      confirmedOrders,
      deliveredOrders,
      cancelledOrders,
      gmvOrderValue: roundMoney(gmvOrderValue),
      grossSales: roundMoney(grossSales),
      totalDiscounts: roundMoney(totalDiscounts),
      deliveryChargesCollected: roundMoney(deliveryChargesCollected),
      platformRevenue: roundMoney(platformRevenue),
      partnerCommissionTotal: roundMoney(partnerCommissionTotal),
      merchantNetPayable: roundMoney(merchantNetPayable),
      pendingSettlements: roundMoney(pendingSettlements),
      paidSettlements: roundMoney(paidSettlements),
      totalRefunds: roundMoney(totalRefunds),
      totalProducts,
      activeProducts,
      pendingProductApprovals,
      lowStockCount,
      outOfStockCount,
      totalMerchants,
      activeMerchants,
      pendingMerchants,
      suspendedMerchants,
      totalCustomers: uniqueCustomerPhones.size,
      failedWhatsappAlerts,
    },
    salesSeries,
    recentOrders: allOrders.slice(0, 8),
  };
}

// =========================================================================
// Products Admin Management (Approval Queue, Stock, Quick Edit, CRUD)
// =========================================================================

export async function listAdminProducts() {
  const snap = await getDocs(query(collection(db, CLOTHING_COLLECTION), limit(500)));
  return snap.docs
    .filter((d) => !d.id.startsWith('__') && d.data()?.__isMetaConfig !== true)
    .map((d) => mapAdminProduct(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function updateAdminProductFields(
  productId: string,
  input: {
    price?: number;
    originalPrice?: number;
    availability?: 'Available' | 'Out of Stock';
    limitedStock?: boolean;
    approvalStatus?: ProductApprovalStatus;
    publicationStatus?: 'active' | 'archived';
    reviewNote?: string;
    category?: string;
    stockQuantity?: number | null;
    stockReason?: 'manual_adjust' | 'restock';
  },
) {
  const ref = doc(db, CLOTHING_COLLECTION, productId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = mapAdminProduct(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {updatedAt: now};

  if (typeof input.price === 'number' && Number.isFinite(input.price) && input.price > 0) {
    patch.price = roundMoney(input.price);
  }
  if (typeof input.originalPrice === 'number' && Number.isFinite(input.originalPrice)) {
    patch.originalPrice = input.originalPrice > 0 ? roundMoney(input.originalPrice) : 0;
  }
  if (input.availability === 'Available' || input.availability === 'Out of Stock') {
    patch.availability = input.availability;
    patch.stockStatus = input.availability === 'Available' ? 'Available' : 'Sold Out';
  }
  if (typeof input.limitedStock === 'boolean') {
    patch.limitedStock = input.limitedStock;
  }
  if (
    input.approvalStatus === 'pending' ||
    input.approvalStatus === 'approved' ||
    input.approvalStatus === 'rejected'
  ) {
    patch.approvalStatus = input.approvalStatus;
    patch.reviewedAt = now;
    if (typeof input.reviewNote === 'string') {
      patch.reviewNote = input.reviewNote.trim().slice(0, 240);
    }
  }
  if (input.publicationStatus === 'active' || input.publicationStatus === 'archived') {
    patch.publicationStatus = input.publicationStatus;
  }
  if (typeof input.category === 'string' && input.category.trim()) {
    patch.category = input.category.trim().slice(0, 60);
  }

  let stockDelta = 0;
  let nextQty: number | null = existing.stockQuantity;
  if (input.stockQuantity === null) {
    patch.stockQuantity = null;
    nextQty = null;
  } else if (
    typeof input.stockQuantity === 'number' &&
    Number.isFinite(input.stockQuantity) &&
    input.stockQuantity >= 0
  ) {
    nextQty = Math.round(input.stockQuantity);
    stockDelta = nextQty - (existing.stockQuantity ?? 0);
    patch.stockQuantity = nextQty;
    if (nextQty === 0) {
      patch.availability = 'Out of Stock';
      patch.stockStatus = 'Sold Out';
    } else if (
      nextQty > 0 &&
      input.availability === undefined &&
      existing.availability === 'Out of Stock'
    ) {
      patch.availability = 'Available';
      patch.stockStatus = 'Available';
    }
  }

  await updateDoc(ref, patch);

  if (nextQty !== existing.stockQuantity) {
    await addDoc(collection(db, INVENTORY_LOGS_COLLECTION), {
      productId,
      productName: existing.name,
      delta: stockDelta,
      previousQty: existing.stockQuantity,
      nextQty,
      reason: input.stockReason || (stockDelta > 0 ? 'restock' : 'manual_adjust'),
      actor: 'admin',
      note:
        typeof input.reviewNote === 'string' && input.reviewNote.trim()
          ? input.reviewNote.trim().slice(0, 160)
          : `Admin stock update (${existing.stockQuantity ?? 'unlimited'} → ${nextQty ?? 'unlimited'})`,
      createdAt: now,
    });
  }

  await logAdminAudit({
    action: input.approvalStatus
      ? `product_${input.approvalStatus}`
      : 'product_updated',
    targetType: 'product',
    targetId: productId,
    summary: `Updated "${existing.name}"${input.approvalStatus ? ` → ${input.approvalStatus}` : ''}${input.price ? ` · ৳${patch.price}` : ''}`,
  });

  return mapAdminProduct(productId, {...(snap.data() as Record<string, unknown>), ...patch});
}

export async function createAdminProductServer(input: {
  name: string;
  sellerName?: string;
  category: string;
  price: number;
  originalPrice?: number;
  description?: string;
  imageUrl: string;
  sizes?: string[];
  colors?: string[];
  specNote?: string;
  inStock?: boolean;
  limitedStock?: boolean;
  stockQuantity?: number | null;
}) {
  const name = String(input.name || '').trim().slice(0, 120);
  const price = roundMoney(Number(input.price) || 0);
  const imageUrl = String(input.imageUrl || '').trim();
  if (!name || price <= 0 || !imageUrl) {
    throw new Error('পণ্যের নাম, সঠিক দাম ও ছবি আবশ্যক।');
  }
  const now = new Date().toISOString();
  const availability = input.inStock === false ? 'Out of Stock' : 'Available';
  const stockQuantity =
    typeof input.stockQuantity === 'number' &&
    Number.isFinite(input.stockQuantity) &&
    input.stockQuantity >= 0
      ? Math.round(input.stockQuantity)
      : null;
  const shopName = String(input.sellerName || '').trim() || 'Oriyelle.com Official';

  const docData: Record<string, unknown> = {
    name,
    sellerName: shopName,
    shopName,
    category: String(input.category || '').trim() || 'ছেলেদের পোশাক',
    price,
    ...(typeof input.originalPrice === 'number' && input.originalPrice > price
      ? {originalPrice: roundMoney(input.originalPrice)}
      : {}),
    description: String(input.description || '').trim().slice(0, 1200),
    imageUrl,
    images: [imageUrl],
    sizes:
      Array.isArray(input.sizes) && input.sizes.length > 0
        ? input.sizes
        : ['M', 'L', 'XL'],
    colors:
      Array.isArray(input.colors) && input.colors.length > 0
        ? input.colors
        : ['স্ট্যান্ডার্ড'],
    specNote: String(input.specNote || '').trim().slice(0, 240),
    availability,
    stockStatus: availability === 'Available' ? 'Available' : 'Sold Out',
    publicationStatus: 'active',
    approvalStatus: 'approved',
    ...(stockQuantity !== null ? {stockQuantity} : {}),
    limitedStock: Boolean(input.limitedStock),
    soldCount: 0,
    collectionTag: 'new',
    createdAt: now,
    updatedAt: now,
  };

  const docRef = await addDoc(collection(db, CLOTHING_COLLECTION), docData);
  await logAdminAudit({
    action: 'product_created',
    targetType: 'product',
    targetId: docRef.id,
    summary: `Admin added "${name}" (৳${price})`,
  });
  return mapAdminProduct(docRef.id, docData);
}

export async function deleteAdminProductServer(productId: string) {
  const ref = doc(db, CLOTHING_COLLECTION, productId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = snap.data() as Record<string, unknown>;
  await deleteDoc(ref);
  await logAdminAudit({
    action: 'product_deleted',
    targetType: 'product',
    targetId: productId,
    summary: `Deleted product "${String(existing.name || productId)}"`,
  });
}

// =========================================================================
// Orders Admin Management (Unified Lifecycle State Machine)
// =========================================================================

const VALID_ADMIN_ORDER_TRANSITIONS: Record<string, string[]> = {
  Pending: ['Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'],
  Confirmed: ['Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'],
  Preparing: ['Out for Delivery', 'Delivered', 'Cancelled'],
  'Out for Delivery': ['Delivered', 'Cancelled'],
  Delivered: ['Cancelled'],
  Cancelled: [],
};

const ORDER_TO_FULFILLMENT: Record<string, 'Pending' | 'Packed' | 'Handed to Rider' | 'Delivered' | 'Cancelled'> = {
  Pending: 'Pending',
  Confirmed: 'Pending',
  Preparing: 'Packed',
  'Out for Delivery': 'Handed to Rider',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
};

export async function listAdminOrders() {
  const snap = await getDocs(query(collection(db, ORDERS_COLLECTION), limit(500)));
  return snap.docs
    .map((d) => mapAdminOrder(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function updateAdminOrderStatus(input: {
  orderId: string;
  status: string;
  reason?: string;
}) {
  const ref = doc(db, ORDERS_COLLECTION, input.orderId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const data = snap.data() as Record<string, unknown>;
  const currentStatus = typeof data.status === 'string' ? data.status : 'Pending';
  const nextStatus = input.status;
  if (!VALID_ADMIN_ORDER_TRANSITIONS[currentStatus]) {
    throw new Error('অবৈধ বর্তমান অর্ডার স্ট্যাটাস।');
  }
  if (
    nextStatus !== currentStatus &&
    !VALID_ADMIN_ORDER_TRANSITIONS[currentStatus].includes(nextStatus)
  ) {
    throw new Error(`স্ট্যাটাস পরিবর্তন অনুমোদিত নয় (${currentStatus} → ${nextStatus})।`);
  }

  const now = new Date().toISOString();
  const prevHistory = Array.isArray(data.statusHistory) ? data.statusHistory : [];
  const nextHistory = [
    ...prevHistory,
    {
      status: nextStatus,
      at: now,
      by: 'admin',
      ...(input.reason?.trim() ? {reason: input.reason.trim().slice(0, 160)} : {}),
    },
  ];
  await updateDoc(ref, {
    status: nextStatus,
    statusHistory: nextHistory,
    ...(nextStatus === 'Cancelled' && input.reason?.trim()
      ? {cancelReason: input.reason.trim().slice(0, 200)}
      : {}),
    updatedAt: now,
  });

  // Sync matching orderItems & restore stock on cancellation
  const targetFulfillment = ORDER_TO_FULFILLMENT[nextStatus] || 'Pending';
  try {
    const itemsSnap = await getDocs(
      query(
        collection(db, ORDER_ITEMS_COLLECTION),
        where('orderId', '==', input.orderId),
        limit(30),
      ),
    );
    for (const itemDoc of itemsSnap.docs) {
      const oi = itemDoc.data() as Record<string, unknown>;
      const prevOIStatus = typeof oi.fulfillmentStatus === 'string' ? oi.fulfillmentStatus : 'Pending';
      const oiHist = Array.isArray(oi.statusHistory) ? oi.statusHistory : [];
      await updateDoc(itemDoc.ref, {
        fulfillmentStatus: targetFulfillment,
        ...(nextStatus === 'Cancelled'
          ? {settlementStatus: 'adjusted'}
          : nextStatus === 'Delivered'
            ? {paymentStatus: 'cod_confirmed'}
            : {}),
        statusHistory: [
          ...oiHist,
          {status: targetFulfillment, at: now, by: 'admin'},
        ],
        updatedAt: now,
      });

      if (nextStatus === 'Cancelled' && prevOIStatus !== 'Cancelled') {
        const qty = Math.max(1, Number(oi.quantity) || 1);
        const productId = typeof oi.productId === 'string' ? oi.productId : '';
        if (productId) {
          const prodRef = doc(db, CLOTHING_COLLECTION, productId);
          let prevQty: number | null = null;
          let nextQty: number | null = null;
          await runTransaction(db, async (tx) => {
            const pSnap = await tx.get(prodRef);
            if (!pSnap.exists()) return;
            const pd = pSnap.data() as Record<string, unknown>;
            const prevSold = Math.max(0, Number(pd.soldCount) || 0);
            const patch: Record<string, unknown> = {
              soldCount: Math.max(0, prevSold - qty),
              updatedAt: now,
            };
            if (typeof pd.stockQuantity === 'number' && Number.isFinite(pd.stockQuantity)) {
              prevQty = Math.max(0, Math.round(pd.stockQuantity));
              nextQty = prevQty + qty;
              patch.stockQuantity = nextQty;
              if (nextQty > 0 && pd.availability === 'Out of Stock') {
                patch.availability = 'Available';
                patch.stockStatus = 'Available';
              }
            }
            tx.update(prodRef, patch);
          });
          if (prevQty !== null && nextQty !== null) {
            await addDoc(collection(db, INVENTORY_LOGS_COLLECTION), {
              productId,
              productName: String(oi.productName || 'পণ্য'),
              delta: qty,
              previousQty: prevQty,
              nextQty,
              reason: 'order_cancelled',
              orderId: input.orderId,
              orderNumber: String(oi.orderNumber || data.orderNumber || ''),
              actor: 'admin',
              note: input.reason?.trim() || 'Restored on order cancellation',
              createdAt: now,
            });
          }
        }
      }
    }
  } catch (syncErr) {
    console.error('Order item sync warning:', syncErr);
  }

  await logAdminAudit({
    action: nextStatus === 'Cancelled' ? 'order_cancelled' : 'order_status_updated',
    targetType: 'order',
    targetId: input.orderId,
    summary: `Order ${String(data.orderNumber || input.orderId)}: ${currentStatus} → ${nextStatus}${input.reason?.trim() ? ` (${input.reason.trim()})` : ''}`,
  });

  return mapAdminOrder(input.orderId, {...data, status: nextStatus, statusHistory: nextHistory});
}

// =========================================================================
// Merchant Approval & Profile Detail
// =========================================================================

export async function updateMerchantApprovalAdmin(input: {
  sellerId: string;
  approvalStatus: SellerApprovalStatus;
  note?: string;
}): Promise<SellerPublicProfile> {
  const existing = await getSellerProfileById(input.sellerId);
  if (!existing) throw new Error('NOT_FOUND');
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    approvalStatus: input.approvalStatus,
    reviewedAt: now,
    updatedAt: now,
    ...(typeof input.note === 'string' ? {reviewNote: input.note.trim().slice(0, 240)} : {}),
  };
  await updateDoc(doc(db, SELLERS_COLLECTION, input.sellerId), patch);
  await logAdminAudit({
    action: `merchant_${input.approvalStatus}`,
    targetType: 'merchant',
    targetId: input.sellerId,
    summary: `Merchant "${existing.shopName}" → ${input.approvalStatus}`,
  });
  return {
    ...existing,
    approvalStatus: input.approvalStatus,
    reviewedAt: now,
    reviewNote: typeof input.note === 'string' ? input.note.trim() : existing.reviewNote,
  };
}

export async function getMerchantDetailAdmin(sellerId: string) {
  const sellers = await listAllSellersAdmin();
  const seller = sellers.find((s) => s.sellerId === sellerId);
  if (!seller) throw new Error('NOT_FOUND');
  const [products, allOrderItems] = await Promise.all([
    listAdminProducts(),
    listAllOrderItemsAdmin(),
  ]);
  return {
    seller,
    products: products.filter((p) => p.sellerId === sellerId),
    orderItems: allOrderItems.filter((oi) => oi.sellerId === sellerId),
  };
}

// =========================================================================
// Inventory Logs
// =========================================================================

export async function listInventoryLogsAdmin(maxCount = 150) {
  const snap = await getDocs(
    query(
      collection(db, INVENTORY_LOGS_COLLECTION),
      limit(Math.min(300, Math.max(20, maxCount))),
    ),
  );
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        productId: String(data.productId || ''),
        productName: String(data.productName || 'পণ্য'),
        delta: Number(data.delta) || 0,
        previousQty:
          typeof data.previousQty === 'number' ? data.previousQty : null,
        nextQty: typeof data.nextQty === 'number' ? data.nextQty : null,
        reason: (data.reason as 'order_placed' | 'order_cancelled' | 'manual_adjust' | 'restock') || 'manual_adjust',
        orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
        orderNumber:
          typeof data.orderNumber === 'string' ? data.orderNumber : undefined,
        note: typeof data.note === 'string' ? data.note : undefined,
        actor: (data.actor as 'admin' | 'seller' | 'system') || 'admin',
        createdAt: toIsoString(data.createdAt),
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

// =========================================================================
// Custom Admin Coupons CRUD
// =========================================================================

function mapCustomCoupon(id: string, data: Record<string, unknown>) {
  return {
    id,
    code: String(data.code || '').toUpperCase(),
    type: (data.type === 'fixed' ? 'fixed' : 'percent') as 'fixed' | 'percent',
    value: Math.max(0, Number(data.value) || 0),
    minOrderAmount: Math.max(0, Number(data.minOrderAmount) || 0),
    maxDiscountAmount:
      typeof data.maxDiscountAmount === 'number' && data.maxDiscountAmount > 0
        ? data.maxDiscountAmount
        : undefined,
    usageLimit:
      typeof data.usageLimit === 'number' && data.usageLimit > 0
        ? Math.round(data.usageLimit)
        : undefined,
    perCustomerLimit:
      typeof data.perCustomerLimit === 'number' && data.perCustomerLimit > 0
        ? Math.round(data.perCustomerLimit)
        : undefined,
    usedCount: Math.max(0, Number(data.usedCount) || 0),
    startsAt: typeof data.startsAt === 'string' && data.startsAt ? data.startsAt : undefined,
    expiresAt: typeof data.expiresAt === 'string' && data.expiresAt ? data.expiresAt : undefined,
    active: data.active !== false,
    note: typeof data.note === 'string' && data.note.trim() ? data.note.trim() : undefined,
    createdAt: toIsoString(data.createdAt),
    updatedAt: data.updatedAt ? toIsoString(data.updatedAt) : undefined,
  };
}

export async function listCustomCouponsAdmin() {
  const snap = await getDocs(query(collection(db, COUPONS_COLLECTION), limit(200)));
  return snap.docs
    .map((d) => mapCustomCoupon(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function createCustomCouponAdmin(input: {
  code: string;
  type: 'fixed' | 'percent';
  value: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  startsAt?: string;
  expiresAt?: string;
  note?: string;
  active?: boolean;
}) {
  const code = String(input.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  if (code.length < 3) {
    throw new Error('কুপন কোড কমপক্ষে ৩ অক্ষরের হতে হবে।');
  }
  const value = roundMoney(Number(input.value) || 0);
  if (value <= 0) {
    throw new Error('ছাড়ের পরিমাণ ০-এর বেশি দিন।');
  }
  if (input.type === 'percent' && value > 90) {
    throw new Error('শতাংশ ছাড় সর্বোচ্চ ৯০% হতে পারে।');
  }
  const existing = await getDocs(
    query(collection(db, COUPONS_COLLECTION), where('code', '==', code), limit(1)),
  );
  if (!existing.empty) {
    throw new Error(`"${code}" কুপন কোডটি আগেই তৈরি করা হয়েছে।`);
  }
  const reservedPartner = new Set(['NADMAN', 'MISTER', 'MR', 'RONI', 'RONY', 'RIDOY', 'RYDOY', 'RIDUY']);
  if (reservedPartner.has(code)) {
    throw new Error('এটি একটি সংরক্ষিত পার্টনার কোড। অন্য একটি কোড দিন।');
  }
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    code,
    type: input.type === 'fixed' ? 'fixed' : 'percent',
    value,
    minOrderAmount: Math.max(0, roundMoney(Number(input.minOrderAmount) || 0)),
    ...(Number(input.maxDiscountAmount) > 0
      ? {maxDiscountAmount: roundMoney(Number(input.maxDiscountAmount))}
      : {}),
    ...(Number(input.usageLimit) > 0
      ? {usageLimit: Math.round(Number(input.usageLimit))}
      : {}),
    ...(Number(input.perCustomerLimit) > 0
      ? {perCustomerLimit: Math.round(Number(input.perCustomerLimit))}
      : {}),
    usedCount: 0,
    ...(input.startsAt ? {startsAt: input.startsAt} : {}),
    ...(input.expiresAt ? {expiresAt: input.expiresAt} : {}),
    active: input.active !== false,
    ...(input.note?.trim() ? {note: input.note.trim().slice(0, 160)} : {}),
    createdAt: now,
    updatedAt: now,
  };
  const docRef = await addDoc(collection(db, COUPONS_COLLECTION), payload);
  await logAdminAudit({
    action: 'coupon_created',
    targetType: 'coupon',
    targetId: docRef.id,
    summary: `Created custom coupon ${code} (${payload.type === 'percent' ? `${value}%` : `৳${value}`})`,
  });
  return mapCustomCoupon(docRef.id, payload);
}

export async function updateCustomCouponAdmin(
  couponId: string,
  input: {active?: boolean; expiresAt?: string | null; usageLimit?: number | null},
) {
  const ref = doc(db, COUPONS_COLLECTION, couponId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = snap.data() as Record<string, unknown>;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {updatedAt: now};
  if (typeof input.active === 'boolean') patch.active = input.active;
  if (input.expiresAt !== undefined) patch.expiresAt = input.expiresAt || '';
  if (input.usageLimit !== undefined) {
    patch.usageLimit =
      input.usageLimit && input.usageLimit > 0 ? Math.round(input.usageLimit) : 0;
  }
  await updateDoc(ref, patch);
  await logAdminAudit({
    action: 'coupon_updated',
    targetType: 'coupon',
    targetId: couponId,
    summary: `Updated coupon ${String(existing.code || couponId)}${typeof input.active === 'boolean' ? ` (${input.active ? 'active' : 'paused'})` : ''}`,
  });
  return mapCustomCoupon(couponId, {...existing, ...patch});
}

export async function deleteCustomCouponAdmin(couponId: string) {
  const ref = doc(db, COUPONS_COLLECTION, couponId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = snap.data() as Record<string, unknown>;
  await deleteDoc(ref);
  await logAdminAudit({
    action: 'coupon_deleted',
    targetType: 'coupon',
    targetId: couponId,
    summary: `Deleted coupon ${String(existing.code || couponId)}`,
  });
}

// =========================================================================
// Customers Directory (Registered Accounts + Guest Order History)
// =========================================================================

export async function listAdminCustomers() {
  const [customersSnap, ordersSnap] = await Promise.all([
    getDocs(query(collection(db, CUSTOMERS_COLLECTION), limit(500))),
    getDocs(query(collection(db, ORDERS_COLLECTION), limit(500))),
  ]);

  const map = new Map<
    string,
    {
      customerId?: string;
      key: string;
      name: string;
      phone: string;
      isRegistered: boolean;
      accountStatus: 'active' | 'suspended';
      ordersCount: number;
      deliveredCount: number;
      cancelledCount: number;
      totalSpent: number;
      lastOrderAt?: string;
      createdAt?: string;
    }
  >();

  for (const d of customersSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    const phone = normalizeBdPhone(String(data.phone || ''));
    const key = phone || `id:${d.id}`;
    map.set(key, {
      customerId: d.id,
      key,
      name: String(data.name || data.fullName || 'Customer'),
      phone,
      isRegistered: true,
      accountStatus: data.accountStatus === 'suspended' ? 'suspended' : 'active',
      ordersCount: 0,
      deliveredCount: 0,
      cancelledCount: 0,
      totalSpent: 0,
      createdAt: toIsoString(data.createdAt),
    });
  }

  for (const d of ordersSnap.docs) {
    const data = d.data() as Record<string, unknown>;
    const phone = normalizeBdPhone(String(data.phoneNumber || ''));
    const key = phone || `guest:${d.id}`;
    const createdAt = toIsoString(data.createdAt);
    const amount = Math.max(0, roundMoney(Number(data.totalAmount) || 0));
    const status = String(data.status || 'Pending');

    const prev = map.get(key) || {
      key,
      name: String(data.customerName || 'Guest Customer'),
      phone,
      isRegistered: false,
      accountStatus: 'active' as const,
      ordersCount: 0,
      deliveredCount: 0,
      cancelledCount: 0,
      totalSpent: 0,
    };
    prev.ordersCount += 1;
    if (status === 'Delivered') {
      prev.deliveredCount += 1;
      prev.totalSpent += amount;
    } else if (status === 'Cancelled') {
      prev.cancelledCount += 1;
    } else {
      prev.totalSpent += amount;
    }
    if (!prev.lastOrderAt || Date.parse(createdAt) > Date.parse(prev.lastOrderAt)) {
      prev.lastOrderAt = createdAt;
    }
    map.set(key, prev);
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.totalSpent - a.totalSpent ||
      b.ordersCount - a.ordersCount ||
      (Date.parse(b.lastOrderAt || b.createdAt || '') || 0) -
        (Date.parse(a.lastOrderAt || a.createdAt || '') || 0),
  );
}

export async function updateCustomerAccountStatusAdmin(
  customerId: string,
  accountStatus: 'active' | 'suspended',
) {
  const ref = doc(db, CUSTOMERS_COLLECTION, customerId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const next = accountStatus === 'suspended' ? 'suspended' : 'active';
  await updateDoc(ref, {accountStatus: next, updatedAt: new Date().toISOString()});
  await logAdminAudit({
    action: next === 'suspended' ? 'customer_suspended' : 'customer_reactivated',
    targetType: 'customer',
    targetId: customerId,
    summary: `Customer ${String(snap.data()?.name || customerId)} → ${next}`,
  });
  return {customerId, accountStatus: next};
}

// =========================================================================
// Storefront Discovery & Ranking Algorithms (New / Best Selling / Trending)
// =========================================================================

export async function computeProductRankings() {
  const [products, orderItems] = await Promise.all([
    listAdminProducts(),
    listAllOrderItemsAdmin(),
  ]);
  const liveProducts = products.filter(
    (p) =>
      p.publicationStatus === 'active' &&
      p.approvalStatus === 'approved' &&
      p.availability === 'Available',
  );
  const cutoff14d = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const soldQty = new Map<string, number>();
  const recentQty = new Map<string, number>();
  const cancelledQty = new Map<string, number>();

  for (const oi of orderItems) {
    if (!oi.productId) continue;
    if (oi.fulfillmentStatus === 'Cancelled') {
      cancelledQty.set(
        oi.productId,
        (cancelledQty.get(oi.productId) || 0) + oi.quantity,
      );
      continue;
    }
    soldQty.set(oi.productId, (soldQty.get(oi.productId) || 0) + oi.quantity);
    if (Date.parse(oi.createdAt) >= cutoff14d) {
      recentQty.set(
        oi.productId,
        (recentQty.get(oi.productId) || 0) + oi.quantity,
      );
    }
  }

  const newArrivals = [...liveProducts]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((p) => p.id);

  const bestSelling = [...liveProducts]
    .sort((a, b) => {
      const sa = Math.max(soldQty.get(a.id) || 0, a.soldCount || 0);
      const sb = Math.max(soldQty.get(b.id) || 0, b.soldCount || 0);
      if (sb !== sa) return sb - sa;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    })
    .map((p) => p.id);

  const trending = [...liveProducts]
    .sort((a, b) => {
      const score = (p: (typeof liveProducts)[number]) => {
        const recent = recentQty.get(p.id) || 0;
        const total = Math.max(soldQty.get(p.id) || 0, p.soldCount || 0);
        const cancels = cancelledQty.get(p.id) || 0;
        const ageDays = Math.max(
          0,
          (Date.now() - (Date.parse(p.createdAt) || 0)) / (24 * 60 * 60 * 1000),
        );
        const recencyBoost = Math.max(0, 30 - ageDays) * 0.4;
        return recent * 12 + total * 4 + recencyBoost - cancels * 6;
      };
      return score(b) - score(a);
    })
    .map((p) => p.id);

  const soldCountById: Record<string, number> = {};
  for (const p of liveProducts) {
    soldCountById[p.id] = Math.max(soldQty.get(p.id) || 0, p.soldCount || 0);
  }

  return {newArrivals, bestSelling, trending, soldCountById};
}
