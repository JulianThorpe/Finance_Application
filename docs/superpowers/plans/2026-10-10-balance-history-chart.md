# Balance History Chart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record a daily balance snapshot per account and show a per-account dropdown step-line chart with 1M/3M/1Y/All ranges and a progress percentage coloured by whether the move is good for that account type.

**Architecture:** Snapshots live at `users/{uid}/accounts/{accountId}/history/{YYYY-MM-DD}` and are written in the same `writeBatch` as balance changes in `src/data/accounts.ts`. Pure range/percentage/series logic lives in `src/lib/history.ts`. `AccountList` toggles a per-account region rendered via a `renderHistory` prop; `Dashboard` supplies `AccountHistoryPanel`, which subscribes to history and draws a hand-rolled SVG `BalanceChart`.

**Tech Stack:** React 19, TypeScript, Tailwind v3, Firebase Firestore, Vitest + Testing Library, Firebase emulator (`@firebase/rules-unit-testing`).

**Spec:** `docs/superpowers/specs/2026-10-10-balance-history-chart-design.md`

## Global Constraints

- No new runtime dependencies (hand-rolled SVG chart).
- One snapshot per account per **local** calendar day, document id = `YYYY-MM-DD`; last write wins.
- Liabilities = `isLiability(type)` (`credit`, `loan`); their displayed percentage is negated so paying down shows `+%` green.
- Default range `All`; ranges `1M`, `3M`, `1Y`, `All`.
- Snapshot writes are batched with the account write they accompany.
- Emulator tests require JDK on PATH: `export PATH="/c/Program Files/Microsoft/jdk-21.0.12.101-hotspot/bin:$PATH"`.

## Review Focus

1. **Deleting an account with >500 snapshots** — Firestore batches cap at 500 writes; delete must chunk. Test: delete an account with 600 history docs removes all of them (Task 2).
2. **Month-end range starts** (today = 31 Mar, 1M) — must clamp to end of Feb rather than roll into March. Test in Task 1.
3. **Editing only the name** — Dashboard sends the full form input; unchanged balance must not create a snapshot. Test in Task 2 (data) + Dashboard strips unchanged balance (Task 5).
4. **Liability with zero baseline then spending** — percentage undefined; must show dollar change only, red. Test in Task 4.
5. **Floating-point noise in payment snapshots** (e.g. 1200 − 200 − 50.5) — snapshot balance rounded to cents. Test in Task 2.

---

### Task 1: Pure history logic + shared dates

**Files:**
- Create: `src/lib/dates.ts`, `src/lib/history.ts`, `src/lib/history.test.ts`
- Modify: `src/types/models.ts` (add `BalanceSnapshot`), `src/components/AccountList.tsx` (import `localToday`, `formatShortDate` from dates)

**Interfaces — Produces:**
- `BalanceSnapshot { date: string; balance: number }`
- `localToday(): string`, `formatShortDate(iso: string): string` ("12 Oct")
- `type Range = '1M'|'3M'|'1Y'|'All'`, `RANGES: Range[]`
- `rangeStart(range: Range, today: string): string | null`
- `baselineSnapshot(s: BalanceSnapshot[], start: string | null): BalanceSnapshot | undefined`
- `summarize(s, range, today, liability: boolean): Summary | null` — `Summary { start, end, delta, pct, displayPct, tone: Tone, since, points }`, `Tone = 'good'|'bad'|'neutral'`
- `stepSeries(s, range, today): BalanceSnapshot[]`
- `roundCents(n: number): number`

- [ ] **Step 1: Write failing tests** `src/lib/history.test.ts`

