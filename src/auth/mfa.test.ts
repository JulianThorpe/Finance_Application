import { vi, type Mock } from 'vitest';
import {
  signInWithEmailAndPassword, getMultiFactorResolver, multiFactor, TotpMultiFactorGenerator, sendEmailVerification,
  type Auth, type User,
} from 'firebase/auth';
import { signInWithTotp, startTotpEnrollment, isTotpEnrolled, sendVerificationEmail } from './mfa';

vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: vi.fn(),
  getMultiFactorResolver: vi.fn(),
  multiFactor: vi.fn(),
  sendEmailVerification: vi.fn(() => Promise.resolve()),
  TotpMultiFactorGenerator: {
    FACTOR_ID: 'totp',
    assertionForSignIn: vi.fn(() => 'sign-in-assertion'),
    assertionForEnrollment: vi.fn(() => 'enrol-assertion'),
    generateSecret: vi.fn(),
  },
}));

const auth = {} as Auth;
const mfaError = Object.assign(new Error('mfa'), { code: 'auth/multi-factor-auth-required' });
beforeEach(() => vi.clearAllMocks());

describe('signInWithTotp', () => {
  test('signs straight in when no second factor is needed', async () => {
    (signInWithEmailAndPassword as Mock).mockResolvedValue({});
    expect(await signInWithTotp(auth, 'me@x.com', 'pw')).toEqual({ mfaRequired: false });
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, 'me@x.com', 'pw');
  });

  test('asks for a code when two-factor is on, then completes sign-in with it', async () => {
    const resolveSignIn = vi.fn().mockResolvedValue({});
    (signInWithEmailAndPassword as Mock).mockRejectedValue(mfaError);
    (getMultiFactorResolver as Mock).mockReturnValue({ hints: [{ factorId: 'totp', uid: 'factor-1' }], resolveSignIn });
    const result = await signInWithTotp(auth, 'me@x.com', 'pw');
    expect(getMultiFactorResolver).toHaveBeenCalledWith(auth, mfaError);
    if (!result.mfaRequired) throw new Error('expected a second step');
    await result.verifyCode('123456');
    expect(TotpMultiFactorGenerator.assertionForSignIn).toHaveBeenCalledWith('factor-1', '123456');
    expect(resolveSignIn).toHaveBeenCalledWith('sign-in-assertion');
  });

  test('other sign-in errors are rethrown', async () => {
    const wrong = Object.assign(new Error('x'), { code: 'auth/invalid-credential' });
    (signInWithEmailAndPassword as Mock).mockRejectedValue(wrong);
    await expect(signInWithTotp(auth, 'me@x.com', 'pw')).rejects.toBe(wrong);
  });

  test('a second factor that is not TOTP is rethrown rather than half-handled', async () => {
    (signInWithEmailAndPassword as Mock).mockRejectedValue(mfaError);
    (getMultiFactorResolver as Mock).mockReturnValue({ hints: [{ factorId: 'phone', uid: 'p' }], resolveSignIn: vi.fn() });
    await expect(signInWithTotp(auth, 'me@x.com', 'pw')).rejects.toBe(mfaError);
  });
});

describe('TOTP enrolment', () => {
  const user = { email: 'me@x.com' } as User;

  test('creates a secret with a QR url, and enrols it with a confirmed code', async () => {
    const enroll = vi.fn().mockResolvedValue(undefined);
    const generateQrCodeUrl = vi.fn(() => 'otpauth://totp/Finance%20Tracker:me@x.com?secret=ABC');
    (multiFactor as Mock).mockReturnValue({ getSession: vi.fn().mockResolvedValue('session'), enroll });
    (TotpMultiFactorGenerator.generateSecret as Mock).mockResolvedValue({ secretKey: 'ABC', generateQrCodeUrl });
    const enrolment = await startTotpEnrollment(user);
    expect(TotpMultiFactorGenerator.generateSecret).toHaveBeenCalledWith('session');
    expect(generateQrCodeUrl).toHaveBeenCalledWith('me@x.com', 'Finance Tracker');
    expect(enrolment.secretKey).toBe('ABC');
    expect(enrolment.qrUrl).toBe('otpauth://totp/Finance%20Tracker:me@x.com?secret=ABC');
    await enrolment.confirm('654321');
    expect(TotpMultiFactorGenerator.assertionForEnrollment).toHaveBeenCalledWith(expect.objectContaining({ secretKey: 'ABC' }), '654321');
    expect(enroll).toHaveBeenCalledWith('enrol-assertion', 'Authenticator app');
  });

  test('isTotpEnrolled looks for a TOTP factor', () => {
    (multiFactor as Mock).mockReturnValue({ enrolledFactors: [{ factorId: 'totp' }] });
    expect(isTotpEnrolled(user)).toBe(true);
    (multiFactor as Mock).mockReturnValue({ enrolledFactors: [] });
    expect(isTotpEnrolled(user)).toBe(false);
  });

  test('sendVerificationEmail sends to the signed-in user', async () => {
    await sendVerificationEmail(user);
    expect(sendEmailVerification).toHaveBeenCalledWith(user);
  });
});
