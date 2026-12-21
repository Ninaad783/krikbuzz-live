import { Flame, MapPin, Trophy, Users } from 'lucide-react';
import { BallRecord, MatchState } from '../types';

interface ScoreboardProps {
  state: MatchState;
  latestEventBanner: string | null;
}

function formatBallPill(ball: BallRecord): { label: string; cls: string } {
  if (ball.isWicket) {
    return { label: 'W', cls: 'bg-rose-500 text-white ring-rose-400/50' };
  }
  if (ball.extraType === 'wide') {
    return { label: `${ball.runs}wd`, cls: 'bg-orange-500/20 text-orange-300 ring-orange-500/40' };
  }
  if (ball.extraType === 'noball') {
    return { label: `${ball.runs}nb`, cls: 'bg-orange-500/20 text-orange-300 ring-orange-500/40' };
  }
  if (ball.extraType === 'bye') {
    return { label: `${ball.runs}b`, cls: 'bg-slate-700 text-amber-200 ring-amber-500/30' };
  }
  if (ball.extraType === 'legbye') {
    return { label: `${ball.runs}lb`, cls: 'bg-slate-700 text-amber-200 ring-amber-500/30' };
  }
  if (ball.batterRuns === 6) {
    return { label: '6', cls: 'bg-emerald-500 text-slate-950 font-bold ring-emerald-400' };
  }
  if (ball.batterRuns === 4) {
    return { label: '4', cls: 'bg-sky-500 text-slate-950 font-bold ring-sky-400' };
  }
  if (ball.runs === 0) {
    return { label: '•', cls: 'bg-slate-800 text-slate-400 ring-slate-700' };
  }
  return { label: String(ball.runs), cls: 'bg-slate-800 text-slate-100 ring-slate-600' };
}

export function Scoreboard({ state, latestEventBanner }: ScoreboardProps) {
  const activeInn = state.currentInnings === 1 ? state.innings1 : state.innings2!;
  const activeBatters = activeInn.batters.filter((b) => !b.out).slice(-2);
  const activeBowler =
    activeInn.bowlers.find((bw) => bw.bowlingNow) ||
    activeInn.bowlers[activeInn.bowlers.length - 1];

  return (
    <section
      aria-label="Live Scoreboard"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-[#0d1526] to-slate-900 p-4 shadow-xl sm:p-5"
    >
      {/* Top match meta bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
            {state.match.format} · INN {state.currentInnings}
          </span>
          <span className="font-medium text-slate-200">{state.match.title}</span>
          <span className="hidden items-center gap-1 text-slate-500 sm:inline-flex">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {state.match.venue}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span className="rounded-full bg-slate-800/90 px-2.5 py-0.5 font-mono-num">
            Cycle #{state.cycle} · Seq #{state.lastSeq}
          </span>
        </div>
      </div>

      {/* Main Score Row */}
      <div className="mt-4 grid gap-4 md:grid-cols-12 md:items-center">
        <div className="md:col-span-7">
          <div className="flex items-center gap-3">
            {/* Team Crest */}
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-slate-950 shadow-inner ring-2 ring-white/10"
              style={{ backgroundColor: activeInn.battingTeam.color }}
            >
              {activeInn.battingTeam.code}
            </div>
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-3xl font-bold tracking-tight text-white font-mono-num sm:text-4xl">
                  {activeInn.runs}/{activeInn.wickets}
                </span>
                <span className="font-mono-num text-base font-medium text-slate-300 sm:text-lg">
                  ({activeInn.overs}/{state.match.oversPerInnings} ov)
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span>
                  CRR:{' '}
                  <strong className="font-mono-num text-emerald-400">
                    {activeInn.runRate.toFixed(2)}
                  </strong>
                </span>
                {activeInn.target !== undefined && (
                  <span>
                    Target: <strong className="font-mono-num text-orange-300">{activeInn.target}</strong>
                  </span>
                )}
                {activeInn.requiredRunRate !== undefined && !activeInn.completed && (
                  <span>
                    RRR:{' '}
                    <strong className="font-mono-num text-rose-400">
                      {activeInn.requiredRunRate.toFixed(2)}
                    </strong>
                  </span>
                )}
                {activeInn.partnership && (
                  <span className="inline-flex items-center gap-1 text-slate-300">
                    <Users className="h-3 w-3 text-emerald-400" aria-hidden="true" />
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
            <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg bg-slate-800/70 px-2.5 py-1 text-xs text-slate-300">
              <span className="font-semibold text-sky-400">{state.innings1.battingTeam.code}</span>
              <span className="font-mono-num">
                {state.innings1.runs}/{state.innings1.wickets} ({state.innings1.overs} ov)
              </span>
            </div>
          )}

          {/* Status / Winner Banner */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {state.matchComplete ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-300 ring-1 ring-orange-500/30">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                {state.winnerText} · Next match starts shortly
              </span>
            ) : (
              <span className="text-xs font-medium text-emerald-300">{state.statusText}</span>
            )}

            {latestEventBanner && (
              <span
                key={latestEventBanner}
                className="animate-event-pop inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold text-rose-300 ring-1 ring-rose-500/40"
              >
                <Flame className="h-3 w-3" aria-hidden="true" />
                {latestEventBanner}
              </span>
            )}
          </div>
        </div>

        {/* Crease & Pitch Strip Card */}
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 md:col-span-5">
          {/* Minimal Cricket Pitch Strip Visualization */}
          <div className="mb-2.5 flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-950/25 px-2.5 py-1.5 text-[10px] text-emerald-300">
            <span className="font-semibold uppercase tracking-wider">Pitch · Crease Live</span>
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="h-0.5 w-8 bg-amber-700/70" />
              <span className="h-2 w-2 rounded-full bg-orange-400" />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {activeBatters.length === 0 ? (
              <div className="text-slate-500">Waiting for opening delivery…</div>
            ) : (
              activeBatters.map((b) => (
                <div key={b.name} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-200">
                    {b.name}
                    {b.onStrike && <span className="ml-1 text-emerald-400">*</span>}
                  </span>
                  <span className="font-mono-num text-slate-300">
                    <strong className="text-white">{b.runs}</strong>
                    <span className="text-slate-500">({b.balls})</span>
                  </span>
                </div>
              ))
            )}
          </div>
          {activeBowler && (
            <div className="mt-2 flex items-center justify-between border-t border-slate-800/80 pt-2 text-xs">
              <span className="truncate text-slate-400">
                Bowl: <strong className="text-slate-200">{activeBowler.name}</strong>
              </span>
              <span className="font-mono-num text-slate-300">
                {activeBowler.wickets}-{activeBowler.runs}{' '}
                <span className="text-slate-500">({activeBowler.overs})</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* This Over + Last Over Summary */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            This Over
          </span>
          {activeInn.currentOverBalls.length === 0 ? (
            <span className="text-xs text-slate-500">New over ready</span>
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
          <div className="text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">
              Ov {activeInn.lastOverSummary.over}:
            </span>{' '}
            <span className="font-mono-num text-orange-300">
              {activeInn.lastOverSummary.runs}r
              {activeInn.lastOverSummary.wickets > 0
                ? ` · ${activeInn.lastOverSummary.wickets}w`
                : ''}
            </span>{' '}
            <span className="hidden font-mono-num text-slate-500 sm:inline">
              ({activeInn.lastOverSummary.balls.join(' ')})
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
