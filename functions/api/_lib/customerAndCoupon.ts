import crypto from 'node:crypto';
import {
  fsAddDoc,
  fsGetDoc,
  fsQueryEquals,
  fsSetDocMerge,
  fsUpdateDoc,
} from './firestoreRest';
import {
  CLOTHING_COLLECTION,
  ORDERS_COLLECTION,
  SESSION_MAX_AGE_SEC,
  buildCookieHeader,
  hashPassword,
  isValidBdPhone,
  normalizeBdPhone,
  parseCookies,
  requireSessionSecret,
  signToken,
  verifyPassword,
  verifyToken,
  type PagesEnv,
} from './marketplace';

const CUSTOMERS_COLLECTION = 'customers';
const REFERRALS_COLLECTION = 'referrals';
const DELIVERY_REWARDS_COLLECTION = 'deliveryRewards';
const REWARD_EVENTS_COLLECTION = 'rewardEvents';
const OFFER_SETTINGS_COLLECTION = 'storeSettings';
const OFFER_SETTINGS_DOC = 'winterOffer';
const CUSTOMER_COOKIE_NAME = 'oriyelle_customer_session';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// =========================================================================
// Partner Coupon Validation & Authoritative 2% Discount Calculation
// =========================================================================

export type CouponOwnerName = 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
export type CanonicalCouponCode = 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';

interface ApprovedCouponIdentity {
  owner: CouponOwnerName;
  canonicalCode: CanonicalCouponCode;
  variations: readonly string[];
  discountPercent: number;
  commissionPercent: number;
}

const APPROVED_COUPONS: readonly ApprovedCouponIdentity[] = [
  {
    owner: 'Nadman',
    canonicalCode: 'NADMAN',
    variations: ['nadman'],
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Mister',
    canonicalCode: 'MISTER',
    variations: ['mister', 'mr', 'mr.'],
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Roni',
    canonicalCode: 'RONI',
    variations: ['roni', 'rony'],
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Ridoy',
    canonicalCode: 'RIDOY',
    variations: ['ridoy', 'rydoy', 'riduy'],
    discountPercent: 2,
    commissionPercent: 2,
  },
] as const;

const VARIATION_LOOKUP = new Map<string, ApprovedCouponIdentity>();
for (const entry of APPROVED_COUPONS) {
  for (const variation of entry.variations) {
    VARIATION_LOOKUP.set(variation.trim().toLowerCase(), entry);
  }
}

export function resolvePartnerCouponEdge(rawCode: unknown): {
  valid: boolean;
  owner?: CouponOwnerName;
  canonicalCode?: CanonicalCouponCode;
} {
  const normalized =
    typeof rawCode === 'string' ? rawCode.trim().toLowerCase() : '';
  if (!normalized) return {valid: false};
  const matched = VARIATION_LOOKUP.get(normalized);
  if (!matched) return {valid: false};
  return {
    valid: true,
    owner: matched.owner,
    canonicalCode: matched.canonicalCode,
  };
}

function roundMoneyInt(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val));
}

function roundPercentOneDecimal(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 10) / 10;
}

async function getAuthoritativeOfferSettingsEdge(env: PagesEnv): Promise<{
  enabled: boolean;
  minItems: number;
  mode: 'manual' | 'fixed' | 'percent';
  value: number;
}> {
  try {
    const snap = await fsGetDoc(
      env,
      OFFER_SETTINGS_COLLECTION,
      OFFER_SETTINGS_DOC,
    );
    if (!snap) return {enabled: true, minItems: 2, mode: 'manual', value: 0};
    const raw = snap.data;
    const mode =
      raw.mode === 'fixed' || raw.mode === 'percent' ? raw.mode : 'manual';
    return {
      enabled: raw.enabled !== false,
      minItems: Math.max(2, Math.round(Number(raw.minItems) || 2)),
      mode,
      value: Math.max(0, Number(raw.value) || 0),
    };
  } catch {
    return {enabled: true, minItems: 2, mode: 'manual', value: 0};
  }
}

