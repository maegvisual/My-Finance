import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  User,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  setLogLevel,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

let app: FirebaseApp;
let db: Firestore | null = null;
let authInstance: Auth;

try {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(app);
} catch {
  app =
    getApps().length > 0
      ? getApp()
      : initializeApp(firebaseConfig, 'fallback-app');
  authInstance = getAuth(app);
}

try {
  setLogLevel('silent');
} catch {
  // ignore log-level configuration errors
}

try {
  const configuredDbId = (
    firebaseConfig as { firestoreDatabaseId?: string }
  ).firestoreDatabaseId;
  db = configuredDbId
    ? getFirestore(app, configuredDbId)
    : getFirestore(app);
} catch {
  db = null;
}

export { db };
export const auth = authInstance;

const FIRESTORE_DISABLED_SESSION_KEY = 'mi_presupuesto_firestore_disabled_v1';
let firestoreDisabledForSession = (() => {
  try {
    return (
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(FIRESTORE_DISABLED_SESSION_KEY) === '1'
    );
  } catch {
    return false;
  }
})();
let firestoreAvailabilityPromise: Promise<boolean> | null = null;

export function isFirestoreDisabledForSession(): boolean {
  return firestoreDisabledForSession || db === null;
}

export function disableFirestoreForSession(): void {
  firestoreDisabledForSession = true;
  firestoreAvailabilityPromise = Promise.resolve(false);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(FIRESTORE_DISABLED_SESSION_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
  if (db) {
    try {
      void disableNetwork(db).catch(() => {});
    } catch {
      // ignore network disable errors
    }
  }
}

export async function checkFirestoreAvailable(): Promise<boolean> {
  if (isFirestoreDisabledForSession()) {
    return false;
  }
  if (firestoreAvailabilityPromise) {
    return firestoreAvailabilityPromise;
  }

  firestoreAvailabilityPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch('/api/firebase/status', {
          method: 'GET',
          signal: controller.signal,
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as { firestoreAvailable?: boolean };
          if (data.firestoreAvailable === true) {
            return true;
          }
          disableFirestoreForSession();
          return false;
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Server status endpoint unavailable (e.g. static preview); probe once silently below
    }

    if (!db) {
      disableFirestoreForSession();
      return false;
    }

    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code).toLowerCase()
          : '';
      if (code === 'permission-denied') {
        return true;
      }
      disableFirestoreForSession();
      return false;
    }
  })();

  return firestoreAvailabilityPromise;
}

export const GMAIL_SCOPES: string[] = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
];

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
for (const scope of GMAIL_SCOPES) {
  googleProvider.addScope(scope);
}

// In-memory cache ONLY for Google OAuth access token (never localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
const tokenSubscribers = new Set<(token: string | null) => void>();

function notifyTokenSubscribers() {
  for (const cb of tokenSubscribers) {
    cb(cachedGmailAccessToken);
  }
}

export function setGmailAccessToken(token: string | null): void {
  cachedGmailAccessToken = token && token.trim() ? token.trim() : null;
  notifyTokenSubscribers();
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  if (cachedGmailAccessToken !== null) {
    cachedGmailAccessToken = null;
    notifyTokenSubscribers();
  }
}

export function subscribeGmailAccessToken(
  callback: (token: string | null) => void
): () => void {
  tokenSubscribers.add(callback);
  callback(cachedGmailAccessToken);
  return () => {
    tokenSubscribers.delete(callback);
  };
}

// Automatically clear in-memory access token when user signs out
onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearGmailAccessToken();
  }
});

export async function connectGoogleForGmail(): Promise<{
  user: User;
  accessToken: string;
}> {
  const currentUser = auth.currentUser;
  let result;

  if (!currentUser) {
    result = await signInWithPopup(auth, googleProvider);
  } else {
    const hasGoogleLinked = currentUser.providerData.some(
      (p) => p.providerId === 'google.com'
    );
    if (hasGoogleLinked) {
      result = await reauthenticateWithPopup(currentUser, googleProvider);
    } else {
      try {
        result = await linkWithPopup(currentUser, googleProvider);
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code)
            : '';
        if (code === 'auth/provider-already-linked') {
          result = await reauthenticateWithPopup(currentUser, googleProvider);
        } else {
          throw err;
        }
      }
    }
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'No se recibió el token de acceso de Google para Gmail. Asegúrate de otorgar los permisos solicitados.'
    );
  }

  setGmailAccessToken(credential.accessToken);
  return { user: result.user, accessToken: credential.accessToken };
}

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
}
