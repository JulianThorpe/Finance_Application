import { friendlyAuthError } from './authErrors';

const err = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

test.each([
  ['auth/invalid-credential', "That email and password don't match."],
  ['auth/wrong-password', "That email and password don't match."],
  ['auth/user-not-found', "That email and password don't match."],
  ['auth/invalid-email', "That doesn't look like a valid email address."],
  ['auth/too-many-requests', 'Too many attempts. Wait a few minutes and try again.'],
  ['auth/network-request-failed', "Can't reach the server. Check your connection and try again."],
  ['auth/invalid-verification-code', "That code isn't right. Check your authenticator app and try again."],
  ['auth/requires-recent-login', 'For security, sign out and sign back in, then try again.'],
  ['auth/unverified-email', 'Verify your email address before setting up two-factor sign-in.'],
])('%s gets a plain message', (code, message) => {
  expect(friendlyAuthError(err(code))).toBe(message);
});

test('unknown codes and non-Firebase errors get a generic message, never raw Firebase text', () => {
  expect(friendlyAuthError(err('auth/something-new'))).toBe('Something went wrong. Please try again.');
  expect(friendlyAuthError(new Error('Firebase: boom'))).toBe('Something went wrong. Please try again.');
  expect(friendlyAuthError('nope')).toBe('Something went wrong. Please try again.');
});

test('messages contain no em or en dashes', () => {
  for (const code of ['auth/invalid-credential', 'auth/too-many-requests', 'auth/operation-not-allowed', 'auth/x']) {
    expect(friendlyAuthError(err(code))).not.toMatch(/[–—]/);
  }
});
