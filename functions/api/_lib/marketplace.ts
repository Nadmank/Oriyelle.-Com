import crypto from 'node:crypto';
import {
  fsAddDoc,
  fsGetDoc,
  fsListCollection,
  fsQueryEquals,
  fsSetDocMerge,
  fsUpdateDoc,
  type FirestoreEnv,
} from './firestoreRest';

export interface PagesEnv extends FirestoreEnv {
  SESSION_SECRET?: string;
  ADMIN_PIN?: string;
  GEMINI_API_KEY?: string;
}

const SELLERS_COLLECTION = 'sellers';
export const CLOTHING_COLLECTION = 'clothing';
export const ORDERS_COLLECTION = 'orders';
const ORDER_ITEMS_COLLECTION = 'orderItems';
const TRANSACTIONS_COLLECTION = 'transactions';
const SETTINGS_COLLECTION = 'platformSettings';
const MARKETPLACE_SETTINGS_DOC = 'marketplace';

const SELLER_COOKIE_NAME = 'oriyelle_seller_session';
const ADMIN_COOKIE_NAME = 'oriyelle_admin_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export const DEFAULT_COMMISSION_RATE = 0.1;
export const MIN_COMMISSION_RATE = 0.1;
export const MAX_COMMISSION_RATE = 0.15;

export const BASE_CATEGORIES = [
  'শীতের পোশাক',
  'মেয়েদের শীতের গেঞ্জি',
  'ছেলেদের পোশাক',
  'মেয়েদের ওড়না',
  'থান/গজ কাপড়',
  'মেয়েদের পোশাক',
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'বাচ্চাদের পোশাক',
  'Combo Pack',
];

export type FulfillmentStatus =
  | 'Pending'
  | 'Packed'
  | 'Handed to Rider'
  | 'Delivered'
  | 'Cancelled';

export type SellerAccountStatus = 'active' | 'suspended';

export interface StatusHistoryEntry {
  status: FulfillmentStatus;
  at: string;
  by: 'seller' | 'admin' | 'system';
}

export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface LocationSelection {
  districtId: string;
  thanaId: string;
  unionId: string;
}

export interface SellerPublicProfile {
  sellerId: string;
  shopName: string;
  ownerName: string;
  phone: string;
  pickupLocationLabel: string;
  pickupCoords?: GeoCoords;
  pickupLocationSelection?: LocationSelection;
  accountStatus: SellerAccountStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface SellerSessionPayload {
  role: 'seller';
  sellerId: string;
  iat: number;
  exp: number;
}

export interface AdminSessionPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export interface MarketplaceSettings {
  commissionRate: number;
  customCategories: string[];
  updatedAt: string;
}

export interface SellerProductRecord {
  id: string;
  sellerId: string;
  shopName: string;
  sellerName: string;
  name: string;
  nameBn?: string;
  nameEn?: string;
  category: string;
  price: number;
  originalPrice?: number;
  description: string;
  descriptionBn?: string;
  descriptionEn?: string;
  specNote?: string;
  specNoteBn?: string;
  specNoteEn?: string;
  sizes: string[];
  colors: string[];
  imageUrl: string;
  images: string[];
  videoUrl?: string;
  videoDurationSec?: number;
  availability: 'Available' | 'Out of Stock';
  stockStatus: 'Available' | 'Sold Out';
  publicationStatus: 'active' | 'archived';
  sellerSponsoredFreeDelivery: boolean;
  limitedStock: boolean;
  customSizeNote?: string;
  collectionTag?: 'new' | 'best' | 'limited';
  createdAt: string;
  updatedAt?: string;
}

export interface OrderItemRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  orderGroupId?: string;
  productId: string;
  productName: string;
  productImageUrl: string;
  sellerId: string;
  shopName: string;
  quantity: number;
  unitPrice: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
  grossAmount: number;
  commissionRateSnapshot: number;
  commissionAmount: number;
  netPayable: number;
  sellerSponsoredFreeDelivery: boolean;
  customerDeliveryCharge: number;
  sellerDeliverySubsidy: number;
  platformDeliverySubsidy: number;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryArea: string;
  notes?: string;
  fulfillmentStatus: FulfillmentStatus;
  paymentStatus: 'cod_pending' | 'cod_confirmed';
  settlementStatus: 'pending' | 'paid' | 'adjusted';
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  type:
    | 'sale'
    | 'commission'
    | 'delivery_subsidy'
    | 'settlement_paid'
    | 'cancellation_adjustment';
  sellerId: string;
  orderId: string;
  orderItemId?: string;
  orderNumber: string;
  amount: number;
  direction: 'credit' | 'debit';
  commissionRateSnapshot?: number;
  settlementStatus: 'pending' | 'paid' | 'adjusted';
  note: string;
  createdAt: string;
}

export interface UpsertSellerProductInput {
  name: string;
  price: number;
  originalPrice?: number;
  category: string;
  description?: string;
  images: string[];
  sizes?: string[];
  colors?: string[];
  specNote?: string;
  inStock: boolean;
  limitedStock?: boolean;
  videoUrl?: string;
  videoDurationSec?: number;
  customSizeNote?: string;
  sellerSponsoredFreeDelivery: boolean;
  nameBn?: string;
  nameEn?: string;
  descriptionBn?: string;
  descriptionEn?: string;
  specNoteBn?: string;
  specNoteEn?: string;
}

export interface CreateMarketplaceOrderInput {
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
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  notes?: string;
}

const VALID_SELLER_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  Pending: ['Packed'],
  Packed: ['Handed to Rider'],
  'Handed to Rider': ['Delivered'],
  Delivered: [],
  Cancelled: [],
};

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toEnglishDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] ?? d);
}

export function normalizeBdPhone(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[^0-9]/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return `0${digits.slice(3)}`;
  }
  return digits;
}

export function isValidBdPhone(raw: string): boolean {
  return /^01[0-9]{9}$/.test(normalizeBdPhone(raw));
}

export class SellerAuthError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'SellerAuthError';
    this.code = code;
    this.status = status;
  }
}

export class ConfigError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.name = 'ConfigError';
    this.status = status;
  }
}

function toIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

export function roundMoney(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

export function toPaisa(taka: number): number {
  return Math.round((Number.isFinite(taka) ? taka : 0) * 100);
}

export function roundTakaFromPaisa(paisa: number): number {
  return Math.round((Number.isFinite(paisa) ? paisa : 0) / 100);
}

export function rateToBps(rate: number): number {
  const safe = Number.isFinite(rate) ? rate : DEFAULT_COMMISSION_RATE;
  return Math.round(
    Math.min(MAX_COMMISSION_RATE, Math.max(MIN_COMMISSION_RATE, safe)) * 10000,
  );
}

export function computeOrderMoneyFromPaisa(
  unitPriceTaka: number,
  quantity: number,
  rate: number,
): {grossAmount: number; commissionAmount: number; netPayable: number} {
  const qty = Math.max(1, Math.round(Number.isFinite(quantity) ? quantity : 1));
  const unitPaisa = Math.max(0, toPaisa(unitPriceTaka));
  const grossPaisa = unitPaisa * qty;
  const bps = rateToBps(rate);
  const commissionPaisa = Math.round((grossPaisa * bps) / 10000);
  const netPaisa = Math.max(0, grossPaisa - commissionPaisa);
  return {
    grossAmount: roundTakaFromPaisa(grossPaisa),
    commissionAmount: roundTakaFromPaisa(commissionPaisa),
    netPayable: roundTakaFromPaisa(netPaisa),
  };
}

export function isValidSellerSecret(secret: string): boolean {
  const trimmed = secret.trim();
  if (/^\d{4}$/.test(trimmed)) return true;
  return trimmed.length >= 6;
}

export function isAllowedProductImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'res.cloudinary.com' ||
      parsed.hostname.endsWith('.cloudinary.com')
    );
  } catch {
    return false;
  }
}

export function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// =========================================================================
// Password Hashing (node:crypto scrypt via Cloudflare nodejs_compat)
// =========================================================================

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, expected.length, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// =========================================================================
// Signed HTTP-Only Cookies, CSRF & Rate Limiting
// =========================================================================

export function requireSessionSecret(env: PagesEnv): string {
  const secret = (env.SESSION_SECRET || '').trim();
  if (!secret) {
    throw new ConfigError(
      'Cloudflare Pages-এ SESSION_SECRET সেট করা হয়নি। Settings → Variables and Secrets-এ SESSION_SECRET যোগ করুন।',
      503,
    );
  }
  return secret;
}

export function signToken(payload: object, secret: string): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken<T extends {exp: number}>(
  token: string,
  secret: string,
): T | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8'),
    ) as T;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') || '';
  const map: Record<string, string> = {};
  if (!header) return map;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

