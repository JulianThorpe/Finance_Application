# Long-Term Accounts Section — Design

**Date:** 2026-11-23
**Status:** Agreed in conversation; awaiting written-spec review

## Intent

Some balances — superannuation, HECS/HELP debt — are long-term: real, but not money the user
can touch or has to service day to day. Counting them in the headline net worth swamps the
everyday picture. The user wants those accounts in their own collapsible section, with the
headline net worth switching depending on whether that section is open.

## Requirements (from the user)

- A checkbox on the account form marks an account as long-term (e.g. super, HECS).
- Long-term accounts appear in their own dropdown section, separate from the other accounts.
- **Section collapsed:** the headline net worth is the total *without* long-term accounts
  (the "previous value").
- **Section expanded:** the headline net worth becomes the total *including* them.
- The running percentage / dollar change and the chart are **kept separate** for the two
  views: collapsed shows the history of the everyday total, expanded shows the history of
  the all-in total. Neither view's numbers leak into the other.

## Non-goals / anti-goals

- No new account types — the flag is independent of `type`. A HECS debt is a `loan` with the
  box ticked; super is `investment` (or `other`) with the box ticked. Liability handling is
  unchanged (`isLiability()`).
- Failure even if it "works": the collapsed view's % change jumping because super is mixed
  into its history, or the expanded view showing the everyday history.

## Data model

```ts
// src/types/models.ts — Account
isLongTerm?: boolean;  // missing = false, so existing accounts are everyday accounts
```

`AccountInput` picks it up automatically. `AccountForm` always submits it (`true`/`false`).

### Net worth histories

Only one net worth history is stored: the existing `users/{uid}/networth/{date}` (the all-in
total over every non-archived account). It and its writer/backfill stay exactly as they are.

The **everyday history is derived, not stored** (Claude's call, after the builder review):

> everyday(date) = all-in(date) − long-term contribution(date)

where the long-term contribution is the signed sum (assets +, liabilities −) of the
long-term accounts' own per-account histories (`accounts/{id}/history`) as of that date,
stepping forward like `combineHistories` does (an account counts as 0 before its first
snapshot).

Why derived rather than a second stored collection:

- **Ticking the box on an existing account just works.** Super will almost always be
  flagged after it already exists. A stored everyday history would still have super in its
  past days, so the collapsed view's % would jump by the whole super balance, which is the
  anti-goal. Derived, the past is recomputed from the current flags straight away.
- **Nothing silently changes on deploy.** With no long-term accounts, the everyday history
  *is* the `networth` history, so the chart and % the user sees today don't change.
- **Deleted accounts' past is kept**, because the all-in history already holds it.
- No new collection, backfill, or rules change.

Known limit: a long-term account that is later *deleted* has no history left to subtract, so
its past contribution stays in the everyday history. Acceptable; it's rare.

## Logic

- `src/lib/networth.ts`: add `isLongTerm(a)` (treats missing as false). `calculateNetWorth`
  stays the generic sum; callers pass all accounts or the everyday subset.
- `src/lib/history.ts`: new pure `subtractHistories(total, accounts)`. Its inputs are the
  all-in snapshots and the long-term `AccountHistory[]`. For each date in the union of all
  their dates on or after the first all-in snapshot, it returns
  `roundCents(totalAt(date) − contributionAt(date))`, using `baselineSnapshot` for both.
  With an empty `accounts` it returns `total` unchanged.
- New hook (e.g. `useLongTermHistories(uid, longTermAccounts)`) subscribes via
  `subscribeHistory` to each long-term account's history (usually 1–3 accounts) and returns
  `AccountHistory[]`, or `null` until all have loaded. An account whose history is empty
  falls back to `{ date: localDate(updatedAt), balance }`, like the backfill does.
- `Dashboard`'s `NetWorthSection` computes `everydayHistory = subtractHistories(networth,
  longTerm)` (memoised). If there are no long-term accounts, it is just the `networth`
  history. `useNetWorthHistory` is unchanged and keeps recording the all-in total every day,
  whichever view is showing.

## UI

### Account form (`AccountForm.tsx`)

- Checkbox labelled **"Long-term (e.g. super, HECS)"**, below Currency, unchecked by default.
- Also shown when editing, so a mistake can be fixed (builder's/Claude's call — the user
  mentioned creation).

### Account list (`AccountList.tsx` / `Dashboard.tsx`)

- Everyday accounts render as today.
- Below them, if any long-term accounts exist, a toggle header
  **"▸ Long-term accounts (N)"** (▾ when open) — same chevron style as account rows and the
  net worth heading, with `aria-expanded`/`aria-controls`.
- Expanded: the long-term accounts render beneath it using the same row component (history
  dropdown, edit-in-place, delete all work identically).
- No long-term accounts → no header, and the headline is simply the everyday total (which then
  equals the all-in total).
- The empty-state message ("No accounts yet") still shows only when there are no accounts at
  all.
- **Default collapsed**, not persisted across reloads (Claude's call).

### Net worth card (`NetWorthCard.tsx`)

- The expanded/collapsed state lives in `Dashboard` and is passed down to both the list
  section and the net worth card.
- Collapsed: headline = everyday total; summary/chart from the derived everyday history with
  the everyday total as today's live value.
- Expanded: headline = all-in total; summary/chart from the `networth` history with the all-in
  total as the live value.
- While the long-term histories are still loading, the collapsed view shows the headline but
  holds the summary/chart (same as the history-loading state today).
- When expanded (and long-term accounts exist), the heading reads
  **"Net worth (incl. long-term)"** so it's clear which figure is showing.
- The selected range (1W/1M/…) is shared between the two views; a range unreachable in the
  newly shown history is disabled as it is today.
- `failed` message shows if the history currently displayed failed to load.

## Edge cases (Claude's calls)

- **Flipping the flag on an existing account** takes effect across the whole everyday
  history immediately, because that history is derived from the current flags.
- Archived accounts stay excluded from both totals.
- Mixed currencies: unchanged single-currency assumption.

## Tests

- `networth` lib: everyday vs all-in totals with long-term asset and liability accounts.
- `subtractHistories`: no long-term accounts → unchanged; asset and liability long-term
  accounts; long-term account starting after the first total; dates only in one input.
- Long-term history hook: subscribes per account, `null` until loaded, empty-history fallback.
- `AccountForm`: checkbox defaults off, submits `isLongTerm`, prefilled when editing.
- `AccountList`: long-term accounts hidden until header clicked; header hidden when none;
  toggle reports state up.
- `NetWorthCard`: shows the everyday total/history collapsed and the all-in total/history
  expanded; label changes.

## Left to the builder

Component/prop naming, whether the section toggle header lives in `AccountList` or
`Dashboard`, and test file layout.
