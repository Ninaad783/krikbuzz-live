import { ArrowLeft } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { ApiError, api } from '../api';
import { User } from '../types';

interface AuthPageProps {
  mode: 'login' | 'signup';
  onSuccess: (token: string, user: User) => void;
  onNavigate: (path: string) => void;
}

export function AuthPage({ mode, onSuccess, onNavigate }: AuthPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      onNavigate('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(role: 'fan' | 'admin') {
    if (mode !== 'login') onNavigate('/login');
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
    <div className="mx-auto max-w-md py-6">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Live Match Centre
      </button>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-xl">
        <h1 className="font-display text-xl font-bold text-white">
          {mode === 'login' ? 'Sign In to Krikbuzz Live' : 'Create Fan Account'}
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Every Ball. Every Moment. Every Fan.
        </p>

        <div className="mt-4 flex gap-2 rounded-lg bg-slate-950 p-1 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className={`flex-1 rounded-md py-1.5 font-semibold transition ${
              mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/signup')}
            className={`flex-1 rounded-md py-1.5 font-semibold transition ${
              mode === 'signup' ? 'bg-slate-800 text-white' : 'text-slate-400'
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-slate-300">Display Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Virat Fan"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@krikbuzz.live"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-800 pt-3">
          <p className="text-[11px] text-slate-400">Quick fill demo credentials:</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => fillDemo('fan')}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-800/70 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              Demo Fan
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin')}
              className="flex-1 rounded-lg border border-orange-500/30 bg-orange-500/10 py-1.5 text-xs font-medium text-orange-300 hover:bg-orange-500/20"
            >
              Demo Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
