import { BallRecord, InningsScorecard, MatchState } from '../cricket/types.js';
import { callLlm } from './llm.js';

export interface GroundedMatchFacts {
  matchTitle: string;
  venue: string;
  statusText: string;
  currentInnings: 1 | 2;
  innings1: {
    team: string;
    score: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    extras: InningsScorecard['extras'];
    partnership: InningsScorecard['partnership'];
    lastOverSummary: InningsScorecard['lastOverSummary'];
    topScorer: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
    bestBowler: { name: string; wickets: number; runs: number; overs: string; economy: number } | null;
    batters: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number; strikeRate: number; out: boolean; dismissal: string }>;
    bowlers: Array<{ name: string; overs: string; runs: number; wickets: number; economy: number; dots: number }>;
    fallOfWickets: InningsScorecard['fallOfWickets'];
    overByOver: Array<{ over: number; runs: number; wickets: number }>;
    totalFours: number;
    totalSixes: number;
    dotBalls: number;
  };
  innings2: {
    team: string;
    score: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    target?: number;
    requiredRunRate?: number;
    extras: InningsScorecard['extras'];
    partnership: InningsScorecard['partnership'];
    lastOverSummary: InningsScorecard['lastOverSummary'];
    topScorer: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
    bestBowler: { name: string; wickets: number; runs: number; overs: string; economy: number } | null;
    batters: Array<{ name: string; runs: number; balls: number; fours: number; sixes: number; strikeRate: number; out: boolean; dismissal: string }>;
    bowlers: Array<{ name: string; overs: string; runs: number; wickets: number; economy: number; dots: number }>;
    fallOfWickets: InningsScorecard['fallOfWickets'];
    overByOver: Array<{ over: number; runs: number; wickets: number }>;
    totalFours: number;
    totalSixes: number;
    dotBalls: number;
  } | null;
  overallTopScorer: { name: string; team: string; runs: number; balls: number } | null;
  overallBestBowler: { name: string; team: string; wickets: number; runs: number; overs: string } | null;
  rankedBatters: Array<{ rank: number; name: string; team: string; runs: number; balls: number; fours: number; sixes: number }>;
  rankedBowlers: Array<{ rank: number; name: string; team: string; wickets: number; runs: number; overs: string; economy: number }>;
  totalBallsRecorded: number;
}

function summarizeInnings(inn: InningsScorecard, balls: BallRecord[]) {
  const innBalls = balls.filter((b) => b.innings === inn.innings);
  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] ?? null;
  const bestBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0] ?? null;

  const overMap = new Map<number, { runs: number; wickets: number }>();
  for (const b of innBalls) {
    const entry = overMap.get(b.over) ?? { runs: 0, wickets: 0 };
    entry.runs += b.runs;
    if (b.isWicket) entry.wickets += 1;
    overMap.set(b.over, entry);
  }

  return {
    team: inn.battingTeam.name,
    score: `${inn.runs}/${inn.wickets}`,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    target: inn.target,
    requiredRunRate: inn.requiredRunRate,
    extras: inn.extras,
    partnership: inn.partnership,
    lastOverSummary: inn.lastOverSummary,
    topScorer: topBatter
      ? {
          name: topBatter.name,
          runs: topBatter.runs,
          balls: topBatter.balls,
          fours: topBatter.fours,
          sixes: topBatter.sixes,
        }
      : null,
    bestBowler: bestBowler
      ? {
          name: bestBowler.name,
          wickets: bestBowler.wickets,
          runs: bestBowler.runs,
          overs: bestBowler.overs,
          economy: bestBowler.economy,
        }
      : null,
    batters: inn.batters.map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.strikeRate,
      out: b.out,
      dismissal: b.dismissal,
    })),
    bowlers: inn.bowlers.map((bw) => ({
      name: bw.name,
      overs: bw.overs,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: bw.economy,
      dots: bw.dots,
    })),
    fallOfWickets: inn.fallOfWickets,
    overByOver: [...overMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([over, stats]) => ({ over, ...stats })),
    totalFours: inn.batters.reduce((s, b) => s + b.fours, 0),
    totalSixes: inn.batters.reduce((s, b) => s + b.sixes, 0),
    dotBalls: innBalls.filter((b) => b.isLegal && b.runs === 0 && !b.isWicket).length,
  };
}

