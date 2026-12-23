import {
  Activity,
  Bot,
  ClipboardList,
  MessageSquare,
  RefreshCw,
  Target,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, buildWsUrl, WsInboundEvent } from './api';
import { AdminControls } from './components/AdminControls';
import { AdminDashboard } from './components/AdminDashboard';
import { AskMatchPanel } from './components/AskMatchPanel';
import { AuthModal } from './components/AuthModal';
import { AuthPage } from './components/AuthPage';
import { BallFeed } from './components/BallFeed';
import { FanChatPanel } from './components/FanChatPanel';
import { Header } from './components/Header';
import { LandingMatchesPage } from './components/LandingMatchesPage';
import { NotFoundPage } from './components/NotFoundPage';
import { PredictionsPanel } from './components/PredictionsPanel';
import { ProfilePage } from './components/ProfilePage';
import { ScorecardView } from './components/ScorecardView';
import { Scoreboard } from './components/Scoreboard';
import {
  clearAuthSession,
  loadAuthSession,
  loadOfflineMatchState,
  saveAuthSession,
  saveOfflineMatchState,
} from './offline';
import {
  enableWicketNotifications,
  registerServiceWorker,
  showWicketAlert,
} from './push';
import {
  BallRecord,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchState,
  PredictionRecord,
  User,
} from './types';

const MATCH_ID = 'demo';

type MobileTab = 'feed' | 'scorecard' | 'predict' | 'chat' | 'ask';