export async function previewCouponCheckoutEdge(
  env: PagesEnv,
  input: {
    couponCode: string;
    items: Array<{
      productId?: string;
      quantity?: number;
      selectedYards?: number;
    }>;
    applyWinterOffer?: boolean;
  },
) {
  const resolved = resolvePartnerCouponEdge(input.couponCode);
  if (!resolved.valid || !resolved.canonicalCode || !resolved.owner) {
    return {
      valid: false as const,
      error:
        'কুপন কোডটি সঠিক নয়। অনুমোদিত কোড (যেমন: NADMAN, MISTER, RONI বা RIDOY) দিন।',
    };
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return {
      valid: false as const,
      error: 'কুপন প্রয়োগ করতে অন্তত ১টি পণ্য থাকতে হবে।',
    };
  }

  let originalProductTotal = 0;
  let sellingProductTotal = 0;
  let totalQty = 0;

  for (const line of input.items) {
    const qty = Math.max(1, roundMoneyInt(Number(line.quantity) || 1));
    const productSnap = await fsGetDoc(
      env,
      CLOTHING_COLLECTION,
      String(line.productId || ''),
    );
    if (!productSnap) {
      return {
        valid: false as const,
        error: 'পণ্যটি স্টোরে পাওয়া যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।',
      };
    }
    const pData = productSnap.data;
    const baseSelling = Math.max(0, roundMoneyInt(Number(pData.price) || 0));
    const rawOriginal = Number(pData.originalPrice);
    const baseOriginal =
      Number.isFinite(rawOriginal) && rawOriginal > baseSelling
        ? roundMoneyInt(rawOriginal)
        : baseSelling;
    const yards =
      typeof line.selectedYards === 'number' &&
      Number.isFinite(line.selectedYards) &&
      line.selectedYards > 0
        ? line.selectedYards
        : undefined;
    const isYardage = pData.category === 'থান/গজ কাপড়';
    const sellingUnit =
      isYardage && yards ? roundMoneyInt(baseSelling * yards) : baseSelling;
    const originalUnit = Math.max(
      sellingUnit,
      isYardage && yards ? roundMoneyInt(baseOriginal * yards) : baseOriginal,
    );
    originalProductTotal += originalUnit * qty;
    sellingProductTotal += sellingUnit * qty;
    totalQty += qty;
  }

  let existingOfferDiscountAmount = 0;
  if (input.applyWinterOffer) {
    const offerSettings = await getAuthoritativeOfferSettingsEdge(env);
    if (offerSettings.enabled && totalQty >= offerSettings.minItems) {
      if (offerSettings.mode === 'fixed') {
        existingOfferDiscountAmount = Math.min(
          roundMoneyInt(offerSettings.value),
          sellingProductTotal,
        );
      } else if (offerSettings.mode === 'percent') {
        const pct = Math.min(90, Math.max(0, offerSettings.value));
        existingOfferDiscountAmount = Math.round(
          (sellingProductTotal * pct) / 100,
        );
      }
    }
  }

  const productDiscountAmount = Math.max(
    0,
    originalProductTotal - sellingProductTotal,
  );
  const existingDiscountAmount = Math.min(
    originalProductTotal,
    productDiscountAmount + existingOfferDiscountAmount,
  );
  const existingDiscountPercent =
    originalProductTotal > 0
      ? roundPercentOneDecimal(
          (existingDiscountAmount / originalProductTotal) * 100,
        )
      : 0;
  const netBeforeCoupon = Math.max(
    0,
    sellingProductTotal - existingOfferDiscountAmount,
  );
  const couponDiscountAmount = Math.min(
    netBeforeCoupon,
    Math.round(originalProductTotal * 0.02),
  );
  const finalProductPayable = Math.max(
    0,
    netBeforeCoupon - couponDiscountAmount,
  );
  const totalDiscountAmount = Math.max(
    0,
    originalProductTotal - finalProductPayable,
  );
  const totalDiscountPercent =
    originalProductTotal > 0
      ? roundPercentOneDecimal(
          (totalDiscountAmount / originalProductTotal) * 100,
        )
      : 0;
  const eligiblePurchaseAmount = originalProductTotal;
  const partnerCommissionAmount = Math.round(eligiblePurchaseAmount * 0.02);

  return {
    valid: true as const,
    canonicalCode: resolved.canonicalCode,
    owner: resolved.owner,
    breakdown: {
      originalProductTotal,
      sellingProductTotal,
      productDiscountAmount,
      existingOfferDiscountAmount,
      existingDiscountAmount,
      existingDiscountPercent,
      couponDiscountPercent: 2,
      couponDiscountAmount,
      totalDiscountAmount,
      totalDiscountPercent,
      finalProductPayable,
      eligiblePurchaseAmount,
      partnerCommissionAmount,
    },
  };
}

