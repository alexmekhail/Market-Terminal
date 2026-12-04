'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AuthModal } from './AuthModal';
import { useDemo } from './DemoProvider';
import { createDemoSession } from '@/lib/demo-session';
import { useAuth } from './AuthProvider';

export function Header() {
  const { user, signOut, loading } = useAuth();
  const demo = useDemo();
  const [showAuth, setShowAuth] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 bg-bg-primary border-b border-border px-3 min-h-12 flex flex-wrap items-center justify-between gap-2 py-1 sm:px-4">
        <div className="hidden sm:block sm:flex-1" />
        <Link
          href="/"
          className="font-mono text-xs font-bold tracking-[0.2em] text-text-primary hover:text-accent transition-colors whitespace-nowrap"
        >
          MARKET TERMINAL
        </Link>

        <div className="sm:flex-1 flex items-center justify-end gap-2">
          {!loading && (
            <>
              {user ? (
                <div className="flex items-center gap-3">
                  <span className="text-text-muted text-xs font-mono hidden sm:block truncate max-w-[140px]">
                    {user.email}
                  </span>
                  <button
                    onClick={signOut}
                    className="text-text-muted hover:text-text-primary text-xs font-mono uppercase tracking-wider border border-border px-2 py-1 rounded hover:border-border transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <>
                  {!demo.session && (
                    <Link href="/#portfolio" onClick={demo.start} className="whitespace-nowrap rounded border border-accent bg-accent/10 px-2 py-1 font-mono text-xs text-accent hover:bg-accent hover:text-white">
                      Explore Demo
                    </Link>
                  )}
                  <button
                    onClick={() => setShowAuth(true)}
                    className="text-xs font-mono uppercase tracking-wider border border-accent text-accent px-2 py-1 rounded hover:bg-accent hover:text-white transition-colors"
                  >
                    Sign In
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </header>

      {demo.session && (
        <div className="border-b border-border bg-bg-tertiary px-4 py-2 font-mono text-xs text-text-secondary">
          <div className="mx-auto flex max-w-screen-xl flex-wrap items-center justify-between gap-2">
            <span role="status">Demo mode · Fictional holdings, actual market data when available.</span>
            <div className="flex flex-wrap gap-3 text-accent">
              <Link href="/#portfolio" className="hover:underline">Demo portfolio</Link>
              <button type="button" onClick={() => demo.update(createDemoSession)} className="hover:underline">Reset demo</button>
              <Link href="/" onClick={demo.exit} className="hover:underline">Exit demo</Link>
            </div>
          </div>
        </div>
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </>
  );
}
