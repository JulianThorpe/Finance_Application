# Long-Term Accounts Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Accounts ticked "long-term" (super, HECS) sit in their own collapsible section. Net worth leaves them out while the section is collapsed and includes them while it is open, and each view has its own % change and chart.

**Architecture:** A new optional `isLongTerm` flag on `Account`. Only the all-in net worth history stays stored. The everyday history is derived client side: the all-in history minus the long-term accounts' per-account histories (`subtractHistories`). `Dashboard` owns the open/closed state and feeds both the account list and the net worth card.

**Tech Stack:** React 19, TypeScript, Tailwind v3, Firebase Firestore, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-23-long-term-accounts-design.md`

## Global Constraints

- `isLongTerm` missing = false. Existing accounts are everyday accounts, and no migration is written.
- The checkbox label is exactly **`Long-term (e.g. super, HECS)`**. It is unchecked by default and also shown when editing.
- The section header is exactly **`Long-term accounts (N)`**, with the `▸`/`▾` chevron in the same style as account rows.
- The net worth heading reads **`Net worth (incl. long-term)`** when expanded and long-term accounts exist, and **`Net worth`** otherwise.
- The section is collapsed by default and its state is not persisted.
- Archived accounts are excluded from both totals and from the subtraction.
- `useNetWorthHistory`, `data/networth.ts` and `firestore.rules` are **unchanged**.
- Run tests with `npm test`; the build check is `npm run build`; lint is `npm run lint`.

## Review Focus

1. **The last long-term account is deleted or unticked while the section is open.** The header disappears, the headline drops back to plain `Net worth`, and no "incl. long-term" label is left behind. Covered by the effective-open rule in Task 5 and its test.
2. **A long-term account's history starts after the first net worth snapshot** (a super account added today). Days before it are unchanged and only today drops it. Covered by a `subtractHistories` test in Task 2.
3. **An archived long-term account** must not be subtracted, because the all-in total never included it. Covered by a `NetWorthSection`/`everydayAccounts` test in Task 5.
4. **A long-term history is still loading or failed to load.** The collapsed view must not show a % built from a partial subtraction. Covered by a hook test (`null` until all loaded) in Task 3 and by the card receiving `history={null}` in Task 5.
5. **A long-term account's history has a date the all-in history lacks.** The everyday history gets a point on that date (all-in carried forward minus the new contribution). Covered by a `subtractHistories` test in Task 2.

---

### Task 1: `isLongTerm` flag and form checkbox

**Files:**
- Modify: `src/types/models.ts` (Account)
- Modify: `src/components/AccountForm.tsx`
- Test: `src/components/AccountForm.test.tsx`

**Interfaces:**
- Produces: `Account.isLongTerm?: boolean`. `AccountForm` always submits `isLongTerm: boolean`.

- [ ] **Step 1: Write the failing tests** in `AccountForm.test.tsx`, matching its existing style:
  - `long-term box is unchecked for a new account and submits false`: the checkbox labelled `Long-term (e.g. super, HECS)` is not checked, and submitting calls `onSubmit` with `expect.objectContaining({ isLongTerm: false })`.
  - `ticking long-term submits true`: click the box, then submit, and expect `objectContaining({ isLongTerm: true })`.
  - `editing a long-term account shows the box ticked`: render with `account={{ ...base, isLongTerm: true }}`. The box is checked, and unticking then submitting gives `isLongTerm: false`.
  - `editing an account without the flag shows it unticked`.
- [ ] **Step 2: Run** `npx vitest run src/components/AccountForm.test.tsx`. Expected: the 4 new tests FAIL (no checkbox).
- [ ] **Step 3: Implement.** Add `isLongTerm?: boolean; // missing = false: an everyday account` to `Account`. In `AccountForm`, add `const [longTerm, setLongTerm] = useState(account?.isLongTerm ?? false)` and a checkbox below Currency (`<label className="flex items-center gap-2 text-sm"><input type="checkbox" …/> Long-term (e.g. super, HECS)</label>`). Include `isLongTerm: longTerm` in the submitted object.
- [ ] **Step 4: Run** the same command. Expected: all PASS.
- [ ] **Step 5: Commit** `feat: mark an account as long-term`.

### Task 2: `isLongTerm` helper and `subtractHistories`

**Files:**
- Modify: `src/lib/networth.ts`, `src/lib/history.ts`
- Test: `src/lib/networth.test.ts`, `src/lib/history.test.ts`

**Interfaces:**
- Consumes: `AccountHistory`, `baselineSnapshot`, `roundCents` (existing, `src/lib/history.ts`).
- Produces:
  - `isLongTerm(a: Account): boolean` in `src/lib/networth.ts`
  - `subtractHistories(total: BalanceSnapshot[], accounts: AccountHistory[]): BalanceSnapshot[]` in `src/lib/history.ts`

