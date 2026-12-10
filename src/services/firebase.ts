import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  doc,
  getDocFromServer,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Inisialisasi Firebase App (gunakan singleton jika sudah ada agar tidak duplikat dengan googleAuth.ts)
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Inisialisasi Firestore Database:
// - Gunakan memoryLocalCache() agar tidak macet di IndexedDB multi-tab lock pada iframe/browser
//   (cache persisten lokal sudah ditangani oleh localStorage + outbox sinkronisasi aplikasi).
// - Gunakan experimentalForceLongPolling: true agar transport tidak menggantung >10 detik
//   pada proxy kantor, firewall, jaringan seluler, atau iframe preview.
function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch (err) {
    console.warn('Fallback ke getFirestore standar:', err);
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db: Firestore = createFirestoreInstance();

// Inisialisasi Firebase Authentication
export const auth = getAuth(app);

// Error Handling Enum & Interfaces sesuai standar Firestore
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
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Uji coba koneksi ke server Firestore saat aplikasi startup
export async function testConnection(): Promise<boolean> {
  try {
    const testDocRef = doc(db, 'test', 'connection');
    await getDocFromServer(testDocRef);
    console.log('✅ Firebase Firestore Terhubung Sukses (Database ID:', firebaseConfig.firestoreDatabaseId, ')');
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('⚠️ Firebase Client Offline, data lokal & antrean outbox akan digunakan sementara.');
    } else {
      console.warn('⚠️ Firebase Connection Check Notice:', error);
    }
    return false;
  }
}

// Jalankan tes koneksi saat aplikasi startup
testConnection().catch((err) => console.warn('Koneksi Firestore awal:', err));