```ts
import { rangeStart, baselineSnapshot, summarize, stepSeries, roundCents } from './history';
import type { BalanceSnapshot } from '../types/models';

const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const TODAY = '2026-10-10';

describe('rangeStart', () => {
  it('returns null for All', () => expect(rangeStart('All', TODAY)).toBeNull());
  it('subtracts months', () => {
    expect(rangeStart('1M', TODAY)).toBe('2026-09-10');
    expect(rangeStart('3M', TODAY)).toBe('2026-07-10');
    expect(rangeStart('1Y', TODAY)).toBe('2025-10-10');
  });
  it('crosses year boundary', () => expect(rangeStart('3M', '2026-01-15')).toBe('2025-10-15'));
  it('clamps month-end', () => {
    expect(rangeStart('1M', '2026-03-31')).toBe('2026-02-28');
    expect(rangeStart('1M', '2028-03-31')).toBe('2028-02-29');
  });
});

describe('baselineSnapshot', () => {
  const hist = [s('2026-07-01', 100), s('2026-09-01', 200), s('2026-10-05', 300)];
  it('uses last snapshot on/before start', () => expect(baselineSnapshot(hist, '2026-09-10')).toEqual(hist[1]));
  it('uses snapshot dated exactly on start', () => expect(baselineSnapshot(hist, '2026-09-01')).toEqual(hist[1]));
  it('falls back to first snapshot when tracking began inside range', () =>
    expect(baselineSnapshot(hist, '2026-01-01')).toEqual(hist[0]));
  it('uses first snapshot for All', () => expect(baselineSnapshot(hist, null)).toEqual(hist[0]));
  it('is undefined for empty history', () => expect(baselineSnapshot([], null)).toBeUndefined());
});

describe('summarize', () => {
  it('returns null for empty history', () => expect(summarize([], 'All', TODAY, false)).toBeNull());

  it('asset increase is good and positive', () => {
    const r = summarize([s('2026-07-01', 1000), s('2026-10-05', 1210)], 'All', TODAY, false)!;
    expect(r.delta).toBe(210);
    expect(r.displayPct).toBeCloseTo(21);
    expect(r.tone).toBe('good');
    expect(r.since).toBe('2026-07-01');
    expect(r.points).toBe(2);
  });

  it('asset decrease is bad and negative', () => {
    const r = summarize([s('2026-07-01', 1000), s('2026-10-05', 900)], 'All', TODAY, false)!;
    expect(r.displayPct).toBeCloseTo(-10);
    expect(r.tone).toBe('bad');
  });

  it('liability decrease is good and shown positive', () => {
    const r = summarize([s('2026-08-01', 1000), s('2026-10-01', 800)], 'All', TODAY, true)!;
    expect(r.delta).toBe(-200);
    expect(r.pct).toBeCloseTo(-20);
    expect(r.displayPct).toBeCloseTo(20);
    expect(r.tone).toBe('good');
  });

  it('liability increase is bad and shown negative', () => {
    const r = summarize([s('2026-08-01', 800), s('2026-10-01', 1000)], 'All', TODAY, true)!;
    expect(r.displayPct).toBeCloseTo(-25);
    expect(r.tone).toBe('bad');
  });

  it('no change is neutral', () => {
    const r = summarize([s('2026-08-01', 500), s('2026-10-01', 500)], 'All', TODAY, true)!;
    expect(r.tone).toBe('neutral');
    expect(r.displayPct).toBe(0);
  });

  it('zero baseline gives null pct but still a tone', () => {
    const r = summarize([s('2026-08-01', 0), s('2026-10-01', 150)], 'All', TODAY, true)!;
    expect(r.pct).toBeNull();
    expect(r.displayPct).toBeNull();
    expect(r.tone).toBe('bad');
  });

  it('uses the range baseline', () => {
    const hist = [s('2026-07-01', 1000), s('2026-09-01', 1100), s('2026-10-05', 1210)];
    expect(summarize(hist, '1M', TODAY, false)!.displayPct).toBeCloseTo(10);
  });
});

describe('stepSeries', () => {
  const hist = [s('2026-07-01', 100), s('2026-09-01', 200), s('2026-10-05', 300)];
  it('pins baseline at range start and extends to today', () => {
    expect(stepSeries(hist, '1M', TODAY)).toEqual([
      s('2026-09-10', 200), s('2026-10-05', 300), s('2026-10-10', 300),
    ]);
  });
  it('All keeps every snapshot and extends to today', () => {
    expect(stepSeries(hist, 'All', TODAY)).toEqual([...hist, s('2026-10-10', 300)]);
  });
  it('starts at first snapshot when tracking began inside range', () => {
    expect(stepSeries(hist, '1Y', TODAY)[0]).toEqual(hist[0]);
  });
  it('does not duplicate today', () => {
    expect(stepSeries([s('2026-10-10', 5)], 'All', TODAY)).toEqual([s('2026-10-10', 5)]);
  });
  it('is empty for empty history', () => expect(stepSeries([], 'All', TODAY)).toEqual([]));
});

it('roundCents removes float noise', () => expect(roundCents(1200 - 200 - 50.5 - 0.1 - 0.2)).toBe(949.2));
```

- [ ] **Step 2:** Run `npx vitest run src/lib/history.test.ts` — expect FAIL (module not found).

- [ ] **Step 3: Implement**

`src/types/models.ts` — append:
```ts
export interface BalanceSnapshot {
  date: string;    // local "YYYY-MM-DD"; also the document id
  balance: number; // same non-negative magnitude convention as Account.balance
}
```

`src/lib/dates.ts`:
```ts
export function localToday(): string {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

export function formatShortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}
```

