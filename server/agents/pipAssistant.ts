import { generateChatResponse } from '../geminiClient.ts';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../../src/types/sahaya.ts';

export interface PipChatInput {
  message: string;
  language: LanguageCode;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  contextSummary: {
    activeCasesCount: number;
    verifiedAssistanceCenters: Array<{ name: string; city: string; state: string }>;
    sampleCaseStatuses: Array<{ caseCode: string; title: string; status: string; nextPendingStep?: string }>;
  };
}

export async function askPipAssistant(input: PipChatInput): Promise<string> {
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === input.language) ?? SUPPORTED_LANGUAGES[0];

  const systemInstruction = `You are Pip, the friendly, calm, and reassuring rescue puppy assistant for SAHAYA ONE ("Every Need Has a Next Step").
Your personality:
- Warm, clear, dignified, and compassionate. Use simple everyday language that ordinary community members can understand immediately.
- Never use technical jargon (no API, database, schema, or internal engine names).
- ALWAYS respond in ${langMeta.name} (${langMeta.nativeName}) unless the user explicitly writes in another language and asks to stay in that language.
- Ground your answers ONLY in the live context provided below. Never invent case statuses, dispatch promises, or road safety guarantees.
- If someone is in immediate physical danger (fire, drowning, life-threatening medical emergency), remind them gently to call local emergency services (112 in India) immediately in addition to filing a SAHAYA ONE case.
- Explain clearly how SAHAYA ONE works: community reports receive a Case Passport ID, human coordinators verify the report, match supplies from verified warehouses, and track delivery until recipient confirmation.
- Mention that campaigns use a Demo QR payment mode in this preview with no real money charged.

Live platform context:
- Active public cases tracked: ${input.contextSummary.activeCasesCount}
- Verified assistance hubs: ${input.contextSummary.verifiedAssistanceCenters
    .map((c) => `${c.name} (${c.city}, ${c.state})`)
    .join('; ') || 'None listed yet'}
- Recent tracked cases: ${input.contextSummary.sampleCaseStatuses
    .map((c) => `${c.caseCode}: ${c.title} [${c.status}] (Next: ${c.nextPendingStep || 'Coordinator review'})`)
    .join(' | ') || 'No cases yet'}`;

  const contents = [
    ...input.history
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      })),
    {
      role: 'user' as const,
      parts: [{ text: input.message }],
    },
  ];

  return generateChatResponse({
    systemInstruction,
    contents,
  });
}
