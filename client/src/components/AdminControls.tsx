import { Pause, Play, RotateCcw, Shield, Zap } from 'lucide-react';
import { useState } from 'react';
import { ApiError, api } from '../api';

interface AdminControlsProps {
  matchId: string;
  token: string;
}

const OUTCOMES = ['0', '1', '2', '4', '6', 'W', 'WD', 'NB'] as const;

export function AdminControls({ matchId, token }: AdminControlsProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function trigger(action: 'step' | 'pause' | 'resume' | 'reset', outcome?: string) {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await api.simulate(matchId, { action, outcome }, token);
      setStatusMsg(
        res.ball ? `Bowled seq #${res.ball.seq} (${res.ball.runs}r)` : `Simulator: ${res.status}`
      );
    } catch (err) {
      setStatusMsg(err instanceof ApiError ? err.message : 'Admin action failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
          <Shield className="h-4 w-4" aria-hidden="true" />
          <span>Admin Simulator Controls</span>
        </div>
        {statusMsg && <span className="font-mono-num text-[11px] text-amber-200">{statusMsg}</span>}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('step')}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Zap className="h-3 w-3" /> Step Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('pause')}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
        >
          <Pause className="h-3 w-3" /> Pause
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('resume')}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
        >
          <Play className="h-3 w-3" /> Resume
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('reset')}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-rose-300 hover:bg-slate-700"
        >
          <RotateCcw className="h-3 w-3" /> Reset Cycle
        </button>

        <span className="mx-1 text-slate-700">|</span>
        {OUTCOMES.map((code) => (
          <button
            key={code}
            type="button"
            disabled={busy}
            onClick={() => void trigger('step', code)}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-[11px] font-semibold text-slate-200 hover:border-amber-400"
          >
            {code}
          </button>
        ))}
      </div>
    </div>
  );
}
