import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import SignIn from './components/SignIn';
import Dashboard from './components/Dashboard';
import SyncStatus from './components/SyncStatus';

function Shell() {
  const { user, loading, signOutUser } = useAuth();
  if (loading) return <p className="p-6">Loading…</p>;
  if (!user) return <SignIn />;
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-gray-50 p-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Finance Tracker</h1>
        <div className="flex items-center gap-4">
          <SyncStatus />
          <button onClick={signOutUser} className="text-sm text-blue-600">Sign out</button>
        </div>
      </header>
      <Dashboard />
    </main>
  );
}

export default function App() {
  return <AuthProvider><Shell /></AuthProvider>;
}
