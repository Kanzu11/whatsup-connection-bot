import { Check, Save, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Contact } from '../types';

interface MemorySidebarProps {
  contact: Contact | null;
  messageCount: number;
  saving: boolean;
  onSaveMemory: (profileSummary: string) => Promise<void>;
  onOpenSettings: () => void;
  onCloseMobile?: () => void;
}

export function MemorySidebar({
  contact,
  messageCount,
  saving,
  onSaveMemory,
  onOpenSettings,
  onCloseMobile,
}: MemorySidebarProps) {
  const [draft, setDraft] = useState(contact?.profileSummary ?? '');
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setDraft(contact?.profileSummary ?? '');
    setJustSaved(false);
  }, [contact?.id, contact?.profileSummary]);

  const isDirty = contact ? draft !== contact.profileSummary : false;

  const handleSave = async () => {
    if (!contact || !isDirty || saving) return;
    await onSaveMemory(draft);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  return (
    <aside className="glass-panel flex h-full w-full flex-col overflow-hidden rounded-[26px] xl:w-[320px] shrink-0">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-900/[0.06] px-5 py-4">
        <div>
          <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-slate-900">
            Memory & Context
          </h2>
          <p className="mt-0.5 text-[11.5px] text-slate-500">
            Auto-updated every 6 user messages
          </p>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close memory panel"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-white/70 xl:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        {contact ? (
          <>
            {/* Contact Snapshot */}
            <div className="glass-surface rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-slate-500">Phone</span>
                <span className="font-medium text-slate-800">{contact.phoneNumber}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span className="text-slate-500">Messages</span>
                <span className="font-medium text-slate-800">{messageCount}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span className="text-slate-500">Mode</span>
                <span
                  className={`font-semibold ${
                    contact.isAiPaused ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {contact.isAiPaused ? 'Human Takeover' : 'AI Active'}
                </span>
              </div>
            </div>

            {/* Editable Long-Term Memory */}
            <div className="flex flex-1 flex-col">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <label
                  htmlFor="profile-summary"
                  className="text-[12px] font-semibold uppercase tracking-[0.04em] text-slate-500"
                >
                  Long-Term Memory
                </label>
                {isDirty ? (
                  <span className="text-[11px] font-medium text-amber-700">Unsaved</span>
                ) : justSaved ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <Check className="h-3 w-3" />
                    Saved
                  </span>
                ) : null}
              </div>

              <textarea
                id="profile-summary"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (justSaved) setJustSaved(false);
                }}
                placeholder={
                  'Preferences, communication tone, personal details, mood, and explicit boundaries...\n\nThe AI automatically extracts new notes every 6 user messages, or you can edit manually here.'
                }
                className="glass-input min-h-[220px] flex-1 resize-none rounded-2xl p-3.5 text-[13px] leading-[1.55] text-slate-800 placeholder:text-slate-400 transition"
              />

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!isDirty || saving}
                className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13px] font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:bg-slate-300 disabled:text-slate-500 disabled:shadow-none"
              >
                {justSaved && !isDirty ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>{saving ? 'Saving...' : 'Save Memory'}</span>
                  </>
                )}
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-center text-[12.5px] text-slate-400">
            Select a contact to view or edit their long-term memory profile.
          </div>
        )}

        {/* Quick Link to Personality Settings Modal */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-surface mt-auto flex items-center justify-between rounded-2xl p-3.5 text-left transition hover:bg-white active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900/[0.06] text-slate-700">
              <SlidersHorizontal className="h-[17px] w-[17px]" />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-slate-900">
                Agent Personality
              </p>
              <p className="text-[11.5px] text-slate-500">
                System prompt, API URL & model
              </p>
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}
