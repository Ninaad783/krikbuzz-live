import {
  Activity,
  AlertTriangle,
  Database,
  RefreshCw,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, api } from '../api';
import { AdminStats, User } from '../types';
import { AdminControls } from './AdminControls';

interface AdminDashboardProps {
  user: User | null;
  token: string | null;
  onNavigate: (path: string) => void;
}

export function AdminDashboard({ user, token, onNavigate }: AdminDashboardProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await api.getAdminStats(token);
      setStats(data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin telemetry');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadStats();
    const timer = window.setInterval(() => void loadStats(), 3000);
    return () => window.clearInterval(timer);
  }, [loadStats]);

  if (!user || !token || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
        <Shield className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="mt-3 font-display text-lg font-bold text-white">Admin Access Required</h1>
        <p className="mt-1 text-xs text-slate-300">
          This dashboard and all `/api/admin/*` and `/simulate` endpoints are enforced for admin
          accounts on the server.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-slate-950"
          >
            Sign In as Admin
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200"
          >
            Back to Match
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-orange-400" />
          <h1 className="font-display text-xl font-bold text-white">Admin Match Operations</h1>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <AdminControls matchId="demo" token={token} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="h-48 animate-pulse rounded-2xl bg-slate-900" />
      ) : stats ? (
        <>
          {/* KPI Grid */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Connected Fans (WS)</span>
                <Wifi className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-white">
                {stats.health.connectedWsClients}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Pub/Sub: {stats.health.pubsubMode}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Stored Balls / Seq</span>
                <Activity className="h-4 w-4 text-sky-400" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-white">
                {stats.overview.totalBalls}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Simulator: {stats.simulator.paused ? 'Paused' : stats.simulator.running ? 'Running' : 'Stopped'} ({stats.simulator.intervalMs}ms)
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Predictions</span>
                <Users className="h-4 w-4 text-orange-400" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-white">
                {stats.overview.predictions.total}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {stats.overview.predictions.scored} scored · {stats.overview.predictions.pending} pending
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>System & AI Health</span>
                <Database className="h-4 w-4 text-violet-400" />
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-emerald-400 uppercase">
                {stats.health.status} · {stats.health.dbDialect}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                AI Provider: {stats.health.aiProvider}
              </div>
            </div>
          </div>

          {/* Chat Moderation & Recent Activity */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <AlertTriangle className="h-4 w-4 text-orange-400" />
                  Chat Moderation Telemetry
                </div>
                <span className="font-mono-num text-xs text-slate-400">
                  {stats.overview.chatMessages} persisted
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-950/70 p-2.5">
                  <div className="text-slate-400">Allowed</div>
                  <div className="font-mono-num text-base font-bold text-emerald-400">
                    {stats.moderation.allowed}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2.5">
                  <div className="text-slate-400">Blocked</div>
                  <div className="font-mono-num text-base font-bold text-rose-400">
                    {stats.moderation.blocked}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2.5">
                  <div className="text-slate-400">Spam</div>
                  <div className="font-mono-num text-base font-bold text-amber-400">
                    {stats.moderation.spamBlocked}
                  </div>
                </div>
              </div>

              {stats.moderation.recentBlocked.length > 0 && (
                <div className="mt-3 space-y-1.5 text-xs">
                  {stats.moderation.recentBlocked.map((b, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-rose-500/20 bg-rose-500/5 px-2.5 py-1.5 text-rose-200"
                    >
                      <strong>{b.userName}</strong>: {b.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4">
              <h2 className="font-display text-sm font-bold text-white">Recent Ball Activity</h2>
              <div className="mt-3 space-y-1.5 text-xs">
                {stats.recentBalls.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2"
                  >
                    <span className="font-mono-num text-slate-300">
                      #{b.seq} · Inn {b.innings} Ov {b.over - 1}.{b.ballInOver}
                    </span>
                    <span className="truncate px-2 text-slate-400">
                      {b.bowler} → {b.batter}
                    </span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      {b.isWicket ? 'W' : `${b.runs}r`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
