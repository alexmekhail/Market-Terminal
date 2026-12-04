'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { createDemoSession, DEMO_SESSION_KEY, restoreDemoSession, type DemoSession } from '@/lib/demo-session';

interface DemoContextValue {
  session: DemoSession | null;
  start: () => void;
  exit: () => void;
  update: (change: (session: DemoSession) => DemoSession) => void;
}

const DemoContext = createContext<DemoContextValue>({
  session: null,
  start: () => {},
  exit: () => {},
  update: () => {},
});

export function DemoProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [session, setSession] = useState<DemoSession | null>(null);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    try {
      setSession(restoreDemoSession(sessionStorage.getItem(DEMO_SESSION_KEY)));
    } catch {
      // In-memory demo remains available if storage is disabled.
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (user) setSession(null);
    if (!restored || loading) return;
    try {
      if (session && !user) sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
      else sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Navigation still works within the mounted app.
    }
  }, [session, user, restored, loading]);

  const available = restored && !loading && !user;
  return (
    <DemoContext.Provider value={{
      session: available ? session : null,
      start: () => { if (available) setSession((current) => current ?? createDemoSession()); },
      exit: () => setSession(null),
      update: (change) => {
        if (available) setSession((current) => current ? change(current) : null);
      },
    }}>
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo() {
  return useContext(DemoContext);
}
