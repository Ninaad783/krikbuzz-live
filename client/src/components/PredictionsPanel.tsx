import { CheckCircle2, Lock, Target, Trophy } from 'lucide-react';
import { useState } from 'react';
import { ApiError, api } from '../api';
import { LeaderboardEntry, MatchState, PredictionBucket, PredictionRecord, User } from '../types';

interface PredictionsPanelProps {
  matchId: string;
  state: MatchState;
  user: User | null;
  token: string | null;
  myPredictions: PredictionRecord[];
  leaderboard: LeaderboardEntry[];
  onPredicted: (pred: PredictionRecord) => void;
  onRequireAuth: () => void;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0 – 5', hint: 'Tight over' },
  { value: '6-10', label: '6 – 10', hint: 'Balanced' },
  { value: '11+', label: '11+', hint: 'Big over' },
];

export function PredictionsPanel({
  matchId,
  state,
  user,
  token,
  myPredictions,
  leaderboard,
  onPredicted,
  onRequireAuth,
}: PredictionsPanelProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetOver = state.nextPredictableOver;
  const existingForTarget = targetOver
    ? myPredictions.find(
        (p) => p.innings === targetOver.innings && p.over === targetOver.over
      )
    : undefined;

  async function handlePick(bucket: PredictionBucket) {
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    if (!targetOver || existingForTarget || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { prediction } = await api.createPrediction(
        matchId,
        { innings: targetOver.innings, over: targetOver.over, bucket },
        token
      );
      onPredicted(prediction);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to submit prediction');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-white">
              Over Runs Prediction
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Exact: <strong className="text-emerald-400">+10 pts</strong> · Adjacent:{' '}
            <strong className="text-sky-400">+3 pts</strong>
          </span>
        </div>

        {!targetOver ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-800/70 px-3 py-2.5 text-xs text-slate-300">
            <Lock className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>Innings complete — predictions reopen on the next match cycle.</span>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                Predict runs in{' '}
                <strong className="text-white">
                  Innings {targetOver.innings} · Over {targetOver.over}
                </strong>
              </span>
              {existingForTarget ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Locked: {existingForTarget.bucket}
                </span>
              ) : (
                <span className="text-[11px] text-amber-300">Locks on 1st ball</span>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {BUCKETS.map((b) => {
                const isSelected = existingForTarget?.bucket === b.value;
                return (
                  <button
                    key={b.value}
                    type="button"
                    disabled={Boolean(existingForTarget) || submitting}
                    onClick={() => void handlePick(b.value)}
                    className={`flex flex-col items-center rounded-xl border px-3 py-2.5 text-center transition focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : existingForTarget
                          ? 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-500'
                          : 'border-slate-700 bg-slate-800/80 text-slate-100 hover:border-emerald-500/60 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-mono-num text-sm font-bold">{b.label}</span>
                    <span className="text-[11px] text-slate-400">{b.hint}</span>
                  </button>
                );
              })}
            </div>

            {!user && (
              <p className="mt-2.5 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="font-semibold text-emerald-400 underline underline-offset-2 hover:text-emerald-300"
                >
                  Sign in
                </button>{' '}
                to lock in your over prediction and climb the leaderboard.
              </p>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        {/* User Prediction History */}
        {myPredictions.length > 0 && (
          <div className="mt-4 border-t border-slate-800 pt-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Your Predictions (Cycle #{state.cycle})
            </h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {myPredictions.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${
                    p.status === 'pending'
                      ? 'border-slate-700 bg-slate-800/60 text-slate-300'
                      : p.pointsAwarded === 10
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : p.pointsAwarded === 3
                          ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                          : 'border-slate-800 bg-slate-900 text-slate-500'
                  }`}
                >
                  <span className="font-mono-num">
                    Inn{p.innings} Ov{p.over}: <strong>{p.bucket}</strong>
                  </span>{' '}
                  {p.status === 'scored' ? (
                    <span className="font-mono-num">
                      → {p.actualRuns}r (+{p.pointsAwarded})
                    </span>
                  ) : (
                    <span>(live)</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Live Leaderboard */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-white">Live Fan Leaderboard</h3>
        </div>
        {leaderboard.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No predictions scored yet. Predict the next over to claim #1!
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2">Fan</th>
                  <th className="py-2 text-right">Exact</th>
                  <th className="py-2 text-right">Close</th>
                  <th className="py-2 pl-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {leaderboard.map((entry) => (
                  <tr
                    key={entry.userId}
                    className={entry.userId === user?.id ? 'bg-emerald-500/10' : ''}
                  >
                    <td className="py-2 pr-2 font-mono-num font-bold text-amber-300">
                      {entry.rank}
                    </td>
                    <td className="py-2 font-medium text-slate-200">{entry.userName}</td>
                    <td className="py-2 text-right font-mono-num text-emerald-400">
                      {entry.exactHits}
                    </td>
                    <td className="py-2 text-right font-mono-num text-sky-400">
                      {entry.closeHits}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num font-bold text-white">
                      {entry.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
