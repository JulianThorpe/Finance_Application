# Finance Tracker

A private, cross-device personal finance tracker (PWA). Update on any device —
your computers and phones — and see it everywhere, synced in real time and
usable offline. No subscription fee.

Phase 1 covers accounts, balances, and total net worth. Later phases add
transactions/spending, budgets, and bills (see `docs/superpowers/plans/`).

## Tech

React + Vite + TypeScript PWA, Firebase (Auth + Firestore + Hosting), Tailwind.
Firestore provides the real-time cross-device sync and offline support.

## Getting started

1. **Set up Firebase** (free, one-time): follow `docs/setup-firebase.md` to
   create the project and fill in `.env.local` (copy from `.env.example`).
2. Install and run:
   ```bash
   npm install
   npm run dev
   ```

## Tests

```bash
npm test             # unit + component tests (jsdom)
npm run test:rules   # Firestore security-rules tests (needs Java for the emulator)
npm run test:data    # data-layer integration tests (needs Java for the emulator)
```

The emulator-based tests require a JDK on your PATH (Firebase emulator dependency).

## Build & deploy

```bash
npm run build
npx firebase deploy --only firestore:rules
npx firebase deploy --only hosting
```

See `docs/setup-firebase.md` for the full deploy and account-hardening (2FA) steps.
