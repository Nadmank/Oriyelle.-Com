import crypto from 'node:crypto';
import type {Request, Response} from 'express';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ORDERS_COLLECTION,
  SESSION_MAX_AGE_SEC,
  appendSetCookie,
  buildCookieHeader,
  db,
  hashPassword,
  isValidBdPhone,
  normalizeBdPhone,
  parseCookies,
  signToken,
  verifyPassword,
  verifyToken,
} from './marketplaceStore.ts';

const CUSTOMERS_COLLECTION = 'customers';
const REFERRALS_COLLECTION = 'referrals';
const DELIVERY_REWARDS_COLLECTION = 'deliveryRewards';
const REWARD_EVENTS_COLLECTION = 'rewardEvents';

const CUSTOMER_COOKIE_NAME = 'oriyelle_customer_session';
export const REFERRAL_REWARD_EXPIRY_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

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

export interface DeliveryRewardRecord {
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

export interface ReferralRecord {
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

export interface RewardEventRecord {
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

export class CustomerAuthError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'CustomerAuthError';
    this.code = code;
    this.status = status;
  }
}

// =========================================================================
// Concurrency Lock (Prevents Double-Redemption / Race Conditions)
// =========================================================================

const lockQueues = new Map<string, Promise<unknown>>();

export async function withCustomerLock<T>(
  key: string,
  fn: () => Promise<T>,
): Promise<T> {
  const previous = lockQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => gate);
  lockQueues.set(key, chained);
  try {
    await previous;
    return await fn();
  } finally {
    release();
    if (lockQueues.get(key) === chained) {
      lockQueues.delete(key);
    }
  }
}

// =========================================================================
// Cookie Helpers (Same Secure Pattern as Seller/Admin Sessions)
// =========================================================================

export function setCustomerSessionCookie(
  req: Request,
  res: Response,
  customerId: string,
): void {
  const now = Date.now();
  const payload: CustomerSessionPayload = {
    role: 'customer',
    customerId,
    iat: now,
    exp: now + SESSION_MAX_AGE_SEC * 1000,
  };
  const token = signToken(payload);
  appendSetCookie(
    res,
    buildCookieHeader(CUSTOMER_COOKIE_NAME, token, req, SESSION_MAX_AGE_SEC),
  );
}

export function clearCustomerSessionCookie(req: Request, res: Response): void {
  appendSetCookie(res, buildCookieHeader(CUSTOMER_COOKIE_NAME, '', req, 0));
}

export function readCustomerSession(
  req: Request,
): CustomerSessionPayload | null {
  const cookies = parseCookies(req);
  const raw = cookies[CUSTOMER_COOKIE_NAME];
  if (!raw) return null;
  const parsed = verifyToken<CustomerSessionPayload>(raw);
  if (!parsed || parsed.role !== 'customer' || !parsed.customerId) return null;
  return parsed;
}

// =========================================================================
// Helpers & Mapping
// =========================================================================

function toIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

