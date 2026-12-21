export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export interface UserWithPassword extends User {
  passwordHash: string;
}

export type ExtraType = 'none' | 'wide' | 'noball' | 'bye' | 'legbye';
export type WicketType = 'none' | 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped';
export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface TeamInfo {
  code: string;
  name: string;
  color: string;
  players: string[];
  bowlers: string[];
}

export interface MatchRecord {
  id: string;
  title: string;
  venue: string;
  format: string;
  oversPerInnings: number;
  status: 'live' | 'completed' | 'upcoming';
  currentCycle: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  createdAt: string;
}

export interface BallRecord {
  id: string;
  matchId: string;
  cycle: number;
  seq: number;
  innings: 1 | 2;
  over: number; // 1-based over number
  ballInOver: number; // legal ball index within over (1..6), or current legal index for extras
  legalBallCount: number; // total legal balls in this innings
  batter: string;
  nonStriker: string;
  bowler: string;
  runs: number;
  batterRuns: number;
  extraRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: WicketType;
  dismissedPlayer: string | null;
  shot: string;
  commentary: string | null;
  createdAt: string;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissal: string;
  onStrike: boolean;
}

export interface BowlerStat {
  name: string;
  overs: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
  wides: number;
  noBalls: number;
  bowlingNow: boolean;
}

export interface PartnershipInfo {
  runs: number;
  balls: number;
  batter1: string;
  batter1Runs: number;
  batter2: string;
  batter2Runs: number;
}

export interface LastOverSummary {
  over: number;
  runs: number;
  wickets: number;
  balls: string[];
}

export interface InningsScorecard {
  innings: 1 | 2;
  battingTeam: TeamInfo;
  bowlingTeam: TeamInfo;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // e.g., "3.4"
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  batters: BatterStat[];
  bowlers: BowlerStat[];
  currentOverBalls: BallRecord[];
  partnership: PartnershipInfo | null;
  lastOverSummary: LastOverSummary | null;
  fallOfWickets: Array<{ wicket: number; score: number; over: string; batter: string }>;
  completed: boolean;
  target?: number;
  requiredRunRate?: number;
}

export interface MatchState {
  match: MatchRecord;
  cycle: number;
  currentInnings: 1 | 2;
  currentOver: number; // 1-based over currently in progress or about to start
  nextPredictableOver: { innings: 1 | 2; over: number } | null;
  statusText: string;
  matchComplete: boolean;
  winnerText: string | null;
  innings1: InningsScorecard;
  innings2: InningsScorecard | null;
  recentBalls: BallRecord[];
  lastSeq: number;
}

export interface PredictionRecord {
  id: string;
  matchId: string;
  cycle: number;
  userId: string;
  userName: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  status: 'pending' | 'scored';
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  userName: string;
  points: number;
  exactHits: number;
  closeHits: number;
  predictionsCount: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  cycle: number;
  innings: 1 | 2;
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  summaryText: string;
  highlights: string[];
  createdAt: string;
}