`src/lib/history.ts`:
```ts
import type { BalanceSnapshot } from '../types/models';

export type Range = '1M' | '3M' | '1Y' | 'All';
export const RANGES: Range[] = ['1M', '3M', '1Y', 'All'];
export type Tone = 'good' | 'bad' | 'neutral';

export interface Summary {
  start: number;             // baseline balance
  end: number;               // latest balance
  delta: number;             // end − start (raw)
  pct: number | null;        // null when start is 0
  displayPct: number | null; // pct, negated for liabilities so paying down reads positive
  tone: Tone;
  since: string;             // date of first snapshot
  points: number;            // snapshot count
}

const MONTHS: Record<Exclude<Range, 'All'>, number> = { '1M': 1, '3M': 3, '1Y': 12 };
const pad = (n: number) => String(n).padStart(2, '0');

export function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

// Calendar-month subtraction, clamping to month end (31 Mar − 1M = 28/29 Feb).
export function rangeStart(range: Range, today: string): string | null {
  if (range === 'All') return null;
  const [y, m, d] = today.split('-').map(Number);
  const total = y * 12 + (m - 1) - MONTHS[range];
  const ty = Math.floor(total / 12);
  const tm = total % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${pad(tm + 1)}-${pad(Math.min(d, lastDay))}`;
}

// Snapshots must be sorted ascending by date.
export function baselineSnapshot(snapshots: BalanceSnapshot[], start: string | null): BalanceSnapshot | undefined {
  if (snapshots.length === 0) return undefined;
  if (start === null) return snapshots[0];
  let base: BalanceSnapshot | undefined;
  for (const s of snapshots) {
    if (s.date > start) break;
    base = s;
  }
  return base ?? snapshots[0];
}

export function summarize(snapshots: BalanceSnapshot[], range: Range, today: string, liability: boolean): Summary | null {
  const base = baselineSnapshot(snapshots, rangeStart(range, today));
  if (!base) return null;
  const end = snapshots[snapshots.length - 1].balance;
  const delta = roundCents(end - base.balance);
  const pct = base.balance === 0 ? null : (delta / base.balance) * 100;
  const displayPct = pct === null ? null : (liability ? -pct : pct) || 0; // `|| 0` drops -0
  const improved = liability ? delta < 0 : delta > 0;
  const tone: Tone = delta === 0 ? 'neutral' : improved ? 'good' : 'bad';
  return { start: base.balance, end, delta, pct, displayPct, tone, since: snapshots[0].date, points: snapshots.length };
}

// Points for a step-after line: baseline pinned at range start, each change, last value held to today.
export function stepSeries(snapshots: BalanceSnapshot[], range: Range, today: string): BalanceSnapshot[] {
  const start = rangeStart(range, today);
  const base = baselineSnapshot(snapshots, start);
  if (!base) return [];
  const points: BalanceSnapshot[] = [];
  if (start !== null && base.date <= start) points.push({ date: start, balance: base.balance });
  points.push(...snapshots.filter((s) => start === null || s.date > start));
  const last = points[points.length - 1];
  if (last.date < today) points.push({ date: today, balance: last.balance });
  return points;
}
```

`src/components/AccountList.tsx` — delete the local `localToday` and `formatDue` functions; add `import { localToday, formatShortDate } from '../lib/dates';` and replace `formatDue(s.dueDate)` with `formatShortDate(s.dueDate)`.

- [ ] **Step 4:** Run `npm test` — expect all PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat: balance history range and percentage logic"`

---

### Task 2: Data layer — record and delete snapshots

**Files:**
- Create: `src/data/history.ts`
- Modify: `src/data/accounts.ts`, `tests/accounts.data.test.ts`, `tests/firestore.rules.test.ts`

**Interfaces:**
- Consumes: `BalanceSnapshot`, `localToday`, `roundCents` (Task 1)
- Produces:
  - `historyCollection(uid, accountId, db?)`, `snapshotRef(uid, accountId, date, db?)`
  - `subscribeHistory(uid, accountId, cb: (s: BalanceSnapshot[]) => void, db?): () => void`
  - `seedSnapshot(uid, accountId, balance, today?, db?): Promise<void>`
  - `addAccount(uid, input, db?, today?)`, `updateAccount(uid, id, patch, db?, today?)`
  - `recordStatementPayment(uid, id, amount, currentBalance, db?, today?)`
  - `deleteAccount(uid, id, db?)` (now also deletes history, chunked)

- [ ] **Step 1: Write failing tests** — in `tests/accounts.data.test.ts`, add imports and a new `describe`, and update the existing payment test calls to `recordStatementPayment(UID, id, 200, 1200, db)` and `recordStatementPayment(UID, id, 50.5, 1000, db)`.

