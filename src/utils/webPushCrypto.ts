// Portable RFC 8291 (aes128gcm) & RFC 8292 (VAPID ES256) Web Push implementation
// using pure Web Crypto API (runs identically on Node.js 20+ and Cloudflare Workers).

export interface WebPushVapidKeys {
  publicKey: string;
  privateJwk: string;
  subject: string;
}

export interface WebPushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface WebPushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
  badge?: string;
  tag?: string;
}

const textEncoder = new TextEncoder();

export function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function generateVapidKeyPair(
  subject = 'mailto:support@oriyelle.com',
): Promise<WebPushVapidKeys> {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    {name: 'ECDSA', namedCurve: 'P-256'},
    true,
    ['sign', 'verify'],
  );
  const rawPublic = new Uint8Array(
    await globalThis.crypto.subtle.exportKey('raw', keyPair.publicKey),
  );
  const privateJwkObj = await globalThis.crypto.subtle.exportKey(
    'jwk',
    keyPair.privateKey,
  );
  return {
    publicKey: toBase64Url(rawPublic),
    privateJwk: JSON.stringify(privateJwkObj),
    subject,
  };
}

export async function createVapidAuthorizationHeader(
  endpoint: string,
  vapid: WebPushVapidKeys,
): Promise<string> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;

  const headerPart = toBase64Url(
    textEncoder.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})),
  );
  const payloadPart = toBase64Url(
    textEncoder.encode(
      JSON.stringify({
        aud: audience,
        exp,
        sub: vapid.subject || 'mailto:support@oriyelle.com',
      }),
    ),
  );

  const signingInput = `${headerPart}.${payloadPart}`;
  const jwk = JSON.parse(vapid.privateJwk) as JsonWebKey;
  const privateKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    jwk,
    {name: 'ECDSA', namedCurve: 'P-256'},
    false,
    ['sign'],
  );

  const signature = new Uint8Array(
    await globalThis.crypto.subtle.sign(
      {name: 'ECDSA', hash: 'SHA-256'},
      privateKey,
      toArrayBuffer(textEncoder.encode(signingInput)),
    ),
  );

  const jwt = `${signingInput}.${toBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

export async function encryptWebPushPayload(
  subscription: WebPushSubscriptionInput,
  payload: WebPushNotificationPayload,
): Promise<Uint8Array> {
  const uaPublic = fromBase64Url(subscription.keys.p256dh);
  const authSecret = fromBase64Url(subscription.keys.auth);

  if (uaPublic.length !== 65 || authSecret.length < 16) {
    throw new Error('Invalid Web Push subscription keys.');
  }

  const uaPublicKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublic),
    {name: 'ECDH', namedCurve: 'P-256'},
    false,
    [],
  );

  const asKeyPair = await globalThis.crypto.subtle.generateKey(
    {name: 'ECDH', namedCurve: 'P-256'},
    true,
    ['deriveBits'],
  );

  const asPublic = new Uint8Array(
    await globalThis.crypto.subtle.exportKey('raw', asKeyPair.publicKey),
  );

  const ecdhSecret = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      {name: 'ECDH', public: uaPublicKey},
      asKeyPair.privateKey,
      256,
    ),
  );

  const ecdhHkdfKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(ecdhSecret),
    'HKDF',
    false,
    ['deriveBits'],
  );

  const webPushInfoPrefix = textEncoder.encode('WebPush: info\0');
  const keyInfo = concatBytes(webPushInfoPrefix, uaPublic, asPublic);
  const ikm = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(authSecret),
        info: toArrayBuffer(keyInfo),
      },
      ecdhHkdfKey,
      256,
    ),
  );

  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const ikmHkdfKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(ikm),
    'HKDF',
    false,
    ['deriveBits'],
  );

  const cek = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(
          textEncoder.encode('Content-Encoding: aes128gcm\0'),
        ),
      },
      ikmHkdfKey,
      128,
    ),
  );

  const nonce = new Uint8Array(
    await globalThis.crypto.subtle.deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: toArrayBuffer(salt),
        info: toArrayBuffer(textEncoder.encode('Content-Encoding: nonce\0')),
      },
      ikmHkdfKey,
      96,
    ),
  );

  const plaintextBytes = textEncoder.encode(JSON.stringify(payload));
  const paddedPlaintext = concatBytes(plaintextBytes, Uint8Array.from([0x02]));

  const aesKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cek),
    'AES-GCM',
    false,
    ['encrypt'],
  );

  const ciphertext = new Uint8Array(
    await globalThis.crypto.subtle.encrypt(
      {name: 'AES-GCM', iv: toArrayBuffer(nonce)},
      aesKey,
      toArrayBuffer(paddedPlaintext),
    ),
  );

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  // Record size = 4096 (0x00001000)
  header[16] = 0x00;
  header[17] = 0x00;
  header[18] = 0x10;
  header[19] = 0x00;
  header[20] = asPublic.length;
  header.set(asPublic, 21);

  return concatBytes(header, ciphertext);
}

export async function sendWebPushMessage(
  subscription: WebPushSubscriptionInput,
  payload: WebPushNotificationPayload,
  vapid: WebPushVapidKeys,
): Promise<{ok: boolean; status: number; expired: boolean}> {
  const encryptedBody = await encryptWebPushPayload(subscription, payload);
  const authHeader = await createVapidAuthorizationHeader(
    subscription.endpoint,
    vapid,
  );

  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '86400',
      Urgency: 'high',
    },
    body: toArrayBuffer(encryptedBody),
  });

  const expired = res.status === 404 || res.status === 410;
  return {ok: res.ok, status: res.status, expired};
}
