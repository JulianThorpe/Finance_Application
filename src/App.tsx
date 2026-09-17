import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import SignIn from './components/SignIn';

function Shell() {
  const { user, loading, signOutUser } = useAuth();
  if (loading) return <p className="p-6">Loading…</p>;
  if (!user) return <SignIn />;
  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Finance Tracker</h1>
        <button onClick={signOutUser} className="text-sm text-blue-600">Sign out</button>
      </header>
    </main>
  );
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>;
}
