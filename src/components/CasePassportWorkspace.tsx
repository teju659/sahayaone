import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CloudRain,
  Cpu,
  FileCheck2,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import {
  CASE_PRIMARY_LIFECYCLE,
  type AgentExecutionRecord,
  type CasePriority,
  type CaseStatus,
  type CaseTimelineEvent,
  type EvidenceStatus,
  type ReliefOrder,
  type SahayaCase,
  type Warehouse,
} from '../types/sahaya.ts';
import {
  createReliefOrderRecord,
  loadAgentExecutionsForCase,
  loadCaseTimeline,
  recordReporterConfirmation,
  saveSwarmRunResults,
  transitionCasePassport,
} from '../lib/sahayaData.ts';

interface CasePassportWorkspaceProps {
  targetCase: SahayaCase;
  allCases: SahayaCase[];
  warehouses: Warehouse[];
  orders: ReliefOrder[];
  isStaff: boolean;
  user: { uid: string; displayName: string } | null;
  onBack: () => void;
  onRefreshData: () => void;
  onOpenOrdersTab: () => void;
}

export function CasePassportWorkspace({
  targetCase,
  allCases,
  warehouses,
  orders,
  isStaff,
  user,
  onBack,
  onRefreshData,
  onOpenOrdersTab,
}: CasePassportWorkspaceProps) {
  const [timeline, setTimeline] = useState<CaseTimelineEvent[]>([]);
  const [executions, setExecutions] = useState<AgentExecutionRecord[]>([]);
  const [runningSwarm, setRunningSwarm] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [actionPlanDraft, setActionPlanDraft] = useState(
    targetCase.approvedActionPlan || targetCase.aiAnalysis?.recommendedActionPlan || ''
  );
  const [evidenceInput, setEvidenceInput] = useState(targetCase.evidenceNotes || '');
  const [recipientNotes, setRecipientNotes] = useState(
    targetCase.recipientConfirmation?.notes || ''
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(warehouses[0]?.id || '');

  const linkedOrders = orders.filter((o) => o.caseId === targetCase.id);

  const loadPassportLogs = async () => {
    try {
      const [tl, execs] = await Promise.all([
        loadCaseTimeline(targetCase.id),
        loadAgentExecutionsForCase(targetCase.id, isStaff, user?.uid),
      ]);
      setTimeline(tl as unknown as CaseTimelineEvent[]);
      setExecutions(execs);
    } catch (err) {
      console.error('Failed to load Case Passport logs:', err);
    }
  };

  useEffect(() => {
    setActionPlanDraft(
      targetCase.approvedActionPlan || targetCase.aiAnalysis?.recommendedActionPlan || ''
    );
    setEvidenceInput(targetCase.evidenceNotes || '');
    setRecipientNotes(targetCase.recipientConfirmation?.notes || '');
    setError(null);
    setActionFeedback(null);
    loadPassportLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetCase.id, isStaff, user?.uid]);

  const handleRunSwarm = async () => {
    if (!user) return;
    setRunningSwarm(true);
    setError(null);
    setActionFeedback(null);
    try {
      const res = await fetch('/api/agents/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetCase,
          existingCases: allCases.map((c) => ({
            id: c.id,
            caseCode: c.caseCode,
            title: c.title,
            district: c.location.district,
            category: c.category,
            status: c.status,
            peopleAffected: c.peopleAffected,
          })),
          warehouses,
          triggeredByUid: user.uid,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Swarm orchestration failed.');
      }
      await saveSwarmRunResults({
        targetCase,
        actorUid: user.uid,
        actorName: user.displayName,
        executions: data.executions,
        updatedAnalysis: data.updatedAnalysis,
        weatherConsiderations: data.weatherConsiderations,
        remainingShortages: data.remainingShortages,
        suggestedEvidenceStatus: data.suggestedEvidenceStatus,
        recommendedPriority: data.recommendedPriority,
      });
      setActionPlanDraft(data.updatedAnalysis.recommendedActionPlan || '');
      setActionFeedback('7-Agent Swarm analysis completed and logged to Case Passport.');
      onRefreshData();
      await loadPassportLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run multi-agent swarm.');
    } finally {
      setRunningSwarm(false);
    }
  };

  const handleTransition = async (params: {
    newStatus: CaseStatus;
    newEvidenceStatus?: EvidenceStatus;
    newPriority?: CasePriority;
    approvedActionPlan?: string;
    finalOutcome?: string;
    nextPendingStep: string;
    nextResponsibleRole: string;
    summary: string;
    evidenceNote?: string;
    recipientConfirmation?: SahayaCase['recipientConfirmation'];
  }) => {
    if (!user) return;
    setActionBusy(true);
    setError(null);
    setActionFeedback(null);
    try {
      await transitionCasePassport({
        targetCase,
        actorUid: user.uid,
        actorName: user.displayName,
        actorRole: isStaff ? 'Operations Coordinator' : 'Reporter',
        ...params,
      });
      setActionFeedback(`Case Passport updated to ${params.newStatus}.`);
      onRefreshData();
      await loadPassportLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transition failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateOrderFromCase = async () => {
    if (!user || !isStaff) return;
    const wh = warehouses.find((w) => w.id === selectedWarehouseId) || warehouses[0];
    if (!wh) {
      setError('No registered warehouse is available to create a relief order.');
      return;
    }

    const lines = targetCase.requiredSupplies
      .map((req) => {
        const remaining = Math.max(0, req.requestedQty - (req.fulfilledQty || 0));
        const whItem = wh.items.find((i) =>
          i.itemName.toLowerCase().includes(req.itemName.toLowerCase())
        );
        const free = whItem ? Math.max(0, whItem.availableQty - whItem.reservedQty) : 0;
        const qty = Math.min(remaining, free);
        return qty > 0 ? { itemName: whItem!.itemName, unit: whItem!.unit, quantity: qty } : null;
      })
      .filter((x): x is { itemName: string; unit: string; quantity: number } => x !== null);

    if (lines.length === 0) {
      setError(
        `Selected warehouse (${wh.name}) has no unreserved stock matching this case's outstanding supplies.`
      );
      return;
    }

    setActionBusy(true);
    setError(null);
    try {
      const created = await createReliefOrderRecord({
        targetCase,
        warehouse: wh,
        lines,
        actorUid: user.uid,
        actorName: user.displayName,
        initialStatus: 'PENDING_REVIEW',
      });
      setActionFeedback(`Relief Order ${created.orderCode} created and linked to Case Passport.`);
      onRefreshData();
      await loadPassportLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create relief order.');
    } finally {
      setActionBusy(false);
    }
  };

  const currentStageIdx = CASE_PRIMARY_LIFECYCLE.indexOf(targetCase.status);

  return (
    <div className="max-w-[1320px] mx-auto px-6 py-8 space-y-8">
      {/* Top Passport Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#e4d3c2] pb-5">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-[#4f5b4b] hover:text-[#232b21] inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#6e7a69]">
            <span className="font-semibold text-[#232b21]">{targetCase.caseCode}</span>
            <span>·</span>
            <span>{targetCase.category}</span>
            <span>·</span>
            <span>{targetCase.priority} Priority</span>
            <span>·</span>
            <span>{targetCase.evidenceStatus}</span>
            {targetCase.isSimulated && (
              <>
                <span>·</span>
                <span className="text-amber-800">Simulated Scenario Record</span>
              </>
            )}
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-[#232b21]">{targetCase.title}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user && isStaff && (
            <button
              type="button"
              disabled={runningSwarm}
              onClick={handleRunSwarm}
              className="px-4 py-2.5 bg-[#4e7a45] text-white text-xs font-semibold rounded-lg hover:bg-[#3e6436] disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Cpu className="w-4 h-4" />
              <span>{runningSwarm ? 'Running 7 Agents...' : 'Run 7-Agent Intelligence Swarm'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {actionFeedback && (
        <div className="text-xs text-[#233b1e] bg-[#e5f0dc] border border-[#bbd5a9] rounded-lg p-3.5 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#355a2e] shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* Visual Progress Timeline & Accountability Banner */}
      <section className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#efe1d3] pb-4">
          <div>
            <p className="text-xs text-[#6e7a69]">Current Lifecycle Status</p>
            <p className="text-lg font-bold text-[#232b21]">{targetCase.status}</p>
          </div>
          <div className="md:text-right">
            <p className="text-xs text-[#6e7a69]">
              Pending Next Step · Responsible: {targetCase.nextResponsibleRole || 'Coordinator'}
            </p>
            <p className="text-sm font-medium text-[#355a2e]">
              {targetCase.nextPendingStep || 'Awaiting coordinator review'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
          {CASE_PRIMARY_LIFECYCLE.map((step, idx) => {
            const isComplete = currentStageIdx > idx || targetCase.status === 'RESOLVED';
            const isCurrent = targetCase.status === step;
            return (
              <div
                key={step}
                className={`p-2.5 rounded-lg border text-[11px] leading-tight ${
                  isCurrent
                    ? 'border-[#4e7a45] bg-[#e5f0dc] text-[#233b1e] font-semibold'
                    : isComplete
                    ? 'border-[#c7dcba] bg-[#f1f7ec] text-[#2f5228]'
                    : 'border-[#e4d3c2] bg-[#f3e6d8]/70 text-[#6e7a69]'
                }`}
              >
                <span className="block font-mono text-[10px] mb-1">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span>{step}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main 18-Section Case Passport Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 columns: Situation, Supplies, Shortages, Weather, AI Analysis */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1-5: Community, Reported Situation, People Affected */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3">
              01–05. Community, Situation & Verification Evidence
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[#6e7a69]">Community</p>
                <p className="font-medium text-[#232b21] mt-0.5">{targetCase.communityName}</p>
              </div>
              <div>
                <p className="text-[#6e7a69]">District / State</p>
                <p className="font-medium text-[#232b21] mt-0.5">
                  {targetCase.location.district}, {targetCase.location.state}
                </p>
              </div>
              <div>
                <p className="text-[#6e7a69]">People Affected</p>
                <p className="font-mono tabular-nums font-semibold text-[#232b21] mt-0.5">
                  {targetCase.peopleAffected} ({targetCase.vulnerableCount ?? 0} vulnerable)
                </p>
              </div>
              <div>
                <p className="text-[#6e7a69]">Coordinator</p>
                <p className="font-medium text-[#232b21] mt-0.5">
                  {targetCase.assignedCoordinatorName || 'Unassigned'}
                </p>
              </div>
            </div>
            <div className="pt-2">
              <p className="text-xs text-[#6e7a69] mb-1">Reported Situation</p>
              <p className="text-sm text-[#232b21] leading-relaxed">{targetCase.reportedSituation}</p>
            </div>
            <div className="pt-2 border-t border-[#efe1d3]">
              <p className="text-xs text-[#6e7a69] mb-1">
                Evidence Status: <span className="font-semibold text-[#232b21]">{targetCase.evidenceStatus}</span>
              </p>
              <p className="text-xs text-[#4f5b4b]">
                {targetCase.evidenceNotes || 'No supporting evidence note logged yet.'}
              </p>
            </div>
          </div>

          {/* 6 & 16: Required Supplies & Outstanding Shortages */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3">
              06 & 16. Required Supplies & Outstanding Shortages
            </h2>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-[#e4d3c2] text-[#6e7a69]">
                  <th className="py-2">Supply Item</th>
                  <th className="py-2 text-right">Requested</th>
                  <th className="py-2 text-right">Fulfilled</th>
                  <th className="py-2 text-right">Remaining Shortage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe1d3]">
                {targetCase.requiredSupplies.map((s, idx) => {
                  const shortage = Math.max(0, s.requestedQty - (s.fulfilledQty || 0));
                  return (
                    <tr key={idx}>
                      <td className="py-2.5 font-medium text-[#232b21]">{s.itemName}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#232b21]">
                        {s.requestedQty} {s.unit}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#355a2e]">
                        {s.fulfilledQty || 0} {s.unit}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-red-700 font-semibold">
                        {shortage} {s.unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 7–10: AI Swarm Intelligence & Weather/Route Guardian */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3">
              07–10. Multi-Agent Intelligence & Weather Considerations
            </h2>
            {!targetCase.aiAnalysis && !targetCase.weatherConsiderations ? (
              <p className="text-xs text-[#6e7a69]">
                Click "Run 7-Agent Intelligence Swarm" above to generate Signal Scout, Trust & Verification, Weather & Route Guardian, Resource Scout, and Fairness & Priority analysis.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                {targetCase.weatherConsiderations && (
                  <div className="p-3.5 rounded-lg bg-[#e5f0dc]/70 border border-[#c7dcba] space-y-1">
                    <div className="flex items-center justify-between font-medium text-[#232b21]">
                      <span className="inline-flex items-center gap-1.5">
                        <CloudRain className="w-4 h-4 text-[#4e7a45]" />
                        <span>Weather & Route Guardian ({targetCase.weatherConsiderations.riskLevel} Risk)</span>
                      </span>
                      <span className="text-[11px] text-[#4f5b4b]">
                        {targetCase.weatherConsiderations.sourceLabel}
                      </span>
                    </div>
                    <p className="text-[#232b21]">{targetCase.weatherConsiderations.condition}</p>
                    <p className="text-[#4f5b4b]">{targetCase.weatherConsiderations.advisory}</p>
                  </div>
                )}

                {targetCase.aiAnalysis?.signalSummary && (
                  <div>
                    <p className="font-semibold text-[#232b21]">Signal Scout Summary</p>
                    <p className="text-[#4f5b4b] mt-0.5">{targetCase.aiAnalysis.signalSummary}</p>
                  </div>
                )}

                {targetCase.aiAnalysis?.fairnessRationale && (
                  <div>
                    <p className="font-semibold text-[#232b21]">
                      Fairness & Priority Rationale ({targetCase.aiAnalysis.recommendedPriority})
                    </p>
                    <p className="text-[#4f5b4b] mt-0.5">{targetCase.aiAnalysis.fairnessRationale}</p>
                  </div>
                )}

                {targetCase.aiAnalysis?.matchedWarehouses &&
                  targetCase.aiAnalysis.matchedWarehouses.length > 0 && (
                    <div>
                      <p className="font-semibold text-[#232b21] mb-1">
                        Resource Scout Warehouse Matches
                      </p>
                      <div className="space-y-1">
                        {targetCase.aiAnalysis.matchedWarehouses.map((m, i) => (
                          <div
                            key={i}
                            className="flex justify-between text-[#232b21] bg-[#f3e6d8] px-3 py-1.5 rounded"
                          >
                            <span>
                              {m.warehouseName} · {m.itemName}
                            </span>
                            <span className="font-mono tabular-nums">
                              {m.availableToCommit} {m.unit} free
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {targetCase.aiAnalysis?.accountabilityAudit && (
                  <div>
                    <p className="font-semibold text-[#232b21]">Proof & Accountability Audit</p>
                    <p className="text-[#4f5b4b] mt-0.5">{targetCase.aiAnalysis.accountabilityAudit}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 18. Complete Activity & Audit Timeline + Swarm Executions */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3">
              18. Complete Activity & Agent Execution Audit Timeline
            </h2>
            <div className="space-y-3">
              {timeline.map((ev) => (
                <div key={ev.id} className="pb-3 border-b border-[#efe1d3] last:border-0 text-xs">
                  <div className="flex items-center justify-between text-[#6e7a69]">
                    <span className="font-medium text-[#232b21]">
                      {ev.actorName} ({ev.actorRole})
                    </span>
                    <span className="font-mono">{ev.actionType}</span>
                  </div>
                  <p className="text-[#4f5b4b] mt-1">{ev.summary}</p>
                  {ev.evidenceNote && (
                    <p className="text-[#6e7a69] mt-0.5">Evidence: {ev.evidenceNote}</p>
                  )}
                </div>
              ))}
              {timeline.length === 0 && (
                <p className="text-xs text-[#6e7a69]">No timeline entries recorded yet.</p>
              )}
            </div>

            {executions.length > 0 && (
              <div className="pt-4 border-t border-[#e4d3c2] space-y-2">
                <p className="text-xs font-semibold text-[#232b21]">
                  Recorded Swarm Agent Executions ({executions.length})
                </p>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {executions.map((ex) => (
                    <div
                      key={ex.executionId}
                      className="p-3 bg-[#f3e6d8]/70 border border-[#e4d3c2] rounded-lg text-xs space-y-1"
                    >
                      <div className="flex justify-between font-mono text-[11px] text-[#6e7a69]">
                        <span>{ex.agentName}</span>
                        <span>{ex.executionId}</span>
                      </div>
                      <p className="text-[#232b21]">{ex.outputSummary}</p>
                      {ex.confidenceNote && (
                        <p className="text-[#6e7a69]">{ex.confidenceNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 columns: Coordinator Governance, Relief Orders, Recipient Confirmation */}
        <div className="lg:col-span-5 space-y-6">
          {/* 11–14: Coordinator Controls & Relief Order Creation */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#4e7a45]" />
              <span>11–14. Coordinator Decisions & Relief Orders</span>
            </h2>

            {isStaff && user ? (
              <div className="space-y-4 text-xs">
                <div className="space-y-2">
                  <label className="block font-medium text-[#4f5b4b]">
                    Verification Evidence Notes
                  </label>
                  <input
                    type="text"
                    value={evidenceInput}
                    onChange={(e) => setEvidenceInput(e.target.value)}
                    placeholder="Record call/field check reference"
                    className="w-full bg-[#fffbf7] text-[#232b21] placeholder:text-[#6e7a69] border border-[#d6c0aa] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        handleTransition({
                          newStatus: 'VERIFIED',
                          newEvidenceStatus: 'Human verified',
                          nextPendingStep: 'Prioritise and match warehouse stock',
                          nextResponsibleRole: 'Operations Coordinator',
                          summary: 'Human coordinator verified need and supporting evidence.',
                          evidenceNote: evidenceInput || 'Verified by coordinator.',
                        })
                      }
                      className="px-3 py-1.5 bg-[#4e7a45] text-white rounded-lg font-medium hover:bg-[#3e6436] disabled:opacity-50"
                    >
                      Mark Human Verified
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        handleTransition({
                          newStatus: 'AWAITING INFORMATION',
                          newEvidenceStatus: 'Awaiting verification',
                          nextPendingStep: 'Collect missing community clarification',
                          nextResponsibleRole: 'Field Reviewer',
                          summary: 'Requested additional verification details.',
                          evidenceNote: evidenceInput || 'Clarification requested.',
                        })
                      }
                      className="px-3 py-1.5 bg-[#fffbf7] border border-[#d6c0aa] text-[#4f5b4b] rounded-lg font-medium hover:border-[#4e7a45] hover:text-[#232b21]"
                    >
                      Request Info
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#efe1d3] space-y-2">
                  <label className="block font-medium text-[#4f5b4b]">
                    Approved Action Plan
                  </label>
                  <textarea
                    rows={3}
                    value={actionPlanDraft}
                    onChange={(e) => setActionPlanDraft(e.target.value)}
                    placeholder="Specify approved warehouse allocation, transport safeguards, and coordinator assignment..."
                    className="w-full bg-[#fffbf7] text-[#232b21] placeholder:text-[#6e7a69] border border-[#d6c0aa] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
                  />
                  <button
                    type="button"
                    disabled={actionBusy || !actionPlanDraft.trim()}
                    onClick={() =>
                      handleTransition({
                        newStatus: 'APPROVED',
                        approvedActionPlan: actionPlanDraft,
                        nextPendingStep: 'Create and dispatch Relief Order from matched warehouse',
                        nextResponsibleRole: 'Logistics Coordinator',
                        summary: `Approved action plan: ${actionPlanDraft.slice(0, 200)}`,
                      })
                    }
                    className="w-full py-2 bg-[#232b21] text-white rounded-lg font-medium hover:bg-[#344031] disabled:opacity-50"
                  >
                    Approve Action Plan
                  </button>
                </div>

                <div className="pt-3 border-t border-[#efe1d3] space-y-2">
                  <label className="block font-medium text-[#4f5b4b]">
                    Create Relief Order from Warehouse
                  </label>
                  <select
                    value={selectedWarehouseId}
                    onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    className="w-full border border-[#d6c0aa] rounded-lg px-3 py-2 bg-[#fffbf7] text-[#232b21] focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.city})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleCreateOrderFromCase}
                    className="w-full py-2 bg-[#4e7a45] text-white rounded-lg font-medium hover:bg-[#3e6436] disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    <Truck className="w-4 h-4" />
                    <span>Create Relief Order</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6e7a69]">
                Coordinator verification and dispatch controls require an authorised staff account.
              </p>
            )}

            {/* Linked Relief Orders */}
            <div className="pt-4 border-t border-[#e4d3c2] space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#232b21]">
                  Linked Relief Orders ({linkedOrders.length})
                </p>
                <button
                  type="button"
                  onClick={onOpenOrdersTab}
                  className="text-xs text-[#4e7a45] hover:underline font-medium"
                >
                  Open Orders View
                </button>
              </div>
              {linkedOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 bg-[#f3e6d8]/70 border border-[#e4d3c2] rounded-lg text-xs space-y-1"
                >
                  <div className="flex justify-between font-mono">
                    <span className="font-semibold text-[#232b21]">{ord.orderCode}</span>
                    <span className="text-[#355a2e] font-semibold">{ord.dispatchStatus}</span>
                  </div>
                  <p className="text-[#4f5b4b]">{ord.sourceWarehouseName}</p>
                  <p className="text-[#6e7a69]">{ord.deliveryStatus}</p>
                </div>
              ))}
              {linkedOrders.length === 0 && (
                <p className="text-xs text-[#6e7a69]">No relief orders created for this case yet.</p>
              )}
            </div>
          </div>

          {/* 15 & 17: Recipient Confirmation & Proof-to-Action Resolution Gate */}
          <div className="bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#232b21] border-b border-[#efe1d3] pb-3 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#4e7a45]" />
              <span>15 & 17. Recipient Confirmation & Final Outcome</span>
            </h2>

            <div className="text-xs space-y-3">
              <div className="p-3 rounded-lg bg-[#f3e6d8]/70 border border-[#e4d3c2]">
                <p className="text-[#6e7a69]">Recipient Confirmation Status</p>
                <p className="font-semibold text-[#232b21] mt-0.5">
                  {targetCase.recipientConfirmation?.confirmed
                    ? `Confirmed by ${targetCase.recipientConfirmation.confirmedBy}`
                    : 'Not yet confirmed by community recipient'}
                </p>
                {targetCase.recipientConfirmation?.notes && (
                  <p className="text-[#4f5b4b] mt-1">{targetCase.recipientConfirmation.notes}</p>
                )}
              </div>

              {user && (isStaff || targetCase.reporterUid === user.uid) && (
                <div className="space-y-2">
                  <label className="block font-medium text-[#4f5b4b]">
                    Confirmation / Fulfilment Evidence Note
                  </label>
                  <input
                    type="text"
                    value={recipientNotes}
                    onChange={(e) => setRecipientNotes(e.target.value)}
                    placeholder="Signed receipt, delivery count, or community elder confirmation"
                    className="w-full bg-[#fffbf7] text-[#232b21] placeholder:text-[#6e7a69] border border-[#d6c0aa] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#4e7a45]"
                  />

                  <button
                    type="button"
                    disabled={actionBusy || !recipientNotes.trim()}
                    onClick={async () => {
                      if (isStaff) {
                        await handleTransition({
                          newStatus:
                            targetCase.remainingShortages.length > 0
                              ? 'PARTIALLY RESOLVED'
                              : 'IN PROGRESS',
                          recipientConfirmation: {
                            confirmed: true,
                            confirmedBy: user.displayName,
                            notes: recipientNotes.trim(),
                            confirmedAt: new Date().toISOString(),
                          },
                          nextPendingStep:
                            targetCase.remainingShortages.length > 0
                              ? 'Fulfil remaining supply shortages or close case'
                              : 'Coordinator final resolution sign-off',
                          nextResponsibleRole: 'Operations Coordinator',
                          summary: `Recipient confirmation recorded by ${user.displayName}.`,
                          evidenceNote: recipientNotes.trim(),
                        });
                      } else {
                        setActionBusy(true);
                        setError(null);
                        try {
                          await recordReporterConfirmation({
                            targetCase,
                            actorUid: user.uid,
                            actorName: user.displayName,
                            notes: recipientNotes.trim(),
                          });
                          setActionFeedback('Recipient confirmation recorded.');
                          onRefreshData();
                          await loadPassportLogs();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to record confirmation.');
                        } finally {
                          setActionBusy(false);
                        }
                      }
                    }}
                    className="w-full py-2 bg-[#fffbf7] border border-[#d6c0aa] text-[#232b21] rounded-lg font-medium hover:border-[#4e7a45] hover:bg-[#f3e6d8] disabled:opacity-50"
                  >
                    Record Recipient Confirmation
                  </button>

                  {isStaff && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() =>
                        handleTransition({
                          newStatus: 'RESOLVED',
                          finalOutcome:
                            recipientNotes.trim() ||
                            targetCase.recipientConfirmation?.notes ||
                            'Fulfilment verified and confirmed.',
                          nextPendingStep: 'Closed — Complete audit record preserved',
                          nextResponsibleRole: 'Archived',
                          summary: 'Case Passport marked RESOLVED with recipient confirmation.',
                          evidenceNote:
                            recipientNotes.trim() || targetCase.recipientConfirmation?.notes || '',
                        })
                      }
                      className="w-full py-2 bg-[#4e7a45] text-white rounded-lg font-medium hover:bg-[#3e6436] disabled:opacity-50"
                    >
                      Mark Case RESOLVED (Requires Confirmation)
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
