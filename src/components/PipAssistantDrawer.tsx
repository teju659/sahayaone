import { useEffect, useRef, useState } from 'react';
import { Send, X, MessageCircle } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type LanguageCode, type SahayaCase, type Warehouse } from '../types/sahaya.ts';
import { t } from '../lib/i18n.ts';
import { parseJsonResponse } from '../lib/firebase.ts';

interface PipAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  cases: SahayaCase[];
  warehouses: Warehouse[];
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

export function PipAssistantDrawer({
  isOpen,
  onClose,
  language,
  onChangeLanguage,
  cases,
  warehouses,
}: PipAssistantDrawerProps) {
  const strings = t(language);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isOpen, messages.length, loading, error]);

  if (!isOpen) return null;

  const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const sendMessage = async (textToSend: string, baseHistory?: ChatMessage[]) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    // Drop any trailing unanswered user turn before appending the new/retried turn
    const sourceHistory = baseHistory ?? (error && messages[messages.length - 1]?.role === 'user' ? messages.slice(0, -1) : messages);
    const validAlternatingHistory = sourceHistory.filter((msg, idx, arr) => {
      if (msg.role === 'user') {
        return arr[idx + 1]?.role === 'model';
      }
      return idx > 0 && arr[idx - 1]?.role === 'user';
    });

    const nextHistory = [...sourceHistory, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const mentionedCodes = new Set(
        (trimmed.match(/\bSAH-[A-Z0-9-]{3,24}\b/gi) ?? []).map((code) => code.toUpperCase())
      );
      const prioritizedCases = [
        ...cases.filter((c) => mentionedCodes.has(c.caseCode.trim().toUpperCase())),
        ...cases.filter((c) => !mentionedCodes.has(c.caseCode.trim().toUpperCase())),
      ].slice(0, 25);

      const res = await fetch('/api/pip/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          history: validAlternatingHistory,
          contextSummary: {
            activeCasesCount: cases.length,
            verifiedAssistanceCenters: warehouses
              .filter((w) => w.isPublicAssistancePoint)
              .slice(0, 10)
              .map((w) => ({ name: w.name, city: w.city, state: w.state })),
            sampleCaseStatuses: prioritizedCases.map((c) => ({
              caseCode: c.caseCode,
              title: c.title,
              status: c.status,
              nextPendingStep: c.nextPendingStep,
              district: c.location?.district,
              state: c.location?.state,
            })),
          },
        }),
      });
      const data = await parseJsonResponse<{ reply?: string; error?: string }>(res);
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `Pip could not reply right now (HTTP ${res.status}).`);
      }
      setMessages([...nextHistory, { role: 'model', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Pip right now.');
    } finally {
      setLoading(false);
    }
  };

  const quickQuestions = [
    'How do I report an emergency need?',
    'How can I track my Case ID?',
    'Where are nearby verified aid hubs?',
    'How does Demo QR campaign support work?',
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#14261c]/45 flex justify-end"
      role="dialog"
      aria-label="Pip Humanitarian Assistant"
    >
      <div
        className="w-full max-w-md bg-[#f8faf7] h-full border-l border-[#c7d7c8] flex flex-col"
        dir={langObj.scriptDirection || 'ltr'}
      >
        <div className="p-5 border-b border-[#c7d7c8] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/pip_assistant_avatar_1796880143532.jpg"
              alt="Pip the rescue puppy assistant"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-[#c7d7c8] shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#14261c] truncate">
                Pip — Community Guide
              </h2>
              <p className="text-xs text-[#526b5c] truncate">
                {langObj.nativeName} · Plain-language help
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pip Assistant"
            className="p-2 text-[#344d3e] hover:text-[#14261c] rounded-lg hover:bg-[#e2ebe2] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#c7d7c8] bg-[#e2ebe2] flex items-center justify-between gap-3">
          <label htmlFor="pip-lang-select" className="text-xs font-medium text-[#344d3e] shrink-0">
            Language
          </label>
          <select
            id="pip-lang-select"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="text-xs bg-[#f8faf7] border border-[#adc2af] rounded-md px-2.5 py-1.5 text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.name})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="bg-[#d4e2d5] border border-[#a8c3aa] rounded-xl p-4 text-sm text-[#14261c] leading-relaxed">
            {strings.pipGreeting}
          </div>

          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#526b5c]">Quick questions</p>
              <div className="flex flex-col gap-2">
                {quickQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left text-xs text-[#14261c] bg-[#f8faf7] border border-[#c7d7c8] hover:border-[#1f5135] hover:bg-[#d4e2d5] rounded-lg px-3 py-2.5 transition-colors flex items-center gap-2"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0 text-[#1f5135]" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#1f5135] text-white ml-8'
                  : 'bg-[#d4e2d5] text-[#14261c] border border-[#a8c3aa] mr-8'
              }`}
            >
              {m.text}
            </div>
          ))}

          {loading && (
            <div className="text-xs text-[#526b5c] px-1">Pip is preparing a clear answer...</div>
          )}

          {error && (
            <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
              <p>{error}</p>
              {messages.length > 0 && messages[messages.length - 1].role === 'user' && (
                <button
                  type="button"
                  onClick={() => {
                    const lastPrompt = messages[messages.length - 1].text;
                    void sendMessage(lastPrompt, messages.slice(0, -1));
                  }}
                  className="font-medium underline text-red-900 hover:text-red-950"
                >
                  Try again
                </button>
              )}
            </div>
          )}
          <div ref={scrollAnchorRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[#c7d7c8] bg-[#f8faf7] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Pip in your language..."
            className="flex-1 text-sm bg-white border border-[#adc2af] rounded-lg px-3.5 py-2.5 text-[#14261c] focus:outline-none focus:ring-2 focus:ring-[#1f5135]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-[#1f5135] text-white text-sm font-medium rounded-lg hover:bg-[#163d27] disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