export function buildCookieHeader(
  name: string,
  value: string,
  maxAgeSec: number,
  request: Request,
): string {
  const isHttps = request.url.startsWith('https://');
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function createSellerSessionCookie(
  request: Request,
  env: PagesEnv,
  sellerId: string,
): string {
  const secret = requireSessionSecret(env);
  const now = Date.now();
  const payload: SellerSessionPayload = {
    role: 'seller',
    sellerId,
    iat: now,
    exp: now + SESSION_MAX_AGE_SEC * 1000,
  };
  return buildCookieHeader(
    SELLER_COOKIE_NAME,
    signToken(payload, secret),
    SESSION_MAX_AGE_SEC,
    request,
  );
}

export function clearSellerSessionCookieHeader(request: Request): string {
  return buildCookieHeader(SELLER_COOKIE_NAME, '', 0, request);
}

export function readSellerSession(
  request: Request,
  env: PagesEnv,
): SellerSessionPayload | null {
  const secret = (env.SESSION_SECRET || '').trim();
  if (!secret) return null;
  const token = parseCookies(request)[SELLER_COOKIE_NAME];
  if (!token) return null;
  const parsed = verifyToken<SellerSessionPayload>(token, secret);
  if (!parsed || parsed.role !== 'seller' || !parsed.sellerId) return null;
  return parsed;
}

export function createAdminSessionCookie(
  request: Request,
  env: PagesEnv,
): string {
  const secret = requireSessionSecret(env);
  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: 'admin',
    iat: now,
    exp: now + 1000 * 60 * 60 * 12,
  };
  return buildCookieHeader(
    ADMIN_COOKIE_NAME,
    signToken(payload, secret),
    60 * 60 * 12,
    request,
  );
}

export function clearAdminSessionCookieHeader(request: Request): string {
  return buildCookieHeader(ADMIN_COOKIE_NAME, '', 0, request);
}

export function readAdminSession(
  request: Request,
  env: PagesEnv,
): AdminSessionPayload | null {
  const secret = (env.SESSION_SECRET || '').trim();
  if (!secret) return null;
  const token = parseCookies(request)[ADMIN_COOKIE_NAME];
  if (!token) return null;
  const parsed = verifyToken<AdminSessionPayload>(token, secret);
  if (!parsed || parsed.role !== 'admin') return null;
  return parsed;
}

export function verifyCsrfRequest(request: Request): boolean {
  const custom = request.headers.get('x-requested-with');
  if (custom === 'OriyellePortal') return true;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = (
      request.headers.get('x-forwarded-host') ||
      request.headers.get('host') ||
      new URL(request.url).host
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

const rateBuckets = new Map<string, {count: number; resetAt: number}>();

export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt < now) {
    rateBuckets.set(key, {count: 1, resetAt: now + windowMs});
    return true;
  }
  if (current.count >= maxAttempts) {
    return false;
  }
  current.count += 1;
  return true;
}

// =========================================================================
// Marketplace Settings
// =========================================================================

