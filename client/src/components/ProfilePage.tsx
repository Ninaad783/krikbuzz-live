import { Award, LogOut, ShieldCheck, Target, User as UserIcon } from 'lucide-react';
import { PredictionRecord, User } from '../types';

interface ProfilePageProps {
  user: User | null;
  predictions: PredictionRecord[];
  onLogout: () => void;
  onNavigate: (path: string) => void;
}

export function ProfilePage({ user, predictions, onLogout, onNavigate }: ProfilePageProps) {
  if (!user) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-6 text-center">
        <UserIcon className="mx-auto h-10 w-10 text-slate-500" />
        <h1 className="mt-3 font-display text-lg font-bold text-white">Not Signed In</h1>
        <p className="mt-1 text-xs text-slate-400">
          Sign in to view your fan profile, prediction points, and role permissions.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="mt-4 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Sign In
        </button>
      </div>
    );
  }

  const totalPoints = predictions.reduce((s, p) => s + p.pointsAwarded, 0);
  const exactHits = predictions.filter((p) => p.pointsAwarded === 10).length;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/30">
              {user.role === 'admin' ? (
                <ShieldCheck className="h-6 w-6 text-orange-400" />
              ) : (
                <UserIcon className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold text-white">{user.name}</h1>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === 'admin'
                      ? 'bg-orange-500/20 text-orange-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <p className="text-xs text-slate-400">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onLogout();
              onNavigate('/');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-400">Cycle Points</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-emerald-400">
              {totalPoints}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-400">Exact Hits</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-white">{exactHits}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-[11px] text-slate-400">Predictions</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-sky-400">
              {predictions.length}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-400" />
          <h2 className="font-display text-sm font-bold text-white">
            Current Cycle Predictions
          </h2>
        </div>

        {predictions.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No predictions placed in this cycle yet. Head to the Live Match Centre to predict an over!
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
              >
                <span className="font-mono-num text-slate-200">
                  Innings {p.innings} · Over {p.over} — <strong>{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span className="inline-flex items-center gap-1 font-mono-num font-bold text-emerald-400">
                    <Award className="h-3.5 w-3.5" /> {p.actualRuns} runs (+{p.pointsAwarded} pts)
                  </span>
                ) : (
                  <span className="text-amber-300">Pending</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
