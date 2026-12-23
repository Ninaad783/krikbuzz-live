import { CheckCircle2, Lock, Target, Trophy } from 'lucide-react';
import { memo, useState } from 'react';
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

export const PredictionsPanel = memo(function PredictionsPanel({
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
      <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#149A5B]" aria-hidden="true" />
            <h3 className="font-display text-sm font-bold text-[#0F3D2E]">
              Over Runs Prediction
            </h3>
          </div>
          <span className="text-[11px] text-[#4E685C]">
            Exact: <strong className="text-[#149A5B]">+10 pts</strong> · Adjacent:{' '}
            <strong className="text-[#B45309]">+3 pts</strong>
          </span>
        </div>

        {!targetOver ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#F2B738]/40 bg-[#FFFBEB] px-3 py-2.5 text-xs text-[#92400E]">
            <Lock className="h-4 w-4 text-[#D99B16]" aria-hidden="true" />
            <span>Innings complete — predictions reopen on the next match cycle.</span>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-[#355245]">
              <span>
                Predict runs in{' '}
                <strong className="text-[#0F3D2E]">
                  Innings {targetOver.innings} · Over {targetOver.over}
                </strong>
              </span>
              {existingForTarget ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F7EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F6E42] ring-1 ring-[#149A5B]/30">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Locked: {existingForTarget.bucket}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-[#B45309]">Locks on 1st ball</span>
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
                    className={`flex flex-col items-center rounded-xl border px-3 py-2.5 text-center transition focus-visible:outline-2 focus-visible:outline-[#149A5B] ${
                      isSelected
                        ? 'border-[#149A5B] bg-[#E6F7EE] text-[#0F3D2E]'
                        : existingForTarget
                          ? 'cursor-not-allowed border-[#E3ECE6] bg-[#F8FBF9] text-[#8FA79B]'
                          : 'border-[#DCE6DF] bg-[#F8FBF9] text-[#0F241B] hover:border-[#149A5B] hover:bg-[#E6F7EE]'
                    }`}
                  >
                    <span className="font-mono-num text-sm font-bold">{b.label}</span>
                    <span className="text-[11px] text-[#4E685C]">{b.hint}</span>
                  </button>
                );
              })}
            </div>

            {!user && (
              <p className="mt-2.5 text-xs text-[#4E685C]">
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="font-semibold text-[#149A5B] underline underline-offset-2 hover:text-[#0F3D2E]"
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
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        {/* User Prediction History */}
        {myPredictions.length > 0 && (
          <div className="mt-4 border-t border-[#E3ECE6] pt-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[#4E685C]">
              Your Predictions (Cycle #{state.cycle})
            </h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {myPredictions.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${
                    p.status === 'pending'
                      ? 'border-[#DCE6DF] bg-[#F8FBF9] text-[#355245]'
                      : p.pointsAwarded === 10
                        ? 'border-[#149A5B]/40 bg-[#E6F7EE] text-[#0F6E42]'
                        : p.pointsAwarded === 3
                          ? 'border-[#F2B738]/50 bg-[#FFFBEB] text-[#92400E]'
                          : 'border-[#E3ECE6] bg-[#F4F8F5] text-[#6B8276]'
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
      <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#D99B16]" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-[#0F3D2E]">Live Fan Leaderboard</h3>
        </div>
        {leaderboard.length === 0 ? (
          <p className="mt-3 text-xs text-[#4E685C]">
            No predictions scored yet. Predict the next over to claim #1!
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E3ECE6] text-[11px] uppercase text-[#4E685C]">
                <tr>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2">Fan</th>
                  <th className="py-2 text-right">Exact</th>
                  <th className="py-2 text-right">Close</th>
                  <th className="py-2 pl-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF3EF]">
                {leaderboard.map((entry) => (
                  <tr
                    key={entry.userId}
                    className={entry.userId === user?.id ? 'bg-[#E6F7EE]' : ''}
                  >
                    <td className="py-2 pr-2 font-mono-num font-bold text-[#B45309]">
                      {entry.rank}
                    </td>
                    <td className="py-2 font-semibold text-[#0F241B]">{entry.userName}</td>
                    <td className="py-2 text-right font-mono-num text-[#149A5B]">
                      {entry.exactHits}
                    </td>
                    <td className="py-2 text-right font-mono-num text-[#B45309]">
                      {entry.closeHits}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num font-bold text-[#0F3D2E]">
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
});
