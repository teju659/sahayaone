import { Type } from '@google/genai';
import { generateStructuredJson } from '../geminiClient.ts';
import { fetchDistrictWeather } from './weatherService.ts';
import type {
  AgentExecutionRecord,
  AgentName,
  CasePriority,
  EvidenceStatus,
  SahayaCase,
  ShortageItem,
  Warehouse,
} from '../../src/types/sahaya.ts';

export interface SwarmRunInput {
  targetCase: SahayaCase;
  existingCases: Array<{
    id: string;
    caseCode: string;
    title: string;
    district: string;
    category: string;
    status: string;
    peopleAffected: number;
  }>;
  warehouses: Warehouse[];
  triggeredByUid: string;
  agentSubset?: AgentName[];
}

export interface DeterministicMatch {
  warehouseId: string;
  warehouseName: string;
  city: string;
  itemName: string;
  unit: string;
  requestedQty: number;
  availableToCommit: number;
  allocatableQty: number;
}

export interface SwarmRunOutput {
  executions: AgentExecutionRecord[];
  updatedAnalysis: NonNullable<SahayaCase['aiAnalysis']>;
  weatherConsiderations: NonNullable<SahayaCase['weatherConsiderations']>;
  remainingShortages: ShortageItem[];
  suggestedEvidenceStatus: EvidenceStatus;
  recommendedPriority: CasePriority;
  proposedOrderDraft: {
    sourceWarehouseId: string;
    sourceWarehouseName: string;
    destination: string;
    lines: Array<{ itemName: string; unit: string; quantity: number }>;
  } | null;
}

