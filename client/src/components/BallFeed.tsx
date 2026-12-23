import { Sparkles } from 'lucide-react';
import { memo } from 'react';
import { BallRecord } from '../types';

interface BallFeedProps {
  balls: BallRecord[];
}

function outcomeBadge(ball: BallRecord): { text: string; cls: string } {
  if (ball.isWicket) return { text: 'W', cls: 'bg-rose-600 text-white shadow-xs' };
  if (ball.extraType === 'wide') return { text: 'WD', cls: 'bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#F2B738]/60' };
  if (ball.extraType === 'noball') return { text: 'NB', cls: 'bg-[#FEF3C7] text-[#92400E] ring-1 ring-[#F2B738]/60' };
  if (ball.extraType === 'bye') return { text: 'B', cls: 'bg-[#E6F7EE] text-[#0F3D2E] ring-1 ring-[#149A5B]/30' };
  if (ball.extraType === 'legbye') return { text: 'LB', cls: 'bg-[#E6F7EE] text-[#0F3D2E] ring-1 ring-[#149A5B]/30' };
  if (ball.batterRuns === 6) return { text: '6', cls: 'bg-[#F2B738] text-[#0F241B] font-bold shadow-xs' };
  if (ball.batterRuns === 4) return { text: '4', cls: 'bg-[#149A5B] text-white font-bold shadow-xs' };
  if (ball.runs === 0) return { text: '0', cls: 'bg-[#EDF3EF] text-[#526D60]' };
  return { text: String(ball.runs), cls: 'bg-[#E6F7EE] text-[#0F3D2E] font-bold ring-1 ring-[#149A5B]/25' };
}

export const BallFeed = memo(function BallFeed({ balls }: BallFeedProps) {
  if (balls.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#C7D8CD] bg-white p-8 text-center text-sm text-[#4E685C]">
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
            className={`perf-card rounded-xl border p-3.5 shadow-xs transition ${
              index === 0
                ? 'border-[#149A5B]/45 bg-[#F2FBF6]'
                : 'border-[#DCE6DF] bg-white hover:border-[#BFD3C6]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex flex-col items-center gap-1 pt-0.5">
                <span className="font-mono-num text-xs font-semibold text-[#4E685C]">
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
                    <span className="font-semibold text-[#0F3D2E]">
                      {ball.bowler} to {ball.batter}
                    </span>
                    {ball.isWicket && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        OUT · {ball.wicketType}
                      </span>
                    )}
                    {ball.extraType !== 'none' && (
                      <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#92400E]">
                        +{ball.extraRuns} {ball.extraType}
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-[11px] text-[#5E7A6D]">
                    Inn {ball.innings} · #{ball.seq} · {timeStr}
                  </span>
                </div>
                {ball.commentary ? (
                  <p className="mt-1.5 text-sm leading-relaxed text-[#1C382B]">
                    {ball.commentary}
                  </p>
                ) : (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs italic text-[#4E685C]">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse text-[#149A5B]" aria-hidden="true" />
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
});
