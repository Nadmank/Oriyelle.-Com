import crypto from 'node:crypto';
import type {Request, Response} from 'express';
import {initializeApp, getApps, getApp} from 'firebase/app';
import {
  addDoc,
  collection,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  computeAuthoritativeCouponBreakdown,
  resolvePartnerCoupon,
  type CanonicalCouponCode,
  type CouponOwnerName,
  type CouponPricingBreakdown,
} from './couponService.ts';
import {
  DEFAULT_FALLBACK_DELIVERY_CHARGE,
  resolveDeliveryChargeByAddress,
} from '../src/utils/deliveryRuleMatcher.ts';

const firebaseConfig = {
  apiKey:
    process.env.ORIYELLE_FIREBASE_API_KEY ||
    'AIzaSyBvF4oCNdGC-ovAWwFGEwQsdO3p2AA93DY',
  authDomain: process.env.ORIYELLE_FIREBASE_AUTH_DOMAIN || 'firebaseapp.com',
  projectId: process.env.ORIYELLE_FIREBASE_PROJECT_ID || 'cakefest-1af5c',
  storageBucket:
    process.env.ORIYELLE_FIREBASE_STORAGE_BUCKET ||
    'cakefest-1af5c.firebasestorage.app',
  messagingSenderId:
    process.env.ORIYELLE_FIREBASE_MESSAGING_SENDER_ID || '527092804760',
  appId:
    process.env.ORIYELLE_FIREBASE_APP_ID ||
    '1:527092804760:web:966a6f389d6ffdda7274ed',
};

const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
function createNodeFirestore() {
  try {
    return initializeFirestore(firebaseApp, {
      experimentalForceLongPolling: true,
    });
  } catch {
    return getFirestore(firebaseApp);
  }
}
export const db = createNodeFirestore();

export interface SafeDocSnapshot {
  id: string;
  exists: () => boolean;
  data: () => Record<string, unknown> | undefined;
}

function decodeFirestoreRestValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as {values?: unknown[]} | undefined)?.values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as {fields?: Record<string, unknown>} | undefined)
      ?.fields;
    return fields ? decodeFirestoreRestFields(fields) : {};
  }
  return undefined;
}

function decodeFirestoreRestFields(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, rawVal] of Object.entries(fields)) {
    const decoded = decodeFirestoreRestValue(rawVal);
    if (decoded !== undefined) {
      out[k] = decoded;
    }
  }
  return out;
}

async function fetchFirestoreDocViaRest(
  collectionName: string,
  id: string,
): Promise<SafeDocSnapshot | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId,
  )}/databases/(default)/documents/${encodeURIComponent(
    collectionName,
  )}/${encodeURIComponent(id)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetch(url, {method: 'GET'});
  if (res.status === 404) {
    return {id, exists: () => false, data: () => undefined};
  }
  if (!res.ok) {
    const bodySnippet = (await res.text().catch(() => '')).slice(0, 300);
    throw new Error(
      `Firestore REST GET failed (HTTP ${res.status}, project=${firebaseConfig.projectId}): ${bodySnippet}`,
    );
  }
  const json = (await res.json()) as {fields?: Record<string, unknown>};
  const parsed = json.fields ? decodeFirestoreRestFields(json.fields) : {};
  return {
    id,
    exists: () => true,
    data: () => parsed,
  };
}

export async function getDocSafe(
  collectionName: string,
  id: string,
): Promise<SafeDocSnapshot | null> {
  if (!id) return null;
  try {
    const snap = await getDocFromServer(doc(db, collectionName, id));
    return {
      id: snap.id,
      exists: () => snap.exists(),
      data: () => snap.data() as Record<string, unknown> | undefined,
    };
  } catch (sdkErr) {
    try {
      return await fetchFirestoreDocViaRest(collectionName, id);
    } catch (restErr) {
      const sdkMsg = sdkErr instanceof Error ? sdkErr.message : String(sdkErr);
      const restMsg =
        restErr instanceof Error ? restErr.message : String(restErr);
      throw new Error(`Firestore read failed (${sdkMsg} | REST: ${restMsg})`);
    }
  }
}

export const SELLERS_COLLECTION = 'sellers';
export const CLOTHING_COLLECTION = 'clothing';
export const ORDERS_COLLECTION = 'orders';
export const ORDER_ITEMS_COLLECTION = 'orderItems';
export const TRANSACTIONS_COLLECTION = 'transactions';
export const SETTINGS_COLLECTION = 'platformSettings';
export const MARKETPLACE_SETTINGS_DOC = 'marketplace';
export const COUPONS_COLLECTION = 'coupons';
export const INVENTORY_LOGS_COLLECTION = 'inventoryLogs';
export const ADMIN_AUDIT_LOGS_COLLECTION = 'adminAuditLogs';

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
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
export type SellerApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ProductApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface DeliveryZoneSetting {
  id: string;
  labelBn: string;
  labelEn: string;
  keywords?: string;
  charge: number;
  etaBn: string;
  etaEn: string;
  active: boolean;
}

export const DEFAULT_DELIVERY_ZONES: DeliveryZoneSetting[] = [
  {
    id: 'joydebpur_0_3',
    labelBn: 'জয়দেবপুর / শিববাড়ী / রাজবাড়ী (০–৩ কিমি)',
    labelEn: 'Joydebpur / Shib Bari (0–3 km)',
    charge: 40,
    etaBn: 'একই দিনে / ২৪ ঘন্টা',
    etaEn: 'Same day / 24h',
    active: true,
  },
  {
    id: 'chowrasta_3_8',
    labelBn: 'গাজীপুর চৌরাস্তা / বোর্ডবাজার / সালনা (৩–৮ কিমি)',
    labelEn: 'Chowrasta / Boardbazar (3–8 km)',
    charge: 60,
    etaBn: '২৪–৪৮ ঘন্টা',
    etaEn: '24–48h',
    active: true,
  },
  {
    id: 'tongi_8_15',
    labelBn: 'টঙ্গী / কোনাবাড়ী / কাশিমপুর (৮–১৫ কিমি)',
    labelEn: 'Tongi / Konabari (8–15 km)',
    charge: 80,
    etaBn: '২৪–৪৮ ঘন্টা',
    etaEn: '24–48h',
    active: true,
  },
  {
    id: 'sreepur_15_plus',
    labelBn: 'শ্রীপুর / কালিয়াকৈর / কাপাসিয়া / কালীগঞ্জ (১৫+ কিমি)',
    labelEn: 'Sreepur / Kaliakoir / Outside (15+ km)',
    charge: 100,
    etaBn: '২–৩ দিন',
    etaEn: '2–3 days',
    active: true,
  },
];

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
  approvalStatus: SellerApprovalStatus;
  reviewNote?: string;
  reviewedAt?: string;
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
  deliveryZones: DeliveryZoneSetting[];
  defaultDeliveryCharge: number;
  freeDeliveryThreshold: number;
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
  approvalStatus: ProductApprovalStatus;
  stockQuantity: number | null;
  soldCount?: number;
  reviewNote?: string;
  reviewedAt?: string;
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

// =========================================================================
// Phone & Input Validation Utilities
// =========================================================================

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

function toIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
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

