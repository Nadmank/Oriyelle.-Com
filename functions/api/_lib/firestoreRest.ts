// Lightweight Firestore REST v1 client for Cloudflare Pages Functions.
// Mirrors Firebase JS SDK reads/writes against the exact same collections.

export interface FirestoreEnv {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
}

export interface FirestoreDoc<T = Record<string, unknown>> {
  id: string;
  data: T;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  timestampValue?: string;
  arrayValue?: {values?: FirestoreValue[]};
  mapValue?: {fields?: Record<string, FirestoreValue>};
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

const DEFAULT_PROJECT_ID = 'cakefest-1af5c';

function getBaseUrl(env: FirestoreEnv): string {
  const projectId = (env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID).trim();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
}

function withKey(url: string, env: FirestoreEnv): string {
  const apiKey = (env.FIREBASE_API_KEY || '').trim();
  if (!apiKey) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}key=${encodeURIComponent(apiKey)}`;
}

function decodeValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values ?? []).map((item) => decodeValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields ?? {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return {nullValue: null};
  }
  if (typeof val === 'boolean') {
    return {booleanValue: val};
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return {doubleValue: 0};
    if (Number.isInteger(val)) return {integerValue: String(val)};
    return {doubleValue: val};
  }
  if (typeof val === 'string') {
    return {stringValue: val};
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map((v) => encodeValue(v)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue;
      fields[k] = encodeValue(v);
    }
    return {mapValue: {fields}};
  }
  return {stringValue: String(val)};
}

function encodeFields(
  data: Record<string, unknown>,
): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    fields[k] = encodeValue(v);
  }
  return fields;
}

function parseDoc(raw: FirestoreRestDocument): FirestoreDoc {
  const name = raw.name || '';
  const parts = name.split('/');
  const id = parts[parts.length - 1] || '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw.fields ?? {})) {
    data[k] = decodeValue(v);
  }
  return {id, data};
}

function docPath(collectionName: string, docId: string): string {
  return `${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
}

async function readErrorText(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.slice(0, 300);
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function fsGetDoc(
  env: FirestoreEnv,
  collectionName: string,
  docId: string,
): Promise<FirestoreDoc | null> {
  if (!docId) return null;
  const url = withKey(
    `${getBaseUrl(env)}/${docPath(collectionName, docId)}`,
    env,
  );
  const res = await fetch(url, {method: 'GET'});
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore GET failed (${res.status}): ${await readErrorText(res)}`);
  }
  const json = (await res.json()) as FirestoreRestDocument;
  return parseDoc(json);
}

export async function fsAddDoc(
  env: FirestoreEnv,
  collectionName: string,
  data: Record<string, unknown>,
): Promise<FirestoreDoc> {
  const url = withKey(
    `${getBaseUrl(env)}/${encodeURIComponent(collectionName)}`,
    env,
  );
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({fields: encodeFields(data)}),
  });
  if (!res.ok) {
    throw new Error(`Firestore CREATE failed (${res.status}): ${await readErrorText(res)}`);
  }
  const json = (await res.json()) as FirestoreRestDocument;
  return parseDoc(json);
}

export async function fsSetDocMerge(
  env: FirestoreEnv,
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
): Promise<FirestoreDoc> {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  const params = new URLSearchParams();
  for (const [k] of entries) {
    params.append('updateMask.fieldPaths', k);
  }
  const qs = params.toString();
  const base = `${getBaseUrl(env)}/${docPath(collectionName, docId)}`;
  const url = withKey(qs ? `${base}?${qs}` : base, env);
  const fields = encodeFields(Object.fromEntries(entries));
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({fields}),
  });
  if (!res.ok) {
    throw new Error(`Firestore PATCH failed (${res.status}): ${await readErrorText(res)}`);
  }
  const json = (await res.json()) as FirestoreRestDocument;
  return parseDoc(json);
}

export async function fsUpdateDoc(
  env: FirestoreEnv,
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
): Promise<FirestoreDoc> {
  return fsSetDocMerge(env, collectionName, docId, data);
}

export async function fsDeleteDoc(
  env: FirestoreEnv,
  collectionName: string,
  docId: string,
): Promise<void> {
  const url = withKey(
    `${getBaseUrl(env)}/${docPath(collectionName, docId)}`,
    env,
  );
  const res = await fetch(url, {method: 'DELETE'});
  if (!res.ok && res.status !== 404) {
    throw new Error(`Firestore DELETE failed (${res.status}): ${await readErrorText(res)}`);
  }
}

export async function fsQueryEquals(
  env: FirestoreEnv,
  collectionName: string,
  fieldPath: string,
  value: string,
  maxDocs?: number,
): Promise<FirestoreDoc[]> {
  const url = withKey(`${getBaseUrl(env)}:runQuery`, env);
  const structuredQuery: Record<string, unknown> = {
    from: [{collectionId: collectionName}],
    where: {
      fieldFilter: {
        field: {fieldPath},
        op: 'EQUAL',
        value: encodeValue(value),
      },
    },
  };
  if (typeof maxDocs === 'number' && maxDocs > 0) {
    structuredQuery.limit = maxDocs;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({structuredQuery}),
  });
  if (!res.ok) {
    throw new Error(`Firestore QUERY failed (${res.status}): ${await readErrorText(res)}`);
  }
  const rows = (await res.json()) as Array<{document?: FirestoreRestDocument}>;
  return rows
    .filter((row): row is {document: FirestoreRestDocument} => Boolean(row.document))
    .map((row) => parseDoc(row.document));
}

export async function fsListCollection(
  env: FirestoreEnv,
  collectionName: string,
  maxDocs = 500,
): Promise<FirestoreDoc[]> {
  const url = withKey(`${getBaseUrl(env)}:runQuery`, env);
  const structuredQuery: Record<string, unknown> = {
    from: [{collectionId: collectionName}],
    limit: maxDocs,
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({structuredQuery}),
  });
  if (!res.ok) {
    throw new Error(`Firestore LIST failed (${res.status}): ${await readErrorText(res)}`);
  }
  const rows = (await res.json()) as Array<{document?: FirestoreRestDocument}>;
  return rows
    .filter((row): row is {document: FirestoreRestDocument} => Boolean(row.document))
    .map((row) => parseDoc(row.document));
}