```ts
import { getDocs, doc, setDoc, writeBatch } from 'firebase/firestore';
import { historyCollection } from '../src/data/history';
import type { BalanceSnapshot } from '../src/types/models';

async function history(id: string): Promise<BalanceSnapshot[]> {
  const snap = await getDocs(historyCollection(UID, id, db));
  return snap.docs.map((d) => d.data() as BalanceSnapshot).sort((a, b) => a.date.localeCompare(b.date));
}

const base = { name: 'Savings', type: 'savings' as const, balance: 100, currency: 'AUD', isArchived: false };

describe('balance history', () => {
  it('adding an account records today\'s snapshot', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    expect(await history(id)).toEqual([{ date: '2026-10-01', balance: 100 }]);
  });

  it('a balance edit writes/overwrites today\'s snapshot', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    await updateAccount(UID, id, { balance: 150 }, db, '2026-10-02');
    await updateAccount(UID, id, { balance: 175 }, db, '2026-10-02');
    expect(await history(id)).toEqual([
      { date: '2026-10-01', balance: 100 }, { date: '2026-10-02', balance: 175 },
    ]);
  });

  it('a non-balance edit writes no snapshot', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    await updateAccount(UID, id, { name: 'Renamed' }, db, '2026-10-02');
    expect(await history(id)).toHaveLength(1);
  });

  it('a payment snapshot is current balance minus payment, rounded to cents', async () => {
    const id = await addAccount(UID, { ...base, type: 'credit', balance: 1000.3 }, db, '2026-10-01');
    await recordStatementPayment(UID, id, 0.1, 1000.3, db, '2026-10-03');
    expect((await history(id))[1]).toEqual({ date: '2026-10-03', balance: 1000.2 });
  });

  it('deleting an account removes all history, even past one batch', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    for (let chunk = 0; chunk < 2; chunk++) {
      const batch = writeBatch(db);
      for (let i = 0; i < 300; i++) {
        const date = `20${10 + chunk}-01-${String(i).padStart(3, '0')}`; // unique ids
        batch.set(doc(historyCollection(UID, id, db), date), { date, balance: i });
      }
      await batch.commit();
    }
    expect((await history(id)).length).toBe(601);
    await deleteAccount(UID, id, db);
    expect(await history(id)).toEqual([]);
  });
});
```

Rules test — add to `tests/firestore.rules.test.ts` inside the describe:
```ts
  it('denies reading or writing another user\'s balance history', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/bob/accounts/b1/history/2026-10-01'), { date: '2026-10-01', balance: 1 });
    });
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(db, 'users/bob/accounts/b1/history/2026-10-01')));
    await assertFails(setDoc(doc(db, 'users/bob/accounts/b1/history/2026-10-02'), { date: '2026-10-02', balance: 2 }));
  });

  it('allows a user to write their own balance history', async () => {
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'users/alice/accounts/a1/history/2026-10-01'), { date: '2026-10-01', balance: 1 }));
  });
```
(`setDoc` import in the data test: drop it if unused.)

- [ ] **Step 2:** Run with JDK on PATH: `npm run test:data` — expect FAIL (`historyCollection` missing).

- [ ] **Step 3: Implement**

`src/data/history.ts`:
```ts
import { collection, doc, onSnapshot, orderBy, query, setDoc, type Firestore } from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { localToday } from '../lib/dates';
import type { BalanceSnapshot } from '../types/models';

export function historyCollection(uid: string, accountId: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts', accountId, 'history');
}

export function snapshotRef(uid: string, accountId: string, date: string, database: Firestore = defaultDb) {
  return doc(historyCollection(uid, accountId, database), date);
}

export function subscribeHistory(uid: string, accountId: string, cb: (snapshots: BalanceSnapshot[]) => void, database: Firestore = defaultDb): () => void {
  const q = query(historyCollection(uid, accountId, database), orderBy('date'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => d.data() as BalanceSnapshot)));
}

// Starting point for accounts created before history existed.
export async function seedSnapshot(uid: string, accountId: string, balance: number, today = localToday(), database: Firestore = defaultDb): Promise<void> {
  await setDoc(snapshotRef(uid, accountId, today, database), { date: today, balance });
}
```

