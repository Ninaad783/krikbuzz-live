import { Award } from 'lucide-react';
import { InningsScorecard, InningsSummary, MatchState } from '../types';

interface ScorecardViewProps {
  state: MatchState;
  summaries: InningsSummary[];
}

function InningsTable({ inn }: { inn: InningsScorecard }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: inn.battingTeam.color }}
          />
          <h3 className="font-display text-sm font-bold text-white">
            {inn.battingTeam.name} Innings
          </h3>
        </div>
        <span className="font-mono-num text-sm font-bold text-emerald-400">
          {inn.runs}/{inn.wickets} ({inn.overs} ov · RR {inn.runRate})
        </span>
      </div>

      {/* Batting Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800/80 bg-slate-950/50 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-4 py-2">Batter</th>
              <th className="px-2 py-2 text-right">R</th>
              <th className="px-2 py-2 text-right">B</th>
              <th className="px-2 py-2 text-right">4s</th>
              <th className="px-2 py-2 text-right">6s</th>
              <th className="px-4 py-2 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {inn.batters.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-slate-500">
                  Innings has not started yet
                </td>
              </tr>
            ) : (
              inn.batters.map((b) => (
                <tr key={b.name} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-200">
                      {b.name}
                      {b.onStrike && <span className="ml-1 text-emerald-400">*</span>}
                    </div>
                    <div className="text-[11px] text-slate-500">{b.dismissal}</div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-num font-bold text-white">
                    {b.runs}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-slate-300">{b.balls}</td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-slate-400">{b.fours}</td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-slate-400">{b.sixes}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-slate-300">
                    {b.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Extras & Fall of Wickets */}
      <div className="border-t border-slate-800/80 bg-slate-950/30 px-4 py-2.5 text-xs text-slate-400">
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            Extras: <strong className="font-mono-num text-slate-200">{inn.extras.total}</strong>{' '}
            (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
          </span>
        </div>
        {inn.fallOfWickets.length > 0 && (
          <div className="mt-1.5 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">Fall of wickets: </span>
            {inn.fallOfWickets
              .map((f) => `${f.wicket}-${f.score} (${f.batter}, ${f.over})`)
              .join(' · ')}
          </div>
        )}
      </div>

      {/* Bowling Table */}
      <div className="overflow-x-auto border-t border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800/80 bg-slate-950/50 text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-4 py-2">Bowler</th>
              <th className="px-2 py-2 text-right">O</th>
              <th className="px-2 py-2 text-right">R</th>
              <th className="px-2 py-2 text-right">W</th>
              <th className="px-2 py-2 text-right">Dots</th>
              <th className="px-4 py-2 text-right">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {inn.bowlers.map((bw) => (
              <tr key={bw.name} className="hover:bg-slate-800/30">
                <td className="px-4 py-2 font-medium text-slate-200">
                  {bw.name}
                  {bw.bowlingNow && <span className="ml-1 text-emerald-400">*</span>}
                </td>
                <td className="px-2 py-2 text-right font-mono-num text-slate-300">{bw.overs}</td>
                <td className="px-2 py-2 text-right font-mono-num text-slate-300">{bw.runs}</td>
                <td className="px-2 py-2 text-right font-mono-num font-bold text-amber-300">
                  {bw.wickets}
                </td>
                <td className="px-2 py-2 text-right font-mono-num text-slate-400">{bw.dots}</td>
                <td className="px-4 py-2 text-right font-mono-num text-slate-300">
                  {bw.economy.toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ScorecardView({ state, summaries }: ScorecardViewProps) {
  return (
    <div className="space-y-4">
      {/* G2: AI Innings Summaries with 3 highlights */}
      {summaries.length > 0 && (
        <div className="space-y-3">
          {summaries.map((sum) => (
            <div
              key={sum.id}
              className="rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Award className="h-4 w-4" aria-hidden="true" />
                Innings {sum.innings} AI Summary · {sum.battingTeam} ({sum.runs}/{sum.wickets})
              </div>
              <p className="mt-1.5 text-sm text-slate-200">{sum.summaryText}</p>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-300">
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {state.innings2 && <InningsTable inn={state.innings2} />}
      <InningsTable inn={state.innings1} />
    </div>
  );
}