export function App() {
  const savedAuth = loadAuthSession<User>();
  const [token, setToken] = useState<string | null>(savedAuth?.token ?? null);
  const [user, setUser] = useState<User | null>(savedAuth?.user ?? null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [matchState, setMatchState] = useState<MatchState | null>(() => {
    return loadOfflineMatchState(MATCH_ID)?.state ?? null;
  });
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [wsStatus, setWsStatus] = useState<'connected' | 'connecting' | 'offline'>('connecting');
  const [latestEventBanner, setLatestEventBanner] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('feed');
  const [desktopTab, setDesktopTab] = useState<'feed' | 'scorecard' | 'predict'>('feed');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );
  const [aiProvider, setAiProvider] = useState<string>('deterministic');
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setCurrentPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const lastSeqRef = useRef<number>(0);
  const notificationsRef = useRef(notificationsEnabled);
  notificationsRef.current = notificationsEnabled;
  const refreshTimerRef = useRef<number | null>(null);

  const refreshMatchState = useCallback(async () => {
    try {
      const state = await api.getMatchState(MATCH_ID);
      setMatchState(state);
      setBalls((prev) => {
        const commentaryById = new Map(
          prev.filter((b) => b.commentary).map((b) => [b.id, b.commentary])
        );
        return state.recentBalls.map((b) => ({
          ...b,
          commentary: b.commentary ?? commentaryById.get(b.id) ?? null,
        }));
      });
      setSummaries(state.summaries ?? []);
      lastSeqRef.current = Math.max(lastSeqRef.current, state.lastSeq);
      saveOfflineMatchState(MATCH_ID, state);
      setLoadError(null);
    } catch {
      const cached = loadOfflineMatchState(MATCH_ID);
      if (cached) {
        setMatchState(cached.state);
        setBalls(cached.state.recentBalls);
        setSummaries(cached.state.summaries ?? []);
      } else {
        setLoadError('Unable to connect to Krikbuzz Live server.');
      }
    }
  }, []);

  const scheduleMatchStateRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      void refreshMatchState();
    }, 120);
  }, [refreshMatchState]);

  const refreshPredictionsAndBoard = useCallback(
    async (activeToken: string | null) => {
      try {
        const [{ leaderboard: lb }] = await Promise.all([api.getLeaderboard(MATCH_ID)]);
        setLeaderboard(lb);
        if (activeToken) {
          const { predictions } = await api.getMyPredictions(MATCH_ID, activeToken);
          setMyPredictions(predictions);
        } else {
          setMyPredictions([]);
        }
      } catch {
        // Ignore when offline
      }
    },
    []
  );

  // Initial load + Service Worker registration
  useEffect(() => {
    void registerServiceWorker();

    async function init() {
      setLoading(true);
      await refreshMatchState();
      try {
        const [healthRes, lbRes, chatRes] = await Promise.all([
          api.getHealth(),
          api.getLeaderboard(MATCH_ID),
          api.getChat(MATCH_ID),
        ]);
        setAiProvider(healthRes.aiProvider);
        setLeaderboard(lbRes.leaderboard);
        setChatMessages(chatRes.messages);
        if (token) {
          const { predictions } = await api.getMyPredictions(MATCH_ID, token);
          setMyPredictions(predictions);
        }
      } catch {
        // Offline fallback already loaded
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [refreshMatchState, token]);

  // Online / Offline listeners
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void refreshMatchState();
    };
    const onOffline = () => {
      setIsOnline(false);
      setWsStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshMatchState]);

  // WebSocket hub connection with automatic reconnect + ?since=<lastSeq> replay
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let closedByCleanup = false;
    let attempt = 0;

    function connect() {
      if (closedByCleanup) return;
      if (!navigator.onLine) {
        setWsStatus('offline');
        return;
      }

      setWsStatus('connecting');
      ws = new WebSocket(buildWsUrl(MATCH_ID, lastSeqRef.current));

      ws.onopen = () => {
        attempt = 0;
        setWsStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as WsInboundEvent;
          if (data.type === 'ball') {
            lastSeqRef.current = Math.max(lastSeqRef.current, data.seq);
            setBalls((prev) => {
              if (prev.some((b) => b.seq === data.seq)) return prev;
              return [data, ...prev].slice(0, 36);
            });

            if (data.isWicket) {
              setLatestEventBanner(`WICKET! ${data.dismissedPlayer || data.batter}`);
              if (notificationsRef.current) {
                void showWicketAlert(data, `${data.bowler} strikes`);
              }
            } else if (data.batterRuns === 6) {
              setLatestEventBanner(`MAXIMUM SIX! ${data.batter}`);
            } else if (data.batterRuns === 4) {
              setLatestEventBanner(`FOUR! ${data.batter}`);
            } else {
              setLatestEventBanner(null);
            }

            scheduleMatchStateRefresh();
          } else if (data.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) => (b.id === data.ballId ? { ...b, commentary: data.commentary } : b))
            );
          } else if (data.type === 'chat') {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === data.message.id)) return prev;
              return [...prev, data.message].slice(-80);
            });
          } else if (data.type === 'prediction_scored') {
            void refreshPredictionsAndBoard(token);
          } else if (data.type === 'innings_summary') {
            setSummaries((prev) => {
              if (prev.some((s) => s.innings === data.summary.innings && s.cycle === data.summary.cycle)) {
                return prev;
              }
              return [...prev, data.summary];
            });
          } else if (data.type === 'cycle_reset') {
            setLatestEventBanner('New Match Starting!');
            void refreshMatchState();
            void refreshPredictionsAndBoard(token);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (closedByCleanup) return;
        setWsStatus('offline');
        const delay = Math.min(8000, 1000 * Math.pow(2, attempt++));
        reconnectTimer = window.setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      ws?.close();
    };
  }, [refreshMatchState, scheduleMatchStateRefresh, refreshPredictionsAndBoard, token]);

  const handleToggleNotifications = useCallback(async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const res = await enableWicketNotifications(MATCH_ID, token);
    if (res.ok) {
      setNotificationsEnabled(true);
    } else if (res.reason) {
      alert(res.reason);
    }
  }, [notificationsEnabled, token]);

  const handleAuthSuccess = useCallback(
    (newToken: string, newUser: User) => {
      setToken(newToken);
      setUser(newUser);
      saveAuthSession(newToken, newUser);
      void refreshPredictionsAndBoard(newToken);
    },
    [refreshPredictionsAndBoard]
  );

  const handleLogout = useCallback(() => {
    setToken(null);
    setUser(null);
    setMyPredictions([]);
    clearAuthSession();
  }, []);

  const handleFocusAi = useCallback(() => {
    if (currentPath !== '/') {
      navigate('/');
    }
    setMobileTab('ask');
    window.setTimeout(() => {
      const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-ask-ai-section]'));
      const visibleSection = sections.find((el) => el.offsetParent !== null);
      visibleSection?.scrollIntoView({ behavior: 'smooth', block: 'center' });

      const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('[data-ask-ai-input]'));
      const visibleInput = inputs.find((el) => el.offsetParent !== null);
      visibleInput?.focus();
    }, 80);
  }, [currentPath, navigate]);

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);

  return (
    <div className="min-h-screen bg-[#F4F8F5] text-[#0F241B]">
      <Header
        currentPath={currentPath}
        onNavigate={navigate}
        wsStatus={wsStatus}
        isOnline={isOnline}
        aiProvider={aiProvider}
        onFocusAi={handleFocusAi}
        notificationsEnabled={notificationsEnabled}
        onToggleNotifications={() => void handleToggleNotifications()}
        user={user}
        onOpenAuth={openAuthModal}
        onLogout={handleLogout}
      />

      {/* Offline Banner (PWA Bonus) */}
      {!isOnline && (
        <div
          role="status"
          className="border-b border-amber-300 bg-[#FEF3C7] px-4 py-2 text-center text-xs text-[#92400E]"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            You are offline — showing the last cached scorecard. Missed balls will sync automatically when you reconnect.
          </span>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3 pb-20 pt-4 sm:px-6 lg:pb-8">
        {currentPath === '/matches' ? (
          <LandingMatchesPage onNavigate={navigate} />
        ) : currentPath === '/login' ? (
          <AuthPage mode="login" onSuccess={handleAuthSuccess} onNavigate={navigate} />
        ) : currentPath === '/signup' ? (
          <AuthPage mode="signup" onSuccess={handleAuthSuccess} onNavigate={navigate} />
        ) : currentPath === '/profile' ? (
          <ProfilePage
            user={user}
            predictions={myPredictions}
            onLogout={handleLogout}
            onNavigate={navigate}
          />
        ) : currentPath === '/admin' ? (
          <AdminDashboard user={user} token={token} onNavigate={navigate} />
        ) : currentPath !== '/' ? (
          <NotFoundPage onNavigate={navigate} />
        ) : loading && !matchState ? (
          <div className="space-y-4">
            <div className="h-48 animate-pulse rounded-2xl bg-[#E4EDE7]" />
            <div className="h-64 animate-pulse rounded-2xl bg-white" />
          </div>
        ) : loadError && !matchState ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <p className="text-sm font-medium text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => void refreshMatchState()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#149A5B] px-4 py-2 text-xs font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        ) : matchState ? (
          <div className="space-y-4">
            {user?.role === 'admin' && token && (
              <AdminControls matchId={MATCH_ID} token={token} />
            )}

            <Scoreboard state={matchState} latestEventBanner={latestEventBanner} />

            {/* Desktop 2-Column Layout */}
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7 xl:col-span-8">
                {/* Desktop Tabs */}
                <div
                  role="tablist"
                  aria-label="Match views"
                  className="hidden gap-1.5 rounded-xl border border-[#DCE6DF] bg-white p-1 shadow-xs lg:flex"
                >
                  {(
                    [
                      { id: 'feed', label: 'Ball-by-Ball', icon: Activity },
                      { id: 'scorecard', label: 'Full Scorecard', icon: ClipboardList },
                      { id: 'predict', label: 'Predictions & Leaderboard', icon: Target },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = desktopTab === t.id;
                    return (
                      <button
                        key={t.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setDesktopTab(t.id)}
                        className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#149A5B] text-white shadow-xs'
                            : 'text-[#4E685C] hover:bg-[#E6F7EE] hover:text-[#0F3D2E]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {/* Desktop View */}
                <div className="hidden lg:block">
                  {desktopTab === 'feed' && <BallFeed balls={balls} />}
                  {desktopTab === 'scorecard' && (
                    <ScorecardView state={matchState} summaries={summaries} />
                  )}
                  {desktopTab === 'predict' && (
                    <PredictionsPanel
                      matchId={MATCH_ID}
                      state={matchState}
                      user={user}
                      token={token}
                      myPredictions={myPredictions}
                      leaderboard={leaderboard}
                      onPredicted={(pred) => setMyPredictions((prev) => [...prev, pred])}
                      onRequireAuth={() => setAuthModalOpen(true)}
                    />
                  )}
                </div>

                {/* Mobile Active Tab View */}
                <div className="lg:hidden">
                  {mobileTab === 'feed' && <BallFeed balls={balls} />}
                  {mobileTab === 'scorecard' && (
                    <ScorecardView state={matchState} summaries={summaries} />
                  )}
                  {mobileTab === 'predict' && (
                    <PredictionsPanel
                      matchId={MATCH_ID}
                      state={matchState}
                      user={user}
                      token={token}
                      myPredictions={myPredictions}
                      leaderboard={leaderboard}
                      onPredicted={(pred) => setMyPredictions((prev) => [...prev, pred])}
                      onRequireAuth={() => setAuthModalOpen(true)}
                    />
                  )}
                  {mobileTab === 'chat' && (
                    <FanChatPanel
                      matchId={MATCH_ID}
                      messages={chatMessages}
                      user={user}
                      token={token}
                      onRequireAuth={() => setAuthModalOpen(true)}
                    />
                  )}
                  {mobileTab === 'ask' && <AskMatchPanel matchId={MATCH_ID} token={token} />}
                </div>
              </div>

              {/* Desktop Right Rail: Ask AI + Live Fan Chat */}
              <div className="hidden space-y-4 lg:col-span-5 lg:block xl:col-span-4">
                <AskMatchPanel matchId={MATCH_ID} token={token} />
                <FanChatPanel
                  matchId={MATCH_ID}
                  messages={chatMessages}
                  user={user}
                  token={token}
                  onRequireAuth={() => setAuthModalOpen(true)}
                />
              </div>
            </div>
          </div>
        ) : null}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#DCE6DF] bg-white/98 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {(
            [
              { id: 'feed', label: 'Feed', icon: Activity },
              { id: 'scorecard', label: 'Card', icon: ClipboardList },
              { id: 'predict', label: 'Predict', icon: Target },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'ask', label: 'Ask AI', icon: Bot },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMobileTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                  active ? 'text-[#149A5B]' : 'text-[#5A7568] hover:text-[#0F3D2E]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default App;
