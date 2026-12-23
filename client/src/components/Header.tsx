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
    <header className="sticky top-0 z-40 border-b border-[#DCE6DF] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#149A5B]"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#0F3D2E] to-[#149A5B] shadow-sm">
              <Radio className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-[#0F3D2E] sm:text-lg">
                  Krikbuzz Live
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-600 ring-1 ring-rose-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                  Live
                </span>
              </div>
              <p className="hidden text-[11px] text-[#4E685C] sm:block">
                Every Ball. Every Moment. Every Fan.
              </p>
            </div>
          </button>

          {/* Primary Top Nav */}
          <nav aria-label="Main navigation" className="hidden items-center gap-1 text-xs md:flex">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                currentPath === '/'
                  ? 'bg-[#E6F7EE] text-[#0F3D2E]'
                  : 'text-[#4E685C] hover:bg-[#F1F7F4] hover:text-[#0F3D2E]'
              }`}
            >
              Match Centre
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/matches')}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                currentPath === '/matches'
                  ? 'bg-[#E6F7EE] text-[#0F3D2E]'
                  : 'text-[#4E685C] hover:bg-[#F1F7F4] hover:text-[#0F3D2E]'
              }`}
            >
              Matches
            </button>
            {user && (
              <button
                type="button"
                onClick={() => onNavigate('/profile')}
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  currentPath === '/profile'
                    ? 'bg-[#E6F7EE] text-[#0F3D2E]'
                    : 'text-[#4E685C] hover:bg-[#F1F7F4] hover:text-[#0F3D2E]'
                }`}
              >
                Profile
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  currentPath === '/admin'
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'text-[#B45309] hover:bg-[#FEF3C7]/60'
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
            className={`hidden cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-[#149A5B] lg:inline-flex ${
              aiProvider !== 'deterministic'
                ? 'bg-[#FEF7E0] text-[#8A5A00] ring-[#F2B738]/60 hover:bg-[#FDECB8]'
                : 'bg-[#E6F7EE] text-[#0F3D2E] ring-[#149A5B]/30 hover:bg-[#D5F2E3]'
            }`}
          >
            <Sparkles className="h-3 w-3 text-[#D99B16]" aria-hidden="true" />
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
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
              !isOnline || wsStatus === 'offline'
                ? 'bg-amber-50 text-amber-800 ring-amber-200'
                : wsStatus === 'connected'
                  ? 'bg-[#E6F7EE] text-[#0F6E42] ring-[#149A5B]/30'
                  : 'bg-sky-50 text-sky-800 ring-sky-200'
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
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-[#149A5B] ${
              notificationsEnabled
                ? 'bg-[#E6F7EE] text-[#0F6E42] ring-1 ring-[#149A5B]/40'
                : 'border border-[#DCE6DF] bg-[#F8FBF9] text-[#355245] hover:bg-[#E6F7EE]/60'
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
                className="hidden items-center gap-1.5 rounded-lg border border-[#DCE6DF] bg-[#F8FBF9] px-2.5 py-1.5 text-xs hover:bg-[#E6F7EE]/70 sm:flex"
              >
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-[#D99B16]" aria-hidden="true" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-[#149A5B]" aria-hidden="true" />
                )}
                <span className="max-w-[100px] truncate font-semibold text-[#0F241B]">
                  {user.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === 'admin'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#E6F7EE] text-[#0F6E42]'
                  }`}
                >
                  {user.role}
                </span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#355245] transition hover:bg-[#F1F7F4] focus-visible:outline-2 focus-visible:outline-[#149A5B]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#149A5B] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0F7E4A] focus-visible:outline-2 focus-visible:outline-[#0F3D2E]"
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