export async function getMarketplaceSettings(
  env: PagesEnv,
): Promise<MarketplaceSettings> {
  try {
    const docSnap = await fsGetDoc(
      env,
      SETTINGS_COLLECTION,
      MARKETPLACE_SETTINGS_DOC,
    );
    if (!docSnap) {
      return {
        commissionRate: DEFAULT_COMMISSION_RATE,
        customCategories: [],
        updatedAt: new Date().toISOString(),
      };
    }
    const data = docSnap.data;
    const rawRate = Number(data.commissionRate);
    const commissionRate = Number.isFinite(rawRate)
      ? Math.min(MAX_COMMISSION_RATE, Math.max(MIN_COMMISSION_RATE, rawRate))
      : DEFAULT_COMMISSION_RATE;
    const customCategories = Array.isArray(data.customCategories)
      ? Array.from(
          new Set(
            data.customCategories
              .filter((c): c is string => typeof c === 'string')
              .map((c) => c.trim())
              .filter(Boolean),
          ),
        )
      : [];
    return {
      commissionRate: Math.round(commissionRate * 1000) / 1000,
      customCategories,
      updatedAt: toIso(data.updatedAt),
    };
  } catch {
    return {
      commissionRate: DEFAULT_COMMISSION_RATE,
      customCategories: [],
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function updateMarketplaceSettings(
  env: PagesEnv,
  input: {
    commissionRate?: number;
    addCategory?: string;
    removeCategory?: string;
  },
): Promise<MarketplaceSettings> {
  const current = await getMarketplaceSettings(env);
  let nextRate = current.commissionRate;
  if (typeof input.commissionRate === 'number') {
    const candidate =
      input.commissionRate > 1
        ? input.commissionRate / 100
        : input.commissionRate;
    if (
      !Number.isFinite(candidate) ||
      candidate < MIN_COMMISSION_RATE ||
      candidate > MAX_COMMISSION_RATE
    ) {
      throw new Error(
        'কমিশন রেট অবশ্যই ১০% থেকে ১৫%-এর মধ্যে হতে হবে। / Commission rate must be between 10% and 15%.',
      );
    }
    nextRate = Math.round(candidate * 1000) / 1000;
  }

  let nextCategories = [...current.customCategories];
  if (typeof input.addCategory === 'string' && input.addCategory.trim()) {
    const clean = input.addCategory.trim().slice(0, 60);
    if (
      !BASE_CATEGORIES.includes(clean) &&
      !nextCategories.includes(clean)
    ) {
      nextCategories.push(clean);
    }
  }
  if (typeof input.removeCategory === 'string' && input.removeCategory.trim()) {
    const target = input.removeCategory.trim();
    nextCategories = nextCategories.filter((c) => c !== target);
  }

  const updatedAt = new Date().toISOString();
  await fsSetDocMerge(env, SETTINGS_COLLECTION, MARKETPLACE_SETTINGS_DOC, {
    commissionRate: nextRate,
    customCategories: nextCategories,
    updatedAt,
  });
  return {
    commissionRate: nextRate,
    customCategories: nextCategories,
    updatedAt,
  };
}

// =========================================================================
// Seller Authentication & Profile
// =========================================================================

function mapSellerDoc(
  id: string,
  data: Record<string, unknown>,
): SellerPublicProfile {
  const coordsRaw = data.pickupCoords as Record<string, unknown> | undefined;
  const pickupCoords =
    coordsRaw &&
    typeof coordsRaw.lat === 'number' &&
    typeof coordsRaw.lng === 'number'
      ? {lat: coordsRaw.lat, lng: coordsRaw.lng}
      : undefined;
  const selRaw = data.pickupLocationSelection as
    | Record<string, unknown>
    | undefined;
  const pickupLocationSelection =
    selRaw &&
    typeof selRaw.districtId === 'string' &&
    typeof selRaw.thanaId === 'string' &&
    typeof selRaw.unionId === 'string'
      ? {
          districtId: selRaw.districtId,
          thanaId: selRaw.thanaId,
          unionId: selRaw.unionId,
        }
      : undefined;

  return {
    sellerId: id,
    shopName:
      typeof data.shopName === 'string' && data.shopName.trim()
        ? data.shopName.trim()
        : 'Oriyelle Shop',
    ownerName:
      typeof data.ownerName === 'string' && data.ownerName.trim()
        ? data.ownerName.trim()
        : typeof data.sellerName === 'string'
          ? data.sellerName.trim()
          : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    pickupLocationLabel:
      typeof data.pickupLocationLabel === 'string' &&
      data.pickupLocationLabel.trim()
        ? data.pickupLocationLabel.trim()
        : 'Gazipur, Bangladesh',
    pickupCoords,
    pickupLocationSelection,
    accountStatus:
      data.accountStatus === 'suspended' ? 'suspended' : 'active',
    createdAt: toIso(data.createdAt),
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : undefined,
  };
}

export async function registerSellerAccount(
  env: PagesEnv,
  input: {
    shopName: string;
    ownerName: string;
    phone: string;
    pickupLocationLabel: string;
    pickupCoords?: GeoCoords;
    pickupLocationSelection?: LocationSelection;
    password: string;
    confirmPassword?: string;
  },
): Promise<SellerPublicProfile> {
  const shopName = input.shopName.trim().slice(0, 80);
  const ownerName = input.ownerName.trim().slice(0, 80);
  const normalizedPhone = normalizeBdPhone(input.phone);
  const pickupLocationLabel = input.pickupLocationLabel.trim().slice(0, 160);
  const password = toEnglishDigits(input.password.trim());
  const confirmPassword =
    typeof input.confirmPassword === 'string' && input.confirmPassword.length > 0
      ? toEnglishDigits(input.confirmPassword.trim())
      : password;

  if (!shopName) {
    throw new Error('শপের নাম লিখুন। / Please enter your shop name.');
  }
  if (!ownerName) {
    throw new Error('মালিকের নাম লিখুন। / Please enter owner name.');
  }
  if (!isValidBdPhone(normalizedPhone)) {
    throw new Error(
      'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)। / Enter a valid 11-digit BD mobile number.',
    );
  }
  if (!pickupLocationLabel) {
    throw new Error(
      'শপ পিকআপ লোকেশন দিন। / Please enter your shop pickup location.',
    );
  }
  if (!isValidSellerSecret(password)) {
    throw new Error(
      'সঠিক ৪ ডিজিটের PIN (অথবা কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড) দিন। / Enter a 4-digit PIN or a 6+ character password.',
    );
  }
  if (password !== confirmPassword) {
    throw new Error(
      'PIN/পাসওয়ার্ড এবং কনফার্ম PIN মেলেনি। / PIN or password does not match.',
    );
  }

  const existing = await fsQueryEquals(
    env,
    SELLERS_COLLECTION,
    'phone',
    normalizedPhone,
    1,
  );
  if (existing.length > 0) {
    throw new Error(
      'এই মোবাইল নম্বর দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে। লগইন করুন। / This mobile number is already registered.',
    );
  }

  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    shopName,
    ownerName,
    sellerName: ownerName,
    phone: normalizedPhone,
    pickupLocationLabel,
    passwordHash,
    accountStatus: 'active',
    createdAt: now,
    updatedAt: now,
  };
  if (
    input.pickupCoords &&
    Number.isFinite(input.pickupCoords.lat) &&
    Number.isFinite(input.pickupCoords.lng)
  ) {
    payload.pickupCoords = {
      lat: input.pickupCoords.lat,
      lng: input.pickupCoords.lng,
    };
  }
  if (input.pickupLocationSelection) {
    payload.pickupLocationSelection = input.pickupLocationSelection;
  }

  const created = await fsAddDoc(env, SELLERS_COLLECTION, payload);
  return mapSellerDoc(created.id, payload);
}

export async function authenticateSeller(
  env: PagesEnv,
  input: {phone: string; password: string},
): Promise<SellerPublicProfile> {
  const normalizedPhone = normalizeBdPhone(input.phone);
  const rawPassword = input.password;
  const asciiPassword = toEnglishDigits(rawPassword);

  if (!isValidBdPhone(normalizedPhone)) {
    throw new SellerAuthError(
      'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)। / Enter a valid 11-digit mobile number.',
      'INVALID_PHONE',
      400,
    );
  }
  if (!rawPassword.trim()) {
    throw new SellerAuthError(
      'আপনার ৪ ডিজিটের PIN অথবা পাসওয়ার্ড দিন। / Please enter your 4-digit PIN or password.',
      'MISSING_PASSWORD',
      400,
    );
  }

  const matches = await fsQueryEquals(
    env,
    SELLERS_COLLECTION,
    'phone',
    normalizedPhone,
    1,
  );
  if (matches.length === 0) {
    throw new SellerAuthError(
      'এই নম্বরে কোনো সেলার অ্যাকাউন্ট নেই। প্রথমে নতুন সেলার অ্যাকাউন্ট তৈরি করুন। / No seller account found for this number. Please create a new account first.',
      'ACCOUNT_NOT_FOUND',
      404,
    );
  }

  const docSnap = matches[0];
  const data = docSnap.data;
  const passwordHash =
    typeof data.passwordHash === 'string' ? data.passwordHash : '';

  const candidates =
    asciiPassword !== rawPassword ? [asciiPassword, rawPassword] : [rawPassword];

  if (passwordHash) {
    let valid = false;
    for (const candidate of candidates) {
      if (await verifyPassword(candidate, passwordHash)) {
        valid = true;
        break;
      }
      if (
        candidate.trim() !== candidate &&
        (await verifyPassword(candidate.trim(), passwordHash))
      ) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      throw new SellerAuthError(
        'আপনার PIN বা পাসওয়ার্ড ভুল হয়েছে। আবার সঠিকটি দিয়ে চেষ্টা করুন। / Your PIN or password is incorrect. Please try again.',
        'INVALID_CREDENTIALS',
        401,
      );
    }
  } else {
    const legacyPin = typeof data.pin === 'string' ? data.pin.trim() : '';
    if (!legacyPin) {
      throw new SellerAuthError(
        'অ্যাকাউন্টটির পাসওয়ার্ড সেট করা নেই। অ্যাডমিনের সাথে যোগাযোগ করুন।',
        'INVALID_CREDENTIALS',
        401,
      );
    }
    const legacyCandidates =
      asciiPassword.trim() !== rawPassword.trim()
        ? [asciiPassword.trim(), rawPassword.trim()]
        : [rawPassword.trim()];
    const matched = legacyCandidates.find((cand) =>
      safeSecretEqual(cand, legacyPin),
    );
    if (!matched) {
      throw new SellerAuthError(
        'আপনার PIN বা পাসওয়ার্ড ভুল হয়েছে। আবার সঠিকটি দিয়ে চেষ্টা করুন। / Your PIN or password is incorrect. Please try again.',
        'INVALID_CREDENTIALS',
        401,
      );
    }
    const upgradedHash = await hashPassword(toEnglishDigits(matched));
    await fsUpdateDoc(env, SELLERS_COLLECTION, docSnap.id, {
      passwordHash: upgradedHash,
      pin: '',
      accountStatus:
        data.accountStatus === 'suspended' ? 'suspended' : 'active',
      updatedAt: new Date().toISOString(),
    });
  }

  if (data.accountStatus === 'suspended') {
    throw new SellerAuthError(
      'আপনার সেলার অ্যাকাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন। / Your seller account is suspended.',
      'ACCOUNT_SUSPENDED',
      403,
    );
  }

  return mapSellerDoc(docSnap.id, data);
}

export async function getSellerProfileById(
  env: PagesEnv,
  sellerId: string,
): Promise<SellerPublicProfile | null> {
  if (!sellerId) return null;
  const docSnap = await fsGetDoc(env, SELLERS_COLLECTION, sellerId);
  if (!docSnap) return null;
  return mapSellerDoc(docSnap.id, docSnap.data);
}

export async function updateSellerProfile(
  env: PagesEnv,
  sellerId: string,
  input: {
    shopName?: string;
    ownerName?: string;
    phone?: string;
    currentPin?: string;
    pickupLocationLabel?: string;
    pickupCoords?: GeoCoords;
    pickupLocationSelection?: LocationSelection;
  },
): Promise<SellerPublicProfile> {
  const docSnap = await fsGetDoc(env, SELLERS_COLLECTION, sellerId);
  if (!docSnap) {
    throw new Error('সেলার অ্যাকাউন্ট পাওয়া যায়নি। / Seller account not found.');
  }
  const rawData = docSnap.data;
  const existing = mapSellerDoc(docSnap.id, rawData);

  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof input.phone === 'string' && input.phone.trim()) {
    const nextPhone = normalizeBdPhone(input.phone);
    if (!isValidBdPhone(nextPhone)) {
      throw new Error(
        'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)। / Enter a valid 11-digit mobile number.',
      );
    }
    if (nextPhone !== existing.phone) {
      const providedRaw =
        typeof input.currentPin === 'string' ? input.currentPin.trim() : '';
      const providedAscii = toEnglishDigits(providedRaw);
      if (!providedRaw) {
        throw new Error(
          'মোবাইল নম্বর পরিবর্তন করতে বর্তমান PIN / পাসওয়ার্ড দিন। / Enter your current PIN/password to change your mobile number.',
        );
      }
      const pinCandidates =
        providedAscii !== providedRaw
          ? [providedAscii, providedRaw]
          : [providedRaw];
      const passwordHash =
        typeof rawData.passwordHash === 'string' ? rawData.passwordHash : '';
      let verified = false;
      if (passwordHash) {
        for (const cand of pinCandidates) {
          if (await verifyPassword(cand, passwordHash)) {
            verified = true;
            break;
          }
        }
      } else {
        const legacyPin =
          typeof rawData.pin === 'string' ? rawData.pin.trim() : '';
        if (legacyPin) {
          verified = pinCandidates.some((cand) =>
            safeSecretEqual(cand, legacyPin),
          );
        }
      }
      if (!verified) {
        throw new Error(
          'বর্তমান PIN / পাসওয়ার্ড সঠিক নয়। / Current PIN/password is incorrect.',
        );
      }
      const dups = await fsQueryEquals(
        env,
        SELLERS_COLLECTION,
        'phone',
        nextPhone,
        2,
      );
      const conflict = dups.find((d) => d.id !== sellerId);
      if (conflict) {
        throw new Error(
          'এই মোবাইল নম্বর দিয়ে আগেই অন্য একটি অ্যাকাউন্ট খোলা আছে। / This mobile number is already registered to another seller.',
        );
      }
      patch.phone = nextPhone;
    }
  }

  if (typeof input.shopName === 'string' && input.shopName.trim()) {
    patch.shopName = input.shopName.trim().slice(0, 80);
  }
  if (typeof input.ownerName === 'string' && input.ownerName.trim()) {
    const cleanOwner = input.ownerName.trim().slice(0, 80);
    patch.ownerName = cleanOwner;
    patch.sellerName = cleanOwner;
  }
  if (
    typeof input.pickupLocationLabel === 'string' &&
    input.pickupLocationLabel.trim()
  ) {
    patch.pickupLocationLabel = input.pickupLocationLabel.trim().slice(0, 160);
  }
  if (
    input.pickupCoords &&
    Number.isFinite(input.pickupCoords.lat) &&
    Number.isFinite(input.pickupCoords.lng)
  ) {
    patch.pickupCoords = {
      lat: input.pickupCoords.lat,
      lng: input.pickupCoords.lng,
    };
  }
  if (input.pickupLocationSelection) {
    patch.pickupLocationSelection = input.pickupLocationSelection;
  }

  await fsUpdateDoc(env, SELLERS_COLLECTION, sellerId, patch);
  const updated = await getSellerProfileById(env, sellerId);
  return updated!;
}

// =========================================================================
// Seller Products
// =========================================================================

function mapProductDoc(
  id: string,
  data: Record<string, unknown>,
  fallbackSellerId = '',
): SellerProductRecord {
  const rawImages = Array.isArray(data.images)
    ? data.images
        .filter((u): u is string => typeof u === 'string' && !!u.trim())
        .slice(0, 3)
    : [];
  const primaryImage =
    rawImages[0] ||
    (typeof data.imageUrl === 'string' ? data.imageUrl.trim() : '');
  const images =
    rawImages.length > 0 ? rawImages : primaryImage ? [primaryImage] : [];
  const availability =
    data.availability === 'Out of Stock' || data.stockStatus === 'Sold Out'
      ? 'Out of Stock'
      : 'Available';
  const shopName =
    typeof data.shopName === 'string' && data.shopName.trim()
      ? data.shopName.trim()
      : typeof data.sellerName === 'string' && data.sellerName.trim()
        ? data.sellerName.trim()
        : 'Oriyelle.com Shop';

  return {
    id,
    sellerId:
      typeof data.sellerId === 'string' && data.sellerId.trim()
        ? data.sellerId.trim()
        : fallbackSellerId,
    shopName,
    sellerName: shopName,
    name: typeof data.name === 'string' ? data.name : 'পণ্য',
    nameBn:
      typeof data.nameBn === 'string' && data.nameBn.trim()
        ? data.nameBn.trim()
        : undefined,
    nameEn:
      typeof data.nameEn === 'string' && data.nameEn.trim()
        ? data.nameEn.trim()
        : undefined,
    category:
      typeof data.category === 'string' && data.category.trim()
        ? data.category.trim()
        : 'ছেলেদের পোশাক',
    price: Math.max(0, roundMoney(Number(data.price))),
    originalPrice:
      typeof data.originalPrice === 'number' &&
      Number.isFinite(data.originalPrice) &&
      data.originalPrice > 0
        ? roundMoney(data.originalPrice)
        : undefined,
    description: typeof data.description === 'string' ? data.description : '',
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
    sizes: Array.isArray(data.sizes)
      ? data.sizes.filter((s): s is string => typeof s === 'string' && !!s.trim())
      : ['M', 'L', 'XL'],
    colors: Array.isArray(data.colors)
      ? data.colors.filter((c): c is string => typeof c === 'string' && !!c.trim())
      : ['স্ট্যান্ডার্ড'],
    imageUrl: primaryImage,
    images,
    availability,
    stockStatus: availability === 'Available' ? 'Available' : 'Sold Out',
    publicationStatus:
      data.publicationStatus === 'archived' ? 'archived' : 'active',
    sellerSponsoredFreeDelivery: data.sellerSponsoredFreeDelivery === true,
    limitedStock: data.limitedStock === true,
    videoUrl:
      typeof data.videoUrl === 'string' &&
      data.videoUrl.trim() &&
      isAllowedProductImageUrl(data.videoUrl)
        ? data.videoUrl.trim()
        : undefined,
    videoDurationSec:
      typeof data.videoDurationSec === 'number' &&
      Number.isFinite(data.videoDurationSec) &&
      data.videoDurationSec > 0
        ? Math.min(45, Math.round(data.videoDurationSec))
        : undefined,
    customSizeNote:
      typeof data.customSizeNote === 'string' && data.customSizeNote.trim()
        ? data.customSizeNote.trim()
        : undefined,
    collectionTag:
      data.collectionTag === 'new' ||
      data.collectionTag === 'best' ||
      data.collectionTag === 'limited'
        ? data.collectionTag
        : 'new',
    createdAt: toIso(data.createdAt),
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : undefined,
  };
}

function validateAndNormalizeImages(images: string[]): string[] {
  const valid = Array.isArray(images)
    ? images
        .filter((u): u is string => typeof u === 'string')
        .map((u) => u.trim())
        .filter((u) => u.length > 0)
        .slice(0, 3)
    : [];
  if (valid.length === 0) {
    throw new Error(
      'কমপক্ষে ১টি পণ্যের ছবি আপলোড করুন। / Please upload at least 1 product photo.',
    );
  }
  for (const url of valid) {
    if (!isAllowedProductImageUrl(url)) {
      throw new Error(
        'অনুমোদিত Cloudinary ছবির URL পাওয়া যায়নি। / Invalid product image URL.',
      );
    }
  }
  return valid;
}

export async function listSellerProducts(
  env: PagesEnv,
  sellerId: string,
): Promise<SellerProductRecord[]> {
  const docs = await fsQueryEquals(
    env,
    CLOTHING_COLLECTION,
    'sellerId',
    sellerId,
  );
  const items = docs
    .filter((d) => d.data.__isMetaConfig !== true)
    .map((d) => mapProductDoc(d.id, d.data, sellerId));
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function getSellerProductById(
  env: PagesEnv,
  sellerId: string,
  productId: string,
): Promise<SellerProductRecord | null> {
  const docSnap = await fsGetDoc(env, CLOTHING_COLLECTION, productId);
  if (!docSnap) return null;
  if (docSnap.data.sellerId !== sellerId) {
    throw new Error('FORBIDDEN');
  }
  return mapProductDoc(docSnap.id, docSnap.data, sellerId);
}

export async function createSellerProductServer(
  env: PagesEnv,
  seller: SellerPublicProfile,
  input: UpsertSellerProductInput,
): Promise<SellerProductRecord> {
  const name = input.name.trim().slice(0, 120);
  const price = roundMoney(Number(input.price));
  const category = input.category.trim().slice(0, 60) || 'ছেলেদের পোশাক';
  if (!name) {
    throw new Error('পণ্যের নাম লিখুন। / Please enter item name.');
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error('সঠিক দাম (৳) লিখুন। / Please enter a valid price.');
  }

  const images = validateAndNormalizeImages(input.images);
  const rawOrig =
    typeof input.originalPrice === 'number' && Number.isFinite(input.originalPrice)
      ? roundMoney(input.originalPrice)
      : 0;
  if (rawOrig > 0 && rawOrig < price) {
    throw new Error(
      'রেগুলার দাম বিক্রয়মূল্যের চেয়ে সমান বা বেশি হতে হবে। / Regular price must be greater than or equal to selling price.',
    );
  }
  const originalPrice = rawOrig > price ? rawOrig : undefined;
  const sizes =
    Array.isArray(input.sizes) && input.sizes.length > 0
      ? input.sizes
          .map((s) => String(s).trim())
          .filter(Boolean)
          .slice(0, 15)
      : category === 'থান/গজ কাপড়' || category === 'মেয়েদের ওড়না'
        ? ['২.৫ গজ দৈর্ঘ্য']
        : ['M', 'L', 'XL'];
  const colors =
    Array.isArray(input.colors) && input.colors.length > 0
      ? input.colors
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 10)
      : ['স্ট্যান্ডার্ড'];
  const description =
    input.description?.trim().slice(0, 1200) ||
    `${seller.shopName} থেকে সংগৃহীত মানসম্মত পণ্য।`;
  const customSizeNote = input.customSizeNote?.trim().slice(0, 120) || '';
  const specNote =
    input.specNote?.trim().slice(0, 240) ||
    `সাইজ: ${sizes.join(', ')}${customSizeNote ? ` (${customSizeNote})` : ''}`;
  const availability = input.inStock ? 'Available' : 'Out of Stock';
  const stockStatus = input.inStock ? 'Available' : 'Sold Out';
  const now = new Date().toISOString();

  const docData: Record<string, unknown> = {
    name,
    ...(input.nameBn?.trim() ? {nameBn: input.nameBn.trim()} : {}),
    ...(input.nameEn?.trim() ? {nameEn: input.nameEn.trim()} : {}),
    price,
    ...(originalPrice ? {originalPrice} : {}),
    category,
    imageUrl: images[0],
    images,
    description,
    ...(input.descriptionBn?.trim()
      ? {descriptionBn: input.descriptionBn.trim()}
      : {}),
    ...(input.descriptionEn?.trim()
      ? {descriptionEn: input.descriptionEn.trim()}
      : {}),
    specNote,
    ...(input.specNoteBn?.trim() ? {specNoteBn: input.specNoteBn.trim()} : {}),
    ...(input.specNoteEn?.trim() ? {specNoteEn: input.specNoteEn.trim()} : {}),
    sizes,
    ...(customSizeNote ? {customSizeNote} : {}),
    colors,
    availability,
    stockStatus,
    publicationStatus: 'active',
    sellerSponsoredFreeDelivery: Boolean(input.sellerSponsoredFreeDelivery),
    limitedStock: Boolean(input.limitedStock),
    ...(input.videoUrl && input.videoUrl.trim()
      ? (() => {
          const cleanVideo = input.videoUrl.trim();
          if (!isAllowedProductImageUrl(cleanVideo)) {
            throw new Error(
              'অনুমোদিত Cloudinary ভিডিও URL পাওয়া যায়নি। / Invalid product video URL.',
            );
          }
          const dur =
            typeof input.videoDurationSec === 'number' &&
            Number.isFinite(input.videoDurationSec) &&
            input.videoDurationSec > 0
              ? Math.round(input.videoDurationSec)
              : undefined;
          if (dur && dur > 45) {
            throw new Error(
              'পণ্যের ভিডিও সর্বোচ্চ ৪৫ সেকেন্ডের হতে পারবে। / Product video must be 45 seconds or shorter.',
            );
          }
          return {videoUrl: cleanVideo, ...(dur ? {videoDurationSec: dur} : {})};
        })()
      : {}),
    collectionTag: 'new',
    sellerId: seller.sellerId,
    shopName: seller.shopName,
    sellerName: seller.shopName,
    createdAt: now,
    updatedAt: now,
  };

  const created = await fsAddDoc(env, CLOTHING_COLLECTION, docData);
  return mapProductDoc(created.id, docData, seller.sellerId);
}

export async function updateSellerProductServer(
  env: PagesEnv,
  seller: SellerPublicProfile,
  productId: string,
  input: Partial<UpsertSellerProductInput> & {
    publicationStatus?: 'active' | 'archived';
  },
): Promise<SellerProductRecord> {
  const existing = await getSellerProductById(env, seller.sellerId, productId);
  if (!existing) {
    throw new Error('NOT_FOUND');
  }

  const patch: Record<string, unknown> = {
    shopName: seller.shopName,
    sellerName: seller.shopName,
    updatedAt: new Date().toISOString(),
  };

  if (typeof input.name === 'string') {
    const clean = input.name.trim().slice(0, 120);
    if (!clean) throw new Error('পণ্যের নাম ফাঁকা রাখা যাবে না।');
    patch.name = clean;
  }
  if (typeof input.price === 'number') {
    const cleanPrice = roundMoney(input.price);
    if (!Number.isFinite(cleanPrice) || cleanPrice <= 0) {
      throw new Error('সঠিক দাম (৳) লিখুন।');
    }
    patch.price = cleanPrice;
  }
  if (input.originalPrice !== undefined) {
    const nextPrice =
      typeof patch.price === 'number' ? patch.price : existing.price;
    const orig = roundMoney(Number(input.originalPrice));
    if (Number.isFinite(orig) && orig > 0 && orig < nextPrice) {
      throw new Error(
        'রেগুলার দাম বিক্রয়মূল্যের চেয়ে সমান বা বেশি হতে হবে। / Regular price must be greater than or equal to selling price.',
      );
    }
    patch.originalPrice = Number.isFinite(orig) && orig > nextPrice ? orig : 0;
  }
  if (typeof input.category === 'string' && input.category.trim()) {
    patch.category = input.category.trim().slice(0, 60);
  }
  if (typeof input.description === 'string') {
    patch.description = input.description.trim().slice(0, 1200);
  }
  if (typeof input.specNote === 'string') {
    patch.specNote = input.specNote.trim().slice(0, 240);
  }
  if (typeof input.customSizeNote === 'string') {
    patch.customSizeNote = input.customSizeNote.trim().slice(0, 120);
  }
  if (typeof input.nameBn === 'string') patch.nameBn = input.nameBn.trim();
  if (typeof input.nameEn === 'string') patch.nameEn = input.nameEn.trim();
  if (typeof input.descriptionBn === 'string')
    patch.descriptionBn = input.descriptionBn.trim();
  if (typeof input.descriptionEn === 'string')
    patch.descriptionEn = input.descriptionEn.trim();
  if (typeof input.specNoteBn === 'string')
    patch.specNoteBn = input.specNoteBn.trim();
  if (typeof input.specNoteEn === 'string')
    patch.specNoteEn = input.specNoteEn.trim();

  if (Array.isArray(input.images)) {
    const images = validateAndNormalizeImages(input.images);
    patch.images = images;
    patch.imageUrl = images[0];
  }
  if (Array.isArray(input.sizes) && input.sizes.length > 0) {
    patch.sizes = input.sizes
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  if (Array.isArray(input.colors) && input.colors.length > 0) {
    patch.colors = input.colors
      .map((c) => String(c).trim())
      .filter(Boolean)
      .slice(0, 10);
  }
  if (typeof input.inStock === 'boolean') {
    patch.availability = input.inStock ? 'Available' : 'Out of Stock';
    patch.stockStatus = input.inStock ? 'Available' : 'Sold Out';
  }
  if (typeof input.limitedStock === 'boolean') {
    patch.limitedStock = input.limitedStock;
  }
  if (input.videoUrl !== undefined) {
    const cleanVideo = input.videoUrl.trim();
    if (!cleanVideo) {
      patch.videoUrl = '';
      patch.videoDurationSec = 0;
    } else {
      if (!isAllowedProductImageUrl(cleanVideo)) {
        throw new Error(
          'অনুমোদিত Cloudinary ভিডিও URL পাওয়া যায়নি। / Invalid product video URL.',
        );
      }
      patch.videoUrl = cleanVideo;
      if (
        typeof input.videoDurationSec === 'number' &&
        Number.isFinite(input.videoDurationSec) &&
        input.videoDurationSec > 0
      ) {
        const dur = Math.round(input.videoDurationSec);
        if (dur > 45) {
          throw new Error(
            'পণ্যের ভিডিও সর্বোচ্চ ৪৫ সেকেন্ডের হতে পারবে। / Product video must be 45 seconds or shorter.',
          );
        }
        patch.videoDurationSec = dur;
      }
    }
  }
  if (typeof input.sellerSponsoredFreeDelivery === 'boolean') {
    patch.sellerSponsoredFreeDelivery = input.sellerSponsoredFreeDelivery;
  }
  if (
    input.publicationStatus === 'active' ||
    input.publicationStatus === 'archived'
  ) {
    patch.publicationStatus = input.publicationStatus;
    if (input.publicationStatus === 'archived') {
      patch.availability = 'Out of Stock';
      patch.stockStatus = 'Sold Out';
    }
  }

  await fsUpdateDoc(env, CLOTHING_COLLECTION, productId, patch);
  const updated = await getSellerProductById(env, seller.sellerId, productId);
  return updated!;
}

export async function archiveSellerProductServer(
  env: PagesEnv,
  sellerId: string,
  productId: string,
): Promise<void> {
  const existing = await getSellerProductById(env, sellerId, productId);
  if (!existing) throw new Error('NOT_FOUND');
  await fsUpdateDoc(env, CLOTHING_COLLECTION, productId, {
    publicationStatus: 'archived',
    availability: 'Out of Stock',
    stockStatus: 'Sold Out',
    updatedAt: new Date().toISOString(),
  });
}

// =========================================================================
// Orders, Split Items & Ledger
// =========================================================================

function normalizeFulfillmentStatus(raw: unknown): FulfillmentStatus {
  if (
    raw === 'Pending' ||
    raw === 'Packed' ||
    raw === 'Handed to Rider' ||
    raw === 'Delivered' ||
    raw === 'Cancelled'
  ) {
    return raw;
  }
  if (raw === 'Confirmed') return 'Packed';
  if (raw === 'Shipped') return 'Handed to Rider';
  return 'Pending';
}

function mapFulfillmentToLegacyOrderStatus(status: FulfillmentStatus): string {
  if (status === 'Packed') return 'Confirmed';
  if (status === 'Handed to Rider') return 'Shipped';
  return status;
}

function mapOrderItemDoc(
  id: string,
  data: Record<string, unknown>,
): OrderItemRecord {
  const historyRaw = Array.isArray(data.statusHistory) ? data.statusHistory : [];
  const statusHistory: StatusHistoryEntry[] = historyRaw
    .filter(
      (h): h is Record<string, unknown> =>
        typeof h === 'object' && h !== null && typeof h.status === 'string',
    )
    .map((h) => ({
      status: normalizeFulfillmentStatus(h.status),
      at: toIso(h.at),
      by: h.by === 'admin' || h.by === 'system' ? h.by : 'seller',
    }));

  return {
    id,
    orderId: typeof data.orderId === 'string' ? data.orderId : '',
    orderNumber:
      typeof data.orderNumber === 'string'
        ? data.orderNumber
        : `ORY-${id.slice(0, 4).toUpperCase()}`,
    orderGroupId:
      typeof data.orderGroupId === 'string' ? data.orderGroupId : undefined,
    productId: typeof data.productId === 'string' ? data.productId : '',
    productName:
      typeof data.productName === 'string' ? data.productName : 'পণ্য',
    productImageUrl:
      typeof data.productImageUrl === 'string' ? data.productImageUrl : '',
    sellerId: typeof data.sellerId === 'string' ? data.sellerId : '',
    shopName:
      typeof data.shopName === 'string' ? data.shopName : 'Oriyelle.com Shop',
    quantity: Math.max(1, roundMoney(Number(data.quantity) || 1)),
    unitPrice: Math.max(0, roundMoney(Number(data.unitPrice) || 0)),
    selectedSize:
      typeof data.selectedSize === 'string' ? data.selectedSize : undefined,
    selectedColor:
      typeof data.selectedColor === 'string' ? data.selectedColor : undefined,
    selectedYards:
      typeof data.selectedYards === 'number' ? data.selectedYards : undefined,
    grossAmount: Math.max(0, roundMoney(Number(data.grossAmount) || 0)),
    commissionRateSnapshot: Number.isFinite(Number(data.commissionRateSnapshot))
      ? Number(data.commissionRateSnapshot)
      : DEFAULT_COMMISSION_RATE,
    commissionAmount: Math.max(
      0,
      roundMoney(Number(data.commissionAmount) || 0),
    ),
    netPayable: Math.max(0, roundMoney(Number(data.netPayable) || 0)),
    sellerSponsoredFreeDelivery: data.sellerSponsoredFreeDelivery === true,
    customerDeliveryCharge: Math.max(
      0,
      roundMoney(Number(data.customerDeliveryCharge) || 0),
    ),
    sellerDeliverySubsidy: Math.max(
      0,
      roundMoney(Number(data.sellerDeliverySubsidy) || 0),
    ),
    platformDeliverySubsidy: Math.max(
      0,
      roundMoney(Number(data.platformDeliverySubsidy) || 0),
    ),
    customerName:
      typeof data.customerName === 'string' ? data.customerName : 'Customer',
    customerPhone:
      typeof data.customerPhone === 'string' ? data.customerPhone : '',
    customerAddress:
      typeof data.customerAddress === 'string' ? data.customerAddress : '',
    deliveryArea:
      typeof data.deliveryArea === 'string' ? data.deliveryArea : 'গাজীপুর',
    notes: typeof data.notes === 'string' ? data.notes : undefined,
    fulfillmentStatus: normalizeFulfillmentStatus(data.fulfillmentStatus),
    paymentStatus:
      data.paymentStatus === 'cod_confirmed' ? 'cod_confirmed' : 'cod_pending',
    settlementStatus:
      data.settlementStatus === 'paid'
        ? 'paid'
        : data.settlementStatus === 'adjusted'
          ? 'adjusted'
          : 'pending',
    statusHistory,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt || data.createdAt),
  };
}

export async function createMarketplaceOrdersServer(
  env: PagesEnv,
  input: CreateMarketplaceOrderInput,
) {
  const customerName = input.customerName.trim();
  const phoneNumber = normalizeBdPhone(input.phoneNumber);
  const fullAddress = input.fullAddress.trim();
  if (!customerName || !isValidBdPhone(phoneNumber) || !fullAddress) {
    throw new Error('গ্রাহকের নাম, সঠিক মোবাইল নম্বর ও ঠিকানা আবশ্যক।');
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('অর্ডারের জন্য অন্তত ১টি পণ্য বেছে নিন।');
  }

  const settings = await getMarketplaceSettings(env);
  const rate = settings.commissionRate;
  const now = new Date().toISOString();

  const resolvedLines: Array<{
    productId: string;
    name: string;
    imageUrl: string;
    sellerId: string;
    shopName: string;
    unitPrice: number;
    quantity: number;
    selectedSize?: string;
    selectedColor?: string;
    selectedYards?: number;
    grossAmount: number;
    sellerSponsoredFreeDelivery: boolean;
  }> = [];

  for (const line of input.items) {
    const qty = Math.max(1, roundMoney(Number(line.quantity) || 1));
    const productSnap = await fsGetDoc(
      env,
      CLOTHING_COLLECTION,
      String(line.productId || ''),
    );
    if (!productSnap) {
      throw new Error('একটি পণ্য স্টোরে আর পাওয়া যাচ্ছে না। পেজ রিফ্রেশ করুন।');
    }
    const pData = productSnap.data;
    if (
      pData.publicationStatus === 'archived' ||
      pData.availability === 'Out of Stock' ||
      pData.stockStatus === 'Sold Out'
    ) {
      throw new Error(`"${String(pData.name || 'পণ্য')}" বর্তমানে স্টক আউট।`);
    }
    const shopName =
      typeof pData.shopName === 'string' && pData.shopName.trim()
        ? pData.shopName.trim()
        : typeof pData.sellerName === 'string' && pData.sellerName.trim()
          ? pData.sellerName.trim()
          : 'Oriyelle.com Shop';
    const sellerId =
      typeof pData.sellerId === 'string' && pData.sellerId.trim()
        ? pData.sellerId.trim()
        : `store_${shopName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const basePrice = Math.max(0, roundMoney(Number(pData.price) || 0));
    const yards =
      typeof line.selectedYards === 'number' &&
      Number.isFinite(line.selectedYards) &&
      line.selectedYards > 0
        ? line.selectedYards
        : undefined;
    const isYardage = pData.category === 'থান/গজ কাপড়';
    const unitPrice =
      isYardage && yards ? roundMoney(basePrice * yards) : basePrice;

    resolvedLines.push({
      productId: productSnap.id,
      name: typeof pData.name === 'string' ? pData.name : 'পণ্য',
      imageUrl: typeof pData.imageUrl === 'string' ? pData.imageUrl : '',
      sellerId,
      shopName,
      unitPrice,
      quantity: qty,
      selectedSize:
        typeof line.selectedSize === 'string' ? line.selectedSize : undefined,
      selectedColor:
        typeof line.selectedColor === 'string' ? line.selectedColor : undefined,
      selectedYards: yards,
      grossAmount: unitPrice * qty,
      sellerSponsoredFreeDelivery: pData.sellerSponsoredFreeDelivery === true,
    });
  }

  const grouped = new Map<
    string,
    {sellerId: string; shopName: string; lines: typeof resolvedLines}
  >();
  for (const line of resolvedLines) {
    const existing = grouped.get(line.sellerId);
    if (existing) existing.lines.push(line);
    else {
      grouped.set(line.sellerId, {
        sellerId: line.sellerId,
        shopName: line.shopName,
        lines: [line],
      });
    }
  }

  const groups = Array.from(grouped.values());
  const isSplit = groups.length > 1;
  const batchSuffix = String(Date.now()).slice(-4);
  const orderGroupId = isSplit ? `GRP-${batchSuffix}` : undefined;
  const clampedBaseDelivery = Math.min(
    100,
    Math.max(0, roundMoney(Number(input.baseDeliveryCharge) || 0)),
  );
  const totalCartRawSubtotal = resolvedLines.reduce(
    (s, l) => s + l.grossAmount,
    0,
  );
  const totalDiscount = Math.max(
    0,
    Math.min(totalCartRawSubtotal, roundMoney(Number(input.discountAmount) || 0)),
  );
  let remainingDiscount = totalDiscount;

  const allSellerFreeDelivery = resolvedLines.every(
    (l) => l.sellerSponsoredFreeDelivery,
  );
  const customerTotalDelivery =
    allSellerFreeDelivery || input.platformFreeDelivery
      ? 0
      : clampedBaseDelivery;

  const createdOrders: Array<Record<string, unknown>> = [];

  for (let idx = 0; idx < groups.length; idx++) {
    const group = groups[idx];
    const groupSubtotal = group.lines.reduce((s, l) => s + l.grossAmount, 0);
    const groupDiscount =
      totalDiscount <= 0
        ? 0
        : idx === groups.length - 1
          ? remainingDiscount
          : Math.min(
              remainingDiscount,
              Math.round(
                (groupSubtotal / Math.max(1, totalCartRawSubtotal)) *
                  totalDiscount,
              ),
            );
    remainingDiscount -= groupDiscount;

    const groupCustomerDelivery = idx === 0 ? customerTotalDelivery : 0;
    const groupSellerDeliverySubsidy =
      idx === 0 && allSellerFreeDelivery ? clampedBaseDelivery : 0;
    const groupPlatformDeliverySubsidy =
      idx === 0 && !allSellerFreeDelivery && input.platformFreeDelivery
        ? clampedBaseDelivery
        : 0;

    const orderNumber = isSplit
      ? `ORY-${batchSuffix}-${idx + 1}`
      : `ORY-${batchSuffix}`;
    const firstLine = group.lines[0];
    const summaryName =
      group.lines.length === 1
        ? firstLine.name
        : `${firstLine.name} + আরও ${group.lines.length - 1}টি পণ্য`;
    const totalQty = group.lines.reduce((s, l) => s + l.quantity, 0);
    const totalAmount = Math.max(
      0,
      groupSubtotal - groupDiscount + groupCustomerDelivery,
    );

    const orderPayload: Record<string, unknown> = {
      orderNumber,
      ...(orderGroupId ? {orderGroupId} : {}),
      productCategory: 'clothing',
      itemId: firstLine.productId,
      itemName: summaryName,
      itemImageUrl: firstLine.imageUrl,
      sellerName: group.shopName,
      shopName: group.shopName,
      sellerId: group.sellerId,
      unitPrice: firstLine.unitPrice,
      quantity: totalQty,
      ...(group.lines.length === 1 && firstLine.selectedSize
        ? {selectedSize: firstLine.selectedSize}
        : {}),
      ...(group.lines.length === 1 && firstLine.selectedColor
        ? {selectedColor: firstLine.selectedColor}
        : {}),
      ...(group.lines.length === 1 && firstLine.selectedYards
        ? {selectedYards: firstLine.selectedYards}
        : {}),
      items: group.lines.map((l) => ({
        productId: l.productId,
        name: l.name,
        sellerName: l.shopName,
        sellerId: l.sellerId,
        shopName: l.shopName,
        imageUrl: l.imageUrl,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        ...(l.selectedSize ? {selectedSize: l.selectedSize} : {}),
        ...(l.selectedColor ? {selectedColor: l.selectedColor} : {}),
        ...(l.selectedYards ? {selectedYards: l.selectedYards} : {}),
      })),
      deliveryAreaId: input.deliveryAreaId || 'gps_distance',
      deliveryArea: input.deliveryAreaLabel || 'গাজীপুর',
      deliveryCharge: groupCustomerDelivery,
      customerDeliveryCharge: groupCustomerDelivery,
      sellerDeliverySubsidy: groupSellerDeliverySubsidy,
      platformDeliverySubsidy: groupPlatformDeliverySubsidy,
      subtotalAmount: groupSubtotal,
      ...(groupDiscount > 0 ? {discountAmount: groupDiscount} : {}),
      ...(groupDiscount > 0 && input.promoCode
        ? {promoCode: input.promoCode}
        : {}),
      totalAmount,
      paymentMethod: 'cod',
      advanceAmount: 0,
      remainingAmount: totalAmount,
      customerName,
      phoneNumber,
      fullAddress,
      ...(input.notes?.trim() ? {notes: input.notes.trim()} : {}),
      status: 'Pending',
      createdAt: now,
    };

    const orderRef = await fsAddDoc(env, ORDERS_COLLECTION, orderPayload);
    createdOrders.push({id: orderRef.id, ...orderPayload});

    for (let lineIdx = 0; lineIdx < group.lines.length; lineIdx++) {
      const line = group.lines[lineIdx];
      const {grossAmount, commissionAmount, netPayable} =
        computeOrderMoneyFromPaisa(line.unitPrice, line.quantity, rate);
      line.grossAmount = grossAmount;
      const lineCustomerDelivery = lineIdx === 0 ? groupCustomerDelivery : 0;
      const lineSellerSubsidy =
        lineIdx === 0 ? groupSellerDeliverySubsidy : 0;
      const linePlatformSubsidy =
        lineIdx === 0 ? groupPlatformDeliverySubsidy : 0;

      const itemRef = await fsAddDoc(env, ORDER_ITEMS_COLLECTION, {
        orderId: orderRef.id,
        orderNumber,
        ...(orderGroupId ? {orderGroupId} : {}),
        productId: line.productId,
        productName: line.name,
        productImageUrl: line.imageUrl,
        sellerId: line.sellerId,
        shopName: line.shopName,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        ...(line.selectedSize ? {selectedSize: line.selectedSize} : {}),
        ...(line.selectedColor ? {selectedColor: line.selectedColor} : {}),
        ...(line.selectedYards ? {selectedYards: line.selectedYards} : {}),
        grossAmount: line.grossAmount,
        commissionRateSnapshot: rate,
        commissionAmount,
        netPayable,
        sellerSponsoredFreeDelivery: line.sellerSponsoredFreeDelivery,
        customerDeliveryCharge: lineCustomerDelivery,
        sellerDeliverySubsidy: lineSellerSubsidy,
        platformDeliverySubsidy: linePlatformSubsidy,
        customerName,
        customerPhone: phoneNumber,
        customerAddress: fullAddress,
        deliveryArea: input.deliveryAreaLabel || 'গাজীপুর',
        ...(input.notes?.trim() ? {notes: input.notes.trim()} : {}),
        fulfillmentStatus: 'Pending',
        paymentStatus: 'cod_pending',
        settlementStatus: 'pending',
        statusHistory: [{status: 'Pending', at: now, by: 'system'}],
        createdAt: now,
        updatedAt: now,
      });

      await fsAddDoc(env, TRANSACTIONS_COLLECTION, {
        type: 'sale',
        sellerId: line.sellerId,
        orderId: orderRef.id,
        orderItemId: itemRef.id,
        orderNumber,
        amount: line.grossAmount,
        direction: 'credit',
        commissionRateSnapshot: rate,
        settlementStatus: 'pending',
        note: `${line.name} × ${line.quantity}`,
        createdAt: now,
      });

      await fsAddDoc(env, TRANSACTIONS_COLLECTION, {
        type: 'commission',
        sellerId: line.sellerId,
        orderId: orderRef.id,
        orderItemId: itemRef.id,
        orderNumber,
        amount: commissionAmount,
        direction: 'debit',
        commissionRateSnapshot: rate,
        settlementStatus: 'pending',
        note: `Platform commission (${Math.round(rate * 100)}%)`,
        createdAt: now,
      });

      if (lineSellerSubsidy > 0) {
        await fsAddDoc(env, TRANSACTIONS_COLLECTION, {
          type: 'delivery_subsidy',
          sellerId: line.sellerId,
          orderId: orderRef.id,
          orderItemId: itemRef.id,
          orderNumber,
          amount: lineSellerSubsidy,
          direction: 'debit',
          commissionRateSnapshot: rate,
          settlementStatus: 'pending',
          note: 'Seller-sponsored free delivery subsidy',
          createdAt: now,
        });
      }
    }
  }

  return createdOrders;
}

export async function listSellerOrderItems(
  env: PagesEnv,
  sellerId: string,
): Promise<OrderItemRecord[]> {
  const docs = await fsQueryEquals(
    env,
    ORDER_ITEMS_COLLECTION,
    'sellerId',
    sellerId,
  );
  const items = docs.map((d) => mapOrderItemDoc(d.id, d.data));
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function getSellerPendingOrderCount(
  env: PagesEnv,
  sellerId: string,
): Promise<number> {
  const docs = await fsQueryEquals(
    env,
    ORDER_ITEMS_COLLECTION,
    'sellerId',
    sellerId,
  );
  let count = 0;
  for (const d of docs) {
    if (normalizeFulfillmentStatus(d.data.fulfillmentStatus) === 'Pending') {
      count += 1;
    }
  }
  return count;
}

export async function updateSellerOrderItemStatus(
  env: PagesEnv,
  sellerId: string,
  orderItemId: string,
  nextStatus: FulfillmentStatus,
): Promise<OrderItemRecord> {
  const docSnap = await fsGetDoc(env, ORDER_ITEMS_COLLECTION, orderItemId);
  if (!docSnap) throw new Error('NOT_FOUND');
  const existing = mapOrderItemDoc(docSnap.id, docSnap.data);
  if (existing.sellerId !== sellerId) throw new Error('FORBIDDEN');

  const allowed = VALID_SELLER_TRANSITIONS[existing.fulfillmentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw new Error(
      `অবৈধ স্ট্যাটাস পরিবর্তন (${existing.fulfillmentStatus} → ${nextStatus})। ধাপে ধাপে আপডেট করুন।`,
    );
  }

  const now = new Date().toISOString();
  const nextHistory: StatusHistoryEntry[] = [
    ...existing.statusHistory,
    {status: nextStatus, at: now, by: 'seller'},
  ];

  await fsUpdateDoc(env, ORDER_ITEMS_COLLECTION, orderItemId, {
    fulfillmentStatus: nextStatus,
    statusHistory: nextHistory,
    updatedAt: now,
  });

  if (existing.orderId) {
    try {
      await fsUpdateDoc(env, ORDERS_COLLECTION, existing.orderId, {
        status: mapFulfillmentToLegacyOrderStatus(nextStatus),
      });
    } catch {
      // Keep orderItem update even if legacy order doc was archived
    }
  }

  return {
    ...existing,
    fulfillmentStatus: nextStatus,
    statusHistory: nextHistory,
    updatedAt: now,
  };
}

export async function listSellerTransactions(
  env: PagesEnv,
  sellerId: string,
): Promise<TransactionRecord[]> {
  const docs = await fsQueryEquals(
    env,
    TRANSACTIONS_COLLECTION,
    'sellerId',
    sellerId,
  );
  const records: TransactionRecord[] = docs.map((d) => {
    const data = d.data;
    return {
      id: d.id,
      type:
        data.type === 'commission' ||
        data.type === 'delivery_subsidy' ||
        data.type === 'settlement_paid' ||
        data.type === 'cancellation_adjustment'
          ? data.type
          : 'sale',
      sellerId: typeof data.sellerId === 'string' ? data.sellerId : sellerId,
      orderId: typeof data.orderId === 'string' ? data.orderId : '',
      orderItemId:
        typeof data.orderItemId === 'string' ? data.orderItemId : undefined,
      orderNumber:
        typeof data.orderNumber === 'string' ? data.orderNumber : '',
      amount: Math.max(0, roundMoney(Number(data.amount) || 0)),
      direction: data.direction === 'debit' ? 'debit' : 'credit',
      commissionRateSnapshot:
        typeof data.commissionRateSnapshot === 'number'
          ? data.commissionRateSnapshot
          : undefined,
      settlementStatus:
        data.settlementStatus === 'paid'
          ? 'paid'
          : data.settlementStatus === 'adjusted'
            ? 'adjusted'
            : 'pending',
      note: typeof data.note === 'string' ? data.note : '',
      createdAt: toIso(data.createdAt),
    };
  });
  records.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return records;
}

export async function getSellerDashboardSummary(
  env: PagesEnv,
  sellerId: string,
) {
  const [settings, orderItems, products, transactions] = await Promise.all([
    getMarketplaceSettings(env),
    listSellerOrderItems(env, sellerId),
    listSellerProducts(env, sellerId),
    listSellerTransactions(env, sellerId),
  ]);

  const counts = {
    total: 0,
    pending: 0,
    packed: 0,
    handedToRider: 0,
    delivered: 0,
    cancelled: 0,
  };

  let grossPaisa = 0;
  let commissionPaisa = 0;
  let netPayablePaisa = 0;
  let pendingSettlementPaisa = 0;
  let paidSettlementPaisa = 0;
  let deliverySubsidyPaisa = 0;
  let cancelledPaisa = 0;

  for (const item of orderItems) {
    counts.total += 1;
    if (item.fulfillmentStatus === 'Pending') counts.pending += 1;
    else if (item.fulfillmentStatus === 'Packed') counts.packed += 1;
    else if (item.fulfillmentStatus === 'Handed to Rider')
      counts.handedToRider += 1;
    else if (item.fulfillmentStatus === 'Delivered') counts.delivered += 1;
    else if (item.fulfillmentStatus === 'Cancelled') counts.cancelled += 1;

    if (item.fulfillmentStatus === 'Cancelled') {
      cancelledPaisa += toPaisa(item.grossAmount);
      continue;
    }

    const itemGrossPaisa = toPaisa(item.grossAmount);
    const itemCommissionPaisa = toPaisa(item.commissionAmount);
    const itemSubsidyPaisa = toPaisa(item.sellerDeliverySubsidy);
    const itemNetAfterSubsidyPaisa = Math.max(
      0,
      toPaisa(item.netPayable) - itemSubsidyPaisa,
    );

    grossPaisa += itemGrossPaisa;
    commissionPaisa += itemCommissionPaisa;
    deliverySubsidyPaisa += itemSubsidyPaisa;
    netPayablePaisa += itemNetAfterSubsidyPaisa;

    if (item.settlementStatus === 'paid') {
      paidSettlementPaisa += itemNetAfterSubsidyPaisa;
    } else {
      pendingSettlementPaisa += itemNetAfterSubsidyPaisa;
    }
  }

  return {
    commissionRate: settings.commissionRate,
    customCategories: settings.customCategories,
    categories: Array.from(
      new Set([...BASE_CATEGORIES, ...settings.customCategories]),
    ),
    productCounts: {
      total: products.filter((p) => p.publicationStatus === 'active').length,
      inStock: products.filter(
        (p) => p.publicationStatus === 'active' && p.availability === 'Available',
      ).length,
      soldOut: products.filter(
        (p) =>
          p.publicationStatus === 'active' && p.availability !== 'Available',
      ).length,
      archived: products.filter((p) => p.publicationStatus === 'archived').length,
    },
    orders: counts,
    grossSales: roundTakaFromPaisa(grossPaisa),
    totalCommission: roundTakaFromPaisa(commissionPaisa),
    netPayable: roundTakaFromPaisa(netPayablePaisa),
    pendingSettlement: roundTakaFromPaisa(pendingSettlementPaisa),
    paidSettlement: roundTakaFromPaisa(paidSettlementPaisa),
    totalDeliverySubsidy: roundTakaFromPaisa(deliverySubsidyPaisa),
    cancelledAmount: roundTakaFromPaisa(cancelledPaisa),
    recentTransactions: transactions.slice(0, 15),
  };
}

// =========================================================================
// Admin Management
// =========================================================================

export async function listAllSellersAdmin(env: PagesEnv) {
  const [sellersDocs, orderItemsDocs] = await Promise.all([
    fsListCollection(env, SELLERS_COLLECTION, 200),
    fsListCollection(env, ORDER_ITEMS_COLLECTION, 500),
  ]);

  const statsMap = new Map<
    string,
    {
      ordersCount: number;
      grossSales: number;
      totalCommission: number;
      netPayable: number;
      pendingSettlement: number;
      paidSettlement: number;
    }
  >();

  for (const d of orderItemsDocs) {
    const item = mapOrderItemDoc(d.id, d.data);
    if (!item.sellerId || item.fulfillmentStatus === 'Cancelled') continue;
    const prev = statsMap.get(item.sellerId) ?? {
      ordersCount: 0,
      grossSales: 0,
      totalCommission: 0,
      netPayable: 0,
      pendingSettlement: 0,
      paidSettlement: 0,
    };
    const netAfterSubsidy = Math.max(
      0,
      item.netPayable - item.sellerDeliverySubsidy,
    );
    prev.ordersCount += 1;
    prev.grossSales += item.grossAmount;
    prev.totalCommission += item.commissionAmount;
    prev.netPayable += netAfterSubsidy;
    if (item.settlementStatus === 'paid') prev.paidSettlement += netAfterSubsidy;
    else prev.pendingSettlement += netAfterSubsidy;
    statsMap.set(item.sellerId, prev);
  }

  const sellers = sellersDocs.map((d) => {
    const profile = mapSellerDoc(d.id, d.data);
    const stats = statsMap.get(profile.sellerId) ?? {
      ordersCount: 0,
      grossSales: 0,
      totalCommission: 0,
      netPayable: 0,
      pendingSettlement: 0,
      paidSettlement: 0,
    };
    return {...profile, stats};
  });

  sellers.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return sellers;
}

export async function updateSellerStatusAdmin(
  env: PagesEnv,
  sellerId: string,
  accountStatus: SellerAccountStatus,
): Promise<SellerPublicProfile> {
  const existing = await getSellerProfileById(env, sellerId);
  if (!existing) throw new Error('NOT_FOUND');
  const nextStatus: SellerAccountStatus =
    accountStatus === 'suspended' ? 'suspended' : 'active';
  await fsUpdateDoc(env, SELLERS_COLLECTION, sellerId, {
    accountStatus: nextStatus,
    updatedAt: new Date().toISOString(),
  });
  return {...existing, accountStatus: nextStatus};
}

export async function listAllOrderItemsAdmin(
  env: PagesEnv,
): Promise<OrderItemRecord[]> {
  const docs = await fsListCollection(env, ORDER_ITEMS_COLLECTION, 500);
  const items = docs.map((d) => mapOrderItemDoc(d.id, d.data));
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function markOrderItemSettlementPaidAdmin(
  env: PagesEnv,
  orderItemId: string,
): Promise<OrderItemRecord> {
  const docSnap = await fsGetDoc(env, ORDER_ITEMS_COLLECTION, orderItemId);
  if (!docSnap) throw new Error('NOT_FOUND');
  const existing = mapOrderItemDoc(docSnap.id, docSnap.data);
  if (existing.settlementStatus === 'paid') return existing;
  const now = new Date().toISOString();
  const netAfterSubsidy = Math.max(
    0,
    existing.netPayable - existing.sellerDeliverySubsidy,
  );

  await fsUpdateDoc(env, ORDER_ITEMS_COLLECTION, orderItemId, {
    paymentStatus: 'cod_confirmed',
    settlementStatus: 'paid',
    updatedAt: now,
  });

  await fsAddDoc(env, TRANSACTIONS_COLLECTION, {
    type: 'settlement_paid',
    sellerId: existing.sellerId,
    orderId: existing.orderId,
    orderItemId: existing.id,
    orderNumber: existing.orderNumber,
    amount: netAfterSubsidy,
    direction: 'credit',
    commissionRateSnapshot: existing.commissionRateSnapshot,
    settlementStatus: 'paid',
    note: `Settlement paid for ${existing.orderNumber}`,
    createdAt: now,
  });

  return {
    ...existing,
    paymentStatus: 'cod_confirmed',
    settlementStatus: 'paid',
    updatedAt: now,
  };
}

export async function cancelOrderItemAdmin(
  env: PagesEnv,
  orderItemId: string,
): Promise<OrderItemRecord> {
  const docSnap = await fsGetDoc(env, ORDER_ITEMS_COLLECTION, orderItemId);
  if (!docSnap) throw new Error('NOT_FOUND');
  const existing = mapOrderItemDoc(docSnap.id, docSnap.data);
  if (existing.fulfillmentStatus === 'Cancelled') return existing;
  const now = new Date().toISOString();
  const nextHistory: StatusHistoryEntry[] = [
    ...existing.statusHistory,
    {status: 'Cancelled', at: now, by: 'admin'},
  ];

  await fsUpdateDoc(env, ORDER_ITEMS_COLLECTION, orderItemId, {
    fulfillmentStatus: 'Cancelled',
    settlementStatus: 'adjusted',
    statusHistory: nextHistory,
    updatedAt: now,
  });

  await fsAddDoc(env, TRANSACTIONS_COLLECTION, {
    type: 'cancellation_adjustment',
    sellerId: existing.sellerId,
    orderId: existing.orderId,
    orderItemId: existing.id,
    orderNumber: existing.orderNumber,
    amount: existing.netPayable,
    direction: 'debit',
    commissionRateSnapshot: existing.commissionRateSnapshot,
    settlementStatus: 'adjusted',
    note: `Cancellation adjustment for ${existing.orderNumber}`,
    createdAt: now,
  });

  if (existing.orderId) {
    try {
      await fsUpdateDoc(env, ORDERS_COLLECTION, existing.orderId, {
        status: 'Cancelled',
      });
    } catch {
      // Ignore if legacy doc missing
    }
  }

  return {
    ...existing,
    fulfillmentStatus: 'Cancelled',
    settlementStatus: 'adjusted',
    statusHistory: nextHistory,
    updatedAt: now,
  };
}
