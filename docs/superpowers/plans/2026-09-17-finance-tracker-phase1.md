# Finance Tracker — Phase 1 (Balances & Net Worth) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship an installable PWA where a single logged-in user can manage accounts, update balances, and see their total net worth, synced in real time across all their devices and usable offline.

**Architecture:** React + Vite + TypeScript single-page PWA. Firebase provides Auth (login), Cloud Firestore (data + built-in real-time sync + offline persistence), and Hosting (serving the app). Pure business logic (net-worth calculation) is isolated from Firebase so it can be unit-tested without the network. Firestore Security Rules restrict every user to their own data and are tested against the Firebase emulator.

**Tech Stack:** React 18, Vite, TypeScript, Tailwind CSS, Firebase (Auth, Firestore, Hosting), `vite-plugin-pwa`, Vitest + React Testing Library, `@firebase/rules-unit-testing` + Firebase emulator.

**Spec:** `docs/superpowers/specs/2026-09-17-finance-tracker-design.md`

## Global Constraints

- **No paid services.** Only Firebase free "Spark" plan features. No paid aggregators, no billing enabled.
- **Single user.** No sharing/household logic. All data namespaced under `users/{uid}`.
- **Free-tier only.** Do not use Firestore composite indexes or features that force a billing upgrade.
- **Security rules first.** No Firestore access path may exist that isn't covered by a rules test.
- **TDD.** Every task writes a failing test before implementation where a test is feasible (pure logic, rules, data layer, components).
- **Node version:** Node 20 LTS or newer.
- **Currency:** single default currency per the spec; store amounts as numbers representing major units (e.g. dollars). No multi-currency in Phase 1.
- **Account types:** `checking | savings | credit | investment | cash | loan | other`. `credit` and `loan` are liabilities (subtract from net worth); all others are assets.
- **Balance sign convention:** `balance` is always stored as a **non-negative magnitude**. Liability vs asset is derived from `type`, never from the sign of `balance`.

---

### Task 1: Project scaffold (Vite + React + TS + Tailwind + Vitest)

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `index.html`, `postcss.config.js`, `tailwind.config.js`, `src/index.css`, `src/main.tsx`, `src/App.tsx`, `.gitignore`
- Test: `src/App.test.tsx`, `src/test/setup.ts`

**Interfaces:**
- Consumes: nothing (first task).
- Produces: a runnable Vite dev server, a `test` npm script running Vitest in jsdom, and a root `<App />` component rendering a heading `Finance Tracker`.

- [ ] **Step 1: Initialize the project and install dependencies**

Run from the repo root (`C:/Julian's Folder/Documents/Financials`):

```bash
npm create vite@latest . -- --template react-ts
npm install
npm install -D tailwindcss postcss autoprefixer vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
npx tailwindcss init -p
```

If `npm create vite` refuses because the directory is non-empty, run it in a temp dir and copy files in, preserving the existing `docs/` and `.git/`.

- [ ] **Step 2: Configure Tailwind**

`tailwind.config.js`:

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: [],
};
```

Replace `src/index.css` with:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 3: Configure Vitest**

Add to `vite.config.ts` (merge into the existing `defineConfig`):

```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});
```

Create `src/test/setup.ts`:

```ts
import '@testing-library/jest-dom';
```

Add scripts to `package.json`:

```json
"scripts": {
  "dev": "vite",
  "build": "tsc -b && vite build",
  "preview": "vite preview",
  "test": "vitest run",
  "test:watch": "vitest"
}
```

- [ ] **Step 4: Write the failing smoke test**

`src/App.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /finance tracker/i })).toBeInTheDocument();
});
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL (default Vite `App` has no "Finance Tracker" heading).

- [ ] **Step 6: Implement minimal App**

Replace `src/App.tsx`:

```tsx
export default function App() {
  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <h1 className="text-2xl font-bold">Finance Tracker</h1>
    </main>
  );
}
```

Ensure `src/main.tsx` imports `./index.css`.

- [ ] **Step 7: Run the test to verify it passes**

Run: `npm test`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold Vite React TS PWA with Tailwind and Vitest"
```

---

### Task 2: Domain types and net-worth calculation (pure logic, TDD)

**Files:**
- Create: `src/types/models.ts`, `src/lib/networth.ts`
- Test: `src/lib/networth.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type AccountType = 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan' | 'other'`
  - `interface Account { id: string; name: string; type: AccountType; balance: number; currency: string; isArchived: boolean; updatedAt: number }`
  - `const LIABILITY_TYPES: readonly AccountType[]` (contains `'credit'`, `'loan'`)
  - `function isLiability(type: AccountType): boolean`
  - `function calculateNetWorth(accounts: Account[]): number` — sums assets minus liabilities, ignoring archived accounts.