- [ ] **Step 1: Write the failing tests.**
  - `networth.test.ts`: `isLongTerm` returns true for `{ isLongTerm: true }` and false for `false` and for a missing flag.
  - `history.test.ts`, `describe('subtractHistories')`, with `s(date, balance)`:
    - `no long-term accounts returns the total unchanged`: `subtractHistories(T, [])` toEqual `T`.
    - `subtracts a long-term asset`: total `[s('2026-09-01',1000), s('2026-10-01',1200)]` and asset `[s('2026-09-01',300), s('2026-10-01',350)]` → `[s('2026-09-01',700), s('2026-10-01',850)]`.
    - `adds back a long-term liability`: total `[s('2026-09-01',500)]` and a liability `[s('2026-09-01',200)]` → `[s('2026-09-01',700)]`.
    - `an account starting later counts as 0 before`: total `[s('2026-09-01',1000), s('2026-10-10',1500)]` and asset `[s('2026-10-10',400)]` → `[s('2026-09-01',1000), s('2026-10-10',1100)]`.
    - `a date only in the account history gets a point`: total `[s('2026-09-01',1000)]` and asset `[s('2026-09-01',300), s('2026-09-15',350)]` → `[s('2026-09-01',700), s('2026-09-15',650)]`.
    - `account dates before the first total are dropped`: total `[s('2026-09-01',1000)]` and asset `[s('2026-08-01',100), s('2026-09-01',300)]` → `[s('2026-09-01',700)]`.
    - `rounds to cents`: total 0.3 with an asset of 0.1 gives `0.2`, not `0.19999…`.
- [ ] **Step 2: Run** `npx vitest run src/lib`. Expected: the new tests FAIL (not exported).
- [ ] **Step 3: Implement.** `isLongTerm` is `a.isLongTerm === true`. For `subtractHistories`, empty `total` → `[]`, and empty `accounts` → `total`. Otherwise take the union of dates `>= total[0].date`, sorted. For each date, the value is `roundCents(valueAt(total, d) − Σ signed valueAt(account, d))`, where `valueAt(snaps, d) = baselineSnapshot(snaps.filter(s => s.date <= d), d)?.balance ?? 0`. Pull the per-account signed sum out of `combineHistories` into a small shared `contributionAt(accounts, date)` helper, and have `combineHistories` use it too, so both stay identical.
- [ ] **Step 4: Run** `npx vitest run src/lib`. Expected: all PASS, including the existing `combineHistories` tests.
- [ ] **Step 5: Commit** `feat: derive a net worth history without long-term accounts`.

### Task 3: `useLongTermHistories` hook

**Files:**
- Create: `src/hooks/useLongTermHistories.ts`
- Test: `src/hooks/useLongTermHistories.test.ts`

**Interfaces:**
- Consumes: `subscribeHistory(uid, accountId, cb, database?, onError?)` from `src/data/history.ts`; `isLiability`; `localDate`.
- Produces: `useLongTermHistories(uid: string, accounts: Account[]): { histories: AccountHistory[] | null; failed: boolean }`

- [ ] **Step 1: Write the failing tests.** Mock `../data/history` the way `useNetWorthHistory.test.ts` mocks `../data/networth`, capturing each account's callback by id.
  - `empty list returns [] immediately`: `histories` toEqual `[]`.
  - `null until every account has reported`: there are two accounts, and only one emits, so the result is `null`. Once the second emits, `histories` is the two `{ liability, snapshots }` in account order.
  - `liability follows the account type`: a `loan` gives `liability: true`.
  - `an empty history falls back to the current balance on the day it was set`: account `{ balance: 500, updatedAt: <ms for 2026-10-01 local> }` emits `[]` → snapshots `[{ date: localDate(updatedAt), balance: 500 }]`.
  - `an error sets failed`: `onError` gives `failed: true`.
  - `unsubscribes accounts that leave the list`: rerender without one account, and its unsubscribe mock was called.
- [ ] **Step 2: Run** `npx vitest run src/hooks/useLongTermHistories.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Hold state as `Record<id, BalanceSnapshot[]>`. Use one effect keyed on the account ids joined into a string, which subscribes to each id and returns all the unsubscribes. Derive the result during render: `null` if any id is missing from the state, otherwise map the accounts to `AccountHistory` with the empty-history fallback. Clear `failed` on the next successful emit.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat: load long-term account histories`.

### Task 4: Long-term section in the account list

**Files:**
- Modify: `src/components/AccountList.tsx`
- Test: `src/components/AccountList.test.tsx`

**Interfaces:**
- Consumes: `isLongTerm` (Task 2).
- Produces: new `AccountList` props `longTermOpen?: boolean` (default false) and `onToggleLongTerm?: () => void`.

