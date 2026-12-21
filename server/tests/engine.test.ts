import { describe, expect, it } from 'vitest';
import {
  bucketForRuns,
  calcRunRate,
  computeInningsScorecard,
  formatOvers,
  scorePrediction,
} from '../src/cricket/engine.js';
import { BallRecord } from '../src/cricket/types.js';
import { AUSTRALIA_TEAM, INDIA_TEAM } from '../src/db/schema.js';

function makeBall(overrides: Partial<BallRecord>): BallRecord {
  return {
    id: `b-${Math.random()}`,
    matchId: 'demo',
    cycle: 1,
    seq: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    legalBallCount: 1,
    batter: 'Rohit Sharma',
    nonStriker: 'Yashasvi Jaiswal',
    bowler: 'Mitchell Starc',
    runs: 0,
    batterRuns: 0,
    extraRuns: 0,
    extraType: 'none',
    isLegal: true,
    isWicket: false,
    wicketType: 'none',
    dismissedPlayer: null,
    shot: 'defense',
    commentary: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('Cricket Engine Unit Tests', () => {
  it('formats overs and run rate using legal balls only', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(calcRunRate(24, 12)).toBe(12);
    expect(calcRunRate(15, 9)).toBe(10);
  });

  it('computes scorecard accurately across wides, no-balls, boundaries, and wickets', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, runs: 4, batterRuns: 4, legalBallCount: 1 }),
      makeBall({
        seq: 2,
        runs: 1,
        extraRuns: 1,
        extraType: 'wide',
        isLegal: false,
        legalBallCount: 1,
      }),
      makeBall({ seq: 3, runs: 6, batterRuns: 6, legalBallCount: 2 }),
      makeBall({
        seq: 4,
        runs: 0,
        isWicket: true,
        wicketType: 'bowled',
        dismissedPlayer: 'Rohit Sharma',
        legalBallCount: 3,
      }),
    ];

    const card = computeInningsScorecard(1, INDIA_TEAM, AUSTRALIA_TEAM, balls, 6);
    expect(card.runs).toBe(11);
    expect(card.wickets).toBe(1);
    expect(card.legalBalls).toBe(3);
    expect(card.overs).toBe('0.3');
    expect(card.runRate).toBe(22);
    expect(card.extras.wides).toBe(1);
    expect(card.batters[0].runs).toBe(10);
    expect(card.batters[0].balls).toBe(3); // wide does not add ball faced
    expect(card.batters[0].out).toBe(true);
    expect(card.bowlers[0].wickets).toBe(1);
    expect(card.bowlers[0].runs).toBe(11);
  });

  it('scores over run buckets accurately (+10 exact, +3 adjacent, 0 miss)', () => {
    expect(bucketForRuns(0)).toBe('0-5');
    expect(bucketForRuns(5)).toBe('0-5');
    expect(bucketForRuns(6)).toBe('6-10');
    expect(bucketForRuns(10)).toBe('6-10');
    expect(bucketForRuns(11)).toBe('11+');

    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10 });
    expect(scorePrediction('0-5', 8)).toEqual({ actualBucket: '6-10', points: 3 });
    expect(scorePrediction('0-5', 14)).toEqual({ actualBucket: '11+', points: 0 });
    expect(scorePrediction('6-10', 14)).toEqual({ actualBucket: '11+', points: 3 });
    expect(scorePrediction('11+', 2)).toEqual({ actualBucket: '0-5', points: 0 });
  });

  it('computes active partnership, last over summary, and excludes byes/leg-byes from bowler runs', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 1, ballInOver: 1, runs: 4, batterRuns: 4, legalBallCount: 1 }),
      makeBall({ seq: 2, over: 1, ballInOver: 2, runs: 1, batterRuns: 0, extraRuns: 1, extraType: 'legbye', legalBallCount: 2 }),
      makeBall({ seq: 3, over: 1, ballInOver: 3, runs: 2, batterRuns: 2, legalBallCount: 3 }),
      makeBall({ seq: 4, over: 1, ballInOver: 4, runs: 0, isWicket: true, wicketType: 'bowled', dismissedPlayer: 'Rohit Sharma', legalBallCount: 4 }),
      makeBall({ seq: 5, over: 1, ballInOver: 5, batter: 'Virat Kohli', nonStriker: 'Yashasvi Jaiswal', runs: 6, batterRuns: 6, legalBallCount: 5 }),
      makeBall({ seq: 6, over: 1, ballInOver: 6, batter: 'Virat Kohli', nonStriker: 'Yashasvi Jaiswal', runs: 1, batterRuns: 1, legalBallCount: 6 }),
    ];

    const card = computeInningsScorecard(1, INDIA_TEAM, AUSTRALIA_TEAM, balls, 6);
    expect(card.runs).toBe(14);
    expect(card.overs).toBe('1.0');
    expect(card.extras.legByes).toBe(1);
    expect(card.bowlers[0].runs).toBe(13); // 1 leg-bye not charged to bowler
    expect(card.partnership).toMatchObject({ runs: 7, balls: 2 });
    expect(card.lastOverSummary).toMatchObject({ over: 1, runs: 14, wickets: 1 });
  });
});