- [ ] **Step 1: Write the failing tests**

`src/lib/networth.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { calculateNetWorth, isLiability } from './networth';
import type { Account } from '../types/models';

const acct = (over: Partial<Account>): Account => ({
  id: 'x', name: 'x', type: 'checking', balance: 0,
  currency: 'USD', isArchived: false, updatedAt: 0, ...over,
});

describe('isLiability', () => {
  it('treats credit and loan as liabilities', () => {
    expect(isLiability('credit')).toBe(true);
    expect(isLiability('loan')).toBe(true);
  });
  it('treats other types as assets', () => {
    expect(isLiability('checking')).toBe(false);
    expect(isLiability('investment')).toBe(false);
  });
});

describe('calculateNetWorth', () => {
  it('returns 0 for no accounts', () => {
    expect(calculateNetWorth([])).toBe(0);
  });
  it('sums asset balances', () => {
    expect(calculateNetWorth([acct({ balance: 100 }), acct({ balance: 50, type: 'savings' })])).toBe(150);
  });
  it('subtracts liability balances', () => {
    expect(calculateNetWorth([acct({ balance: 200 }), acct({ balance: 80, type: 'credit' })])).toBe(120);
  });
  it('ignores archived accounts', () => {
    expect(calculateNetWorth([acct({ balance: 100 }), acct({ balance: 999, isArchived: true })])).toBe(100);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test src/lib/networth.test.ts`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement the types**

`src/types/models.ts`:

```ts
export type AccountType =
  | 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;      // non-negative magnitude; liability vs asset derived from type
  currency: string;
  isArchived: boolean;
  updatedAt: number;    // epoch millis
}
```

- [ ] **Step 4: Implement the calculation**

`src/lib/networth.ts`:

```ts
import type { Account, AccountType } from '../types/models';

export const LIABILITY_TYPES: readonly AccountType[] = ['credit', 'loan'];

export function isLiability(type: AccountType): boolean {
  return LIABILITY_TYPES.includes(type);
}

export function calculateNetWorth(accounts: Account[]): number {
  return accounts
    .filter((a) => !a.isArchived)
    .reduce((sum, a) => sum + (isLiability(a.type) ? -a.balance : a.balance), 0);
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test src/lib/networth.test.ts`
Expected: PASS (all 6 tests).

- [ ] **Step 6: Commit**

```bash
git add src/types/models.ts src/lib/networth.ts src/lib/networth.test.ts
git commit -m "feat: add account model and net-worth calculation"
```

---

### Task 3: Firebase configuration and emulator setup

**Files:**
- Create: `src/firebase/config.ts`, `.env.local`, `.env.example`, `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`
- Modify: `.gitignore` (ensure `.env.local` is ignored)

**Interfaces:**
- Consumes: nothing at runtime yet.
- Produces:
  - `export const app`, `export const auth`, `export const db` from `src/firebase/config.ts`, where `db` is a Firestore instance configured with persistent (offline) local cache.
  - A `firebase.json` wiring the Auth + Firestore emulators and Hosting.

- [ ] **Step 1: Install Firebase and tooling**

```bash
npm install firebase
npm install -D firebase-tools @firebase/rules-unit-testing
```

- [ ] **Step 2: Add environment variable files**

`.env.example` (committed):

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

`.env.local` (NOT committed — real values pasted here later from the Firebase console). For now copy `.env.example` to `.env.local`; emulator tests don't need real values.

Confirm `.gitignore` contains `.env.local` and `.env*.local`.

- [ ] **Step 3: Write the Firebase config module**

`src/firebase/config.ts`:

```ts
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (import.meta.env.VITE_USE_EMULATOR === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
```

- [ ] **Step 4: Write the security rules (initial, restrictive)**

`firestore.rules`:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

- [ ] **Step 5: Configure Firebase project files**

`firestore.indexes.json`:

```json
{ "indexes": [], "fieldOverrides": [] }
```

`firebase.json`:

```json
{
  "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [{ "source": "**", "destination": "/index.html" }]
  },
  "emulators": {
    "auth": { "port": 9099 },
    "firestore": { "port": 8080 },
    "ui": { "enabled": true }
  }
}
```

