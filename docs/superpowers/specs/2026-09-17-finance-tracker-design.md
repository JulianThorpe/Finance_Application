# Personal Finance Tracker — Design Spec

**Date:** 2026-09-17
**Status:** Approved for planning
**Author:** Julian (with Claude)

## 1. Purpose

A private, cross-device personal finance tracker that lets a single user
see their current financial state at a glance and update it from any of
their devices, with changes reflected everywhere. It must have **no
recurring subscription fee**.

### Goals
- See current financial state (balances + net worth) at a glance.
- Update on one device, see it reflected on all others.
- Track balances, transactions/spending, budgets, and bills over time.
- Run on two computers and two phones.
- No monthly/subscription fee.
- Keep financial data reasonably secure and private.

### Non-goals (v1)
- Automatic bank syncing via paid aggregators (Plaid/MX/Yodlee) — conflicts
  with the no-fee goal.
- Multi-user / shared households — single user only.
- Native app-store apps — delivered as a PWA instead.
- End-to-end (zero-knowledge) encryption — noted as a possible future upgrade,
  not in scope for v1.

## 2. Users & scale
- **Single user** across any number of devices (currently ~4: 2 computers,
  2 phones — but device count is not fixed; devices are added/removed just by
  logging in or out, with no configured limit).
- Low data volume (personal finances): hundreds to low-thousands of
  transactions per year.

## 3. Constraints & key decisions
| Decision | Choice | Rationale |
|----------|--------|-----------|
| Cost | Must be free (no subscription) | Hard user requirement |
| Data entry | Manual + CSV/OFX file import | Free; no paid aggregator |
| Form factor | Progressive Web App (PWA) | One app, all devices, no app stores |
| Data location | Free cloud backend (Firebase) | Real-time sync + offline, free tier, low maintenance |
| Security posture | Firebase Auth (strong password + 2FA) + server-side Security Rules | Secure and simple; not zero-knowledge |

## 4. Architecture

### Frontend
- **React + Vite + TypeScript**, built as an installable PWA.
- **Tailwind CSS** for styling.
- A lightweight **chart library** (e.g. Recharts or Chart.js) for
  net-worth trend and spending breakdowns.
- **Service worker** for offline app-shell and installability.

### Backend (Firebase, free "Spark" plan)
- **Firebase Auth** — email/password login with 2FA (TOTP/second factor).
- **Cloud Firestore** — primary datastore. Provides built-in real-time
  sync across devices and offline persistence with automatic replay on
  reconnect. This *is* the sync mechanism — no custom sync code.
- **Firebase Hosting** — serves the PWA over HTTPS at a free URL.

### Sync model
- All writes go to Firestore. Firestore pushes updates to other
  logged-in devices in near real time.
- Offline edits are queued locally and synced automatically on reconnect.
- Last-write-wins at the document level (acceptable for single-user use).

## 5. Data model (Cloud Firestore)

All data is namespaced under the authenticated user's UID:

```
users/{uid}
  profile              → displayName, defaultCurrency, createdAt
  accounts/{id}        → name, type, balance, currency, isArchived, updatedAt
  balanceSnapshots/{id}→ accountId, balance, capturedAt   (for net-worth history)
  transactions/{id}    → date, amount, accountId, category, note, source, createdAt
  budgets/{id}         → category, monthlyLimit, month (YYYY-MM)
  bills/{id}           → name, amount, dueDay, recurrence, accountId, isActive
```

- `accounts.type` ∈ {checking, savings, credit, investment, cash, loan, other}.
  Credit/loan balances are treated as negative toward net worth.
- `transactions.source` ∈ {manual, import} for traceability.
- `balanceSnapshots` are written when balances are updated, enabling a
  net-worth-over-time chart without recomputing from every transaction.

## 6. Security

- **Firestore Security Rules** (enforced server-side, cannot be bypassed by
  a tampered client): a user may read/write only documents under their own
  `users/{uid}` subtree, and only when authenticated.
- **Auth hardening:** strong unique password + 2FA enabled.
- **In transit:** HTTPS/TLS. **At rest:** Google AES-256 (provider-managed
  keys; not zero-knowledge).
- **Threat model note:** worst case is a privacy breach of financial
  *records*, not movement of money — no bank credentials or account numbers
  capable of transactions are stored.
- Security Rules are covered by automated tests against the Firebase emulator.

## 7. Feature phases

Each phase is independently usable. Implement in order; ship Phase 1 first.

### Phase 1 — Balances & net worth (MVP)
- Auth (sign up / sign in / 2FA), PWA installable on all devices.
- CRUD accounts; update balances.
- Dashboard: total net worth + per-account balances.
- Real-time cross-device sync + offline support proven end to end.

### Phase 2 — Transactions & spending
- Manual transaction entry.
- CSV/OFX import with a preview/confirm step before saving.
- Spending-by-category views and simple charts.

### Phase 3 — Budgets
- Monthly limit per category; progress vs. actual spending.

### Phase 4 — Bills & recurring
- Recurring bill definitions; upcoming/overdue view.

## 8. Error handling & UX
- Persistent **offline / sync-status indicator**.
- **Import preview**: parse + validate CSV/OFX, show a table, let the user
  confirm or cancel before anything is written.
- Optimistic UI for edits (instant feedback; background sync).
- Clear, non-technical error messages for auth and import failures.

## 9. Testing strategy
- **Unit tests** for pure logic: net-worth calculation (incl. negative
  credit/loan balances), CSV/OFX parsing, budget math, recurrence dates.
- **Security-rules tests** via the Firebase emulator (a user cannot read or
  write another user's data; unauthenticated access is denied).
- **Manual multi-device check**: edit on one device, confirm propagation to
  another, including an offline→online replay.

## 10. Open questions / future
- Optional end-to-end encryption upgrade (passphrase-based) if privacy
  requirements tighten.
- Multi-currency handling beyond a single default currency (deferred).
- Data export/backup (CSV/JSON download) — recommended early add in Phase 2.
