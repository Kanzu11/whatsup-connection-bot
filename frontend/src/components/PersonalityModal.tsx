import { Check, Save, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AgentConfig } from '../types';

interface PersonalityModalProps {
  open: boolean;
  config: AgentConfig | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (payload: {
    systemPrompt: string;
    aiApiUrl: string;
    aiModel: string;
  }) => Promise<void>;
}

export function PersonalityModal({
  open,
  config,
  loading,
  saving,
  error,
  onClose,
  onSave,
}: PersonalityModalProps) {
  const [systemPrompt, setSystemPrompt] = useState('');
  const [aiApiUrl, setAiApiUrl] = useState('');
  const [aiModel, setAiModel] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (open && config) {
      setSystemPrompt(config.systemPrompt);
      setAiApiUrl(config.aiApiUrl);
      setAiModel(config.aiModel);
      setSavedNotice(false);
    }
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({
      systemPrompt: systemPrompt.trim(),
      aiApiUrl: aiApiUrl.trim(),
      aiModel: aiModel.trim(),
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/25 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass-panel flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] bg-white/82"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-900/[0.06] px-6 py-4">
          <div>
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-slate-900">
              Agent Personality Settings
            </h2>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              Configure tone, boundaries, slang/emoji style, and Google Gemini / OpenAI-compatible provider.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-600 transition hover:bg-slate-900/[0.1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
          {error && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-2 text-[12.5px] font-medium text-rose-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex h-48 items-center justify-center text-[13px] text-slate-500">
              Loading agent configuration...
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="system-prompt"
                  className="mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.04em] text-slate-500"
                >
                  System Prompt
                </label>
                <textarea
                  id="system-prompt"
                  required
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  rows={10}
                  className="glass-input w-full resize-y rounded-2xl p-4 text-[13.5px] leading-[1.55] text-slate-800 placeholder:text-slate-400"
                  placeholder="Define the agent's conversational style, flirting tone, slang/emoji rules, and consent/boundaries..."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ai-api-url"
                    className="mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.04em] text-slate-500"
                  >
                    AI API URL
                  </label>
                  <input
                    id="ai-api-url"
                    type="url"
                    required
                    value={aiApiUrl}
                    onChange={(e) => setAiApiUrl(e.target.value)}
                    placeholder="https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
                    className="glass-input h-10 w-full rounded-xl px-3.5 text-[13px] text-slate-800"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ai-model"
                    className="mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.04em] text-slate-500"
                  >
                    AI Model
                  </label>
                  <input
                    id="ai-model"
                    type="text"
                    required
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="gemini-2.5-flash"
                    className="glass-input h-10 w-full rounded-xl px-3.5 text-[13px] text-slate-800"
                  />
                </div>
              </div>
            </>
          )}

          {/* Footer */}
          <div className="mt-2 flex items-center justify-end gap-2.5 border-t border-slate-900/[0.06] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-slate-600 transition hover:bg-slate-900/[0.05]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-ios-blue px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:bg-ios-blueHover active:scale-[0.99] disabled:opacity-60"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save Settings'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
