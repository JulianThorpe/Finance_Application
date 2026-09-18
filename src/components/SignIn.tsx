import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';

export default function SignIn() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (mode === 'signin') await signIn(email, password);
      else await signUp(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto mt-16 flex w-72 flex-col gap-3">
      <h1 className="text-xl font-bold">Finance Tracker</h1>
      <label className="text-sm" htmlFor="email">Email</label>
      <input id="email" type="email" required value={email}
             onChange={(e) => setEmail(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="password">Password</label>
      <input id="password" type="password" required minLength={8} value={password}
             onChange={(e) => setPassword(e.target.value)} className="rounded border p-2" />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" className="rounded bg-blue-600 p-2 text-white">
        {mode === 'signin' ? 'Sign in' : 'Create account'}
      </button>
      <button type="button" className="text-sm text-blue-600"
              onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
        {mode === 'signin' ? 'Need an account? Create one' : 'Have an account? Sign in'}
      </button>
    </form>
  );
}
