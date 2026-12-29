import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db, getDocSafe} from './marketplaceStore.ts';

export const COUPON_NOTIFICATIONS_COLLECTION = 'couponNotifications';

export type CouponOwnerName = 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
export type CanonicalCouponCode = 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';
export type NotificationDeliveryStatus =
  | 'pending'
  | 'sending'
  | 'sent'
  | 'failed';

export interface ApprovedCouponIdentity {
  owner: CouponOwnerName;
  canonicalCode: CanonicalCouponCode;
  variations: readonly string[];
  whatsappLocal: string;
  whatsappE164: string;
  discountPercent: number;
  commissionPercent: number;
}

export const APPROVED_COUPONS: readonly ApprovedCouponIdentity[] = [
  {
    owner: 'Nadman',
    canonicalCode: 'NADMAN',
    variations: ['nadman'],
    whatsappLocal: '01974526899',
    whatsappE164: '8801974526899',
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Mister',
    canonicalCode: 'MISTER',
    variations: ['mister', 'mr', 'mr.'],
    whatsappLocal: '01995867345',
    whatsappE164: '8801995867345',
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Roni',
    canonicalCode: 'RONI',
    variations: ['roni', 'rony'],
    whatsappLocal: '01846781922',
    whatsappE164: '8801846781922',
    discountPercent: 2,
    commissionPercent: 2,
  },
  {
    owner: 'Ridoy',
    canonicalCode: 'RIDOY',
    variations: ['ridoy', 'rydoy', 'riduy'],
    whatsappLocal: '01341124166',
    whatsappE164: '8801341124166',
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

export interface CouponResolutionResult {
  valid: boolean;
  rawInput: string;
  normalizedInput: string;
  owner?: CouponOwnerName;
  canonicalCode?: CanonicalCouponCode;
  discountPercent?: number;
  commissionPercent?: number;
  whatsappLocal?: string;
  whatsappE164?: string;
}

/**
 * Intelligent, trimmed, case-insensitive coupon resolver.
 * Multi-code strings (e.g. "nadman, roni" or "nadman roni") are strictly rejected.
 */
export function resolvePartnerCoupon(rawCode: unknown): CouponResolutionResult {
  const rawInput = typeof rawCode === 'string' ? rawCode : '';
  const trimmed = rawInput.trim();
  const normalizedInput = trimmed.toLowerCase();

  if (!normalizedInput) {
    return {valid: false, rawInput, normalizedInput};
  }

  const matched = VARIATION_LOOKUP.get(normalizedInput);
  if (!matched) {
    return {valid: false, rawInput, normalizedInput};
  }

  return {
    valid: true,
    rawInput: trimmed,
    normalizedInput,
    owner: matched.owner,
    canonicalCode: matched.canonicalCode,
    discountPercent: matched.discountPercent,
    commissionPercent: matched.commissionPercent,
    whatsappLocal: matched.whatsappLocal,
    whatsappE164: matched.whatsappE164,
  };
}

export interface CouponPricingLineInput {
  originalUnitPrice: number;
  sellingUnitPrice: number;
  quantity: number;
}

export interface CouponPricingBreakdown {
  originalProductTotal: number;
  sellingProductTotal: number;
  productDiscountAmount: number;
  existingOfferDiscountAmount: number;
  existingDiscountAmount: number;
  existingDiscountPercent: number;
  couponDiscountPercent: number;
  couponDiscountAmount: number;
  totalDiscountAmount: number;
  totalDiscountPercent: number;
  finalProductPayable: number;
  eligiblePurchaseAmount: number;
  partnerCommissionAmount: number;
}

function roundMoneyInt(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.round(val));
}

function roundPercentOneDecimal(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0;
  return Math.round(val * 10) / 10;
}

/**
 * Authoritative pre-discount calculation:
 * - Pre-discount eligible purchase base = sum(max(originalUnitPrice, sellingUnitPrice) * quantity).
 * - Additional 2% coupon discount = round(originalProductTotal * 0.02) (never calculated on already-discounted price).
 * - Partner 2% commission = round(originalProductTotal * 0.02).
 * - Final product payable is strictly clamped at >= 0.
 */
export function computeAuthoritativeCouponBreakdown(input: {
  lines: CouponPricingLineInput[];
  existingOfferDiscount?: number;
  couponApplied: boolean;
}): CouponPricingBreakdown {
  let originalProductTotal = 0;
  let sellingProductTotal = 0;

  for (const line of input.lines) {
    const qty = Math.max(1, roundMoneyInt(line.quantity));
    const sellingUnit = roundMoneyInt(line.sellingUnitPrice);
    const originalUnit = Math.max(
      sellingUnit,
      roundMoneyInt(line.originalUnitPrice),
    );
    originalProductTotal += originalUnit * qty;
    sellingProductTotal += sellingUnit * qty;
  }

  const productDiscountAmount = Math.max(
    0,
    originalProductTotal - sellingProductTotal,
  );
  const existingOfferDiscountAmount = Math.min(
    sellingProductTotal,
    roundMoneyInt(input.existingOfferDiscount || 0),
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

  const rawCouponDiscount = input.couponApplied
    ? Math.round(originalProductTotal * 0.02)
    : 0;
  // Ensure total payable never becomes negative
  const couponDiscountAmount = Math.min(netBeforeCoupon, rawCouponDiscount);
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

  // Eligible purchase base (pre-discount product total) drives partner's 2% commission calculation
  const eligiblePurchaseAmount = originalProductTotal;
  const partnerCommissionAmount = input.couponApplied
    ? Math.round(eligiblePurchaseAmount * 0.02)
    : 0;

  return {
    originalProductTotal,
    sellingProductTotal,
    productDiscountAmount,
    existingOfferDiscountAmount,
    existingDiscountAmount,
    existingDiscountPercent,
    couponDiscountPercent: input.couponApplied ? 2 : 0,
    couponDiscountAmount,
    totalDiscountAmount,
    totalDiscountPercent,
    finalProductPayable,
    eligiblePurchaseAmount,
    partnerCommissionAmount,
  };
}

export function formatTakaExact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `৳${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(safe)}`;
}

/**
 * STRICT 3-FIELD WHATSAPP NOTIFICATION FORMAT:
 * Never include customer phone, order ID, delivery address, product names, or any extra fields.
 */
export function formatCouponWhatsAppMessage(input: {
  customerName: string;
  purchaseAmount: number;
  commissionAmount: number;
}): string {
  const safeName = input.customerName.trim().slice(0, 80) || 'Customer';
  return [
    'New Coupon Used!',
    '',
    `Customer Name: ${safeName}`,
    '',
    `Purchase Amount: ${formatTakaExact(input.purchaseAmount)}`,
    '',
    `Your 2% Commission: ${formatTakaExact(input.commissionAmount)}`,
  ].join('\n');
}

export interface CouponNotificationRecord {
  id: string;
  idempotencyKey: string;
  orderId: string;
  orderNumber: string;
  orderGroupId?: string;
  couponCode: CanonicalCouponCode;
  couponInputRaw: string;
  couponOwner: CouponOwnerName;
  recipientPhoneLocal: string;
  recipientPhoneE164: string;
  customerName: string;
  eligiblePurchaseAmount: number;
  couponDiscountAmount: number;
  commissionAmount: number;
  status: NotificationDeliveryStatus;
  deliveryMode?: 'text' | 'template';
  attempts: number;
  metaMessageId?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

const activeDispatchLocks = new Set<string>();

interface MetaSendAttemptResult {
  ok: boolean;
  deliveryMode?: 'text' | 'template';
  metaMessageId?: string;
  errorMessage?: string;
  transient?: boolean;
}

function getWhatsAppConfig() {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const templateName = (process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
  const templateLanguage = (
    process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en'
  ).trim();
  return {
    configured: Boolean(accessToken && phoneNumberId),
    accessToken,
    phoneNumberId,
    apiVersion,
    templateName,
    templateLanguage,
  };
}

async function callMetaCloudApi(input: {
  toE164: string;
  textBody: string;
  customerName: string;
  purchaseAmount: number;
  commissionAmount: number;
}): Promise<MetaSendAttemptResult> {
  const cfg = getWhatsAppConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      transient: false,
      errorMessage:
        'Meta WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
    };
  }

  const endpoint = `https://graph.facebook.com/${encodeURIComponent(
    cfg.apiVersion,
  )}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;

  const postPayload = async (body: Record<string, unknown>) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const json = (await response.json().catch(() => ({}))) as {
      messages?: Array<{id?: string}>;
      error?: {
        code?: number;
        message?: string;
        error_subcode?: number;
      };
    };
    return {response, json};
  };

  try {
    // Primary: Exact 3-field free-form text message
    const {response, json} = await postPayload({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: input.toE164,
      type: 'text',
      text: {
        preview_url: false,
        body: input.textBody,
      },
    });

    if (response.ok) {
      return {
        ok: true,
        deliveryMode: 'text',
        metaMessageId: json.messages?.[0]?.id,
      };
    }

    const errCode = json.error?.code;
    const errMsg =
      json.error?.message || `Meta WhatsApp API error (HTTP ${response.status})`;
    const isWindowError =
      errCode === 131047 ||
      errCode === 131026 ||
      errMsg.toLowerCase().includes('re-engagement') ||
      errMsg.toLowerCase().includes('24 hours');

    // Optional fallback: Pre-approved Meta WhatsApp template if 24h session window restriction hits
    if (isWindowError && cfg.templateName) {
      const tpl = await postPayload({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: input.toE164,
        type: 'template',
        template: {
          name: cfg.templateName,
          language: {code: cfg.templateLanguage},
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: input.customerName.trim().slice(0, 80) || 'Customer',
                },
                {
                  type: 'text',
                  text: formatTakaExact(input.purchaseAmount),
                },
                {
                  type: 'text',
                  text: formatTakaExact(input.commissionAmount),
                },
              ],
            },
          ],
        },
      });
      if (tpl.response.ok) {
        return {
          ok: true,
          deliveryMode: 'template',
          metaMessageId: tpl.json.messages?.[0]?.id,
        };
      }
      return {
        ok: false,
        transient: tpl.response.status >= 500 || tpl.response.status === 429,
        errorMessage:
          tpl.json.error?.message ||
          `Meta WhatsApp template fallback failed (HTTP ${tpl.response.status})`,
      };
    }

    return {
      ok: false,
      transient: response.status >= 500 || response.status === 429,
      errorMessage: errMsg,
    };
  } catch (err) {
    return {
      ok: false,
      transient: true,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Network error calling Meta WhatsApp Cloud API.',
    };
  }
}

export function buildCouponOutboxDocId(idempotencyKey: string): string {
  const safe = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return `coupon_${safe}`;
}

export async function recordAndDispatchCouponNotification(input: {
  idempotencyKey: string;
  orderId: string;
  orderNumber: string;
  orderGroupId?: string;
  couponCode: CanonicalCouponCode;
  couponInputRaw: string;
  couponOwner: CouponOwnerName;
  recipientPhoneLocal: string;
  recipientPhoneE164: string;
  customerName: string;
  eligiblePurchaseAmount: number;
  couponDiscountAmount: number;
  commissionAmount: number;
}): Promise<CouponNotificationRecord> {
  const docId = buildCouponOutboxDocId(input.idempotencyKey);
  const ref = doc(db, COUPON_NOTIFICATIONS_COLLECTION, docId);
  const existingSnap = await getDocSafe(COUPON_NOTIFICATIONS_COLLECTION, docId);

  if (existingSnap && existingSnap.exists()) {
    const existing = mapCouponNotificationDoc(
      existingSnap.id,
      existingSnap.data() as Record<string, unknown>,
    );
    // Strict idempotency: never create duplicate notifications for the same order
    if (existing.status === 'sent' || existing.status === 'sending') {
      return existing;
    }
  }

  const now = new Date().toISOString();
  const baseRecord: CouponNotificationRecord = {
    id: docId,
    idempotencyKey: input.idempotencyKey,
    orderId: input.orderId,
    orderNumber: input.orderNumber,
    ...(input.orderGroupId ? {orderGroupId: input.orderGroupId} : {}),
    couponCode: input.couponCode,
    couponInputRaw: input.couponInputRaw,
    couponOwner: input.couponOwner,
    recipientPhoneLocal: input.recipientPhoneLocal,
    recipientPhoneE164: input.recipientPhoneE164,
    customerName: input.customerName.trim().slice(0, 80) || 'Customer',
    eligiblePurchaseAmount: roundMoneyInt(input.eligiblePurchaseAmount),
    couponDiscountAmount: roundMoneyInt(input.couponDiscountAmount),
    commissionAmount: roundMoneyInt(input.commissionAmount),
    status: 'pending',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(ref, baseRecord);

  // Saved directly to Admin Panel inbox for manual WhatsApp / personal messaging (no WhatsApp API required).
  return baseRecord;
}

async function attemptSingleDelivery(
  docId: string,
): Promise<{record: CouponNotificationRecord; shouldRetry: boolean}> {
  const ref = doc(db, COUPON_NOTIFICATIONS_COLLECTION, docId);
  const snap = await getDocSafe(COUPON_NOTIFICATIONS_COLLECTION, docId);
  if (!snap || !snap.exists()) {
    throw new Error('Notification record not found');
  }

  const current = mapCouponNotificationDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );

  // Idempotency guard: if already sent or in-flight, do not resend
  if (current.status === 'sent') {
    return {record: current, shouldRetry: false};
  }
  if (activeDispatchLocks.has(docId)) {
    return {record: current, shouldRetry: false};
  }

  activeDispatchLocks.add(docId);
  try {
    const attemptNumber = current.attempts + 1;
    await updateDoc(ref, {
      status: 'sending',
      attempts: attemptNumber,
      updatedAt: new Date().toISOString(),
    });

    const textBody = formatCouponWhatsAppMessage({
      customerName: current.customerName,
      purchaseAmount: current.eligiblePurchaseAmount,
      commissionAmount: current.commissionAmount,
    });

    const sendRes = await callMetaCloudApi({
      toE164: current.recipientPhoneE164,
      textBody,
      customerName: current.customerName,
      purchaseAmount: current.eligiblePurchaseAmount,
      commissionAmount: current.commissionAmount,
    });

    const finishedAt = new Date().toISOString();
    if (sendRes.ok) {
      const updatedFields: Record<string, unknown> = {
        status: 'sent',
        deliveryMode: sendRes.deliveryMode || 'text',
        sentAt: finishedAt,
        updatedAt: finishedAt,
        lastError: '',
      };
      if (sendRes.metaMessageId) {
        updatedFields.metaMessageId = sendRes.metaMessageId;
      }
      await updateDoc(ref, updatedFields);
      const nextSnap = await getDocSafe(COUPON_NOTIFICATIONS_COLLECTION, docId);
      return {
        record: nextSnap && nextSnap.exists()
          ? mapCouponNotificationDoc(
              nextSnap.id,
              nextSnap.data() as Record<string, unknown>,
            )
          : {
              ...current,
              attempts: attemptNumber,
              status: 'sent',
              deliveryMode: sendRes.deliveryMode || 'text',
              sentAt: finishedAt,
              updatedAt: finishedAt,
              lastError: '',
              ...(sendRes.metaMessageId
                ? {metaMessageId: sendRes.metaMessageId}
                : {}),
            },
        shouldRetry: false,
      };
    }

    const errSummary = (sendRes.errorMessage || 'Failed to send').slice(0, 400);
    await updateDoc(ref, {
      status: 'failed',
      lastError: errSummary,
      updatedAt: finishedAt,
    });
    const nextSnap = await getDocSafe(COUPON_NOTIFICATIONS_COLLECTION, docId);
    return {
      record: nextSnap && nextSnap.exists()
        ? mapCouponNotificationDoc(
            nextSnap.id,
            nextSnap.data() as Record<string, unknown>,
          )
        : {
            ...current,
            attempts: attemptNumber,
            status: 'failed',
            lastError: errSummary,
            updatedAt: finishedAt,
          },
      shouldRetry: Boolean(sendRes.transient),
    };
  } finally {
    activeDispatchLocks.delete(docId);
  }
}

async function dispatchNotificationWithRetry(
  docId: string,
  delaysMs: number[],
): Promise<void> {
  for (let i = 0; i < delaysMs.length; i++) {
    const delay = delaysMs[i];
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    try {
      const {record, shouldRetry} = await attemptSingleDelivery(docId);
      if (record.status === 'sent' || !shouldRetry) {
        return;
      }
    } catch (err) {
      console.error(`WhatsApp dispatch error (${docId}):`, err);
    }
  }
}

export async function retryCouponNotificationAdmin(
  docId: string,
): Promise<CouponNotificationRecord> {
  return markCouponNotificationStatusAdmin(docId, 'sent');
}

export async function markCouponNotificationStatusAdmin(
  docId: string,
  nextStatus: 'sent' | 'pending',
): Promise<CouponNotificationRecord> {
  const ref = doc(db, COUPON_NOTIFICATIONS_COLLECTION, docId);
  const snap = await getDocSafe(COUPON_NOTIFICATIONS_COLLECTION, docId);
  if (!snap || !snap.exists()) {
    throw new Error('NOT_FOUND');
  }
  const existing = mapCouponNotificationDoc(
    snap.id,
    snap.data() as Record<string, unknown>,
  );
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status: nextStatus,
    updatedAt: now,
    lastError: '',
    ...(nextStatus === 'sent'
      ? {sentAt: now, deliveryMode: 'text', attempts: Math.max(1, existing.attempts)}
      : {sentAt: ''}),
  };
  await updateDoc(ref, patch);
  return {
    ...existing,
    status: nextStatus,
    updatedAt: now,
    lastError: '',
    ...(nextStatus === 'sent'
      ? {sentAt: now, deliveryMode: 'text', attempts: Math.max(1, existing.attempts)}
      : {sentAt: undefined}),
  };
}

function mapCouponNotificationDoc(
  id: string,
  data: Record<string, unknown>,
): CouponNotificationRecord {
  const statusRaw = data.status;
  const status: NotificationDeliveryStatus =
    statusRaw === 'sent' ||
    statusRaw === 'sending' ||
    statusRaw === 'failed'
      ? statusRaw
      : 'pending';
  return {
    id,
    idempotencyKey:
      typeof data.idempotencyKey === 'string' ? data.idempotencyKey : id,
    orderId: typeof data.orderId === 'string' ? data.orderId : '',
    orderNumber: typeof data.orderNumber === 'string' ? data.orderNumber : '',
    ...(typeof data.orderGroupId === 'string'
      ? {orderGroupId: data.orderGroupId}
      : {}),
    couponCode:
      typeof data.couponCode === 'string'
        ? (data.couponCode as CanonicalCouponCode)
        : 'NADMAN',
    couponInputRaw:
      typeof data.couponInputRaw === 'string' ? data.couponInputRaw : '',
    couponOwner:
      typeof data.couponOwner === 'string'
        ? (data.couponOwner as CouponOwnerName)
        : 'Nadman',
    recipientPhoneLocal:
      typeof data.recipientPhoneLocal === 'string'
        ? data.recipientPhoneLocal
        : '',
    recipientPhoneE164:
      typeof data.recipientPhoneE164 === 'string'
        ? data.recipientPhoneE164
        : '',
    customerName:
      typeof data.customerName === 'string' ? data.customerName : 'Customer',
    eligiblePurchaseAmount: roundMoneyInt(
      Number(data.eligiblePurchaseAmount) || 0,
    ),
    couponDiscountAmount: roundMoneyInt(Number(data.couponDiscountAmount) || 0),
    commissionAmount: roundMoneyInt(Number(data.commissionAmount) || 0),
    status,
    ...(data.deliveryMode === 'text' || data.deliveryMode === 'template'
      ? {deliveryMode: data.deliveryMode}
      : {}),
    attempts: Math.max(0, Math.round(Number(data.attempts) || 0)),
    ...(typeof data.metaMessageId === 'string' && data.metaMessageId
      ? {metaMessageId: data.metaMessageId}
      : {}),
    ...(typeof data.lastError === 'string' && data.lastError
      ? {lastError: data.lastError}
      : {}),
    createdAt:
      typeof data.createdAt === 'string'
        ? data.createdAt
        : new Date(0).toISOString(),
    updatedAt:
      typeof data.updatedAt === 'string'
        ? data.updatedAt
        : new Date(0).toISOString(),
    ...(typeof data.sentAt === 'string' && data.sentAt
      ? {sentAt: data.sentAt}
      : {}),
  };
}

export interface AdminCouponsOverview {
  whatsappConfigured: boolean;
  hasTemplateFallback: boolean;
  kpis: {
    totalCouponOrders: number;
    totalEligiblePurchaseAmount: number;
    totalCustomerSavings: number;
    totalPartnerCommission: number;
    sentCount: number;
    failedCount: number;
    pendingCount: number;
  };
  ownerSummary: Array<{
    owner: CouponOwnerName;
    canonicalCode: CanonicalCouponCode;
    whatsappLocal: string;
    usesCount: number;
    eligiblePurchaseAmount: number;
    commissionAmount: number;
  }>;
  notifications: CouponNotificationRecord[];
}

export async function listCouponNotificationsAdmin(): Promise<AdminCouponsOverview> {
  const cfg = getWhatsAppConfig();
  const snap = await getDocs(
    query(collection(db, COUPON_NOTIFICATIONS_COLLECTION), limit(250)),
  );
  const notifications = snap.docs
    .map((d) =>
      mapCouponNotificationDoc(d.id, d.data() as Record<string, unknown>),
    )
    .sort(
      (a, b) =>
        (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
    );

  const ownerMap = new Map<
    CouponOwnerName,
    {usesCount: number; eligiblePurchaseAmount: number; commissionAmount: number}
  >();
  for (const entry of APPROVED_COUPONS) {
    ownerMap.set(entry.owner, {
      usesCount: 0,
      eligiblePurchaseAmount: 0,
      commissionAmount: 0,
    });
  }

  let totalEligiblePurchaseAmount = 0;
  let totalCustomerSavings = 0;
  let totalPartnerCommission = 0;
  let sentCount = 0;
  let failedCount = 0;
  let pendingCount = 0;

  for (const rec of notifications) {
    totalEligiblePurchaseAmount += rec.eligiblePurchaseAmount;
    totalCustomerSavings += rec.couponDiscountAmount;
    totalPartnerCommission += rec.commissionAmount;

    if (rec.status === 'sent') sentCount += 1;
    else if (rec.status === 'failed') failedCount += 1;
    else pendingCount += 1;

    const bucket = ownerMap.get(rec.couponOwner);
    if (bucket) {
      bucket.usesCount += 1;
      bucket.eligiblePurchaseAmount += rec.eligiblePurchaseAmount;
      bucket.commissionAmount += rec.commissionAmount;
    }
  }

  return {
    whatsappConfigured: cfg.configured,
    hasTemplateFallback: Boolean(cfg.templateName),
    kpis: {
      totalCouponOrders: notifications.length,
      totalEligiblePurchaseAmount,
      totalCustomerSavings,
      totalPartnerCommission,
      sentCount,
      failedCount,
      pendingCount,
    },
    ownerSummary: APPROVED_COUPONS.map((c) => {
      const stats = ownerMap.get(c.owner)!;
      return {
        owner: c.owner,
        canonicalCode: c.canonicalCode,
        whatsappLocal: c.whatsappLocal,
        ...stats,
      };
    }),
    notifications,
  };
}
