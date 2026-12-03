import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';
import { friendlyAuthError } from '../lib/authErrors';

// Single-user app: sign in only. Accounts are created in the Firebase console.
export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  // Set once the password is accepted and two-factor needs the authenticator code.
  const [verifyCode, setVerifyCode] = useState<((code: string) => Promise<void>) | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmitPassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const result = await signIn(email, password);
      if (result.mfaRequired) setVerifyCode(() => result.verifyCode);
    } catch (err) {
      setError(friendlyAuthError(err));
    }
  }

  async function onSubmitCode(e: FormEvent) {
    e.preventDefault();
    if (!verifyCode) return;
    setError(null);
    try {
      await verifyCode(code.trim());
    } catch (err) {
      setError(friendlyAuthError(err));
    }
  }

  function back() {
    setVerifyCode(null); setCode(''); setError(null);
  }

  const errorLine = error && <p role="alert" className="text-sm text-red-600">{error}</p>;

  if (verifyCode) {
    return (
      <form onSubmit={onSubmitCode} className="mx-auto mt-16 flex w-72 flex-col gap-3">
        <h1 className="text-xl font-bold">Finance Tracker</h1>
        <p className="text-sm text-gray-600">Enter the code from your authenticator app.</p>
        <label className="text-sm" htmlFor="code">6-digit code</label>
        <input id="code" required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
               value={code} onChange={(e) => setCode(e.target.value)} className="rounded border p-2 tracking-widest" />
        {errorLine}
        <button type="submit" className="rounded bg-blue-600 p-2 text-white">Verify</button>
        <button type="button" onClick={back} className="text-sm text-blue-600">Back</button>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmitPassword} className="mx-auto mt-16 flex w-72 flex-col gap-3">
      <h1 className="text-xl font-bold">Finance Tracker</h1>
      <label className="text-sm" htmlFor="email">Email</label>
      <input id="email" type="email" required value={email}
             onChange={(e) => setEmail(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="password">Password</label>
      <input id="password" type="password" required value={password}
             onChange={(e) => setPassword(e.target.value)} className="rounded border p-2" />
      {errorLine}
      <button type="submit" className="rounded bg-blue-600 p-2 text-white">Sign in</button>
    </form>
  );
}
