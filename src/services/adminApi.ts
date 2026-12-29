import type {
  AdminAuditLogRecord,
  AdminCustomerSummary,
  AdminDateRange,
  AdminMerchantDetail,
  AdminOverviewData,
  ClothingItem,
  CustomCouponRecord,
  CustomOrderRequest,
  CustomOrderRequestStatus,
  DeliveryZoneConfig,
  InventoryLogRecord,
  MarketplaceSettings,
  ProductApprovalStatus,
  SellerApprovalStatus,
  SellerProfile,
  StoreOrder,
} from '../types';

const CSRF_HEADER = {'X-Requested-With': 'OriyellePortal'};

async function adminRequest<T>(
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

export async function adminFetchOverviewApi(
  range: AdminDateRange,
): Promise<AdminOverviewData> {
  return adminRequest<AdminOverviewData>(
    `/api/admin/overview?range=${encodeURIComponent(range)}`,
    {method: 'GET'},
  );
}

export async function adminFetchOrdersApi(): Promise<StoreOrder[]> {
  const res = await adminRequest<{orders: StoreOrder[]}>('/api/admin/orders', {
    method: 'GET',
  });
  return res.orders;
}

export async function adminUpdateOrderStatusApi(
  orderId: string,
  status: string,
  reason?: string,
): Promise<StoreOrder> {
  const res = await adminRequest<{order: StoreOrder}>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({status, reason}),
    },
  );
  return res.order;
}

export async function adminFetchProductsApi(): Promise<ClothingItem[]> {
  const res = await adminRequest<{products: ClothingItem[]}>(
    '/api/admin/products',
    {method: 'GET'},
  );
  return res.products;
}

export async function adminCreateProductApi(input: {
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
}): Promise<ClothingItem> {
  const res = await adminRequest<{product: ClothingItem}>(
    '/api/admin/products',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.product;
}

export async function adminUpdateProductApi(
  productId: string,
  patch: {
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
): Promise<ClothingItem> {
  const res = await adminRequest<{product: ClothingItem}>(
    `/api/admin/products/${encodeURIComponent(productId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.product;
}

export async function adminDeleteProductApi(productId: string): Promise<void> {
  await adminRequest<{deleted: boolean}>(
    `/api/admin/products/${encodeURIComponent(productId)}`,
    {method: 'DELETE'},
  );
}

export async function adminUpdateSellerApprovalApi(
  sellerId: string,
  approvalStatus: SellerApprovalStatus,
  note?: string,
): Promise<SellerProfile> {
  const res = await adminRequest<{seller: SellerProfile}>(
    `/api/admin/sellers/${encodeURIComponent(sellerId)}/approval`,
    {
      method: 'PATCH',
      body: JSON.stringify({approvalStatus, note}),
    },
  );
  return res.seller;
}

export async function adminFetchMerchantDetailApi(
  sellerId: string,
): Promise<AdminMerchantDetail> {
  return adminRequest<AdminMerchantDetail>(
    `/api/admin/sellers/${encodeURIComponent(sellerId)}/detail`,
    {method: 'GET'},
  );
}

export async function adminFetchInventoryLogsApi(): Promise<
  InventoryLogRecord[]
> {
  const res = await adminRequest<{logs: InventoryLogRecord[]}>(
    '/api/admin/inventory-logs',
    {method: 'GET'},
  );
  return res.logs;
}

export async function adminFetchCustomCouponsApi(): Promise<
  CustomCouponRecord[]
> {
  const res = await adminRequest<{coupons: CustomCouponRecord[]}>(
    '/api/admin/custom-coupons',
    {method: 'GET'},
  );
  return res.coupons;
}

export async function adminCreateCustomCouponApi(input: {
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
}): Promise<CustomCouponRecord> {
  const res = await adminRequest<{coupon: CustomCouponRecord}>(
    '/api/admin/custom-coupons',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.coupon;
}

export async function adminUpdateCustomCouponApi(
  couponId: string,
  patch: {
    active?: boolean;
    expiresAt?: string | null;
    usageLimit?: number | null;
  },
): Promise<CustomCouponRecord> {
  const res = await adminRequest<{coupon: CustomCouponRecord}>(
    `/api/admin/custom-coupons/${encodeURIComponent(couponId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.coupon;
}

export async function adminDeleteCustomCouponApi(
  couponId: string,
): Promise<void> {
  await adminRequest<{deleted: boolean}>(
    `/api/admin/custom-coupons/${encodeURIComponent(couponId)}`,
    {method: 'DELETE'},
  );
}

export async function adminFetchCustomersApi(): Promise<AdminCustomerSummary[]> {
  const res = await adminRequest<{customers: AdminCustomerSummary[]}>(
    '/api/admin/customers',
    {method: 'GET'},
  );
  return res.customers;
}

export async function adminUpdateCustomerStatusApi(
  customerId: string,
  accountStatus: 'active' | 'suspended',
): Promise<{customerId: string; accountStatus: 'active' | 'suspended'}> {
  return adminRequest(
    `/api/admin/customers/${encodeURIComponent(customerId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({accountStatus}),
    },
  );
}

export async function adminFetchAuditLogsApi(): Promise<AdminAuditLogRecord[]> {
  const res = await adminRequest<{logs: AdminAuditLogRecord[]}>(
    '/api/admin/audit-logs',
    {method: 'GET'},
  );
  return res.logs;
}

export async function adminSaveDeliverySettingsApi(input: {
  deliveryZones: DeliveryZoneConfig[];
  defaultDeliveryCharge?: number;
  freeDeliveryThreshold: number;
}): Promise<MarketplaceSettings> {
  return adminRequest<MarketplaceSettings>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function adminVerifyPinApi(
  pin: string,
): Promise<{authenticated: boolean}> {
  return adminRequest<{authenticated: boolean}>('/api/admin/verify', {
    method: 'POST',
    body: JSON.stringify({pin}),
  });
}

export async function adminSetPartnerMessageStatusApi(
  id: string,
  status: 'sent' | 'pending',
): Promise<void> {
  await adminRequest(`/api/admin/coupons/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({status}),
  });
}

export async function adminFetchOrderRequestsApi(): Promise<
  CustomOrderRequest[]
> {
  const res = await adminRequest<{requests: CustomOrderRequest[]}>(
    '/api/admin/order-requests',
    {method: 'GET'},
  );
  return res.requests;
}

export async function adminUpdateOrderRequestApi(
  requestId: string,
  patch: {
    status?: CustomOrderRequestStatus;
    quotedPrice?: number | null;
    adminNote?: string;
  },
): Promise<CustomOrderRequest> {
  const res = await adminRequest<{request: CustomOrderRequest}>(
    `/api/admin/order-requests/${encodeURIComponent(requestId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
  );
  return res.request;
}
