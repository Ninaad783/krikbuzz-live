import { ArrowRight, Radio, Sparkles, Trophy, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';

interface LandingMatchesPageProps {
  onNavigate: (path: string) => void;
}

export function LandingMatchesPage({ onNavigate }: LandingMatchesPageProps) {
  const [matches, setMatches] = useState<
    Array<{
      id: string;
      title: string;
      venue: string;
      format: string;
      status: string;
      statusText: string;
      lastSeq: number;
      innings1Score: string;
      innings2Score: string | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .getMatches()
      .then((res) => setMatches(res.matches))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-[#0d1829] to-emerald-950/30 p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Every Ball. Every Moment. Every Fan.
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
          Krikbuzz Live Match Centre
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
          Sub-second WebSocket scoreboards with zero-gap reconnection replay, live over predictions,
          AI-moderated fan chat, and grounded Gemini match intelligence.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            Open Live Match Centre
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            Sign In / Join Predictions
          </button>
        </div>
      </section>

      {/* Active Matches */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-orange-400" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-white">Live Matches</h2>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-slate-900" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-5 transition hover:border-emerald-500/40"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-300 ring-1 ring-rose-500/30">
                      <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                      {m.status}
                    </span>
                    <span className="font-mono-num text-xs text-slate-400">
                      {m.format} · Seq #{m.lastSeq}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-white">{m.title}</h3>
                  <p className="text-xs text-slate-400">{m.venue}</p>

                  <div className="mt-3 space-y-1 font-mono-num text-sm">
                    <div className="text-slate-200">Innings 1: {m.innings1Score}</div>
                    {m.innings2Score && (
                      <div className="text-emerald-300">Innings 2: {m.innings2Score}</div>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-medium text-emerald-400">{m.statusText}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 hover:text-slate-950"
                >
                  Watch Live Feed <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
