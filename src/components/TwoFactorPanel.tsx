import { useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '../auth/useAuth';
import { isTotpEnrolled, sendVerificationEmail, startTotpEnrollment, type TotpEnrollment } from '../auth/mfa';
import { friendlyAuthError } from '../lib/authErrors';

// Turns on authenticator-app (TOTP) sign-in. Firebase requires a verified email first.
export default function TwoFactorPanel() {
  const { user } = useAuth();
  const [, setChecked] = useState(0); // bumped after user.reload(), which updates the user in place
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<(TotpEnrollment & { qrImage: string }) | null>(null);
  const [code, setCode] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  async function run(action: () => Promise<void>) {
    setError(null);
    try { await action(); } catch (err) { setError(friendlyAuthError(err)); }
  }

  const verifyEmail = () => run(async () => {
    await sendVerificationEmail(user);
    setSentTo(user.email);
  });

  const checkAgain = () => run(async () => {
    await user.reload();
    setChecked((n) => n + 1);
  });

  const setUp = () => run(async () => {
    const e = await startTotpEnrollment(user);
    setEnrollment({ ...e, qrImage: await QRCode.toDataURL(e.qrUrl) });
  });

  function confirm(ev: FormEvent) {
    ev.preventDefault();
    if (!enrollment) return;
    void run(async () => {
      await enrollment.confirm(code.trim());
      setDone(true);
    });
  }

  const errorLine = error && <p role="alert" className="text-sm text-red-600">{error}</p>;
  let body;
  if (done || isTotpEnrolled(user)) {
    body = <p className="text-sm text-green-700">Two-factor sign-in is on. You'll be asked for a code from your authenticator app when you sign in.</p>;
  } else if (!user.emailVerified) {
    body = (
      <>
        <p className="text-sm text-gray-600">
          Verify your email address before turning on two-factor sign-in. Firebase won't add an authenticator
          to an account whose email hasn't been confirmed.
        </p>
        {sentTo && <p className="text-sm text-gray-600">We sent a link to {sentTo}. Open it, then press Check again.</p>}
        <div className="flex gap-2">
          <button type="button" onClick={verifyEmail} className="rounded border px-3 py-1 text-sm text-blue-600">Verify email</button>
          <button type="button" onClick={checkAgain} className="rounded border px-3 py-1 text-sm">Check again</button>
        </div>
      </>
    );
  } else if (!enrollment) {
    body = (
      <>
        <p className="text-sm text-gray-600">Use an authenticator app (Google Authenticator, 1Password, Authy) for a 6-digit code at each sign-in.</p>
        <button type="button" onClick={setUp} className="self-start rounded bg-blue-600 px-3 py-1 text-sm text-white">Set up two-factor</button>
      </>
    );
  } else {
    body = (
      <form onSubmit={confirm} className="flex flex-col gap-2">
        <p className="text-sm text-gray-600">Scan this with your authenticator app, or type the key in by hand.</p>
        <img src={enrollment.qrImage} alt="QR code for your authenticator app" className="h-48 w-48" />
        <code className="break-all rounded bg-gray-100 p-2 text-sm">{enrollment.secretKey}</code>
        <label className="text-sm" htmlFor="enrol-code">6-digit code from the app</label>
        <input id="enrol-code" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6}
               value={code} onChange={(e) => setCode(e.target.value)} className="w-32 rounded border p-2 tracking-widest" />
        <button type="submit" className="self-start rounded bg-blue-600 px-3 py-1 text-sm text-white">Confirm</button>
      </form>
    );
  }

  return (
    <section className="mb-6 flex flex-col gap-2 rounded-lg bg-white p-4 shadow">
      <h2 className="font-semibold">Two-factor sign-in</h2>
      {body}
      {errorLine}
    </section>
  );
}
