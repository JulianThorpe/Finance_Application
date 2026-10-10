# Balance History Chart — Design

**Date:** 2026-10-10
**Status:** Approved in conversation; awaiting written-spec review

## Goal

Let the user track progress on each account by viewing a time-series chart of its balance. The chart is hidden by default and expands as a dropdown beneath an account when the account is clicked.

## Requirements (from the user)

- Per-account balance-over-time chart showing increases and decreases.
- Hidden until the account is clicked (dropdown); clicking again hides it.
- History is recorded **from now on** — no backfill, no derivation from transactions.
- Range buttons **1M / 3M / 1Y / All**; percentage is change across the selected range.
- Colouring:
  - Credit cards: balance decreasing → positive, green; increasing → red.
  - Normal (asset) accounts: increasing → green; decreasing → red.

## Assumptions / decisions

- **Loans are treated like credit cards** (any liability per `isLiability()` in `src/lib/networth.ts`).
- **Liability percentages are sign-flipped to show progress:** a card going 1,000 → 800 displays `+20.0%` in green. The dollar figure shows the raw balance movement (`−AUD 200.00`).
- **Daily resolution:** at most one snapshot per account per local calendar day; last write of the day wins.
- **Hand-rolled SVG chart**, no charting dependency.
- Default range is **All** (history is new). Selected range is held in component state per account; not persisted.
- Multiple accounts may be expanded simultaneously.

## Data model

```ts
// src/types/models.ts
export interface BalanceSnapshot {
  date: string;    // local "YYYY-MM-DD"; also the document id
  balance: number; // same non-negative magnitude convention as Account.balance
}
```

Path: `users/{uid}/accounts/{accountId}/history/{date}`.

Existing rule `match /users/{userId}/{document=**}` already restricts this to the owner. A rules test is added to prove cross-user access to `history` is denied.

## Recording snapshots (`src/data/accounts.ts`, `src/data/history.ts`)

All snapshot writes happen in the **same `writeBatch`** as the account write so they cannot diverge.

| Operation | Snapshot behaviour |
|---|---|
| `addAccount` | Pre-generate the account doc ref; batch-write account + snapshot `{ date: today, balance }`. |
| `updateAccount` | If `patch.balance` is defined, batch-write account update + today's snapshot with `patch.balance`. Otherwise no snapshot. |
| `recordStatementPayment` | Gains a `currentBalance: number` parameter. Account still updated with atomic `increment`s; snapshot balance = `currentBalance − amount`. (Rare offline multi-device race may make that day's point slightly off; next balance change corrects it.) |
| `deleteAccount` | Read all `history` docs for the account and batch-delete them along with the account (Firestore does not cascade). |

`today` comes from a shared `localToday()` in new `src/lib/dates.ts` (moved out of `AccountList.tsx`). Data-layer functions accept an optional `today` parameter for deterministic tests.

`src/data/history.ts` exports:
- `historyCollection(uid, accountId, db?)`
- `snapshotRef(uid, accountId, date, db?)`
- `subscribeHistory(uid, accountId, cb, db?)` — `onSnapshot` ordered by `date` ascending.
- `seedSnapshot(uid, accountId, balance, today?, db?)` — writes today's snapshot; used when an existing account's history is empty.

**Seeding existing accounts:** when an expanded panel's subscription returns zero snapshots, the panel calls `seedSnapshot` with the account's current balance (once per mount).

`Dashboard.tsx` (the only caller) looks up the account's current balance from its `accounts` state by id and passes it to `recordStatementPayment(uid, id, amount, currentBalance, db?)`. Existing emulator tests calling this function are updated for the new parameter.

## Pure logic (`src/lib/history.ts`)

No React or Firebase imports; fully unit-tested.

- `type Range = '1M' | '3M' | '1Y' | 'All'`
- `rangeStart(range, today): string | null` — ISO date of range start (`null` for All). 1M/3M/1Y subtract calendar months/years from `today`.
- `baselineSnapshot(snapshots, start)` — last snapshot with `date <= start`; if none, first snapshot in range; for All, first snapshot overall.
- `summarize(snapshots, range, today, liability)` →
  ```ts
  {
    start: number;            // baseline balance
    end: number;              // latest balance
    delta: number;            // end − start (raw)
    pct: number | null;       // null when start === 0
    displayPct: number | null;// pct, negated for liabilities
    tone: 'good' | 'bad' | 'neutral';
    since: string;            // date of first snapshot (for "Tracking since")
    points: number;           // snapshot count
  }
  ```
  `tone`: `delta === 0` → neutral; asset `delta > 0` → good; liability `delta < 0` → good; else bad.
- `stepSeries(snapshots, range, today)` → `{ date: string; balance: number }[]` for the chart: baseline value pinned at range start (when a snapshot exists before the range), each change, and the last value extended to `today`.

## UI

### `AccountList.tsx`
- Account name becomes a `<button aria-expanded aria-controls>` with a ▸/▾ chevron that toggles that account's panel.
- Expanded IDs held in a `Set<string>` state.
- Edit / Delete / Add payment are separate controls and do not toggle.
- When expanded, renders `<AccountHistoryPanel account={a} />` full-width below the row.

### `AccountHistoryPanel.tsx`
- Subscribes to history while mounted; unsubscribes on unmount.
- Range buttons 1M · 3M · 1Y · All (default All), `aria-pressed` on active.
- Headline: `{displayPct}%` (one decimal, explicit `+` sign) · `{currency} {delta}` · `over {range}` (or `since {date}` for All). Green for good, red for bad, grey for neutral.
- `pct === null` (baseline 0): omit percentage; show dollar change, still toned.
- `points < 2`: flat line plus "Tracking since {date} — the chart fills in as your balance changes."
- Loading state: small "Loading…" text.

### `BalanceChart.tsx`
- Props: `series`, `tone`, `currency`.
- Responsive SVG (`viewBox`, width 100%), step-after path with light area fill; stroke/fill colour from tone (green-600 / red-600 / gray-500).
- Min/max y labels and first/last date labels.
- Pointer/touch: nearest point highlighted with tooltip showing date and balance.
- `role="img"` with an `aria-label` summarising the range change.

## Testing

- **Unit (`src/lib/history.test.ts`):** range starts (incl. month-end edge, e.g. 31 Mar − 1M), baseline selection (before range / inside range / All), pct and sign flip for liabilities, zero baseline → null, tone for asset/liability/neutral, step series pinning and extension to today, single-point history.
- **Component:**
  - `AccountList.test.tsx`: clicking name expands/collapses; Edit/Delete don't toggle; `aria-expanded` reflects state.
  - `AccountHistoryPanel.test.tsx` (history module mocked): range switching updates headline; green/red classes; zero-baseline and single-point messages; seeds when empty.
- **Emulator (`tests/accounts.data.test.ts`):** add writes snapshot; balance edit writes/overwrites today's snapshot; non-balance edit writes none; payment snapshot = current − amount; delete removes history.
- **Rules (`tests/firestore.rules.test.ts`):** another user cannot read/write `history`.

## Out of scope

- Backfilling past balances; deriving history from transactions (possible after Phase 2).
- Combined / net-worth chart across accounts.
- Persisting the selected range across sessions.
- Trend lines, forecasting, statistical analysis.