// =========================================================================
// Customer Session Cookies & Auth Helpers
// =========================================================================

export interface CustomerSessionPayload {
  role: 'customer';
  customerId: string;
  iat: number;
  exp: number;
}

export interface CustomerPublicProfile {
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

export class CustomerAuthErrorEdge extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'CustomerAuthErrorEdge';
    this.code = code;
    this.status = status;
  }
}

export function createCustomerSessionCookie(
  request: Request,
  env: PagesEnv,
  customerId: string,
): string {
  const secret = requireSessionSecret(env);
  const now = Date.now();
  const payload: CustomerSessionPayload = {
    role: 'customer',
    customerId,
    iat: now,
    exp: now + SESSION_MAX_AGE_SEC * 1000,
  };
  return buildCookieHeader(
    CUSTOMER_COOKIE_NAME,
    signToken(payload, secret),
    SESSION_MAX_AGE_SEC,
    request,
  );
}

export function clearCustomerSessionCookieHeader(request: Request): string {
  return buildCookieHeader(CUSTOMER_COOKIE_NAME, '', 0, request);
}

export function readCustomerSession(
  request: Request,
  env: PagesEnv,
): CustomerSessionPayload | null {
  const secret = (env.SESSION_SECRET || '').trim();
  if (!secret) return null;
  const token = parseCookies(request)[CUSTOMER_COOKIE_NAME];
  if (!token) return null;
  const parsed = verifyToken<CustomerSessionPayload>(token, secret);
  if (!parsed || parsed.role !== 'customer' || !parsed.customerId) return null;
  return parsed;
}

function toIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

function normalizeReferralCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
}

