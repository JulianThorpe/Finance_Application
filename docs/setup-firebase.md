# Firebase setup (one-time)

This app needs a free Firebase project to store your data and sync it across
devices. Everything below is on Firebase's **free "Spark" plan** — do not
upgrade to a paid plan.

## 1. Create the project

1. Go to https://console.firebase.google.com and sign in with your Google
   account.
2. Click **Add project**, name it (e.g. `finance-tracker`), you can disable
   Google Analytics, then **Create project**.

## 2. Turn on the pieces we use

3. **Build → Authentication → Get started → enable "Email/Password".**
4. **Build → Firestore Database → Create database → Production mode → pick a
   region** near you.

## 3. Connect the app to your project

5. **Project settings (gear icon) → General → "Your apps" → Web (`</>`) →
   register an app.** Copy the config values into the file `.env.local` in the
   project root (create it by copying `.env.example`):

   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```

6. Put the project id in `.firebaserc` (replace `REPLACE_WITH_PROJECT_ID`).
7. Confirm the plan is **Spark (free)** — do NOT upgrade to Blaze.

## 4. Deploy (from the project folder)

```bash
npx firebase login
npx firebase deploy --only firestore:rules
npm run build
npx firebase deploy --only hosting
```

The last command prints your live URL (e.g. `https://<project>.web.app`).
Open it on every device, sign in, and you're synced.

## 5. Hardening (do right after your first successful login)

- **Authentication → Sign-in method → enable Multi-factor authentication**
  (TOTP), then enroll a second factor on your account.
- Use a **strong, unique password** and store it in a password manager.