export function buildGroundedFacts(state: MatchState, cycleBalls: BallRecord[]): GroundedMatchFacts {
  const inn1 = summarizeInnings(state.innings1, cycleBalls);
  const inn2 = state.innings2 ? summarizeInnings(state.innings2, cycleBalls) : null;

  const allBatters = [
    ...inn1.batters.map((b) => ({ ...b, team: inn1.team })),
    ...(inn2 ? inn2.batters.map((b) => ({ ...b, team: inn2.team })) : []),
  ].sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const inn2BowlingTeam = state.innings2?.bowlingTeam.name ?? '';
  const allBowlers = [
    ...inn1.bowlers.map((bw) => ({ ...bw, team: state.innings1.bowlingTeam.name })),
    ...(inn2 ? inn2.bowlers.map((bw) => ({ ...bw, team: inn2BowlingTeam })) : []),
  ].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

  return {
    matchTitle: state.match.title,
    venue: state.match.venue,
    statusText: state.statusText,
    currentInnings: state.currentInnings,
    innings1: inn1,
    innings2: inn2,
    overallTopScorer: allBatters[0]
      ? {
          name: allBatters[0].name,
          team: allBatters[0].team,
          runs: allBatters[0].runs,
          balls: allBatters[0].balls,
        }
      : null,
    overallBestBowler: allBowlers[0]
      ? {
          name: allBowlers[0].name,
          team: allBowlers[0].team,
          wickets: allBowlers[0].wickets,
          runs: allBowlers[0].runs,
          overs: allBowlers[0].overs,
        }
      : null,
    rankedBatters: allBatters.map((b, idx) => ({
      rank: idx + 1,
      name: b.name,
      team: b.team,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
    })),
    rankedBowlers: allBowlers.map((bw, idx) => ({
      rank: idx + 1,
      name: bw.name,
      team: bw.team,
      wickets: bw.wickets,
      runs: bw.runs,
      overs: bw.overs,
      economy: bw.economy,
    })),
    totalBallsRecorded: cycleBalls.length,
  };
}

const OUT_OF_SCOPE_PATTERNS: RegExp[] = [
  /\b(weather|temperature|rain|humidity|forecast|pitch\s+history)\b/i,
  /\b(salary|net\s+worth|wife|age|birthday|height|ipl\s+price|career\s+runs|test\s+runs|odi\s+runs|world\s+cup\s+20\d\d|yesterday|last\s+year|next\s+month)\b/i,
  /\b(who\s+will\s+win|predict\s+the\s+winner|betting\s+odds|win\s+probability|bitcoin|stock\s+price|prime\s+minister|president)\b/i,
];

function isOutOfScope(question: string): boolean {
  return OUT_OF_SCOPE_PATTERNS.some((p) => p.test(question));
}

function collectAllowedNumbers(obj: unknown, set = new Set<number>()): Set<number> {
  if (typeof obj === 'number' && Number.isFinite(obj)) {
    set.add(obj);
    set.add(Math.floor(obj));
    return set;
  }
  if (typeof obj === 'string') {
    const nums = obj.match(/\d+(?:\.\d+)?/g);
    if (nums) nums.forEach((n) => set.add(Number(n)));
    return set;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item) => collectAllowedNumbers(item, set));
    return set;
  }
  if (obj && typeof obj === 'object') {
    Object.values(obj).forEach((val) => collectAllowedNumbers(val, set));
  }
  return set;
}

function hasUngroundedNumbers(answer: string, facts: GroundedMatchFacts): boolean {
  const allowed = collectAllowedNumbers(facts);
  // Common cricket structural constants (0,1,2,3,4,6,10)
  [0, 1, 2, 3, 4, 6, 10].forEach((n) => allowed.add(n));
  const found = answer.match(/\d+(?:\.\d+)?/g) ?? [];
  for (const raw of found) {
    const val = Number(raw);
    if (!allowed.has(val)) {
      return true;
    }
  }
  return false;
}

