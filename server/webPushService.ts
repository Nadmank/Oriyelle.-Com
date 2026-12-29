import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  generateVapidKeyPair,
  sendWebPushMessage,
  type WebPushNotificationPayload,
  type WebPushSubscriptionInput,
  type WebPushVapidKeys,
} from '../src/utils/webPushCrypto.ts';
import {db, SETTINGS_COLLECTION} from './marketplaceStore.ts';

const VAPID_DOC_ID = 'webPushVapid';
const PUSH_SUBSCRIPTIONS_COLLECTION = 'pushSubscriptions';

export type PushRole = 'admin' | 'seller' | 'customer';

export interface StoredPushSubscription {
  id: string;
  role: PushRole;
  sellerId?: string;
  customerId?: string;
  customerPhone?: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

let cachedVapid: WebPushVapidKeys | null = null;
let vapidInFlight: Promise<WebPushVapidKeys> | null = null;

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = new Uint8Array(
    await globalThis.crypto.subtle.digest('SHA-256', bytes),
  );
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export async function getOrCreateVapidKeysServer(): Promise<WebPushVapidKeys> {
  if (cachedVapid) return cachedVapid;
  if (vapidInFlight) return vapidInFlight;

  vapidInFlight = (async () => {
    const envPub = process.env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim();
    const envPriv = process.env.WEB_PUSH_VAPID_PRIVATE_JWK?.trim();
    if (envPub && envPriv) {
      cachedVapid = {
        publicKey: envPub,
        privateJwk: envPriv,
        subject: 'mailto:support@oriyelle.com',
      };
      return cachedVapid;
    }

    const ref = doc(db, SETTINGS_COLLECTION, VAPID_DOC_ID);
    const snap = await getDocFromServer(ref);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (
        typeof data.publicKey === 'string' &&
        data.publicKey.trim() &&
        typeof data.privateJwk === 'string' &&
        data.privateJwk.trim()
      ) {
        cachedVapid = {
          publicKey: data.publicKey.trim(),
          privateJwk: data.privateJwk.trim(),
          subject:
            typeof data.subject === 'string' && data.subject.trim()
              ? data.subject.trim()
              : 'mailto:support@oriyelle.com',
        };
        return cachedVapid;
      }
    }

    const generated = await generateVapidKeyPair('mailto:support@oriyelle.com');
    await setDoc(ref, {
      publicKey: generated.publicKey,
      privateJwk: generated.privateJwk,
      subject: generated.subject,
      createdAt: new Date().toISOString(),
    });
    cachedVapid = generated;
    return generated;
  })();

  try {
    return await vapidInFlight;
  } finally {
    vapidInFlight = null;
  }
}

export function validatePushSubscriptionInput(
  raw: unknown,
): WebPushSubscriptionInput {
  if (!raw || typeof raw !== 'object') {
    throw new Error('সঠিক পুশ সাবস্ক্রিপশন পাওয়া যায়নি।');
  }
  const obj = raw as Record<string, unknown>;
  const endpoint = typeof obj.endpoint === 'string' ? obj.endpoint.trim() : '';
  let validUrl = false;
  try {
    const parsed = new URL(endpoint);
    validUrl = parsed.protocol === 'https:';
  } catch {
    validUrl = false;
  }
  const keys =
    obj.keys && typeof obj.keys === 'object'
      ? (obj.keys as Record<string, unknown>)
      : {};
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';

  if (!validUrl || !p256dh || !auth) {
    throw new Error('অসম্পূর্ণ ব্রাউজার পুশ কী।');
  }

  return {
    endpoint,
    keys: {p256dh, auth},
  };
}

export async function savePushSubscriptionServer(input: {
  role: PushRole;
  subscription: WebPushSubscriptionInput;
  sellerId?: string;
  customerId?: string;
  customerPhone?: string;
  userAgent?: string;
}): Promise<StoredPushSubscription> {
  const id = await sha256Hex(`${input.role}:${input.subscription.endpoint}`);
  const ref = doc(db, PUSH_SUBSCRIPTIONS_COLLECTION, id);
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    role: input.role,
    endpoint: input.subscription.endpoint,
    p256dh: input.subscription.keys.p256dh,
    auth: input.subscription.keys.auth,
    updatedAt: now,
    createdAt: now,
    ...(input.sellerId ? {sellerId: input.sellerId} : {}),
    ...(input.customerId ? {customerId: input.customerId} : {}),
    ...(input.customerPhone ? {customerPhone: input.customerPhone} : {}),
    ...(input.userAgent ? {userAgent: input.userAgent.slice(0, 180)} : {}),
  };

  await setDoc(ref, payload, {merge: true});
  return {
    id,
    role: input.role,
    endpoint: input.subscription.endpoint,
    p256dh: input.subscription.keys.p256dh,
    auth: input.subscription.keys.auth,
    createdAt: now,
    updatedAt: now,
    ...(input.sellerId ? {sellerId: input.sellerId} : {}),
    ...(input.customerId ? {customerId: input.customerId} : {}),
    ...(input.customerPhone ? {customerPhone: input.customerPhone} : {}),
  };
}

