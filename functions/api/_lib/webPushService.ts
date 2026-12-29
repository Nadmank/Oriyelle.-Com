import {
  generateVapidKeyPair,
  sendWebPushMessage,
  type WebPushNotificationPayload,
  type WebPushSubscriptionInput,
  type WebPushVapidKeys,
} from '../../../src/utils/webPushCrypto';
import {
  fsDeleteDoc,
  fsGetDoc,
  fsListCollection,
  fsQueryEquals,
  fsSetDocMerge,
  type FirestoreEnv,
} from './firestoreRest';

const SETTINGS_COLLECTION = 'platformSettings';
const VAPID_DOC_ID = 'webPushVapid';
const PUSH_SUBSCRIPTIONS_COLLECTION = 'pushSubscriptions';

export type EdgePushRole = 'admin' | 'seller' | 'customer';

let cachedEdgeVapid: WebPushVapidKeys | null = null;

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

export async function getOrCreateVapidKeysEdge(
  env: FirestoreEnv,
): Promise<WebPushVapidKeys> {
  if (cachedEdgeVapid) return cachedEdgeVapid;

  const doc = await fsGetDoc(env, SETTINGS_COLLECTION, VAPID_DOC_ID);
  if (
    doc &&
    typeof doc.data.publicKey === 'string' &&
    doc.data.publicKey.trim() &&
    typeof doc.data.privateJwk === 'string' &&
    doc.data.privateJwk.trim()
  ) {
    cachedEdgeVapid = {
      publicKey: doc.data.publicKey.trim(),
      privateJwk: doc.data.privateJwk.trim(),
      subject:
        typeof doc.data.subject === 'string' && doc.data.subject.trim()
          ? doc.data.subject.trim()
          : 'mailto:support@oriyelle.com',
    };
    return cachedEdgeVapid;
  }

  const generated = await generateVapidKeyPair('mailto:support@oriyelle.com');
  await fsSetDocMerge(env, SETTINGS_COLLECTION, VAPID_DOC_ID, {
    publicKey: generated.publicKey,
    privateJwk: generated.privateJwk,
    subject: generated.subject,
    createdAt: new Date().toISOString(),
  });
  cachedEdgeVapid = generated;
  return generated;
}

export function validatePushSubscriptionEdge(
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
  return {endpoint, keys: {p256dh, auth}};
}

export async function savePushSubscriptionEdge(
  env: FirestoreEnv,
  input: {
    role: EdgePushRole;
    subscription: WebPushSubscriptionInput;
    sellerId?: string;
    customerId?: string;
    customerPhone?: string;
    userAgent?: string;
  },
) {
  const id = await sha256Hex(`${input.role}:${input.subscription.endpoint}`);
  const now = new Date().toISOString();
  await fsSetDocMerge(env, PUSH_SUBSCRIPTIONS_COLLECTION, id, {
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
  });
  return {id, role: input.role};
}

export async function removePushSubscriptionEdge(
  env: FirestoreEnv,
  role: EdgePushRole,
  endpoint: string,
): Promise<void> {
  const clean = endpoint.trim();
  if (!clean) return;
  const id = await sha256Hex(`${role}:${clean}`);
  await fsDeleteDoc(env, PUSH_SUBSCRIPTIONS_COLLECTION, id);
}

export async function dispatchWebPushEdge(
  env: FirestoreEnv,
  input: {
    role: EdgePushRole;
    payload: WebPushNotificationPayload;
    sellerId?: string;
    customerPhone?: string;
  },
): Promise<{sent: number; failed: number; total: number}> {
  const docs = await fsQueryEquals(
    env,
    PUSH_SUBSCRIPTIONS_COLLECTION,
    'role',
    input.role,
    300,
  );
  const subs = docs.filter((d) => {
    const endpoint = typeof d.data.endpoint === 'string' ? d.data.endpoint : '';
    const p256dh = typeof d.data.p256dh === 'string' ? d.data.p256dh : '';
    const auth = typeof d.data.auth === 'string' ? d.data.auth : '';
    if (!endpoint || !p256dh || !auth) return false;
    if (input.sellerId && d.data.sellerId !== input.sellerId) return false;
    if (input.customerPhone && d.data.customerPhone !== input.customerPhone) {
      return false;
    }
    return true;
  });

  if (subs.length === 0) {
    return {sent: 0, failed: 0, total: 0};
  }

  const vapid = await getOrCreateVapidKeysEdge(env);
  let sent = 0;
  let failed = 0;

  await Promise.all(
    subs.map(async (d) => {
      try {
        const res = await sendWebPushMessage(
          {
            endpoint: String(d.data.endpoint),
            keys: {
              p256dh: String(d.data.p256dh),
              auth: String(d.data.auth),
            },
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
            await fsDeleteDoc(env, PUSH_SUBSCRIPTIONS_COLLECTION, d.id).catch(
              () => {},
            );
          }
        }
      } catch (err) {
        failed += 1;
        console.error('Edge Web Push error:', err);
      }
    }),
  );

  return {sent, failed, total: subs.length};
}

export async function getPushSubscriptionStatsEdge(env: FirestoreEnv): Promise<{
  admin: number;
  seller: number;
  customer: number;
}> {
  const docs = await fsListCollection(env, PUSH_SUBSCRIPTIONS_COLLECTION, 500);
  let admin = 0;
  let seller = 0;
  let customer = 0;
  for (const d of docs) {
    const role = d.data.role;
    if (role === 'admin') admin += 1;
    else if (role === 'seller') seller += 1;
    else if (role === 'customer') customer += 1;
  }
  return {admin, seller, customer};
}
