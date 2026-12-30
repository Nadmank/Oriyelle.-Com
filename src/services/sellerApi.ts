import type {
  AdminCouponsOverview,
  AdminSellerSummary,
  ClothingItem,
  CouponNotificationLog,
  CouponPricingSummary,
  FulfillmentStatus,
  MarketplaceSettings,
  PublicMerchant,
  SellerDashboardSummary,
  SellerOrderItem,
  SellerProfile,
  SellerTransaction,
  StoreOrder,
} from '../types';

const CSRF_HEADER = {'X-Requested-With': 'OriyellePortal'};

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...CSRF_HEADER,
      ...(options.headers || {}),
    },
  });

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response fallback
  }

  if (!response.ok) {
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed (HTTP ${response.status})`;
    const err = new Error(message) as Error & {status?: number; code?: string};
    err.status = response.status;
    if (typeof data.code === 'string') err.code = data.code;
    throw err;
  }

  return data as unknown as T;
}

// =========================================================================
// Public Marketplace Settings & Order Placement
// =========================================================================

export async function fetchMarketplaceSettings(): Promise<MarketplaceSettings> {
  return apiRequest<MarketplaceSettings>('/api/marketplace/settings', {
    method: 'GET',
  });
}

export async function fetchPublicMerchantsApi(options?: {
  bestOnly?: boolean;
  limit?: number;
}): Promise<PublicMerchant[]> {
  const params = new URLSearchParams();
  if (options?.bestOnly) {
    params.set('bestOnly', '1');
  }
  if (typeof options?.limit === 'number' && options.limit > 0) {
    params.set('limit', String(options.limit));
  }
  const qs = params.toString();
  try {
    const res = await apiRequest<{merchants: PublicMerchant[]}>(
      qs ? `/api/merchants?${qs}` : '/api/merchants',
      {method: 'GET'},
    );
    if (Array.isArray(res.merchants) && res.merchants.length > 0) {
      return res.merchants;
    }
  } catch {
    // Fallback to direct Firestore read below (e.g. if edge deployment lags)
  }

  try {
    const [{collection, getDocs, limit, query}, {db}] = await Promise.all([
      import('firebase/firestore'),
      import('../firebase'),
    ]);
    const [sellersSnap, clothingSnap] = await Promise.all([
      getDocs(query(collection(db, 'sellers'), limit(200))),
      getDocs(query(collection(db, 'clothing'), limit(300))),
    ]);
    const countBySellerId = new Map<string, number>();
    const countByShopName = new Map<string, number>();
    for (const d of clothingSnap.docs) {
      if (d.id.startsWith('__')) continue;
      const raw = d.data() as Record<string, unknown>;
      if (raw.publicationStatus === 'archived') continue;
      if (raw.approvalStatus === 'pending' || raw.approvalStatus === 'rejected') {
        continue;
      }
      const sid = typeof raw.sellerId === 'string' ? raw.sellerId.trim() : '';
      const shop =
        typeof raw.shopName === 'string' && raw.shopName.trim()
          ? raw.shopName.trim().toLowerCase()
          : typeof raw.sellerName === 'string' && raw.sellerName.trim()
            ? raw.sellerName.trim().toLowerCase()
            : '';
      if (sid) countBySellerId.set(sid, (countBySellerId.get(sid) ?? 0) + 1);
      if (shop) countByShopName.set(shop, (countByShopName.get(shop) ?? 0) + 1);
    }

    const list: PublicMerchant[] = sellersSnap.docs
      .filter((d) => {
        const raw = d.data() as Record<string, unknown>;
        if (raw.accountStatus === 'suspended') return false;
        if (raw.approvalStatus === 'pending' || raw.approvalStatus === 'rejected') {
          return false;
        }
        return true;
      })
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const shopName =
          typeof raw.shopName === 'string' && raw.shopName.trim()
            ? raw.shopName.trim()
            : 'Oriyelle Merchant';
        const ownerName =
          typeof raw.ownerName === 'string' ? raw.ownerName.trim() : '';
        const locationLabel =
          typeof raw.pickupLocationLabel === 'string' &&
          raw.pickupLocationLabel.trim()
            ? raw.pickupLocationLabel.trim()
            : 'Gazipur';
        const createdAt =
          typeof raw.createdAt === 'string'
            ? raw.createdAt
            : new Date().toISOString();
        const productCount = Math.max(
          countBySellerId.get(d.id) ?? 0,
          countByShopName.get(shopName.toLowerCase()) ?? 0,
        );
        return {
          sellerId: d.id,
          shopName,
          ownerName,
          locationLabel,
          productCount,
          createdAt,
        };
      })
      .sort((a, b) => {
        if (b.productCount !== a.productCount) {
          return b.productCount - a.productCount;
        }
        return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
      });

    const maxCount =
      typeof options?.limit === 'number' && options.limit > 0
        ? options.limit
        : options?.bestOnly
          ? 5
          : undefined;
    return maxCount ? list.slice(0, maxCount) : list;
  } catch {
    return [];
  }
}

export interface PlaceServerOrderInput {
  items: Array<{
    productId: string;
    quantity: number;
    selectedSize?: string;
    selectedColor?: string;
    selectedYards?: number;
  }>;
  deliveryAreaId: string;
  deliveryAreaLabel: string;
  baseDeliveryCharge: number;
  platformFreeDelivery: boolean;
  discountAmount?: number;
  promoCode?: string;
  couponCode?: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  notes?: string;
}

export async function placeOrdersViaServer(
  input: PlaceServerOrderInput,
): Promise<StoreOrder[]> {
  const res = await apiRequest<{orders: StoreOrder[]}>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.orders;
}

export interface ValidateCouponResponse {
  valid: boolean;
  canonicalCode?: 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';
  owner?: 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
  breakdown?: CouponPricingSummary;
  error?: string;
}

export async function validateCouponApi(input: {
  couponCode: string;
  items: Array<{
    productId: string;
    quantity: number;
    selectedYards?: number;
  }>;
  applyWinterOffer?: boolean;
}): Promise<ValidateCouponResponse> {
  return apiRequest<ValidateCouponResponse>('/api/coupons/validate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// =========================================================================
// Seller Authentication & Profile API
// =========================================================================

export interface SellerAuthMeResponse {
  seller: SellerProfile;
  commissionRate: number;
  categories: string[];
}

export async function sellerMeApi(): Promise<SellerAuthMeResponse> {
  return apiRequest<SellerAuthMeResponse>('/api/seller/me', {method: 'GET'});
}

export async function sellerRegisterApi(input: {
  shopName: string;
  ownerName: string;
  phone: string;
  pickupLocationLabel: string;
  pickupCoords?: {lat: number; lng: number};
  pickupLocationSelection?: {
    districtId: string;
    thanaId: string;
    unionId: string;
  };
  password: string;
  confirmPassword?: string;
}): Promise<SellerProfile> {
  const res = await apiRequest<{seller: SellerProfile}>('/api/seller/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.seller;
}

export async function sellerLoginApi(input: {
  phone: string;
  password: string;
}): Promise<SellerProfile> {
  const res = await apiRequest<{seller: SellerProfile}>('/api/seller/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.seller;
}

export async function sellerLogoutApi(): Promise<void> {
  await apiRequest<{loggedOut: boolean}>('/api/seller/logout', {
    method: 'POST',
  });
}

export async function updateSellerProfileApi(input: {
  shopName?: string;
  ownerName?: string;
  phone?: string;
  currentPin?: string;
  pickupLocationLabel?: string;
  pickupCoords?: {lat: number; lng: number};
  pickupLocationSelection?: {
    districtId: string;
    thanaId: string;
    unionId: string;
  };
}): Promise<SellerProfile> {
  const res = await apiRequest<{seller: SellerProfile}>('/api/seller/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return res.seller;
}

// =========================================================================
// Seller Dashboard, Products, Orders & Transactions API
// =========================================================================

export async function fetchSellerDashboardApi(): Promise<{
  seller: SellerProfile;
  summary: SellerDashboardSummary;
}> {
  return apiRequest<{seller: SellerProfile; summary: SellerDashboardSummary}>(
    '/api/seller/dashboard',
    {method: 'GET'},
  );
}

export async function fetchSellerProductsApi(): Promise<ClothingItem[]> {
  const res = await apiRequest<{products: ClothingItem[]}>(
    '/api/seller/products',
    {method: 'GET'},
  );
  return res.products;
}

export async function fetchSellerProductByIdApi(
  productId: string,
): Promise<ClothingItem> {
  const res = await apiRequest<{product: ClothingItem}>(
    `/api/seller/products/${encodeURIComponent(productId)}`,
    {method: 'GET'},
  );
  return res.product;
}

export interface SaveSellerProductPayload {
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  description?: string;
  images: string[];
  videoUrl?: string;
  videoDurationSec?: number;
  sizes?: string[];
  colors?: string[];
  specNote?: string;
  inStock: boolean;
  limitedStock?: boolean;
  customSizeNote?: string;
  sellerSponsoredFreeDelivery: boolean;
  nameBn?: string;
  nameEn?: string;
  descriptionBn?: string;
  descriptionEn?: string;
  specNoteBn?: string;
  specNoteEn?: string;
}

export async function createSellerProductApi(
  payload: SaveSellerProductPayload,
): Promise<ClothingItem> {
  const res = await apiRequest<{product: ClothingItem}>('/api/seller/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.product;
}

export async function updateSellerProductApi(
  productId: string,
  payload: Partial<SaveSellerProductPayload> & {
    publicationStatus?: 'active' | 'archived';
  },
): Promise<ClothingItem> {
  const res = await apiRequest<{product: ClothingItem}>(
    `/api/seller/products/${encodeURIComponent(productId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
  return res.product;
}

export async function archiveSellerProductApi(
  productId: string,
): Promise<void> {
  await apiRequest<{archived: boolean}>(
    `/api/seller/products/${encodeURIComponent(productId)}`,
    {method: 'DELETE'},
  );
}

export async function fetchSellerPendingOrderCountApi(): Promise<number> {
  const res = await apiRequest<{pendingCount: number}>(
    '/api/seller/orders/pending-count',
    {method: 'GET'},
  );
  return Math.max(0, Number(res.pendingCount) || 0);
}

export async function fetchSellerOrdersApi(): Promise<SellerOrderItem[]> {
  const res = await apiRequest<{orderItems: SellerOrderItem[]}>(
    '/api/seller/orders',
    {method: 'GET'},
  );
  return res.orderItems;
}

export async function updateSellerOrderStatusApi(
  orderItemId: string,
  status: Exclude<FulfillmentStatus, 'Cancelled'>,
): Promise<SellerOrderItem> {
  const res = await apiRequest<{orderItem: SellerOrderItem}>(
    `/api/seller/order-items/${encodeURIComponent(orderItemId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({status}),
    },
  );
  return res.orderItem;
}

export async function fetchSellerTransactionsApi(): Promise<SellerTransaction[]> {
  const res = await apiRequest<{transactions: SellerTransaction[]}>(
    '/api/seller/transactions',
    {method: 'GET'},
  );
  return res.transactions;
}

// =========================================================================
// Admin API (Strictly Separate from Seller Portal)
// =========================================================================

export async function adminLogoutApi(): Promise<void> {
  await apiRequest<{loggedOut: boolean}>('/api/admin/logout', {
    method: 'POST',
  });
}

export async function adminFetchSettingsApi(): Promise<MarketplaceSettings> {
  return apiRequest<MarketplaceSettings>('/api/admin/settings', {
    method: 'GET',
  });
}

export async function adminUpdateSettingsApi(input: {
  commissionRate?: number;
  addCategory?: string;
  removeCategory?: string;
}): Promise<MarketplaceSettings> {
  return apiRequest<MarketplaceSettings>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function adminFetchSellersApi(): Promise<AdminSellerSummary[]> {
  const res = await apiRequest<{sellers: AdminSellerSummary[]}>(
    '/api/admin/sellers',
    {method: 'GET'},
  );
  return res.sellers;
}

export async function adminUpdateSellerStatusApi(
  sellerId: string,
  accountStatus: 'active' | 'suspended',
): Promise<SellerProfile> {
  const res = await apiRequest<{seller: SellerProfile}>(
    `/api/admin/sellers/${encodeURIComponent(sellerId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({accountStatus}),
    },
  );
  return res.seller;
}

export async function adminFetchOrderItemsApi(): Promise<SellerOrderItem[]> {
  const res = await apiRequest<{orderItems: SellerOrderItem[]}>(
    '/api/admin/order-items',
    {method: 'GET'},
  );
  return res.orderItems;
}

export async function adminSettleOrderItemApi(
  orderItemId: string,
): Promise<SellerOrderItem> {
  const res = await apiRequest<{orderItem: SellerOrderItem}>(
    `/api/admin/order-items/${encodeURIComponent(orderItemId)}/settle`,
    {method: 'POST'},
  );
  return res.orderItem;
}

export async function adminCancelOrderItemApi(
  orderItemId: string,
): Promise<SellerOrderItem> {
  const res = await apiRequest<{orderItem: SellerOrderItem}>(
    `/api/admin/order-items/${encodeURIComponent(orderItemId)}/cancel`,
    {method: 'POST'},
  );
  return res.orderItem;
}

export interface SubmitSiteFeedbackInput {
  topics: string[];
  note?: string;
  name?: string;
}

export async function submitHomepageFeedbackApi(
  input: SubmitSiteFeedbackInput,
): Promise<{
  id: string;
  topics: string[];
  note?: string;
  name?: string;
  source: 'homepage';
  submittedAt: string;
}> {
  const res = await apiRequest<{
    feedback: {
      id: string;
      topics: string[];
      note?: string;
      name?: string;
      source: 'homepage';
      submittedAt: string;
    };
  }>('/api/feedback', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.feedback;
}

export async function adminFetchSiteFeedbackApi(): Promise<
  Array<{
    id: string;
    topics: string[];
    note?: string;
    name?: string;
    source: 'homepage';
    submittedAt: string;
  }>
> {
  const res = await apiRequest<{
    feedback: Array<{
      id: string;
      topics: string[];
      note?: string;
      name?: string;
      source: 'homepage';
      submittedAt: string;
    }>;
  }>('/api/admin/feedback', {method: 'GET'});
  return res.feedback;
}

export async function adminFetchCouponsOverviewApi(): Promise<AdminCouponsOverview> {
  return apiRequest<AdminCouponsOverview>('/api/admin/coupons', {
    method: 'GET',
  });
}

export async function adminRetryCouponNotificationApi(
  id: string,
): Promise<CouponNotificationLog> {
  const res = await apiRequest<{record: CouponNotificationLog}>(
    `/api/admin/coupons/${encodeURIComponent(id)}/retry`,
    {method: 'POST'},
  );
  return res.record;
}
