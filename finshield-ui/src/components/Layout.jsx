import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const out = async () => {
    await logout();
    nav('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center gap-4">
          <span className="font-bold">FinShield</span>
          <nav className="flex gap-3 text-sm flex-1">
            <Link to="/dashboard">Dashboard</Link>
            {['MAKER', 'ADMIN'].includes(user.role) && <Link to="/new-bill">New Bill</Link>}
            {user.role === 'ADMIN' && <Link to="/admin">Admin</Link>}
          </nav>
          <span className="text-sm text-gray-500">{user.name} ({user.role})</span>
          <button onClick={out} className="text-sm border rounded px-3 py-1">Logout</button>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-4">{children}</main>
    </div>
  );
}