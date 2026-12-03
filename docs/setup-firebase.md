# Firebase setup (one-time)

This app needs a free Firebase project to store your data and sync it across
devices. Everything below is on Firebase's **free "Spark" plan**. Do not
upgrade to a paid plan.

## 1. Create the project

1. Go to https://console.firebase.google.com and sign in with your Google
   account.
2. Click **Add project**, name it (e.g. `finance-tracker`), you can disable
   Google Analytics, then **Create project**.

## 2. Turn on the pieces we use

3. **Build → Authentication → Get started → enable "Email/Password".**
4. **Authentication → Users → Add user**, and create your own account. The
   app has no sign-up screen: it's single-user, so the one account is made here.
5. **Build → Firestore Database → Create database → Production mode → pick a
   region** near you.

## 3. Connect the app to your project

6. **Project settings (gear icon) → General → "Your apps" → Web (`</>`) →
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

7. Put the project id in `.firebaserc` (replace `REPLACE_WITH_PROJECT_ID`).
8. Confirm the plan is **Spark (free)**. Do NOT upgrade to Blaze.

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

Do these in order. Each step depends on the one before it.

### 5a. Upgrade to Identity Platform

**Authentication → Settings → upgrade to Firebase Authentication with Identity
Platform.** It stays on the Spark plan (one user is far inside the free
limits) and unlocks both of the next settings. Don't accept any prompt to move
to the paid Blaze plan.

### 5b. Turn off sign-up

**Authentication → Settings → User actions → untick "Enable create (sign-up)"**,
then Save. The app has no sign-up screen, but without this anyone with the
project's public config could still create an account through the API.

### 5c. Verify your email

Firebase only lets an account with a verified email add an authenticator.

1. Sign in to the app and click **Two-factor** in the header.
2. Click **Verify email**, open the link Firebase sends you, then click
   **Check again** in the app.

### 5d. Turn on authenticator-app (TOTP) sign-in

The console has no switch for TOTP, so a small script turns it on with the
Firebase Admin SDK. It needs a service account key, used once:

1. **Project settings → Service accounts → Generate new private key.** Save the
   file **outside this project folder** (e.g. your Downloads folder) so it can
   never be committed.
2. From the project folder, run (Git Bash):

   ```bash
   GOOGLE_APPLICATION_CREDENTIALS="/c/Users/<you>/Downloads/<key-file>.json" npm run enable-totp
   ```

   or in PowerShell:

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\Users\<you>\Downloads\<key-file>.json"
   npm run enable-totp
   ```

   It prints `TOTP two-factor sign-in for <project>: ENABLED` when it worked.
   It uses the project id from `.firebaserc`; add a different one at the end
   (`npm run enable-totp -- <project-id>`) to override it.
3. **Delete the key file**, then revoke it: **Google Cloud console → IAM &
   Admin → Service accounts → the `firebase-adminsdk` account → Keys**, and
   delete that key so it can't be used again.

### 5e. Enrol your authenticator

1. In the app, click **Two-factor**, then **Set up two-factor**.
2. Scan the QR code with your authenticator app (Google Authenticator,
   1Password, Authy), or type in the key shown under it.
3. Enter the 6-digit code from the app and click **Confirm**.

From then on, signing in asks for a code from the app after your password. If
setup says to sign in again, sign out and back in, then repeat these steps:
Firebase requires a recent sign-in to add an authenticator.

### Also

- Use a **strong, unique password** and store it in a password manager.
