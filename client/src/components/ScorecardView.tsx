import { Award } from 'lucide-react';
import { memo } from 'react';
import { InningsScorecard, InningsSummary, MatchState } from '../types';

interface ScorecardViewProps {
  state: MatchState;
  summaries: InningsSummary[];
}

function InningsTable({ inn }: { inn: InningsScorecard }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#DCE6DF] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE6DF] bg-[#0F3D2E] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full ring-1 ring-white/40"
            style={{ backgroundColor: inn.battingTeam.color }}
          />
          <h3 className="font-display text-sm font-bold text-white">
            {inn.battingTeam.name} Innings
          </h3>
        </div>
        <span className="font-mono-num text-sm font-bold text-[#6EE7B7]">
          {inn.runs}/{inn.wickets} ({inn.overs} ov · RR {inn.runRate})
        </span>
      </div>

      {/* Batting Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E3ECE6] bg-[#F1F7F4] text-[11px] uppercase text-[#355245]">
            <tr>
              <th className="px-4 py-2">Batter</th>
              <th className="px-2 py-2 text-right">R</th>
              <th className="px-2 py-2 text-right">B</th>
              <th className="px-2 py-2 text-right">4s</th>
              <th className="px-2 py-2 text-right">6s</th>
              <th className="px-4 py-2 text-right">SR</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF3EF]">
            {inn.batters.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-[#5E7A6D]">
                  Innings has not started yet
                </td>
              </tr>
            ) : (
              inn.batters.map((b) => (
                <tr
                  key={b.name}
                  className={b.onStrike ? 'bg-[#E6F7EE]/55' : 'hover:bg-[#F7FAF8]'}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-[#0F241B]">
                      {b.name}
                      {b.onStrike && <span className="ml-1 font-bold text-[#149A5B]">*</span>}
                    </div>
                    <div className="text-[11px] text-[#5E7A6D]">{b.dismissal}</div>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-num font-bold text-[#0F3D2E]">
                    {b.runs}
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-[#355245]">{b.balls}</td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-[#4E685C]">{b.fours}</td>
                  <td className="px-2 py-2.5 text-right font-mono-num text-[#4E685C]">{b.sixes}</td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-[#355245]">
                    {b.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Extras & Fall of Wickets */}
      <div className="border-t border-[#E3ECE6] bg-[#F7FAF8] px-4 py-2.5 text-xs text-[#4E685C]">
        <div className="flex flex-wrap justify-between gap-2">
          <span>
            Extras: <strong className="font-mono-num text-[#0F241B]">{inn.extras.total}</strong>{' '}
            (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
          </span>
        </div>
        {inn.fallOfWickets.length > 0 && (
          <div className="mt-1.5 text-[11px] text-[#4E685C]">
            <span className="font-semibold text-[#0F3D2E]">Fall of wickets: </span>
            {inn.fallOfWickets
              .map((f) => `${f.wicket}-${f.score} (${f.batter}, ${f.over})`)
              .join(' · ')}
          </div>
        )}
      </div>

      {/* Bowling Table */}
      <div className="overflow-x-auto border-t border-[#DCE6DF]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E3ECE6] bg-[#F1F7F4] text-[11px] uppercase text-[#355245]">
            <tr>
              <th className="px-4 py-2">Bowler</th>
              <th className="px-2 py-2 text-right">O</th>
              <th className="px-2 py-2 text-right">R</th>
              <th className="px-2 py-2 text-right">W</th>
              <th className="px-2 py-2 text-right">Dots</th>
              <th className="px-4 py-2 text-right">Econ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF3EF]">
            {inn.bowlers.map((bw) => (
              <tr
                key={bw.name}
                className={bw.bowlingNow ? 'bg-[#E6F7EE]/55' : 'hover:bg-[#F7FAF8]'}
              >
                <td className="px-4 py-2 font-semibold text-[#0F241B]">
                  {bw.name}
                  {bw.bowlingNow && <span className="ml-1 font-bold text-[#149A5B]">*</span>}
                </td>
                <td className="px-2 py-2 text-right font-mono-num text-[#355245]">{bw.overs}</td>
                <td className="px-2 py-2 text-right font-mono-num text-[#355245]">{bw.runs}</td>
                <td className="px-2 py-2 text-right font-mono-num font-bold text-[#B45309]">
                  {bw.wickets}
                </td>
                <td className="px-2 py-2 text-right font-mono-num text-[#4E685C]">{bw.dots}</td>
                <td className="px-4 py-2 text-right font-mono-num text-[#355245]">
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

export const ScorecardView = memo(function ScorecardView({
  state,
  summaries,
}: ScorecardViewProps) {
  return (
    <div className="space-y-4">
      {/* G2: AI Innings Summaries with 3 highlights */}
      {summaries.length > 0 && (
        <div className="space-y-3">
          {summaries.map((sum) => (
            <div
              key={sum.id}
              className="rounded-xl border border-[#F2B738]/60 bg-[#FFFBEB] p-4 shadow-xs"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#92400E]">
                <Award className="h-4 w-4 text-[#D99B16]" aria-hidden="true" />
                Innings {sum.innings} AI Summary · {sum.battingTeam} ({sum.runs}/{sum.wickets})
              </div>
              <p className="mt-1.5 text-sm font-medium text-[#0F241B]">{sum.summaryText}</p>
              <ul className="mt-2.5 space-y-1 text-xs text-[#355245]">
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D99B16]" />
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
});