export function buildDeterministicAnswer(question: string, facts: GroundedMatchFacts): string {
  if (isOutOfScope(question)) {
    return "I can't answer that because it isn't available in the stored ball-by-ball data for this match.";
  }

  if (facts.totalBallsRecorded === 0) {
    return 'No balls have been bowled yet in the current match cycle, so match statistics are not available yet.';
  }

  const q = question.toLowerCase();

  // Specific player lookup
  const allBatters = [
    ...facts.innings1.batters.map((b) => ({ ...b, team: facts.innings1.team, innings: 1 })),
    ...(facts.innings2 ? facts.innings2.batters.map((b) => ({ ...b, team: facts.innings2!.team, innings: 2 })) : []),
  ];
  const allBowlers = [
    ...facts.innings1.bowlers.map((bw) => ({ ...bw, innings: 1 })),
    ...(facts.innings2 ? facts.innings2.bowlers.map((bw) => ({ ...bw, innings: 2 })) : []),
  ];

  const matchedBatter = allBatters.find((b) =>
    q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').pop()!.toLowerCase())
  );
  const matchedBowler = allBowlers.find((bw) =>
    q.includes(bw.name.toLowerCase()) || q.includes(bw.name.split(' ').pop()!.toLowerCase())
  );

  if (matchedBatter && !q.includes('bowler') && !q.includes('wicket')) {
    return `${matchedBatter.name} (${matchedBatter.team}, Innings ${matchedBatter.innings}): ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours} fours, ${matchedBatter.sixes} sixes, SR ${matchedBatter.strikeRate}), status: ${matchedBatter.dismissal}.`;
  }
  if (matchedBowler && (q.includes('bowl') || q.includes('wicket') || q.includes('econ') || !matchedBatter)) {
    return `${matchedBowler.name} (Innings ${matchedBowler.innings}): ${matchedBowler.wickets} wicket(s) for ${matchedBowler.runs} runs in ${matchedBowler.overs} overs (economy ${matchedBowler.economy}, ${matchedBowler.dots} dot balls).`;
  }

  if (q.includes('top scorer') || q.includes('highest') || q.includes('most runs') || q.includes('best batter')) {
    if (facts.rankedBatters.length === 0) return 'No batting stats are recorded yet.';

    const ordinalMap: Array<[RegExp, number]> = [
      [/\b(2nd|second)\b/i, 2],
      [/\b(3rd|third)\b/i, 3],
      [/\b(4th|fourth)\b/i, 4],
      [/\b(5th|fifth)\b/i, 5],
    ];
    for (const [pattern, rank] of ordinalMap) {
      if (pattern.test(q)) {
        const picked = facts.rankedBatters[rank - 1];
        if (!picked) {
          return `Only ${facts.rankedBatters.length} batter(s) have batted so far, so there is no #${rank} scorer yet.`;
        }
        return `The #${rank} scorer so far is ${picked.name} (${picked.team}) with ${picked.runs} runs off ${picked.balls} balls.`;
      }
    }

    if (/\btop\s*3\b|\btop\s*three\b/i.test(q)) {
      const top3 = facts.rankedBatters
        .slice(0, 3)
        .map((b) => `${b.rank}. ${b.name} (${b.runs} off ${b.balls})`)
        .join(', ');
      return `Top scorers so far: ${top3}.`;
    }

    const top = facts.overallTopScorer!;
    return `The top scorer so far is ${top.name} (${top.team}) with ${top.runs} runs off ${top.balls} balls.`;
  }

  if (q.includes('best bowler') || q.includes('most wicket') || q.includes('top bowler') || q.includes('wickets')) {
    if (facts.rankedBowlers.length === 0) return 'No bowling stats are recorded yet.';
    const ordinalMatch = q.match(/\b(2nd|second|3rd|third)\b/i);
    if (ordinalMatch) {
      const rank = /2nd|second/i.test(ordinalMatch[0]) ? 2 : 3;
      const picked = facts.rankedBowlers[rank - 1];
      if (!picked) {
        return `Only ${facts.rankedBowlers.length} bowler(s) have bowled so far.`;
      }
      return `The #${rank} bowler so far is ${picked.name} (${picked.team}) with ${picked.wickets} wicket(s) for ${picked.runs} runs in ${picked.overs} overs.`;
    }
    const topBw = facts.overallBestBowler!;
    return `The leading bowler so far is ${topBw.name} (${topBw.team}) with ${topBw.wickets} wicket(s) for ${topBw.runs} runs in ${topBw.overs} overs.`;
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('rrr') || q.includes('required')) {
    const active = facts.innings2 ?? facts.innings1;
    const rrrPart =
      facts.innings2?.requiredRunRate !== undefined
        ? ` Target is ${facts.innings2.target} and required run rate is ${facts.innings2.requiredRunRate}.`
        : '';
    return `${active.team} current run rate is ${active.runRate} (${active.score} in ${active.overs} overs).${rrrPart}`;
  }

  if (q.includes('six') || q.includes('four') || q.includes('boundar')) {
    const fours = facts.innings1.totalFours + (facts.innings2?.totalFours ?? 0);
    const sixes = facts.innings1.totalSixes + (facts.innings2?.totalSixes ?? 0);
    return `Total boundaries in this match so far: ${fours} fours and ${sixes} sixes.`;
  }

  if (q.includes('extra') || q.includes('wide') || q.includes('no ball')) {
    const ex = (facts.innings2 ?? facts.innings1).extras;
    return `Current innings extras total ${ex.total} (wides: ${ex.wides}, no-balls: ${ex.noBalls}, byes: ${ex.byes}, leg-byes: ${ex.legByes}).`;
  }

  if (q.includes('score') || q.includes('status') || q.includes('summary') || q.includes('target')) {
    const inn2Part = facts.innings2
      ? ` | ${facts.innings2.team}: ${facts.innings2.score} (${facts.innings2.overs} ov, RR ${facts.innings2.runRate}, Target ${facts.innings2.target})`
      : '';
    return `${facts.matchTitle}: ${facts.innings1.team} ${facts.innings1.score} (${facts.innings1.overs} ov, RR ${facts.innings1.runRate})${inn2Part}. ${facts.statusText}.`;
  }

  if (q.includes('partnership') || q.includes('stand')) {
    const active = facts.innings2 ?? facts.innings1;
    if (!active.partnership) return 'No partnership has started yet.';
    const p = active.partnership;
    return `Current partnership: ${p.runs} runs off ${p.balls} balls between ${p.batter1} (${p.batter1Runs}) and ${p.batter2} (${p.batter2Runs}).`;
  }

  if (q.includes('last over') || q.includes('previous over')) {
    const active = facts.innings2 ?? facts.innings1;
    if (!active.lastOverSummary) return 'No completed over yet in this innings.';
    const lo = active.lastOverSummary;
    return `Over ${lo.over} summary: ${lo.runs} runs, ${lo.wickets} wicket(s) (${lo.balls.join(' · ')}).`;
  }

  if (q.includes('over')) {
    const active = facts.innings2 ?? facts.innings1;
    const oversSummary = active.overByOver.map((o) => `Ov ${o.over}: ${o.runs}r/${o.wickets}w`).join(', ');
    return oversSummary
      ? `${active.team} over-by-over breakdown: ${oversSummary}.`
      : 'No completed or active overs yet.';
  }

  return "I can only answer questions backed by the stored match scorecard and ball-by-ball data (scores, batters, bowlers, overs, boundaries, extras, and run rates). Please ask about stats present in this match.";
}