export function normalizeReferralCode(raw: string): string {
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

export function maskPhone(phone: string): string {
  const norm = normalizeBdPhone(phone);
  if (norm.length < 7) return '***';
  return `${norm.slice(0, 3)}****${norm.slice(-3)}`;
}

export function maskFriendName(name: string, phone: string): string {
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
    ...(typeof data.referredByCustomerId === 'string' && data.referredByCustomerId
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

function mapRewardDoc(
  id: string,
  data: Record<string, unknown>,
): DeliveryRewardRecord {
  const validStatus: DeliveryRewardStatus =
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

function mapReferralDoc(
  id: string,
  data: Record<string, unknown>,
): ReferralRecord {
  const validRewardStatus: ReferralRewardStatus =
    data.rewardStatus === 'qualified' ||
    data.rewardStatus === 'available' ||
    data.rewardStatus === 'redeemed' ||
    data.rewardStatus === 'expired' ||
    data.rewardStatus === 'cancelled'
      ? data.rewardStatus
      : 'pending';
  const validOrderStatus: ReferralRecord['orderCompletionStatus'] =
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

async function logRewardEvent(
  event: Omit<RewardEventRecord, 'id' | 'createdAt'>,
): Promise<void> {
  try {
    await addDoc(collection(db, REWARD_EVENTS_COLLECTION), {
      ...event,
      createdAt: new Date().toISOString(),
    });
  } catch {
    // Audit logging should not break primary flow
  }
}

async function findPriorNonCancelledOrderByPhone(
  phone: string,
): Promise<boolean> {
  const norm = normalizeBdPhone(phone);
  if (!norm) return false;
  const snap = await getDocs(
    query(collection(db, ORDERS_COLLECTION), where('phoneNumber', '==', norm)),
  );
  return snap.docs.some((d) => {
    const status = String((d.data() as Record<string, unknown>).status || '');
    return status !== 'Cancelled';
  });
}

async function generateUniqueReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateRandomReferralCode();
    const existing = await getDocs(
      query(
        collection(db, CUSTOMERS_COLLECTION),
        where('referralCode', '==', code),
        limit(1),
      ),
    );
    if (existing.empty) return code;
  }
  return `ORY${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

// =========================================================================
// Public Referral Code Validation (No PII Leaked)
// =========================================================================

export async function validateReferralCodePublic(rawCode: string): Promise<{
  valid: boolean;
  code: string;
  referrerFirstName?: string;
}> {
  const code = normalizeReferralCode(rawCode);
  if (!code || code.length < 4) {
    return {valid: false, code};
  }
  const snap = await getDocs(
    query(
      collection(db, CUSTOMERS_COLLECTION),
      where('referralCode', '==', code),
      limit(1),
    ),
  );
  if (snap.empty) return {valid: false, code};
  const data = snap.docs[0].data() as Record<string, unknown>;
  if (data.accountStatus === 'suspended') {
    return {valid: false, code};
  }
  const fullName = typeof data.name === 'string' ? data.name.trim() : '';
  const firstName = fullName.split(/\s+/)[0] || 'Oriyelle Member';
  return {valid: true, code, referrerFirstName: firstName};
}

// =========================================================================
// Customer Authentication & Registration
// =========================================================================

export async function getCustomerProfileById(
  customerId: string,
): Promise<CustomerPublicProfile | null> {
  if (!customerId) return null;
  const snap = await getDoc(doc(db, CUSTOMERS_COLLECTION, customerId));
  if (!snap.exists()) return null;
  return mapCustomerDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function registerCustomerAccount(input: {
  name: string;
  phone: string;
  password: string;
  referralCode?: string;
}): Promise<{customer: CustomerPublicProfile; referralApplied: boolean}> {
  const name = input.name.trim().slice(0, 80);
  const phone = normalizeBdPhone(input.phone);
  const password = input.password;

  if (!name || name.length < 2) {
    throw new CustomerAuthError(
      'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।',
      'INVALID_NAME',
      400,
    );
  }
  if (!isValidBdPhone(phone)) {
    throw new CustomerAuthError(
      'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর লিখুন (01XXXXXXXXX)।',
      'INVALID_PHONE',
      400,
    );
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw new CustomerAuthError(
      'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      'WEAK_PASSWORD',
      400,
    );
  }

  // Deterministic ID guarantees database-level phone uniqueness
  const customerId = `cust_${phone}`;

  return withCustomerLock(customerId, async () => {
    const existingSnap = await getDoc(doc(db, CUSTOMERS_COLLECTION, customerId));
    if (existingSnap.exists()) {
      throw new CustomerAuthError(
        'এই মোবাইল নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে। অনুগ্রহ করে লগইন করুন।',
        'PHONE_EXISTS',
        409,
      );
    }

    const hadPriorOrder = await findPriorNonCancelledOrderByPhone(phone);
    const passwordHash = await hashPassword(password);
    const referralCode = await generateUniqueReferralCode();
    const now = new Date().toISOString();

    // Validate optional referral code strictly on server (no self-referral, only active referrers)
    let referrer: CustomerPublicProfile | null = null;
    const requestedRefCode = input.referralCode
      ? normalizeReferralCode(input.referralCode)
      : '';
    if (requestedRefCode) {
      const refSnap = await getDocs(
        query(
          collection(db, CUSTOMERS_COLLECTION),
          where('referralCode', '==', requestedRefCode),
          limit(1),
        ),
      );
      if (!refSnap.empty) {
        const candidate = mapCustomerDoc(
          refSnap.docs[0].id,
          refSnap.docs[0].data() as Record<string, unknown>,
        );
        if (
          candidate.accountStatus === 'active' &&
          candidate.customerId !== customerId &&
          candidate.phone !== phone
        ) {
          referrer = candidate;
        }
      }
    }

    // Only genuinely new phones (no prior non-cancelled orders) qualify for First Order Free Delivery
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

    await setDoc(doc(db, CUSTOMERS_COLLECTION, customerId), customerData);

    // Mint first-order free delivery reward for genuinely new customer (no expiry, no minimum)
    if (qualifiesFirstOrder) {
      const firstRewardId = `rwd_first_${customerId}`;
      await setDoc(doc(db, DELIVERY_REWARDS_COLLECTION, firstRewardId), {
        customerId,
        source: 'first_order',
        status: 'available',
        createdAt: now,
        updatedAt: now,
      });
      await logRewardEvent({
        type: 'issued',
        customerId,
        rewardId: firstRewardId,
        note: 'First-order free delivery benefit issued on registration',
      });
    }

    // Record immutable referral attribution (doc ID = ref_<referredCustomerId> blocks duplicates)
    if (referralApplied && referrer) {
      const referralId = `ref_${customerId}`;
      await setDoc(doc(db, REFERRALS_COLLECTION, referralId), {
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
  });
}

export async function authenticateCustomer(input: {
  phone: string;
  password: string;
}): Promise<CustomerPublicProfile> {
  const phone = normalizeBdPhone(input.phone);
  if (!isValidBdPhone(phone) || !input.password) {
    throw new CustomerAuthError(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const customerId = `cust_${phone}`;
  const snap = await getDoc(doc(db, CUSTOMERS_COLLECTION, customerId));
  if (!snap.exists()) {
    throw new CustomerAuthError(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const data = snap.data() as Record<string, unknown>;
  const storedHash =
    typeof data.passwordHash === 'string' ? data.passwordHash : '';
  const valid = await verifyPassword(input.password, storedHash);
  if (!valid) {
    throw new CustomerAuthError(
      'মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const profile = mapCustomerDoc(snap.id, data);
  if (profile.accountStatus === 'suspended') {
    throw new CustomerAuthError(
      'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে। সাপোর্টে যোগাযোগ করুন।',
      'SUSPENDED',
      403,
    );
  }
  return profile;
}

export async function updateCustomerProfileName(
  customerId: string,
  name: string,
): Promise<CustomerPublicProfile> {
  const clean = name.trim().slice(0, 80);
  if (clean.length < 2) {
    throw new CustomerAuthError(
      'সঠিক নাম লিখুন (কমপক্ষে ২ অক্ষর)।',
      'INVALID_NAME',
      400,
    );
  }
  const now = new Date().toISOString();
  await updateDoc(doc(db, CUSTOMERS_COLLECTION, customerId), {
    name: clean,
    updatedAt: now,
  });
  const updated = await getCustomerProfileById(customerId);
  if (!updated) {
    throw new CustomerAuthError('অ্যাকাউন্ট পাওয়া যায়নি।', 'NOT_FOUND', 404);
  }
  return updated;
}

export async function changeCustomerPassword(
  customerId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new CustomerAuthError(
      'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      'WEAK_PASSWORD',
      400,
    );
  }
  const ref = doc(db, CUSTOMERS_COLLECTION, customerId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    throw new CustomerAuthError('অ্যাকাউন্ট পাওয়া যায়নি।', 'NOT_FOUND', 404);
  }
  const data = snap.data() as Record<string, unknown>;
  const ok = await verifyPassword(
    currentPassword,
    typeof data.passwordHash === 'string' ? data.passwordHash : '',
  );
  if (!ok) {
    throw new CustomerAuthError(
      'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
      'INVALID_CREDENTIALS',
      401,
    );
  }
  const passwordHash = await hashPassword(newPassword);
  await updateDoc(ref, {
    passwordHash,
    updatedAt: new Date().toISOString(),
  });
}

// =========================================================================
// Multi-Reward Wallet, Expiry Enforcement & Referral Summary
// =========================================================================

async function syncAndListCustomerRewards(
  customerId: string,
): Promise<DeliveryRewardRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, DELIVERY_REWARDS_COLLECTION),
      where('customerId', '==', customerId),
    ),
  );
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const rewards: DeliveryRewardRecord[] = [];

  for (const d of snap.docs) {
    const reward = mapRewardDoc(d.id, d.data() as Record<string, unknown>);
    if (
      reward.status === 'available' &&
      reward.expiresAt &&
      Date.parse(reward.expiresAt) <= nowMs
    ) {
      // Auto-expire past 30-day window
      await updateDoc(doc(db, DELIVERY_REWARDS_COLLECTION, reward.id), {
        status: 'expired',
        updatedAt: nowIso,
      });
      if (reward.referralId) {
        try {
          await updateDoc(doc(db, REFERRALS_COLLECTION, reward.referralId), {
            rewardStatus: 'expired',
            updatedAt: nowIso,
          });
        } catch {
          // Ignore if referral record archived
        }
      }
      await logRewardEvent({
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

export interface CustomerReferralSummary {
  referralCode: string;
  firstOrderRewardStatus: 'available' | 'redeemed' | 'used';
  availableReferralCount: number;
  pendingReferralCount: number;
  redeemedReferralCount: number;
  totalAvailableFreeDeliveries: number;
  rewards: DeliveryRewardRecord[];
  referrals: ReferralRecord[];
}

export async function getCustomerReferralSummary(
  customerId: string,
): Promise<CustomerReferralSummary> {
  const [profile, rewards, referralsSnap] = await Promise.all([
    getCustomerProfileById(customerId),
    syncAndListCustomerRewards(customerId),
    getDocs(
      query(
        collection(db, REFERRALS_COLLECTION),
        where('referrerCustomerId', '==', customerId),
      ),
    ),
  ]);
  if (!profile) {
    throw new CustomerAuthError('অ্যাকাউন্ট পাওয়া যায়নি।', 'NOT_FOUND', 404);
  }

  const referrals = referralsSnap.docs
    .map((d) => mapReferralDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.referralDate) - Date.parse(a.referralDate));

  const firstReward = rewards.find((r) => r.source === 'first_order');
  const firstOrderRewardStatus: CustomerReferralSummary['firstOrderRewardStatus'] =
    firstReward?.status === 'available'
      ? 'available'
      : profile.firstOrderRewardUsed || firstReward?.status === 'redeemed'
        ? 'used'
        : 'used';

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

export async function listCustomerOrders(
  customerId: string,
  phone: string,
): Promise<Array<Record<string, unknown>>> {
  const norm = normalizeBdPhone(phone);
  const [byIdSnap, byPhoneSnap] = await Promise.all([
    getDocs(
      query(
        collection(db, ORDERS_COLLECTION),
        where('customerId', '==', customerId),
      ),
    ),
    getDocs(
      query(collection(db, ORDERS_COLLECTION), where('phoneNumber', '==', norm)),
    ),
  ]);

  const seen = new Map<string, Record<string, unknown>>();
  for (const d of [...byIdSnap.docs, ...byPhoneSnap.docs]) {
    if (seen.has(d.id)) continue;
    seen.set(d.id, {id: d.id, ...(d.data() as Record<string, unknown>)});
  }

  return Array.from(seen.values()).sort(
    (a, b) =>
      Date.parse(String(b.createdAt || '')) -
      Date.parse(String(a.createdAt || '')),
  );
}

// =========================================================================
// Checkout Eligibility Selection (FIFO: Earliest-Expiring Reward First)
// =========================================================================

export async function pickBestAvailableReward(
  customerId: string,
): Promise<DeliveryRewardRecord | null> {
  const rewards = await syncAndListCustomerRewards(customerId);
  const available = rewards.filter((r) => r.status === 'available');
  if (available.length === 0) return null;

  // Prefer expiring referral rewards first (FIFO by expiresAt), then timeless first_order
  available.sort((a, b) => {
    const aExp = a.expiresAt ? Date.parse(a.expiresAt) : Number.MAX_SAFE_INTEGER;
    const bExp = b.expiresAt ? Date.parse(b.expiresAt) : Number.MAX_SAFE_INTEGER;
    if (aExp !== bExp) return aExp - bExp;
    return Date.parse(a.createdAt) - Date.parse(b.createdAt);
  });
  return available[0];
}

export async function previewDeliveryEligibility(input: {
  customerId?: string;
  phoneNumber?: string;
  baseDeliveryCharge: number;
  alreadyFree?: boolean;
}): Promise<{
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
}> {
  const original = Math.max(0, Math.min(100, Math.round(input.baseDeliveryCharge || 0)));

  if (input.alreadyFree) {
    return {
      eligible: false,
      requiresLogin: false,
      originalDeliveryCharge: original,
      rewardDiscount: 0,
      finalDeliveryCharge: 0,
      availableCount: input.customerId
        ? (await syncAndListCustomerRewards(input.customerId)).filter(
            (r) => r.status === 'available',
          ).length
        : 0,
      reason: 'already_free',
    };
  }

  if (input.customerId) {
    const rewards = await syncAndListCustomerRewards(input.customerId);
    const available = rewards.filter((r) => r.status === 'available');
    const chosen = await pickBestAvailableReward(input.customerId);
    if (!chosen) {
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

  // Guest check by phone number (informational only — asks user to log in/register to claim)
  const norm = input.phoneNumber ? normalizeBdPhone(input.phoneNumber) : '';
  if (norm && isValidBdPhone(norm)) {
    const existingCust = await getDoc(
      doc(db, CUSTOMERS_COLLECTION, `cust_${norm}`),
    );
    const priorOrder = await findPriorNonCancelledOrderByPhone(norm);
    if (!existingCust.exists() && !priorOrder) {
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
    if (existingCust.exists()) {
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

// =========================================================================
// Order Lifecycle Automation Hooks
// =========================================================================

export async function finalizeRewardOnOrderCreated(input: {
  customerId: string;
  orderId: string;
  appliedReward?: DeliveryRewardRecord | null;
  waivedAmount: number;
}): Promise<void> {
  const now = new Date().toISOString();

  if (input.appliedReward) {
    await updateDoc(doc(db, DELIVERY_REWARDS_COLLECTION, input.appliedReward.id), {
      status: 'redeemed',
      redeemedOrderId: input.orderId,
      waivedAmount: input.waivedAmount,
      redeemedAt: now,
      updatedAt: now,
    });
    if (input.appliedReward.source === 'first_order') {
      await updateDoc(doc(db, CUSTOMERS_COLLECTION, input.customerId), {
        firstOrderRewardUsed: true,
        updatedAt: now,
      });
    }
    if (input.appliedReward.referralId) {
      try {
        await updateDoc(
          doc(db, REFERRALS_COLLECTION, input.appliedReward.referralId),
          {
            rewardStatus: 'redeemed',
            rewardRedemptionDate: now,
            updatedAt: now,
          },
        );
      } catch {
        // Ignore if referral record archived
      }
    }
    await logRewardEvent({
      type: 'redeemed',
      customerId: input.customerId,
      rewardId: input.appliedReward.id,
      referralId: input.appliedReward.referralId,
      orderId: input.orderId,
      note: `Waived ৳${input.waivedAmount} delivery charge on order`,
    });
  }

  // Link referred customer's FIRST order to their pending referral record
  const referralId = `ref_${input.customerId}`;
  const refSnap = await getDoc(doc(db, REFERRALS_COLLECTION, referralId));
  if (refSnap.exists()) {
    const refData = mapReferralDoc(
      refSnap.id,
      refSnap.data() as Record<string, unknown>,
    );
    if (
      !refData.fraudFlag &&
      refData.rewardStatus === 'pending' &&
      !refData.firstOrderId
    ) {
      await updateDoc(doc(db, REFERRALS_COLLECTION, referralId), {
        firstOrderId: input.orderId,
        orderCompletionStatus: 'pending_delivery',
        updatedAt: now,
      });
    }
  }
}

export async function handleOrderDeliveredForReferral(input: {
  orderId: string;
  customerPhone: string;
}): Promise<boolean> {
  if (!input.orderId) return false;
  const orderSnap = await getDoc(doc(db, ORDERS_COLLECTION, input.orderId));
  const orderData = orderSnap.exists()
    ? (orderSnap.data() as Record<string, unknown>)
    : {};
  const customerId =
    typeof orderData.customerId === 'string' && orderData.customerId
      ? orderData.customerId
      : isValidBdPhone(input.customerPhone)
        ? `cust_${normalizeBdPhone(input.customerPhone)}`
        : '';

  if (!customerId) return false;

  const referralId = `ref_${customerId}`;
  return withCustomerLock(`referral_mint_${referralId}`, async () => {
    const refSnap = await getDoc(doc(db, REFERRALS_COLLECTION, referralId));
    if (!refSnap.exists()) return false;
    const referral = mapReferralDoc(
      refSnap.id,
      refSnap.data() as Record<string, unknown>,
    );

    // Strictly guard: no fraud, must still be pending, never self-referral
    if (
      referral.fraudFlag ||
      referral.rewardStatus !== 'pending' ||
      referral.referrerCustomerId === referral.referredCustomerId
    ) {
      return false;
    }

    // Only qualify the referred customer's designated first order (if linked)
    if (referral.firstOrderId && referral.firstOrderId !== input.orderId) {
      return false;
    }

    // Deterministic reward ID guarantees zero duplicate rewards per referral!
    const rewardId = `rwd_ref_${referral.id}`;
    const existingReward = await getDoc(
      doc(db, DELIVERY_REWARDS_COLLECTION, rewardId),
    );
    if (existingReward.exists()) {
      return false;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = new Date(
      nowMs + REFERRAL_REWARD_EXPIRY_DAYS * MS_PER_DAY,
    ).toISOString();

    await setDoc(doc(db, DELIVERY_REWARDS_COLLECTION, rewardId), {
      customerId: referral.referrerCustomerId,
      source: 'referral_earned',
      referralId: referral.id,
      status: 'available',
      createdAt: nowIso,
      expiresAt,
      updatedAt: nowIso,
    });

    await updateDoc(doc(db, REFERRALS_COLLECTION, referral.id), {
      firstOrderId: referral.firstOrderId || input.orderId,
      orderCompletionStatus: 'delivered',
      rewardStatus: 'available',
      rewardId,
      rewardCreatedAt: nowIso,
      updatedAt: nowIso,
    });

    await logRewardEvent({
      type: 'issued',
      customerId: referral.referrerCustomerId,
      rewardId,
      referralId: referral.id,
      orderId: input.orderId,
      note: 'Earned 30-day free delivery reward after referred friend order delivered',
    });

    return true;
  });
}

export async function handleOrderCancelledForReferral(input: {
  orderId: string;
}): Promise<void> {
  if (!input.orderId) return;
  const orderSnap = await getDoc(doc(db, ORDERS_COLLECTION, input.orderId));
  if (!orderSnap.exists()) return;
  const orderData = orderSnap.data() as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const appliedRewardId =
    typeof orderData.appliedRewardId === 'string'
      ? orderData.appliedRewardId
      : '';
  const customerId =
    typeof orderData.customerId === 'string' ? orderData.customerId : '';

  // Restore legitimately unused reward if not yet expired
  if (appliedRewardId) {
    const rwdRef = doc(db, DELIVERY_REWARDS_COLLECTION, appliedRewardId);
    const rwdSnap = await getDoc(rwdRef);
    if (rwdSnap.exists()) {
      const rwd = mapRewardDoc(
        rwdSnap.id,
        rwdSnap.data() as Record<string, unknown>,
      );
      if (rwd.status === 'redeemed' && rwd.redeemedOrderId === input.orderId) {
        const isExpired = Boolean(
          rwd.expiresAt && Date.parse(rwd.expiresAt) <= nowMs,
        );
        const nextStatus: DeliveryRewardStatus = isExpired
          ? 'expired'
          : 'available';
        await updateDoc(rwdRef, {
          status: nextStatus,
          redeemedOrderId: '',
          redeemedAt: '',
          updatedAt: nowIso,
        });
        if (rwd.source === 'first_order' && !isExpired && rwd.customerId) {
          await updateDoc(doc(db, CUSTOMERS_COLLECTION, rwd.customerId), {
            firstOrderRewardUsed: false,
            updatedAt: nowIso,
          });
        }
        if (rwd.referralId) {
          try {
            await updateDoc(doc(db, REFERRALS_COLLECTION, rwd.referralId), {
              rewardStatus: nextStatus,
              rewardRedemptionDate: '',
              updatedAt: nowIso,
            });
          } catch {
            // Ignore
          }
        }
        await logRewardEvent({
          type: isExpired ? 'expired' : 'restored',
          customerId: rwd.customerId,
          rewardId: rwd.id,
          referralId: rwd.referralId,
          orderId: input.orderId,
          note: isExpired
            ? 'Cancelled order reward had expired'
            : 'Restored free delivery reward after order cancellation',
        });
      }
    }
  }

  // Cancel/reset pending referral attribution if this was the referred customer's first order
  if (customerId) {
    const referralId = `ref_${customerId}`;
    const refSnap = await getDoc(doc(db, REFERRALS_COLLECTION, referralId));
    if (refSnap.exists()) {
      const refData = mapReferralDoc(
        refSnap.id,
        refSnap.data() as Record<string, unknown>,
      );
      if (
        refData.firstOrderId === input.orderId &&
        refData.rewardStatus === 'pending'
      ) {
        await updateDoc(doc(db, REFERRALS_COLLECTION, referralId), {
          orderCompletionStatus: 'cancelled',
          rewardStatus: 'cancelled',
          updatedAt: nowIso,
        });
        await logRewardEvent({
          type: 'cancelled',
          customerId: refData.referrerCustomerId,
          referralId,
          orderId: input.orderId,
          note: 'Pending referral cancelled because referred order was cancelled',
        });
      }
    }
  }
}

// =========================================================================
// Admin Referral Management
// =========================================================================

export interface AdminReferralsOverview {
  kpis: {
    totalReferrals: number;
    successfulReferrals: number;
    pendingReferrals: number;
    issuedRewards: number;
    redeemedRewards: number;
    cancelledReferrals: number;
  };
  referrals: ReferralRecord[];
  recentEvents: RewardEventRecord[];
}

export async function getAdminReferralsOverview(): Promise<AdminReferralsOverview> {
  const [referralsSnap, rewardsSnap, eventsSnap] = await Promise.all([
    getDocs(query(collection(db, REFERRALS_COLLECTION), limit(300))),
    getDocs(query(collection(db, DELIVERY_REWARDS_COLLECTION), limit(500))),
    getDocs(query(collection(db, REWARD_EVENTS_COLLECTION), limit(150))),
  ]);

  const referrals = referralsSnap.docs
    .map((d) => mapReferralDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.referralDate) - Date.parse(a.referralDate));

  const rewards = rewardsSnap.docs.map((d) =>
    mapRewardDoc(d.id, d.data() as Record<string, unknown>),
  );

  const recentEvents: RewardEventRecord[] = eventsSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        type: (
          data.type === 'reserved' ||
          data.type === 'redeemed' ||
          data.type === 'restored' ||
          data.type === 'expired' ||
          data.type === 'cancelled' ||
          data.type === 'admin_resolved' ||
          data.type === 'admin_disabled'
            ? data.type
            : 'issued'
        ) as RewardEventRecord['type'],
        customerId: typeof data.customerId === 'string' ? data.customerId : '',
        ...(typeof data.rewardId === 'string' ? {rewardId: data.rewardId} : {}),
        ...(typeof data.referralId === 'string'
          ? {referralId: data.referralId}
          : {}),
        ...(typeof data.orderId === 'string' ? {orderId: data.orderId} : {}),
        note: typeof data.note === 'string' ? data.note : '',
        createdAt: toIso(data.createdAt),
      };
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 60);

  const referralRewards = rewards.filter((r) => r.source === 'referral_earned');

  return {
    kpis: {
      totalReferrals: referrals.length,
      successfulReferrals: referrals.filter(
        (r) =>
          r.rewardStatus === 'available' ||
          r.rewardStatus === 'redeemed' ||
          r.rewardStatus === 'qualified',
      ).length,
      pendingReferrals: referrals.filter((r) => r.rewardStatus === 'pending')
        .length,
      issuedRewards: referralRewards.length,
      redeemedRewards: rewards.filter((r) => r.status === 'redeemed').length,
      cancelledReferrals: referrals.filter(
        (r) => r.rewardStatus === 'cancelled' || r.fraudFlag,
      ).length,
    },
    referrals,
    recentEvents,
  };
}

export async function adminResolveReferral(
  referralId: string,
  note = '',
): Promise<ReferralRecord> {
  return withCustomerLock(`referral_mint_${referralId}`, async () => {
    const refDoc = doc(db, REFERRALS_COLLECTION, referralId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      throw new CustomerAuthError('রেফারেল রেকর্ড পাওয়া যায়নি।', 'NOT_FOUND', 404);
    }
    const referral = mapReferralDoc(
      snap.id,
      snap.data() as Record<string, unknown>,
    );
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const rewardId = `rwd_ref_${referral.id}`;
    const rewardRef = doc(db, DELIVERY_REWARDS_COLLECTION, rewardId);
    const existingReward = await getDoc(rewardRef);

    if (!existingReward.exists()) {
      const expiresAt = new Date(
        nowMs + REFERRAL_REWARD_EXPIRY_DAYS * MS_PER_DAY,
      ).toISOString();
      await setDoc(rewardRef, {
        customerId: referral.referrerCustomerId,
        source: 'referral_earned',
        referralId: referral.id,
        status: 'available',
        createdAt: nowIso,
        expiresAt,
        updatedAt: nowIso,
      });
    }

    const updatedData = {
      orderCompletionStatus: 'delivered' as const,
      rewardStatus: 'available' as const,
      rewardId,
      rewardCreatedAt: referral.rewardCreatedAt || nowIso,
      fraudFlag: false,
      adminNote: note.trim().slice(0, 300) || 'Approved by admin',
      updatedAt: nowIso,
    };
    await updateDoc(refDoc, updatedData);

    await logRewardEvent({
      type: 'admin_resolved',
      customerId: referral.referrerCustomerId,
      rewardId,
      referralId: referral.id,
      orderId: referral.firstOrderId,
      note: updatedData.adminNote,
    });

    return {...referral, ...updatedData};
  });
}

export async function adminDisableReferral(
  referralId: string,
  note = '',
): Promise<ReferralRecord> {
  const refDoc = doc(db, REFERRALS_COLLECTION, referralId);
  const snap = await getDoc(refDoc);
  if (!snap.exists()) {
    throw new CustomerAuthError('রেফারেল রেকর্ড পাওয়া যায়নি।', 'NOT_FOUND', 404);
  }
  const referral = mapReferralDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  const nowIso = new Date().toISOString();

  if (referral.rewardId) {
    const rwdRef = doc(db, DELIVERY_REWARDS_COLLECTION, referral.rewardId);
    const rwdSnap = await getDoc(rwdRef);
    if (rwdSnap.exists()) {
      const rwd = mapRewardDoc(
        rwdSnap.id,
        rwdSnap.data() as Record<string, unknown>,
      );
      if (rwd.status === 'available' || rwd.status === 'reserved') {
        await updateDoc(rwdRef, {
          status: 'cancelled',
          updatedAt: nowIso,
        });
      }
    }
  }

  const updatedData = {
    rewardStatus: 'cancelled' as const,
    orderCompletionStatus: 'cancelled' as const,
    fraudFlag: true,
    adminNote: note.trim().slice(0, 300) || 'Disabled by admin review',
    updatedAt: nowIso,
  };
  await updateDoc(refDoc, updatedData);

  await logRewardEvent({
    type: 'admin_disabled',
    customerId: referral.referrerCustomerId,
    rewardId: referral.rewardId,
    referralId: referral.id,
    orderId: referral.firstOrderId,
    note: updatedData.adminNote,
  });

  return {...referral, ...updatedData};
}
