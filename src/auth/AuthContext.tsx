import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { sha256 } from 'js-sha256';
import { db, now, uid } from '../data/db';
import type { User } from '../data/types';

const SESSION_KEY = 'cats-session';

export const hashPassword = (username: string, password: string) =>
  sha256(`cats-studio:${username.toLowerCase()}:${password}`);

interface AuthCtx {
  user: User | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isOwner: boolean;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);

/** Primer arranque: crea la cuenta del dueño. */
async function ensureOwner() {
  const users = await db.users.list();
  if (users.length === 0) {
    await db.users.upsert({
      id: uid(),
      username: 'admin',
      name: 'Dueño',
      role: 'owner',
      passwordHash: hashPassword('admin', 'admin123'),
      active: true,
      createdAt: now(),
    });
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      await ensureOwner();
      const id = localStorage.getItem(SESSION_KEY);
      if (id) {
        const u = await db.users.get(id);
        if (u?.active) setUser(u);
        else localStorage.removeItem(SESSION_KEY);
      }
      setReady(true);
    })();
  }, []);

  // Mantener sincronizado si el dueño edita al usuario actual
  useEffect(() => {
    if (!user) return;
    const id = user.id;
    const t = setInterval(async () => {
      const u = await db.users.get(id);
      if (!u || !u.active) {
        localStorage.removeItem(SESSION_KEY);
        setUser(null);
      } else if (u.name !== user.name || u.role !== user.role) setUser(u);
    }, 5000);
    return () => clearInterval(t);
  }, [user]);

  const login = async (username: string, password: string) => {
    const uname = username.trim().toLowerCase();
    const u = (await db.users.list()).find((x) => x.username.toLowerCase() === uname);
    if (!u || u.passwordHash !== hashPassword(uname, password)) {
      throw new Error('Usuario o contraseña incorrectos');
    }
    if (!u.active) throw new Error('Tu usuario está desactivado. Contacta al dueño.');
    localStorage.setItem(SESSION_KEY, u.id);
    setUser(u);
  };

  const logout = () => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, ready, login, logout, isOwner: user?.role === 'owner' }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