`.firebaserc` (the `default` value is replaced with the real project ID in Task 9):

```json
{ "projects": { "default": "REPLACE_WITH_PROJECT_ID" } }
```

- [ ] **Step 6: Verify the project builds**

Run: `npm run build`
Expected: PASS (TypeScript compiles; config module has no unresolved imports).

- [ ] **Step 7: Commit**

```bash
git add src/firebase/config.ts .env.example firebase.json .firebaserc firestore.rules firestore.indexes.json .gitignore
git commit -m "chore: add Firebase config, security rules, and emulator setup"
```

---

### Task 4: Security-rules tests (Firebase emulator, TDD)

**Files:**
- Create: `tests/firestore.rules.test.ts`, `vitest.rules.config.ts`
- Modify: `package.json` (add `test:rules` script)

**Interfaces:**
- Consumes: `firestore.rules` from Task 3.
- Produces: an automated proof that (a) an unauthenticated client is denied, (b) a user can read/write their own `users/{uid}` docs, (c) a user cannot read/write another user's docs.

- [ ] **Step 1: Add the rules-test config and script**

`vitest.rules.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/firestore.rules.test.ts'], environment: 'node' },
});
```

Add to `package.json` scripts:

```json
"test:rules": "firebase emulators:exec --only firestore \"vitest run --config vitest.rules.config.ts\""
```

- [ ] **Step 2: Write the failing rules tests**

`tests/firestore.rules.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-finance',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await testEnv.cleanup(); });
beforeEach(async () => { await testEnv.clearFirestore(); });

describe('firestore rules', () => {
  it('denies unauthenticated reads', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'users/alice/accounts/a1')));
  });

  it('allows a user to write their own account', async () => {
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'users/alice/accounts/a1'), { name: 'Checking' }));
  });

  it('denies reading another user\'s data', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/bob/accounts/b1'), { name: 'Secret' });
    });
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(db, 'users/bob/accounts/b1')));
  });
});
```

- [ ] **Step 3: Run to verify the harness works and tests pass**

Run: `npm run test:rules`
Expected: PASS (all 3 tests). The `emulators:exec` wrapper starts the Firestore emulator, runs the tests, and shuts it down. If Java is missing, install a JDK (required by the emulator) and re-run.

- [ ] **Step 4: Commit**

```bash
git add tests/firestore.rules.test.ts vitest.rules.config.ts package.json
git commit -m "test: add Firestore security-rules tests against emulator"
```

---

### Task 5: Authentication (context provider + sign-in/up UI + route guard)

**Files:**
- Create: `src/auth/AuthContext.tsx`, `src/auth/useAuth.ts`, `src/components/SignIn.tsx`
- Modify: `src/App.tsx`
- Test: `src/components/SignIn.test.tsx`

**Interfaces:**
- Consumes: `auth` from `src/firebase/config.ts`.
- Produces:
  - `AuthProvider` React component wrapping the app.
  - `useAuth(): { user: User | null; loading: boolean; signIn(email,password): Promise<void>; signUp(email,password): Promise<void>; signOutUser(): Promise<void> }`.
  - `<SignIn />` renders email/password fields and a submit button; toggles between sign-in and create-account modes; surfaces errors.
  - `App` shows `<SignIn />` when logged out and the dashboard shell when logged in.

- [ ] **Step 1: Write the failing component test**

`src/components/SignIn.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SignIn from './SignIn';

const signIn = vi.fn().mockResolvedValue(undefined);
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ signIn, signUp: vi.fn(), user: null, loading: false, signOutUser: vi.fn() }),
}));

test('submits email and password to signIn', async () => {
  render(<SignIn />);
  await userEvent.type(screen.getByLabelText(/email/i), 'me@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'secretpw123');
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(signIn).toHaveBeenCalledWith('me@example.com', 'secretpw123');
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm test src/components/SignIn.test.tsx`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the auth context**

`src/auth/AuthContext.tsx`:

