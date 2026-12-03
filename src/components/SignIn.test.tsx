import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SignIn from './SignIn';

const signIn = vi.fn();
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ signIn, user: null, loading: false, signOutUser: vi.fn() }),
}));
beforeEach(() => { signIn.mockReset(); signIn.mockResolvedValue({ mfaRequired: false }); });

const firebaseError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

async function enterPassword() {
  await userEvent.type(screen.getByLabelText(/email/i), 'me@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'secretpw123');
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
}

test('submits email and password to signIn', async () => {
  render(<SignIn />);
  await enterPassword();
  expect(signIn).toHaveBeenCalledWith('me@example.com', 'secretpw123');
});

test('offers no way to create an account', () => {
  render(<SignIn />);
  expect(screen.queryByRole('button', { name: /create/i })).toBeNull();
  expect(screen.queryByText(/need an account/i)).toBeNull();
});

test('a wrong password shows a plain message, not Firebase text', async () => {
  signIn.mockRejectedValue(firebaseError('auth/invalid-credential'));
  render(<SignIn />);
  await enterPassword();
  expect(screen.getByRole('alert')).toHaveTextContent("That email and password don't match.");
  expect(screen.queryByText(/firebase/i)).toBeNull();
});

test('asks for the 6-digit code when two-factor is on, and verifies it', async () => {
  const verifyCode = vi.fn().mockResolvedValue(undefined);
  signIn.mockResolvedValue({ mfaRequired: true, verifyCode });
  render(<SignIn />);
  await enterPassword();
  const code = screen.getByLabelText(/6-digit code/i);
  expect(code).toHaveAttribute('autocomplete', 'one-time-code');
  expect(screen.queryByLabelText(/password/i)).toBeNull();
  await userEvent.type(code, '123456');
  await userEvent.click(screen.getByRole('button', { name: /verify/i }));
  expect(verifyCode).toHaveBeenCalledWith('123456');
});

test('a wrong code shows a plain message and stays on the code step', async () => {
  const verifyCode = vi.fn().mockRejectedValue(firebaseError('auth/invalid-verification-code'));
  signIn.mockResolvedValue({ mfaRequired: true, verifyCode });
  render(<SignIn />);
  await enterPassword();
  await userEvent.type(screen.getByLabelText(/6-digit code/i), '000000');
  await userEvent.click(screen.getByRole('button', { name: /verify/i }));
  expect(screen.getByRole('alert')).toHaveTextContent("That code isn't right.");
  expect(screen.getByLabelText(/6-digit code/i)).toBeInTheDocument();
});

test('back returns to the password step', async () => {
  signIn.mockResolvedValue({ mfaRequired: true, verifyCode: vi.fn() });
  render(<SignIn />);
  await enterPassword();
  await userEvent.click(screen.getByRole('button', { name: /back/i }));
  expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
});
