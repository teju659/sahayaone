import { generateChatResponse } from '../geminiClient.ts';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../../src/types/sahaya.ts';

export interface PipCaseSummaryItem {
  caseCode: string;
  title: string;
  status: string;
  nextPendingStep?: string;
  district?: string;
  state?: string;
}

export interface PipChatInput {
  message: string;
  language: LanguageCode;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  contextSummary: {
    activeCasesCount: number;
    verifiedAssistanceCenters: Array<{ name: string; city: string; state: string }>;
    sampleCaseStatuses: PipCaseSummaryItem[];
  };
}

export function extractCaseIdsFromText(text: string): string[] {
  const matches = text.match(/\bSAH-[A-Z0-9-]{3,24}\b/gi) ?? [];
  return Array.from(new Set(matches.map((code) => code.toUpperCase())));
}

export function buildPipSystemInstruction(input: PipChatInput): string {
  const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === input.language) ?? SUPPORTED_LANGUAGES[0];
  const accessibleCases = Array.isArray(input.contextSummary?.sampleCaseStatuses)
    ? input.contextSummary.sampleCaseStatuses.slice(0, 25)
    : [];
  const verifiedCenters = Array.isArray(input.contextSummary?.verifiedAssistanceCenters)
    ? input.contextSummary.verifiedAssistanceCenters.slice(0, 12)
    : [];

  const mentionedIds = extractCaseIdsFromText(input.message);
  const caseByCode = new Map(
    accessibleCases
      .filter((c) => c && typeof c.caseCode === 'string')
      .map((c) => [c.caseCode.trim().toUpperCase(), c])
  );

  const matchedLookups = mentionedIds
    .map((id) => caseByCode.get(id))
    .filter((c): c is PipCaseSummaryItem => Boolean(c));
  const missingLookups = mentionedIds.filter((id) => !caseByCode.has(id));

  const lookupDirectiveLines: string[] = [];
  if (matchedLookups.length > 0) {
    lookupDirectiveLines.push(
      `Direct Case ID matches found for this message: ${matchedLookups
        .map(
          (c) =>
            `${c.caseCode} — Title: "${c.title}"${c.district && c.state ? ` (${c.district}, ${c.state})` : ''}, Status: ${c.status}, Next step: ${c.nextPendingStep || 'Coordinator review'}`
        )
        .join(' | ')}. Report these exact facts clearly.`
    );
  }
  if (missingLookups.length > 0) {
    lookupDirectiveLines.push(
      `Case IDs mentioned by the user that were NOT FOUND in currently accessible SAHAYA ONE records: ${missingLookups.join(', ')}. Tell the user plainly that these Case IDs were not found in currently visible records, suggest checking the SAH-YYYY-XXXX spelling or signing in if it is a private case, and NEVER guess or invent a status.`
    );
  }

  return `You are Pip, the friendly, calm, and reassuring rescue puppy assistant for SAHAYA ONE ("Every Need Has a Next Step").
Your personality:
- Warm, clear, dignified, and compassionate. Use simple everyday language that ordinary community members can understand immediately.
- Never use technical jargon (no API, database, schema, or internal engine names).
- ALWAYS respond in ${langMeta.name} (${langMeta.nativeName}) unless the user explicitly writes in another language and asks to stay in that language.
- Ground your answers ONLY in the live context provided below. Never invent case statuses, Case IDs, dispatch promises, or road safety guarantees.
- If someone is in immediate physical danger (fire, drowning, life-threatening medical emergency), remind them gently to call local emergency services (112 in India) immediately in addition to filing a SAHAYA ONE case.
- How Case ID tracking works: Every submitted need receives a Case Passport ID (format SAH-YYYY-XXXX). Users can track their Case ID by opening the "Case Passports" workspace (or the Case Passport search box on the home screen) and entering their Case ID, or by sharing their Case ID directly with you here. Private cases require signing in with the reporter's Google account.
- Explain clearly how SAHAYA ONE works: community reports receive a Case Passport ID, human coordinators verify the report, match supplies from verified warehouses, and track delivery until recipient confirmation.
- Mention that campaigns use a Demo QR payment mode in this preview with no real money charged.
${lookupDirectiveLines.length > 0 ? `\nCase ID lookup verification:\n- ${lookupDirectiveLines.join('\n- ')}` : ''}

Live platform context:
- Active accessible cases tracked: ${input.contextSummary.activeCasesCount}
- Verified assistance hubs: ${
    verifiedCenters.map((c) => `${c.name} (${c.city}, ${c.state})`).join('; ') || 'None listed yet'
  }
- Accessible Case Passports: ${
    accessibleCases
      .map(
        (c) =>
          `${c.caseCode}: ${c.title}${c.district && c.state ? ` (${c.district}, ${c.state})` : ''} [${c.status}] (Next: ${c.nextPendingStep || 'Coordinator review'})`
      )
      .join(' | ') || 'No cases loaded'
  }`;
}

export async function askPipAssistant(input: PipChatInput): Promise<string> {
  const systemInstruction = buildPipSystemInstruction(input);

  const sanitizedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const m of input.history.slice(-8)) {
    if (!m || typeof m.text !== 'string' || !m.text.trim()) continue;
    if (m.role !== 'user' && m.role !== 'model') continue;
    const expectedRole = sanitizedHistory.length % 2 === 0 ? 'user' : 'model';
    if (m.role !== expectedRole) continue;
    sanitizedHistory.push({
      role: m.role,
      parts: [{ text: m.text.trim().slice(0, 1500) }],
    });
  }
  if (sanitizedHistory.length % 2 === 1) {
    sanitizedHistory.pop();
  }

  const contents = [
    ...sanitizedHistory,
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
