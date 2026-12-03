// Plain messages for the Firebase auth errors this app can hit, instead of raw
// "Firebase: Error (auth/...)" text. Anything unrecognised gets a generic message.
const WRONG_LOGIN = "That email and password don't match.";

const MESSAGES: Record<string, string> = {
  // With email enumeration protection on, Firebase reports all of these as invalid-credential.
  'auth/invalid-credential': WRONG_LOGIN,
  'auth/invalid-login-credentials': WRONG_LOGIN,
  'auth/wrong-password': WRONG_LOGIN,
  'auth/user-not-found': WRONG_LOGIN,
  'auth/invalid-email': "That doesn't look like a valid email address.",
  'auth/missing-password': 'Enter your password.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': "Can't reach the server. Check your connection and try again.",
  'auth/invalid-verification-code': "That code isn't right. Check your authenticator app and try again.",
  'auth/missing-code': 'Enter the 6-digit code from your authenticator app.',
  'auth/code-expired': 'That code has expired. Enter the newest code from your authenticator app.',
  'auth/requires-recent-login': 'For security, sign out and sign back in, then try again.',
  'auth/unverified-email': 'Verify your email address before setting up two-factor sign-in.',
  'auth/second-factor-already-in-use': 'That authenticator is already set up on this account.',
  'auth/maximum-second-factor-count-exceeded': 'This account already has the most authenticators allowed.',
  'auth/operation-not-allowed': "That isn't turned on for this app yet. See docs/setup-firebase.md.",
};

export function friendlyAuthError(err: unknown): string {
  const code = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : '';
  return MESSAGES[code] ?? 'Something went wrong. Please try again.';
}
