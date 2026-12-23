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
      <section className="rounded-2xl border border-[#17553F] bg-gradient-to-br from-[#0F3D2E] via-[#144D38] to-[#0B2E22] p-6 text-white shadow-lg sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#A7F3D0] ring-1 ring-white/20">
          <Sparkles className="h-3.5 w-3.5 text-[#FCD34D]" aria-hidden="true" />
          Every Ball. Every Moment. Every Fan.
        </div>
        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
          Krikbuzz Live Match Centre
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#CDE8DA]">
          Sub-second WebSocket scoreboards with zero-gap reconnection replay, live over predictions,
          AI-moderated fan chat, and grounded Gemini match intelligence.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#F2B738] px-4 py-2.5 text-sm font-bold text-[#0F241B] transition hover:bg-[#E5A728]"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            Open Live Match Centre
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
          >
            Sign In / Join Predictions
          </button>
        </div>
      </section>

      {/* Active Matches */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#D99B16]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#0F3D2E]">Live Matches</h2>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-white" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-2xl border border-[#DCE6DF] bg-white p-5 shadow-xs transition hover:border-[#149A5B]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-600 ring-1 ring-rose-200">
                      <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                      {m.status}
                    </span>
                    <span className="font-mono-num text-xs text-[#4E685C]">
                      {m.format} · Seq #{m.lastSeq}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-lg font-bold text-[#0F3D2E]">{m.title}</h3>
                  <p className="text-xs text-[#4E685C]">{m.venue}</p>

                  <div className="mt-3 space-y-1 font-mono-num text-sm">
                    <div className="text-[#0F241B]">Innings 1: {m.innings1Score}</div>
                    {m.innings2Score && (
                      <div className="font-semibold text-[#149A5B]">Innings 2: {m.innings2Score}</div>
                    )}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[#149A5B]">{m.statusText}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('/')}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#149A5B]"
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
