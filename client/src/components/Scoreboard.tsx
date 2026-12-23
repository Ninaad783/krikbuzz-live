import { Flame, MapPin, Trophy, Users } from 'lucide-react';
import { memo } from 'react';
import { BallRecord, MatchState } from '../types';

interface ScoreboardProps {
  state: MatchState;
  latestEventBanner: string | null;
}

function formatBallPill(ball: BallRecord): { label: string; cls: string } {
  if (ball.isWicket) {
    return { label: 'W', cls: 'bg-rose-500 text-white ring-rose-300 font-bold' };
  }
  if (ball.extraType === 'wide') {
    return { label: `${ball.runs}wd`, cls: 'bg-[#F2B738]/25 text-[#FDE68A] ring-[#F2B738]/50' };
  }
  if (ball.extraType === 'noball') {
    return { label: `${ball.runs}nb`, cls: 'bg-[#F2B738]/25 text-[#FDE68A] ring-[#F2B738]/50' };
  }
  if (ball.extraType === 'bye') {
    return { label: `${ball.runs}b`, cls: 'bg-white/15 text-[#E6F7EE] ring-white/25' };
  }
  if (ball.extraType === 'legbye') {
    return { label: `${ball.runs}lb`, cls: 'bg-white/15 text-[#E6F7EE] ring-white/25' };
  }
  if (ball.batterRuns === 6) {
    return { label: '6', cls: 'bg-[#F2B738] text-[#0F241B] font-bold ring-[#FDE68A]' };
  }
  if (ball.batterRuns === 4) {
    return { label: '4', cls: 'bg-[#25C178] text-[#07281B] font-bold ring-[#86EFAC]' };
  }
  if (ball.runs === 0) {
    return { label: '•', cls: 'bg-[#09271D] text-[#9CC7B3] ring-white/15' };
  }
  return { label: String(ball.runs), cls: 'bg-white/15 text-white ring-white/25 font-semibold' };
}