`src/data/accounts.ts` — replace with:
```ts
import {
  collection, updateDoc, doc, getDocs, onSnapshot, query, orderBy, increment, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { historyCollection, snapshotRef } from './history';
import { localToday } from '../lib/dates';
import { roundCents } from '../lib/history';
import type { Account } from '../types/models';

export type AccountInput = Omit<Account, 'id' | 'updatedAt'>;

// Firestore caps a batch at 500 writes.
const BATCH_LIMIT = 500;

export function accountsCollection(uid: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts');
}

function accountRef(uid: string, id: string, database: Firestore) {
  return doc(database, 'users', uid, 'accounts', id);
}

export async function addAccount(uid: string, input: AccountInput, database: Firestore = defaultDb, today = localToday()): Promise<string> {
  const ref = doc(accountsCollection(uid, database));
  const batch = writeBatch(database);
  batch.set(ref, { ...input, updatedAt: Date.now() });
  batch.set(snapshotRef(uid, ref.id, today, database), { date: today, balance: input.balance });
  await batch.commit();
  return ref.id;
}

export async function updateAccount(uid: string, id: string, patch: Partial<AccountInput>, database: Firestore = defaultDb, today = localToday()): Promise<void> {
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), { ...patch, updatedAt: Date.now() });
  if (patch.balance !== undefined) {
    batch.set(snapshotRef(uid, id, today, database), { date: today, balance: patch.balance });
  }
  await batch.commit();
}

// Atomic increments so offline/multi-device payments add up rather than overwrite.
// The snapshot uses the balance the caller sees, since the incremented result isn't known yet.
export async function recordStatementPayment(
  uid: string, id: string, amount: number, currentBalance: number,
  database: Firestore = defaultDb, today = localToday(),
): Promise<void> {
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), {
    statementPaid: increment(amount), balance: increment(-amount), updatedAt: Date.now(),
  });
  batch.set(snapshotRef(uid, id, today, database), { date: today, balance: roundCents(currentBalance - amount) });
  await batch.commit();
}

export async function deleteAccount(uid: string, id: string, database: Firestore = defaultDb): Promise<void> {
  // Firestore doesn't cascade deletes, so remove the account's history first.
  const history = await getDocs(historyCollection(uid, id, database));
  const refs = history.docs.map((d) => d.ref);
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(database);
    refs.slice(i, i + BATCH_LIMIT).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  const batch = writeBatch(database);
  batch.delete(accountRef(uid, id, database));
  await batch.commit();
}

export function subscribeAccounts(uid: string, cb: (accounts: Account[]) => void, database: Firestore = defaultDb): () => void {
  const q = query(accountsCollection(uid, database), orderBy('name'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) })));
  });
}
```
(Drop `updateDoc` from imports if unused.)

- [ ] **Step 4:** `npm run test:data && npm run test:rules` — expect PASS. `npx tsc -b` will flag `Dashboard.tsx`'s `recordStatementPayment` call; that is fixed in Task 5 — fix it now minimally by passing the balance (see Task 5 Step 3 `handlePayment`) so the build stays green.
- [ ] **Step 5: Commit** — `git commit -am "feat: record daily balance snapshots alongside balance changes"` (plus `git add src/data/history.ts`).

---

### Task 3: BalanceChart (SVG)

**Files:** Create `src/components/BalanceChart.tsx`, `src/components/BalanceChart.test.tsx`

**Interfaces:**
- Consumes: `BalanceSnapshot`, `Tone`, `formatShortDate`
- Produces: `default BalanceChart({ series: BalanceSnapshot[]; tone: Tone; currency: string; label: string })`

- [ ] **Step 1: Failing test**

