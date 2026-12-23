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
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <Shield className="mx-auto h-10 w-10 text-rose-600" />
        <h1 className="mt-3 font-display text-lg font-bold text-[#0F241B]">Admin Access Required</h1>
        <p className="mt-1 text-xs text-[#4E685C]">
          This dashboard and all `/api/admin/*` and `/simulate` endpoints are enforced for admin
          accounts on the server.
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="rounded-xl bg-[#F2B738] px-4 py-2 text-xs font-bold text-[#0F241B]"
          >
            Sign In as Admin
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="rounded-xl border border-[#DCE6DF] bg-white px-4 py-2 text-xs font-semibold text-[#0F3D2E]"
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
          <Shield className="h-5 w-5 text-[#D99B16]" />
          <h1 className="font-display text-xl font-bold text-[#0F3D2E]">Admin Match Operations</h1>
        </div>
        <button
          type="button"
          onClick={() => void loadStats()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE6DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F3D2E] hover:bg-[#E6F7EE]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <AdminControls matchId="demo" token={token} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="h-48 animate-pulse rounded-2xl bg-white" />
      ) : stats ? (
        <>
          {/* KPI Grid */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-[#4E685C]">
                <span>Connected Fans (WS)</span>
                <Wifi className="h-4 w-4 text-[#149A5B]" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#0F3D2E]">
                {stats.health.connectedWsClients}
              </div>
              <div className="mt-1 text-[11px] text-[#5E7A6D]">
                Pub/Sub: {stats.health.pubsubMode}
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-[#4E685C]">
                <span>Stored Balls / Seq</span>
                <Activity className="h-4 w-4 text-[#149A5B]" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#0F3D2E]">
                {stats.overview.totalBalls}
              </div>
              <div className="mt-1 text-[11px] text-[#5E7A6D]">
                Simulator: {stats.simulator.paused ? 'Paused' : stats.simulator.running ? 'Running' : 'Stopped'} ({stats.simulator.intervalMs}ms)
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-[#4E685C]">
                <span>Predictions</span>
                <Users className="h-4 w-4 text-[#D99B16]" />
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[#0F3D2E]">
                {stats.overview.predictions.total}
              </div>
              <div className="mt-1 text-[11px] text-[#5E7A6D]">
                {stats.overview.predictions.scored} scored · {stats.overview.predictions.pending} pending
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-medium text-[#4E685C]">
                <span>System & AI Health</span>
                <Database className="h-4 w-4 text-[#149A5B]" />
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[#149A5B] uppercase">
                {stats.health.status} · {stats.health.dbDialect}
              </div>
              <div className="mt-1 text-[11px] text-[#5E7A6D]">
                AI Provider: {stats.health.aiProvider}
              </div>
            </div>
          </div>

          {/* Chat Moderation & Recent Activity */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F3D2E]">
                  <AlertTriangle className="h-4 w-4 text-[#D99B16]" />
                  Chat Moderation Telemetry
                </div>
                <span className="font-mono-num text-xs text-[#4E685C]">
                  {stats.overview.chatMessages} persisted
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-[#E6F7EE] p-2.5">
                  <div className="text-[#355245]">Allowed</div>
                  <div className="font-mono-num text-base font-bold text-[#0F6E42]">
                    {stats.moderation.allowed}
                  </div>
                </div>
                <div className="rounded-lg bg-rose-50 p-2.5">
                  <div className="text-rose-700">Blocked</div>
                  <div className="font-mono-num text-base font-bold text-rose-700">
                    {stats.moderation.blocked}
                  </div>
                </div>
                <div className="rounded-lg bg-[#FEF7E0] p-2.5">
                  <div className="text-[#92400E]">Spam</div>
                  <div className="font-mono-num text-base font-bold text-[#92400E]">
                    {stats.moderation.spamBlocked}
                  </div>
                </div>
              </div>

              {stats.moderation.recentBlocked.length > 0 && (
                <div className="mt-3 space-y-1.5 text-xs">
                  {stats.moderation.recentBlocked.map((b, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-rose-700"
                    >
                      <strong>{b.userName}</strong>: {b.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#DCE6DF] bg-white p-4 shadow-xs">
              <h2 className="font-display text-sm font-bold text-[#0F3D2E]">Recent Ball Activity</h2>
              <div className="mt-3 space-y-1.5 text-xs">
                {stats.recentBalls.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg border border-[#E3ECE6] bg-[#F8FBF9] px-3 py-2"
                  >
                    <span className="font-mono-num text-[#355245]">
                      #{b.seq} · Inn {b.innings} Ov {b.over - 1}.{b.ballInOver}
                    </span>
                    <span className="truncate px-2 text-[#4E685C]">
                      {b.bowler} → {b.batter}
                    </span>
                    <span className="font-mono-num font-bold text-[#149A5B]">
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