export function roundMoney(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

// Integer-paisa arithmetic helpers to avoid floating-point drift on monetary values
export function toPaisa(taka: number): number {
  return Math.round((Number.isFinite(taka) ? taka : 0) * 100);
}

export function roundTakaFromPaisa(paisa: number): number {
  return Math.round((Number.isFinite(paisa) ? paisa : 0) / 100);
}

export function rateToBps(rate: number): number {
  const safe = Number.isFinite(rate) ? rate : DEFAULT_COMMISSION_RATE;
  return Math.round(Math.min(MAX_COMMISSION_RATE, Math.max(MIN_COMMISSION_RATE, safe)) * 10000);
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

/**
 * Supports BOTH quick 4-digit numeric PINs (new mobile-first default)
 * and legacy/existing 6+ character passwords so no existing seller is locked out.
 */
export function isValidSellerSecret(secret: string): boolean {
  const trimmed = secret.trim();
  if (/^\d{4}$/.test(trimmed)) return true;
  return trimmed.length >= 6;
}

// =========================================================================
// Password Hashing (scrypt + random per-user salt + timingSafeEqual)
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

export function signToken(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken<T extends {exp: number}>(token: string): T | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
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

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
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

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto.includes('https')) return true;
  if (req.secure) return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return host.endsWith('.run.app') || host.endsWith('.vercel.app');
}

export function buildCookieHeader(
  name: string,
  value: string,
  req: Request,
  maxAgeSec: number,
): string {
  const base = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Max-Age=${maxAgeSec}`;
  if (isHttpsRequest(req)) {
    return `${base}; SameSite=None; Secure; Partitioned`;
  }
  return `${base}; SameSite=Lax`;
}

export function appendSetCookie(res: Response, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

export function setSellerSessionCookie(
  req: Request,
  res: Response,
  sellerId: string,
): void {
  const now = Date.now();
  const payload: SellerSessionPayload = {
    role: 'seller',
    sellerId,
    iat: now,
    exp: now + SESSION_MAX_AGE_SEC * 1000,
  };
  const token = signToken(payload);
  appendSetCookie(
    res,
    buildCookieHeader(SELLER_COOKIE_NAME, token, req, SESSION_MAX_AGE_SEC),
  );
}

export function clearSellerSessionCookie(req: Request, res: Response): void {
  appendSetCookie(res, buildCookieHeader(SELLER_COOKIE_NAME, '', req, 0));
}

export function readSellerSession(req: Request): SellerSessionPayload | null {
  const cookies = parseCookies(req);
  const raw = cookies[SELLER_COOKIE_NAME];
  if (!raw) return null;
  const parsed = verifyToken<SellerSessionPayload>(raw);
  if (!parsed || parsed.role !== 'seller' || !parsed.sellerId) return null;
  return parsed;
}

export function setAdminSessionCookie(req: Request, res: Response): void {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    role: 'admin',
    iat: now,
    exp: now + SESSION_MAX_AGE_SEC * 1000,
  };
  const token = signToken(payload);
  appendSetCookie(
    res,
    buildCookieHeader(ADMIN_COOKIE_NAME, token, req, SESSION_MAX_AGE_SEC),
  );
}

export function clearAdminSessionCookie(req: Request, res: Response): void {
  appendSetCookie(res, buildCookieHeader(ADMIN_COOKIE_NAME, '', req, 0));
}

export function readAdminSession(req: Request): AdminSessionPayload | null {
  const cookies = parseCookies(req);
  const raw = cookies[ADMIN_COOKIE_NAME];
  if (!raw) return null;
  const parsed = verifyToken<AdminSessionPayload>(raw);
  if (!parsed || parsed.role !== 'admin') return null;
  return parsed;
}

export function verifyCsrfRequest(req: Request): boolean {
  const xRequestedWith = String(req.headers['x-requested-with'] || '');
  if (xRequestedWith.length > 0) return true;
  const origin = String(req.headers.origin || '');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(
      req.headers['x-forwarded-host'] || req.headers.host || '',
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
// Marketplace Settings (Commission Rate 10% - 15% & Categories)
// =========================================================================

export async function getMarketplaceSettings(): Promise<MarketplaceSettings> {
  try {
    const snap = await getDoc(
      doc(db, SETTINGS_COLLECTION, MARKETPLACE_SETTINGS_DOC),
    );
    if (!snap.exists()) {
      return {
        commissionRate: DEFAULT_COMMISSION_RATE,
        customCategories: [],
        deliveryZones: DEFAULT_DELIVERY_ZONES,
        defaultDeliveryCharge: DEFAULT_FALLBACK_DELIVERY_CHARGE,
        freeDeliveryThreshold: 0,
        updatedAt: new Date().toISOString(),
      };
    }
    const data = snap.data() as Record<string, unknown>;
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
    const deliveryZones = Array.isArray(data.deliveryZones)
      ? data.deliveryZones
          .filter((z): z is Record<string, unknown> => Boolean(z && typeof z === 'object'))
          .map((z, idx) => ({
            id: typeof z.id === 'string' && z.id.trim() ? z.id.trim() : `zone_${idx + 1}`,
            labelBn: typeof z.labelBn === 'string' ? z.labelBn.trim() : 'এলাকা',
            labelEn: typeof z.labelEn === 'string' ? z.labelEn.trim() : 'Zone',
            ...(typeof z.keywords === 'string' && z.keywords.trim()
              ? {keywords: z.keywords.trim().slice(0, 300)}
              : {}),
            charge: Math.max(0, Math.min(2000, roundMoney(Number(z.charge) || 0))),
            etaBn: typeof z.etaBn === 'string' ? z.etaBn.trim() : '২৪–৪৮ ঘন্টা',
            etaEn: typeof z.etaEn === 'string' ? z.etaEn.trim() : '24–48h',
            active: z.active !== false,
          }))
      : DEFAULT_DELIVERY_ZONES;
    const rawDefaultCharge = Number(data.defaultDeliveryCharge);
    const defaultDeliveryCharge =
      Number.isFinite(rawDefaultCharge) && rawDefaultCharge >= 0
        ? Math.min(2000, roundMoney(rawDefaultCharge))
        : DEFAULT_FALLBACK_DELIVERY_CHARGE;
    const rawThreshold = Number(data.freeDeliveryThreshold);
    const freeDeliveryThreshold =
      Number.isFinite(rawThreshold) && rawThreshold > 0
        ? roundMoney(rawThreshold)
        : 0;
    return {
      commissionRate: Math.round(commissionRate * 1000) / 1000,
      customCategories,
      deliveryZones,
      defaultDeliveryCharge,
      freeDeliveryThreshold,
      updatedAt: toIso(data.updatedAt),
    };
  } catch {
    return {
      commissionRate: DEFAULT_COMMISSION_RATE,
      customCategories: [],
      deliveryZones: DEFAULT_DELIVERY_ZONES,
      defaultDeliveryCharge: DEFAULT_FALLBACK_DELIVERY_CHARGE,
      freeDeliveryThreshold: 0,
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function updateMarketplaceSettings(input: {
  commissionRate?: number;
  addCategory?: string;
  removeCategory?: string;
  deliveryZones?: DeliveryZoneSetting[];
  defaultDeliveryCharge?: number;
  freeDeliveryThreshold?: number;
}): Promise<MarketplaceSettings> {
  const current = await getMarketplaceSettings();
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

  let nextDeliveryZones = current.deliveryZones;
  if (Array.isArray(input.deliveryZones)) {
    nextDeliveryZones = input.deliveryZones.slice(0, 100).map((z, idx) => {
      const labelBn =
        typeof z.labelBn === 'string' && z.labelBn.trim()
          ? z.labelBn.trim().slice(0, 160)
          : `এলাকা ${idx + 1}`;
      const labelEn =
        typeof z.labelEn === 'string' && z.labelEn.trim()
          ? z.labelEn.trim().slice(0, 160)
          : labelBn;
      const keywords =
        typeof z.keywords === 'string' && z.keywords.trim()
          ? z.keywords.trim().slice(0, 300)
          : undefined;
      return {
        id:
          typeof z.id === 'string' && z.id.trim()
            ? z.id.trim().slice(0, 60)
            : `rule_${Date.now()}_${idx + 1}`,
        labelBn,
        labelEn,
        ...(keywords ? {keywords} : {}),
        charge: Math.max(0, Math.min(2000, roundMoney(Number(z.charge) || 0))),
        etaBn:
          typeof z.etaBn === 'string'
            ? z.etaBn.trim().slice(0, 60)
            : '',
        etaEn:
          typeof z.etaEn === 'string'
            ? z.etaEn.trim().slice(0, 60)
            : '',
        active: z.active !== false,
      };
    });
  }

  const nextDefaultCharge =
    typeof input.defaultDeliveryCharge === 'number' &&
    Number.isFinite(input.defaultDeliveryCharge) &&
    input.defaultDeliveryCharge >= 0
      ? Math.min(2000, roundMoney(input.defaultDeliveryCharge))
      : current.defaultDeliveryCharge;

  const nextThreshold =
    typeof input.freeDeliveryThreshold === 'number' &&
    Number.isFinite(input.freeDeliveryThreshold) &&
    input.freeDeliveryThreshold >= 0
      ? roundMoney(input.freeDeliveryThreshold)
      : current.freeDeliveryThreshold;

  const updatedAt = new Date().toISOString();
  await setDoc(
    doc(db, SETTINGS_COLLECTION, MARKETPLACE_SETTINGS_DOC),
    {
      commissionRate: nextRate,
      customCategories: nextCategories,
      deliveryZones: nextDeliveryZones,
      defaultDeliveryCharge: nextDefaultCharge,
      freeDeliveryThreshold: nextThreshold,
      updatedAt,
    },
    {merge: true},
  );
  return {
    commissionRate: nextRate,
    customCategories: nextCategories,
    deliveryZones: nextDeliveryZones,
    defaultDeliveryCharge: nextDefaultCharge,
    freeDeliveryThreshold: nextThreshold,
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
    approvalStatus:
      data.approvalStatus === 'pending' || data.approvalStatus === 'rejected'
        ? data.approvalStatus
        : 'approved',
    ...(typeof data.reviewNote === 'string' && data.reviewNote.trim()
      ? {reviewNote: data.reviewNote.trim()}
      : {}),
    ...(data.reviewedAt ? {reviewedAt: toIso(data.reviewedAt)} : {}),
    createdAt: toIso(data.createdAt),
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : undefined,
  };
}

export async function registerSellerAccount(input: {
  shopName: string;
  ownerName: string;
  phone: string;
  pickupLocationLabel: string;
  pickupCoords?: GeoCoords;
  pickupLocationSelection?: LocationSelection;
  password: string;
  confirmPassword?: string;
}): Promise<SellerPublicProfile> {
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

  const existingSnap = await getDocs(
    query(
      collection(db, SELLERS_COLLECTION),
      where('phone', '==', normalizedPhone),
      limit(1),
    ),
  );
  if (!existingSnap.empty) {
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
    approvalStatus: 'pending',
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

  const docRef = await addDoc(collection(db, SELLERS_COLLECTION), payload);
  return mapSellerDoc(docRef.id, payload);
}

export async function authenticateSeller(input: {
  phone: string;
  password: string;
}): Promise<SellerPublicProfile> {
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

  const snap = await getDocs(
    query(
      collection(db, SELLERS_COLLECTION),
      where('phone', '==', normalizedPhone),
      limit(1),
    ),
  );

  if (snap.empty) {
    throw new SellerAuthError(
      'এই নম্বরে কোনো মার্চেন্ট অ্যাকাউন্ট নেই। প্রথমে নতুন মার্চেন্ট অ্যাকাউন্ট তৈরি করুন। / No merchant account found for this number. Please create a new account first.',
      'ACCOUNT_NOT_FOUND',
      404,
    );
  }

  const docSnap = snap.docs[0];
  const data = docSnap.data() as Record<string, unknown>;
  const passwordHash =
    typeof data.passwordHash === 'string' ? data.passwordHash : '';

  const candidates =
    asciiPassword !== rawPassword
      ? [asciiPassword, rawPassword]
      : [rawPassword];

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
    const b = Buffer.from(legacyPin, 'utf8');
    const matched = legacyCandidates.find((cand) => {
      const a = Buffer.from(cand, 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!matched) {
      throw new SellerAuthError(
        'আপনার PIN বা পাসওয়ার্ড ভুল হয়েছে। আবার সঠিকটি দিয়ে চেষ্টা করুন। / Your PIN or password is incorrect. Please try again.',
        'INVALID_CREDENTIALS',
        401,
      );
    }
    // Seamlessly upgrade legacy account to scrypt hash and remove plaintext pin
    const upgradedHash = await hashPassword(toEnglishDigits(matched));
    await updateDoc(doc(db, SELLERS_COLLECTION, docSnap.id), {
      passwordHash: upgradedHash,
      pin: '',
      accountStatus:
        data.accountStatus === 'suspended' ? 'suspended' : 'active',
      updatedAt: new Date().toISOString(),
    });
  }

  if (data.accountStatus === 'suspended') {
    throw new SellerAuthError(
      'আপনার মার্চেন্ট অ্যাকাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন। / Your merchant account is suspended.',
      'ACCOUNT_SUSPENDED',
      403,
    );
  }

  return mapSellerDoc(docSnap.id, data);
}

export async function getSellerProfileById(
  sellerId: string,
): Promise<SellerPublicProfile | null> {
  if (!sellerId) return null;
  const snap = await getDoc(doc(db, SELLERS_COLLECTION, sellerId));
  if (!snap.exists()) return null;
  return mapSellerDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function updateSellerProfile(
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
  const docRef = doc(db, SELLERS_COLLECTION, sellerId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) {
    throw new Error('মার্চেন্ট অ্যাকাউন্ট পাওয়া যায়নি। / Merchant account not found.');
  }
  const rawData = snap.data() as Record<string, unknown>;
  const existing = mapSellerDoc(snap.id, rawData);

  const patch: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  // Sensitive change: Updating WhatsApp login number requires current PIN/password verification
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
          const b = Buffer.from(legacyPin, 'utf8');
          verified = pinCandidates.some((cand) => {
            const a = Buffer.from(cand, 'utf8');
            return a.length === b.length && crypto.timingSafeEqual(a, b);
          });
        }
      }
      if (!verified) {
        throw new Error(
          'বর্তমান PIN / পাসওয়ার্ড সঠিক নয়। / Current PIN/password is incorrect.',
        );
      }

      const dupSnap = await getDocs(
        query(
          collection(db, SELLERS_COLLECTION),
          where('phone', '==', nextPhone),
          limit(2),
        ),
      );
      const conflict = dupSnap.docs.find((d) => d.id !== sellerId);
      if (conflict) {
        throw new Error(
          'এই মোবাইল নম্বরটি অন্য একটি মার্চেন্ট অ্যাকাউন্টে ব্যবহৃত হচ্ছে। / This number is already registered to another merchant.',
        );
      }
      patch.phone = nextPhone;
    }
  }

  if (typeof input.shopName === 'string' && input.shopName.trim()) {
    patch.shopName = input.shopName.trim().slice(0, 80);
  }
  if (typeof input.ownerName === 'string' && input.ownerName.trim()) {
    patch.ownerName = input.ownerName.trim().slice(0, 80);
    patch.sellerName = patch.ownerName;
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

  await updateDoc(docRef, patch);
  const updated = await getSellerProfileById(sellerId);
  return updated!;
}

// =========================================================================
// Seller Products (Strict sellerId Isolation + Soft-Delete/Archive)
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
    approvalStatus:
      data.approvalStatus === 'pending' || data.approvalStatus === 'rejected'
        ? data.approvalStatus
        : 'approved',
    stockQuantity:
      typeof data.stockQuantity === 'number' &&
      Number.isFinite(data.stockQuantity) &&
      data.stockQuantity >= 0
        ? Math.round(data.stockQuantity)
        : null,
    soldCount:
      typeof data.soldCount === 'number' && Number.isFinite(data.soldCount)
        ? Math.max(0, Math.round(data.soldCount))
        : undefined,
    ...(typeof data.reviewNote === 'string' && data.reviewNote.trim()
      ? {reviewNote: data.reviewNote.trim()}
      : {}),
    ...(data.reviewedAt ? {reviewedAt: toIso(data.reviewedAt)} : {}),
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

export async function listSellerProducts(
  sellerId: string,
): Promise<SellerProductRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, CLOTHING_COLLECTION),
      where('sellerId', '==', sellerId),
    ),
  );
  const items = snap.docs
    .filter((d) => {
      const data = d.data() as Record<string, unknown>;
      return data.__isMetaConfig !== true;
    })
    .map((d) =>
      mapProductDoc(d.id, d.data() as Record<string, unknown>, sellerId),
    );
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function getSellerProductById(
  sellerId: string,
  productId: string,
): Promise<SellerProductRecord | null> {
  const snap = await getDoc(doc(db, CLOTHING_COLLECTION, productId));
  if (!snap.exists()) return null;
  const data = snap.data() as Record<string, unknown>;
  if (data.sellerId !== sellerId) {
    throw new Error('FORBIDDEN');
  }
  return mapProductDoc(snap.id, data, sellerId);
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

export async function createSellerProductServer(
  seller: SellerPublicProfile,
  input: UpsertSellerProductInput,
): Promise<SellerProductRecord> {
  if (seller.accountStatus === 'suspended') {
    throw new Error(
      'আপনার মার্চেন্ট অ্যাকাউন্ট স্থগিত করা হয়েছে। নতুন পণ্য যোগ করা যাবে না। / Your account is suspended.',
    );
  }
  if (seller.approvalStatus === 'pending') {
    throw new Error(
      'আপনার মার্চেন্ট অ্যাকাউন্টটি অ্যাডমিন অনুমোদনের অপেক্ষায় আছে। অনুমোদনের পর পণ্য পাবলিশ করতে পারবেন। / Your merchant account is pending admin approval.',
    );
  }
  if (seller.approvalStatus === 'rejected') {
    throw new Error(
      'আপনার মার্চেন্ট আবেদনটি অনুমোদিত হয়নি। অ্যাডমিনের সাথে যোগাযোগ করুন। / Your merchant application was rejected.',
    );
  }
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

  // Zero Data-Leak: public catalog stores shopName only (never ownerName/phone/passwordHash)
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
    approvalStatus: 'pending',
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

  const docRef = await addDoc(collection(db, CLOTHING_COLLECTION), docData);
  return mapProductDoc(docRef.id, docData, seller.sellerId);
}

export async function updateSellerProductServer(
  seller: SellerPublicProfile,
  productId: string,
  input: Partial<UpsertSellerProductInput> & {publicationStatus?: 'active' | 'archived'},
): Promise<SellerProductRecord> {
  const existing = await getSellerProductById(seller.sellerId, productId);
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
    if (!clean) {
      throw new Error('পণ্যের নাম ফাঁকা রাখা যাবে না।');
    }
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
    if (Number.isFinite(orig) && orig > nextPrice) {
      patch.originalPrice = orig;
    } else {
      patch.originalPrice = 0;
    }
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

  await updateDoc(doc(db, CLOTHING_COLLECTION, productId), patch);
  const updated = await getSellerProductById(seller.sellerId, productId);
  return updated!;
}

export async function archiveSellerProductServer(
  sellerId: string,
  productId: string,
): Promise<void> {
  const existing = await getSellerProductById(sellerId, productId);
  if (!existing) {
    throw new Error('NOT_FOUND');
  }
  // Soft delete preserves all historical orderItems & financial ledger records
  await updateDoc(doc(db, CLOTHING_COLLECTION, productId), {
    publicationStatus: 'archived',
    availability: 'Out of Stock',
    stockStatus: 'Sold Out',
    updatedAt: new Date().toISOString(),
  });
}

// =========================================================================
// Orders, Split Order Items, Commission Snapshots & Financial Ledger
// =========================================================================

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
      by:
        h.by === 'admin' || h.by === 'system' ? h.by : 'seller',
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
      typeof data.deliveryArea === 'string' ? data.deliveryArea : '',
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

function normalizeFulfillmentStatus(raw: unknown): FulfillmentStatus {
  if (raw === 'Packed' || raw === 'Preparing') return 'Packed';
  if (raw === 'Handed to Rider' || raw === 'Out for Delivery')
    return 'Handed to Rider';
  if (raw === 'Delivered') return 'Delivered';
  if (raw === 'Cancelled') return 'Cancelled';
  return 'Pending';
}

const VALID_SELLER_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> =
  {
    Pending: ['Packed'],
    Packed: ['Handed to Rider'],
    'Handed to Rider': ['Delivered'],
    Delivered: [],
    Cancelled: [],
  };

function mapFulfillmentToLegacyOrderStatus(
  status: FulfillmentStatus,
): 'Pending' | 'Preparing' | 'Out for Delivery' | 'Delivered' | 'Cancelled' {
  if (status === 'Packed') return 'Preparing';
  if (status === 'Handed to Rider') return 'Out for Delivery';
  return status;
}

export interface MarketplaceCheckoutItemInput {
  productId: string;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
  unitPriceOverride?: number;
}

export interface CreateMarketplaceOrderInput {
  items: MarketplaceCheckoutItemInput[];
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
  customerId?: string;
  appliedRewardId?: string;
  rewardSource?: 'first_order' | 'referral_earned';
  deliveryRewardDiscount?: number;
  idempotencyKey?: string;
}

const CATALOG_META_DOC_ID = '__meta_catalog_settings__';

interface AuthoritativeOfferSettings {
  enabled: boolean;
  minItems: number;
  mode: 'manual' | 'fixed' | 'percent';
  value: number;
}

async function getAuthoritativeOfferSettings(): Promise<AuthoritativeOfferSettings> {
  try {
    const snap = await getDocSafe(CLOTHING_COLLECTION, CATALOG_META_DOC_ID);
    if (!snap || !snap.exists()) {
      return {enabled: true, minItems: 2, mode: 'manual', value: 0};
    }
    const raw = (snap.data() as Record<string, unknown>)?.offerSettings as
      | Record<string, unknown>
      | undefined;
    if (!raw) {
      return {enabled: true, minItems: 2, mode: 'manual', value: 0};
    }
    const mode =
      raw.mode === 'fixed' || raw.mode === 'percent' ? raw.mode : 'manual';
    return {
      enabled: raw.enabled !== false,
      minItems: Math.max(1, Math.round(Number(raw.minItems) || 2)),
      mode,
      value: Math.max(0, Number(raw.value) || 0),
    };
  } catch {
    return {enabled: true, minItems: 2, mode: 'manual', value: 0};
  }
}

export async function previewCouponCheckoutServer(input: {
  couponCode: string;
  items: MarketplaceCheckoutItemInput[];
  applyWinterOffer?: boolean;
}): Promise<
  | {
      valid: false;
      error: string;
    }
  | {
      valid: true;
      canonicalCode: CanonicalCouponCode;
      owner: CouponOwnerName;
      breakdown: CouponPricingBreakdown;
    }
> {
  const resolvedCoupon = resolvePartnerCoupon(input.couponCode);
  if (!resolvedCoupon.valid || !resolvedCoupon.canonicalCode || !resolvedCoupon.owner) {
    return {
      valid: false,
      error: 'কুপন কোডটি সঠিক নয়। অনুগ্রহ করে অনুমোদিত কোড দিন।',
    };
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return {
      valid: false,
      error: 'কুপন প্রয়োগ করতে অন্তত ১টি পণ্য থাকতে হবে।',
    };
  }

  const lines: Array<{
    originalUnitPrice: number;
    sellingUnitPrice: number;
    quantity: number;
  }> = [];
  let totalQty = 0;
  let totalSellingSubtotal = 0;

  for (const line of input.items) {
    const qty = Math.max(1, roundMoney(Number(line.quantity) || 1));
    const productSnap = await getDocSafe(
      CLOTHING_COLLECTION,
      String(line.productId || ''),
    );
    if (!productSnap || !productSnap.exists()) {
      return {
        valid: false,
        error: 'পণ্যটি স্টোরে পাওয়া যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।',
      };
    }
    const pData = productSnap.data() as Record<string, unknown>;
    const baseSelling = Math.max(0, roundMoney(Number(pData.price) || 0));
    const rawOriginal = Number(pData.originalPrice);
    const baseOriginal =
      Number.isFinite(rawOriginal) && rawOriginal > baseSelling
        ? roundMoney(rawOriginal)
        : baseSelling;
    const yards =
      typeof line.selectedYards === 'number' &&
      Number.isFinite(line.selectedYards) &&
      line.selectedYards > 0
        ? line.selectedYards
        : undefined;
    const isYardage = pData.category === 'থান/গজ কাপড়';
    const sellingUnitPrice =
      isYardage && yards ? roundMoney(baseSelling * yards) : baseSelling;
    const originalUnitPrice =
      isYardage && yards ? roundMoney(baseOriginal * yards) : baseOriginal;

    lines.push({
      originalUnitPrice,
      sellingUnitPrice,
      quantity: qty,
    });
    totalQty += qty;
    totalSellingSubtotal += sellingUnitPrice * qty;
  }

  let offerDiscount = 0;
  if (input.applyWinterOffer) {
    const offerSettings = await getAuthoritativeOfferSettings();
    if (offerSettings.enabled && totalQty >= offerSettings.minItems) {
      if (offerSettings.mode === 'fixed') {
        offerDiscount = Math.min(
          roundMoney(offerSettings.value),
          totalSellingSubtotal,
        );
      } else if (offerSettings.mode === 'percent') {
        const pct = Math.min(90, Math.max(0, offerSettings.value));
        offerDiscount = Math.round((totalSellingSubtotal * pct) / 100);
      }
    }
  }

  const breakdown = computeAuthoritativeCouponBreakdown({
    lines,
    existingOfferDiscount: offerDiscount,
    couponApplied: true,
  });

  return {
    valid: true,
    canonicalCode: resolvedCoupon.canonicalCode,
    owner: resolvedCoupon.owner,
    breakdown,
  };
}

export async function createMarketplaceOrdersServer(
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

  const settings = await getMarketplaceSettings();
  const rate = settings.commissionRate;
  const now = new Date().toISOString();

  // Order idempotency check (prevents duplicate orders on double-tap / slow network retry)
  const cleanIdempotencyKey =
    typeof input.idempotencyKey === 'string'
      ? input.idempotencyKey.trim().slice(0, 80)
      : '';
  if (cleanIdempotencyKey) {
    try {
      const existingByKey = await getDocs(
        query(
          collection(db, ORDERS_COLLECTION),
          where('idempotencyKey', '==', cleanIdempotencyKey),
          limit(10),
        ),
      );
      if (!existingByKey.empty) {
        return existingByKey.docs.map((d) => ({id: d.id, ...d.data()}));
      }
    } catch {
      // Proceed safely if query fails on unindexed field
    }
  }

  const rawCouponInput =
    typeof input.couponCode === 'string' ? input.couponCode.trim() : '';
  const resolvedCoupon = rawCouponInput
    ? resolvePartnerCoupon(rawCouponInput)
    : null;
  let customCoupon: {
    id: string;
    code: string;
    type: 'fixed' | 'percent';
    value: number;
    minOrderAmount: number;
    maxDiscountAmount?: number;
    usageLimit?: number;
    perCustomerLimit?: number;
    usedCount: number;
  } | null = null;

  if (rawCouponInput && (!resolvedCoupon || !resolvedCoupon.valid)) {
    const normalizedUpper = rawCouponInput.toUpperCase();
    const couponSnap = await getDocs(
      query(
        collection(db, COUPONS_COLLECTION),
        where('code', '==', normalizedUpper),
        limit(1),
      ),
    );
    if (couponSnap.empty) {
      throw new Error('অবৈধ কুপন কোড। অনুগ্রহ করে সঠিক কুপন কোড ব্যবহার করুন।');
    }
    const cDoc = couponSnap.docs[0];
    const cData = cDoc.data() as Record<string, unknown>;
    if (cData.active === false) {
      throw new Error('এই কুপন কোডটি বর্তমানে বন্ধ রয়েছে।');
    }
    const startsAt = typeof cData.startsAt === 'string' ? Date.parse(cData.startsAt) : NaN;
    const expiresAt = typeof cData.expiresAt === 'string' ? Date.parse(cData.expiresAt) : NaN;
    const nowMs = Date.now();
    if (Number.isFinite(startsAt) && nowMs < startsAt) {
      throw new Error('এই কুপন কোডটি এখনো চালু হয়নি।');
    }
    if (Number.isFinite(expiresAt) && nowMs > expiresAt) {
      throw new Error('এই কুপন কোডটির মেয়াদ শেষ হয়ে গেছে।');
    }
    const usageLimit = Number(cData.usageLimit);
    const usedCount = Math.max(0, Number(cData.usedCount) || 0);
    if (Number.isFinite(usageLimit) && usageLimit > 0 && usedCount >= usageLimit) {
      throw new Error('এই কুপন কোডটির ব্যবহারের সীমা শেষ হয়ে গেছে।');
    }
    const perCustomerLimit = Number(cData.perCustomerLimit);
    if (Number.isFinite(perCustomerLimit) && perCustomerLimit > 0) {
      try {
        const custOrders = await getDocs(
          query(
            collection(db, ORDERS_COLLECTION),
            where('phoneNumber', '==', phoneNumber),
            limit(50),
          ),
        );
        const usedByCustomer = custOrders.docs.filter((d) => {
          const od = d.data() as Record<string, unknown>;
          return (
            String(od.couponCodeApplied || '').toUpperCase() === normalizedUpper &&
            od.status !== 'Cancelled'
          );
        }).length;
        if (usedByCustomer >= perCustomerLimit) {
          throw new Error('আপনি এই কুপন কোডটি সর্বোচ্চ যতবার ব্যবহার করা যায় ততবার ব্যবহার করেছেন।');
        }
      } catch (e) {
        if (e instanceof Error && e.message.includes('সর্বোচ্চ')) throw e;
      }
    }
    customCoupon = {
      id: cDoc.id,
      code: normalizedUpper,
      type: cData.type === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(0, Number(cData.value) || 0),
      minOrderAmount: Math.max(0, Number(cData.minOrderAmount) || 0),
      maxDiscountAmount:
        Number.isFinite(Number(cData.maxDiscountAmount)) && Number(cData.maxDiscountAmount) > 0
          ? Number(cData.maxDiscountAmount)
          : undefined,
      usageLimit: Number.isFinite(usageLimit) && usageLimit > 0 ? usageLimit : undefined,
      perCustomerLimit:
        Number.isFinite(perCustomerLimit) && perCustomerLimit > 0
          ? perCustomerLimit
          : undefined,
      usedCount,
    };
  }

  // Resolve authoritative product data from Firestore (never trust client price/sellerId/freeDelivery flag)
  const resolvedLines: Array<{
    productId: string;
    name: string;
    imageUrl: string;
    sellerId: string;
    shopName: string;
    unitPrice: number;
    originalUnitPrice: number;
    quantity: number;
    selectedSize?: string;
    selectedColor?: string;
    selectedYards?: number;
    grossAmount: number;
    sellerSponsoredFreeDelivery: boolean;
    hasNumericStock: boolean;
  }> = [];

  for (const line of input.items) {
    const qty = Math.max(1, roundMoney(Number(line.quantity) || 1));
    const productSnap = await getDocSafe(
      CLOTHING_COLLECTION,
      String(line.productId || ''),
    );
    if (!productSnap || !productSnap.exists()) {
      throw new Error('একটি পণ্য স্টোরে আর পাওয়া যাচ্ছে না। পেজ রিফ্রেশ করুন।');
    }
    const pData = productSnap.data() as Record<string, unknown>;
    if (
      pData.publicationStatus === 'archived' ||
      pData.approvalStatus === 'pending' ||
      pData.approvalStatus === 'rejected' ||
      pData.availability === 'Out of Stock' ||
      pData.stockStatus === 'Sold Out'
    ) {
      throw new Error(
        `"${String(pData.name || 'পণ্য')}" বর্তমানে অর্ডারের জন্য উপলব্ধ নয়।`,
      );
    }
    const numericStock =
      typeof pData.stockQuantity === 'number' && Number.isFinite(pData.stockQuantity)
        ? Math.max(0, Math.round(pData.stockQuantity))
        : null;
    if (numericStock !== null && numericStock < qty) {
      throw new Error(
        `"${String(pData.name || 'পণ্য')}" এর পর্যাপ্ত স্টক নেই (অবশিষ্ট: ${numericStock})।`,
      );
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
    const rawOriginalPrice = Number(pData.originalPrice);
    const baseOriginalPrice =
      Number.isFinite(rawOriginalPrice) && rawOriginalPrice > basePrice
        ? roundMoney(rawOriginalPrice)
        : basePrice;
    const yards =
      typeof line.selectedYards === 'number' &&
      Number.isFinite(line.selectedYards) &&
      line.selectedYards > 0
        ? line.selectedYards
        : undefined;
    const isYardage = pData.category === 'থান/গজ কাপড়';
    const unitPrice = isYardage && yards ? roundMoney(basePrice * yards) : basePrice;
    const originalUnitPrice =
      isYardage && yards
        ? roundMoney(baseOriginalPrice * yards)
        : baseOriginalPrice;

    resolvedLines.push({
      productId: productSnap.id,
      name: typeof pData.name === 'string' ? pData.name : 'পণ্য',
      imageUrl: typeof pData.imageUrl === 'string' ? pData.imageUrl : '',
      sellerId,
      shopName,
      unitPrice,
      originalUnitPrice,
      quantity: qty,
      selectedSize:
        typeof line.selectedSize === 'string' ? line.selectedSize : undefined,
      selectedColor:
        typeof line.selectedColor === 'string' ? line.selectedColor : undefined,
      selectedYards: yards,
      grossAmount: unitPrice * qty,
      sellerSponsoredFreeDelivery: pData.sellerSponsoredFreeDelivery === true,
      hasNumericStock: numericStock !== null,
    });
  }

  // Group lines by sellerId for multi-seller splitting (no double delivery charging)
  const grouped = new Map<
    string,
    {sellerId: string; shopName: string; lines: typeof resolvedLines}
  >();
  for (const line of resolvedLines) {
    const existing = grouped.get(line.sellerId);
    if (existing) {
      existing.lines.push(line);
    } else {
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
  const resolvedAddressDelivery = resolveDeliveryChargeByAddress({
    address: input.fullAddress || '',
    rules: settings.deliveryZones,
    defaultCharge: settings.defaultDeliveryCharge,
  });
  const serverZoneCharge = resolvedAddressDelivery.charge;
  const resolvedOrderAreaId = resolvedAddressDelivery.matchedRule
    ? resolvedAddressDelivery.matchedRule.id
    : input.deliveryAreaId || 'custom_address';
  const resolvedOrderAreaLabel = resolvedAddressDelivery.matchedRule
    ? resolvedAddressDelivery.matchedRule.labelBn
    : input.deliveryAreaLabel || 'কাস্টম ঠিকানা';
  const totalCartRawSubtotal = resolvedLines.reduce(
    (s, l) => s + l.grossAmount,
    0,
  );
  const totalCartQty = resolvedLines.reduce((s, l) => s + l.quantity, 0);
  const meetsFreeThreshold =
    settings.freeDeliveryThreshold > 0 &&
    totalCartRawSubtotal >= settings.freeDeliveryThreshold;
  const clampedBaseDelivery = meetsFreeThreshold ? 0 : serverZoneCharge;

  // Authoritative Winter Offer + Partner 2% Coupon or Custom Admin Coupon Discount Calculation
  const offerSettings = await getAuthoritativeOfferSettings();
  let authoritativeOfferDiscount = 0;
  if (
    offerSettings.enabled &&
    totalCartQty >= offerSettings.minItems &&
    (input.promoCode === 'WINTER-OFFER' || Number(input.discountAmount) > 0)
  ) {
    if (offerSettings.mode === 'fixed') {
      authoritativeOfferDiscount = Math.min(
        roundMoney(offerSettings.value),
        totalCartRawSubtotal,
      );
    } else if (offerSettings.mode === 'percent') {
      const pct = Math.min(90, Math.max(0, offerSettings.value));
      authoritativeOfferDiscount = Math.round((totalCartRawSubtotal * pct) / 100);
    }
  }

  let customCouponDiscount = 0;
  if (customCoupon) {
    if (totalCartRawSubtotal < customCoupon.minOrderAmount) {
      throw new Error(
        `এই কুপন ব্যবহার করতে ন্যূনতম ৳${customCoupon.minOrderAmount} টাকার অর্ডার করতে হবে।`,
      );
    }
    const baseNet = Math.max(0, totalCartRawSubtotal - authoritativeOfferDiscount);
    if (customCoupon.type === 'fixed') {
      customCouponDiscount = Math.min(baseNet, roundMoney(customCoupon.value));
    } else {
      const pct = Math.min(90, Math.max(0, customCoupon.value));
      const rawPctDiscount = Math.round((baseNet * pct) / 100);
      customCouponDiscount = customCoupon.maxDiscountAmount
        ? Math.min(baseNet, rawPctDiscount, roundMoney(customCoupon.maxDiscountAmount))
        : Math.min(baseNet, rawPctDiscount);
    }
  }

  const baseBreakdown = computeAuthoritativeCouponBreakdown({
    lines: resolvedLines.map((l) => ({
      originalUnitPrice: l.originalUnitPrice,
      sellingUnitPrice: l.unitPrice,
      quantity: l.quantity,
    })),
    existingOfferDiscount: authoritativeOfferDiscount,
    couponApplied: Boolean(resolvedCoupon?.valid),
  });
  const couponBreakdown = customCoupon
    ? {
        ...baseBreakdown,
        couponDiscountPercent: customCoupon.type === 'percent' ? customCoupon.value : 0,
        couponDiscountAmount: customCouponDiscount,
        totalDiscountAmount:
          baseBreakdown.existingDiscountAmount + customCouponDiscount,
        finalProductPayable: Math.max(
          0,
          baseBreakdown.sellingProductTotal -
            authoritativeOfferDiscount -
            customCouponDiscount,
        ),
      }
    : baseBreakdown;

  const totalSellingDeduction =
    authoritativeOfferDiscount + couponBreakdown.couponDiscountAmount;
  let remainingDiscount = Math.min(totalCartRawSubtotal, totalSellingDeduction);
  let remainingCouponDiscount = couponBreakdown.couponDiscountAmount;
  let remainingOfferDiscount = authoritativeOfferDiscount;

  // Delivery Subsidy Separation:
  // If ALL items in the cart offer seller-sponsored free delivery => seller subsidy
  // Else if platform 2+ item free delivery applies => platform subsidy
  // Otherwise customer pays the single Gazipur/GPS fee on group 0 (no double-charge)
  const allSellerFreeDelivery = resolvedLines.every(
    (l) => l.sellerSponsoredFreeDelivery,
  );
  const rewardDiscount =
    input.appliedRewardId && !allSellerFreeDelivery && !input.platformFreeDelivery
      ? Math.min(
          clampedBaseDelivery,
          Math.max(0, roundMoney(Number(input.deliveryRewardDiscount) || clampedBaseDelivery)),
        )
      : 0;
  const customerTotalDelivery =
    allSellerFreeDelivery || input.platformFreeDelivery
      ? 0
      : Math.max(0, clampedBaseDelivery - rewardDiscount);

  const createdOrders: Array<Record<string, unknown>> = [];

  for (let idx = 0; idx < groups.length; idx++) {
    const group = groups[idx];
    const groupSubtotal = group.lines.reduce((s, l) => s + l.grossAmount, 0);
    const groupOriginalTotal = group.lines.reduce(
      (s, l) => s + l.originalUnitPrice * l.quantity,
      0,
    );
    const groupProductDiscount = Math.max(0, groupOriginalTotal - groupSubtotal);
    const groupDiscount =
      totalSellingDeduction <= 0
        ? 0
        : idx === groups.length - 1
          ? remainingDiscount
          : Math.min(
              remainingDiscount,
              Math.round(
                (groupSubtotal / Math.max(1, totalCartRawSubtotal)) *
                  totalSellingDeduction,
              ),
            );
    remainingDiscount -= groupDiscount;

    const groupCouponDiscount =
      couponBreakdown.couponDiscountAmount <= 0
        ? 0
        : idx === groups.length - 1
          ? remainingCouponDiscount
          : Math.min(
              remainingCouponDiscount,
              groupDiscount,
              Math.round(
                (groupOriginalTotal /
                  Math.max(1, couponBreakdown.originalProductTotal)) *
                  couponBreakdown.couponDiscountAmount,
              ),
            );
    remainingCouponDiscount -= groupCouponDiscount;

    const groupOfferDiscount =
      authoritativeOfferDiscount <= 0
        ? 0
        : idx === groups.length - 1
          ? remainingOfferDiscount
          : Math.max(0, groupDiscount - groupCouponDiscount);
    remainingOfferDiscount -= groupOfferDiscount;

    const groupTotalDiscount = groupProductDiscount + groupDiscount;
    const groupExistingDiscount = groupProductDiscount + groupOfferDiscount;
    const groupExistingDiscountPct =
      groupOriginalTotal > 0
        ? Math.round((groupExistingDiscount / groupOriginalTotal) * 1000) / 10
        : 0;
    const groupTotalDiscountPct =
      groupOriginalTotal > 0
        ? Math.round((groupTotalDiscount / groupOriginalTotal) * 1000) / 10
        : 0;

    const groupCustomerDelivery = idx === 0 ? customerTotalDelivery : 0;
    const groupRewardDiscount = idx === 0 ? rewardDiscount : 0;
    const groupSellerDeliverySubsidy =
      idx === 0 && allSellerFreeDelivery ? clampedBaseDelivery : 0;
    const groupPlatformDeliverySubsidy =
      idx === 0 && !allSellerFreeDelivery && (input.platformFreeDelivery || groupRewardDiscount > 0)
        ? groupRewardDiscount > 0
          ? groupRewardDiscount
          : clampedBaseDelivery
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
      deliveryAreaId: resolvedOrderAreaId,
      deliveryArea: resolvedOrderAreaLabel,
      deliveryCharge: groupCustomerDelivery,
      customerDeliveryCharge: groupCustomerDelivery,
      originalDeliveryCharge: idx === 0 ? clampedBaseDelivery : 0,
      ...(groupRewardDiscount > 0
        ? {
            deliveryRewardDiscount: groupRewardDiscount,
            finalDeliveryCharge: groupCustomerDelivery,
            appliedRewardId: input.appliedRewardId,
            rewardSource: input.rewardSource,
          }
        : {}),
      ...(input.customerId ? {customerId: input.customerId} : {}),
      sellerDeliverySubsidy: groupSellerDeliverySubsidy,
      platformDeliverySubsidy: groupPlatformDeliverySubsidy,
      subtotalAmount: groupSubtotal,
      originalProductTotal: groupOriginalTotal,
      ...(groupDiscount > 0 ? {discountAmount: groupDiscount} : {}),
      ...(groupOfferDiscount > 0 && input.promoCode
        ? {promoCode: input.promoCode}
        : {}),
      ...(resolvedCoupon?.valid && resolvedCoupon.canonicalCode
        ? {
            couponCodeApplied: resolvedCoupon.canonicalCode,
            couponInputRaw: resolvedCoupon.rawInput,
            couponOwner: resolvedCoupon.owner,
            couponDiscountPercent: 2,
            couponDiscountAmount: groupCouponDiscount,
            existingDiscountAmount: groupExistingDiscount,
            existingDiscountPercent: groupExistingDiscountPct,
            totalDiscountAmount: groupTotalDiscount,
            totalDiscountPercent: groupTotalDiscountPct,
          }
        : customCoupon
          ? {
              couponCodeApplied: customCoupon.code,
              couponInputRaw: rawCouponInput,
              couponType: 'custom',
              couponDiscountPercent:
                customCoupon.type === 'percent' ? customCoupon.value : 0,
              couponDiscountAmount: groupCouponDiscount,
              existingDiscountAmount: groupExistingDiscount,
              existingDiscountPercent: groupExistingDiscountPct,
              totalDiscountAmount: groupTotalDiscount,
              totalDiscountPercent: groupTotalDiscountPct,
            }
          : {}),
      ...(cleanIdempotencyKey ? {idempotencyKey: cleanIdempotencyKey} : {}),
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

    const orderRef = await addDoc(
      collection(db, ORDERS_COLLECTION),
      orderPayload,
    );
    createdOrders.push({id: orderRef.id, ...orderPayload});

    // Create seller-isolated orderItems + immutable commission snapshots (integer-paisa math)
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

      const orderItemData: Record<string, unknown> = {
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
      };

      const itemRef = await addDoc(
        collection(db, ORDER_ITEMS_COLLECTION),
        orderItemData,
      );

      // Immutable ledger entries
      await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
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

      await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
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
        await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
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

      // Atomic stock decrement & soldCount tracking
      try {
        const prodRef = doc(db, CLOTHING_COLLECTION, line.productId);
        let prevQty: number | null = null;
        let nextQty: number | null = null;
        await runTransaction(db, async (tx) => {
          const pSnap = await tx.get(prodRef);
          if (!pSnap.exists()) return;
          const pData = pSnap.data() as Record<string, unknown>;
          const prevSold = Math.max(0, Number(pData.soldCount) || 0);
          const updatePatch: Record<string, unknown> = {
            soldCount: prevSold + line.quantity,
            updatedAt: now,
          };
          if (
            typeof pData.stockQuantity === 'number' &&
            Number.isFinite(pData.stockQuantity)
          ) {
            prevQty = Math.max(0, Math.round(pData.stockQuantity));
            if (prevQty < line.quantity) {
              throw new Error(
                `"${line.name}" এর পর্যাপ্ত স্টক নেই (অবশিষ্ট: ${prevQty})।`,
              );
            }
            nextQty = prevQty - line.quantity;
            updatePatch.stockQuantity = nextQty;
            if (nextQty <= 0) {
              updatePatch.availability = 'Out of Stock';
              updatePatch.stockStatus = 'Sold Out';
            }
          }
          tx.update(prodRef, updatePatch);
        });
        if (prevQty !== null && nextQty !== null) {
          await addDoc(collection(db, INVENTORY_LOGS_COLLECTION), {
            productId: line.productId,
            productName: line.name,
            delta: -line.quantity,
            previousQty: prevQty,
            nextQty,
            reason: 'order_placed',
            orderId: orderRef.id,
            orderNumber,
            actor: 'system',
            note: `Order placed (${orderNumber})`,
            createdAt: now,
          });
        }
      } catch (stockErr) {
        console.error('Stock decrement warning:', stockErr);
      }
    }
  }

  // Increment custom coupon usage atomically
  if (customCoupon) {
    try {
      const couponRef = doc(db, COUPONS_COLLECTION, customCoupon.id);
      await runTransaction(db, async (tx) => {
        const cSnap = await tx.get(couponRef);
        if (!cSnap.exists()) return;
        const currUsed = Math.max(0, Number(cSnap.data()?.usedCount) || 0);
        tx.update(couponRef, {usedCount: currUsed + 1, updatedAt: now});
      });
    } catch (cErr) {
      console.error('Custom coupon usage increment warning:', cErr);
    }
  }

  return createdOrders;
}

export async function listSellerOrderItems(
  sellerId: string,
): Promise<OrderItemRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, ORDER_ITEMS_COLLECTION),
      where('sellerId', '==', sellerId),
    ),
  );
  const items = snap.docs.map((d) =>
    mapOrderItemDoc(d.id, d.data() as Record<string, unknown>),
  );
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function getSellerPendingOrderCount(
  sellerId: string,
): Promise<number> {
  const snap = await getDocs(
    query(
      collection(db, ORDER_ITEMS_COLLECTION),
      where('sellerId', '==', sellerId),
    ),
  );
  let count = 0;
  for (const d of snap.docs) {
    const data = d.data() as Record<string, unknown>;
    if (normalizeFulfillmentStatus(data.fulfillmentStatus) === 'Pending') {
      count += 1;
    }
  }
  return count;
}

export async function updateSellerOrderItemStatus(
  sellerId: string,
  orderItemId: string,
  nextStatus: FulfillmentStatus,
): Promise<OrderItemRecord> {
  const docRef = doc(db, ORDER_ITEMS_COLLECTION, orderItemId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) {
    throw new Error('NOT_FOUND');
  }
  const existing = mapOrderItemDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  if (existing.sellerId !== sellerId) {
    throw new Error('FORBIDDEN');
  }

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

  // Note: Seller can NEVER mark paymentStatus = 'cod_confirmed' or settlementStatus = 'paid'
  await updateDoc(docRef, {
    fulfillmentStatus: nextStatus,
    statusHistory: nextHistory,
    updatedAt: now,
  });

  if (existing.orderId) {
    try {
      await updateDoc(doc(db, ORDERS_COLLECTION, existing.orderId), {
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
  sellerId: string,
): Promise<TransactionRecord[]> {
  const snap = await getDocs(
    query(
      collection(db, TRANSACTIONS_COLLECTION),
      where('sellerId', '==', sellerId),
    ),
  );
  const records: TransactionRecord[] = snap.docs.map((d) => {
    const data = d.data() as Record<string, unknown>;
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

export async function getSellerDashboardSummary(sellerId: string) {
  const [settings, orderItems, products, transactions] = await Promise.all([
    getMarketplaceSettings(),
    listSellerOrderItems(sellerId),
    listSellerProducts(sellerId),
    listSellerTransactions(sellerId),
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
// Admin Management Helpers (Strictly Separate Permissions)
// =========================================================================

export async function listAllSellersAdmin() {
  const [sellersSnap, orderItemsSnap] = await Promise.all([
    getDocs(query(collection(db, SELLERS_COLLECTION), limit(200))),
    getDocs(query(collection(db, ORDER_ITEMS_COLLECTION), limit(500))),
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

  for (const d of orderItemsSnap.docs) {
    const item = mapOrderItemDoc(d.id, d.data() as Record<string, unknown>);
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
    if (item.settlementStatus === 'paid') {
      prev.paidSettlement += netAfterSubsidy;
    } else {
      prev.pendingSettlement += netAfterSubsidy;
    }
    statsMap.set(item.sellerId, prev);
  }

  const sellers = sellersSnap.docs.map((d) => {
    const profile = mapSellerDoc(d.id, d.data() as Record<string, unknown>);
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

export interface PublicMerchantSummary {
  sellerId: string;
  shopName: string;
  ownerName: string;
  locationLabel: string;
  productCount: number;
  createdAt: string;
}

export async function listPublicMerchants(options?: {
  bestOnly?: boolean;
  limit?: number;
}): Promise<PublicMerchantSummary[]> {
  const [sellersSnap, clothingSnap, orderItemsSnap] = await Promise.all([
    getDocs(query(collection(db, SELLERS_COLLECTION), limit(300))),
    getDocs(query(collection(db, CLOTHING_COLLECTION), limit(500))),
    getDocs(query(collection(db, ORDER_ITEMS_COLLECTION), limit(500))),
  ]);

  const countBySellerId = new Map<string, number>();
  const availableBySellerId = new Map<string, number>();
  const countByShopName = new Map<string, number>();
  const availableByShopName = new Map<string, number>();

  for (const d of clothingSnap.docs) {
    if (d.id.startsWith('__')) continue;
    const raw = d.data() as Record<string, unknown>;
    if (raw.publicationStatus === 'archived') continue;
    if (raw.approvalStatus === 'pending' || raw.approvalStatus === 'rejected') continue;
    const isAvailable =
      raw.availability !== 'Out of Stock' && raw.stockStatus !== 'Sold Out';
    const sid = typeof raw.sellerId === 'string' ? raw.sellerId.trim() : '';
    const shop =
      typeof raw.shopName === 'string' && raw.shopName.trim()
        ? raw.shopName.trim().toLowerCase()
        : typeof raw.sellerName === 'string' && raw.sellerName.trim()
          ? raw.sellerName.trim().toLowerCase()
          : '';
    if (sid) {
      countBySellerId.set(sid, (countBySellerId.get(sid) ?? 0) + 1);
      if (isAvailable) {
        availableBySellerId.set(sid, (availableBySellerId.get(sid) ?? 0) + 1);
      }
    }
    if (shop) {
      countByShopName.set(shop, (countByShopName.get(shop) ?? 0) + 1);
      if (isAvailable) {
        availableByShopName.set(
          shop,
          (availableByShopName.get(shop) ?? 0) + 1,
        );
      }
    }
  }

  const orderStatsBySellerId = new Map<
    string,
    {
      validOrders: number;
      deliveredOrders: number;
      cancelledOrders: number;
      grossSales: number;
    }
  >();

  for (const d of orderItemsSnap.docs) {
    const item = mapOrderItemDoc(d.id, d.data() as Record<string, unknown>);
    if (!item.sellerId) continue;
    const prev = orderStatsBySellerId.get(item.sellerId) ?? {
      validOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      grossSales: 0,
    };
    if (item.fulfillmentStatus === 'Cancelled') {
      prev.cancelledOrders += 1;
    } else {
      prev.validOrders += 1;
      if (item.fulfillmentStatus === 'Delivered') {
        prev.deliveredOrders += 1;
      }
      prev.grossSales += item.grossAmount;
    }
    orderStatsBySellerId.set(item.sellerId, prev);
  }

  interface ScoredMerchant {
    summary: PublicMerchantSummary;
    availableCount: number;
    totalOrders: number;
    cancelledOrders: number;
    score: number;
  }

  const scored: ScoredMerchant[] = [];
  for (const d of sellersSnap.docs) {
    const raw = d.data() as Record<string, unknown>;
    if (raw.accountStatus === 'suspended') continue;
    if (raw.approvalStatus === 'pending' || raw.approvalStatus === 'rejected') continue;
    const shopName =
      typeof raw.shopName === 'string' && raw.shopName.trim()
        ? raw.shopName.trim()
        : 'Oriyelle Merchant';
    const ownerName =
      typeof raw.ownerName === 'string' ? raw.ownerName.trim() : '';
    const locationLabel =
      typeof raw.pickupLocationLabel === 'string'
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
    const availableCount = Math.max(
      availableBySellerId.get(d.id) ?? 0,
      availableByShopName.get(shopName.toLowerCase()) ?? 0,
    );
    const stats = orderStatsBySellerId.get(d.id) ?? {
      validOrders: 0,
      deliveredOrders: 0,
      cancelledOrders: 0,
      grossSales: 0,
    };
    const totalOrders = stats.validOrders + stats.cancelledOrders;
    const score =
      stats.deliveredOrders * 25 +
      stats.validOrders * 10 +
      Math.min(stats.grossSales / 500, 100) +
      availableCount * 4 +
      productCount * 2 -
      stats.cancelledOrders * 15;

    scored.push({
      summary: {
        sellerId: d.id,
        shopName,
        ownerName,
        locationLabel,
        productCount,
        createdAt,
      },
      availableCount,
      totalOrders,
      cancelledOrders: stats.cancelledOrders,
      score,
    });
  }

  let filtered = scored;
  if (options?.bestOnly) {
    filtered = scored.filter((entry) => {
      if (entry.summary.productCount <= 0) return false;
      if (
        entry.totalOrders >= 5 &&
        entry.cancelledOrders / entry.totalOrders > 0.4
      ) {
        return false;
      }
      return true;
    });
  }

  filtered.sort((a, b) => {
    const aHasProducts = a.summary.productCount > 0 ? 1 : 0;
    const bHasProducts = b.summary.productCount > 0 ? 1 : 0;
    if (bHasProducts !== aHasProducts) return bHasProducts - aHasProducts;
    if (b.score !== a.score) return b.score - a.score;
    if (b.summary.productCount !== a.summary.productCount) {
      return b.summary.productCount - a.summary.productCount;
    }
    return (
      new Date(b.summary.createdAt).getTime() -
      new Date(a.summary.createdAt).getTime()
    );
  });

  const maxCount =
    typeof options?.limit === 'number' &&
    Number.isFinite(options.limit) &&
    options.limit > 0
      ? Math.min(100, Math.floor(options.limit))
      : options?.bestOnly
        ? 4
        : undefined;

  const sliced = maxCount ? filtered.slice(0, maxCount) : filtered;
  return sliced.map((entry) => entry.summary);
}

export async function updateSellerStatusAdmin(
  sellerId: string,
  accountStatus: SellerAccountStatus,
): Promise<SellerPublicProfile> {
  const existing = await getSellerProfileById(sellerId);
  if (!existing) throw new Error('NOT_FOUND');
  const nextStatus: SellerAccountStatus =
    accountStatus === 'suspended' ? 'suspended' : 'active';
  await updateDoc(doc(db, SELLERS_COLLECTION, sellerId), {
    accountStatus: nextStatus,
    updatedAt: new Date().toISOString(),
  });
  return {...existing, accountStatus: nextStatus};
}

export async function listAllOrderItemsAdmin(): Promise<OrderItemRecord[]> {
  const snap = await getDocs(
    query(collection(db, ORDER_ITEMS_COLLECTION), limit(500)),
  );
  const items = snap.docs.map((d) =>
    mapOrderItemDoc(d.id, d.data() as Record<string, unknown>),
  );
  items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return items;
}

export async function markOrderItemSettlementPaidAdmin(
  orderItemId: string,
): Promise<OrderItemRecord> {
  const ref = doc(db, ORDER_ITEMS_COLLECTION, orderItemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = mapOrderItemDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  if (existing.settlementStatus === 'paid') {
    return existing;
  }
  const now = new Date().toISOString();
  const netAfterSubsidy = Math.max(
    0,
    existing.netPayable - existing.sellerDeliverySubsidy,
  );

  await updateDoc(ref, {
    paymentStatus: 'cod_confirmed',
    settlementStatus: 'paid',
    updatedAt: now,
  });

  await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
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
  orderItemId: string,
): Promise<OrderItemRecord> {
  const ref = doc(db, ORDER_ITEMS_COLLECTION, orderItemId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('NOT_FOUND');
  const existing = mapOrderItemDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  if (existing.fulfillmentStatus === 'Cancelled') {
    return existing;
  }
  const now = new Date().toISOString();
  const nextHistory: StatusHistoryEntry[] = [
    ...existing.statusHistory,
    {status: 'Cancelled', at: now, by: 'admin'},
  ];

  await updateDoc(ref, {
    fulfillmentStatus: 'Cancelled',
    settlementStatus: 'adjusted',
    statusHistory: nextHistory,
    updatedAt: now,
  });

  await addDoc(collection(db, TRANSACTIONS_COLLECTION), {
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
      await updateDoc(doc(db, ORDERS_COLLECTION, existing.orderId), {
        status: 'Cancelled',
        updatedAt: now,
      });
    } catch {
      // Ignore if legacy doc missing
    }
  }

  // Restore numeric stock & decrement soldCount on cancellation
  if (existing.productId) {
    try {
      const prodRef = doc(db, CLOTHING_COLLECTION, existing.productId);
      let prevQty: number | null = null;
      let nextQty: number | null = null;
      await runTransaction(db, async (tx) => {
        const pSnap = await tx.get(prodRef);
        if (!pSnap.exists()) return;
        const pData = pSnap.data() as Record<string, unknown>;
        const prevSold = Math.max(0, Number(pData.soldCount) || 0);
        const patch: Record<string, unknown> = {
          soldCount: Math.max(0, prevSold - existing.quantity),
          updatedAt: now,
        };
        if (
          typeof pData.stockQuantity === 'number' &&
          Number.isFinite(pData.stockQuantity)
        ) {
          prevQty = Math.max(0, Math.round(pData.stockQuantity));
          nextQty = prevQty + existing.quantity;
          patch.stockQuantity = nextQty;
          if (nextQty > 0 && pData.availability === 'Out of Stock') {
            patch.availability = 'Available';
            patch.stockStatus = 'Available';
          }
        }
        tx.update(prodRef, patch);
      });
      if (prevQty !== null && nextQty !== null) {
        await addDoc(collection(db, INVENTORY_LOGS_COLLECTION), {
          productId: existing.productId,
          productName: existing.productName,
          delta: existing.quantity,
          previousQty: prevQty,
          nextQty,
          reason: 'order_cancelled',
          orderId: existing.orderId,
          orderNumber: existing.orderNumber,
          actor: 'admin',
          note: `Restored on order cancellation (${existing.orderNumber})`,
          createdAt: now,
        });
      }
    } catch (stockErr) {
      console.error('Stock restore warning:', stockErr);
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

const CUSTOMER_FEEDBACK_COLLECTION = 'customer_feedback';
const ALLOWED_FEEDBACK_TOPICS = new Set([
  'shoes',
  'cosmetics',
  'bags_accessories',
  'home_living',
  'gadgets',
  'tailoring',
  'groceries',
  'home_repair',
]);

export interface SiteFeedbackRecord {
  id: string;
  topics: string[];
  note?: string;
  name?: string;
  source: 'homepage';
  submittedAt: string;
}

export async function createSiteFeedbackServer(input: {
  topics?: unknown;
  note?: unknown;
  name?: unknown;
}): Promise<SiteFeedbackRecord> {
  const rawTopics = Array.isArray(input.topics) ? input.topics : [];
  const topics = Array.from(
    new Set(
      rawTopics
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim())
        .filter((t) => ALLOWED_FEEDBACK_TOPICS.has(t)),
    ),
  ).slice(0, 10);
  const note =
    typeof input.note === 'string' ? input.note.trim().slice(0, 500) : '';
  const name =
    typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
  if (topics.length === 0 && !note) {
    throw new Error('অন্তত একটি বিষয় বেছে নিন অথবা আপনার পরামর্শ লিখুন।');
  }
  const submittedAt = new Date().toISOString();
  const payload: Record<string, unknown> = {
    topics,
    source: 'homepage',
    submittedAt,
    ...(note ? {note} : {}),
    ...(name ? {name} : {}),
  };
  const docRef = await addDoc(
    collection(db, CUSTOMER_FEEDBACK_COLLECTION),
    payload,
  );
  return {
    id: docRef.id,
    topics,
    ...(note ? {note} : {}),
    ...(name ? {name} : {}),
    source: 'homepage',
    submittedAt,
  };
}

export async function listSiteFeedbackAdmin(): Promise<SiteFeedbackRecord[]> {
  const snap = await getDocs(
    query(collection(db, CUSTOMER_FEEDBACK_COLLECTION), limit(200)),
  );
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        topics: Array.isArray(data.topics)
          ? data.topics.filter((t): t is string => typeof t === 'string')
          : [],
        ...(typeof data.note === 'string' && data.note.trim()
          ? {note: data.note.trim()}
          : {}),
        ...(typeof data.name === 'string' && data.name.trim()
          ? {name: data.name.trim()}
          : {}),
        source: 'homepage' as const,
        submittedAt:
          typeof data.submittedAt === 'string'
            ? data.submittedAt
            : new Date(0).toISOString(),
      };
    })
    .sort(
      (a, b) =>
        (Date.parse(b.submittedAt) || 0) - (Date.parse(a.submittedAt) || 0),
    );
}

// =========================================================================
// Custom Photo Order Requests ("Request for an order")
// =========================================================================
const ORDER_REQUESTS_COLLECTION = 'order_requests';

export type CustomOrderRequestStatusServer =
  | 'Pending Review'
  | 'Price Quoted'
  | 'Confirmed'
  | 'Sourcing'
  | 'Delivered'
  | 'Cancelled';

const VALID_CUSTOM_ORDER_REQUEST_STATUSES = new Set<CustomOrderRequestStatusServer>([
  'Pending Review',
  'Price Quoted',
  'Confirmed',
  'Sourcing',
  'Delivered',
  'Cancelled',
]);

export interface CustomOrderRequestRecord {
  id: string;
  requestNumber: string;
  imageUrl: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  deliveryArea: string;
  estimatedDeliveryCharge: number;
  note?: string;
  quotedPrice?: number | null;
  adminNote?: string;
  status: CustomOrderRequestStatusServer;
  createdAt: string;
  updatedAt: string;
}

function sanitizeCustomOrderPhotoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'res.cloudinary.com' ||
        parsed.hostname.endsWith('.cloudinary.com'))
    ) {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function mapCustomOrderRequestDoc(
  id: string,
  data: Record<string, unknown>,
): CustomOrderRequestRecord {
  const rawStatus =
    typeof data.status === 'string' ? data.status.trim() : 'Pending Review';
  const status: CustomOrderRequestStatusServer =
    VALID_CUSTOM_ORDER_REQUEST_STATUSES.has(
      rawStatus as CustomOrderRequestStatusServer,
    )
      ? (rawStatus as CustomOrderRequestStatusServer)
      : 'Pending Review';
  return {
    id,
    requestNumber:
      typeof data.requestNumber === 'string' && data.requestNumber.trim()
        ? data.requestNumber.trim()
        : `REQ-${id.slice(0, 6).toUpperCase()}`,
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    customerName:
      typeof data.customerName === 'string' ? data.customerName : '',
    phoneNumber:
      typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
    fullAddress:
      typeof data.fullAddress === 'string' ? data.fullAddress : '',
    deliveryArea:
      typeof data.deliveryArea === 'string' ? data.deliveryArea : '',
    estimatedDeliveryCharge:
      typeof data.estimatedDeliveryCharge === 'number' &&
      Number.isFinite(data.estimatedDeliveryCharge)
        ? Math.max(0, Math.round(data.estimatedDeliveryCharge))
        : DEFAULT_FALLBACK_DELIVERY_CHARGE,
    ...(typeof data.note === 'string' && data.note.trim()
      ? {note: data.note.trim()}
      : {}),
    ...(typeof data.quotedPrice === 'number' && Number.isFinite(data.quotedPrice)
      ? {quotedPrice: Math.max(0, Math.round(data.quotedPrice))}
      : {quotedPrice: null}),
    ...(typeof data.adminNote === 'string' && data.adminNote.trim()
      ? {adminNote: data.adminNote.trim()}
      : {}),
    status,
    createdAt:
      typeof data.createdAt === 'string'
        ? data.createdAt
        : new Date(0).toISOString(),
    updatedAt:
      typeof data.updatedAt === 'string'
        ? data.updatedAt
        : typeof data.createdAt === 'string'
          ? data.createdAt
          : new Date(0).toISOString(),
  };
}

export async function createCustomOrderRequestServer(input: {
  imageUrl?: unknown;
  customerName?: unknown;
  phoneNumber?: unknown;
  fullAddress?: unknown;
  note?: unknown;
}): Promise<CustomOrderRequestRecord> {
  const imageUrl = sanitizeCustomOrderPhotoUrl(input.imageUrl);
  if (!imageUrl) {
    throw new Error('পণ্যের একটি স্পষ্ট ছবি আপলোড করুন।');
  }
  const customerName =
    typeof input.customerName === 'string'
      ? input.customerName.trim().slice(0, 80)
      : '';
  if (customerName.length < 2) {
    throw new Error('আপনার নাম লিখুন।');
  }
  const rawPhone =
    typeof input.phoneNumber === 'string' ? input.phoneNumber.trim() : '';
  const phoneNumber = normalizeBdPhone(rawPhone);
  if (!/^01[3-9]\d{8}$/.test(phoneNumber)) {
    throw new Error('সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।');
  }
  const fullAddress =
    typeof input.fullAddress === 'string'
      ? input.fullAddress.trim().slice(0, 300)
      : '';
  if (fullAddress.length < 5) {
    throw new Error('ডেলিভারির সম্পূর্ণ ঠিকানা লিখুন।');
  }
  const note =
    typeof input.note === 'string' ? input.note.trim().slice(0, 500) : '';

  const settings = await getMarketplaceSettings();
  const matched = resolveDeliveryChargeByAddress({
    address: fullAddress,
    rules: settings.deliveryZones || [],
    defaultCharge:
      typeof settings.defaultDeliveryCharge === 'number'
        ? settings.defaultDeliveryCharge
        : DEFAULT_FALLBACK_DELIVERY_CHARGE,
  });

  const now = new Date().toISOString();
  const requestNumber = `REQ-${Date.now().toString().slice(-6)}${Math.floor(
    10 + Math.random() * 90,
  )}`;
  const deliveryArea = matched.matchedRule
    ? matched.labelBn
    : 'ডেলিভারি ঠিকানা অনুযায়ী';
  const estimatedDeliveryCharge = matched.charge;

  const payload: Record<string, unknown> = {
    requestNumber,
    imageUrl,
    customerName,
    phoneNumber,
    fullAddress,
    deliveryArea,
    estimatedDeliveryCharge,
    status: 'Pending Review',
    quotedPrice: null,
    createdAt: now,
    updatedAt: now,
    ...(note ? {note} : {}),
  };

  const docRef = await addDoc(collection(db, ORDER_REQUESTS_COLLECTION), payload);
  return mapCustomOrderRequestDoc(docRef.id, payload);
}

export async function listCustomOrderRequestsAdmin(): Promise<
  CustomOrderRequestRecord[]
> {
  const snap = await getDocsFromServer(
    query(collection(db, ORDER_REQUESTS_COLLECTION), limit(250)),
  );
  return snap.docs
    .map((d) =>
      mapCustomOrderRequestDoc(d.id, d.data() as Record<string, unknown>),
    )
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
    );
}

export async function updateCustomOrderRequestAdmin(
  requestId: string,
  patch: {
    status?: unknown;
    quotedPrice?: unknown;
    adminNote?: unknown;
  },
): Promise<CustomOrderRequestRecord> {
  const cleanId = requestId.trim();
  if (!cleanId) {
    throw new Error('Request ID পাওয়া যায়নি।');
  }
  const ref = doc(db, ORDER_REQUESTS_COLLECTION, cleanId);
  const existingSnap = await getDocFromServer(ref);
  if (!existingSnap.exists()) {
    throw new Error('অর্ডার রিকোয়েস্টটি পাওয়া যায়নি।');
  }
  const existing = existingSnap.data() as Record<string, unknown>;
  const updatePayload: Record<string, unknown> = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof patch.status === 'string') {
    const candidate = patch.status.trim() as CustomOrderRequestStatusServer;
    if (!VALID_CUSTOM_ORDER_REQUEST_STATUSES.has(candidate)) {
      throw new Error('অকার্যকর স্ট্যাটাস।');
    }
    updatePayload.status = candidate;
  }

  if (patch.quotedPrice !== undefined) {
    if (patch.quotedPrice === null || patch.quotedPrice === '') {
      updatePayload.quotedPrice = null;
    } else {
      const parsedPrice = Number(patch.quotedPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        throw new Error('সঠিক পণ্যের দাম দিন।');
      }
      updatePayload.quotedPrice = Math.round(parsedPrice);
    }
  }

  if (typeof patch.adminNote === 'string') {
    updatePayload.adminNote = patch.adminNote.trim().slice(0, 400);
  }

  await updateDoc(ref, updatePayload);
  return mapCustomOrderRequestDoc(cleanId, {...existing, ...updatePayload});
}