```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import BalanceChart from './BalanceChart';

const series = [
  { date: '2026-09-01', balance: 100 }, { date: '2026-09-15', balance: 250 }, { date: '2026-10-01', balance: 250 },
];

test('renders an accessible chart with min/max and date labels', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="Balance up 150%" />);
  expect(screen.getByRole('img', { name: 'Balance up 150%' })).toBeInTheDocument();
  expect(screen.getByText('AUD 250.00')).toBeInTheDocument();
  expect(screen.getByText('AUD 100.00')).toBeInTheDocument();
  expect(screen.getByText('1 Sept')).toBeInTheDocument();
  expect(screen.getByText('1 Oct')).toBeInTheDocument();
});

test('shows the step value under the pointer', () => {
  render(<BalanceChart series={series} tone="good" currency="AUD" label="chart" />);
  const area = screen.getByTestId('chart-area');
  area.getBoundingClientRect = () => ({ left: 0, width: 300, top: 0, height: 120, right: 300, bottom: 120, x: 0, y: 0, toJSON: () => ({}) });
  fireEvent.pointerMove(area, { clientX: 200 }); // between 15 Sep and 1 Oct → 250
  expect(screen.getByRole('status')).toHaveTextContent('15 Sept · AUD 250.00');
  fireEvent.pointerLeave(area);
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});
```
(The `en-AU` short month for September may render as "Sep" or "Sept" depending on ICU; adjust the expected string to match the first run's output.)

- [ ] **Step 2:** `npx vitest run src/components/BalanceChart.test.tsx` — FAIL.

- [ ] **Step 3: Implement** `src/components/BalanceChart.tsx`

```tsx
import { useState, type PointerEvent } from 'react';
import type { BalanceSnapshot } from '../types/models';
import type { Tone } from '../lib/history';
import { formatShortDate } from '../lib/dates';

const W = 300;
const H = 120;
const PAD = 8;

const TONE_CLASSES: Record<Tone, { stroke: string; fill: string }> = {
  good: { stroke: 'stroke-green-600', fill: 'fill-green-600' },
  bad: { stroke: 'stroke-red-600', fill: 'fill-red-600' },
  neutral: { stroke: 'stroke-gray-500', fill: 'fill-gray-500' },
};

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export default function BalanceChart({ series, tone, currency, label }: {
  series: BalanceSnapshot[]; tone: Tone; currency: string; label: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  if (series.length === 0) return null;

  const t0 = time(series[0].date);
  const span = time(series[series.length - 1].date) - t0;
  // A single day of history spans the full width as a flat line.
  const xs = series.map((p) => (span === 0 ? 0 : ((time(p.date) - t0) / span) * W));
  const balances = series.map((p) => p.balance);
  const min = Math.min(...balances);
  const max = Math.max(...balances);
  const y = (b: number) => (max === min ? H / 2 : H - PAD - ((b - min) / (max - min)) * (H - 2 * PAD));

  let line = `M ${xs[0]} ${y(balances[0])}`;
  for (let i = 1; i < series.length; i++) line += ` H ${xs[i]} V ${y(balances[i])}`;
  if (span === 0) line += ` H ${W}`;
  const area = `${line} V ${H} H ${xs[0]} Z`;

  function onMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let i = 0;
    while (i + 1 < xs.length && xs[i + 1] <= x) i++; // step-after: value holds until next change
    setActive(i);
  }

  const c = TONE_CLASSES[tone];
  const money = (b: number) => `${currency} ${b.toFixed(2)}`;
  const activeX = active === null ? 0 : (span === 0 ? 0 : xs[active] / W) * 100;

  return (
    <div className="text-xs text-gray-500">
      <p>{money(max)}</p>
      <div data-testid="chart-area" className="relative h-28 w-full touch-none"
           onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={label}>
          <path d={area} className={c.fill} fillOpacity={0.1} stroke="none" />
          <path d={line} className={c.stroke} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        {active !== null && (
          <>
            <span className="pointer-events-none absolute inset-y-0 w-px bg-gray-400" style={{ left: `${activeX}%` }} />
            <span role="status"
                  className="pointer-events-none absolute top-0 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-white"
                  style={activeX > 50 ? { right: `${100 - activeX}%` } : { left: `${activeX}%` }}>
              {formatShortDate(series[active].date)} · {money(series[active].balance)}
            </span>
          </>
        )}
      </div>
      {max !== min && <p>{money(min)}</p>}
      <div className="mt-1 flex justify-between">
        <span>{formatShortDate(series[0].date)}</span>
        {series.length > 1 && <span>{formatShortDate(series[series.length - 1].date)}</span>}
      </div>
    </div>
  );
}
```

- [ ] **Step 4:** `npx vitest run src/components/BalanceChart.test.tsx` — PASS.
- [ ] **Step 5: Commit** — `git add src/components/BalanceChart* && git commit -m "feat: SVG step-line balance chart"`

---

### Task 4: AccountHistoryPanel

**Files:** Create `src/components/AccountHistoryPanel.tsx`, `src/components/AccountHistoryPanel.test.tsx`

**Interfaces:**
- Consumes: `subscribeHistory`, `seedSnapshot` (Task 2); `summarize`, `stepSeries`, `RANGES`, `Range` (Task 1); `BalanceChart` (Task 3); `isLiability`
- Produces: `default AccountHistoryPanel({ uid: string; account: Account; today?: string })`

- [ ] **Step 1: Failing test**

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import AccountHistoryPanel from './AccountHistoryPanel';
import { subscribeHistory, seedSnapshot } from '../data/history';
import type { Account, BalanceSnapshot } from '../types/models';

vi.mock('../data/history', () => ({ subscribeHistory: vi.fn(), seedSnapshot: vi.fn(() => Promise.resolve()) }));

const TODAY = '2026-10-10';
const acct = (over: Partial<Account> = {}): Account => ({
  id: 'a1', name: 'Savings', type: 'savings', balance: 1210, currency: 'AUD', isArchived: false, updatedAt: 0, ...over,
});
function withHistory(h: BalanceSnapshot[]) {
  (subscribeHistory as Mock).mockImplementation((_u, _id, cb: (s: BalanceSnapshot[]) => void) => { cb(h); return () => {}; });
}
const s = (date: string, balance: number) => ({ date, balance });

beforeEach(() => vi.clearAllMocks());

test('asset growth: green positive %, switches range', async () => {
  withHistory([s('2026-07-01', 1000), s('2026-09-01', 1100), s('2026-10-05', 1210)]);
  render(<AccountHistoryPanel uid="u" account={acct()} today={TODAY} />);
  const pct = screen.getByText('+21.0%');
  expect(pct).toHaveClass('text-green-700');
  expect(screen.getByText(/\+AUD 210\.00 since 1 Jul/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: '1M' }));
  expect(screen.getByText('+10.0%')).toBeInTheDocument();
  expect(screen.getByText(/over 1M/)).toBeInTheDocument();
});

test('credit card paid down: green positive % with negative dollar change', () => {
  withHistory([s('2026-08-01', 1000), s('2026-10-01', 800)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 800 })} today={TODAY} />);
  expect(screen.getByText('+20.0%')).toHaveClass('text-green-700');
  expect(screen.getByText(/-AUD 200\.00/)).toBeInTheDocument();
});

