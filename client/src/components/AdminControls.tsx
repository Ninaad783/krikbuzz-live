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
    <div className="rounded-xl border border-[#F2B738]/60 bg-[#FFFBEB] p-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#92400E]">
          <Shield className="h-4 w-4 text-[#D99B16]" aria-hidden="true" />
          <span>Admin Simulator Controls</span>
        </div>
        {statusMsg && <span className="font-mono-num text-[11px] font-semibold text-[#92400E]">{statusMsg}</span>}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('step')}
          className="inline-flex items-center gap-1 rounded-lg bg-[#F2B738] px-2.5 py-1 text-xs font-bold text-[#0F241B] hover:bg-[#E5A728]"
        >
          <Zap className="h-3 w-3" /> Step Ball
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('pause')}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6DF] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F7EE]"
        >
          <Pause className="h-3 w-3" /> Pause
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('resume')}
          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6DF] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F7EE]"
        >
          <Play className="h-3 w-3" /> Resume
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void trigger('reset')}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
        >
          <RotateCcw className="h-3 w-3" /> Reset Cycle
        </button>

        <span className="mx-1 text-[#C7D8CD]">|</span>
        {OUTCOMES.map((code) => (
          <button
            key={code}
            type="button"
            disabled={busy}
            onClick={() => void trigger('step', code)}
            className="rounded border border-[#C7D8CD] bg-white px-2 py-1 font-mono-num text-[11px] font-bold text-[#0F3D2E] hover:border-[#149A5B] hover:bg-[#E6F7EE]"
          >
            {code}
          </button>
        ))}
      </div>
    </div>
  );
}
