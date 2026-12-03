import { createContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../firebase/config';
import { signInWithTotp, type SignInResult } from './mfa';

export interface AuthValue {
  user: User | null;
  loading: boolean;
  // Resolves with a second step when two-factor sign-in is on. No sign-up: single-user app.
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOutUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); setLoading(false); }), []);

  const value: AuthValue = {
    user,
    loading,
    signIn: (e, p) => signInWithTotp(auth, e, p),
    signOutUser: async () => { await signOut(auth); },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
