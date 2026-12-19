import { Mic, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Contact } from '../types';

type FilterMode = 'ALL' | 'AI' | 'TAKEOVER';

interface ContactSidebarProps {
  contacts: Contact[];
  selectedId: string | null;
  unreadCounts: Record<string, number>;
  isConnected: boolean;
  onSelect: (contactId: string) => void;
  onOpenSettings: () => void;
}

const AVATAR_TONES = [
  'bg-sky-500/15 text-sky-700 border-sky-500/20',
  'bg-emerald-500/15 text-emerald-700 border-emerald-500/20',
  'bg-amber-500/15 text-amber-800 border-amber-500/20',
  'bg-indigo-500/15 text-indigo-700 border-indigo-500/20',
  'bg-rose-500/15 text-rose-700 border-rose-500/20',
];

function getInitials(contact: Contact): string {
  const name = contact.name?.trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const digits = contact.phoneNumber.replace(/\D/g, '');
  return digits.slice(-2) || '??';
}

function getToneClass(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function formatShortTime(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function ContactSidebar({
  contacts,
  selectedId,
  unreadCounts,
  isConnected,
  onSelect,
  onOpenSettings,
}: ContactSidebarProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return contacts.filter((contact) => {
      if (filter === 'AI' && contact.isAiPaused) return false;
      if (filter === 'TAKEOVER' && !contact.isAiPaused) return false;
      if (!normalized) return true;
      const nameMatch = contact.name?.toLowerCase().includes(normalized) ?? false;
      const phoneMatch = contact.phoneNumber.toLowerCase().includes(normalized);
      return nameMatch || phoneMatch;
    });
  }, [contacts, query, filter]);

  const counts = useMemo(() => {
    const takeover = contacts.filter((c) => c.isAiPaused).length;
    return {
      all: contacts.length,
      ai: contacts.length - takeover,
      takeover,
    };
  }, [contacts]);

  return (
    <aside className="glass-panel flex h-full w-full flex-col overflow-hidden rounded-[26px] md:w-[320px] lg:w-[336px] shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-slate-900">
            Messages
          </h1>
          <div className="mt-0.5 flex items-center gap-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors ${
                isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
              }`}
            />
            <span className="text-[11px] font-medium text-slate-500">
              {isConnected ? 'Live sync active' : 'Reconnecting...'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Agent Personality Settings"
          className="glass-surface flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-slate-900 active:scale-95"
        >
          <SlidersHorizontal className="h-[17px] w-[17px]" />
        </button>
      </div>

      {/* Search */}
      <div className="px-4 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or phone..."
            className="glass-input h-9 w-full rounded-xl pl-9 pr-8 text-[13.5px] text-slate-800 placeholder:text-slate-400 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Segmented Control */}
        <div className="mt-2.5 grid grid-cols-3 rounded-xl bg-slate-900/[0.05] p-0.5">
          {(
            [
              { key: 'ALL', label: `All (${counts.all})` },
              { key: 'AI', label: `AI (${counts.ai})` },
              { key: 'TAKEOVER', label: `Manual (${counts.takeover})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-[10px] py-1.5 text-[11.5px] font-medium transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Contact List */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-3">
        {filteredContacts.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center px-6 text-center">
            <p className="text-[13.5px] font-medium text-slate-600">
              {contacts.length === 0 ? 'No conversations yet' : 'No matching contacts'}
            </p>
            <p className="mt-1 text-[12px] text-slate-400">
              {contacts.length === 0
                ? 'Incoming WhatsApp messages will appear here in real time.'
                : 'Try clearing your search or switching filters.'}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredContacts.map((contact) => {
              const isSelected = contact.id === selectedId;
              const unread = unreadCounts[contact.id] ?? 0;
              const lastMsg = contact.lastMessage;
              const previewText = lastMsg
                ? lastMsg.content
                : 'No messages yet';
              const timestamp = formatShortTime(lastMsg?.createdAt ?? contact.updatedAt);

              return (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => onSelect(contact.id)}
                  className={`group flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                    isSelected
                      ? 'bg-white/90 shadow-[0_4px_16px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/[0.06]'
                      : 'hover:bg-white/55'
                  }`}
                >
                  {/* Avatar with unread indicator */}
                  <div className="relative shrink-0 pt-0.5">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-full border text-[13.5px] font-semibold tracking-tight ${getToneClass(
                        contact.id
                      )}`}
                    >
                      {getInitials(contact)}
                    </div>
                    {unread > 0 && !isSelected && (
                      <span
                        title={`${unread} unread message${unread === 1 ? '' : 's'}`}
                        className="absolute -left-1 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-ios-blue ring-2 ring-white"
                      />
                    )}
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-slate-900">
                        {contact.name?.trim() || contact.phoneNumber}
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-slate-400">
                        {timestamp}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-1 truncate text-[12.5px] text-slate-500">
                        {lastMsg?.mediaType === 'AUDIO' && (
                          <Mic className="h-3 w-3 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate">{previewText}</span>
                      </p>
                      {unread > 0 && !isSelected && (
                        <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-ios-blue px-1.5 text-[10.5px] font-semibold text-white">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5">
                      {contact.isAiPaused ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                          Human Takeover
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          AI Active
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
