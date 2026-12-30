import { useState, useRef, useEffect } from 'react';
import { Bot, Send, ArrowDownLeft, X, Loader2 } from 'lucide-react';
import type { AIAssistantDraft, AIAssistantMessage } from '../types';
import { CAMPUS_BUILDINGS, CATEGORY_META } from '../data/campusData';

interface AIAssistantPanelProps {
  onApplyDraft: (draft: AIAssistantDraft) => void;
  onClose?: () => void;
  compact?: boolean;
}

const STARTER_PROMPTS = [
  'The projector in CALC 204 keeps cutting out',
  'A pipe is leaking in Casford washroom',
  'Wi-Fi stops working on Sam Jonah Library 2nd floor',
];

export function AIAssistantPanel({ onApplyDraft, onClose, compact = false }: AIAssistantPanelProps) {
  const [messages, setMessages] = useState<AIAssistantMessage[]>([
    {
      role: 'assistant',
      content:
        'Describe the campus problem in your own words — even roughly. I will ask a quick follow-up if needed and prepare a clear maintenance report you can apply with one click.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const nextMessages: AIAssistantMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const response = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || 'Could not reach the reporting assistant.');
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: data.reply || 'Here is what I drafted for your report.',
            draft: data.readyToApply && data.draft ? data.draft : null,
          },
        ]);
      }
    } catch {
      setError('Network error reaching the AI reporting assistant. You can still complete the form manually.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden ${
        compact ? 'h-[480px]' : 'h-[560px]'
      }`}
    >
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 leading-tight">
              AI Reporting Assistant
            </h3>
            <p className="text-[11px] text-slate-500">Drafts clear tickets from plain descriptions</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI reporting assistant"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-800 border border-slate-200/70'
              }`}
            >
              {msg.content}
            </div>

            {msg.draft && (
              <div className="mt-2 w-full max-w-[95%] p-3.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs space-y-2">
                <p className="font-bold text-slate-900 text-sm">{msg.draft.title}</p>
                <p className="text-slate-600 leading-relaxed">{msg.draft.description}</p>
                <p className="text-slate-500">
                  {CATEGORY_META[msg.draft.category]?.shortLabel || msg.draft.category} ·{' '}
                  {CAMPUS_BUILDINGS.find((b) => b.id === msg.draft!.buildingId)?.name || msg.draft.buildingId}{' '}
                  · {msg.draft.room} · <span className="capitalize">{msg.draft.priority}</span>
                </p>
                <button
                  type="button"
                  onClick={() => onApplyDraft(msg.draft!)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Apply Draft to Report Form
                </button>
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
            Drafting guidance...
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {messages.length === 1 && (
        <div className="px-4 pb-3 flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="text-left text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md px-2.5 py-1.5 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-3 border-t border-slate-200 flex gap-2 bg-white"
      >
        <label htmlFor="ai-assistant-input" className="sr-only">
          Describe the issue to the AI assistant
        </label>
        <input
          id="ai-assistant-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tell me what's broken and where..."
          className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send message to AI assistant"
          className="p-2.5 text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 rounded-lg transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
