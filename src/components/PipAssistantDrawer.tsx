import { useState } from 'react';
import { Send, X, MessageCircle } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type LanguageCode, type SahayaCase, type Warehouse } from '../types/sahaya.ts';
import { t } from '../lib/i18n.ts';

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

  if (!isOpen) return null;

  const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0];

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/pip/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          language,
          history: messages,
          contextSummary: {
            activeCasesCount: cases.length,
            verifiedAssistanceCenters: warehouses
              .filter((w) => w.isPublicAssistancePoint)
              .slice(0, 6)
              .map((w) => ({ name: w.name, city: w.city, state: w.state })),
            sampleCaseStatuses: cases.slice(0, 6).map((c) => ({
              caseCode: c.caseCode,
              title: c.title,
              status: c.status,
              nextPendingStep: c.nextPendingStep,
            })),
          },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'Pip could not reply right now.');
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
      className="fixed inset-0 z-50 bg-[#232b21]/40 flex justify-end"
      role="dialog"
      aria-label="Pip Humanitarian Assistant"
    >
      <div
        className="w-full max-w-md bg-[#fffbf7] h-full border-l border-[#e4d3c2] flex flex-col"
        dir={langObj.scriptDirection || 'ltr'}
      >
        <div className="p-5 border-b border-[#e4d3c2] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/pip_assistant_avatar_1796880143532.jpg"
              alt="Pip the rescue puppy assistant"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-[#e4d3c2] shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#232b21] truncate">
                Pip — Community Guide
              </h2>
              <p className="text-xs text-[#6e7a69] truncate">
                {langObj.nativeName} · Plain-language help
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pip Assistant"
            className="p-2 text-[#4f5b4b] hover:text-[#232b21] rounded-lg hover:bg-[#f3e6d8] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#e4d3c2] bg-[#f3e6d8] flex items-center justify-between gap-3">
          <label htmlFor="pip-lang-select" className="text-xs font-medium text-[#4f5b4b] shrink-0">
            Language
          </label>
          <select
            id="pip-lang-select"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            className="text-xs bg-[#fffbf7] border border-[#d6c0aa] rounded-md px-2.5 py-1.5 text-[#232b21] focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.name})
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="bg-[#e5f0dc] border border-[#c7dcba] rounded-xl p-4 text-sm text-[#232b21] leading-relaxed">
            {strings.pipGreeting}
          </div>

          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[#6e7a69]">Quick questions</p>
              <div className="flex flex-col gap-2">
                {quickQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left text-xs text-[#232b21] bg-[#fffbf7] border border-[#e4d3c2] hover:border-[#4e7a45] hover:bg-[#e5f0dc] rounded-lg px-3 py-2.5 transition-colors flex items-center gap-2"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0 text-[#4e7a45]" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#4e7a45] text-white ml-8'
                  : 'bg-[#e5f0dc] text-[#232b21] border border-[#c7dcba] mr-8'
              }`}
            >
              {m.text}
            </div>
          ))}

          {loading && (
            <div className="text-xs text-[#6e7a69] px-1">Pip is preparing a clear answer...</div>
          )}

          {error && (
            <div className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
              <p>{error}</p>
              {messages.length > 0 && messages[messages.length - 1].role === 'user' && (
                <button
                  type="button"
                  onClick={() => {
                    const lastPrompt = messages[messages.length - 1].text;
                    setMessages(messages.slice(0, -1));
                    sendMessage(lastPrompt);
                  }}
                  className="font-medium underline text-red-900 hover:text-red-950"
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[#e4d3c2] bg-[#fffbf7] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Pip in your language..."
            className="flex-1 text-sm bg-white border border-[#d6c0aa] rounded-lg px-3.5 py-2.5 text-[#232b21] focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-4 py-2.5 bg-[#4e7a45] text-white text-sm font-medium rounded-lg hover:bg-[#3e6436] disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