export async function answerMatchQuestion(
  question: string,
  state: MatchState,
  cycleBalls: BallRecord[]
): Promise<{ answer: string; grounded: boolean; provider: string }> {
  const facts = buildGroundedFacts(state, cycleBalls);
  const trimmed = question.trim();
  if (!trimmed) {
    return { answer: 'Please enter a question about the match.', grounded: true, provider: 'guardrail' };
  }

  if (isOutOfScope(trimmed)) {
    return {
      answer:
        "I can't answer that — it isn't in the stored match data. Ask me about the live score, top scorer, bowlers, overs, boundaries, extras, or fall of wickets.",
      grounded: true,
      provider: 'guardrail',
    };
  }

  if (facts.totalBallsRecorded === 0) {
    return {
      answer: 'No deliveries have been bowled yet in the current match cycle.',
      grounded: true,
      provider: 'guardrail',
    };
  }

  const compactFacts = {
    match: facts.matchTitle,
    status: facts.statusText,
    currentInnings: facts.currentInnings,
    innings1: {
      team: facts.innings1.team,
      score: facts.innings1.score,
      overs: facts.innings1.overs,
      runRate: facts.innings1.runRate,
      partnership: facts.innings1.partnership,
      lastOver: facts.innings1.lastOverSummary,
      extras: facts.innings1.extras,
      totalFours: facts.innings1.totalFours,
      totalSixes: facts.innings1.totalSixes,
    },
    innings2: facts.innings2
      ? {
          team: facts.innings2.team,
          score: facts.innings2.score,
          overs: facts.innings2.overs,
          runRate: facts.innings2.runRate,
          target: facts.innings2.target,
          requiredRunRate: facts.innings2.requiredRunRate,
          partnership: facts.innings2.partnership,
          lastOver: facts.innings2.lastOverSummary,
          extras: facts.innings2.extras,
          totalFours: facts.innings2.totalFours,
          totalSixes: facts.innings2.totalSixes,
        }
      : null,
    rankedBatters: facts.rankedBatters,
    rankedBowlers: facts.rankedBowlers,
  };

  const llmAnswer = await callLlm(
    [
      {
        role: 'system',
        content: [
          'You are "Ask Krikbuzz AI", a strict grounded cricket stats assistant.',
          'Answer ONLY using facts and numbers in MATCH_DATA JSON. Never invent numbers.',
          'If not answerable from MATCH_DATA, refuse concisely. Reply in 1-2 short sentences.',
        ].join(' '),
      },
      {
        role: 'user',
        content: `MATCH_DATA:${JSON.stringify(compactFacts)}\nQUESTION:${trimmed}`,
      },
    ],
    { maxTokens: 120, temperature: 0, timeoutMs: 6000 }
  );

  if (llmAnswer) {
    if (!hasUngroundedNumbers(llmAnswer, facts)) {
      return { answer: llmAnswer, grounded: true, provider: 'llm-verified' };
    }
    // Numeric guardrail caught an ungrounded number — fall back to deterministic answer
  }

  return {
    answer: buildDeterministicAnswer(trimmed, facts),
    grounded: true,
    provider: 'deterministic-grounded',
  };
}
