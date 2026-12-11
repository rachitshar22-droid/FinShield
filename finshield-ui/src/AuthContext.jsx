import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/auth/me')
      .then((r) => setUser(r.ok ? r.data : null))
      .finally(() => setLoading(false));

    const expire = () => setUser(null);
    window.addEventListener('session-expired', expire);
    return () => window.removeEventListener('session-expired', expire);
  }, []);

  const login = async (email, password) => {
    const r = await api('/auth/login', { email, password });
    if (!r.ok) return r.data.error || 'Login failed';
    const me = await api('/auth/me');
    if (!me.ok) return 'User load nahi hua';
    setUser(me.data);
    return null;
  };

  const logout = async () => {
    await api('/auth/logout');
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, loading, login, logout }}>
      {children}
    </Ctx.Provider>
  );
}