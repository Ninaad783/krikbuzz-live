import { X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { ApiError, api } from '../api';
import { User } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: User) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.signup(email, password, name);
      onSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(role: 'fan' | 'admin') {
    setMode('login');
    if (role === 'admin') {
      setEmail('admin@krikbuzz.live');
      setPassword('Admin@1234');
    } else {
      setEmail('fan@krikbuzz.live');
      setPassword('Fan@1234');
    }
    setError(null);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F241B]/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DCE6DF] bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="font-display text-lg font-bold text-[#0F3D2E]">
            {mode === 'login' ? 'Sign in to Krikbuzz Live' : 'Create Fan Account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1 text-[#4E685C] hover:bg-[#E6F7EE] hover:text-[#0F3D2E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex gap-2 rounded-lg border border-[#DCE6DF] bg-[#F4F8F5] p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-md py-1.5 font-semibold transition ${
              mode === 'login' ? 'bg-white text-[#0F3D2E] shadow-2xs' : 'text-[#4E685C]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`flex-1 rounded-md py-1.5 font-semibold transition ${
              mode === 'signup' ? 'bg-white text-[#0F3D2E] shadow-2xs' : 'text-[#4E685C]'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-[#355245]">Display Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Virat Fan"
                className="mt-1 w-full rounded-lg border border-[#C7D8CD] bg-[#F8FBF9] px-3 py-2 text-sm text-[#0F241B] focus:border-[#149A5B] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#355245]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-[#C7D8CD] bg-[#F8FBF9] px-3 py-2 text-sm text-[#0F241B] focus:border-[#149A5B] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#355245]">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-[#C7D8CD] bg-[#F8FBF9] px-3 py-2 text-sm text-[#0F241B] focus:border-[#149A5B] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#149A5B] py-2.5 text-sm font-semibold text-white transition hover:bg-[#0F7E4A] disabled:opacity-50"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        {/* Quick Demo Logins */}
        <div className="mt-4 border-t border-[#E3ECE6] pt-3">
          <p className="text-[11px] font-medium text-[#4E685C]">Quick fill demo credentials:</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => fillDemo('fan')}
              className="flex-1 rounded-lg border border-[#CBE2D4] bg-[#E6F7EE] py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#D5F2E3]"
            >
              Demo Fan
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin')}
              className="flex-1 rounded-lg border border-[#F2B738]/60 bg-[#FEF7E0] py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FDECB8]"
            >
              Demo Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
