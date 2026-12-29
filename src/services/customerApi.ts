import type {CustomOrderRequest, StoreOrder} from '../types';

const CSRF_HEADER = {'X-Requested-With': 'OriyellePortal'};

async function customerApiRequest<T>(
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

export type ReferralRewardStatus =
  | 'pending'
  | 'qualified'
  | 'available'
  | 'redeemed'
  | 'expired'
  | 'cancelled';

export type DeliveryRewardStatus =
  | 'available'
  | 'reserved'
  | 'redeemed'
  | 'expired'
  | 'cancelled';

export type DeliveryRewardSource = 'first_order' | 'referral_earned';

export interface CustomerProfile {
  customerId: string;
  name: string;
  phone: string;
  referralCode: string;
  firstOrderRewardUsed: boolean;
  referredByCustomerId?: string;
  referredByCode?: string;
  accountStatus: 'active' | 'suspended';
  createdAt: string;
  updatedAt?: string;
}

export interface DeliveryReward {
  id: string;
  customerId: string;
  source: DeliveryRewardSource;
  referralId?: string;
  status: DeliveryRewardStatus;
  redeemedOrderId?: string;
  waivedAmount?: number;
  createdAt: string;
  expiresAt?: string;
  redeemedAt?: string;
  updatedAt: string;
}

export interface ReferralEntry {
  id: string;
  referrerCustomerId: string;
  referredCustomerId: string;
  referredDisplayName: string;
  referredPhoneMasked: string;
  referralCode: string;
  referralDate: string;
  firstOrderId?: string;
  orderCompletionStatus:
    | 'awaiting_order'
    | 'pending_delivery'
    | 'delivered'
    | 'cancelled';
  rewardStatus: ReferralRewardStatus;
  rewardId?: string;
  rewardCreatedAt?: string;
  rewardRedemptionDate?: string;
  fraudFlag?: boolean;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RewardEvent {
  id: string;
  type:
    | 'issued'
    | 'reserved'
    | 'redeemed'
    | 'restored'
    | 'expired'
    | 'cancelled'
    | 'admin_resolved'
    | 'admin_disabled';
  customerId: string;
  rewardId?: string;
  referralId?: string;
  orderId?: string;
  note: string;
  createdAt: string;
}

export interface CustomerReferralSummary {
  referralCode: string;
  firstOrderRewardStatus: 'available' | 'redeemed' | 'used';
  availableReferralCount: number;
  pendingReferralCount: number;
  redeemedReferralCount: number;
  totalAvailableFreeDeliveries: number;
  rewards: DeliveryReward[];
  referrals: ReferralEntry[];
}

export interface DeliveryPreviewResult {
  eligible: boolean;
  requiresLogin: boolean;
  originalDeliveryCharge: number;
  rewardDiscount: number;
  finalDeliveryCharge: number;
  rewardId?: string;
  rewardSource?: DeliveryRewardSource;
  availableCount: number;
  expiresAt?: string;
  reason?: string;
}

export interface AdminReferralsOverview {
  kpis: {
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    issuedRewards: number;
    redeemedRewards: number;
    cancelledReferrals: number;
  };
  referrals: ReferralEntry[];
  recentEvents: RewardEvent[];
}

export async function customerMeApi(): Promise<{
  authenticated: boolean;
  customer: CustomerProfile | null;
  summary: CustomerReferralSummary | null;
}> {
  return customerApiRequest('/api/customer/me', {method: 'GET'});
}

export async function customerRegisterApi(input: {
  name: string;
  phone: string;
  password: string;
  referralCode?: string;
}): Promise<{
  customer: CustomerProfile;
  referralApplied: boolean;
  summary: CustomerReferralSummary;
}> {
  return customerApiRequest('/api/customer/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function customerLoginApi(input: {
  phone: string;
  password: string;
}): Promise<{
  customer: CustomerProfile;
  summary: CustomerReferralSummary;
}> {
  return customerApiRequest('/api/customer/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function customerLogoutApi(): Promise<void> {
  await customerApiRequest('/api/customer/logout', {method: 'POST'});
}

export async function customerUpdateProfileApi(input: {
  name: string;
}): Promise<{customer: CustomerProfile}> {
  return customerApiRequest('/api/customer/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function customerChangePasswordApi(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{updated: boolean}> {
  return customerApiRequest('/api/customer/password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function customerFetchOrdersApi(): Promise<StoreOrder[]> {
  const res = await customerApiRequest<{orders: StoreOrder[]}>(
    '/api/customer/orders',
    {method: 'GET'},
  );
  return res.orders;
}

export async function customerFetchReferralsApi(): Promise<CustomerReferralSummary> {
  return customerApiRequest<CustomerReferralSummary>(
    '/api/customer/referrals',
    {method: 'GET'},
  );
}

export async function validateReferralCodeApi(code: string): Promise<{
  valid: boolean;
  code: string;
  referrerFirstName?: string;
}> {
  return customerApiRequest(
    `/api/referrals/validate?code=${encodeURIComponent(code)}`,
    {method: 'GET'},
  );
}

export async function previewCheckoutDeliveryApi(input: {
  phoneNumber?: string;
  baseDeliveryCharge: number;
  alreadyFree?: boolean;
}): Promise<DeliveryPreviewResult> {
  return customerApiRequest<DeliveryPreviewResult>(
    '/api/checkout/delivery-preview',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function adminFetchReferralsApi(): Promise<AdminReferralsOverview> {
  return customerApiRequest<AdminReferralsOverview>('/api/admin/referrals', {
    method: 'GET',
  });
}

export async function adminResolveReferralApi(
  referralId: string,
  note?: string,
): Promise<ReferralEntry> {
  const res = await customerApiRequest<{referral: ReferralEntry}>(
    `/api/admin/referrals/${encodeURIComponent(referralId)}/resolve`,
    {
      method: 'POST',
      body: JSON.stringify({note: note || ''}),
    },
  );
  return res.referral;
}

export async function adminDisableReferralApi(
  referralId: string,
  note?: string,
): Promise<ReferralEntry> {
  const res = await customerApiRequest<{referral: ReferralEntry}>(
    `/api/admin/referrals/${encodeURIComponent(referralId)}/disable`,
    {
      method: 'POST',
      body: JSON.stringify({note: note || ''}),
    },
  );
  return res.referral;
}

export async function submitCustomOrderRequestApi(input: {
  imageUrl: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  note?: string;
}): Promise<CustomOrderRequest> {
  const res = await customerApiRequest<{request: CustomOrderRequest}>(
    '/api/order-requests',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return res.request;
}