export const Scoreboard = memo(function Scoreboard({
  state,
  latestEventBanner,
}: ScoreboardProps) {
  const activeInn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const activeBatters = activeInn.batters.filter((b) => !b.out).slice(-2);
  const activeBowler =
    activeInn.bowlers.find((bw) => bw.bowlingNow) ||
    activeInn.bowlers[activeInn.bowlers.length - 1];

  return (
    <section
      aria-label="Live Scoreboard"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-[#17553F] bg-gradient-to-br from-[#0F3D2E] via-[#134B38] to-[#0B2E22] p-4 text-white shadow-lg shadow-[#0F3D2E]/15 sm:p-5"
    >
      {/* Top match meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
        <div className="flex items-center gap-2 text-xs text-[#CDE8DA]">
          <span className="rounded bg-[#149A5B] px-2 py-0.5 font-bold text-white">
            {state.match.format} · INN {state.currentInnings}
          </span>
          <span className="font-semibold text-white">{state.match.title}</span>
          <span className="hidden items-center gap-1 text-[#A6D3BD] sm:inline-flex">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {state.match.venue}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#CDE8DA]">
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono-num">
            Cycle #{state.cycle} · Seq #{state.lastSeq}
          </span>
        </div>
      </div>

      {/* Main Score Row */}
      <div className="mt-4 grid gap-4 md:grid-cols-12 md:items-center">
        <div className="md:col-span-7">
          <div className="flex items-center gap-3.5">
            {/* Team Crest */}
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-[#0F241B] shadow-md ring-2 ring-white/25"
              style={{ backgroundColor: activeInn.battingTeam.color }}
            >
              {activeInn.battingTeam.code}
            </div>
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-3xl font-bold tracking-tight text-white font-mono-num sm:text-4xl">
                  {activeInn.runs}/{activeInn.wickets}
                </span>
                <span className="font-mono-num text-base font-medium text-[#CDE8DA] sm:text-lg">
                  ({activeInn.overs}/{state.match.oversPerInnings} ov)
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#CDE8DA]">
                <span>
                  CRR:{' '}
                  <strong className="font-mono-num text-[#6EE7B7]">
                    {activeInn.runRate.toFixed(2)}
                  </strong>
                </span>
                {activeInn.target !== undefined && (
                  <span>
                    Target: <strong className="font-mono-num text-[#FCD34D]">{activeInn.target}</strong>
                  </span>
                )}
                {activeInn.requiredRunRate !== undefined && !activeInn.completed && (
                  <span>
                    RRR:{' '}
                    <strong className="font-mono-num text-rose-300">
                      {activeInn.requiredRunRate.toFixed(2)}
                    </strong>
                  </span>
                )}
                {activeInn.partnership && (
                  <span className="inline-flex items-center gap-1 text-[#E6F7EE]">
                    <Users className="h-3 w-3 text-[#6EE7B7]" aria-hidden="true" />
                    P&apos;ship:{' '}
                    <strong className="font-mono-num text-white">
                      {activeInn.partnership.runs}({activeInn.partnership.balls})
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 1st innings summary pill during chase */}
          {state.innings2 && (
            <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-[#E6F7EE]">
              <span className="font-semibold text-[#FCD34D]">{state.innings1.battingTeam.code}</span>
              <span className="font-mono-num">
                {state.innings1.runs}/{state.innings1.wickets} ({state.innings1.overs} ov)
              </span>
            </div>
          )}

          {/* Status / Winner Banner */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {state.matchComplete ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F2B738] px-3 py-1 text-xs font-bold text-[#0F241B] shadow-sm">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                {state.winnerText} · Next match starts shortly
              </span>
            ) : (
              <span className="text-xs font-semibold text-[#A7F3D0]">{state.statusText}</span>
            )}

            {latestEventBanner && (
              <span
                key={latestEventBanner}
                className="animate-event-pop inline-flex items-center gap-1 rounded-full bg-[#F2B738] px-2.5 py-0.5 text-xs font-bold text-[#0F241B] shadow-sm"
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                {latestEventBanner}
              </span>
            )}
          </div>
        </div>

        {/* Crease & Pitch Strip Card */}
        <div className="rounded-xl border border-white/15 bg-[#09281E]/75 p-3 md:col-span-5">
          {/* Cricket Pitch Strip Visualization */}
          <div className="mb-2.5 flex items-center justify-between rounded-lg border border-white/10 bg-[#144B38]/60 px-2.5 py-1.5 text-[10px] text-[#A7F3D0]">
            <span className="font-semibold uppercase tracking-wider">Pitch · Crease Live</span>
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#25C178]" />
              <span className="h-0.5 w-8 bg-[#F2B738]/75" />
              <span className="h-2 w-2 rounded-full bg-[#F2B738]" />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {activeBatters.length === 0 ? (
              <div className="text-[#9CC7B3]">Waiting for opening delivery…</div>
            ) : (
              activeBatters.map((b) => (
                <div key={b.name} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[#E6F7EE]">
                    {b.name}
                    {b.onStrike && <span className="ml-1 font-bold text-[#FCD34D]">*</span>}
                  </span>
                  <span className="font-mono-num text-[#CDE8DA]">
                    <strong className="text-white">{b.runs}</strong>
                    <span className="text-[#9CC7B3]">({b.balls})</span>
                  </span>
                </div>
              ))
            )}
          </div>
          {activeBowler && (
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-xs">
              <span className="truncate text-[#A6D3BD]">
                Bowl: <strong className="text-white">{activeBowler.name}</strong>
              </span>
              <span className="font-mono-num text-[#E6F7EE]">
                {activeBowler.wickets}-{activeBowler.runs}{' '}
                <span className="text-[#9CC7B3]">({activeBowler.overs})</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* This Over + Last Over Summary */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6D3BD]">
            This Over
          </span>
          {activeInn.currentOverBalls.length === 0 ? (
            <span className="text-xs text-[#9CC7B3]">New over ready</span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeInn.currentOverBalls.map((b) => {
                const pill = formatBallPill(b);
                return (
                  <span
                    key={b.id}
                    title={b.commentary || b.shot}
                    className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-mono-num text-xs ring-1 ${pill.cls}`}
                  >
                    {pill.label}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {activeInn.lastOverSummary && (
          <div className="text-[11px] text-[#CDE8DA]">
            <span className="font-semibold text-white">
              Ov {activeInn.lastOverSummary.over}:
            </span>{' '}
            <span className="font-mono-num font-bold text-[#FCD34D]">
              {activeInn.lastOverSummary.runs}r
              {activeInn.lastOverSummary.wickets > 0
                ? ` · ${activeInn.lastOverSummary.wickets}w`
                : ''}
            </span>{' '}
            <span className="hidden font-mono-num text-[#A6D3BD] sm:inline">
              ({activeInn.lastOverSummary.balls.join(' ')})
            </span>
          </div>
        )}
      </div>
    </section>
  );
});
