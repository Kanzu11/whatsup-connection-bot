import {
  ArrowUp,
  ChevronLeft,
  Lock,
  Mic,
  PanelRight,
  Pause,
  Play,
  UserCheck,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import type { Contact, Message } from '../types';

interface ChatPanelProps {
  contact: Contact | null;
  messages: Message[];
  loadingMessages: boolean;
  togglingAi: boolean;
  sending: boolean;
  sendError: string | null;
  onToggleAi: () => void;
  onSendMessage: (content: string) => Promise<void>;
  onBackMobile: () => void;
  onToggleRightDrawer: () => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDayDivider(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) return 'Yesterday';

  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function isSameCalendarDay(a: string, b: string): boolean {
  const d1 = new Date(a);
  const d2 = new Date(b);
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

export function ChatPanel({
  contact,
  messages,
  loadingMessages,
  togglingAi,
  sending,
  sendError,
  onToggleAi,
  onSendMessage,
  onBackMobile,
  onToggleRightDrawer,
}: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, contact?.id]);

  useEffect(() => {
    setDraft('');
  }, [contact?.id]);

  if (!contact) {
    return (
      <section className="glass-panel flex h-full flex-1 flex-col items-center justify-center rounded-[26px] px-8 text-center">
        <div className="glass-surface flex h-14 w-14 items-center justify-center rounded-2xl text-slate-400">
          <UserCheck className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-[17px] font-semibold tracking-[-0.015em] text-slate-800">
          Select a conversation
        </h2>
        <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-slate-500">
          Choose a WhatsApp contact on the left to monitor autonomous replies, inspect memory, or take over manually.
        </p>
      </section>
    );
  }

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !contact.isAiPaused || sending) return;

    await onSendMessage(trimmed);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`;
    }
  };

  return (
    <section className="glass-panel flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-[26px]">
      {/* Sticky Frosted Header */}
      <header className="flex items-center justify-between gap-3 border-b border-slate-900/[0.06] bg-white/50 px-4 py-3.5 backdrop-blur-xl sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBackMobile}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-white/80 md:hidden"
            aria-label="Back to contacts"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-[15.5px] font-semibold tracking-[-0.015em] text-slate-900">
                {contact.name?.trim() || contact.phoneNumber}
              </h2>
              {contact.isAiPaused ? (
                <span className="hidden items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Human Takeover
                </span>
              ) : (
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 sm:inline-flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  AI Active
                </span>
              )}
            </div>
            <p className="truncate text-[12px] text-slate-500">{contact.phoneNumber}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleAi}
            disabled={togglingAi}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12.5px] font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
              contact.isAiPaused
                ? 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
                : 'border border-amber-500/35 bg-amber-500/14 text-amber-900 hover:bg-amber-500/22'
            }`}
          >
            {contact.isAiPaused ? (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Resume AI</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>Take Over</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleRightDrawer}
            title="Toggle Contact Memory"
            className="glass-surface flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-slate-900 xl:hidden"
          >
            <PanelRight className="h-[17px] w-[17px]" />
          </button>
        </div>
      </header>

      {/* Message Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        {loadingMessages ? (
          <div className="flex h-full items-center justify-center">
            <span className="glass-pill rounded-full px-4 py-2 text-[12.5px] font-medium text-slate-500">
              Loading conversation...
            </span>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center">
            <p className="glass-pill rounded-2xl px-4 py-2.5 text-[12.5px] text-slate-500">
              No messages in this thread yet.
            </p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-2.5">
            {messages.map((message, index) => {
              const prev = index > 0 ? messages[index - 1] : null;
              const showDayDivider =
                !prev || !isSameCalendarDay(prev.createdAt, message.createdAt);
              const isUser = message.sender === 'USER';
              const isAdmin = message.sender === 'ADMIN';

              return (
                <div key={message.id}>
                  {showDayDivider && (
                    <div className="my-3 flex justify-center">
                      <span className="rounded-full bg-slate-900/[0.05] px-3 py-1 text-[11px] font-medium text-slate-500">
                        {formatDayDivider(message.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    className={`flex flex-col ${isUser ? 'items-start' : 'items-end'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-[20px] px-4 py-2.5 text-[14px] leading-[1.45] sm:max-w-[72%] ${
                        isUser
                          ? 'rounded-bl-[6px] border border-white/90 bg-white/86 text-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.04)]'
                          : isAdmin
                            ? 'rounded-br-[6px] bg-slate-900 text-white shadow-[0_4px_14px_rgba(15,23,42,0.16)]'
                            : 'rounded-br-[6px] bg-ios-blue text-white shadow-[0_4px_14px_rgba(0,122,255,0.22)]'
                      }`}
                    >
                      {message.mediaType === 'AUDIO' && (
                        <div
                          className={`mb-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                            isUser
                              ? 'bg-slate-900/[0.06] text-slate-600'
                              : 'bg-white/20 text-white'
                          }`}
                        >
                          <Mic className="h-3 w-3" />
                          <span>Voice transcript</span>
                        </div>
                      )}
                      <p className="whitespace-pre-wrap break-words">{message.content}</p>
                    </div>

                    <div
                      className={`mt-1 flex items-center gap-1.5 px-1 text-[10.5px] font-medium text-slate-400 ${
                        isUser ? 'flex-row' : 'flex-row-reverse'
                      }`}
                    >
                      <span>{formatMessageTime(message.createdAt)}</span>
                      {!isUser && (
                        <>
                          <span>·</span>
                          <span className={isAdmin ? 'text-amber-700' : 'text-ios-blue'}>
                            {isAdmin ? 'You (Takeover)' : 'AI'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Bottom Composer */}
      <footer className="border-t border-slate-900/[0.06] bg-white/50 px-4 py-3 backdrop-blur-xl sm:px-5">
        {sendError && (
          <div className="mb-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-1.5 text-[12px] font-medium text-rose-700">
            {sendError}
          </div>
        )}

        {contact.isAiPaused ? (
          <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message on WhatsApp..."
              disabled={sending}
              className="glass-input max-h-32 min-h-[42px] flex-1 resize-none rounded-[22px] px-4 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 transition disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-ios-blue text-white shadow-sm transition hover:bg-ios-blueHover active:scale-95 disabled:bg-slate-300 disabled:shadow-none"
            >
              <ArrowUp className="h-[19px] w-[19px] stroke-[2.4]" />
            </button>
          </form>
        ) : (
          <div className="flex h-[42px] items-center justify-between gap-3 rounded-[22px] border border-slate-900/[0.06] bg-white/55 px-4 text-[12.5px] text-slate-500">
            <div className="flex min-w-0 items-center gap-2">
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">
                Autonomous AI is active. Switch to <strong className="font-semibold text-slate-700">Take Over</strong> to reply manually.
              </span>
            </div>
          </div>
        )}
      </footer>
    </section>
  );
}
