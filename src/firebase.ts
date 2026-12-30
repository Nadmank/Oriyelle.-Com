import {getApp, getApps, initializeApp} from 'firebase/app';
import {getFirestore, initializeFirestore} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBvF4oCNdGC-ovAWwFGEwQsdO3p2AA93DY',
  authDomain: 'cakefest-1af5c.firebaseapp.com',
  projectId: 'cakefest-1af5c',
  storageBucket: 'cakefest-1af5c.firebasestorage.app',
  messagingSenderId: '527092804760',
  appId: '1:527092804760:web:966a6f389d6ffdda7274ed',
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createClientFirestore() {
  try {
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createClientFirestore();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: null,
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(
    error instanceof Error ? error.message : 'Database operation failed.',
  );
}
