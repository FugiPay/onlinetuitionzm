import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [checks, setChecks] = useState({ email: false, sms: false });

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('otzm_token')) return setReady(true);
    try {
      const { user, checks } = await api('/auth/me');
      setUser(user);
      if (checks) setChecks(checks);
    } catch {
      localStorage.removeItem('otzm_token');
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const signIn = ({ token, user, checks }) => {
    localStorage.setItem('otzm_token', token);
    setUser(user);
    if (checks) setChecks(checks);
    else api('/auth/me').then((r) => r.checks && setChecks(r.checks)).catch(() => {});
  };
  const signOut = () => {
    localStorage.removeItem('otzm_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, ready, checks, signIn, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