```tsx
import { createContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase/config';

export interface AuthValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOutUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setLoading(false); }), []);

  const value: AuthValue = {
    user,
    loading,
    signIn: async (e, p) => { await signInWithEmailAndPassword(auth, e, p); },
    signUp: async (e, p) => { await createUserWithEmailAndPassword(auth, e, p); },
    signOutUser: async () => { await signOut(auth); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

`src/auth/useAuth.ts`:

```ts
import { useContext } from 'react';
import { AuthContext, type AuthValue } from './AuthContext';

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
```

- [ ] **Step 4: Implement the SignIn component**

`src/components/SignIn.tsx`:

```tsx
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (mode === 'signin') await signIn(email, password);
      else await signUp(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto mt-16 flex w-72 flex-col gap-3">
      <h1 className="text-xl font-bold">Finance Tracker</h1>
      <label className="text-sm" htmlFor="email">Email</label>
      <input id="email" type="email" required value={email}
             onChange={(e) => setEmail(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="password">Password</label>
      <input id="password" type="password" required minLength={8} value={password}
             onChange={(e) => setPassword(e.target.value)} className="rounded border p-2" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="rounded bg-blue-600 p-2 text-white">
        {mode === 'signin' ? 'Sign in' : 'Create account'}
      </button>
      <button type="button" className="text-sm text-blue-600"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
        {mode === 'signin' ? 'Need an account? Create one' : 'Have an account? Sign in'}
      </button>
    </form>
  );
}
```

- [ ] **Step 5: Wire App to auth state**

`src/App.tsx`:

```tsx
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import SignIn from './components/SignIn';

function Shell() {
  const { user, loading, signOutUser } = useAuth();
  if (loading) return <p className="p-6">Loading…</p>;
  if (!user) return <SignIn />;
  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Finance Tracker</h1>
        <button onClick={signOutUser} className="text-sm text-blue-600">Sign out</button>
      </header>
    </main>
  );
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>;
}
```

Delete the now-obsolete `src/App.test.tsx` from Task 1 (its heading assertion no longer holds when logged out) OR update it to wrap in a mocked auth; simplest is to remove it since `SignIn.test.tsx` now covers rendering.

- [ ] **Step 6: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (SignIn + networth tests).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add Firebase email/password auth with sign-in UI and route guard"
```

---

### Task 6: Accounts data layer (Firestore CRUD + real-time subscription)

**Files:**
- Create: `src/data/accounts.ts`
- Test: `tests/accounts.data.test.ts`, add `test:data` script to `package.json`

**Interfaces:**
- Consumes: `db` from `src/firebase/config.ts`; `Account` from `src/types/models.ts`.
- Produces:
  - `accountsCollection(uid: string)` → typed collection reference at `users/{uid}/accounts`.
  - `addAccount(uid, input: AccountInput): Promise<string>` where `AccountInput = Omit<Account, 'id' | 'updatedAt'>`.
  - `updateAccount(uid, id, patch: Partial<AccountInput>): Promise<void>` (also refreshes `updatedAt`).
  - `deleteAccount(uid, id): Promise<void>`.
  - `subscribeAccounts(uid, cb: (accounts: Account[]) => void): () => void` — real-time listener returning an unsubscribe fn.

- [ ] **Step 1: Add the data-test config and script**

Reuse the emulator wrapper. Add to `package.json` scripts:

```json
"test:data": "firebase emulators:exec --only firestore,auth \"vitest run --config vitest.rules.config.ts tests/accounts.data.test.ts\""
```

Update `vitest.rules.config.ts` `include` to `['tests/**/*.test.ts']` so both rules and data tests are picked up.

- [ ] **Step 2: Write the failing data-layer test**

`tests/accounts.data.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { addAccount, updateAccount, deleteAccount, subscribeAccounts } from '../src/data/accounts';
import type { Account } from '../src/types/models';

// Point the data layer at the emulator by initializing a test app first.
const app = initializeApp({ projectId: 'demo-finance' }, 'data-test');
const db = getFirestore(app);
connectFirestoreEmulator(db, '127.0.0.1', 8080);

// The data layer must accept an injectable Firestore instance (see Step 3).
const UID = 'user-1';

function waitFor<T>(fn: () => T | undefined, tries = 20): Promise<T> {
  return new Promise((resolve, reject) => {
    const tick = (n: number) => {
      const v = fn();
      if (v !== undefined) return resolve(v);
      if (n === 0) return reject(new Error('timeout'));
      setTimeout(() => tick(n - 1), 50);
    };
    tick(tries);
  });
}

describe('accounts data layer', () => {
  it('adds an account and streams it back', async () => {
    const id = await addAccount(UID, {
      name: 'Checking', type: 'checking', balance: 100, currency: 'USD', isArchived: false,
    }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    const found = await waitFor(() => latest.find((a) => a.id === id));
    expect(found.name).toBe('Checking');
    expect(found.balance).toBe(100);
    unsub();
  });

  it('updates and deletes an account', async () => {
    const id = await addAccount(UID, {
      name: 'Savings', type: 'savings', balance: 5, currency: 'USD', isArchived: false,
    }, db);
    await updateAccount(UID, id, { balance: 50 }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    const updated = await waitFor(() => latest.find((a) => a.id === id && a.balance === 50));
    expect(updated.balance).toBe(50);
    await deleteAccount(UID, id, db);
    await waitFor(() => (latest.find((a) => a.id === id) ? undefined : true));
    unsub();
  });
});
```

