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
      <div className="mx-auto max-w-md rounded-2xl border border-[#DCE6DF] bg-white p-6 text-center shadow-xs">
        <UserIcon className="mx-auto h-10 w-10 text-[#5E7A6D]" />
        <h1 className="mt-3 font-display text-lg font-bold text-[#0F3D2E]">Not Signed In</h1>
        <p className="mt-1 text-xs text-[#4E685C]">
          Sign in to view your fan profile, prediction points, and role permissions.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="mt-4 rounded-xl bg-[#149A5B] px-4 py-2 text-xs font-semibold text-white"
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
      <div className="rounded-2xl border border-[#DCE6DF] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F7EE] text-[#149A5B] ring-1 ring-[#149A5B]/30">
              {user.role === 'admin' ? (
                <ShieldCheck className="h-6 w-6 text-[#D99B16]" />
              ) : (
                <UserIcon className="h-6 w-6" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold text-[#0F3D2E]">{user.name}</h1>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === 'admin'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#E6F7EE] text-[#0F6E42]'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <p className="text-xs text-[#4E685C]">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onLogout();
              onNavigate('/');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE6DF] bg-[#F8FBF9] px-3 py-2 text-xs font-semibold text-[#355245] hover:bg-[#E6F7EE]"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#E3ECE6] bg-[#F8FBF9] p-3">
            <div className="text-[11px] font-medium text-[#4E685C]">Cycle Points</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-[#149A5B]">
              {totalPoints}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3ECE6] bg-[#F8FBF9] p-3">
            <div className="text-[11px] font-medium text-[#4E685C]">Exact Hits</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-[#0F3D2E]">{exactHits}</div>
          </div>
          <div className="rounded-xl border border-[#E3ECE6] bg-[#F8FBF9] p-3">
            <div className="text-[11px] font-medium text-[#4E685C]">Predictions</div>
            <div className="mt-1 font-mono-num text-xl font-bold text-[#B45309]">
              {predictions.length}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#DCE6DF] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-[#149A5B]" />
          <h2 className="font-display text-sm font-bold text-[#0F3D2E]">
            Current Cycle Predictions
          </h2>
        </div>

        {predictions.length === 0 ? (
          <p className="mt-3 text-xs text-[#4E685C]">
            No predictions placed in this cycle yet. Head to the Live Match Centre to predict an over!
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-[#E3ECE6] bg-[#F8FBF9] px-3.5 py-2.5 text-xs"
              >
                <span className="font-mono-num text-[#0F241B]">
                  Innings {p.innings} · Over {p.over} — <strong>{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#149A5B]">
                    <Award className="h-3.5 w-3.5 text-[#D99B16]" /> {p.actualRuns} runs (+{p.pointsAwarded} pts)
                  </span>
                ) : (
                  <span className="font-semibold text-[#B45309]">Pending</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
