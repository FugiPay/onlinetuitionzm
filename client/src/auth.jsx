import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('otzm_token')) return setReady(true);
    try {
      const { user } = await api('/auth/me');
      setUser(user);
    } catch {
      localStorage.removeItem('otzm_token');
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const signIn = ({ token, user }) => {
    localStorage.setItem('otzm_token', token);
    setUser(user);
  };
  const signOut = () => {
    localStorage.removeItem('otzm_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, ready, signIn, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