- [ ] **Step 3: Implement the data layer (with injectable db for tests)**

`src/data/accounts.ts`:

```ts
import {
  collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy,
  serverTimestamp, type Firestore,
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import type { Account } from '../types/models';

export type AccountInput = Omit<Account, 'id' | 'updatedAt'>;

export function accountsCollection(uid: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts');
}

export async function addAccount(uid: string, input: AccountInput, database: Firestore = defaultDb): Promise<string> {
  const ref = await addDoc(accountsCollection(uid, database), { ...input, updatedAt: Date.now() });
  return ref.id;
}

export async function updateAccount(uid: string, id: string, patch: Partial<AccountInput>, database: Firestore = defaultDb): Promise<void> {
  await updateDoc(doc(database, 'users', uid, 'accounts', id), { ...patch, updatedAt: Date.now() });
}

export async function deleteAccount(uid: string, id: string, database: Firestore = defaultDb): Promise<void> {
  await deleteDoc(doc(database, 'users', uid, 'accounts', id));
}

export function subscribeAccounts(uid: string, cb: (accounts: Account[]) => void, database: Firestore = defaultDb): () => void {
  const q = query(accountsCollection(uid, database), orderBy('name'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) })));
  });
}
```

Note: `serverTimestamp` is imported for potential future use but `updatedAt` uses `Date.now()` so the value is available immediately offline. Remove the unused import if the linter complains.

- [ ] **Step 4: Run the data tests to verify they pass**

Run: `npm run test:data`
Expected: PASS (both tests). Emulator starts/stops around them.

- [ ] **Step 5: Commit**

```bash
git add src/data/accounts.ts tests/accounts.data.test.ts vitest.rules.config.ts package.json
git commit -m "feat: add Firestore accounts data layer with real-time subscription"
```

---

### Task 7: Accounts UI (list + add/edit/delete form)

**Files:**
- Create: `src/hooks/useAccounts.ts`, `src/components/AccountForm.tsx`, `src/components/AccountList.tsx`
- Test: `src/components/AccountForm.test.tsx`, `src/components/AccountList.test.tsx`

**Interfaces:**
- Consumes: data-layer functions from Task 6; `useAuth` from Task 5; `Account`/`AccountType` types.
- Produces:
  - `useAccounts(): { accounts: Account[]; loading: boolean }` — subscribes for the current user via `subscribeAccounts`.
  - `<AccountForm account?={Account} onSubmit={(input: AccountInput) => void} onCancel?={() => void} />` — controlled form for name, type, balance, currency.
  - `<AccountList accounts={Account[]} onEdit onDelete />` — renders rows with balance and per-row edit/delete.

- [ ] **Step 1: Write the failing form test**

`src/components/AccountForm.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AccountForm from './AccountForm';

test('submits typed account values', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Wallet');
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'cash');
  await userEvent.clear(screen.getByLabelText(/balance/i));
  await userEvent.type(screen.getByLabelText(/balance/i), '42');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'Wallet', type: 'cash', balance: 42, isArchived: false }),
  );
});
```

- [ ] **Step 2: Write the failing list test**

`src/components/AccountList.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AccountList from './AccountList';
import type { Account } from '../types/models';

const accounts: Account[] = [
  { id: '1', name: 'Checking', type: 'checking', balance: 100, currency: 'USD', isArchived: false, updatedAt: 0 },
];

test('renders accounts and fires delete', async () => {
  const onDelete = vi.fn();
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={onDelete} />);
  expect(screen.getByText('Checking')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /delete checking/i }));
  expect(onDelete).toHaveBeenCalledWith('1');
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test src/components/AccountForm.test.tsx src/components/AccountList.test.tsx`
Expected: FAIL (modules not found).

- [ ] **Step 4: Implement the form**

`src/components/AccountForm.tsx`:

