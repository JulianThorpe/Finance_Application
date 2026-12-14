import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore';

// Fallbacks keep the module loadable when env vars are absent (e.g. Node test
// runs that import the data layer). In the browser, real values from
// .env.local take precedence. The fallbacks are non-functional placeholders —
// they never reach a real backend because tests talk only to the emulator.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-finance.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-finance',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-finance.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'demo-app-id',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Offline persistence relies on IndexedDB, which exists in browsers but not in
// the Node test environment. Guard so importing this module under Node (e.g. in
// data-layer tests that supply their own emulator-connected Firestore) does not
// crash while still giving the real app full offline support.
export const db =
  typeof indexedDB !== 'undefined'
    ? initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      })
    : initializeFirestore(app, {});

// Only the dev server may use the emulator. A production build made with VITE_USE_EMULATOR=true
// still set in .env.local once shipped an app that signed in and synced against 127.0.0.1.
if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