export async function removePushSubscriptionServer(
  role: PushRole,
  endpoint: string,
): Promise<void> {
  const clean = endpoint.trim();
  if (!clean) return;
  const id = await sha256Hex(`${role}:${clean}`);
  await deleteDoc(doc(db, PUSH_SUBSCRIPTIONS_COLLECTION, id));
}

async function listPushSubscriptionsByRoleServer(
  role: PushRole,
  filter?: {sellerId?: string; customerPhone?: string},
): Promise<StoredPushSubscription[]> {
  const snap = await getDocsFromServer(
    query(
      collection(db, PUSH_SUBSCRIPTIONS_COLLECTION),
      where('role', '==', role),
      limit(300),
    ),
  );
  return snap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        role: (typeof data.role === 'string' ? data.role : role) as PushRole,
        sellerId:
          typeof data.sellerId === 'string' ? data.sellerId : undefined,
        customerId:
          typeof data.customerId === 'string' ? data.customerId : undefined,
        customerPhone:
          typeof data.customerPhone === 'string'
            ? data.customerPhone
            : undefined,
        endpoint: typeof data.endpoint === 'string' ? data.endpoint : '',
        p256dh: typeof data.p256dh === 'string' ? data.p256dh : '',
        auth: typeof data.auth === 'string' ? data.auth : '',
        createdAt:
          typeof data.createdAt === 'string'
            ? data.createdAt
            : new Date(0).toISOString(),
        updatedAt:
          typeof data.updatedAt === 'string'
            ? data.updatedAt
            : new Date(0).toISOString(),
      };
    })
    .filter((sub) => {
      if (!sub.endpoint || !sub.p256dh || !sub.auth) return false;
      if (filter?.sellerId && sub.sellerId !== filter.sellerId) return false;
      if (filter?.customerPhone && sub.customerPhone !== filter.customerPhone) {
        return false;
      }
      return true;
    });
}

export async function dispatchWebPushServer(input: {
  role: PushRole;
  payload: WebPushNotificationPayload;
  sellerId?: string;
  customerPhone?: string;
}): Promise<{sent: number; failed: number; total: number}> {
  const subs = await listPushSubscriptionsByRoleServer(input.role, {
    sellerId: input.sellerId,
    customerPhone: input.customerPhone,
  });
  if (subs.length === 0) {
    return {sent: 0, failed: 0, total: 0};
  }

  const vapid = await getOrCreateVapidKeysServer();
  let sent = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (sub) => {
      try {
        const res = await sendWebPushMessage(
          {
            endpoint: sub.endpoint,
            keys: {p256dh: sub.p256dh, auth: sub.auth},
          },
          {
            icon: '/oriyelle-icon-192.png',
            badge: '/oriyelle-icon-192.png',
            ...input.payload,
          },
          vapid,
        );
        if (res.ok) {
          sent += 1;
        } else {
          failed += 1;
          if (res.expired) {
            await deleteDoc(
              doc(db, PUSH_SUBSCRIPTIONS_COLLECTION, sub.id),
            ).catch(() => {});
          }
        }
      } catch (err) {
        failed += 1;
        console.error('Web Push delivery error:', err);
      }
    }),
  );

  return {sent, failed, total: subs.length};
}

export async function getPushSubscriptionStatsServer(): Promise<{
  admin: number;
  seller: number;
  customer: number;
}> {
  const snap = await getDocsFromServer(
    query(collection(db, PUSH_SUBSCRIPTIONS_COLLECTION), limit(500)),
  );
  let admin = 0;
  let seller = 0;
  let customer = 0;
  for (const d of snap.docs) {
    const role = (d.data() as Record<string, unknown>).role;
    if (role === 'admin') admin += 1;
    else if (role === 'seller') seller += 1;
    else if (role === 'customer') customer += 1;
  }
  return {admin, seller, customer};
}
