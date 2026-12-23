import { Bot, Mic, MicOff, Send, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api';

interface AskMatchPanelProps {
  matchId: string;
  token: string | null;
}

interface QaTurn {
  id: string;
  question: string;
  answer: string;
  provider: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'Who is the best bowler so far?',
  'What is the current partnership?',
  'What happened in the last over?',
  'What is the current run rate?',
  "What's the weather in Mumbai?",
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AskMatchPanel({ matchId, token }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QaTurn[]>([]);
  const [listening, setListening] = useState(false);
  const [speakOut, setSpeakOut] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function toggleSpeakOut() {
    setSpeakOut((prev) => {
      const next = !prev;
      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  async function submitQuestion(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, trimmed, token);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: trimmed,
          answer: res.answer,
          provider: res.provider,
        },
        ...prev,
      ]);
      setQuestion('');

      if (speakOut && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.answer);
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to query match AI');
    } finally {
      setLoading(false);
    }
  }

  function handleForm(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(question);
  }

  function toggleVoice() {
    if (!speechSupported) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor =
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecognitionInstance>)
        .webkitSpeechRecognition;

    const rec = new Ctor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <section
      data-ask-ai-section
      aria-label="Ask the Match AI"
      className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/75 p-4 transition"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-white">Ask Krikbuzz AI</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            100% Data-Grounded
          </span>
          <button
            type="button"
            onClick={toggleSpeakOut}
            aria-pressed={speakOut}
            aria-label={speakOut ? 'Mute AI voice read-aloud' : 'Enable AI voice read-aloud'}
            title={speakOut ? 'AI voice ON — click to mute' : 'AI voice muted — click to enable'}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              speakOut
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {speakOut ? (
              <>
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Voice</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Muted</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void submitQuestion(s)}
            className="rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Input + Bonus Voice Mic */}
      <form onSubmit={handleForm} className="mt-3 flex gap-2">
        <input
          data-ask-ai-input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask any stat from this match…"
          aria-label="Ask a question about the match"
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoice}
          aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
          title={speechSupported ? 'Voice Ask the Match' : 'Voice input unsupported'}
          className={`inline-flex items-center justify-center rounded-lg px-2.5 py-2 text-xs transition ${
            listening
              ? 'animate-pulse bg-rose-500 text-white'
              : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
        <button
          type="submit"
          disabled={loading}
          aria-label="Ask AI"
          className="inline-flex items-center justify-center rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-2 text-xs text-rose-400">
          {error}
        </div>
      )}

      {/* Answers */}
      <div className="mt-3 max-h-[240px] space-y-2.5 overflow-y-auto" aria-live="polite">
        {loading && (
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Checking stored ball-by-ball records…
          </div>
        )}
        {history.map((turn) => (
          <div
            key={turn.id}
            className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs"
          >
            <div className="font-semibold text-emerald-300">Q: {turn.question}</div>
            <p className="mt-1 leading-relaxed text-slate-200">{turn.answer}</p>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
              <span
                className={`rounded px-1.5 py-0.5 font-medium ${
                  turn.provider === 'llm-verified'
                    ? 'bg-violet-500/15 text-violet-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {turn.provider === 'llm-verified' ? 'Gemini AI · Data-Verified' : turn.provider}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