```tsx
import { useState, type FormEvent } from 'react';
import type { Account, AccountType } from '../types/models';
import type { AccountInput } from '../data/accounts';

const TYPES: AccountType[] = ['checking', 'savings', 'credit', 'investment', 'cash', 'loan', 'other'];

export default function AccountForm({
  account, onSubmit, onCancel,
}: { account?: Account; onSubmit: (input: AccountInput) => void; onCancel?: () => void }) {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking');
  const [balance, setBalance] = useState(String(account?.balance ?? 0));
  const [currency, setCurrency] = useState(account?.currency ?? 'USD');

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit({ name: name.trim(), type, balance: Math.abs(Number(balance) || 0), currency, isArchived: account?.isArchived ?? false });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded border p-4">
      <label className="text-sm" htmlFor="name">Name</label>
      <input id="name" required value={name} onChange={(e) => setName(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="type">Type</label>
      <select id="type" value={type} onChange={(e) => setType(e.target.value as AccountType)} className="rounded border p-2">
        {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <label className="text-sm" htmlFor="balance">Balance</label>
      <input id="balance" type="number" step="0.01" min="0" value={balance}
             onChange={(e) => setBalance(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="currency">Currency</label>
      <input id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded border p-2" />
      <div className="flex gap-2">
        <button type="submit" className="rounded bg-blue-600 p-2 text-white">Save</button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded border p-2">Cancel</button>}
      </div>
    </form>
  );
}
```

- [ ] **Step 5: Implement the list**

`src/components/AccountList.tsx`:

```tsx
import type { Account } from '../types/models';
import { isLiability } from '../lib/networth';

export default function AccountList({
  accounts, onEdit, onDelete,
}: { accounts: Account[]; onEdit: (a: Account) => void; onDelete: (id: string) => void }) {
  if (accounts.length === 0) return <p className="text-gray-500">No accounts yet. Add one to get started.</p>;
  return (
    <ul className="divide-y rounded border">
      {accounts.map((a) => (
        <li key={a.id} className="flex items-center justify-between p-3">
          <div>
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-gray-500">{a.type}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className={isLiability(a.type) ? 'text-red-600' : 'text-gray-900'}>
              {isLiability(a.type) ? '-' : ''}{a.currency} {a.balance.toFixed(2)}
            </span>
            <button onClick={() => onEdit(a)} className="text-sm text-blue-600" aria-label={`Edit ${a.name}`}>Edit</button>
            <button onClick={() => onDelete(a.id)} className="text-sm text-red-600" aria-label={`Delete ${a.name}`}>Delete</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 6: Implement the accounts hook**

`src/hooks/useAccounts.ts`:

```ts
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { subscribeAccounts } from '../data/accounts';
import type { Account } from '../types/models';

export function useAccounts(): { accounts: Account[]; loading: boolean } {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setAccounts([]); setLoading(false); return; }
    setLoading(true);
    const unsub = subscribeAccounts(user.uid, (a) => { setAccounts(a); setLoading(false); });
    return unsub;
  }, [user]);

  return { accounts, loading };
}
```

- [ ] **Step 7: Run tests to verify they pass**

Run: `npm test src/components/AccountForm.test.tsx src/components/AccountList.test.tsx`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/hooks/useAccounts.ts src/components/AccountForm.tsx src/components/AccountList.tsx src/components/AccountForm.test.tsx src/components/AccountList.test.tsx
git commit -m "feat: add accounts UI (list, form) and useAccounts hook"
```

---

### Task 8: Dashboard assembly + net-worth card + sync-status indicator

**Files:**
- Create: `src/components/NetWorthCard.tsx`, `src/components/SyncStatus.tsx`, `src/components/Dashboard.tsx`
- Modify: `src/App.tsx` (render `<Dashboard />` in the signed-in shell)
- Test: `src/components/NetWorthCard.test.tsx`, `src/components/SyncStatus.test.tsx`

**Interfaces:**
- Consumes: `calculateNetWorth` (Task 2), `useAccounts` (Task 7), data-layer mutations (Task 6), `useAuth` (Task 5).
- Produces:
  - `<NetWorthCard accounts={Account[]} />` — shows the formatted total.
  - `<SyncStatus />` — shows "Online"/"Offline" from `navigator.onLine` and `online`/`offline` events.
  - `<Dashboard />` — wires the hook + form + list + card + mutations for the logged-in user.

- [ ] **Step 1: Write the failing NetWorthCard test**

