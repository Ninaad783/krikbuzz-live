import {
  Bell,
  BellOff,
  LogIn,
  LogOut,
  Radio,
  Shield,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { User } from '../types';

interface HeaderProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  wsStatus: 'connected' | 'connecting' | 'offline';
  isOnline: boolean;
  aiProvider: string;
  onFocusAi: () => void;
  notificationsEnabled: boolean;
  onToggleNotifications: () => void;
  user: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Header({
  currentPath,
  onNavigate,
  wsStatus,
  isOnline,
  aiProvider,
  onFocusAi,
  notificationsEnabled,
  onToggleNotifications,
  user,
  onOpenAuth,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b14]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg shadow-emerald-900/40">
              <Radio className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-white sm:text-lg">
                  Krikbuzz Live
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-400 ring-1 ring-rose-500/30">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                  Live
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                Every Ball. Every Moment. Every Fan.
              </p>
            </div>
          </button>

          {/* Primary Top Nav */}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 text-xs md:flex">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                currentPath === '/'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Match Centre
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/matches')}
              className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                currentPath === '/matches'
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Matches
            </button>
            {user && (
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                  currentPath === '/profile'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                Profile
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition ${
                  currentPath === '/admin'
                    ? 'bg-orange-500/20 text-orange-300'
                    : 'text-orange-300/80 hover:bg-slate-800 hover:text-orange-300'
                }`}
              >
                <Shield className="h-3 w-3" aria-hidden="true" />
                Admin
              </button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {/* AI Provider button — jumps to Ask Krikbuzz AI */}
          <button
            type="button"
            onClick={onFocusAi}
            title={`Ask Krikbuzz AI (${aiProvider})`}
            aria-label="Jump to Ask Krikbuzz AI"
            className={`hidden cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 transition focus-visible:outline-2 focus-visible:outline-violet-400 lg:inline-flex ${
              aiProvider !== 'deterministic'
                ? 'bg-violet-500/15 text-violet-300 ring-violet-500/30 hover:bg-violet-500/25'
                : 'bg-slate-800 text-slate-300 ring-slate-700 hover:bg-slate-700'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {aiProvider === 'gemini'
              ? 'Gemini AI Live'
              : aiProvider === 'groq'
                ? 'Groq AI Live'
                : aiProvider === 'openrouter'
                  ? 'OpenRouter AI'
                  : 'Ask Match AI'}
          </button>

          {/* Connection status badge */}
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
              !isOnline || wsStatus === 'offline'
                ? 'bg-amber-500/10 text-amber-300 ring-amber-500/30'
                : wsStatus === 'connected'
                  ? 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30'
                  : 'bg-sky-500/10 text-sky-300 ring-sky-500/30'
            }`}
          >
            {!isOnline || wsStatus === 'offline' ? (
              <>
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Offline Cache</span>
              </>
            ) : wsStatus === 'connected' ? (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Live Sync</span>
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                <span className="hidden sm:inline">Catching up…</span>
              </>
            )}
          </div>

          {/* Bonus Wicket Push Notifications */}
          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={notificationsEnabled ? 'Wicket alerts enabled' : 'Enable wicket push alerts'}
            title={notificationsEnabled ? 'Wicket alerts enabled' : 'Enable wicket push alerts'}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-emerald-400 ${
              notificationsEnabled
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {notificationsEnabled ? (
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">Wicket Alerts</span>
          </button>

          {/* Auth Controls */}
          {user ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className="hidden items-center gap-1.5 rounded-lg bg-slate-800/90 px-2.5 py-1.5 text-xs hover:bg-slate-800 sm:flex"
              >
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                )}
                <span className="max-w-[100px] truncate font-medium text-slate-200">
                  {user.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === 'admin'
                      ? 'bg-orange-500/20 text-orange-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {user.role}
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-emerald-400"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-300"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
