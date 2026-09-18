import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import SignIn from './SignIn';

const signIn = vi.fn().mockResolvedValue(undefined);
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({ signIn, signUp: vi.fn(), user: null, loading: false, signOutUser: vi.fn() }),
}));

test('submits email and password to signIn', async () => {
  render(<SignIn />);
  await userEvent.type(screen.getByLabelText(/email/i), 'me@example.com');
  await userEvent.type(screen.getByLabelText(/password/i), 'secretpw123');
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
  expect(signIn).toHaveBeenCalledWith('me@example.com', 'secretpw123');
});