`src/components/NetWorthCard.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import NetWorthCard from './NetWorthCard';
import type { Account } from '../types/models';

const a = (o: Partial<Account>): Account =>
  ({ id: 'x', name: 'x', type: 'checking', balance: 0, currency: 'USD', isArchived: false, updatedAt: 0, ...o });

test('shows net worth total', () => {
  render(<NetWorthCard accounts={[a({ balance: 300 }), a({ balance: 100, type: 'credit' })]} />);
  expect(screen.getByText(/200\.00/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Write the failing SyncStatus test**

`src/components/SyncStatus.test.tsx`:

```tsx
import { render, screen, act } from '@testing-library/react';
import SyncStatus from './SyncStatus';

test('reflects offline events', () => {
  render(<SyncStatus />);
  act(() => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    window.dispatchEvent(new Event('offline'));
  });
  expect(screen.getByText(/offline/i)).toBeInTheDocument();
});
```

- [ ] **Step 3: Run to verify they fail**

Run: `npm test src/components/NetWorthCard.test.tsx src/components/SyncStatus.test.tsx`
Expected: FAIL (modules not found).

- [ ] **Step 4: Implement NetWorthCard**

`src/components/NetWorthCard.tsx`:

```tsx
import type { Account } from '../types/models';
import { calculateNetWorth } from '../lib/networth';

export default function NetWorthCard({ accounts }: { accounts: Account[] }) {
  const total = calculateNetWorth(accounts);
  const currency = accounts[0]?.currency ?? 'USD';
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <p className="text-sm text-gray-500">Net worth</p>
      <p className={`text-3xl font-bold ${total < 0 ? 'text-red-600' : 'text-gray-900'}`}>
        {currency} {total.toFixed(2)}
      </p>
    </div>
  );
}
```

- [ ] **Step 5: Implement SyncStatus**

`src/components/SyncStatus.tsx`:

```tsx
import { useEffect, useState } from 'react';

export default function SyncStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return (
    <span className={`text-xs ${online ? 'text-green-600' : 'text-amber-600'}`}>
      {online ? '● Online — synced' : '● Offline — changes will sync when reconnected'}
    </span>
  );
}
```

- [ ] **Step 6: Implement the Dashboard**

`src/components/Dashboard.tsx`:

```tsx
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useAccounts } from '../hooks/useAccounts';
import { addAccount, updateAccount, deleteAccount, type AccountInput } from '../data/accounts';
import type { Account } from '../types/models';
import NetWorthCard from './NetWorthCard';
import AccountList from './AccountList';
import AccountForm from './AccountForm';

export default function Dashboard() {
  const { user } = useAuth();
  const { accounts, loading } = useAccounts();
  const [editing, setEditing] = useState<Account | null>(null);
  const [showForm, setShowForm] = useState(false);
  if (!user) return null;

  async function handleSubmit(input: AccountInput) {
    if (editing) await updateAccount(user!.uid, editing.id, input);
    else await addAccount(user!.uid, input);
    setEditing(null); setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <NetWorthCard accounts={accounts} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Accounts</h2>
        {!showForm && !editing && (
          <button onClick={() => setShowForm(true)} className="rounded bg-blue-600 px-3 py-1 text-white">Add account</button>
        )}
      </div>
      {(showForm || editing) && (
        <AccountForm account={editing ?? undefined} onSubmit={handleSubmit}
                     onCancel={() => { setEditing(null); setShowForm(false); }} />
      )}
      {loading ? <p>Loading accounts…</p> : (
        <AccountList accounts={accounts}
                     onEdit={(a) => { setEditing(a); setShowForm(false); }}
                     onDelete={(id) => deleteAccount(user!.uid, id)} />
      )}
    </div>
  );
}
```

- [ ] **Step 7: Wire Dashboard + SyncStatus into App**

Update `src/App.tsx` `Shell` to render `<SyncStatus />` in the header and `<Dashboard />` as the body:

```tsx
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import SignIn from './components/SignIn';
import Dashboard from './components/Dashboard';
import SyncStatus from './components/SyncStatus';

function Shell() {
  const { user, loading, signOutUser } = useAuth();
  if (loading) return <p className="p-6">Loading…</p>;
  if (!user) return <SignIn />;
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-gray-50 p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Finance Tracker</h1>
        <div className="flex items-center gap-4">
          <SyncStatus />
          <button onClick={signOutUser} className="text-sm text-blue-600">Sign out</button>
        </div>
      </header>
      <Dashboard />
    </main>
  );
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>;
}
```

- [ ] **Step 8: Run the full unit suite**

Run: `npm test`
Expected: PASS (networth, SignIn, AccountForm, AccountList, NetWorthCard, SyncStatus).

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat: assemble dashboard with net-worth card and sync-status indicator"
```

