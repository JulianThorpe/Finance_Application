import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import TwoFactorPanel from './TwoFactorPanel';
import { isTotpEnrolled, sendVerificationEmail, startTotpEnrollment } from '../auth/mfa';

let user: { email: string; emailVerified: boolean; reload: Mock };
vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user }) }));
vi.mock('../auth/mfa', () => ({
  isTotpEnrolled: vi.fn(() => false),
  sendVerificationEmail: vi.fn(() => Promise.resolve()),
  startTotpEnrollment: vi.fn(),
}));
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,QR')) } }));

const firebaseError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });
beforeEach(() => {
  vi.clearAllMocks();
  (isTotpEnrolled as Mock).mockReturnValue(false);
  user = { email: 'me@x.com', emailVerified: true, reload: vi.fn(() => Promise.resolve()) };
});

test('says when two-factor is already on', () => {
  (isTotpEnrolled as Mock).mockReturnValue(true);
  render(<TwoFactorPanel />);
  expect(screen.getByText(/two-factor sign-in is on/i)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /set up/i })).toBeNull();
});

test('an unverified email explains why and offers to send a verification link', async () => {
  user.emailVerified = false;
  render(<TwoFactorPanel />);
  expect(screen.getByText(/verify your email address before/i)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /set up/i })).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Verify email' }));
  expect(sendVerificationEmail).toHaveBeenCalledWith(user);
  expect(screen.getByText(/sent a link to me@x\.com/i)).toBeInTheDocument();
});

test('check again reloads the user and moves on once verified', async () => {
  user.emailVerified = false;
  user.reload.mockImplementation(() => { user.emailVerified = true; return Promise.resolve(); });
  render(<TwoFactorPanel />);
  await userEvent.click(screen.getByRole('button', { name: /check again/i }));
  expect(user.reload).toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /set up two-factor/i })).toBeInTheDocument();
});

test('setting up shows the QR code and secret, then enrols with the confirmed code', async () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  (startTotpEnrollment as Mock).mockResolvedValue({ secretKey: 'JBSWY3DP', qrUrl: 'otpauth://totp/x', confirm });
  render(<TwoFactorPanel />);
  await userEvent.click(screen.getByRole('button', { name: /set up two-factor/i }));
  expect(await screen.findByRole('img', { name: /qr code/i })).toHaveAttribute('src', 'data:image/png;base64,QR');
  expect(screen.getByText('JBSWY3DP')).toBeInTheDocument();
  await userEvent.type(screen.getByLabelText(/6-digit code/i), '123456');
  await userEvent.click(screen.getByRole('button', { name: /confirm/i }));
  expect(confirm).toHaveBeenCalledWith('123456');
  expect(screen.getByText(/two-factor sign-in is on/i)).toBeInTheDocument();
});

test('a wrong code keeps the QR code up and shows a plain message', async () => {
  const confirm = vi.fn().mockRejectedValue(firebaseError('auth/invalid-verification-code'));
  (startTotpEnrollment as Mock).mockResolvedValue({ secretKey: 'JBSWY3DP', qrUrl: 'otpauth://totp/x', confirm });
  render(<TwoFactorPanel />);
  await userEvent.click(screen.getByRole('button', { name: /set up two-factor/i }));
  await userEvent.type(await screen.findByLabelText(/6-digit code/i), '000000');
  await userEvent.click(screen.getByRole('button', { name: /confirm/i }));
  expect(screen.getByRole('alert')).toHaveTextContent("That code isn't right.");
  expect(screen.getByText('JBSWY3DP')).toBeInTheDocument();
});

test('needing a fresh sign-in shows a plain message', async () => {
  (startTotpEnrollment as Mock).mockRejectedValue(firebaseError('auth/requires-recent-login'));
  render(<TwoFactorPanel />);
  await userEvent.click(screen.getByRole('button', { name: /set up two-factor/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('sign out and sign back in');
});
