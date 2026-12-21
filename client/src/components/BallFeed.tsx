import { Sparkles } from 'lucide-react';
import { BallRecord } from '../types';

interface BallFeedProps {
  balls: BallRecord[];
}

function outcomeBadge(ball: BallRecord): { text: string; cls: string } {
  if (ball.isWicket) return { text: 'W', cls: 'bg-rose-500 text-white' };
  if (ball.extraType === 'wide') return { text: 'WD', cls: 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/40' };
  if (ball.extraType === 'noball') return { text: 'NB', cls: 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/40' };
  if (ball.extraType === 'bye') return { text: 'B', cls: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40' };
  if (ball.extraType === 'legbye') return { text: 'LB', cls: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40' };
  if (ball.batterRuns === 6) return { text: '6', cls: 'bg-emerald-500 text-slate-950 font-bold' };
  if (ball.batterRuns === 4) return { text: '4', cls: 'bg-sky-500 text-slate-950 font-bold' };
  if (ball.runs === 0) return { text: '0', cls: 'bg-slate-800 text-slate-400' };
  return { text: String(ball.runs), cls: 'bg-slate-700 text-slate-100' };
}

export function BallFeed({ balls }: BallFeedProps) {
  if (balls.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
        Waiting for the first ball of the match…
      </div>
    );
  }

  return (
    <div className="space-y-2.5" aria-label="Ball-by-ball commentary feed" aria-live="polite">
      {balls.map((ball, index) => {
        const badge = outcomeBadge(ball);
        const overBallLabel = `${ball.over - 1}.${ball.ballInOver}`;
        const timeStr = new Date(ball.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        return (
          <article
            key={ball.id}
            className={`rounded-xl border p-3.5 transition ${
              index === 0
                ? 'border-emerald-500/35 bg-slate-900/95 shadow-md shadow-emerald-950/20'
                : 'border-slate-800/90 bg-slate-900/60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center gap-1 pt-0.5">
                <span className="font-mono-num text-xs font-semibold text-slate-400">
                  {overBallLabel}
                </span>
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg font-mono-num text-xs font-bold ${badge.cls}`}
                >
                  {badge.text}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-200">
                      {ball.bowler} to {ball.batter}
                    </span>
                    {ball.isWicket && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                        OUT · {ball.wicketType}
                      </span>
                    )}
                    {ball.extraType !== 'none' && (
                      <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-orange-300">
                        +{ball.extraRuns} {ball.extraType}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-500">
                    Inn {ball.innings} · #{ball.seq} · {timeStr}
                  </span>
                </div>
                {ball.commentary ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                    {ball.commentary}
                  </p>
                ) : (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs italic text-slate-400">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-emerald-400" aria-hidden="true" />
                    {ball.shot} — generating AI commentary…
                  </p>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