---

### Task 9: PWA packaging, Firebase project creation, and deploy

**Files:**
- Create: `public/manifest.webmanifest`, PWA icons under `public/` (`pwa-192x192.png`, `pwa-512x512.png`), `docs/setup-firebase.md`
- Modify: `vite.config.ts` (add `vite-plugin-pwa`), `index.html` (title/theme), `.env.local` (real Firebase values), `.firebaserc` (real project id)

**Interfaces:**
- Consumes: everything above.
- Produces: a production build that is installable as a PWA and deployed to Firebase Hosting at a live HTTPS URL.

- [ ] **Step 1: Add the PWA plugin**

```bash
npm install -D vite-plugin-pwa
```

Update `vite.config.ts`:

```ts
/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Finance Tracker',
        short_name: 'Finance',
        theme_color: '#2563eb',
        background_color: '#f9fafb',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
  test: { globals: true, environment: 'jsdom', setupFiles: './src/test/setup.ts' },
});
```

- [ ] **Step 2: Add icons and title**

Place two PNG icons (192×192 and 512×512) in `public/` named `pwa-192x192.png` and `pwa-512x512.png`. A plain colored square with "F" is fine for v1. Update `index.html` `<title>` to `Finance Tracker` and add `<meta name="theme-color" content="#2563eb" />`.

- [ ] **Step 3: Verify the production build**

Run: `npm run build && npm run preview`
Expected: build succeeds; opening the preview URL in Chrome shows an install icon in the address bar (PWA installable). Stop the preview server after confirming.

- [ ] **Step 4: Create the Firebase project (manual, one-time)**

Follow `docs/setup-firebase.md` (write it in this step). Contents:

```markdown
# Firebase setup (one-time)

1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click "Add project", name it (e.g. "finance-tracker"), disable Google Analytics, create.
3. Build → Authentication → Get started → enable "Email/Password".
4. Build → Firestore Database → Create database → Production mode → pick your region.
5. Project settings → General → "Your apps" → Web (</>) → register an app →
   copy the config values into `.env.local`:
   VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID,
   VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID.
6. Put the project id in `.firebaserc` (replace REPLACE_WITH_PROJECT_ID).
7. Confirm the plan is "Spark" (free) — do NOT upgrade to Blaze.

## Hardening (do after first successful login)
- Authentication → Sign-in method → enable Multi-factor authentication (TOTP),
  then enroll a second factor from your account.
- Use a strong, unique password (store it in a password manager).
```

- [ ] **Step 5: Deploy security rules and hosting**

```bash
npx firebase login
npx firebase deploy --only firestore:rules
npm run build
npx firebase deploy --only hosting
```

Expected: the CLI prints a live Hosting URL (e.g. `https://<project>.web.app`).

- [ ] **Step 6: Manual multi-device acceptance check**

- [ ] Open the Hosting URL on Computer A, create your account, sign in.
- [ ] Add an account with a balance; confirm net worth updates.
- [ ] Open the same URL on your phone, sign in, confirm the account appears within seconds (real-time sync).
- [ ] Add/edit on the phone; confirm it appears on Computer A.
- [ ] Turn on airplane mode on the phone, edit a balance, confirm the offline indicator shows, then re-enable network and confirm it syncs.
- [ ] Install to the phone home screen ("Add to Home Screen") and confirm it launches full-screen.

- [ ] **Step 7: Commit**

```bash
git add vite.config.ts index.html public/manifest.webmanifest public/pwa-192x192.png public/pwa-512x512.png docs/setup-firebase.md
git commit -m "feat: package as installable PWA and add Firebase deploy setup"
```

---

## Definition of done (Phase 1)

- [ ] All unit tests pass: `npm test`.
- [ ] Security-rules tests pass: `npm run test:rules`.
- [ ] Data-layer tests pass: `npm run test:data`.
- [ ] The app is deployed to a live Firebase Hosting URL on the free plan.
- [ ] Multi-device acceptance checklist (Task 9, Step 6) is fully green.
- [ ] 2FA enrollment and strong password are in place per `docs/setup-firebase.md`.
