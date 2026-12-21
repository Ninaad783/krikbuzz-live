import {
  BallRecord,
  BatterStat,
  BowlerStat,
  ExtraType,
  InningsScorecard,
  MatchRecord,
  MatchState,
  PredictionBucket,
  TeamInfo,
  WicketType,
} from './types.js';

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  actualBucket: PredictionBucket;
  points: number;
} {
  const actualBucket = bucketForRuns(actualRuns);
  const order: PredictionBucket[] = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actualBucket));
  if (diff === 0) return { actualBucket, points: 10 };
  if (diff === 1) return { actualBucket, points: 3 };
  return { actualBucket, points: 0 };
}

export function computeInningsScorecard(
  innings: 1 | 2,
  battingTeam: TeamInfo,
  bowlingTeam: TeamInfo,
  balls: BallRecord[],
  oversPerInnings: number,
  target?: number
): InningsScorecard {
  const innBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const batterMap = new Map<string, BatterStat>();
  const batterOrder: string[] = [];
  const ensureBatter = (name: string): BatterStat => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
        dismissal: 'not out',
        onStrike: false,
      };
      batterMap.set(name, entry);
      batterOrder.push(name);
    }
    return entry;
  };

  const bowlerMap = new Map<string, BowlerStat>();
  const bowlerOrder: string[] = [];
  const ensureBowler = (name: string): BowlerStat => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = {
        name,
        overs: '0.0',
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        economy: 0,
        dots: 0,
        wides: 0,
        noBalls: 0,
        bowlingNow: false,
      };
      bowlerMap.set(name, entry);
      bowlerOrder.push(name);
    }
    return entry;
  };

  const fallOfWickets: Array<{ wicket: number; score: number; over: string; batter: string }> = [];

  for (const ball of innBalls) {
    runs += ball.runs;
    if (ball.isLegal) legalBalls += 1;

    if (ball.extraRuns > 0) {
      extras.total += ball.extraRuns;
      if (ball.extraType === 'wide') extras.wides += ball.extraRuns;
      else if (ball.extraType === 'noball') extras.noBalls += ball.extraRuns;
      else if (ball.extraType === 'bye') extras.byes += ball.extraRuns;
      else if (ball.extraType === 'legbye') extras.legByes += ball.extraRuns;
    }

    const batter = ensureBatter(ball.batter);
    ensureBatter(ball.nonStriker);
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += ball.batterRuns;
    if (ball.batterRuns === 4) batter.fours += 1;
    if (ball.batterRuns === 6) batter.sixes += 1;

    const bowler = ensureBowler(ball.bowler);
    if (ball.isLegal) bowler.legalBalls += 1;
    // Byes and leg byes are not charged to bowler runs
    const bowlerConceded =
      ball.extraType === 'bye' || ball.extraType === 'legbye' ? 0 : ball.runs;
    bowler.runs += bowlerConceded;
    if (ball.extraType === 'wide') bowler.wides += 1;
    if (ball.extraType === 'noball') bowler.noBalls += 1;
    if (ball.isLegal && ball.runs === 0 && !ball.isWicket) bowler.dots += 1;

    if (ball.isWicket) {
      wickets += 1;
      if (ball.wicketType !== 'runout') {
        bowler.wickets += 1;
      }
      const outName = ball.dismissedPlayer || ball.batter;
      const outBatter = ensureBatter(outName);
      outBatter.out = true;
      outBatter.dismissal =
        ball.wicketType === 'bowled'
          ? `b ${ball.bowler}`
          : ball.wicketType === 'lbw'
            ? `lbw b ${ball.bowler}`
            : ball.wicketType === 'stumped'
              ? `st wk b ${ball.bowler}`
              : ball.wicketType === 'runout'
                ? `run out`
                : `c fielder b ${ball.bowler}`;
      fallOfWickets.push({
        wicket: wickets,
        score: runs,
        over: formatOvers(legalBalls),
        batter: outName,
      });
    }
  }

  for (const b of batterMap.values()) {
    b.strikeRate = b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0;
  }
  for (const bw of bowlerMap.values()) {
    bw.overs = formatOvers(bw.legalBalls);
    bw.economy = bw.legalBalls > 0 ? Number(((bw.runs * 6) / bw.legalBalls).toFixed(2)) : 0;
  }

  const maxLegalBalls = oversPerInnings * 6;
  const chasedTarget = typeof target === 'number' && runs >= target;
  const completed = wickets >= 10 || legalBalls >= maxLegalBalls || chasedTarget;

  // Mark active striker & bowler if innings not complete
  if (!completed) {
    const activeLineup = getNextCreaseState(battingTeam, bowlingTeam, innBalls);
    const striker = batterMap.get(activeLineup.striker);
    if (striker) striker.onStrike = true;
    const activeBowler = bowlerMap.get(activeLineup.bowler);
    if (activeBowler) activeBowler.bowlingNow = true;
  }

  const currentOverIndex = Math.floor(legalBalls / 6) + 1;
  const currentOverBalls = completed
    ? innBalls.filter((b) => b.over === Math.max(1, Math.ceil(legalBalls / 6)))
    : innBalls.filter((b) => b.over === currentOverIndex);

  // Compute current/active partnership from balls since the last wicket
  let partnership: InningsScorecard['partnership'] = null;
  if (innBalls.length > 0) {
    let lastWicketIdx = -1;
    for (let i = innBalls.length - 1; i >= 0; i--) {
      if (innBalls[i].isWicket) {
        lastWicketIdx = i;
        break;
      }
    }
    const partnerBalls = innBalls.slice(lastWicketIdx + 1);
    const activeCrease = getNextCreaseState(battingTeam, bowlingTeam, innBalls);
    const b1 = activeCrease.striker;
    const b2 = activeCrease.nonStriker;
    let pRuns = 0;
    let pBalls = 0;
    let b1Runs = 0;
    let b2Runs = 0;
    for (const pb of partnerBalls) {
      pRuns += pb.runs;
      if (pb.extraType !== 'wide') pBalls += 1;
      if (pb.batter === b1) b1Runs += pb.batterRuns;
      else if (pb.batter === b2) b2Runs += pb.batterRuns;
    }
    partnership = {
      runs: pRuns,
      balls: pBalls,
      batter1: b1,
      batter1Runs: b1Runs,
      batter2: b2,
      batter2Runs: b2Runs,
    };
  }

  // Compute last completed over summary
  let lastOverSummary: InningsScorecard['lastOverSummary'] = null;
  const lastCompletedOverNum = completed
    ? Math.max(1, Math.ceil(legalBalls / 6))
    : Math.floor(legalBalls / 6);
  if (lastCompletedOverNum >= 1 && innBalls.some((b) => b.over === lastCompletedOverNum)) {
    const prevOverBalls = innBalls.filter((b) => b.over === lastCompletedOverNum);
    lastOverSummary = {
      over: lastCompletedOverNum,
      runs: prevOverBalls.reduce((s, b) => s + b.runs, 0),
      wickets: prevOverBalls.filter((b) => b.isWicket).length,
      balls: prevOverBalls.map((b) =>
        b.isWicket
          ? 'W'
          : b.extraType === 'wide'
            ? `${b.runs}wd`
            : b.extraType === 'noball'
              ? `${b.runs}nb`
              : b.extraType === 'bye'
                ? `${b.runs}b`
                : b.extraType === 'legbye'
                  ? `${b.runs}lb`
                  : String(b.runs)
      ),
    };
  }

  let requiredRunRate: number | undefined;
  if (typeof target === 'number' && !completed) {
    const remainingRuns = Math.max(0, target - runs);
    const remainingBalls = Math.max(0, maxLegalBalls - legalBalls);
    requiredRunRate = remainingBalls > 0 ? Number(((remainingRuns * 6) / remainingBalls).toFixed(2)) : 0;
  }

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
    extras,
    batters: batterOrder.map((n) => batterMap.get(n)!),
    bowlers: bowlerOrder.map((n) => bowlerMap.get(n)!),
    currentOverBalls,
    partnership,
    lastOverSummary,
    fallOfWickets,
    completed,
    target,
    requiredRunRate,
  };
}

