import {
  signInWithEmailAndPassword, getMultiFactorResolver, multiFactor, sendEmailVerification, TotpMultiFactorGenerator,
  type Auth, type MultiFactorError, type User,
} from 'firebase/auth';

// With two-factor on, a correct password isn't enough: sign-in returns a second step
// that finishes once the authenticator app's code is checked.
export type SignInResult = { mfaRequired: false } | { mfaRequired: true; verifyCode: (code: string) => Promise<void> };

const ISSUER = 'Finance Tracker';

export async function signInWithTotp(auth: Auth, email: string, password: string): Promise<SignInResult> {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    return { mfaRequired: false };
  } catch (err) {
    if ((err as { code?: string }).code !== 'auth/multi-factor-auth-required') throw err;
    const resolver = getMultiFactorResolver(auth, err as MultiFactorError);
    // Only authenticator-app codes are supported; anything else stays an error.
    const hint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    if (!hint) throw err;
    return {
      mfaRequired: true,
      verifyCode: async (code) => {
        await resolver.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(hint.uid, code));
      },
    };
  }
}

export interface TotpEnrollment {
  secretKey: string;   // for typing into an app by hand
  qrUrl: string;       // otpauth:// link, shown as a QR code
  confirm: (code: string) => Promise<void>;
}

// Firebase only enrols a second factor for a recently signed-in user with a verified email.
export async function startTotpEnrollment(user: User): Promise<TotpEnrollment> {
  const session = await multiFactor(user).getSession();
  const secret = await TotpMultiFactorGenerator.generateSecret(session);
  return {
    secretKey: secret.secretKey,
    qrUrl: secret.generateQrCodeUrl(user.email ?? undefined, ISSUER),
    confirm: async (code) => {
      await multiFactor(user).enroll(TotpMultiFactorGenerator.assertionForEnrollment(secret, code), 'Authenticator app');
    },
  };
}

export function isTotpEnrolled(user: User): boolean {
  return multiFactor(user).enrolledFactors.some((f) => f.factorId === TotpMultiFactorGenerator.FACTOR_ID);
}

export async function sendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}
