import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpenCheck, CloudOff, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuthSync } from '../context/AuthSyncContext.tsx';
import { useLocalDb } from '../hooks/useLocalDb.ts';

export function AuthScreen() {
  const { login, register, continueOfflineLocal } = useAuthSync();
  const db = useLocalDb();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data: { has_users?: boolean }) => {
        setMode(data.has_users ? 'login' : 'register');
      })
      .catch(() => {
        setMode('register');
      });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name.trim() || 'Account Owner', email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-stretch justify-center p-0 lg:p-8">
      <div className="grid w-full max-w-5xl grid-cols-1 overflow-hidden bg-surface lg:grid-cols-2 lg:rounded-2xl lg:border lg:border-line">
        {/* Left editorial panel */}
        <div className="hidden lg:flex flex-col justify-between bg-[#0F624D] p-10 text-white">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15">
                <BookOpenCheck className="h-5 w-5 text-white" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight">FolioBooks</span>
            </div>

            <h1 className="mt-10 font-display text-3xl font-semibold leading-tight tracking-tight text-balance">
              Multi-entity bookkeeping built to work without a signal.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-white/80 max-w-md">
              Keep several businesses and your personal ledger inside one workspace.
              Every entry saves directly to this device first, then syncs deltas cleanly
              through a device-scoped outbox queue.
            </p>
          </div>

          <div className="space-y-4 border-t border-white/15 pt-6 text-sm">
            <div className="flex items-start gap-3">
              <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-white/80" />
              <div>
                <div className="font-medium text-white">Per-device bearer auth</div>
                <div className="text-xs text-white/70">
                  Each device receives a unique identifier and revocable session token held in memory.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-white/80" />
              <div>
                <div className="font-medium text-white">Month locks & conflict review</div>
                <div className="text-xs text-white/70">
                  Closed periods reject backdated edits server-side and surface items needing review.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-white/80" />
              <div>
                <div className="font-medium text-white">Automatic full restore</div>
                <div className="text-xs text-white/70">
                  Signing in on a fresh device runs <span className="font-mono">/sync</span> with <span className="font-mono">cursor: null</span>.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right auth form panel */}
        <div className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12">
          <div className="mb-8 lg:hidden flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white">
              <BookOpenCheck className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-ink">FolioBooks</span>
          </div>

          <div className="mb-6">
            <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
              {mode === 'register' ? 'Create your workspace' : 'Sign in to FolioBooks'}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {mode === 'register'
                ? 'Set up your owner account to initialize and restore your books on this device.'
                : 'Authenticate this device to push queued entries and pull latest changes.'}
            </p>
          </div>

          {/* Segmented mode switcher */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-surface-subtle p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
                mode === 'login' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[38px] rounded-md text-xs font-semibold transition-colors ${
                mode === 'register' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="auth-name">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="min-h-[44px] w-full rounded-lg border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-outflow/30 bg-outflow-soft px-3.5 py-2.5 text-xs font-medium text-outflow">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {submitting
                ? mode === 'register'
                  ? 'Creating & restoring...'
                  : 'Signing in...'
                : mode === 'register'
                  ? 'Create Account & Restore Books'
                  : 'Sign In & Sync Device'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-xs text-ink-muted">or</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <button
            type="button"
            onClick={() => void continueOfflineLocal()}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-subtle"
          >
            <CloudOff className="h-4 w-4 text-ink-muted" />
            Continue offline on this device
          </button>

          <div className="mt-6 flex items-center justify-between text-xs text-ink-muted">
            <span>
              Device ID: <span className="font-mono text-ink-secondary">{db.deviceId || 'initializing...'}</span>
            </span>
            <span>Local-first storage</span>
          </div>
        </div>
      </div>
    </div>
  );
}
