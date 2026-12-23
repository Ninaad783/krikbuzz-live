import { AlertTriangle, MessageSquare, Send } from 'lucide-react';
import { FormEvent, memo, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../api';
import { ChatMessage, User } from '../types';

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  onRequireAuth: () => void;
}

export const FanChatPanel = memo(function FanChatPanel({
  matchId,
  messages,
  user,
  token,
  onRequireAuth,
}: FanChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not send message');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Live Fan Chat"
      className="perf-card flex h-[360px] flex-col rounded-xl border border-[#DCE6DF] bg-white shadow-xs sm:h-[380px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3ECE6] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#149A5B]" aria-hidden="true" />
          <h3 className="font-display text-sm font-bold text-[#0F3D2E]">Fan Chat</h3>
        </div>
        <span className="text-[11px] font-medium text-[#5E7A6D]">AI Moderated · 5 msg / 10s</span>
      </div>

      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto bg-[#F8FBF9] p-3" aria-live="polite">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#5E7A6D]">
            Stadium chat is open! Cheer for your side.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-[#E3ECE6] bg-white px-3 py-2 text-xs shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#0F3D2E]">
                  {m.userName}
                  {m.userRole === 'admin' && (
                    <span className="ml-1.5 rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#92400E]">
                      Admin
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-[#5E7A6D]">
                  {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-1 break-words text-[#1C382B]">{m.text}</p>
            </div>
          ))
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-700"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="border-t border-[#E3ECE6] bg-white p-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Cheer, react, or banter…' : 'Sign in to join fan chat'}
            aria-label="Fan chat message"
            maxLength={400}
            className="min-w-0 flex-1 rounded-lg border border-[#C7D8CD] bg-[#F8FBF9] px-3 py-2 text-xs text-[#0F241B] placeholder-[#6B8276] focus:border-[#149A5B] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send chat message"
            className="inline-flex items-center justify-center rounded-lg bg-[#149A5B] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0F7E4A] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
});