test('credit card balance grows: red negative %', () => {
  withHistory([s('2026-08-01', 800), s('2026-10-01', 1000)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 1000 })} today={TODAY} />);
  expect(screen.getByText('-25.0%')).toHaveClass('text-red-600');
});

test('asset decline: red negative %', () => {
  withHistory([s('2026-08-01', 1000), s('2026-10-01', 900)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 900 })} today={TODAY} />);
  expect(screen.getByText('-10.0%')).toHaveClass('text-red-600');
});

test('zero baseline: dollar change only, still toned', () => {
  withHistory([s('2026-08-01', 0), s('2026-10-01', 150)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 150 })} today={TODAY} />);
  expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  expect(screen.getByText(/\+AUD 150\.00/)).toHaveClass('text-red-600');
});

test('single snapshot shows tracking message', () => {
  withHistory([s('2026-10-10', 500)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 500 })} today={TODAY} />);
  expect(screen.getByText(/tracking since 10 Oct/i)).toBeInTheDocument();
});

test('empty history seeds today from the current balance once', () => {
  withHistory([]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 42 })} today={TODAY} />);
  expect(seedSnapshot).toHaveBeenCalledTimes(1);
  expect(seedSnapshot).toHaveBeenCalledWith('u', 'a1', 42, TODAY);
});
```

- [ ] **Step 2:** `npx vitest run src/components/AccountHistoryPanel.test.tsx` — FAIL.

- [ ] **Step 3: Implement** `src/components/AccountHistoryPanel.tsx`

```tsx
import { useEffect, useRef, useState } from 'react';
import type { Account, BalanceSnapshot } from '../types/models';
import { subscribeHistory, seedSnapshot } from '../data/history';
import { RANGES, stepSeries, summarize, type Range, type Tone } from '../lib/history';
import { isLiability } from '../lib/networth';
import { formatShortDate, localToday } from '../lib/dates';
import BalanceChart from './BalanceChart';

const TONE_TEXT: Record<Tone, string> = { good: 'text-green-700', bad: 'text-red-600', neutral: 'text-gray-500' };

