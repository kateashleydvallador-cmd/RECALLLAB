import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LogOut, X } from 'lucide-react';
import type { UserAccount } from '../types';
import { apiRequest, setAuthToken } from '../utils/api';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  stepSubtitle?: string;
  user: UserAccount | null;
  onClose: () => void;
  onAuthenticated: (user: UserAccount | null) => void;
  onContinueAsGuest?: () => void;
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  stepSubtitle,
  user,
  onClose,
  onAuthenticated,
  onContinueAsGuest,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [section, setSection] = useState('11 - Cross-Track 2');
  const role = 'student';
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, section, role };
      const data = await apiRequest<{ user: UserAccount; token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(data.token);
      onAuthenticated(data.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed clearing local token
    } finally {
      setAuthToken(null);
      onAuthenticated(null);
      setSubmitting(false);
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="w-full max-w-md rounded-xl border p-6 shadow-xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-start justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-semibold">
              {user ? 'Account Session' : mode === 'login' ? 'Sign In to RecallLab' : 'Create Student Account'}
            </h2>
            {!user && stepSubtitle && (
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {stepSubtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 cursor-pointer transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-5">
            <div className="space-y-2 rounded-lg border p-4" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}>
              <p className="text-sm font-semibold">{user.name}</p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {user.email} · {user.section}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Your flashcards, uploaded notes, reviewers, and study logs are synced to this account.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold cursor-pointer transition-colors"
              style={{
                borderColor: 'var(--border-hairline)',
                color: 'var(--semantic-danger)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <LogOut className="h-4 w-4" />
              {submitting ? 'Signing Out...' : 'Sign Out'}
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <div
              className="mb-5 grid grid-cols-2 gap-1 rounded-lg p-1"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'login' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'login' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'register' ? 'var(--bg-surface)' : 'transparent',
                  color: mode === 'register' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@university.edu"
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border px-3 py-2 pr-10 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 p-1 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Section / Class
                  </label>
                  <input
                    type="text"
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              )}

              {error && (
                <p className="rounded-lg px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--semantic-danger-soft)', color: 'var(--semantic-danger)' }}>
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In & Start Studying'
                  : 'Create Account & Start Studying'}
              </button>

              {onContinueAsGuest && (
                <button
                  type="button"
                  onClick={() => {
                    onContinueAsGuest();
                    onClose();
                  }}
                  className="w-full pt-1 text-center text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Continue studying as guest without saving
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
