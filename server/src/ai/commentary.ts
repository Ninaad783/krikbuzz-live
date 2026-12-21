import { BallRecord, InningsScorecard, InningsSummary } from '../cricket/types.js';
import { callLlm } from './llm.js';

export function buildDeterministicCommentary(ball: BallRecord): string {
  const overLabel = `${ball.over - 1}.${ball.ballInOver}`;
  if (ball.isWicket) {
    return `${overLabel}: OUT! ${ball.bowler} strikes — ${ball.dismissedPlayer || ball.batter} departs (${ball.wicketType}) off a ${ball.shot}!`;
  }
  if (ball.extraType === 'wide') {
    return `${overLabel}: Wide down the leg side from ${ball.bowler}, ${ball.extraRuns} extra run added.`;
  }
  if (ball.extraType === 'noball') {
    return `${overLabel}: No-ball! ${ball.bowler} oversteps; ${ball.runs} run${ball.runs === 1 ? '' : 's'} to the total.`;
  }
  if (ball.batterRuns === 6) {
    return `${overLabel}: SIX! ${ball.batter} launches ${ball.bowler} with a ${ball.shot}!`;
  }
  if (ball.batterRuns === 4) {
    return `${overLabel}: FOUR! ${ball.batter} threads the gap off ${ball.bowler} — ${ball.shot}!`;
  }
  if (ball.runs === 0) {
    return `${overLabel}: Dot ball — ${ball.bowler} tightens the screws, ${ball.batter} plays a ${ball.shot}.`;
  }
  return `${overLabel}: ${ball.runs} run${ball.runs === 1 ? '' : 's'}! ${ball.batter} works ${ball.bowler} with a ${ball.shot}.`;
}

export async function generateBallCommentary(ball: BallRecord): Promise<string> {
  const ballFact = {
    overBall: `${ball.over - 1}.${ball.ballInOver}`,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.runs,
    batterRuns: ball.batterRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    shot: ball.shot,
  };

  const llmText = await callLlm(
    [
      {
        role: 'system',
        content:
          'You are a crisp live cricket commentator. Write EXACTLY ONE punchy commentary line (max 24 words) using ONLY the provided ball JSON. Never invent scores, career stats, or players not in the JSON.',
      },
      {
        role: 'user',
        content: `Ball data: ${JSON.stringify(ballFact)}`,
      },
    ],
    { maxTokens: 70, temperature: 0.3, timeoutMs: 3500 }
  );

  if (llmText) {
    const clean = llmText.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
    if (clean.length > 8 && clean.length <= 220) {
      return clean;
    }
  }
  return buildDeterministicCommentary(ball);
}

export async function generateInningsSummary(
  matchId: string,
  cycle: number,
  scorecard: InningsScorecard,
  inningsBalls: BallRecord[]
): Promise<Omit<InningsSummary, 'id' | 'createdAt'>> {
  const topBatter = [...scorecard.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...scorecard.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

  const overTotals = new Map<number, number>();
  for (const b of inningsBalls) {
    overTotals.set(b.over, (overTotals.get(b.over) ?? 0) + b.runs);
  }
  const bestOver = [...overTotals.entries()].sort((a, b) => b[1] - a[1])[0];
  const totalFours = scorecard.batters.reduce((s, b) => s + b.fours, 0);
  const totalSixes = scorecard.batters.reduce((s, b) => s + b.sixes, 0);

  const deterministicHighlights: string[] = [
    topBatter
      ? `Top knock: ${topBatter.name} scored ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours}x4, ${topBatter.sixes}x6).`
      : `${scorecard.battingTeam.name} posted ${scorecard.runs}/${scorecard.wickets}.`,
    topBowler
      ? `Bowling spearhead: ${topBowler.name} returned ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (econ ${topBowler.economy}).`
      : `${scorecard.bowlingTeam.name} picked up ${scorecard.wickets} wickets.`,
    bestOver
      ? `Momentum over: Over ${bestOver[0]} yielded ${bestOver[1]} runs; innings featured ${totalFours} fours and ${totalSixes} sixes.`
      : `Innings run rate finished at ${scorecard.runRate} RPO.`,
  ];

  const groundedFacts = {
    team: scorecard.battingTeam.name,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    runRate: scorecard.runRate,
    topBatter: topBatter ? { name: topBatter.name, runs: topBatter.runs, balls: topBatter.balls } : null,
    topBowler: topBowler ? { name: topBowler.name, wickets: topBowler.wickets, runs: topBowler.runs } : null,
    bestOver: bestOver ? { over: bestOver[0], runs: bestOver[1] } : null,
    fours: totalFours,
    sixes: totalSixes,
  };

  let summaryText = `${scorecard.battingTeam.name} finished on ${scorecard.runs}/${scorecard.wickets} in ${scorecard.overs} overs (RR ${scorecard.runRate}).`;
  let highlights = deterministicHighlights;

  const llmJson = await callLlm(
    [
      {
        role: 'system',
        content:
          'Summarize this completed cricket innings using ONLY numbers in the JSON. Return strict JSON: {"summary":"1 sentence","highlights":["h1","h2","h3"]}. Exactly 3 highlights.',
      },
      { role: 'user', content: JSON.stringify(groundedFacts) },
    ],
    { maxTokens: 240, temperature: 0.2, timeoutMs: 5000 }
  );

  if (llmJson) {
    try {
      const match = llmJson.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { summary?: string; highlights?: string[] };
        if (
          typeof parsed.summary === 'string' &&
          Array.isArray(parsed.highlights) &&
          parsed.highlights.length === 3 &&
          parsed.highlights.every((h) => typeof h === 'string' && h.length > 5)
        ) {
          summaryText = parsed.summary;
          highlights = parsed.highlights;
        }
      }
    } catch {
      // Keep deterministic grounded highlights
    }
  }

  return {
    matchId,
    cycle,
    innings: scorecard.innings,
    battingTeam: scorecard.battingTeam.name,
    runs: scorecard.runs,
    wickets: scorecard.wickets,
    overs: scorecard.overs,
    summaryText,
    highlights,
  };
}