function generateRandomReferralCode(): string {
  let code = 'ORY';
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

function maskPhone(phone: string): string {
  const norm = normalizeBdPhone(phone);
  if (norm.length < 7) return '***';
  return `${norm.slice(0, 3)}****${norm.slice(-3)}`;
}

function maskFriendName(name: string, phone: string): string {
  const clean = name.trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const first = parts[0] || 'Friend';
  const lastInitial = parts.length > 1 ? ` ${parts[1][0].toUpperCase()}.` : '';
  return `${first}${lastInitial} · ${maskPhone(phone)}`;
}

function mapCustomerDoc(
  id: string,
  data: Record<string, unknown>,
): CustomerPublicProfile {
  return {
    customerId: id,
    name: typeof data.name === 'string' ? data.name : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    referralCode: typeof data.referralCode === 'string' ? data.referralCode : '',
    firstOrderRewardUsed: data.firstOrderRewardUsed === true,
    ...(typeof data.referredByCustomerId === 'string' &&
    data.referredByCustomerId
      ? {referredByCustomerId: data.referredByCustomerId}
      : {}),
    ...(typeof data.referredByCode === 'string' && data.referredByCode
      ? {referredByCode: data.referredByCode}
      : {}),
    accountStatus: data.accountStatus === 'suspended' ? 'suspended' : 'active',
    createdAt: toIso(data.createdAt),
    ...(typeof data.updatedAt === 'string' ? {updatedAt: data.updatedAt} : {}),
  };
}

function mapRewardDoc(id: string, data: Record<string, unknown>) {
  const validStatus =
    data.status === 'reserved' ||
    data.status === 'redeemed' ||
    data.status === 'expired' ||
    data.status === 'cancelled'
      ? data.status
      : 'available';
  return {
    id,
    customerId: typeof data.customerId === 'string' ? data.customerId : '',
    source:
      data.source === 'referral_earned' ? 'referral_earned' : 'first_order',
    ...(typeof data.referralId === 'string' && data.referralId
      ? {referralId: data.referralId}
      : {}),
    status: validStatus,
    ...(typeof data.redeemedOrderId === 'string' && data.redeemedOrderId
      ? {redeemedOrderId: data.redeemedOrderId}
      : {}),
    ...(typeof data.waivedAmount === 'number'
      ? {waivedAmount: data.waivedAmount}
      : {}),
    createdAt: toIso(data.createdAt),
    ...(typeof data.expiresAt === 'string' ? {expiresAt: data.expiresAt} : {}),
    ...(typeof data.redeemedAt === 'string' ? {redeemedAt: data.redeemedAt} : {}),
    updatedAt: toIso(data.updatedAt),
  };
}

function mapReferralDoc(id: string, data: Record<string, unknown>) {
  const validRewardStatus =
    data.rewardStatus === 'qualified' ||
    data.rewardStatus === 'available' ||
    data.rewardStatus === 'redeemed' ||
    data.rewardStatus === 'expired' ||
    data.rewardStatus === 'cancelled'
      ? data.rewardStatus
      : 'pending';
  const validOrderStatus =
    data.orderCompletionStatus === 'pending_delivery' ||
    data.orderCompletionStatus === 'delivered' ||
    data.orderCompletionStatus === 'cancelled'
      ? data.orderCompletionStatus
      : 'awaiting_order';
  return {
    id,
    referrerCustomerId:
      typeof data.referrerCustomerId === 'string'
        ? data.referrerCustomerId
        : '',
    referredCustomerId:
      typeof data.referredCustomerId === 'string'
        ? data.referredCustomerId
        : '',
    referredDisplayName:
      typeof data.referredDisplayName === 'string'
        ? data.referredDisplayName
        : 'Friend',
    referredPhoneMasked:
      typeof data.referredPhoneMasked === 'string'
        ? data.referredPhoneMasked
        : '***',
    referralCode:
      typeof data.referralCode === 'string' ? data.referralCode : '',
    referralDate: toIso(data.referralDate || data.createdAt),
    ...(typeof data.firstOrderId === 'string' && data.firstOrderId
      ? {firstOrderId: data.firstOrderId}
      : {}),
    orderCompletionStatus: validOrderStatus,
    rewardStatus: validRewardStatus,
    ...(typeof data.rewardId === 'string' && data.rewardId
      ? {rewardId: data.rewardId}
      : {}),
    ...(typeof data.rewardCreatedAt === 'string'
      ? {rewardCreatedAt: data.rewardCreatedAt}
      : {}),
    ...(typeof data.rewardRedemptionDate === 'string'
      ? {rewardRedemptionDate: data.rewardRedemptionDate}
      : {}),
    ...(data.fraudFlag === true ? {fraudFlag: true} : {}),
    ...(typeof data.adminNote === 'string' && data.adminNote
      ? {adminNote: data.adminNote}
      : {}),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

async function logRewardEventEdge(
  env: PagesEnv,
  event: Record<string, unknown>,
): Promise<void> {
  try {
    await fsAddDoc(env, REWARD_EVENTS_COLLECTION, {
      ...event,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Non-blocking audit log
  }
}

async function findPriorNonCancelledOrderByPhoneEdge(
  env: PagesEnv,
  phone: string,
): Promise<boolean> {
  const norm = normalizeBdPhone(phone);
  if (!norm) return false;
  const docs = await fsQueryEquals(
    env,
    ORDERS_COLLECTION,
    'phoneNumber',
    norm,
    50,
  );
  return docs.some((d) => String(d.data.status || '') !== 'Cancelled');
}

async function generateUniqueReferralCodeEdge(env: PagesEnv): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRandomReferralCode();
    const existing = await fsQueryEquals(
      env,
      CUSTOMERS_COLLECTION,
      'referralCode',
      code,
      1,
    );
    if (existing.length === 0) return code;
  }
  return `ORY${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export async function validateReferralCodePublicEdge(
  env: PagesEnv,
  rawCode: string,
): Promise<{valid: boolean; code: string; referrerFirstName?: string}> {
  const code = normalizeReferralCode(rawCode);
  if (!code || code.length < 4) return {valid: false, code};
  const docs = await fsQueryEquals(
    env,
    CUSTOMERS_COLLECTION,
    'referralCode',
    code,
    1,
  );
  if (docs.length === 0) return {valid: false, code};
  const data = docs[0].data;
  if (data.accountStatus === 'suspended') return {valid: false, code};
  const fullName = typeof data.name === 'string' ? data.name.trim() : '';
  const firstName = fullName.split(/\s+/)[0] || 'Oriyelle Member';
  return {valid: true, code, referrerFirstName: firstName};
}

export async function getCustomerProfileByIdEdge(
  env: PagesEnv,
  customerId: string,
): Promise<CustomerPublicProfile | null> {
  if (!customerId) return null;
  const snap = await fsGetDoc(env, CUSTOMERS_COLLECTION, customerId);
  if (!snap) return null;
  return mapCustomerDoc(snap.id, snap.data);
}

export async function registerCustomerAccountEdge(
  env: PagesEnv,
  input: {
    name: string;
    phone: string;
    password: string;
    referralCode?: string;
  },
): Promise<{customer: CustomerPublicProfile; referralApplied: boolean}> {
  const name = input.name.trim().slice(0, 80);
  const phone = normalizeBdPhone(input.phone);
  const password = input.password;

  if (!name || name.length < 2) {
    throw new CustomerAuthErrorEdge(
      'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।',
      'INVALID_NAME',
      400,
    );
  }
  if (!isValidBdPhone(phone)) {
    throw new CustomerAuthErrorEdge(
      'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (01XXXXXXXXX)।',
      'INVALID_PHONE',
      400,
    );
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new CustomerAuthErrorEdge(
      'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      'WEAK_PASSWORD',
      400,
    );
  }

  const customerId = `cust_${phone}`;
  const existing = await fsGetDoc(env, CUSTOMERS_COLLECTION, customerId);
  if (existing) {
    throw new CustomerAuthErrorEdge(
      'এই মোবাইল নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে লগইন করুন।',
      'PHONE_EXISTS',
      409,
    );
  }

  const hadPriorOrder = await findPriorNonCancelledOrderByPhoneEdge(env, phone);
  const passwordHash = await hashPassword(password);
  const referralCode = await generateUniqueReferralCodeEdge(env);
  const now = new Date().toISOString();

  let referrer: CustomerPublicProfile | null = null;
  const requestedRefCode = input.referralCode
    ? normalizeReferralCode(input.referralCode)
    : '';
  if (requestedRefCode) {
    const refDocs = await fsQueryEquals(
      env,
      CUSTOMERS_COLLECTION,
      'referralCode',
      requestedRefCode,
      1,
    );
    if (refDocs.length > 0) {
      const candidate = mapCustomerDoc(refDocs[0].id, refDocs[0].data);
      if (
        candidate.accountStatus === 'active' &&
        candidate.customerId !== customerId &&
        candidate.phone !== phone
      ) {
        referrer = candidate;
      }
    }
  }

  const qualifiesFirstOrder = !hadPriorOrder;
  const referralApplied = Boolean(referrer && qualifiesFirstOrder);

  const customerData: Record<string, unknown> = {
    name,
    phone,
    passwordHash,
    referralCode,
    firstOrderRewardUsed: !qualifiesFirstOrder,
    ...(referralApplied && referrer
      ? {
          referredByCustomerId: referrer.customerId,
          referredByCode: referrer.referralCode,
        }
      : {}),
    accountStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };

  await fsSetDocMerge(env, CUSTOMERS_COLLECTION, customerId, customerData);

  if (qualifiesFirstOrder) {
    const firstRewardId = `rwd_first_${customerId}`;
    await fsSetDocMerge(env, DELIVERY_REWARDS_COLLECTION, firstRewardId, {
      customerId,
      source: 'first_order',
      status: 'available',
      createdAt: now,
      updatedAt: now,
    });
    await logRewardEventEdge(env, {
      type: 'issued',
      customerId,
      rewardId: firstRewardId,
      note: 'First-order free delivery benefit issued on registration',
    });
  }

  if (referralApplied && referrer) {
    const referralId = `ref_${customerId}`;
    await fsSetDocMerge(env, REFERRALS_COLLECTION, referralId, {
      referrerCustomerId: referrer.customerId,
      referredCustomerId: customerId,
      referredDisplayName: maskFriendName(name, phone),
      referredPhoneMasked: maskPhone(phone),
      referralCode: referrer.referralCode,
      referralDate: now,
      orderCompletionStatus: 'awaiting_order',
      rewardStatus: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    customer: mapCustomerDoc(customerId, customerData),
    referralApplied,
  };
}

export async function authenticateCustomerEdge(
  env: PagesEnv,
  input: {phone: string; password: string},
): Promise<CustomerPublicProfile> {
  const phone = normalizeBdPhone(input.phone);
  if (!isValidBdPhone(phone) || !input.password) {
    throw new CustomerAuthErrorEdge(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const customerId = `cust_${phone}`;
  const snap = await fsGetDoc(env, CUSTOMERS_COLLECTION, customerId);
  if (!snap) {
    throw new CustomerAuthErrorEdge(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const storedHash =
    typeof snap.data.passwordHash === 'string' ? snap.data.passwordHash : '';
  const valid = await verifyPassword(input.password, storedHash);
  if (!valid) {
    throw new CustomerAuthErrorEdge(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const profile = mapCustomerDoc(snap.id, snap.data);
  if (profile.accountStatus === 'suspended') {
    throw new CustomerAuthErrorEdge(
      'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে। সাপোর্টে যোগাযোগ করুন।',
      'SUSPENDED',
      403,
    );
  }
  return profile;
}

export async function updateCustomerProfileNameEdge(
  env: PagesEnv,
  customerId: string,
  name: string,
): Promise<CustomerPublicProfile> {
  const clean = name.trim().slice(0, 80);
  if (clean.length < 2) {
    throw new CustomerAuthErrorEdge(
      'সঠিক নাম লিখুন (কমপক্ষে ২ অক্ষর)।',
      'INVALID_NAME',
      400,
    );
  }
  await fsUpdateDoc(env, CUSTOMERS_COLLECTION, customerId, {
    name: clean,
    updatedAt: new Date().toISOString(),
  });
  const updated = await getCustomerProfileByIdEdge(env, customerId);
  if (!updated) {
    throw new CustomerAuthErrorEdge(
      'অ্যাকাউন্ট পাওয়া যায়নি।',
      'NOT_FOUND',
      404,
    );
  }
  return updated;
}

export async function changeCustomerPasswordEdge(
  env: PagesEnv,
  customerId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new CustomerAuthErrorEdge(
      'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      'WEAK_PASSWORD',
      400,
    );
  }
  const snap = await fsGetDoc(env, CUSTOMERS_COLLECTION, customerId);
  if (!snap) {
    throw new CustomerAuthErrorEdge(
      'অ্যাকাউন্ট পাওয়া যায়নি।',
      'NOT_FOUND',
      404,
    );
  }
  const storedHash =
    typeof snap.data.passwordHash === 'string' ? snap.data.passwordHash : '';
  const ok = await verifyPassword(currentPassword, storedHash);
  if (!ok) {
    throw new CustomerAuthErrorEdge(
      'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const passwordHash = await hashPassword(newPassword);
  await fsUpdateDoc(env, CUSTOMERS_COLLECTION, customerId, {
    passwordHash,
    updatedAt: new Date().toISOString(),
  });
}

async function syncAndListCustomerRewardsEdge(
  env: PagesEnv,
  customerId: string,
) {
  const docs = await fsQueryEquals(
    env,
    DELIVERY_REWARDS_COLLECTION,
    'customerId',
    customerId,
    100,
  );
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const rewards: Array<ReturnType<typeof mapRewardDoc>> = [];

  for (const d of docs) {
    const reward = mapRewardDoc(d.id, d.data);
    if (
      reward.status === 'available' &&
      reward.expiresAt &&
      Date.parse(reward.expiresAt) <= nowMs
    ) {
      await fsUpdateDoc(env, DELIVERY_REWARDS_COLLECTION, reward.id, {
        status: 'expired',
        updatedAt: nowIso,
      });
      if (reward.referralId) {
        await fsUpdateDoc(env, REFERRALS_COLLECTION, reward.referralId, {
          rewardStatus: 'expired',
          updatedAt: nowIso,
        }).catch(() => {});
      }
      await logRewardEventEdge(env, {
        type: 'expired',
        customerId,
        rewardId: reward.id,
        referralId: reward.referralId,
        note: 'Referral reward expired after 30-day window',
      });
      rewards.push({...reward, status: 'expired', updatedAt: nowIso});
    } else {
      rewards.push(reward);
    }
  }
  rewards.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return rewards;
}

export async function getCustomerReferralSummaryEdge(
  env: PagesEnv,
  customerId: string,
) {
  const [profile, rewards, referralDocs] = await Promise.all([
    getCustomerProfileByIdEdge(env, customerId),
    syncAndListCustomerRewardsEdge(env, customerId),
    fsQueryEquals(
      env,
      REFERRALS_COLLECTION,
      'referrerCustomerId',
      customerId,
      100,
    ),
  ]);
  if (!profile) {
    throw new CustomerAuthErrorEdge(
      'অ্যাকাউন্ট পাওয়া যায়নি।',
      'NOT_FOUND',
      404,
    );
  }
  const referrals = referralDocs
    .map((d) => mapReferralDoc(d.id, d.data))
    .sort((a, b) => Date.parse(b.referralDate) - Date.parse(a.referralDate));

  const firstReward = rewards.find((r) => r.source === 'first_order');
  const firstOrderRewardStatus =
    firstReward?.status === 'available' ? 'available' : 'used';

  const referralRewards = rewards.filter((r) => r.source === 'referral_earned');
  const availableReferralCount = referralRewards.filter(
    (r) => r.status === 'available',
  ).length;
  const redeemedReferralCount = referralRewards.filter(
    (r) => r.status === 'redeemed',
  ).length;
  const pendingReferralCount = referrals.filter(
    (r) => r.rewardStatus === 'pending' && !r.fraudFlag,
  ).length;
  const totalAvailableFreeDeliveries = rewards.filter(
    (r) => r.status === 'available',
  ).length;

  return {
    referralCode: profile.referralCode,
    firstOrderRewardStatus,
    availableReferralCount,
    pendingReferralCount,
    redeemedReferralCount,
    totalAvailableFreeDeliveries,
    rewards,
    referrals,
  };
}

export async function listCustomerOrdersEdge(
  env: PagesEnv,
  customerId: string,
  phone: string,
) {
  const norm = normalizeBdPhone(phone);
  const [byIdDocs, byPhoneDocs] = await Promise.all([
    fsQueryEquals(env, ORDERS_COLLECTION, 'customerId', customerId, 100),
    fsQueryEquals(env, ORDERS_COLLECTION, 'phoneNumber', norm, 100),
  ]);
  const seen = new Map<string, Record<string, unknown>>();
  for (const d of [...byIdDocs, ...byPhoneDocs]) {
    if (seen.has(d.id)) continue;
    seen.set(d.id, {id: d.id, ...d.data});
  }
  return Array.from(seen.values()).sort(
    (a, b) =>
      Date.parse(String(b.createdAt || '')) -
      Date.parse(String(a.createdAt || '')),
  );
}

export async function previewDeliveryEligibilityEdge(
  env: PagesEnv,
  input: {
    customerId?: string;
    phoneNumber?: string;
    baseDeliveryCharge: number;
    alreadyFree?: boolean;
  },
) {
  const original = Math.max(
    0,
    Math.min(100, Math.round(input.baseDeliveryCharge || 0)),
  );
  if (input.alreadyFree) {
    return {
      eligible: false,
      requiresLogin: false,
      originalDeliveryCharge: original,
      rewardDiscount: 0,
      finalDeliveryCharge: 0,
      availableCount: input.customerId
        ? (await syncAndListCustomerRewardsEdge(env, input.customerId)).filter(
            (r) => r.status === 'available',
          ).length
        : 0,
      reason: 'already_free',
    };
  }
  if (input.customerId) {
    const rewards = await syncAndListCustomerRewardsEdge(env, input.customerId);
    const available = rewards.filter((r) => r.status === 'available');
    if (available.length === 0) {
      return {
        eligible: false,
        requiresLogin: false,
        originalDeliveryCharge: original,
        rewardDiscount: 0,
        finalDeliveryCharge: original,
        availableCount: 0,
        reason: 'no_reward',
      };
    }
    available.sort((a, b) => {
      const aExp = a.expiresAt ? Date.parse(a.expiresAt) : Number.MAX_SAFE_INTEGER;
      const bExp = b.expiresAt ? Date.parse(b.expiresAt) : Number.MAX_SAFE_INTEGER;
      if (aExp !== bExp) return aExp - bExp;
      return Date.parse(a.createdAt) - Date.parse(b.createdAt);
    });
    const chosen = available[0];
    return {
      eligible: true,
      requiresLogin: false,
      originalDeliveryCharge: original,
      rewardDiscount: original,
      finalDeliveryCharge: 0,
      rewardId: chosen.id,
      rewardSource: chosen.source,
      availableCount: available.length,
      ...(chosen.expiresAt ? {expiresAt: chosen.expiresAt} : {}),
    };
  }

  const norm = input.phoneNumber ? normalizeBdPhone(input.phoneNumber) : '';
  if (norm && isValidBdPhone(norm)) {
    const [existingCust, priorOrder] = await Promise.all([
      fsGetDoc(env, CUSTOMERS_COLLECTION, `cust_${norm}`),
      findPriorNonCancelledOrderByPhoneEdge(env, norm),
    ]);
    if (!existingCust && !priorOrder) {
      return {
        eligible: false,
        requiresLogin: true,
        originalDeliveryCharge: original,
        rewardDiscount: 0,
        finalDeliveryCharge: original,
        availableCount: 1,
        reason: 'login_for_first_order_free',
      };
    }
    if (existingCust) {
      return {
        eligible: false,
        requiresLogin: true,
        originalDeliveryCharge: original,
        rewardDiscount: 0,
        finalDeliveryCharge: original,
        availableCount: 0,
        reason: 'login_to_apply_reward',
      };
    }
  }

  return {
    eligible: false,
    requiresLogin: true,
    originalDeliveryCharge: original,
    rewardDiscount: 0,
    finalDeliveryCharge: original,
    availableCount: 0,
    reason: 'guest_prompt_login',
  };
}