export function getNextCreaseState(
  battingTeam: TeamInfo,
  bowlingTeam: TeamInfo,
  inningsBalls: BallRecord[]
): {
  striker: string;
  nonStriker: string;
  bowler: string;
  over: number;
  ballInOver: number;
  legalBalls: number;
  wickets: number;
} {
  let striker = battingTeam.players[0];
  let nonStriker = battingTeam.players[1];
  let nextBatterIdx = 2;
  let legalBalls = 0;
  let wickets = 0;

  for (const ball of inningsBalls) {
    striker = ball.batter;
    nonStriker = ball.nonStriker;
    if (ball.isLegal) legalBalls += 1;

    if (ball.isWicket) {
      wickets += 1;
      const incoming = battingTeam.players[nextBatterIdx] ?? `Batter ${nextBatterIdx + 1}`;
      nextBatterIdx += 1;
      if (ball.dismissedPlayer === nonStriker) {
        nonStriker = incoming;
      } else {
        striker = incoming;
      }
    }

    // Rotate strike on odd runs (except wides with 1 run, i.e., if batterRuns + bye/legbye is odd)
    const runSwaps =
      ball.extraType === 'wide'
        ? (ball.extraRuns - 1) % 2 === 1
        : ball.extraType === 'noball'
          ? ball.batterRuns % 2 === 1
          : ball.runs % 2 === 1;
    if (runSwaps) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // Rotate strike at end of over
    if (ball.isLegal && legalBalls % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const over = Math.floor(legalBalls / 6) + 1;
  const ballInOver = (legalBalls % 6) + 1;
  const bowler = bowlingTeam.bowlers[(over - 1) % bowlingTeam.bowlers.length];

  return { striker, nonStriker, bowler, over, ballInOver, legalBalls, wickets };
}

export function computeMatchState(match: MatchRecord, cycleBalls: BallRecord[]): MatchState {
  const inn1 = computeInningsScorecard(1, match.teamA, match.teamB, cycleBalls, match.oversPerInnings);
  const inn2Started = inn1.completed || cycleBalls.some((b) => b.innings === 2);
  const target = inn1.runs + 1;
  const inn2 = inn2Started
    ? computeInningsScorecard(2, match.teamB, match.teamA, cycleBalls, match.oversPerInnings, target)
    : null;

  const currentInnings: 1 | 2 = inn1.completed ? 2 : 1;
  const activeInn = currentInnings === 1 ? inn1 : inn2!;
  const matchComplete = Boolean(inn1.completed && inn2?.completed);

  let currentOver = Math.min(match.oversPerInnings, Math.floor(activeInn.legalBalls / 6) + 1);
  if (activeInn.completed) {
    currentOver = Math.max(1, Math.ceil(activeInn.legalBalls / 6));
  }

  // Next predictable over: first over in current or next innings with 0 balls bowled yet
  let nextPredictableOver: { innings: 1 | 2; over: number } | null = null;
  if (!matchComplete) {
    const activeInnBalls = cycleBalls.filter((b) => b.innings === currentInnings);
    const overHasStarted = activeInnBalls.some((b) => b.over === currentOver);
    if (!overHasStarted && !activeInn.completed) {
      nextPredictableOver = { innings: currentInnings, over: currentOver };
    } else if (currentOver < match.oversPerInnings && !activeInn.completed) {
      nextPredictableOver = { innings: currentInnings, over: currentOver + 1 };
    } else if (currentInnings === 1) {
      nextPredictableOver = { innings: 2, over: 1 };
    }
  }

  let winnerText: string | null = null;
  let statusText = `${activeInn.battingTeam.code} ${activeInn.runs}/${activeInn.wickets} (${activeInn.overs} ov)`;

  if (matchComplete && inn2) {
    if (inn2.runs >= target) {
      const wicketsLeft = 10 - inn2.wickets;
      winnerText = `${match.teamB.name} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
    } else if (inn2.runs === inn1.runs) {
      winnerText = 'Match Tied!';
    } else {
      const margin = inn1.runs - inn2.runs;
      winnerText = `${match.teamA.name} won by ${margin} run${margin === 1 ? '' : 's'}`;
    }
    statusText = winnerText;
  } else if (currentInnings === 2 && inn2) {
    const needed = Math.max(0, target - inn2.runs);
    const ballsLeft = Math.max(0, match.oversPerInnings * 6 - inn2.legalBalls);
    statusText = `${match.teamB.code} need ${needed} run${needed === 1 ? '' : 's'} in ${ballsLeft} ball${ballsLeft === 1 ? '' : 's'}`;
  }

  const lastSeq = cycleBalls.length > 0 ? cycleBalls[cycleBalls.length - 1].seq : 0;

  return {
    match,
    cycle: match.currentCycle,
    currentInnings,
    currentOver,
    nextPredictableOver,
    statusText,
    matchComplete,
    winnerText,
    innings1: inn1,
    innings2: inn2,
    recentBalls: cycleBalls.slice(-18).reverse(),
    lastSeq,
  };
}

export interface GeneratedOutcome {
  runs: number;
  batterRuns: number;
  extraRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType;
  shot: string;
}

const SHOT_BY_RUNS: Record<number, string[]> = {
  0: ['solid forward defense', 'left alone outside off', 'crisp punch straight to cover', 'beaten on the outside edge', 'yorker dug out'],
  1: ['tucked gently to mid-wicket', 'dabbed down to third man', 'pushed into the cover gap', 'worked off the pads to square leg'],
  2: ['driven nicely through extra cover', 'flicked wide of deep mid-wicket', 'cut fiercely past point'],
  3: ['timed through mid-off for three', 'placed delicately behind square'],
  4: ['piercing cover drive for FOUR', 'cracking pull shot past mid-wicket', 'upper-cut over backward point for FOUR', 'razor-sharp straight drive'],
  6: ['monstrous slog sweep into the stands', 'lofted straight six over long-on', 'flicked effortlessly over deep square leg for SIX', 'inside-out six over extra cover'],
};

const WICKET_TYPES: WicketType[] = ['caught', 'bowled', 'lbw', 'caught', 'stumped', 'runout'];

export function generateRealisticBallOutcome(forcedCode?: string): GeneratedOutcome {
  const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  if (forcedCode) {
    switch (forcedCode.toUpperCase()) {
      case 'W': {
        const wType = pick(WICKET_TYPES);
        return {
          runs: 0,
          batterRuns: 0,
          extraRuns: 0,
          extraType: 'none',
          isLegal: true,
          isWicket: true,
          wicketType: wType,
          shot: wType === 'bowled' ? 'clean bowled through the gate' : 'mistimed lofted shot',
        };
      }
      case 'WD':
        return {
          runs: 1,
          batterRuns: 0,
          extraRuns: 1,
          extraType: 'wide',
          isLegal: false,
          isWicket: false,
          wicketType: 'none',
          shot: 'straying down the leg side',
        };
      case 'NB':
        return {
          runs: 1,
          batterRuns: 0,
          extraRuns: 1,
          extraType: 'noball',
          isLegal: false,
          isWicket: false,
          wicketType: 'none',
          shot: 'overstepped front foot no-ball',
        };
      case 'B':
        return {
          runs: 1,
          batterRuns: 0,
          extraRuns: 1,
          extraType: 'bye',
          isLegal: true,
          isWicket: false,
          wicketType: 'none',
          shot: 'beaten past the keeper for a bye',
        };
      case 'LB':
        return {
          runs: 1,
          batterRuns: 0,
          extraRuns: 1,
          extraType: 'legbye',
          isLegal: true,
          isWicket: false,
          wicketType: 'none',
          shot: 'deflected off the pads for a leg-bye',
        };
      case '0':
      case '1':
      case '2':
      case '3':
      case '4':
      case '6': {
        const r = Number(forcedCode);
        return {
          runs: r,
          batterRuns: r,
          extraRuns: 0,
          extraType: 'none',
          isLegal: true,
          isWicket: false,
          wicketType: 'none',
          shot: pick(SHOT_BY_RUNS[r] ?? SHOT_BY_RUNS[1]),
        };
      }
    }
  }

  const roll = Math.random();
  if (roll < 0.04) {
    return generateRealisticBallOutcome('WD');
  }
  if (roll < 0.065) {
    return generateRealisticBallOutcome('NB');
  }
  if (roll < 0.085) {
    return generateRealisticBallOutcome('LB');
  }
  if (roll < 0.095) {
    return generateRealisticBallOutcome('B');
  }
  if (roll < 0.15) {
    return generateRealisticBallOutcome('W');
  }
  if (roll < 0.36) return generateRealisticBallOutcome('0');
  if (roll < 0.64) return generateRealisticBallOutcome('1');
  if (roll < 0.76) return generateRealisticBallOutcome('2');
  if (roll < 0.79) return generateRealisticBallOutcome('3');
  if (roll < 0.91) return generateRealisticBallOutcome('4');
  return generateRealisticBallOutcome('6');
}
