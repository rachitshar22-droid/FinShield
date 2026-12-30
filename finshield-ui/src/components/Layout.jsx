import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const navClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-lg text-sm transition-colors ${
    isActive
      ? 'bg-[#f1effc] text-[#2d1a9e] font-semibold'
      : 'text-gray-600 hover:text-gray-950 hover:bg-gray-100 font-medium'
  }`;

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  const out = async () => {
    await logout();
    nav('/login');
  };

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-gray-950">
      <header className="sticky top-0 z-20 bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="flex items-center gap-2.5 shrink-0">
              <div className="w-8 h-8 bg-[#2d1a9e] rounded-lg flex items-center justify-center">
                <span className="text-white font-black text-base leading-none">F</span>
              </div>
              <span className="font-black text-[17px] tracking-tight text-[#1a0f5e]">
                FinShield
              </span>
            </Link>

            <nav className="flex items-center gap-1">
              <NavLink to="/dashboard" className={navClass}>
                Dashboard
              </NavLink>
              {['MAKER', 'CHECKER'].includes(user.role) && (
                <NavLink to="/new-bill" className={navClass}>
                  New Bill
                </NavLink>
              )}
              {user.role === 'ADMIN' && (
                <NavLink to="/admin" className={navClass}>
                  Admin
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2">
              {user.name && (
                <span className="text-sm font-medium text-gray-700">{user.name}</span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-gray-100 border border-gray-200 text-[11px] font-bold tracking-wider text-gray-700">
                {user.role}
              </span>
            </div>
            <button
              onClick={out}
              className="text-sm font-medium text-gray-700 border border-gray-300 bg-white hover:bg-gray-50 rounded-lg px-3 py-1.5 transition-colors cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-7">{children}</main>
    </div>
  );
}