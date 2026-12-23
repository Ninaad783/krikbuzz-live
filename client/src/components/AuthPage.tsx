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
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4E685C] hover:text-[#0F3D2E]"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Live Match Centre
      </button>

      <div className="rounded-2xl border border-[#DCE6DF] bg-white p-6 shadow-md">
        <h1 className="font-display text-xl font-bold text-[#0F3D2E]">
          {mode === 'login' ? 'Sign In to Krikbuzz Live' : 'Create Fan Account'}
        </h1>
        <p className="mt-1 text-xs text-[#4E685C]">
          Every Ball. Every Moment. Every Fan.
        </p>

        <div className="mt-4 flex gap-2 rounded-lg border border-[#DCE6DF] bg-[#F4F8F5] p-1 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className={`flex-1 rounded-md py-1.5 font-semibold transition ${
              mode === 'login' ? 'bg-white text-[#0F3D2E] shadow-2xs' : 'text-[#4E685C]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/signup')}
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
              placeholder="fan@krikbuzz.live"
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