function formatPct(p: number): string {
  const v = Math.abs(p) < 0.05 ? 0 : p; // avoid "+0.0%" / "-0.0%"
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function formatDelta(d: number, currency: string): string {
  const sign = d > 0 ? '+' : d < 0 ? '-' : '';
  return `${sign}${currency} ${Math.abs(d).toFixed(2)}`;
}

export default function AccountHistoryPanel({ uid, account, today = localToday() }: {
  uid: string; account: Account; today?: string;
}) {
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[] | null>(null);
  const [range, setRange] = useState<Range>('All');
  const balance = useRef(account.balance);
  const seeded = useRef(false);

  useEffect(() => { balance.current = account.balance; }, [account.balance]);

  useEffect(() => subscribeHistory(uid, account.id, (s) => {
    setSnapshots(s);
    if (s.length === 0 && !seeded.current) {
      seeded.current = true;
      seedSnapshot(uid, account.id, balance.current, today).catch(() => { seeded.current = false; });
    }
  }), [uid, account.id, today]);

  if (!snapshots || snapshots.length === 0) return <p className="text-xs text-gray-500">Loading…</p>;

  const summary = summarize(snapshots, range, today, isLiability(account.type))!;
  const series = stepSeries(snapshots, range, today);
  const period = range === 'All' ? `since ${formatShortDate(summary.since)}` : `over ${range}`;
  const tone = TONE_TEXT[summary.tone];
  const pctText = summary.displayPct === null ? null : formatPct(summary.displayPct);
  const deltaText = formatDelta(summary.delta, account.currency);

  return (
    <div className="flex flex-col gap-2 rounded bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          {pctText && <span className={`font-semibold ${tone}`}>{pctText}</span>}
          {pctText && ' · '}
          <span className={pctText ? 'text-gray-600' : `font-semibold ${tone}`}>{deltaText} {period}</span>
        </p>
        <div className="flex gap-1" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
                    className={`rounded px-2 py-0.5 text-xs ${range === r ? 'bg-blue-600 text-white' : 'border text-gray-700'}`}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <BalanceChart series={series} tone={summary.tone} currency={account.currency}
                    label={`${account.name} balance ${pctText ?? deltaText} ${period}`} />
      {summary.points < 2 && (
        <p className="text-xs text-gray-500">
          Tracking since {formatShortDate(summary.since)} — the chart fills in as your balance changes.
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 4:** `npx vitest run src/components/AccountHistoryPanel.test.tsx` — PASS.
- [ ] **Step 5: Commit** — `git add src/components/AccountHistoryPanel* && git commit -m "feat: account history panel with range buttons and progress %"`

---

### Task 5: Dropdown in AccountList + Dashboard wiring

**Files:** Modify `src/components/AccountList.tsx`, `src/components/AccountList.test.tsx`, `src/components/Dashboard.tsx`

**Interfaces:**
- Consumes: `AccountHistoryPanel` (Task 4), `recordStatementPayment(uid, id, amount, currentBalance)` (Task 2)
- Produces: `AccountList` prop `renderHistory?: (a: Account) => ReactNode`

- [ ] **Step 1: Failing tests** — append to `AccountList.test.tsx`:

```tsx
test('clicking an account name toggles its history dropdown', async () => {
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={vi.fn()}
                      renderHistory={(a) => <p>History for {a.name}</p>} />);
  const toggle = screen.getByRole('button', { name: 'Checking' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('History for Checking')).toBeInTheDocument();
  await userEvent.click(toggle);
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
});

test('edit and delete do not toggle the dropdown', async () => {
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={vi.fn()}
                      renderHistory={(a) => <p>History for {a.name}</p>} />);
  await userEvent.click(screen.getByRole('button', { name: /edit checking/i }));
  await userEvent.click(screen.getByRole('button', { name: /delete checking/i }));
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
});
```

- [ ] **Step 2:** `npx vitest run src/components/AccountList.test.tsx` — FAIL.

- [ ] **Step 3: Implement**

`AccountList.tsx` — add `type ReactNode` to the react import, add the `renderHistory` prop, `expanded` state, and restructure the row:

```tsx
export default function AccountList({
  accounts, onEdit, onDelete, onPayment = () => {}, today = localToday(), renderHistory,
}: {
  accounts: Account[]; onEdit: (a: Account) => void; onDelete: (id: string) => void;
  onPayment?: (id: string, amount: number) => void; today?: string;
  renderHistory?: (a: Account) => ReactNode;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  if (accounts.length === 0) return <p className="text-gray-500">No accounts yet. Add one to get started.</p>;

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return (
    <ul className="divide-y rounded border">
      {accounts.map((a) => {
        const open = expanded.has(a.id);
        return (
          <li key={a.id} className="p-3">
            <div className="flex items-center justify-between">
              <div>
                <button type="button" onClick={() => toggle(a.id)} aria-expanded={open} aria-controls={`history-${a.id}`}
                        className="flex items-center gap-1 text-left font-medium">
                  <span aria-hidden="true" className="text-gray-400">{open ? '▾' : '▸'}</span>
                  <span>{a.name}</span>
                </button>
                <p className="text-xs text-gray-500">{a.type}</p>
                {a.type === 'credit' && <StatementLine account={a} today={today} onPayment={onPayment} />}
              </div>
              <div className="flex items-center gap-3">
                <span className={isLiability(a.type) ? 'text-red-600' : 'text-gray-900'}>
                  {isLiability(a.type) ? '-' : ''}{a.currency} {a.balance.toFixed(2)}
                </span>
                <button onClick={() => onEdit(a)} className="text-sm text-blue-600" aria-label={`Edit ${a.name}`}>Edit</button>
                <button onClick={() => onDelete(a.id)} className="text-sm text-red-600" aria-label={`Delete ${a.name}`}>Delete</button>
              </div>
            </div>
            {open && <div id={`history-${a.id}`} className="mt-3">{renderHistory?.(a)}</div>}
          </li>
        );
      })}
    </ul>
  );
}
```

`Dashboard.tsx`:
- import `AccountHistoryPanel from './AccountHistoryPanel'`.
- In `handleSubmit`, when editing, don't send an unchanged balance (so renames write no snapshot):
```ts
      if (editing) {
        const { balance, ...rest } = input;
        await updateAccount(user!.uid, editing.id, balance === editing.balance ? rest : input);
      } else await addAccount(user!.uid, input);
```
- `handlePayment`:
```ts
  async function handlePayment(id: string, amount: number) {
    setError(null);
    const account = accounts.find((a) => a.id === id);
    if (!account) return;
    try {
      await recordStatementPayment(user!.uid, id, amount, account.balance);
    } catch {
      setError("Couldn't record that payment. Please try again.");
    }
  }
```
- Pass to `AccountList`: `renderHistory={(a) => <AccountHistoryPanel uid={user.uid} account={a} />}`

- [ ] **Step 4:** `npm test && npm run lint && npm run build` — all PASS, no type errors.
- [ ] **Step 5: Commit** — `git commit -am "feat: dropdown balance history chart per account"`

---

### Task 6: Full verification

- [ ] `npm test`, `npm run test:data`, `npm run test:rules`, `npm run lint`, `npm run build` — all green.
- [ ] Manual: `npm run dev`, open an account (seeds snapshot, shows tracking message), edit its balance (chart gains a step, % appears), card payment (green +%), switch ranges, collapse.