function makeExecId(agent: AgentName): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `EXEC-${agent.slice(0, 4)}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function computeDeterministicMatches(
  targetCase: SahayaCase,
  warehouses: Warehouse[]
): {
  matches: DeterministicMatch[];
  shortages: ShortageItem[];
} {
  const matches: DeterministicMatch[] = [];
  const shortages: ShortageItem[] = [];

  for (const req of targetCase.requiredSupplies) {
    let remainingNeed = Math.max(0, req.requestedQty - (req.fulfilledQty || 0));
    if (remainingNeed === 0) continue;

    for (const wh of warehouses) {
      if (remainingNeed <= 0) break;
      const item = wh.items.find(
        (i) =>
          i.itemName.toLowerCase().includes(req.itemName.toLowerCase()) ||
          req.itemName.toLowerCase().includes(i.itemName.toLowerCase())
      );
      if (!item) continue;
      const freeQty = Math.max(0, item.availableQty - item.reservedQty);
      if (freeQty <= 0) continue;

      const alloc = Math.min(remainingNeed, freeQty);
      matches.push({
        warehouseId: wh.id,
        warehouseName: wh.name,
        city: wh.city,
        itemName: item.itemName,
        unit: item.unit,
        requestedQty: req.requestedQty,
        availableToCommit: freeQty,
        allocatableQty: alloc,
      });
      remainingNeed -= alloc;
    }

    if (remainingNeed > 0) {
      shortages.push({
        itemName: req.itemName,
        unit: req.unit,
        shortageQty: remainingNeed,
      });
    }
  }

  return { matches, shortages };
}

function computeDeterministicPriority(
  targetCase: SahayaCase,
  shortages: ShortageItem[],
  weatherRisk: string
): { score: number; priority: CasePriority; factors: string[] } {
  let score = 0;
  const factors: string[] = [];

  if (targetCase.peopleAffected >= 250) {
    score += 35;
    factors.push(`Large population affected (${targetCase.peopleAffected})`);
  } else if (targetCase.peopleAffected >= 75) {
    score += 24;
    factors.push(`Substantial population affected (${targetCase.peopleAffected})`);
  } else {
    score += 12;
    factors.push(`Population affected: ${targetCase.peopleAffected}`);
  }

  if ((targetCase.vulnerableCount ?? 0) >= 25) {
    score += 20;
    factors.push(`High vulnerable count (${targetCase.vulnerableCount} elderly/children/medical)`);
  } else if ((targetCase.vulnerableCount ?? 0) > 0) {
    score += 10;
    factors.push(`Vulnerable residents identified (${targetCase.vulnerableCount})`);
  }

  if (targetCase.category === 'Medical Aid' || targetCase.category === 'Rescue & Evacuation' || targetCase.category === 'Water & Sanitation') {
    score += 25;
    factors.push(`Life-sustaining category (${targetCase.category})`);
  } else {
    score += 15;
    factors.push(`Essential category (${targetCase.category})`);
  }

  if (shortages.length > 0) {
    score += 10;
    factors.push(`Outstanding unmet supply shortage (${shortages.length} item lines)`);
  }

  if (weatherRisk === 'HIGH') {
    score += 10;
    factors.push('Elevated weather risk adds urgency');
  }

  let priority: CasePriority = 'LOW';
  if (score >= 75) priority = 'CRITICAL';
  else if (score >= 55) priority = 'HIGH';
  else if (score >= 35) priority = 'MEDIUM';

  return { score, priority, factors };
}

export async function runSwarmOrchestration(input: SwarmRunInput): Promise<SwarmRunOutput> {
  const { targetCase, existingCases, warehouses, triggeredByUid } = input;
  const nowIso = new Date().toISOString();
  const executions: AgentExecutionRecord[] = [];
  const shouldRun = (name: AgentName) => !input.agentSubset || input.agentSubset.includes(name);

  // 1. Weather & Route Guardian (Live Open-Meteo when available, explicitly labelled contingency otherwise)
  const weather = await fetchDistrictWeather({
    district: targetCase.location.district,
    state: targetCase.location.state,
    lat: targetCase.location.lat,
    lng: targetCase.location.lng,
  });

  // 2. Resource Scout (Strictly deterministic against real Firestore warehouse inventory)
  const { matches, shortages } = computeDeterministicMatches(targetCase, warehouses);

  // 3. Fairness & Priority deterministic calculation
  const detPriority = computeDeterministicPriority(targetCase, shortages, weather.riskLevel);

  // 4. Gemini-assisted Multi-Agent Intelligence Synthesis (Bounded structured JSON)
  const nearbyCases = existingCases
    .filter((c) => c.id !== targetCase.id)
    .slice(0, 12);

  const geminiResult = await generateStructuredJson<{
    signalScout: {
      incidentSummary: string;
      relatedCaseCodes: string[];
      reportConfidenceNote: string;
      missingInformation: string[];
      suggestedVerificationTasks: string[];
    };
    trustVerification: {
      completenessAssessment: string;
      recommendedEvidenceStatus: EvidenceStatus;
      inconsistenciesOrGaps: string[];
      humanVerificationSteps: string[];
    };
    fairnessPriority: {
      fairnessRationale: string;
      recommendedActionPlan: string;
    };
    proofAccountability: {
      auditSummary: string;
      missingConfirmations: string[];
    };
  }>({
    systemInstruction:
      'You are the SAHAYA ONE Humanitarian Intelligence Swarm coordinator. Follow strict Proof-to-Action rules: NEVER auto-verify an emergency, NEVER invent stock not present in the warehouse input, NEVER claim simulated weather is live, and NEVER invent road closures. Keep outputs clear, humane, factual, and grounded strictly in the provided records.',
    prompt: JSON.stringify({
      targetCase: {
        caseCode: targetCase.caseCode,
        title: targetCase.title,
        communityName: targetCase.communityName,
        location: targetCase.location,
        category: targetCase.category,
        reportedSituation: targetCase.reportedSituation,
        peopleAffected: targetCase.peopleAffected,
        vulnerableCount: targetCase.vulnerableCount ?? 0,
        evidenceStatus: targetCase.evidenceStatus,
        evidenceNotes: targetCase.evidenceNotes ?? '',
        requiredSupplies: targetCase.requiredSupplies,
        currentStatus: targetCase.status,
        recipientConfirmation: targetCase.recipientConfirmation ?? null,
      },
      nearbyOrOtherCases: nearbyCases,
      deterministicWarehouseMatches: matches,
      deterministicShortages: shortages,
      deterministicPriority: detPriority,
      weatherObservation: weather,
    }),
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        signalScout: {
          type: Type.OBJECT,
          properties: {
            incidentSummary: { type: Type.STRING },
            relatedCaseCodes: { type: Type.ARRAY, items: { type: Type.STRING } },
            reportConfidenceNote: { type: Type.STRING },
            missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedVerificationTasks: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'incidentSummary',
            'relatedCaseCodes',
            'reportConfidenceNote',
            'missingInformation',
            'suggestedVerificationTasks',
          ],
        },
        trustVerification: {
          type: Type.OBJECT,
          properties: {
            completenessAssessment: { type: Type.STRING },
            recommendedEvidenceStatus: { type: Type.STRING },
            inconsistenciesOrGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
            humanVerificationSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'completenessAssessment',
            'recommendedEvidenceStatus',
            'inconsistenciesOrGaps',
            'humanVerificationSteps',
          ],
        },
        fairnessPriority: {
          type: Type.OBJECT,
          properties: {
            fairnessRationale: { type: Type.STRING },
            recommendedActionPlan: { type: Type.STRING },
          },
          required: ['fairnessRationale', 'recommendedActionPlan'],
        },
        proofAccountability: {
          type: Type.OBJECT,
          properties: {
            auditSummary: { type: Type.STRING },
            missingConfirmations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['auditSummary', 'missingConfirmations'],
        },
      },
      required: ['signalScout', 'trustVerification', 'fairnessPriority', 'proofAccountability'],
    },
  });

  const validEvidenceStatuses: EvidenceStatus[] = [
    'User reported',
    'Supporting information provided',
    'Awaiting verification',
    'Human verified',
    'Conflicting information',
  ];
  const safeRecommendedEvidence: EvidenceStatus =
    targetCase.evidenceStatus === 'Human verified'
      ? 'Human verified'
      : validEvidenceStatuses.includes(geminiResult.trustVerification.recommendedEvidenceStatus) &&
        geminiResult.trustVerification.recommendedEvidenceStatus !== 'Human verified'
      ? geminiResult.trustVerification.recommendedEvidenceStatus
      : 'Awaiting verification';

  if (shouldRun('SIGNAL_SCOUT')) {
    executions.push({
      executionId: makeExecId('SIGNAL_SCOUT'),
      caseId: targetCase.id,
      agentName: 'SIGNAL_SCOUT',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Report ${targetCase.caseCode} in ${targetCase.location.district}, ${targetCase.location.state}`,
      outputSummary: `${geminiResult.signalScout.incidentSummary} Related cases: ${
        geminiResult.signalScout.relatedCaseCodes.length > 0
          ? geminiResult.signalScout.relatedCaseCodes.join(', ')
          : 'None identified'
      }.`,
      confidenceNote: geminiResult.signalScout.reportConfidenceNote,
      humanApprovalRequired: false,
    });
  }

  if (shouldRun('TRUST_VERIFICATION')) {
    executions.push({
      executionId: makeExecId('TRUST_VERIFICATION'),
      caseId: targetCase.id,
      agentName: 'TRUST_VERIFICATION',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Current evidence status: ${targetCase.evidenceStatus}`,
      outputSummary: `${geminiResult.trustVerification.completenessAssessment} Next human verification: ${geminiResult.trustVerification.humanVerificationSteps.join('; ')}`,
      confidenceNote: `Recommended classification: ${safeRecommendedEvidence} (AI cannot mark Human verified)`,
      humanApprovalRequired: true,
    });
  }

  if (shouldRun('WEATHER_ROUTE')) {
    executions.push({
      executionId: makeExecId('WEATHER_ROUTE'),
      caseId: targetCase.id,
      agentName: 'WEATHER_ROUTE',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Location: ${targetCase.location.district}, ${targetCase.location.state}`,
      outputSummary: `[${weather.sourceLabel}] ${weather.condition}. ${weather.advisory}`,
      confidenceNote: `Risk level: ${weather.riskLevel}. Human coordinator must approve operational route.`,
      humanApprovalRequired: true,
    });
  }

  if (shouldRun('RESOURCE_SCOUT')) {
    const matchDesc =
      matches.length > 0
        ? matches
            .map((m) => `${m.allocatableQty} ${m.unit} ${m.itemName} from ${m.warehouseName} (${m.availableToCommit} free)`)
            .join('; ')
        : 'No matching available warehouse stock found.';
    const shortageDesc =
      shortages.length > 0
        ? ` Unmet shortages: ${shortages.map((s) => `${s.shortageQty} ${s.unit} ${s.itemName}`).join(', ')}.`
        : ' All requested supply lines have warehouse coverage.';

    executions.push({
      executionId: makeExecId('RESOURCE_SCOUT'),
      caseId: targetCase.id,
      agentName: 'RESOURCE_SCOUT',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Checked ${warehouses.length} registered warehouse records`,
      outputSummary: `${matchDesc}${shortageDesc}`,
      confidenceNote: 'Deterministic match against stored Firestore warehouse inventory.',
      humanApprovalRequired: false,
    });
  }

  if (shouldRun('FAIRNESS_PRIORITY')) {
    executions.push({
      executionId: makeExecId('FAIRNESS_PRIORITY'),
      caseId: targetCase.id,
      agentName: 'FAIRNESS_PRIORITY',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `${targetCase.peopleAffected} affected, ${targetCase.vulnerableCount ?? 0} vulnerable`,
      outputSummary: `Recommended Priority: ${detPriority.priority} (Score ${detPriority.score}/100). ${geminiResult.fairnessPriority.fairnessRationale}`,
      confidenceNote: `Factors: ${detPriority.factors.join(' | ')}. Requires human approval before allocation.`,
      humanApprovalRequired: true,
    });
  }

  // Group matched lines by primary warehouse for proposed relief order draft
  let proposedOrderDraft: SwarmRunOutput['proposedOrderDraft'] = null;
  if (matches.length > 0) {
    const primaryWhId = matches[0].warehouseId;
    const primaryWhName = matches[0].warehouseName;
    const lines = matches
      .filter((m) => m.warehouseId === primaryWhId)
      .map((m) => ({
        itemName: m.itemName,
        unit: m.unit,
        quantity: m.allocatableQty,
      }));
    proposedOrderDraft = {
      sourceWarehouseId: primaryWhId,
      sourceWarehouseName: primaryWhName,
      destination: `${targetCase.communityName}, ${targetCase.location.district}, ${targetCase.location.state}`,
      lines,
    };
  }

  if (shouldRun('RELIEF_COORDINATOR')) {
    executions.push({
      executionId: makeExecId('RELIEF_COORDINATOR'),
      caseId: targetCase.id,
      agentName: 'RELIEF_COORDINATOR',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Action plan preparation for ${targetCase.caseCode}`,
      outputSummary: proposedOrderDraft
        ? `Proposed draft relief order from ${proposedOrderDraft.sourceWarehouseName} to ${proposedOrderDraft.destination} for ${proposedOrderDraft.lines
            .map((l) => `${l.quantity} ${l.unit} ${l.itemName}`)
            .join(', ')}. Awaiting coordinator approval before dispatch.`
        : `No warehouse stock available for immediate draft order. Escalating shortages for procurement or campaign support.`,
      confidenceNote: 'Draft proposal only; no dispatch executed until approved in Relief Orders.',
      humanApprovalRequired: true,
    });
  }

  if (shouldRun('PROOF_ACCOUNTABILITY')) {
    executions.push({
      executionId: makeExecId('PROOF_ACCOUNTABILITY'),
      caseId: targetCase.id,
      agentName: 'PROOF_ACCOUNTABILITY',
      status: 'COMPLETED',
      triggeredByUid,
      inputSummary: `Lifecycle state: ${targetCase.status}`,
      outputSummary: `${geminiResult.proofAccountability.auditSummary} Missing confirmations: ${
        geminiResult.proofAccountability.missingConfirmations.length > 0
          ? geminiResult.proofAccountability.missingConfirmations.join('; ')
          : 'None noted at current stage.'
      }`,
      confidenceNote: 'Resolution remains blocked until fulfilment evidence and recipient confirmation are recorded.',
      humanApprovalRequired: true,
    });
  }

  return {
    executions,
    updatedAnalysis: {
      lastRunAt: nowIso,
      signalSummary: geminiResult.signalScout.incidentSummary,
      missingInformation: geminiResult.signalScout.missingInformation,
      verificationChecklist: geminiResult.trustVerification.humanVerificationSteps,
      fairnessRationale: geminiResult.fairnessPriority.fairnessRationale,
      recommendedPriority: detPriority.priority,
      recommendedActionPlan: geminiResult.fairnessPriority.recommendedActionPlan,
      accountabilityAudit: geminiResult.proofAccountability.auditSummary,
      matchedWarehouses: matches.map((m) => ({
        warehouseId: m.warehouseId,
        warehouseName: m.warehouseName,
        itemName: m.itemName,
        availableToCommit: m.availableToCommit,
        unit: m.unit,
      })),
    },
    weatherConsiderations: weather,
    remainingShortages: shortages,
    suggestedEvidenceStatus: safeRecommendedEvidence,
    recommendedPriority: detPriority.priority,
    proposedOrderDraft,
  };
}