- [ ] **Step 1: Write the failing tests:**
  - `long-term accounts sit in a collapsed section`: given `Checking` (everyday) and `Super` (`isLongTerm: true`) with `longTermOpen={false}`, `Checking` is shown. The button `Long-term accounts (1)` has `aria-expanded="false"`, and `queryByText('Super')` is not in the document.
  - `clicking the header asks to toggle`: `onToggleLongTerm` is called once.
  - `open section shows long-term accounts with edit/delete`: with `longTermOpen`, `Super` is visible and `Delete Super` fires `onDelete('s')`.
  - `no header without long-term accounts`: `queryByRole('button', { name: /long-term accounts/i })` is null.
  - `only long-term accounts still shows the section, not the empty message`.
  - `editing a long-term account shows its editor in the section`: with `longTermOpen`, `editingId='s'` and `renderEditor` returning a marker, the marker renders.
- [ ] **Step 2: Run** `npx vitest run src/components/AccountList.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Pull the per-account `<li>` body into a local `renderRow(a)`, and split `accounts` with `isLongTerm`. Render the everyday `<ul>` (skip it if it's empty), then, if there are long-term accounts, a header button (`aria-expanded={longTermOpen}`, `aria-controls="long-term-accounts"`, chevron `▾`/`▸`, text `Long-term accounts ({n})`), then `<ul id="long-term-accounts" hidden={!longTermOpen}>` with the rows rendered only when open. Wrap it all in a `flex flex-col gap-3` div. The empty message stays for `accounts.length === 0`.
- [ ] **Step 4: Run** the same command. Expected: all PASS, including the existing tests.
- [ ] **Step 5: Commit** `feat: long-term accounts dropdown section`.

### Task 5: Switch the net worth card and wire up Dashboard

**Files:**
- Modify: `src/components/NetWorthCard.tsx`, `src/components/Dashboard.tsx`
- Test: `src/components/NetWorthCard.test.tsx`, plus a new `src/components/Dashboard.test.tsx` *only if* the pure helper below can't be tested elsewhere. Prefer putting `everydayAccounts` in `src/lib/networth.ts` and testing it there.

**Interfaces:**
- Consumes: `isLongTerm`, `subtractHistories` (Task 2), `useLongTermHistories` (Task 3), the `AccountList` props (Task 4).
- Produces: `NetWorthCard` prop `includesLongTerm?: boolean` (default false), which only changes the heading. `everydayAccounts(accounts: Account[]): Account[]` and `longTermAccounts(accounts: Account[]): Account[]` in `src/lib/networth.ts`. Both drop archived accounts.

- [ ] **Step 1: Write the failing tests:**
  - `networth.test.ts`: `everydayAccounts` / `longTermAccounts` split on the flag and both exclude `isArchived` accounts, so an archived long-term account is in neither.
  - `NetWorthCard.test.tsx`: `labels the all-in view`. With `includesLongTerm`, the heading button is named `Net worth (incl. long-term)`; without it, the name is `Net worth`.
  - `NetWorthCard.test.tsx`: `keeps the chosen range when switching views`. Render, click `1M`, rerender with a different `accounts`/`history`/`includesLongTerm`, and `1M` is still the selected range.
- [ ] **Step 2: Run** `npx vitest run src/lib src/components/NetWorthCard.test.tsx`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - `NetWorthCard`: render the heading text from `includesLongTerm`. Nothing else changes; the parent swaps `accounts` and `history`.
  - `Dashboard`: add `const [longTermOpen, setLongTermOpen] = useState(false)`. Compute `longTerm = longTermAccounts(accounts)`, and set `showAll = longTermOpen && longTerm.length > 0` (the effective-open rule, Review Focus 1). Pass `longTermOpen={showAll}` and `onToggleLongTerm={() => setLongTermOpen(o => !o)}` to `AccountList`. Pass `showAll` to `NetWorthSection`.
  - `NetWorthSection({ uid, accounts, synced, showAll })`: `useNetWorthHistory(uid, accounts, synced, today)` stays as it is (all accounts). Call `useLongTermHistories(uid, longTermAccounts(accounts))`, then `useMemo` `everyday = snapshots && histories ? subtractHistories(snapshots, histories) : null`. Render `<NetWorthCard accounts={showAll ? accounts : everydayAccounts(accounts)} history={showAll ? snapshots : everyday} failed={showAll ? failed : failed || ltFailed} includesLongTerm={showAll} today={today} />`.
- [ ] **Step 4: Run** `npm test`. Expected: the whole suite PASSES.
- [ ] **Step 5: Verify** `npm run build` and `npm run lint` with no errors. Then run `npm run dev` and, in the browser, tick an existing account as long-term. Check that it moves into the collapsed section, that the headline drops by its balance with the collapsed % unchanged in shape (no jump), that expanding restores the old headline, % and chart, and that unticking it returns everything.
- [ ] **Step 6: Commit** `feat: net worth switches with the long-term section`.
